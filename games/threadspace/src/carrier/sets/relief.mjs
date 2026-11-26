// Relief for the room surfaces (sets/surfaces.mjs `roomSurfaces`): a height map for each wall, deck and deckhead kind,
// drawn in code to the same plan as its colour texture (the same canvas size, the same rivets, rails, seams and vents
// in the same pixels), turned into a tangent-space normal map. And `LIT`: how much sheen each finish has under the
// lamps. Nothing is downloaded. design/SURFACES.md.
//
// Heights are grey levels on a canvas, 128 the plate's face: lighter stands proud, darker is sunk. `normalFrom` blurs
// them a little (a bevel, so an edge catches the light over a few pixels, not one) and takes the slope both ways with
// wrap-round, since the textures repeat.

import * as THREE from 'three';
import { mulberry } from '../../util.mjs';

const lvl = (v) => `rgb(${v},${v},${v})`;
const rivets = (g, pts, v = 215, s = 6) => {
  for (const [x, y] of pts) {
    const r = g.createRadialGradient(x, y, 0, x, y, s * 0.6);
    r.addColorStop(0, lvl(v));
    r.addColorStop(1, lvl(128));
    g.fillStyle = r;
    g.fillRect(x - s / 2 - 1, y - s / 2 - 1, s + 2, s + 2);
  }
};

/** Each wall kind's heights, in the colour texture's pixels (256 × 512, 3 m tall: the kick plate at 0.7 of it). */
const WALLS = {
  panel: (g, w, h) => {
    const kick = h * 0.7;
    g.fillStyle = lvl(128);
    g.fillRect(0, 0, w, h);
    g.fillStyle = lvl(150); // the kick plate stands proud of the panel above
    g.fillRect(0, kick, w, h - kick);
    g.fillStyle = lvl(205); // the rail along its top
    g.fillRect(0, kick - 12, w, 16);
    g.fillStyle = lvl(225);
    g.fillRect(0, kick - 9, w, 6);
    g.strokeStyle = lvl(88); // the upper panel's inset: a groove round it
    g.lineWidth = 3;
    g.strokeRect(14, 22, w - 28, kick - 52);
    g.fillStyle = lvl(70); // seams between panels and under the cove
    g.fillRect(0, 0, 4, h);
    g.fillRect(w - 4, 0, 4, h);
    g.fillRect(0, 0, w, 8);
    rivets(g, [[22, 36], [w - 22, 36], [22, kick - 40], [w - 22, kick - 40], [22, kick + 30], [w - 22, kick + 30], [22, h - 26], [w - 22, h - 26]]);
    g.fillStyle = lvl(80); // the vent in the kick plate: a recess with louvres standing in it
    g.fillRect(w * 0.3, kick + 40, w * 0.4, 46);
    g.fillStyle = lvl(170);
    for (let k = 0; k < 6; k++) g.fillRect(w * 0.32, kick + 44 + k * 7, w * 0.36, 3);
    g.fillStyle = lvl(104); // the joint down the middle
    g.fillRect(w * 0.5 - 1, 30, 2, kick - 70);
  },
  padded: (g, w, h) => {
    const kick = h * 0.72, rows = 3, gap = 7, ph = (kick - 20) / rows;
    g.fillStyle = lvl(70); // the gaps between the pads
    g.fillRect(0, 0, w, h);
    for (let j = 0; j < rows; j++) {
      const x = 8, y = 14 + j * ph, pw = w - 16 - gap, hh = ph - gap;
      // A pad: a pillow, highest in the middle, pulled in at the button and along the stitching.
      const r = g.createRadialGradient(x + pw / 2, y + hh / 2, 6, x + pw / 2, y + hh / 2, Math.max(pw, hh) * 0.62);
      r.addColorStop(0, lvl(205));
      r.addColorStop(0.7, lvl(178));
      r.addColorStop(1, lvl(130));
      g.fillStyle = r;
      g.beginPath();
      g.roundRect(x, y, pw, hh, 18);
      g.fill();
      g.strokeStyle = lvl(140);
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x + pw / 2, y + 10);
      g.lineTo(x + pw - 10, y + hh / 2);
      g.lineTo(x + pw / 2, y + hh - 10);
      g.lineTo(x + 10, y + hh / 2);
      g.closePath();
      g.stroke();
      g.fillStyle = lvl(110);
      g.beginPath();
      g.arc(x + pw / 2, y + hh / 2, 5, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = lvl(140);
    g.fillRect(0, kick, w, h - kick);
    g.fillStyle = lvl(190);
    g.fillRect(0, kick - 4, w, 10);
  },
  bare: (g, w, h) => {
    g.fillStyle = lvl(128);
    g.fillRect(0, 0, w, h);
    // The plate's own unevenness, in the same places as the colour's mottling (the same seed, the same draws).
    const r = mulberry('bare'.length * 31);
    for (let i = 0; i < 260; i++) {
      const up = r() < 0.5, a = 0.03 + r() * 0.05;
      g.fillStyle = `rgba(${up ? '255,255,255' : '0,0,0'},${a * 0.6})`;
      g.fillRect(r() * w, r() * h, 2 + r() * 14, 2 + r() * 14);
    }
    for (const y of [h * 0.34, h * 0.68]) {
      // weld beads, rippled
      g.fillStyle = lvl(185);
      g.fillRect(0, y - 1, w, 5);
      g.fillStyle = lvl(150);
      for (let x = 0; x < w; x += 5) g.fillRect(x, y - 1, 2, 5);
    }
    g.fillStyle = lvl(170); // the flanges at the plate's edges
    g.fillRect(0, 0, 5, h);
    g.fillRect(w - 5, 0, 5, h);
    for (let y = 30; y < h; y += 46) rivets(g, [[14, y], [w - 16, y]], 220);
  },
  tile: (g, w, h) => {
    const kick = h * 0.82, s = w / 8;
    g.fillStyle = lvl(70); // grout
    g.fillRect(0, 0, w, kick);
    g.fillStyle = lvl(160);
    for (let y = 0; y < kick; y += s) for (let x = 0; x < w; x += s) g.fillRect(x + 2.5, y + 2.5, s - 5, s - 5);
    g.fillStyle = lvl(128);
    g.fillRect(0, kick, w, h - kick);
    g.fillStyle = lvl(185);
    g.fillRect(0, kick, w, 5);
    rivets(g, [[20, kick + 30], [w - 20, kick + 30]]);
  }
};

const FLOORS = {
  plate: (g, w, h) => {
    g.fillStyle = lvl(60); // the seams between plates
    g.fillRect(0, 0, w, h);
    for (const [x, y] of [[0, 0], [128, 0], [0, 128], [128, 128]]) {
      g.fillStyle = lvl(140);
      g.fillRect(x + 3, y + 3, 122, 122);
      g.fillStyle = lvl(195); // the tread's raised dots
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) g.fillRect(x + 12 + i * 14 + (j % 2) * 7, y + 12 + j * 14, 4, 2);
      rivets(g, [[x + 10, y + 10], [x + 118, y + 10], [x + 10, y + 118], [x + 118, y + 118]], 210);
    }
  },
  tread: (g, w, h) => {
    g.fillStyle = lvl(110);
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) {
      g.save();
      g.translate(x + 8, y + 8);
      g.rotate(((x + y) / 16) % 2 ? 0.785 : -0.785);
      g.fillStyle = lvl(230);
      g.fillRect(-6, -1.5, 12, 3);
      g.restore();
    }
    g.fillStyle = lvl(55);
    g.fillRect(0, 0, w, 3);
    g.fillRect(0, 0, 3, h);
  },
  nonskid: (g, w, h) => {
    g.fillStyle = lvl(128);
    g.fillRect(0, 0, w, h);
    // the grit, where the colour's flecks are (same seed, same draws): a grain of its own height each
    const r = mulberry('nonskid'.length * 17);
    for (let i = 0; i < 2600; i++) {
      const up = r() < 0.5, a = 0.08 + r() * 0.1;
      g.fillStyle = up ? `rgba(255,255,255,${a * 2.5})` : `rgba(0,0,0,${a * 1.5})`;
      g.fillRect(r() * w, r() * h, 2, 2);
    }
    g.fillStyle = lvl(70);
    for (const p of [0, 128]) (g.fillRect(p, 0, 2, h), g.fillRect(0, p, w, 2));
  }
};

/** The deckhead: a T-bar grid, the panel sunk in it, the vent's slots. */
function ceil(g, w, h) {
  g.fillStyle = lvl(150);
  g.fillRect(0, 0, w, h);
  g.fillStyle = lvl(200);
  g.fillRect(0, 0, w, 6);
  g.fillRect(0, 0, 6, h);
  g.fillStyle = lvl(118);
  g.fillRect(30, 30, 196, 196);
  g.fillStyle = lvl(50);
  for (let k = 0; k < 9; k++) g.fillRect(60, 60 + k * 16, 136, 5);
}

/** How each finish takes the lamps: its sheen (`spec`, the specular colour's grey; `shine`, Phong's exponent) and how
 *  deep its relief reads (`depth`, the normal map's scale). By wall, floor and deckhead kind. */
export const LIT = {
  wall: {
    panel: { spec: 0.04, shine: 60, depth: 1.0 },
    padded: { spec: 0.02, shine: 20, depth: 1.1 },
    bare: { spec: 0.07, shine: 60, depth: 1.0 },
    tile: { spec: 0.08, shine: 100, depth: 0.9 }
  },
  floor: {
    plate: { spec: 0.1, shine: 50, depth: 1.0 },
    tread: { spec: 0.14, shine: 64, depth: 1.0 },
    nonskid: { spec: 0.03, shine: 16, depth: 0.8 }
  },
  ceil: { spec: 0.03, shine: 30, depth: 0.9 }
};

const cache = new Map();

/** The normal map for a kind: `part` 'wall', 'floor' or 'ceil'. Cached: one texture per kind for every room. */
export function reliefOf(part, kind) {
  const key = `${part}|${kind}`;
  if (cache.has(key)) return cache.get(key);
  const [w, h, draw] = part === 'wall' ? [256, 512, WALLS[kind]] : part === 'floor' ? [256, 256, FLOORS[kind]] : [256, 256, ceil];
  const t = draw ? normalFrom(w, h, draw) : null;
  cache.set(key, t);
  return t;
}

/** Draws heights with `draw(g, w, h)`, blurs them a pixel, and makes the tangent-space normal map: +x along the
 *  texture's u, +y along its v (up the canvas, as the texture is flipped), wrapping at the edges. */
function normalFrom(w, h, draw, strength = 2.2) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  draw(g, w, h);
  const src = g.getImageData(0, 0, w, h).data;
  let H = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) H[i] = src[i * 4] / 255;
  H = blur(H, w, h);
  const out = g.createImageData(w, h), d = out.data;
  for (let y = 0; y < h; y++) {
    const yu = ((y - 1 + h) % h) * w, yd = ((y + 1) % h) * w, yr = y * w;
    for (let x = 0; x < w; x++) {
      const xl = (x - 1 + w) % w, xr = (x + 1) % w;
      // Sobel
      const dx = H[yu + xr] + 2 * H[yr + xr] + H[yd + xr] - H[yu + xl] - 2 * H[yr + xl] - H[yd + xl];
      const dy = H[yd + xl] + 2 * H[yd + x] + H[yd + xr] - H[yu + xl] - 2 * H[yu + x] - H[yu + xr];
      // Up the canvas is +v, so the slope along v is minus the slope down the rows.
      let nx = -dx * strength, ny = dy * strength, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      (nx /= l), (ny /= l), (nz /= l);
      const o = (yr + x) * 4;
      d[o] = (nx * 0.5 + 0.5) * 255;
      d[o + 1] = (ny * 0.5 + 0.5) * 255;
      d[o + 2] = (nz * 0.5 + 0.5) * 255;
      d[o + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; // data, not colour
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** A 3 × 3 box blur with wrap-round: a bevel a pixel wide on every edge. */
function blur(H, w, h) {
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += H[((y + j + h) % h) * w + ((x + i + w) % w)];
    o[y * w + x] = s / 9;
  }
  return o;
}
