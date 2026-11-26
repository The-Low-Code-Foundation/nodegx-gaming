// Wear and grime where people go (design/SURFACES.md): decals on one atlas, placed from the layout, never by chance.
//
// - Where there is weight (a drum, the first carrier's decks), people walk: a worn lane down a passage (round the ring
//   in a drum), a threshold patch inside every doorway, a trail in from each door and a worn patch where someone works
//   or sits (`I.spots`, the sets' own marks).
// - Weightless (the fixed hull, the cutter), people pull themselves along: a hand smudge on the wall behind every rail,
//   door handle and station handle (`I.holds`, weightless.mjs), boot marks round the deck's and the deckhead's handles,
//   push-off scuffs on the walls, the deck and the deckhead by every door.
// - By trade: grease behind and in front of the galley's work places, oil round a machinery space's, streaks and rust
//   tears down its walls, and dirt tracked out on the passage's deck by their doors.
//
// Every decal is a quad on one unlit material (`wearMat`) that multiplies what is under it: mid grey (128) leaves the
// surface as it is, darker is dirt, lighter is metal rubbed bright. No depth write, so a decal costs one
// texture read per pixel it covers, and all of a deck's (or a drum segment's) bake into one mesh. Variety comes from a
// hash of where a decal is, so a room looks the same every time and nothing draws from Math.random (the scripted checks
// seed it).

import * as THREE from 'three';
import { mulberry } from '../../util.mjs';
import { lookKey, FLAT } from './surfaces.mjs';

const S = 1024; // the atlas
const UP = 0.02, OFF = 0.112; // a decal's height over the deck (above the floor lines' paint), and out from a wall's line

/** The atlas's cells: x, y, w, h in canvas pixels. */
const CELL = {
  lane: [0, 0, 512, 128], // a worn lane, tiles end to end along u
  trail: [512, 0, 512, 128], // a narrower trail, tiles along u
  threshold: [0, 128, 256, 256],
  boots: [256, 128, 256, 256],
  spot: [512, 128, 256, 256],
  dirt: [768, 128, 256, 256],
  grease: [0, 384, 256, 256],
  oil: [256, 384, 256, 256],
  hand: [512, 384, 256, 128],
  handB: [512, 512, 256, 128],
  streak: [768, 384, 128, 256],
  rust: [896, 384, 128, 256]
};

// --- the atlas -------------------------------------------------------------------------------------------------------

/** How hard each cell is pushed from neutral: what reads as dirt through the tone mapping, not as a stain. */
const GAIN = { lane: 1.8, trail: 1.8, threshold: 1.7, boots: 1.5, spot: 1.4, dirt: 1.4, grease: 1.5, oil: 1.1, hand: 1.6, handB: 1.6, streak: 1.4, rust: 1.3 };

/** Multiplies a cell's departure from neutral (128) by `gain` and by `mask(u, v)` (0 to 1 over the cell), so it reads
 *  through the lamps and fades to nothing at its edges, and quads overlap without seams. */
function feather(g, cellName, mask, gain = 1) {
  const [x, y, w, h] = CELL[cellName];
  const im = g.getImageData(x, y, w, h), d = im.data;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = mask((i + 0.5) / w, (j + 0.5) / h) * (GAIN[cellName] ?? gain), o = (j * w + i) * 4;
    for (let c = 0; c < 3; c++) d[o + c] = Math.max(40, Math.min(190, 128 + (d[o + c] - 128) * k));
    d[o + 3] = 255;
  }
  g.putImageData(im, x, y);
}
const smooth = (e0, e1, t) => {
  const k = Math.max(0, Math.min(1, (t - e0) / (e1 - e0)));
  return k * k * (3 - 2 * k);
};
/** 1 inside, fading to 0 at the cell's inscribed circle over the outer `a` of its radius. */
const round = (u, v, a = 0.3) => smooth(0, a, 1 - Math.hypot((u - 0.5) / 0.5, (v - 0.5) / 0.5));
const band = (v, a = 0.3) => smooth(0, a, v) * smooth(0, a, 1 - v);
const rgb = (r, g, b, a = 1) => `rgba(${r},${g},${b},${a})`;

/** A soft blot: a radial gradient from `c` to clear. */
function blot(g, x, y, r, c) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, c);
  gr.addColorStop(1, c.replace(/[\d.]+\)$/, '0)'));
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Strokes that tile along u: drawn again a cell's width either side, clipped to the cell. */
function tiled(g, [x, y, w, h], fn) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  for (const dx of [-w, 0, w]) {
    g.save();
    g.translate(x + dx, y);
    fn(g, w, h);
    g.restore();
  }
  g.restore();
}

function drawAtlas(g) {
  g.fillStyle = rgb(128, 128, 128);
  g.fillRect(0, 0, S, S);
  // The lane: dirt ground in where the feet go, rubbed bright in streaks down the middle, the black of soles.
  for (const [key, wide] of [['lane', 1], ['trail', 0.6]]) {
    const r = mulberry(key === 'lane' ? 11 : 12);
    tiled(g, CELL[key], (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, rgb(128, 128, 128));
      gr.addColorStop(0.5 - 0.25 * wide, rgb(114, 111, 107));
      gr.addColorStop(0.5, rgb(118, 116, 113));
      gr.addColorStop(0.5 + 0.25 * wide, rgb(114, 111, 107));
      gr.addColorStop(1, rgb(128, 128, 128));
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90 * wide; i++) {
        const x = r() * w, y = h * (0.5 + (r() - 0.5) * 0.7 * wide), l = 8 + r() * 40;
        g.strokeStyle = r() < 0.6 ? rgb(60, 58, 56, 0.25 + r() * 0.3) : rgb(175, 175, 178, 0.3);
        g.lineWidth = 1 + r() * 2.5;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + l, y + (r() - 0.5) * 5);
        g.stroke();
      }
    });
    feather(g, key, (u, v) => band(v, 0.4));
  }
  // A doorway's threshold: a scuffed blot, rubbed bright where every foot lands.
  {
    const [x, y, w, h] = CELL.threshold, r = mulberry(21);
    blot(g, x + w / 2, y + h / 2, w * 0.48, rgb(100, 96, 92, 1));
    blot(g, x + w / 2, y + h / 2, w * 0.4, rgb(100, 96, 92, 0.6));
    blot(g, x + w / 2, y + h / 2, w * 0.18, rgb(140, 140, 142, 0.5));
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = rgb(55, 52, 50, 0.2 + r() * 0.3);
      g.lineWidth = 1 + r() * 3;
      const px = x + w * (0.2 + r() * 0.6), py = y + h * (0.2 + r() * 0.6);
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + (r() - 0.5) * 50, py + (r() - 0.5) * 18);
      g.stroke();
    }
    feather(g, 'threshold', (u, v) => round(u, v, 0.5));
  }
  // Boots: black rubber marks where soles push off or brace, some smeared.
  {
    const [x, y, w, h] = CELL.boots, r = mulberry(31);
    for (let i = 0; i < 14; i++) {
      g.save();
      g.translate(x + w * (0.18 + r() * 0.64), y + h * (0.18 + r() * 0.64));
      g.rotate(r() * Math.PI);
      g.fillStyle = rgb(50, 48, 47, 0.25 + r() * 0.35);
      g.beginPath();
      g.ellipse(0, 0, 10 + r() * 16, 5 + r() * 7, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = rgb(60, 58, 56, 0.25);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(18 + r() * 30, (r() - 0.5) * 8);
      g.stroke();
      g.restore();
    }
    feather(g, 'boots', (u, v) => round(u, v, 0.4));
  }
  // Where someone stands to work or sits: rubbed bright in the middle, a dirty ring round it.
  {
    const [x, y, w, h] = CELL.spot;
    blot(g, x + w / 2, y + h / 2, w * 0.46, rgb(104, 100, 96, 1));
    blot(g, x + w / 2, y + h / 2, w * 0.22, rgb(142, 142, 144, 0.6));
    feather(g, 'spot', (u, v) => round(u, v, 0.4));
  }
  // Dirt: a cloud of small dark specks, as tracked out of a dirty space.
  {
    const [x, y, w, h] = CELL.dirt, r = mulberry(41);
    for (let i = 0; i < 260; i++) blot(g, x + w * (0.1 + r() * 0.8), y + h * (0.1 + r() * 0.8), 3 + r() * 12, rgb(80, 72, 62, 0.15 + r() * 0.3));
    feather(g, 'dirt', (u, v) => round(u, v, 0.5));
  }
  // Grease: yellow-brown spatter, thicker in the middle, with runs.
  {
    const [x, y, w, h] = CELL.grease, r = mulberry(51);
    blot(g, x + w / 2, y + h / 2, w * 0.45, rgb(104, 96, 70, 0.8));
    for (let i = 0; i < 120; i++) blot(g, x + w * (0.12 + r() * 0.76), y + h * (0.12 + r() * 0.76), 2 + r() * 7, rgb(78, 68, 40, 0.3 + r() * 0.4));
    for (let i = 0; i < 6; i++) {
      const px = x + w * (0.2 + r() * 0.6), py = y + h * (0.35 + r() * 0.2);
      g.fillStyle = rgb(88, 78, 50, 0.4);
      g.fillRect(px, py, 2 + r() * 2, 30 + r() * 50);
    }
    feather(g, 'grease', (u, v) => round(u, v, 0.45));
  }
  // Oil: a dark stain with a darker rim where it dried, and a drip or two.
  {
    const [x, y, w, h] = CELL.oil, r = mulberry(61);
    for (let i = 0; i < 5; i++) {
      const px = x + w * (0.3 + r() * 0.4), py = y + h * (0.3 + r() * 0.4), rr = w * (0.1 + r() * 0.16);
      blot(g, px, py, rr, rgb(70, 70, 74, 0.7));
      g.strokeStyle = rgb(50, 50, 54, 0.35);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(px, py, rr * 0.7, 0, Math.PI * 2);
      g.stroke();
    }
    for (let i = 0; i < 30; i++) blot(g, x + w * (0.15 + r() * 0.7), y + h * (0.15 + r() * 0.7), 2 + r() * 5, rgb(50, 50, 55, 0.5));
    feather(g, 'oil', (u, v) => round(u, v, 0.4));
  }
  // Hands: a greasy smudge along a bar, heaviest in the middle where most hands go.
  for (const [key, seed] of [['hand', 71], ['handB', 72]]) {
    const [x, y, w, h] = CELL[key], r = mulberry(seed);
    for (let i = 0; i < 40; i++) {
      const px = x + w * (0.15 + r() * 0.7), py = y + h * (0.3 + r() * 0.4);
      g.save();
      g.translate(px, py);
      g.rotate((r() - 0.5) * 0.8);
      g.fillStyle = rgb(92, 88, 84, 0.12 + r() * 0.18);
      g.beginPath();
      g.ellipse(0, 0, 10 + r() * 14, 6 + r() * 8, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    feather(g, key, (u, v) => band(u, 0.25) * band(v, 0.45));
  }
  // Streaks running down from the deckhead (condensate, dirt washed down), and rust tears from a seam.
  for (const [key, seed, c] of [['streak', 81, [88, 86, 82]], ['rust', 82, [150, 98, 64]]]) {
    const [x, y, w, h] = CELL[key], r = mulberry(seed);
    for (let i = 0; i < 9; i++) {
      const px = x + w * (0.15 + r() * 0.7), top = y + h * r() * 0.15, len = h * (0.4 + r() * 0.55);
      const gr = g.createLinearGradient(0, top, 0, top + len);
      gr.addColorStop(0, rgb(...c, 0.65));
      gr.addColorStop(1, rgb(...c, 0));
      g.fillStyle = gr;
      g.fillRect(px, top, 2 + r() * 5, len);
    }
    blot(g, x + w / 2, y + 10, w * 0.35, rgb(...c, 0.5));
    feather(g, key, (u, v) => band(u, 0.3) * smooth(0, 0.05, v) * smooth(0, 0.3, 1 - v));
  }
}

let atlas = null;
/** The one wear material (made on first use, so a page without rooms never draws the atlas). */
export function wearMat() {
  if (atlas) return atlas.material;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  drawAtlas(g);
  const map = new THREE.CanvasTexture(c);
  // The values are factors on the picture as you see it: decoded from sRGB, so 100 darkens what is under it to about
  // 100/128 on screen whatever the light (a linear factor would barely show in shadow). `color` puts 128 at exactly ×1.
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mid = new THREE.Color().setRGB(128 / 255, 128 / 255, 128 / 255, THREE.SRGBColorSpace).r; // 128 in linear terms
  const material = new THREE.MeshBasicMaterial({
    map, color: new THREE.Color().setScalar(1 / (2 * mid)),
    transparent: true, depthWrite: false, toneMapped: false, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, // src·dst + dst·src: dst × 2·src
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4
  });
  material.userData.wear = true;
  atlas = { c, map, material };
  return material;
}

// --- quads -----------------------------------------------------------------------------------------------------------

/** A w × h quad on `cell`, facing +z, u along x. `flip` (0–3) mirrors it across u and/or v for variety. */
function quad(cell, w, h, flip = 0) {
  const [x, y, cw, ch] = CELL[cell];
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  const u0 = (x + 0.5) / S, u1 = (x + cw - 0.5) / S, v0 = 1 - (y + ch - 0.5) / S, v1 = 1 - (y + 0.5) / S;
  for (let i = 0; i < uv.count; i++) {
    let u = uv.getX(i), v = uv.getY(i);
    if (flip & 1) u = 1 - u;
    if (flip & 2) v = 1 - v;
    uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
  }
  return new THREE.Mesh(geo, wearMat());
}

/** A hash of a place, for a decal's own variety: the same spot always gets the same. */
const hash = (...n) => mulberry(Math.abs(Math.round(n.reduce((s, v, i) => s * 31 + v * (i + 7) * 97, 17))) % 2147483647);

/** The round blots (a threshold, boot marks, tracked dirt, a worn spot): parked 26 November 2026. Play-testing read them
 *  as dark circles at every doorway, not as wear. The long strips (lanes, trails), the hand smudges behind the rails,
 *  and the galley's and machinery spaces' grime stay. Take a cell out of this set to bring it back. */
export const PARKED = new Set(['threshold', 'boots', 'spot', 'dirt']);

/** On the deck at (x, z): u along `ang` (radians about y from +x). */
function onDeck(I, cell, x, z, w, d, ang = 0, flip = 0, y = I.floorY + UP) {
  if (PARKED.has(cell)) return;
  const m = quad(cell, w, d, flip);
  m.rotation.order = 'YXZ';
  m.rotation.set(-Math.PI / 2, ang, 0);
  m.position.set(x, y, z);
  I.group.add(m);
}
/** On the deckhead at (x, z), facing down. */
function onHead(I, cell, x, z, y, w, d, ang = 0, flip = 0) {
  if (PARKED.has(cell)) return;
  const m = quad(cell, w, d, flip);
  m.rotation.order = 'YXZ';
  m.rotation.set(Math.PI / 2, ang, 0);
  m.position.set(x, y - UP, z);
  I.group.add(m);
}
/** On a wall facing `n` ([nx, nz], one axis), centred at (x, y, z). */
function onWall(I, cell, x, y, z, n, w, h, flip = 0) {
  if (PARKED.has(cell)) return;
  const m = quad(cell, w, h, flip);
  m.rotation.y = Math.atan2(n[0], n[1]);
  m.position.set(x, y, z);
  I.group.add(m);
}
/** A strip of `cell` (a tiling one) on the deck from (x0, z0) to (x1, z1), `w` wide, in tiles about `tile` long. */
function strip(I, cell, x0, z0, x1, z1, w, tile = 1.6) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  if (len < 0.2) return;
  const n = Math.max(1, Math.round(len / tile)), l = len / n, ang = Math.atan2(-(z1 - z0), x1 - x0);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    onDeck(I, cell, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, l + 0.002, w, ang);
  }
}

// --- the room's shape ------------------------------------------------------------------------------------------------

/** The room's four walls: the wall's line, its run (a0..b0), whether it runs along x, the way into the room. */
function walls(c) {
  const [x1, x2] = c.x, [z1, z2] = c.z;
  return {
    n: { line: z1, a0: x1, b0: x2, alongX: true, inward: 1 },
    s: { line: z2, a0: x1, b0: x2, alongX: true, inward: -1 },
    w: { line: x1, a0: z1, b0: z2, alongX: false, inward: 1 },
    e: { line: x2, a0: z1, b0: z2, alongX: false, inward: -1 }
  };
}
/** A point `t` along wall `W` and `s` in from its line, as [x, z]. */
const onW = (W, t, s) => (W.alongX ? [t, W.line + W.inward * s] : [W.line + W.inward * s, t]);
/** The wall's face normal, into the room, as [nx, nz]. */
const nOf = (W) => (W.alongX ? [0, W.inward] : [W.inward, 0]);
/** The stretches of wall `W` with no opening in them, at least `min` long. */
function solid(W, open, min = 0.4) {
  const out = [];
  let cur = W.a0;
  for (const o of [...open].sort((p, q) => p.a - q.a)) {
    if (o.a - cur >= min) out.push([cur, o.a]);
    cur = Math.max(cur, o.b);
  }
  if (W.b0 - cur >= min) out.push([cur, W.b0]);
  return out;
}

const MACHINE = new Set(['engineering', 'aux', 'life-support', 'power', 'water', 'repair', 'cooling', 'reactor', 'drive', 'heat']);
const GALLEY = new Set(['galley', 'scullery']);
/** What a room makes dirty: 'galley', 'machine', or null. */
export const grimeOf = (c) => (GALLEY.has(c.id) ? 'galley' : MACHINE.has(c.system) || c.id === 'eng-room' ? 'machine' : null);

// --- the rules -------------------------------------------------------------------------------------------------------

/** Wear and grime for room `c` of Interior `I` (after its furniture, its holds and, in a drum, `I.spots`): by whether
 *  people walk or float here, and what the room is for. `open` is its openings per side (layout.mjs). `doors`: where
 *  this room's doors lead, [{ side, x, z, w, to }] (the door's middle on this room's wall; wayfinding.mjs `portals`,
 *  or a drum corridor's own). */
export function wearRoom(C, I, c, open, doors = C.ways?.portals.get(c.id) ?? []) {
  if (FLAT || c.vacuum || c.system === 'hangar') return; // `?surfaces=flat`: none; the airless hangar: its own (sets/hangar.mjs)
  if (c.float) floated(I, c, open);
  else walked(I, c, open);
  dirt(I, c, doors.filter((p) => p.kind === 'door' && grimeOf(typeof p.to === 'string' ? C.rooms.get(p.to) ?? {} : p.to)));
  const kind = grimeOf(c);
  if (kind === 'galley') galley(I, c, open);
  else if (kind === 'machine') machine(I, c, open);
}

const isPassage = (c) => c.system === 'corridor';

/** Feet: lanes, thresholds, trails and work places. */
function walked(I, c, open) {
  const ws = walls(c);
  const [x1, x2] = c.x, [z1, z2] = c.z, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  const alongZ = z2 - z1 >= x2 - x1;
  if (isPassage(c)) {
    // Down the middle, the length of the passage; round a drum's ring corridor that is along x (open at both ends).
    const ring = open.w.some((o) => o.kind === 'open');
    const axisX = ring || !alongZ;
    const span = axisX ? z2 - z1 : x2 - x1, w = Math.min(1.3, span * 0.45);
    if (axisX) strip(I, 'lane', x1, cz, x2, cz, w, ring ? (x2 - x1) / Math.max(1, Math.round((x2 - x1) / 1.6)) : 1.6);
    else strip(I, 'lane', cx, z1, cx, z2, w);
    // And off it to each door in its long walls.
    for (const [side, W] of Object.entries(ws)) for (const o of open[side]) {
      if (o.kind !== 'door') continue;
      const t = (o.a + o.b) / 2, [ex, ez] = onW(W, t, 0.1), [mx, mz] = axisX ? [ex, cz] : [cx, ez];
      if ((axisX && !W.alongX) || (!axisX && W.alongX)) continue; // a door across the passage's end: the lane runs to it
      strip(I, 'trail', mx, mz, ex, ez, Math.min(0.9, o.b - o.a));
      const [px, pz] = onW(W, t, -0.6); // through the doorway, into the gap a drum room's doorway crosses
      onDeck(I, 'threshold', px, pz, o.b - o.a + 0.3, 1.3, W.alongX ? 0 : Math.PI / 2);
    }
    return;
  }
  // A room: a threshold inside each door and a trail in toward the middle; a worn patch at each place someone works.
  const spots = (I.spots ?? []).filter((s) => s.room === c.id);
  for (const [side, W] of Object.entries(ws)) for (const o of open[side]) {
    if (o.kind !== 'door') continue;
    const t = (o.a + o.b) / 2, depth = W.alongX ? z2 - z1 : x2 - x1;
    const [tx, tz] = onW(W, t, 0.55);
    onDeck(I, 'threshold', tx, tz, o.b - o.a + 0.4, 1.2, W.alongX ? 0 : Math.PI / 2, hash(tx, tz)() * 4);
    const [a, b] = [onW(W, t, 0.9), onW(W, t, Math.max(1.2, depth * 0.62))];
    strip(I, 'trail', a[0], a[1], b[0], b[1], 0.75);
  }
  const k = spots.length > 10 ? 0.75 : 1; // a crowded room: smaller patches
  for (const s of spots) {
    const f = [-Math.sin(s.yaw), -Math.cos(s.yaw)]; // the way they face: they stand a little back from it
    onDeck(I, 'spot', s.x - f[0] * 0.05, s.z - f[1] * 0.05, 0.9 * k, 0.9 * k, s.yaw, hash(s.x, s.z)() * 4);
  }
}

/** Hands and boots: smudges behind the holds, boot marks round the deck's and deckhead's handles, scuffs by the doors. */
function floated(I, c, open) {
  const h = c.h ?? 3, y = I.floorY;
  for (const hd of (I.holds ?? []).filter((q) => q.room === c.id && !q.free)) {
    const mid = new THREE.Vector3().addVectors(hd.a, hd.b).multiplyScalar(0.5);
    const d = new THREE.Vector3().subVectors(hd.b, hd.a), n = hd.n;
    if (Math.abs(n.y) > 0.5) {
      // A handle on the deck or the deckhead: the soles that brace on it and push off round it.
      const r = hash(mid.x, mid.z, n.y);
      const ang = Math.abs(d.x) > Math.abs(d.z) ? 0 : Math.PI / 2;
      if (n.y > 0) onDeck(I, 'boots', mid.x, mid.z, 1.3, 1.1, ang, r() * 4);
      else onHead(I, 'boots', mid.x, mid.z, y + h, 1.3, 1.1, ang, r() * 4);
      continue;
    }
    if (hd.kind === 'foot') continue;
    // On a wall (or a console's face): the smudge on the surface behind the bar, along it.
    const p = mid.clone().addScaledVector(n, -0.078), vertical = Math.abs(d.y) > 0.5;
    const nn = Math.abs(n.x) > Math.abs(n.z) ? [Math.sign(n.x), 0] : [0, Math.sign(n.z)];
    const cell = hash(p.x, p.y, p.z)() < 0.5 ? 'hand' : 'handB';
    const m = quad(cell, hd.len + 0.35, 0.32, hash(p.z, p.x)() * 4);
    m.rotation.order = 'YXZ';
    m.rotation.set(0, Math.atan2(nn[0], nn[1]), vertical ? Math.PI / 2 : 0);
    m.position.copy(p);
    I.group.add(m);
  }
  // Push-off scuffs by each door: on the wall either side of it, and on the deck and the deckhead in front.
  const ws = walls(c);
  for (const [side, W] of Object.entries(ws)) for (const o of open[side]) {
    if (o.kind !== 'door') continue;
    const n = nOf(W), t = (o.a + o.b) / 2;
    for (const [e, t2] of [[-1, o.a - 0.45], [1, o.b + 0.45]]) {
      if (t2 < W.a0 + 0.3 || t2 > W.b0 - 0.3) continue;
      if (open[side].some((q) => q !== o && q.a < t2 + 0.4 && q.b > t2 - 0.4)) continue;
      const r = hash(t2, W.line, e);
      const [x, z] = onW(W, t2, OFF);
      onWall(I, 'boots', x, y + 0.5 + r() * 1.6, z, n, 0.7, 0.8, r() * 4);
      if (r() < 0.6) onWall(I, 'boots', x, y + 0.35 + r() * 0.5, z, n, 0.6, 0.6, r() * 4);
    }
    const [dx, dz] = onW(W, t, 0.6), ang = W.alongX ? 0 : Math.PI / 2;
    onDeck(I, 'boots', dx, dz, o.b - o.a + 0.5, 1.0, ang, hash(dx, dz)() * 4);
    onHead(I, 'boots', dx, dz, y + h, o.b - o.a + 0.3, 0.9, ang, hash(dz, dx)() * 4);
  }
}

/** Dirt tracked out of a galley or a machinery space onto this room's deck by the door into it. */
function dirt(I, c, doors) {
  if (grimeOf(c)) return; // dirty enough already
  const ws = walls(c);
  for (const p of doors) {
    const W = ws[p.side], t = W.alongX ? p.x : p.z, r = hash(p.x, p.z);
    const [x, z] = onW(W, t, 0.85);
    onDeck(I, 'dirt', x, z, (p.w ?? 1.2) + 0.8, 1.7, W.alongX ? 0 : Math.PI / 2, r() * 4);
  }
}

/** Grease where the cooks work: on the deck at each work place, and up the wall they face if it is near (the
 *  splashback over the cooking line, whose three places are the hobs, the oven and the boiler: sets/drum-sets.mjs). */
function galley(I, c, open) {
  const y = I.floorY, ws = walls(c);
  const spots = (I.spots ?? []).filter((s) => s.room === c.id && s.pose === 'workTable');
  for (const s of spots) {
    const r = hash(s.x, s.z);
    onDeck(I, 'grease', s.x, s.z, 1.1, 1.0, s.yaw, r() * 4);
    // The wall they face, if it is near: march along their facing to the room's box.
    const f = [-Math.sin(s.yaw), -Math.cos(s.yaw)];
    for (const W of Object.values(ws)) {
      const nf = W.alongX ? f[1] * W.inward : f[0] * W.inward;
      if (nf > -0.7) continue; // not facing this wall
      const dist = Math.abs((W.alongX ? s.z : s.x) - W.line);
      if (dist > 1.8) continue;
      const t = W.alongX ? s.x : s.z, [x, z] = onW(W, t, OFF);
      onWall(I, 'grease', x, y + 1.35, z, nOf(W), 1.3, 0.9, r() * 4);
    }
  }
  void open;
}

/** Oil and streaks in a machinery space: oil on the deck at each work place and along the foot of each long wall
 *  every few metres (where the machines stand), streaks down from the deckhead, rust tears on bare plate. */
function machine(I, c, open) {
  const y = I.floorY, h = c.h ?? 3, ws = walls(c), bare = lookKey(c) === 'work';
  for (const s of (I.spots ?? []).filter((q) => q.room === c.id)) onDeck(I, 'oil', s.x, s.z, 1.0, 1.0, s.yaw, hash(s.x, s.z)() * 4);
  for (const [side, W] of Object.entries(ws)) for (const [a, b] of solid(W, open[side])) {
    for (let t = a + 0.9; t < b - 0.5; t += 2.4) {
      const r = hash(t, W.line, h);
      if (r() < 0.55) {
        const [x, z] = onW(W, t, 0.55 + r() * 0.3);
        onDeck(I, 'oil', x, z, 0.8 + r() * 0.5, 0.8 + r() * 0.4, r() * Math.PI, r() * 4);
      }
      const [wx, wz] = onW(W, t + 0.6, OFF);
      onWall(I, bare && r() < 0.5 ? 'rust' : 'streak', wx, y + h - 0.85, wz, nOf(W), 0.45, 1.4, r() < 0.5 ? 0 : 1);
    }
  }
}
