// The small things to do outside (round 21): a fountain to throw a coin into, a chalk hopscotch, a cupboard of books to
// swap, recycling bins and the litter for them, and an ice cream van on warm days. Models made in code, and where each
// stands in the park, on your street and on the shopping street. What each lets a Sim do is actions.mjs `OFFERS` (by
// `offers`); the page's part (the wish, the bins' question, which litter is there today) is page.mjs "small things".
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pile, paint } from './shops.mjs';
import { carGeometry, carMaterial } from './cars.mjs';

const Q = Math.PI / 2;
const make = new Map();
const once = (key, fn) => (make.has(key) ? make.get(key) : (make.set(key, fn()), make.get(key)));

function fountain(kit) {
  return once('fountain', () => {
    const p = pile(), stone = paint(0xcfc8ba, 0.85), water = new THREE.MeshStandardMaterial({ color: 0x6fb4d0, roughness: 0.08, metalness: 0.1 }), gold = paint(0xf2c94c, 0.3);
    const ring = (r0, r1, y0, y1) => p.add(new THREE.LatheGeometry([[r0, y0], [r1, y0], [r1, y1], [r0, y1], [r0, y0]].map(([r, y]) => new THREE.Vector2(r, y)), 48), stone);
    ring(1.38, 1.66, 0, 0.5), ring(1.34, 1.72, 0.48, 0.56);
    p.cyl(1.4, 1.4, 0.36, 0, 0.18, 0, water, 48);
    p.cyl(0.16, 0.24, 1.1, 0, 0.85, 0, stone, 24), p.cyl(0.7, 0.24, 0.22, 0, 1.45, 0, stone, 36), p.cyl(0.62, 0.62, 0.02, 0, 1.565, 0, water, 36), p.cyl(0.05, 0.08, 0.2, 0, 1.66, 0, stone, 16);
    for (let k = 0; k < 14; k++) p.cyl(0.02, 0.02, 0.006, Math.cos(k * 2.4) * (0.5 + (k % 5) * 0.17), 0.365, Math.sin(k * 2.4) * (0.5 + (k % 5) * 0.17), gold, 10);
    return p.model(kit.madeModel, 1.76);
  });
}
// The falling water: points sent over the bowl's edge and down, moved in the shader by the wind's clock (world.mjs WIND).
export function fountainWater(x, z, time) {
  const n = 520, seed = new Float32Array(n * 3), pos = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) seed.set([(k * 2.39996) % (Math.PI * 2), Math.random(), k % 4 ? 1 : 0], k * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)), g.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
  const m = new THREE.PointsMaterial({ color: 0xe6f6ff, size: 0.05, transparent: true, opacity: 0.85, depthWrite: false });
  // Round drops, not little squares.
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => (base?.call(m, s, r), (s.fragmentShader = s.fragmentShader.replace('#include <map_particle_fragment>', '#include <map_particle_fragment>\n  diffuseColor.a *= smoothstep(0.5, 0.3, length(gl_PointCoord - 0.5));')));
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 seed;\nuniform float uTime;').replace('#include <begin_vertex>', `
      float f = fract(uTime * 0.9 + seed.y);
      float r = seed.z > 0.5 ? 0.66 + f * 0.42 : f * 0.4;
      float y = seed.z > 0.5 ? 1.54 - f * f * 1.16 : 1.74 + f * 0.9 - f * f * 1.1;
      vec3 transformed = vec3(cos(seed.x) * r, y, sin(seed.x) * r);`);
  };
  m.customProgramCacheKey = () => 'fountain';
  const points = new THREE.Points(g, m);
  points.position.set(x, 0, z);
  points.frustumCulled = false;
  return points;
}
// Chalk squares on the ground, 1 to 8: one, two side by side, one, two, one, one. The near end is the model's front (+Z).
export const HOPS = { step: 0.5, rows: [[1], [2, 3], [4], [5, 6], [7], [8]] };
function hopscotch(kit) {
  return once('hopscotch', () => {
    const c = document.createElement('canvas');
    c.width = 400, c.height = 1200;
    const g = c.getContext('2d'), S = 200;
    const chalk = ['#f6f3ea', '#f5b8c8', '#a8d8f0', '#f6e08a', '#b9e3b0'];
    g.lineWidth = 9, g.lineCap = 'round', g.font = '700 118px "Comic Sans MS", "Chalkboard SE", sans-serif', g.textAlign = 'center', g.textBaseline = 'middle';
    HOPS.rows.forEach((row, r) => row.forEach((no, k) => {
      const x = row.length > 1 ? k * S : S / 2, y = 1200 - (r + 1) * S;
      g.strokeStyle = g.fillStyle = chalk[(no * 2) % 5], g.globalAlpha = 0.92;
      g.strokeRect(x + 8, y + 8, S - 16, S - 16), g.fillText(no, x + S / 2, y + S / 2 + 6);
    }));
    // Chalk, not paint: little gaps where the ground shows.
    g.globalCompositeOperation = 'destination-out', g.globalAlpha = 0.5;
    for (let k = 0; k < 5000; k++) g.fillRect(Math.random() * 400, Math.random() * 1200, 2, 2);
    const map = new THREE.CanvasTexture(c);
    (map.colorSpace = THREE.SRGBColorSpace), (map.anisotropy = 8);
    const m = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 1, depthWrite: false });
    return kit.madeModel([{ geometry: new THREE.PlaneGeometry(1, 3).rotateX(-Q), material: m, matrix: new THREE.Matrix4() }], 1);
  });
}
function books(kit) {
  return once('books', () => {
    const p = pile(), blue = paint(0x2f7d9a, 0.5), wood = paint(0xb98a5a, 0.7), colours = [0xc8344a, 0x2f6fd0, 0xf2c94c, 0x3f9b5a, 0x7a4fd1, 0xe8873a, 0xf4f1ea];
    p.box(0.09, 0.8, 0.09, 0, 0.4, 0, wood);
    p.box(0.9, 0.04, 0.4, 0, 0.8, 0, blue), p.box(0.9, 0.04, 0.4, 0, 1.6, 0, blue), p.box(0.86, 0.03, 0.34, 0, 1.2, 0, wood), p.box(0.9, 0.8, 0.03, 0, 1.2, -0.19, blue);
    for (const s of [-1, 1]) p.box(0.04, 0.8, 0.4, s * 0.43, 1.2, 0, blue), p.box(0.56, 0.03, 0.56, s * 0.24, 1.72, 0, blue, 0, 0);
    p.box(1.04, 0.05, 0.56, 0, 1.63, 0, blue);
    for (const y of [0.82, 1.215]) for (let k = 0, x = -0.39; x < 0.36; k++) {
      const w = 0.035 + ((k * 7) % 4) * 0.009, h = 0.24 + ((k * 5) % 4) * 0.03;
      p.box(w, h, 0.2, x + w / 2, y + h / 2, 0.02, paint(colours[(k * 3 + (y > 1 ? 2 : 0)) % 7], 0.8)), (x += w + 0.004);
    }
    return p.model(kit.madeModel, 1.74);
  });
}
// What goes in which bin, and the bins' colours as they are in the game (each bin also shows its word on the card).
export const BINS = [
  { id: 'paper', colour: 0x2f6fd0, icon: '📦' },
  { id: 'packs', colour: 0xf2c230, icon: '🥫' },
  { id: 'glass', colour: 0x3f9b5a, icon: '🍾' },
  { id: 'food', colour: 0x8a5a34, icon: '🍎' }
];
export const LITTER = [
  { id: 'newspaper', bin: 'paper' }, { id: 'can', bin: 'packs' }, { id: 'glassBottle', bin: 'glass' }, { id: 'appleCore', bin: 'food' },
  { id: 'cardBox', bin: 'paper' }, { id: 'waterBottle', bin: 'packs' }, { id: 'jamJar', bin: 'glass' }, { id: 'bananaSkin', bin: 'food' }
];
function bins(kit) {
  return once('bins', () => {
    const p = pile(), black = paint(0x25282b);
    BINS.forEach((b, k) => {
      const x = -0.93 + k * 0.62, m = paint(b.colour, 0.55);
      p.box(0.52, 0.88, 0.5, x, 0.5, 0, m), p.box(0.56, 0.07, 0.56, x, 0.97, 0, m, 0.06);
      p.box(0.26, 0.05, 0.012, x, 0.8, 0.254, black), p.box(0.2, 0.2, 0.012, x, 0.5, 0.254, paint(0xf7f3e4));
      for (const s of [-1, 1]) p.box(0.06, 0.1, 0.1, x + s * 0.2, 0.05, -0.18, black);
    });
    return p.model(kit.madeModel, 1.03);
  });
}
export function litterModel(kit, id) {
  return once(`litter-${id}`, () => {
    const p = pile(), white = paint(0xf7f5ee);
    if (id === 'newspaper') p.box(0.3, 0.02, 0.22, 0, 0.01, 0, white, 0, 0.3), p.box(0.2, 0.004, 0.03, 0, 0.022, -0.05, paint(0x33363a), 0, 0.3), p.box(0.2, 0.004, 0.08, 0.01, 0.022, 0.03, paint(0xa8adb2), 0, 0.3);
    if (id === 'cardBox') p.box(0.28, 0.16, 0.2, 0, 0.08, 0, paint(0xc49a6a, 0.9), 0, 0.4), p.box(0.14, 0.01, 0.2, 0.2, 0.15, -0.08, paint(0xb58a5a, 0.9), 0, 0.4);
    if (id === 'can') p.add(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 16), paint(0xd23b3b, 0.3), 0, 0.036, 0, 0, 0.5, Q), p.add(new THREE.CylinderGeometry(0.03, 0.03, 0.124, 16), paint(0xc8ccd2, 0.3), 0, 0.036, 0, 0, 0.5, Q);
    if (id === 'waterBottle') p.add(new THREE.CylinderGeometry(0.036, 0.036, 0.18, 14), paint(0xbfe2f2, 0.15), 0, 0.037, 0, 0, -0.4, Q), p.add(new THREE.CylinderGeometry(0.016, 0.016, 0.04, 10), paint(0x2f6fd0, 0.5), 0.1, 0.037, 0.043, 0, -0.4, Q);
    if (id === 'glassBottle') p.add(new THREE.CylinderGeometry(0.04, 0.04, 0.18, 14), paint(0x2f7a4a, 0.12), 0, 0.041, 0, 0, 0.3, Q), p.add(new THREE.CylinderGeometry(0.015, 0.03, 0.1, 12), paint(0x2f7a4a, 0.12), -0.13, 0.041, 0.04, 0, 0.3, Q);
    if (id === 'jamJar') p.cyl(0.05, 0.05, 0.1, 0, 0.05, 0, paint(0xe6d3d8, 0.1), 16), p.cyl(0.052, 0.052, 0.02, 0, 0.11, 0, paint(0xc8344a, 0.6), 16);
    if (id === 'appleCore') p.cyl(0.02, 0.02, 0.07, 0, 0.045, 0, paint(0xf3e6bf), 10), p.cyl(0.036, 0.025, 0.02, 0, 0.085, 0, paint(0xc8344a, 0.4), 12), p.cyl(0.025, 0.036, 0.02, 0, 0.012, 0, paint(0xc8344a, 0.4), 12);
    if (id === 'bananaSkin') for (let k = 0; k < 4; k++) p.box(0.15, 0.01, 0.035, Math.cos(k * Q + 0.3) * 0.07, 0.012, -Math.sin(k * Q + 0.3) * 0.07, paint(0xf2cf3a, 0.7), 0, k * Q + 0.3);
    if (id === 'bananaSkin') p.ball(0.022, 0, 0.018, 0, paint(0x7a5a2a), 8);
    return p.model(kit.madeModel, 1);
  });
}
// The ice cream van (cars.mjs `icecream`), its hatch towards +Z.
export function vanModel(kit) {
  return once('van', () => {
    const g = carGeometry('icecream').clone().rotateY(-Q);
    return kit.madeModel([{ geometry: g, material: carMaterial(), matrix: new THREE.Matrix4() }], 2.95);
  });
}

// ---- where they stand ----
const act = (offers, more = {}) => ({ act: 'interact', label: 'Look', offers, ...more });
const chalk = (kit, x, z, turn) => [hopscotch(kit), x, z, turn, { width: HOPS.step * 6 }, { act: 'hop', hops: HOPS, label: 'Hopscotch', walkable: true, offers: 'hopscotch', gap: 0.28 }, 0.004];
export const SPOTS = {
  park: { fountain: [8.2, 7.2], van: [13.6, 3.2, Math.PI], litter: [[3.6, 1.0], [-5, -0.9], [-13, 0.7], [0.8, 8.2], [-0.9, -9], [10.8, -0.9]] },
  street: { litter: [] },
  shops: { fountain: [0, 11], van: [-24, 6.6, 0], litter: [[-3.4, -1.4], [12.4, -1.2], [-13, 6.4], [5, 6.5], [18, 6.6], [-20, -1.3]] }
};
// What the page builds with later (the litter, the van): the kit world.mjs gave.
export const KITS = { kit: null };
export function littleThings(place, at, kit) {
  KITS.kit = kit;
  if (typeof document === 'undefined') return [];
  if (place === 'park') {
    const [fx, fz] = SPOTS.park.fountain;
    return [[fountain(kit), fx, fz, Math.PI, 1.76, act('fountain', { gap: 0.32 })], chalk(kit, 7.2, 0, Q), [books(kit), 8.4, 1.9, Math.PI, 1.74, act('bookCupboard', { gap: 0.35 })], [bins(kit), -14.2, 2.0, Math.PI, 1.03, act('bins', { gap: 0.35 })]];
  }
  if (place === 'street') SPOTS.street.litter = [[at.mid - 9, at.z0 + 2.3], [at.mid + 3, at.z0 + 2.2], [at.mid + 12, at.z0 + 11.2], [at.mid - 1.5, at.z0 + 11.3], [at.mid - 14, at.z0 + 2.4]];
  if (place === 'street') return [chalk(kit, at.mid + 7, at.z0 + 3.1, -Q), [books(kit), at.mid + 6.2, at.z0 + 11.6, Math.PI, 1.74, act('bookCupboard', { gap: 0.35 })], [bins(kit), at.mid - 5, at.z0 + 11.6, Math.PI, 1.03, act('bins', { gap: 0.35 })]];
  const [fx, fz] = SPOTS.shops.fountain;
  return [[fountain(kit), fx, fz, 0, 1.76, act('fountain', { gap: 0.32 })], chalk(kit, 21, at.FRONT + 3.2, Q), [books(kit), -17.5, at.squareZ - 2.2, 0, 1.74, act('bookCupboard', { gap: 0.35 })], [bins(kit), 10.6, at.squareZ - 2.6, 0, 1.03, act('bins', { gap: 0.35 })]];
}
