// Stencils that say true things (design/SURFACES.md): sprayed paint, lit like the wall it is on, every word read off
// the layout. On their own atlas (`C.stencils`, a decor.mjs SignAtlas whose pages are a lit, alpha-tested material), so
// a deck's (or a drum segment's) stencils bake into one mesh.
//
// - `stencilRoom`: the compartment's number inside every room beside each door, in the navy's form
//   deck-frame-position-use (`compartmentNo`), and the room's name under it.
// - `pipeMarker`: a marker band round a passage's deckhead pipe with its system's name, and the flow where the layout
//   says it (propellant runs aft to the drive).
// - `ladderStencil`: on the deck at a ladder's foot, the deck it goes to.
// - `ringStencil`: on a ring corridor's deck, the segment and which way the drum turns.

import * as THREE from 'three';
import { SignAtlas } from '../../decor.mjs';
import { mulberry } from '../../util.mjs';
import { lookOf } from './surfaces.mjs';
import { frameOf } from '../wayfinding.mjs';

const PPM = 200; // stencil pixels a metre
const DARK = '#24272b', LIGHT = '#dcd7c9', YELLOW = '#d6ae3c';
const FONT = (px, w = 800) => `${w} ${Math.round(px)}px ui-monospace, Menlo, Consolas, monospace`;

/** The ship's stencil atlas (one per built ship). */
export function stencilAtlas(C) {
  return (C.stencils ??= new SignAtlas(1024, {
    material: (map) => {
      const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
      m.userData.stencil = true;
      return m;
    }
  }));
}

/** Paint, the way a stencil leaves it: the letters with a bridge across them, the edges a little worn. `lines` are
 *  [text, size (share of the cell's height), y (share)]; drawn in `color` on nothing. */
function spray(g, pw, ph, lines, color, seed) {
  g.clearRect(0, 0, pw, ph);
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const [text, size, y] of lines) {
    let px = ph * size;
    g.font = FONT(px);
    const wide = g.measureText(text).width;
    if (wide > pw * 0.94) (px *= (pw * 0.94) / wide), (g.font = FONT(px));
    g.fillText(text, pw / 2, ph * y);
    // the stencil's bridges: a thin gap across each line of letters
    g.clearRect(0, ph * y - px * 0.04, pw, Math.max(1, px * 0.07));
  }
  // worn: flecks of paint gone
  const r = mulberry(seed);
  for (let i = 0; i < (pw * ph) / 260; i++) g.clearRect(r() * pw, r() * ph, 1 + r() * 2.5, 1 + r() * 2.5);
}

/** A plane on the atlas, drawn once per `key`: the same label again (a pipe's marker, a ladder's deck) shares the
 *  cell, so a page is not filled with copies. */
function cell(C, key, w, h, draw, ppm = PPM) {
  const done = (C.stencilCells ??= new Map());
  const was = done.get(key);
  if (was) return new THREE.Mesh(was.geometry.clone(), was.material);
  const m = stencilAtlas(C).plane(w, h, draw, ppm);
  done.set(key, m);
  return new THREE.Mesh(m.geometry.clone(), m.material);
}

const seedOf = (s) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

// --- the compartment's number ----------------------------------------------------------------------------------------

/** The use letter: C control, L living (and passages), E machinery, A stores, M ammunition, Q the rest. */
const USE = {
  bridge: 'C', sensors: 'C', flight: 'C',
  quarters: 'L', mess: 'L', medical: 'L', welfare: 'L', corridor: 'L',
  engineering: 'E', aux: 'E', 'life-support': 'E', power: 'E', water: 'E', repair: 'E', cooling: 'E', reactor: 'E', drive: 'E', heat: 'E',
  stores: 'A', armoury: 'M', magazine: 'M', turret: 'M'
};

/** A compartment's number, deck-frame-position-use: `3-112-0-C` is deck 3, frame 112 (its forward bulkhead, metres aft
 *  of the stem), on the centreline, a control space. Off the centreline, odd is starboard and even is port. A drum
 *  room's deck is its drum and deck (`AO`, the forward drum's outer deck) and its position its segment. */
export function compartmentNo(C, c) {
  const fr = frameOf(C.L, c.z[0]), use = USE[c.system] ?? 'Q';
  if (c.drum) return `${String(c.half).toUpperCase()}${String(c.ring ?? '').toUpperCase()}-${fr}-${c.seg}-${use}`;
  const pos = c.x[0] < -0.05 && c.x[1] > 0.05 ? 0 : (c.x[0] + c.x[1]) / 2 > 0 ? 1 : 2;
  return `${c.deck}-${fr}-${pos}-${use}`;
}

/** Inside room `c`, beside each of its doors at eye height: its number and its name, on whichever side of the door
 *  the wall is clear (no frame, screen, poster or tall furniture in the way). Not in a passage (its frame plates say
 *  where it is: wayfinding.mjs) nor the airless hangar. */
export function stencilRoom(C, I, c, open) {
  if (c.system === 'corridor' || c.system === 'hangar' || c.vacuum) return;
  const no = compartmentNo(C, c), name = c.name.toUpperCase();
  const paint = lookOf(c).wall === 'padded' ? LIGHT : DARK;
  const y = I.floorY, [x1, x2] = c.x, [z1, z2] = c.z;
  const alongZ = z2 - z1 >= x2 - x1, span = alongZ ? z2 - z1 : x2 - x1, c0 = alongZ ? (z1 + z2) / 2 : (x1 + x2) / 2;
  const frames = [];
  for (let t = -span / 2 + 1.5; t < span / 2 - 0.5; t += 3) frames.push(c0 + t); // sets/structure.mjs `dressRoom`
  const walls = { n: [z1, x1, x2, true, 1], s: [z2, x1, x2, true, -1], w: [x1, z1, z2, false, 1], e: [x2, z1, z2, false, -1] };
  const W = 0.78, H = 0.24;
  for (const [side, [line, a0, b0, alongX, inward]] of Object.entries(walls)) {
    const long = alongX !== alongZ;
    for (const o of open[side]) {
      if (o.kind !== 'door') continue;
      const ok = (t) => {
        if (t - W / 2 < a0 + 0.15 || t + W / 2 > b0 - 0.15) return false;
        if (open[side].some((q) => q.a < t + W / 2 + 0.1 && q.b > t - W / 2 - 0.1)) return false;
        if (long && frames.some((f) => Math.abs(f - t) < W / 2 + 0.12)) return false;
        if ((I.onWalls ?? []).some((m) => Math.abs((alongX ? m.x : m.z) - t) < m.w / 2 + W / 2 && Math.abs((alongX ? m.z : m.x) - line) < 0.6)) return false;
        // tall furniture against the wall there
        return !I.colliders.some((b) => {
          const [u0, u1, n0, n1] = alongX ? [b.min.x, b.max.x, b.min.z, b.max.z] : [b.min.z, b.max.z, b.min.x, b.max.x];
          const near = inward > 0 ? n1 > line + 0.16 && n0 < line + 0.7 : n0 < line - 0.16 && n1 > line - 0.7;
          return near && u0 < t + W / 2 && u1 > t - W / 2 && b.max.y > y + 1.55 && b.min.y < y + 2.0;
        });
      };
      const t = [o.b + 0.12 + W / 2, o.a - 0.12 - W / 2].find(ok);
      if (t === undefined) continue;
      const m = stencilAtlas(C).plane(W, H, (g, pw, ph) => spray(g, pw, ph, [[no, 0.5, 0.33], [name, 0.28, 0.78]], paint, seedOf(no + side)), PPM);
      const n = alongX ? [0, inward] : [inward, 0];
      m.rotation.y = Math.atan2(n[0], n[1]);
      const off = line + inward * 0.108;
      m.position.set(alongX ? t : off, y + 1.78, alongX ? off : t);
      I.group.add(m);
    }
  }
}

// --- pipes -----------------------------------------------------------------------------------------------------------

/** A marker band round a pipe of radius `r` whose axis runs along `ax` ('x' or 'z') through (x, y, z): the system's
 *  `name` twice round, black on a light band, and an arrow at each end of the words toward `flow` (+1 or -1 along the
 *  axis; 0 for none). The band is a short open cylinder whose uv is turned so the words run along the pipe. */
export function pipeMarker(C, I, x, y, z, ax, r, name, flow = 0) {
  const len = 0.42, R = r + 0.006, around = 2 * Math.PI * R;
  const arrow = flow ? (flow > 0) === (ax === 'z') : null; // whether the arrow points to the cell's +u (see below)
  const m = cell(C, `pipe|${name}|${arrow}`, len, around, (g, pw, ph) => {
    g.fillStyle = '#e3ddcf';
    g.fillRect(0, 0, pw, ph);
    g.fillStyle = '#16181b';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const label = arrow === null ? name : arrow ? `${name} ▶` : `◀ ${name}`;
    for (const k of [0.25, 0.75]) {
      let px = ph * 0.3;
      g.font = FONT(px, 700);
      const wide = g.measureText(label).width;
      if (wide > pw * 0.92) (px *= (pw * 0.92) / wide), (g.font = FONT(px, 700));
      g.fillText(label, pw / 2, ph * k);
    }
  }, 420);
  // Take the plane's uv (u across its width = along the pipe, v up its height = round it) onto a cylinder: the
  // cylinder's own uv runs u round and v along its axis, so swap them, and run the cell's v against the cylinder's u
  // so the words read the right way round from outside.
  const geo = new THREE.CylinderGeometry(R, R, len, 12, 1, true);
  const src = m.geometry.attributes.uv, uv = geo.attributes.uv;
  const uMin = Math.min(src.getX(0), src.getX(1)), uMax = Math.max(src.getX(0), src.getX(1));
  const vMin = Math.min(src.getY(0), src.getY(2)), vMax = Math.max(src.getY(0), src.getY(2));
  for (let i = 0; i < uv.count; i++) {
    const round = uv.getX(i), along = uv.getY(i);
    uv.setXY(i, uMin + along * (uMax - uMin), vMax - round * (vMax - vMin));
  }
  m.geometry = geo;
  // The cylinder's +y is its v = 1 end: along +z (turned about x) or along -x (turned about z), as the pipe's own.
  if (ax === 'z') m.rotation.x = Math.PI / 2;
  else m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z);
  I.group.add(m);
}

// --- ladders and the ring ----------------------------------------------------------------------------------------------

/** On the deck at a ladder's foot (in the ladder's own frame `g`: climbed from +z), the deck it goes to, reading as
 *  you come to it: `▲ DECK 3 · UPPER DECK`. */
export function ladderStencil(C, g, up, deck) {
  const text = `${up ? '▲' : '▼'} DECK ${deck.id} · ${deck.name.toUpperCase()}`;
  const m = cell(C, `ladder|${text}`, 1.25, 0.2, (cg, pw, ph) => spray(cg, pw, ph, [[text, 0.62, 0.5]], YELLOW, seedOf(text)));
  m.rotation.x = -Math.PI / 2; // flat, its top toward the ladder
  m.position.set(0, 0.012, 1.4); // clear of the hazard plate and of a hatch in the deck
  g.add(m);
}

/** On a ring corridor's deck, by its forward wall: the segment, and an arrow the way the drum turns (spinward: +x in
 *  a segment's frame for a half turning `dir` 1; drum.mjs `drumsFrame`). */
export function ringStencil(C, I, corr, seg, dir) {
  const text = dir > 0 ? `SEG ${String(seg).padStart(2, '0')} · SPINWARD ▶` : `◀ SPINWARD · SEG ${String(seg).padStart(2, '0')}`;
  const m = stencilAtlas(C).plane(1.7, 0.2, (g, pw, ph) => spray(g, pw, ph, [[text, 0.66, 0.5]], LIGHT, seedOf(text)), PPM);
  m.rotation.x = -Math.PI / 2; // flat, reading from the corridor's middle, its top toward the forward wall
  m.position.set(0, I.floorY + 0.012, corr.z[0] + 0.42);
  I.group.add(m);
}
