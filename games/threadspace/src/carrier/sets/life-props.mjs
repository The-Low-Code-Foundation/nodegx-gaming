// What a room brought to life shows (design/ROOMS.md, src/carrier/life.mjs): the props, drawn live over the baked set
// and shown or hidden by the period in force (its `show`). One builder per kind of room, laid out on the same frame
// as the room's set (sets/drum-sets.mjs `drumFrame`), so a prop sits on the counter the set put there. Each prop is
// its own group, baked into a mesh or two per material (decor.mjs `bake`); the steam is one Points for the whole
// room, and the mess's menu board one canvas. Nothing here collides, makes a sound or draws a random number.
//
// To add a prop: a name in src/core/life.mjs `PROPS` for its kind, and a `add('<name>', …)` in the kind's builder
// below. A period then shows it by naming it in its `show`.

import * as THREE from 'three';
import { box, cyl, at, mat, glow } from '../../util.mjs';
import { bake } from '../../decor.mjs';
import { P } from './parts.mjs';
import { drumFrame } from './drum-sets.mjs';

/** The food in a servery's wells, by the meal's key (src/core/life.mjs `menuOf`): five colours each. */
const FOOD = {
  breakfast: ['#c98a3c', '#e4cf86', '#a3402a', '#eadfc6', '#7a4a2a'],
  dinner: ['#c79a5a', '#e5d6a6', '#4f7d3a', '#8a4a2a', '#d4ac6c'],
  supper: ['#b8643a', '#e0c878', '#5a8a40', '#d9b986', '#8c5a34'],
  soup: ['#c8a050', '#d07a3a', '#7a9a4a', '#c8b890', '#a0583a'],
  action: ['#e6d8b0', '#d8c49a', '#c8a050', '#e6d8b0', '#b8643a']
};

/** A soft round dot, for the steam. */
let dotTex = null;
function dot() {
  if (dotTex) return dotTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 32;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(16, 16, 1, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  dotTex = new THREE.CanvasTexture(cv);
  return dotTex;
}

/** Steam off a pot, an urn or a sink: `PER` dots rising from each source, faint and additive. */
const PER = 10;
function steam(sources) {
  const n = sources.length * PER;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.22, map: dot(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  pts.frustumCulled = false;
  pts.renderOrder = 2;
  pts.userData.live = true;
  const on = new Set();
  const frame = (t) => {
    const p = geo.attributes.position.array, c = geo.attributes.color.array;
    sources.forEach((s, k) => {
      for (let i = 0; i < PER; i++) {
        const j = (k * PER + i) * 3, ph = (t * s.rate + i / PER) % 1, lit = on.has(s.prop);
        p[j] = s.p.x + Math.sin(ph * 5 + i * 1.7) * 0.05 * (1 + ph * 2);
        p[j + 1] = s.p.y + ph * s.rise;
        p[j + 2] = s.p.z + Math.cos(ph * 4 + i * 2.3) * 0.05 * (1 + ph * 2);
        const a = lit ? Math.sin(ph * Math.PI) * s.k : 0;
        c[j] = c[j + 1] = c[j + 2] = a;
      }
    });
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  };
  return { pts, on, frame };
}

/** The props of room `c` (a drum room, its set built in Interior `I`) of `kind`: { group, show(names, key), frame(dt, t),
 *  board(lines) }. `C` for its clipping planes. */
export function lifeProps(kind, C, I, c) {
  const F = drumFrame(c), y0 = I.floorY;
  const group = new THREE.Group();
  group.name = `life-${c.id}`;
  I.group.add(group);
  const props = new Map(); // name → group
  /** A prop's group, at an anchor (x, z, turn) of the set: what is added to it is in that anchor's frame. */
  const add = (name, x, z, ry, ...parts) => {
    const g = props.get(name) ?? new THREE.Group();
    const a = new THREE.Group();
    a.position.set(x, y0, z);
    a.rotation.y = ry;
    a.add(...parts);
    g.add(a);
    if (!props.has(name)) props.set(name, g), (g.visible = false), group.add(g);
    return a;
  };
  /** A point in an anchor's frame, in the room's (I's) frame. */
  const toRoom = (x, z, ry, lx, ly, lz) => new THREE.Vector3(x + lx * Math.cos(ry) + lz * Math.sin(ry), y0 + ly, z - lx * Math.sin(ry) + lz * Math.cos(ry));
  const sources = [];
  const out = { group, props, food: null, boardCv: null, boardTex: null };

  if (kind === 'galley') {
    // The cooking line along the back wall (drumGalley's `line`): the hobs lit and their pans, the oven's window.
    const lz = F.Z(0.5), lr = F.R(0);
    const hob = glow('#e0521a');
    const hobs = [];
    for (const x of [-2.6, -1.8]) for (const [dx, dz] of [[-0.17, -0.15], [0.17, -0.15], [-0.17, 0.15], [0.17, 0.15]]) hobs.push(at(cyl(0.1, 0.1, 0.006, hob, 12), x + dx, 0.981, dz));
    hobs.push(at(cyl(0.16, 0.15, 0.2, P.stainless, 12), -2.43, 1.085, 0.15), at(cyl(0.17, 0.17, 0.012, P.chrome, 12), -2.43, 1.19, 0.15)); // the stock pot, lidded
    hobs.push(at(cyl(0.14, 0.12, 0.05, P.dark, 12), -1.97, 1.01, -0.15), at(box(0.3, 0.02, 0.03, P.dark), -1.97 - 0.28, 1.03, -0.15)); // a frying pan
    hobs.push(at(cyl(0.13, 0.12, 0.14, P.stainless, 12), -1.63, 1.06, 0.15)); // a saucepan
    add('hobs', 0, lz, lr, ...hobs);
    add('oven', 0, lz, lr, at(box(0.62, 0.42, 0.01, glow('#ff9a48', 0.55)), 0, 1.55, 0.402));
    sources.push({ prop: 'hobs', p: toRoom(0, lz, lr, -2.43, 1.2, 0.15), rise: 0.7, rate: 0.35, k: 0.16 });
    sources.push({ prop: 'steam', p: toRoom(0, lz, lr, 1.4, 1.5, 0), rise: 0.6, rate: 0.25, k: 0.12 }); // the boiler, on low
    // The island (drumGalley's `island`): the veg on its boards, or the sandwiches.
    const iz = F.Z(4.2), ir = F.R(0);
    const veg = [at(box(0.5, 0.02, 0.32, P.white), 0.3, 0.97, 0.12), at(box(0.32, 0.12, 0.22, P.stainless), -0.35, 1.02, 0.05), at(box(0.32, 0.12, 0.22, P.stainless), -0.75, 1.02, 0.05)];
    veg.push(at(box(0.28, 0.02, 0.18, mat('#d86a22')), -0.35, 1.085, 0.05), at(box(0.28, 0.02, 0.18, mat('#5a9a3a')), -0.75, 1.085, 0.05));
    for (let i = 0; i < 5; i++) veg.push(at(cyl(0.018, 0.012, 0.16, mat('#e0742a'), 6), 0.18 + i * 0.05, 0.99, 0.12, 0, 0.3 * i, Math.PI / 2));
    veg.push(at(cyl(0.05, 0.05, 0.07, mat('#d8c890'), 8), 0.48, 1.0, 0.05), at(cyl(0.05, 0.05, 0.07, mat('#a85a8a'), 8), 0.5, 1.0, 0.2));
    add('veg', 1.0, iz, ir, ...veg);
    const sand = [];
    for (const x of [-0.7, -0.1, 0.5]) {
      sand.push(at(box(0.46, 0.02, 0.3, P.stainless), x, 0.975, 0.1));
      for (let i = 0; i < 6; i++) sand.push(at(box(0.1, 0.045, 0.1, mat(i % 2 ? '#e8dcb8' : '#d9c79a')), x - 0.15 + (i % 3) * 0.15, 1.01, 0.03 + Math.floor(i / 3) * 0.14, 0, 0.785, 0));
    }
    add('sandwiches', 1.0, iz, ir, ...sand);
    // The prep counter down the side wall (drumGalley's `prep`): the bread proving, the washing up at its sinks.
    const len = F.D - 4.2, px = F.x1 + 0.4, pz = F.Z(1.6 + len / 2), pr = F.R(Math.PI / 2);
    const dough = [];
    for (const x of [0.8, 1.6]) {
      dough.push(at(box(0.6, 0.02, 0.4, P.stainlessDk), x, 0.96, 0.05));
      for (let i = 0; i < 6; i++) dough.push(at(cyl(0.06, 0.07, 0.06, mat('#ead6a8'), 8), x - 0.18 + (i % 3) * 0.18, 1.0, -0.06 + Math.floor(i / 3) * 0.2));
    }
    add('dough', px, pz, pr, ...dough);
    const wash = [];
    for (let i = 0; i < 3; i++) wash.push(at(cyl(0.12, 0.12, 0.1 + i * 0.04, P.white, 12), -1.7 + i * 0.28, 0.97 + (0.1 + i * 0.04) / 2, 0.1));
    wash.push(at(box(0.36, 0.14, 0.46, mat('#3a4048')), 0.5, 1.02, 0.05), at(box(0.3, 0.2, 0.22, P.stainless), -1.0, 1.02, 0.05));
    add('washing', px, pz, pr, ...wash);
    sources.push({ prop: 'washing', p: toRoom(px, pz, pr, -1.0, 1.05, 0.05), rise: 0.5, rate: 0.3, k: 0.1 });
  }

  if (kind === 'mess') {
    // The servery along the back wall (drumMess's counter): the wells, the urn, the trays, the soup.
    const W = F.x2 - F.x1 - 1.2, sz = F.Z(0.4), sr = F.R(0);
    const wellX = (i) => -W / 2 + 0.8 + i * ((W - 1.6) / 4);
    out.food = [0, 1, 2, 3, 4].map(() => new THREE.MeshLambertMaterial({ color: '#c8a050', flatShading: true }));
    add('food', 0, sz, sr, ...out.food.map((m, i) => at(box(0.44, 0.035, 0.34, m), wellX(i), 0.99, 0)));
    const trays = [];
    for (let i = 0; i < 8; i++) trays.push(at(box(0.36, 0.014, 0.46, mat('#3a4048')), -W / 2 + 0.22, 0.96 + i * 0.016, 0.02));
    add('trays', 0, sz, sr, ...trays);
    add('soup', 0, sz, sr, at(cyl(0.22, 0.2, 0.34, P.stainless, 14), (wellX(3) + wellX(4)) / 2, 1.12, 0.02), at(cyl(0.23, 0.23, 0.02, P.chrome, 14), (wellX(3) + wellX(4)) / 2, 1.3, 0.02), at(box(0.03, 0.3, 0.03, P.chrome), (wellX(3) + wellX(4)) / 2 + 0.12, 1.4, 0.02, 0, 0, -0.4));
    add('urn', 0, sz, sr); // the urn is the set's: its steam is the prop
    const sand = [];
    for (const i of [0, 1, 2]) {
      sand.push(at(box(0.46, 0.02, 0.34, P.stainless), wellX(i), 0.975, 0));
      for (let k = 0; k < 6; k++) sand.push(at(box(0.1, 0.045, 0.1, mat(k % 2 ? '#e8dcb8' : '#d9c79a')), wellX(i) - 0.15 + (k % 3) * 0.15, 1.01, -0.07 + Math.floor(k / 3) * 0.14, 0, 0.785, 0));
    }
    add('sandwiches', 0, sz, sr, ...sand);
    sources.push({ prop: 'urn', p: toRoom(0, sz, sr, W / 2 - 0.4, 1.52, -0.05), rise: 0.5, rate: 0.3, k: 0.09 });
    sources.push({ prop: 'soup', p: toRoom(0, sz, sr, (wellX(3) + wellX(4)) / 2, 1.32, 0.02), rise: 0.6, rate: 0.3, k: 0.13 });
    // What the last meal left on the tables (drumMess's four tables), for the clean down.
    const dirty = [];
    let k = 0;
    for (const v of [2.9, 5.5]) for (const x of [-2.25, 2.25]) {
      for (const dx of [-1.0, 0.1, 0.9]) {
        k++;
        const side = k % 2 ? 0.2 : -0.2;
        dirty.push(at(box(0.34, 0.014, 0.24, mat('#3a4048')), x + dx, 0.773, F.Z(v) + side, 0, k * 0.4, 0));
        dirty.push(at(cyl(0.04, 0.035, 0.09, P.white, 8), x + dx + 0.12, 0.825, F.Z(v) + side - 0.05));
      }
    }
    add('dirty', 0, 0, 0, ...dirty); // (placed in the room's own frame)
    // The menu board over the servery, in front of the set's poster: the day's meals, the one being served picked out.
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 320;
    out.boardCv = cv;
    out.boardTex = new THREE.CanvasTexture(cv);
    out.boardTex.colorSpace = THREE.SRGBColorSpace;
    add('menu', -2.2, F.Z(0.14), F.R(0), at(new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.25), new THREE.MeshLambertMaterial({ map: out.boardTex })), 0, 2.1, 0));
  }

  for (const g of props.values()) bake(g, { floorY: y0 });
  const st = sources.length ? steam(sources) : null;
  if (st) group.add(st.pts);
  if (C.clipPlanes) group.traverse((o) => o.material && [o.material].flat().forEach((m) => (m.clippingPlanes = C.clipPlanes)));
  let t = 0;
  return Object.assign(out, {
    /** Shows the props named in `names` (a period's `show`), the food for meal `key`. */
    show(names, key) {
      const set = new Set(names ?? []);
      for (const [n, g] of props) g.visible = set.has(n);
      if (st) {
        st.on.clear();
        for (const n of set) st.on.add(n);
      }
      if (out.food) out.food.forEach((m, i) => m.color.set((FOOD[key] ?? FOOD.dinner)[i]));
    },
    /** Each frame while the room is drawn: the steam. */
    frame(dt) {
      t += dt;
      if (st) st.frame(t);
    },
    /** The menu board's words: `head` and `lines` ([meal, what, now]). */
    board(head, lines) {
      const cv = out.boardCv;
      if (!cv) return;
      const g = cv.getContext('2d');
      g.fillStyle = '#1c2a22';
      g.fillRect(0, 0, 256, 320);
      g.strokeStyle = '#7a6a4a';
      g.lineWidth = 8;
      g.strokeRect(4, 4, 248, 312);
      g.fillStyle = '#f0ead8';
      g.textAlign = 'center';
      g.font = '700 26px ui-monospace, Menlo, monospace';
      g.fillText(head, 128, 42);
      let y = 84;
      for (const [meal, what, now] of lines) {
        g.fillStyle = now ? '#ffd070' : '#c8d0c0';
        g.font = '700 18px ui-monospace, Menlo, monospace';
        g.fillText(meal.toUpperCase(), 128, y);
        g.font = '400 16px ui-monospace, Menlo, monospace';
        y += 22;
        const words = what.split(' ');
        let row = '';
        for (const w of words) {
          if (g.measureText(`${row} ${w}`).width > 220 && row) g.fillText(row, 128, y), (y += 20), (row = w);
          else row = row ? `${row} ${w}` : w;
        }
        if (row) g.fillText(row, 128, y);
        y += 34;
      }
      out.boardTex.needsUpdate = true;
    }
  });
}
