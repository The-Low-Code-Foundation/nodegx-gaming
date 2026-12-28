// The shopping street (round 21): a place of its own (world.mjs PLACES `lifeShops`), a row of shops with see-through
// windows and an open door, the pavement, the road with a zebra crossing, and a square across it. The Sim walks in
// through the door; while they are inside, that shop's front and everything upstairs is not drawn (`inside`), so you
// look down into the room. The look comes from tasks/art/r20-shops.jpg (tools/high-street-art.mjs).
//   SHOPS    the shops, left to right: id (its words: strings.mjs `shops.<id>`), x (its middle), w and deep in metres,
//            its colours, the floors above it (assets/city/), and `fill`: what stands in it (furnish placements) and
//            what is only looked at (`extra`)
// To add a shop: an entry here, its words, and what its things do in page.mjs `shopThing` (or an offer in actions.mjs).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ground, lampGlow } from './dressing.mjs';
import { SHOP } from './game/shop.mjs';
import { t } from './game/strings.mjs';

export const DEPTH = { room: 9, pavement: 4.8, road: 6, square: 9.2 };
export const SHOPS_SIZE = { w: 64, d: DEPTH.room + DEPTH.pavement + DEPTH.road + DEPTH.square };
const Z0 = -SHOPS_SIZE.d / 2;
export const FRONT = Z0 + DEPTH.room; // the line of the shop fronts
export const ROAD_AT = FRONT + DEPTH.pavement; // the kerb on the shops' side
export const CROSSING = { x: 0, from: ROAD_AT - 0.7, to: ROAD_AT + DEPTH.road + 0.7 };
const DOOR = 1.5, HIGH = 3.1, Q = Math.PI / 2;

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
const mats = new Map();
const paint = (color, roughness = 0.7) => {
  const k = `${color}/${roughness}`;
  if (!mats.has(k)) mats.set(k, mat(color, { roughness }));
  return mats.get(k);
};
const F = (n) => `assets/furniture/${n}.glb`;
export const SHOPS = [
  { id: 'rescue', x: -18, w: 8, deep: 6, over: 'Over_1', paint: 0x2f7d7a, awning: 0x2f9d98, floor: 'kitchen', wall: 0xe6f0ea, fill: rescue },
  { id: 'clothes', x: -10, w: 8, deep: 6, over: 'Over_2', paint: 0x8b3f6b, awning: 0xc2588f, floor: 'carpet', wall: 0xf4e8ee, fill: clothes },
  { id: 'homeStore', x: 0, w: 12, deep: 9, over: 'Over_3', paint: 0x24508a, awning: 0x2f6bb5, floor: 'wood', wall: 0xf1ebdf, fill: homeStore },
  { id: 'bakery', x: 10, w: 8, deep: 6, over: 'Over_4', paint: 0x7a4a24, awning: 0xb8763a, floor: 'kitchen', wall: 0xf7ecd6, fill: bakery },
  { id: 'plants', x: 18, w: 8, deep: 6, over: 'Over_5', paint: 0x3d6b36, awning: 0x5a9a4a, floor: 'wood', wall: 0xeaf1e2, fill: plants }
];
// Where each shop's keeper stands: behind the counter (keepers.mjs; `turn`: looking over it). The bakery's counter
// stands across the shop; the others by the right wall, with room behind them.
const COUNTER = { rescue: [1.55, 2.2, 1.8], clothes: [1.55, 2.6, 1.7], homeStore: [1.55, 4.0, 1.9], plants: [1.55, 3.2, 1.8] }; // from the right wall, from the front, width
export function keeperSpot(id) {
  const s = SHOPS.find((e) => e.id === id), c = COUNTER[id];
  return c ? { spot: new THREE.Vector3(s.x + s.w / 2 - 0.64, 0, FRONT - c[1]), turn: -Q } : { spot: new THREE.Vector3(s.x + 0.5, 0, FRONT - s.deep + 1.1), turn: 0 };
}
export const shopAt = (p) => SHOPS.find((s) => Math.abs(p.x - s.x) < s.w / 2 && p.z < FRONT - 0.1 && p.z > FRONT - s.deep) ?? null;
// Just inside a shop's door, and on the pavement in front of it.
export const insideOf = (id, z = 1.2) => new THREE.Vector3(SHOPS.find((s) => s.id === id).x, 0, FRONT - z);
export const outsideOf = (id, z = 1.6) => new THREE.Vector3(SHOPS.find((s) => s.id === id).x, 0, FRONT + z);

// ---- made in code ----
// Boxes and other shapes gathered by material, drawn as one mesh a material.
function pile() {
  const by = new Map();
  const add = (geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const g = (geometry.index ? geometry.toNonIndexed() : geometry).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    if (!by.has(material)) by.set(material, []);
    by.get(material).push(g);
  };
  return {
    add,
    box: (w, h, d, x, y, z, m, rx = 0, ry = 0) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, rx, ry),
    cyl: (r1, r2, h, x, y, z, m, n = 20) => add(new THREE.CylinderGeometry(r1, r2, h, n), m, x, y, z),
    ball: (r, x, y, z, m, n = 12) => add(new THREE.SphereGeometry(r, n, n / 2), m, x, y, z),
    into(group, shadow = true) {
      const out = [];
      for (const [m, list] of by) {
        const mesh = new THREE.Mesh(mergeGeometries(list), m);
        mesh.castShadow = shadow && !m.transparent;
        mesh.receiveShadow = true;
        group.add(mesh);
        out.push(mesh);
      }
      return out;
    },
    // As a model for `furnish` (world.mjs madeModel's shape).
    model(madeModel, height) {
      return madeModel([...by].map(([material, list]) => ({ geometry: mergeGeometries(list), material, matrix: new THREE.Matrix4() })), height);
    }
  };
}
export { pile, paint, words };
function words(text, w, h, bg, fg = '#fff8e8') {
  const c = document.createElement('canvas');
  c.width = Math.round(w * 200), c.height = Math.round(h * 200);
  const g = c.getContext('2d');
  g.fillStyle = bg, g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg, g.font = `700 ${Math.round(c.height * 0.66)}px Georgia, serif`, g.textAlign = 'center', g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 4, c.width - 40);
  const tex = new THREE.CanvasTexture(c);
  (tex.colorSpace = THREE.SRGBColorSpace), (tex.anisotropy = 8);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  return m;
}
const wood = () => paint(0xb98a5a, 0.6), dark = () => paint(0x2b2f33, 0.5), cream = () => paint(0xf4f1ea), steel = () => paint(0xb9c0c6, 0.35);

// A counter with a till: where you pay. `goods` puts things on it.
function counterModel(kit, w, front, goods) {
  const p = pile();
  p.box(w, 0.9, 0.62, 0, 0.45, 0, paint(front, 0.55));
  p.box(w + 0.08, 0.05, 0.72, 0, 0.925, 0, wood());
  const x = w / 2 - 0.35;
  p.box(0.34, 0.16, 0.3, x, 1.03, 0, dark());
  p.box(0.3, 0.2, 0.03, x, 1.2, -0.08, paint(0x9fd0e8, 0.2), -0.35);
  goods?.(p);
  return p.model(kit.madeModel, 1.3);
}
// Clothes on a rail: a shirt or a dress on each hanger, seen from the side.
function railModel(kit, colours, w = 1.8) {
  const p = pile(), m = dark();
  for (const s of [-1, 1]) p.cyl(0.018, 0.018, 1.55, (s * w) / 2, 0.775, 0, m, 8), p.box(0.05, 0.04, 0.5, (s * w) / 2, 0.02, 0, m);
  p.box(w, 0.035, 0.035, 0, 1.55, 0, m);
  for (let k = 0, n = Math.floor((w - 0.2) / 0.13); k < n; k++) {
    const x = -w / 2 + 0.15 + k * 0.13, long = k % 3 === 0 ? 0.92 : 0.66, c = paint(colours[k % colours.length], 0.95);
    p.box(0.012, 0.09, 0.012, x, 1.5, 0, m);
    // Shoulders, body, and a sleeve at each side.
    const shape = new THREE.Shape([[-0.2, 0], [-0.16, 0], [-0.05, 0.05], [0.05, 0.05], [0.16, 0], [0.2, 0], [0.26, -0.26], [0.18, -0.28], [0.17, -long], [-0.17, -long], [-0.18, -0.28], [-0.26, -0.26]].map(([a, b]) => new THREE.Vector2(a, b)));
    p.add(new THREE.ExtrudeGeometry(shape, { depth: 0.045, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), c, x - 0.022, 1.42, 0, 0, Q, 0);
  }
  return p.model(kit.madeModel, 1.57);
}
// A shop window's dummy: a body on a stand, in a dress or a jumper and trousers.
function dummyModel(kit, top, skirt) {
  const p = pile(), m = paint(top, 0.9), pale = paint(0xe9dccb, 0.6);
  const lathe = (pts, mm) => p.add(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 28).scale(1, 1, 0.68), mm);
  if (skirt) lathe([[0.36, 0.5], [0.27, 0.8], [0.15, 1.06], [0.165, 1.16], [0.19, 1.3], [0.17, 1.42], [0.06, 1.5]], m);
  else {
    lathe([[0.2, 0.86], [0.185, 1.0], [0.18, 1.1], [0.2, 1.3], [0.18, 1.42], [0.06, 1.5]], m);
    for (const s of [-1, 1]) p.cyl(0.095, 0.075, 0.74, s * 0.09, 0.52, 0, paint(0x34435e, 0.95), 16);
  }
  for (const s of [-1, 1]) p.add(new THREE.CapsuleGeometry(0.055, 0.34, 4, 12), m, s * 0.235, 1.2, 0, 0, 0, s * 0.16);
  lathe([[0.055, 1.49], [0.05, 1.56], [0.03, 1.6], [0, 1.61]], pale);
  p.cyl(0.015, 0.015, 0.5, 0, 0.27, 0, dark(), 8), p.cyl(0.17, 0.18, 0.025, 0, 0.013, 0, dark(), 24);
  return p.model(kit.madeModel, 1.61);
}
// The fitting corner: a tall mirror on the wall and a round rug to stand on.
function mirrorModel(kit) {
  const p = pile();
  p.box(1.16, 2.06, 0.05, 0, 1.13, 0, paint(0xd9b777, 0.4));
  p.box(1.0, 1.9, 0.02, 0, 1.13, 0.03, mat(0xc9dbe4, { metalness: 0.9, roughness: 0.12 }));
  p.box(0.5, 0.1, 0.36, 0, 0.05, 0.06, wood());
  return p.model(kit.madeModel, 2.16);
}
const LOAF = (p, x, y, z, turn = 0) => p.add(new THREE.CapsuleGeometry(0.045, 0.42, 6, 12), paint(0xd9984a, 0.75), x, y, z, Q, turn, 0);
const ROUND = (p, x, y, z) => p.add(new THREE.SphereGeometry(0.13, 16, 10).scale(1, 0.6, 1), paint(0xb9722f, 0.85), x, y, z);
const CAKE = (p, x, y, z, a, b) => (p.cyl(0.15, 0.15, 0.015, x, y, z, cream(), 24), p.cyl(0.12, 0.12, 0.1, x, y + 0.058, z, paint(a), 24), p.cyl(0.123, 0.123, 0.025, x, y + 0.118, z, paint(b, 0.4), 24), p.ball(0.022, x, y + 0.145, z, paint(0xd02a3a, 0.3)));
const BUN = (p, x, y, z, c) => p.add(new THREE.SphereGeometry(0.06, 12, 8).scale(1, 0.62, 1), paint(c, 0.7), x, y, z);
function breadShelf(kit) {
  const p = pile();
  for (const s of [-1, 1]) p.box(0.05, 2.0, 0.42, s * 1.15, 1.0, 0, wood());
  p.box(2.3, 2.0, 0.03, 0, 1.0, -0.2, paint(0x9a6f45));
  for (const [k, y] of [0.35, 0.85, 1.35, 1.82].entries()) {
    p.box(2.26, 0.035, 0.42, 0, y, 0, wood());
    if (k === 0) for (let i = 0; i < 7; i++) ROUND(p, -0.93 + i * 0.31, y + 0.09, 0.04);
    if (k === 1) for (let i = 0; i < 18; i++) LOAF(p, -1.0 + i * 0.118, y + 0.065, 0, 0);
    if (k === 2) for (let i = 0; i < 24; i++) BUN(p, -1.0 + (i % 12) * 0.182, y + 0.05, i < 12 ? 0.09 : -0.07, i % 3 ? 0xd9984a : 0x7a4526);
  }
  return p.model(kit.madeModel, 2.0);
}
function seedRack(kit) {
  const p = pile(), colours = [0xe8484a, 0xf2c94c, 0x8a5ac8, 0xf08ac0, 0xf2a33a, 0x5aa84a, 0x3f7fd0, 0xffffff];
  p.box(1.3, 1.5, 0.04, 0, 0.85, -0.08, wood()), p.box(1.3, 0.1, 0.4, 0, 0.05, 0, wood());
  for (let r = 0; r < 4; r++) {
    p.box(1.26, 0.025, 0.12, 0, 0.42 + r * 0.33, 0, wood());
    for (let k = 0; k < 9; k++) {
      const c = colours[(k * 3 + r * 5) % 8];
      p.box(0.105, 0.17, 0.02, -0.54 + k * 0.135, 0.52 + r * 0.33, 0.01, paint(0xf7f3e4)), p.ball(0.032, -0.54 + k * 0.135, 0.54 + r * 0.33, 0.02, paint(c, 0.5), 8);
    }
  }
  return p.model(kit.madeModel, 1.6);
}
// A low table of small plants in pots.
function plantTable(kit) {
  const p = pile(), colours = [0xe8484a, 0xf2c94c, 0x9a6ad8, 0xf08ac0, 0xffffff];
  p.box(1.7, 0.05, 0.7, 0, 0.7, 0, wood());
  for (const [x, z] of [[-0.78, -0.28], [0.78, -0.28], [-0.78, 0.28], [0.78, 0.28]]) p.box(0.06, 0.7, 0.06, x, 0.35, z, wood());
  for (let k = 0; k < 10; k++) {
    const x = -0.68 + (k % 5) * 0.34, z = k < 5 ? -0.17 : 0.17;
    p.cyl(0.075, 0.055, 0.12, x, 0.785, z, paint(0xc0673f, 0.85), 14);
    p.add(new THREE.IcosahedronGeometry(0.1, 1).scale(1, 0.75, 1), paint(0x4f9a45, 0.8), x, 0.89, z);
    for (let i = 0; i < 5; i++) p.ball(0.026, x + Math.cos(i * 1.26 + k) * 0.06, 0.965 - (i % 2) * 0.02, z + Math.sin(i * 1.26 + k) * 0.06, paint(colours[(k * 2) % 5], 0.6), 8);
  }
  return p.model(kit.madeModel, 1.0);
}

// ---- what stands in each shop ----
// `x0` its left wall, `x1` its right, `b` its back wall, `f` its front (z). Each returns furnish's placements.
const use = (offers, more = {}) => ({ act: 'interact', label: 'Look', offers, ...more });
function rescue(kit, { x, x0, x1, b, f }, extra) {
  const P = [], bed = kit.MADE.PET_BED;
  // Four animals in their baskets, a low fence along the back of them.
  for (const [k, [px, pz, turn]] of [[x0 + 1.2, b + 1.0, 0.25], [x0 + 3.0, b + 0.85, 0], [x1 - 3.0, b + 0.85, 0], [x1 - 1.2, b + 1.0, -0.25]].entries()) P.push([bed, px, pz, turn, 0.3, use('rescuePet', { gap: 0.22, animal: k })]);
  P.push([counterModel(kit, COUNTER.rescue[2], 0x2f7d7a), x1 - COUNTER.rescue[0], f - COUNTER.rescue[1], -Q, 1.3, use('rescueDesk', { gap: 0.35, till: true })]);
  P.push([F('Houseplant_2'), x0 + 0.6, f - 0.8, 0, 1.1, { decor: true, trim: 0.5 }]);
  P.push([F('Shelf_Large'), x0 + 0.35, f - 2.6, Q, 1.8, { decor: true }]);
  // Toys, and a board of paw prints on the wall.
  extra.ball(0.09, x - 0.6, 0.09, b + 2.2, paint(0xe8484a, 0.5)), extra.ball(0.07, x + 0.9, 0.07, b + 2.5, paint(0xf2c94c, 0.5));
  extra.box(1.6, 1.0, 0.04, x, 1.75, b + 0.1, paint(0xf7f3e4));
  for (let k = 0; k < 6; k++) {
    const px = x - 0.5 + (k % 3) * 0.5, py = 1.55 + (k > 2 ? 0.42 : 0);
    extra.add(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 16), paint(0x2f7d7a), px, py, b + 0.13, Q);
    for (const [dx, dy] of [[-0.08, 0.08], [-0.03, 0.12], [0.03, 0.12], [0.08, 0.08]]) extra.add(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 10), paint(0x2f7d7a), px + dx, py + dy, b + 0.13, Q);
  }
  return P;
}
function clothes(kit, { x, x0, x1, b, f }) {
  return [
    [mirrorModel(kit), x, b + 0.12, 0, 2.16, use('fitting', { gap: 0.75 })],
    [railModel(kit, [0x3f9b5a, 0xe889b5, 0x202124, 0xe8873a, 0xf4f1ea]), x0 + 1.5, b + 0.7, 0, 1.57, use('clothesRail')],
    [railModel(kit, [0x2f6fd0, 0xc8344a, 0xf2c94c, 0x7a4fd1, 0x2a9d9a]), x1 - 1.5, b + 0.7, 0, 1.57, use('clothesRail')],
    [railModel(kit, [0x8a6a4a, 0x5d6d7e, 0xf4f1ea, 0xc8344a]), x0 + 1.0, f - 2.7, Q, 1.57, use('clothesRail')],
    [dummyModel(kit, 0xc8344a, true), x0 + 0.8, f - 0.7, 0.2, 1.61, { decor: true }],
    [dummyModel(kit, 0x2f6fd0, false), x0 + 1.75, f - 0.7, 0, 1.61, { decor: true }],
    [dummyModel(kit, 0xf2c94c, true), x1 - 1.75, f - 0.7, 0, 1.61, { decor: true }],
    [dummyModel(kit, 0x2a9d9a, false), x1 - 0.8, f - 0.7, -0.2, 1.61, { decor: true }],
    [counterModel(kit, COUNTER.clothes[2], 0x8b3f6b), x1 - COUNTER.clothes[0], f - COUNTER.clothes[1], -Q, 1.3, use('till', { gap: 0.35, till: true })]
  ];
}
// The Home Store: each thing is a real one from the buy list (shop.mjs), `sells` its id. What is not standing here is in
// the catalogue on the counter.
function homeStore(kit, { x, x0, x1, b, f }) {
  const P = [];
  const sell = (id, px, pz, turn = 0) => {
    const s = SHOP.find((e) => e.id === id);
    P.push([s.made ? kit.MADE[s.made] : F(s.model), px, pz, turn, s.fit, use('forSale', { sells: id, gap: 0.3, ...(s.use?.walkable && !s.use.solid ? { walkable: true } : {}), ...(s.use?.trim ? { trim: s.use.trim } : {}) })]);
  };
  // Along the back: the kitchen, the fire, the bathroom.
  sell('fridge', x0 + 0.6, b + 0.55), sell('bigOven', x0 + 1.7, b + 0.5), sell('kitchenSink', x0 + 2.75, b + 0.5);
  sell('fireplace', x - 1.6, b + 0.45), sell('bookshelf', x + 0.1, b + 0.4), sell('wideDrawers', x + 1.7, b + 0.45);
  sell('washer', x1 - 2.6, b + 0.5), sell('basin', x1 - 1.7, b + 0.45), sell('toilet', x1 - 0.7, b + 0.55);
  // The beds, left; the bath, right.
  sell('bigBed', x0 + 1.45, b + 3.4, 0), sell('nightstand2', x0 + 3.0, b + 2.75), sell('bath', x1 - 0.75, b + 2.9, Q), sell('telescope', x1 - 2.2, b + 2.7, 0.3);
  // The middle: sofas facing a television, tables.
  sell('rug2', x - 0.1, b + 3.5), sell('table', x + 2.2, b + 4.2), sell('tv', x - 0.1, b + 2.55, 0);
  // Near the windows.
  sell('bigCouch', x0 + 1.9, f - 1.0, 0), sell('lamp', x0 + 3.6, f - 0.7), sell('smallCouch', x0 + 0.8, f - 2.7, Q);
  sell('bigTable', x1 - 2.8, f - 1.2), sell('chair2', x1 - 1.4, f - 1.2, -Q), sell('lamp3', x1 - 0.5, f - 0.6), sell('easel', x1 - 0.8, f - 2.4, -Q);
  P.push([counterModel(kit, COUNTER.homeStore[2], 0x24508a, (p) => {
    p.box(0.3, 0.04, 0.22, -0.5, 0.97, 0.1, paint(0xf2c94c, 0.5)), p.box(0.28, 0.02, 0.2, -0.5, 1.0, 0.1, cream());
  }), x1 - COUNTER.homeStore[0], f - COUNTER.homeStore[1], -Q, 1.3, use('catalogue', { gap: 0.35, till: true })]);
  return P;
}
function bakery(kit, { x, x0, x1, b, f }) {
  return [
    [breadShelf(kit), x - 1.4, b + 0.35, 0, 2.0, { decor: true }], [breadShelf(kit), x + 1.4, b + 0.35, 0, 2.0, { decor: true }],
    [counterModel(kit, 3.4, 0xc99a62, (p) => {
      for (let k = 0; k < 6; k++) LOAF(p, -1.5 + k * 0.1, 1.0, 0, 0.1);
      CAKE(p, -0.72, 0.96, 0, 0xf7e3c0, 0xf7c6d9), CAKE(p, -0.34, 0.96, 0, 0x6b3f22, 0x4a2a18), CAKE(p, 0.04, 0.96, 0, 0xf2d98a, 0xfaf7ee);
      for (let k = 0; k < 8; k++) BUN(p, 0.4 + (k % 4) * 0.15, 0.99, k < 4 ? 0.1 : -0.06, k % 2 ? 0xd9984a : 0xc47a35);
    }), x, b + 2.05, 0, 1.3, use('bakeryCounter', { gap: 0.32, till: true })],
    [F('Table_RoundSmall'), x1 - 1.3, f - 1.4, 0, 0.75, { decor: true }], [F('Chair_1'), x1 - 1.3, f - 2.15, 0, 0.95, { act: 'sit', label: 'Sit', offers: 'shopChair' }],
    [F('Table_RoundSmall'), x0 + 1.3, f - 1.4, 0, 0.75, { decor: true }], [F('Chair_1'), x0 + 1.3, f - 2.15, 0, 0.95, { act: 'sit', label: 'Sit', offers: 'shopChair' }]
  ];
}
function plants(kit, { x, x0, x1, b, f }) {
  const P = [];
  const sell = (id, px, pz, turn = 0) => {
    const s = SHOP.find((e) => e.id === id);
    P.push([s.made ? kit.MADE[s.made] : F(s.model), px, pz, turn, s.fit, use('forSale', { sells: id, gap: 0.35, trim: s.use?.trim })]);
  };
  sell('plant', x0 + 0.7, f - 0.8), sell('bigPlant', x0 + 2.0, f - 0.8, 1), sell('palm', x1 - 2.0, f - 0.8, 2), sell('tallPlant', x1 - 0.7, f - 0.8, 3);
  sell('smallPlant', x0 + 0.6, f - 2.4), sell('bushyPlant', x0 + 0.6, f - 3.6), sell('flowerPot', x - 1.0, b + 0.6), sell('planter', x - 2.7, b + 0.7);
  P.push([seedRack(kit), x + 0.6, b + 0.3, 0, 1.6, use('seedRack', { gap: 0.4 })]);
  P.push([plantTable(kit), x + 0.1, f - 3.0, 0, 1.0, { decor: true }]);
  P.push([counterModel(kit, COUNTER.plants[2], 0x3d6b36), x1 - COUNTER.plants[0], f - COUNTER.plants[1], -Q, 1.3, use('till', { gap: 0.35, till: true })]);
  return P;
}

// ---- the shop's front: a painted sill, two panes, the door standing open, the name, a striped awning ----
function shopFront(s, name) {
  const g = new THREE.Group(), p = pile(), z = FRONT, L = s.x - s.w / 2, main = paint(s.paint, 0.45);
  const side = (s.w - DOOR) / 2, glass = mat(0xcfe4ee, { roughness: 0.05, transparent: true, opacity: 0.13, depthWrite: false });
  for (const k of [-1, 1]) {
    const cx = s.x + (k * (DOOR + side)) / 2;
    p.box(side, 0.5, 0.16, cx, 0.25, z, main), p.box(side, 0.1, 0.18, cx, 2.55, z, main);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(side - 0.2, 2), glass);
    pane.position.set(cx, 1.5, z + 0.02), g.add(pane);
    for (const e of [-1, 0, 1]) p.box(e ? 0.12 : 0.05, 2.1, 0.16, cx + (e * (side - 0.12)) / 2, 1.55, z, main);
    p.box(0.2, HIGH, 0.22, s.x + (k * (s.w - 0.2)) / 2, HIGH / 2, z + 0.03, main);
  }
  p.box(s.w, 0.7, 0.3, s.x, 2.975, z + 0.04, main);
  const n = Math.round((s.w - 0.4) / 0.45), sw = (s.w - 0.4) / n;
  for (let k = 0; k < n; k++) {
    const m = k % 2 ? cream() : paint(s.awning), x = L + 0.2 + sw * (k + 0.5);
    p.box(sw, 0.04, 1.25, x, 2.42, z + 0.72, m, 0.3), p.box(sw, 0.2, 0.03, x, 2.14, z + 1.32, m);
  }
  // The door stands open against the inside of the window.
  const hinge = new THREE.Group(), d = pile();
  for (const [w, h, x, y] of [[1.3, 0.4, 0.65, 0.2], [1.3, 0.12, 0.65, 2.34], [0.1, 2.4, 0.05, 1.2], [0.1, 2.4, 1.25, 1.2]]) d.box(w, h, 0.05, x, y, 0, main);
  d.into(hinge);
  hinge.position.set(s.x - DOOR / 2 + 0.03, 0, z - 0.02), (hinge.rotation.y = 1.62);
  g.add(hinge);
  p.box(DOOR + 0.1, 0.03, 0.5, s.x, 0.0, z + 0.1, paint(0xd6cfc2));
  p.into(g);
  const sign = words(name, s.w - 0.7, 0.46, `#${new THREE.Color(s.paint).getHexString()}`);
  sign.position.set(s.x, 2.9, z + 0.2), g.add(sign);
  return g;
}

export async function lifeShops(group, options, kit) {
  const { furnish, S } = kit, { w, d } = SHOPS_SIZE, z0 = Z0;
  const solid = [];
  const wallAt = (x0, z0, x1, z1) => solid.push({ name: 'wall', footprint: new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, HIGH, z1)) });
  // The ground: grass, the pavement, the road, the square.
  const roadZ = ROAD_AT + DEPTH.road / 2, squareZ = ROAD_AT + DEPTH.road + DEPTH.square / 2;
  group.add(ground('grass', w + 120, 150, 0, 0, -0.03), ground('paving', w + 60, DEPTH.pavement + 0.6, 0, FRONT + DEPTH.pavement / 2 - 0.3, -0.018), ground('asphalt', w + 120, DEPTH.road, 0, roadZ, -0.022), ground('paving', w + 60, DEPTH.square, 0, squareZ, -0.018));
  const lines = pile(), white = paint(0xf2f0e6);
  for (const z of [ROAD_AT, ROAD_AT + DEPTH.road]) lines.box(w + 60, 0.08, 0.16, 0, 0, z, paint(0xb8b2a6));
  for (let k = -34; k < 34; k++) if (Math.abs(k * 3 - 1.5) > 2.6) lines.box(1.5, 0.004, 0.14, k * 3 - 1.5, -0.014, roadZ, white);
  for (let k = 0; k < 6; k++) lines.box(2.8, 0.004, 0.5, CROSSING.x, -0.014, ROAD_AT + 0.5 + k, white);
  lines.into(group, false);

  const P = [], extra = pile(), fronts = new Map(), overs = [], walls = [], hits = [];
  // One wall a side of a room, lowered when the camera is behind it (buildPlace `update` reads `normal`: only the shop
  // someone is in sets it, `inside`).
  const wall = (len, x, z, nx, nz, color) => {
    const m = paint(color, 0.9), geo = new THREE.BoxGeometry(nx ? 0.14 : len, 1, nx ? len : 0.14).translate(0, 0.5, 0);
    const mesh = new THREE.Mesh(geo, [m, m, paint(0x8a7a66), m, m, m]);
    mesh.position.set(x, 0, z), (mesh.castShadow = mesh.receiveShadow = true);
    mesh.scale.y = HIGH;
    Object.assign(mesh.userData, { full: HIGH, normal: new THREE.Vector3(), out: new THREE.Vector3(nx, 0, nz) });
    group.add(mesh), walls.push(mesh);
    return mesh;
  };
  const rooms = new Map();
  for (const s of SHOPS) {
    const x0 = s.x - s.w / 2, x1 = s.x + s.w / 2, b = FRONT - s.deep;
    group.add(ground(s.floor, s.w, s.deep + 0.1, s.x, FRONT - s.deep / 2 + 0.05, 0.004));
    rooms.set(s.id, [wall(s.w, s.x, b, 0, -1, s.wall), wall(s.deep, x0 + 0.08, FRONT - s.deep / 2, -1, 0, s.wall), wall(s.deep, x1 - 0.08, FRONT - s.deep / 2, 1, 0, s.wall)]);
    wallAt(x0, b - 0.1, x1, b + 0.05), wallAt(x0 - 0.05, b, x0 + 0.12, FRONT), wallAt(x1 - 0.12, b, x1 + 0.05, FRONT);
    // The front, but for the door.
    wallAt(x0, FRONT - 0.08, s.x - DOOR / 2, FRONT + 0.08), wallAt(s.x + DOOR / 2, FRONT - 0.08, x1, FRONT + 0.08);
    // The door, standing open (`shopFront`).
    wallAt(s.x - DOOR / 2 - 0.05, FRONT - 1.35, s.x - DOOR / 2 + 0.07, FRONT);
    // Behind the counter is the keeper's: nobody else walks there.
    const c = COUNTER[s.id];
    if (c) wallAt(x1 - c[0], FRONT - c[1] - c[2] / 2, x1, FRONT - c[1] + c[2] / 2);
    else if (s.id === 'bakery') wallAt(s.x - 1.75, b, s.x + 1.75, b + 2.05);
    P.push(...s.fill(kit, { x: s.x, x0, x1, b, f: FRONT }, extra));
    const front = shopFront(s, t(`shops.${s.id}`));
    group.add(front), fronts.set(s.id, front);
    // A click on the front is a click on its door (page.mjs).
    const hit = new THREE.Mesh(new THREE.BoxGeometry(s.w - 0.1, 6, 0.3).translate(s.x, 3, FRONT + 0.2), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData.shop = s.id;
    group.add(hit), hits.push(hit);
  }
  extra.into(group);
  // Behind the shops and between the buildings nobody walks.
  wallAt(-w / 2, z0, SHOPS[0].x - SHOPS[0].w / 2, FRONT + 0.1), wallAt(SHOPS.at(-1).x + SHOPS.at(-1).w / 2, z0, w / 2, FRONT + 0.1);
  for (const s of SHOPS) wallAt(s.x - s.w / 2, z0, s.x + s.w / 2, FRONT - s.deep);
  // Upstairs, and the buildings on either side.
  const city = async (name, x, z, turn = 0, lift = 0) => {
    // A building stands on its middle (furnish), cornices and all: its wall belongs on the line of the fronts.
    const src = S(`city/${name}`), { half } = await kit.measure(src, 0, 0, 0, null);
    const [item] = await furnish(group, [[src, x, z + half.z - (lift ? 5 : 8), turn, null, null, lift]]);
    return item.instances.map(([m]) => m);
  };
  // (The floors above start at 3.2 m and are only as deep as their front; a flat roof covers the rest of the room.)
  for (const s of SHOPS) overs.push(...(await city(s.over, s.x, FRONT, 0, 3.2)));
  const roofs = pile();
  for (const s of SHOPS) roofs.box(s.w, 0.14, s.deep, s.x, 3.17, FRONT - s.deep / 2, paint(0x4a4c50, 0.95));
  overs.push(...roofs.into(group));
  for (const [n, x] of [['Block_2', -28], ['Block_3', -40], ['Block_5', -52], ['Block_1', 28], ['Block_5', 40], ['Block_2', 52]]) await city(n, x, FRONT);

  // The ways out: to either end of your own street.
  const signpost = pile();
  signpost.cyl(0.04, 0.05, 2.5, 0, 1.25, 0, dark(), 12), signpost.box(1.1, 0.24, 0.05, 0.45, 2.25, 0, paint(0x2f6b4f, 0.5)), signpost.ball(0.07, 0, 2.52, 0, dark());
  const post = signpost.model(kit.madeModel, 2.59);
  P.push([post, w / 2 - 2, FRONT + 1.0, 0, 2.59, { act: 'door', label: 'Way home', offers: 'wayHome', end: 1, gap: 0.6 }], [post, -w / 2 + 2, FRONT + 1.0, Math.PI, 2.59, { act: 'door', label: 'Way home', offers: 'wayHome', end: -1, gap: -1.1 }]);
  // The pavement and the square: lamps, trees, benches, and the small things to do (little.mjs).
  const lamps = [[-24, ROAD_AT - 0.5], [-14, ROAD_AT - 0.5], [-5, ROAD_AT - 0.5], [5, ROAD_AT - 0.5], [14, ROAD_AT - 0.5], [24, ROAD_AT - 0.5], [-9, squareZ - 3.6], [9, squareZ - 3.6]];
  for (const [x, z] of lamps) P.push([S('Streetlight_Single'), x, z, 0, 3.8]);
  lampGlow(group, lamps.map(([x, z]) => [x, 3.45, z]));
  for (const [x, z, turn] of [[-6, squareZ + 0.4, Q], [6, squareZ + 0.4, -Q], [-14, squareZ - 2.2, 0], [14, squareZ - 2.2, 0]]) P.push([kit.BENCH, x, z, turn, 0.88, { act: 'sit', label: 'Sit on the bench', offers: 'bench' }]);
  for (const [x, z, k] of [[-20, squareZ + 2, 1], [-11, squareZ + 3, 2], [11, squareZ + 3, 3], [20, squareZ + 2, 4], [-30, squareZ + 1, 5], [30, squareZ + 1, 1]]) P.push([S(`CommonTree_${1 + (k % 4)}`), x, z, k * 1.7, 4.8]);
  for (let x = -w / 2 - 8; x <= w / 2 + 8; x += 6.5) P.push([S(x % 2 ? 'CommonTree_2' : 'CommonTree_3'), x, -z0 + 4.5, x, 7]);
  for (let x = -w / 2; x <= w / 2; x += 1.5) P.push([S('Bush_1'), x, -z0 + 0.6, x * 2, 1.2]);
  for (const x of [-14, -5.2, 5.2, 14]) P.push([kit.MADE.FLOWER_POT, x, FRONT + 0.45, x, 0.6]);
  P.push(...kit.little('shops', { squareZ, FRONT, ROAD_AT }));
  const items = await furnish(group, P);
  items.push(...solid);
  const trees = items.filter((i) => /Tree/.test(i.name ?? '') && i.instances);
  return {
    w, d, walls, items, cell: 0.25, starts: [], shadow: 13, fade: trees, strolls: true,
    shops: { fronts, overs, rooms, hits, now: null },
    view: { target: [0, 1, FRONT + 2], camera: [2.5, 5.6, FRONT + 16.5], max: 30, fog: [44, 120] }
  };
}
// The shop someone is in (or null): its front and all the upstairs are taken off, and its walls may drop.
export function inside(place, id) {
  const s = place.shops;
  if (s.now === id) return false;
  s.now = id;
  for (const o of s.overs) o.visible = !id;
  for (const [k, g] of s.fronts) g.visible = k !== id;
  for (const [k, walls] of s.rooms) for (const m of walls) m.userData.normal.copy(k === id ? m.userData.out : ZERO);
  return true;
}
const ZERO = new THREE.Vector3();
