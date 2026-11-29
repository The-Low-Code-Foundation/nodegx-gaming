// The Kiln Compact's ships, seen (design/HOT-WORK.md): ship-breakers who build out of what they cut up. Ochre and
// soot, nothing matching, the frames showing, sodium floodlights. Built in code (no .glb yet), in metres, each ship's
// own frame as every ship here: x starboard, y up, -z the bow, the origin at her middle.
//
//   crucible()   the carrier (186 m): a dead hauler's bow, a bare truss spine, a despun hub with two hab cans swung
//                round it on tethers (`userData.rotor`, turned by kiln.mjs), fighters hung on open racks under the
//                truss (`userData.racks`, each slot's empty parent), a reactor and one big drive.
//   cleaver()    the frigate (58 m): armour slabs over a hauler's keel, all of it in her nose, and a mass driver down
//                her length that she aims by turning the whole ship.
//   spark()      the fighter (7.5 m): one gas tank, an open frame round a suited pilot, one long gun.
//   clinker()    the bomber (13 m): a slab with a two-seat cab and two slag torpedoes under it.
//
// Each returns a Group from ships.mjs `base` (so `setThrust` lights her plume) with `userData.kind` and, where she has
// parts a torpedo can be aimed at, `userData.aims` ({ id: [x, y, z] } in her frame). Looks only: no random numbers
// but the fixed ones below, no colliders.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft, metal, engine, base, haloTexture } from '../ships.mjs';
import { at, box, cyl, glow } from '../util.mjs';

export const KILN_COL = { ochre: '#8e5c2c', soot: '#3b2b21', rust: '#6d3b22', grey: '#6f6656', hazard: '#d8a224', lamp: '#ffb347', glass: '#ffcf7a' };

let M = null;
function mats() {
  if (M) return M;
  M = {
    ochre: metal(KILN_COL.ochre, { rough: 0.7, metalness: 0.3 }),
    soot: metal(KILN_COL.soot, { rough: 0.8, metalness: 0.25 }),
    rust: metal(KILN_COL.rust, { rough: 0.75 }),
    grey: metal(KILN_COL.grey, { rough: 0.6 }),
    bare: new THREE.MeshStandardMaterial({ color: '#4a3f36', roughness: 0.7, metalness: 0.6, flatShading: true }),
    hazard: new THREE.MeshStandardMaterial({ color: KILN_COL.hazard, roughness: 0.6, metalness: 0.2, flatShading: true }),
    black: new THREE.MeshStandardMaterial({ color: '#1a1512', roughness: 0.8, metalness: 0.2, flatShading: true }),
    radiator: new THREE.MeshStandardMaterial({ color: '#2a2420', roughness: 0.5, metalness: 0.5, emissive: '#3a1a08', flatShading: true, side: THREE.DoubleSide }),
    suit: new THREE.MeshStandardMaterial({ color: '#d0702a', roughness: 0.8, flatShading: true }),
    lamp: glow(KILN_COL.lamp),
    window: glow(KILN_COL.glass, 0.9)
  };
  return M;
}

/** A sodium floodlight: a hot point and a halo, `s` the halo's size. */
function lamp(g, x, y, z, s = 6) {
  const m = mats();
  g.add(at(new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.15, s * 0.05), 6, 4), m.lamp), x, y, z));
  const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color: KILN_COL.lamp, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  h.scale.setScalar(s * 0.4); // a glint, not a ball: `s` is how far it reads, not how big it is
  h.position.set(x, y, z);
  g.add(h);
  return h;
}

/** A rod from a to b (arrays), as a geometry to merge. */
function rod(a, b, r) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
  const geo = new THREE.CylinderGeometry(r, r, len, 5, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  geo.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return geo;
}

/** A square truss along z from z0 to z1, `h` its half size, bays `bay` long: four longerons and the braces. */
function truss(z0, z1, h, bay, r = 0.35) {
  const parts = [];
  const C = [[h, h], [-h, h], [-h, -h], [h, -h]];
  for (const [x, y] of C) parts.push(rod([x, y, z0], [x, y, z1], r * 1.6));
  const n = Math.max(1, Math.round((z1 - z0) / bay));
  for (let i = 0; i < n; i++) {
    const a = z0 + ((z1 - z0) * i) / n, b = z0 + ((z1 - z0) * (i + 1)) / n;
    for (let k = 0; k < 4; k++) {
      const [x0, y0] = C[k], [x1, y1] = C[(k + 1) % 4];
      parts.push(rod([x0, y0, a], [x1, y1, i % 2 ? a : b], r)); // a zigzag on each face
      parts.push(rod([x0, y0, a], [x1, y1, a], r)); // and a hoop at each bay
    }
  }
  return mergeGeometries(parts);
}

/** Mismatched plates on a block: the salvage showing. Fixed pattern (no dice). */
function patches(g, w, h, z0, z1, y = 0) {
  const m = mats();
  const P = [[0.3, 0.8, 0.2, 0.25, 'grey'], [-0.35, 0.6, 0.55, 0.2, 'rust'], [0.1, -0.7, 0.7, 0.3, 'soot'], [-0.2, 0.2, 0.15, 0.18, 'grey']];
  for (const [fx, fy, fz, fl, k] of P) {
    const len = (z1 - z0) * fl, z = z0 + (z1 - z0) * fz;
    for (const s of [-1, 1]) g.add(at(box(0.3, h * 0.35, len, m[k]), s * (w / 2 + 0.1), y + fy * h * 0.3, z));
    g.add(at(box(w * 0.4, 0.3, len * 0.8, m[k]), fx * w * 0.5, y + h / 2 + 0.1, z));
  }
}

/** Hazard chevrons: a band of yellow and black blocks round a block at z. */
function stripes(g, w, h, z, depth = 1.2, n = 8) {
  const m = mats();
  for (let i = 0; i < n; i++) {
    const mm = i % 2 ? m.black : m.hazard, x = -w / 2 + (w * (i + 0.5)) / n;
    g.add(at(box(w / n, 0.25, depth, mm), x, h / 2 + 0.12, z));
    g.add(at(box(w / n, 0.25, depth, mm), x, -h / 2 - 0.12, z));
  }
}

// --- the fighter ---------------------------------------------------------------------------------------------------

export function spark() {
  const m = mats(), g = base('#ffa040');
  g.userData.kind = 'spark';
  // The tank she is built round, and the drive behind it.
  g.add(at(cyl(1.05, 1.05, 5.2, m.ochre, 10), 0, 0, 1.2, Math.PI / 2));
  g.add(at(cyl(0.9, 1.05, 0.5, m.soot, 10), 0, 0, -1.6, Math.PI / 2));
  stripes(g, 2.1, 2.1, 2.8, 0.5, 6);
  engine(g, 0, 0, 3.8, 0.55, g.userData.engMat, g.userData.plumeMat, { len: 0.9, plume: 7 });
  // The open frame forward, and the pilot strapped in it, suited, in the open.
  const frame = [
    rod([1, 1, -1.8], [1, 1, -4.4], 0.07), rod([-1, 1, -1.8], [-1, 1, -4.4], 0.07), rod([1, -1, -1.8], [1, -1, -4.4], 0.07), rod([-1, -1, -1.8], [-1, -1, -4.4], 0.07),
    rod([1, 1, -4.4], [-1, 1, -4.4], 0.07), rod([1, -1, -4.4], [-1, -1, -4.4], 0.07), rod([1, 1, -4.4], [1, -1, -4.4], 0.07), rod([-1, 1, -4.4], [-1, -1, -4.4], 0.07),
    rod([1, 1, -1.8], [-1, -1, -4.4], 0.05), rod([-1, 1, -1.8], [1, -1, -4.4], 0.05)
  ];
  g.add(new THREE.Mesh(mergeGeometries(frame), m.bare));
  g.add(at(box(0.9, 0.2, 1.1, m.soot), 0, -0.55, -2.9)); // the seat pan
  g.add(at(cyl(0.3, 0.32, 0.9, m.suit, 6), 0, -0.05, -2.8)); // body
  g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.27, 8, 6), m.suit), 0, 0.55, -2.85)); // helmet
  g.add(at(box(0.36, 0.1, 0.1, m.window), 0, 0.57, -3.12)); // visor
  // The gun, long, under her.
  g.add(at(cyl(0.16, 0.16, 6.2, m.black, 6), 0, -1.25, -1.6, Math.PI / 2));
  g.add(at(box(0.5, 0.4, 1.4, m.soot), 0, -1.05, 0.3));
  lamp(g, 0, 1.1, -4.4, 2.5);
  g.userData.size = [2.2, 2.4, 4.6];
  return g;
}

// --- the bomber ----------------------------------------------------------------------------------------------------

export function clinker() {
  const m = mats(), g = base('#ffa040');
  g.userData.kind = 'clinker';
  const HULL = [{ z: -6.5, w: 2.2, h: 1.6, c: 0.2 }, { z: -4.5, w: 3.8, h: 2.8, c: 0.15 }, { z: 4.5, w: 4, h: 3, c: 0.15 }, { z: 6, w: 3.2, h: 2.4, c: 0.2 }];
  g.add(loft(HULL, m.ochre, { uv: 5, chamfer: 0.15 }));
  patches(g, 4, 3, -3, 4);
  g.add(at(box(2.6, 0.7, 0.2, m.window), 0, 0.7, -5.4)); // the cab's two-seat window
  stripes(g, 4, 3, 4.8, 0.6, 8);
  engine(g, 0, 0, 6, 0.9, g.userData.engMat, g.userData.plumeMat, { len: 1, plume: 7 });
  // Two slag torpedoes on the belly.
  g.userData.torps = [];
  for (const s of [-1, 1]) {
    const t = at(cyl(0.45, 0.45, 5.2, m.grey, 8), s * 1.1, -1.95, 0.2, Math.PI / 2);
    g.add(t);
    g.userData.torps.push(t);
  }
  lamp(g, 0, 1.6, -5.5, 3);
  g.userData.size = [2.4, 2.4, 7];
  return g;
}

// --- the frigate ---------------------------------------------------------------------------------------------------

export function cleaver() {
  const m = mats(), g = base('#ff9038');
  g.userData.kind = 'cleaver';
  // The keel: a hauler's after section, plain.
  g.add(loft([{ z: -18, w: 12, h: 8 }, { z: 0, w: 13, h: 8.5 }, { z: 18, w: 10, h: 7 }, { z: 25, w: 8, h: 6 }], m.grey, { uv: 10 }));
  patches(g, 13, 8.5, -16, 18);
  // The armour: slabs welded over the bow, overlapping, darker, thick.
  const slab = (w, h, d, x, y, z, rx = 0, ry = 0) => g.add(at(box(w, h, d, m.soot), x, y, z, rx, ry));
  slab(14, 10, 2.5, 0, 0, -18.5);
  slab(11, 7.5, 2.5, 0, 0, -21.5);
  slab(8, 5, 2.5, 0, 0, -24);
  for (const s of [-1, 1]) {
    slab(1.6, 9.5, 14, s * 7.2, 0, -12, 0, s * 0.08);
    slab(12, 1.6, 12, 0, s * 4.8, -12, s * -0.06, 0);
  }
  stripes(g, 14, 10, -17, 0.8, 10);
  // The mass driver down her length, its muzzle well out past the armour.
  g.add(at(cyl(0.75, 0.75, 52, m.black, 8), 0, 0, -12, Math.PI / 2));
  for (let z = -36; z <= -24; z += 4) g.add(at(cyl(1.05, 1.05, 0.6, m.bare, 8), 0, 0, z, Math.PI / 2)); // its coils
  g.add(at(cyl(1.2, 0.9, 1.2, m.hazard, 8), 0, 0, -38.2, Math.PI / 2));
  // Her bridge: a box set on her back, windows forward.
  g.add(at(box(5, 2.6, 6, m.ochre), 0, 5.4, -2));
  g.add(at(box(4.2, 0.7, 0.2, m.window), 0, 5.7, -5.05));
  // Two close-in guns, one a side.
  for (const s of [-1, 1]) {
    g.add(at(cyl(0.8, 0.9, 1, m.soot, 8), s * 6.8, 2.6, 6));
    g.add(at(cyl(0.12, 0.12, 2.6, m.black, 5), s * 6.8, 3, 4.6, Math.PI / 2));
  }
  // Radiators aft, folded flat along her flanks.
  for (const s of [-1, 1]) g.add(at(box(0.25, 5, 12, m.radiator), s * 5.6, 0, 14));
  engine(g, 0, 0, 25, 2.6, g.userData.engMat, g.userData.plumeMat, { len: 2.4, plume: 7 });
  lamp(g, 0, 5.5, -22, 10);
  lamp(g, 7.5, 0, 0, 7);
  lamp(g, -7.5, 0, 0, 7);
  g.userData.aims = { drive: [0, 0, 24], gun: [0, 0, -30], bridge: [0, 5.4, -2], keel: [0, 0, 6] };
  g.userData.size = [7.5, 5.5, 30];
  return g;
}

// --- the carrier ---------------------------------------------------------------------------------------------------

/** The Crucible. `opts.racks`: what hangs on each of the eight rack slots ('spark', 'clinker' or null), port first,
 *  bow to stern. */
export function crucible({ racks = ['spark', 'spark', 'spark', 'clinker', 'spark', 'spark', 'spark', 'clinker'] } = {}) {
  const m = mats(), g = base('#ff8a30');
  g.userData.kind = 'crucible';
  // The bow: a dead hauler's forward end, z -93 to -53, cut off square aft and welded to the truss.
  const BOW = [{ z: -93, w: 10, h: 9 }, { z: -88, w: 20, h: 20 }, { z: -80, w: 24, h: 26 }, { z: -53, w: 24, h: 26 }];
  g.add(loft(BOW, m.ochre, { uv: 14 }));
  patches(g, 24, 26, -86, -56);
  g.add(at(box(24.6, 26.6, 1.2, m.rust), 0, 0, -53.4)); // the cut, plated over
  stripes(g, 24, 26, -60, 2, 12);
  for (const s of [-1, 1]) g.add(at(box(6, 1, 0.3, m.window), s * 6, 6, -89.5)); // the old bridge's windows, lit
  // The truss spine, z -53 to 77, and a cable run along its back.
  g.add(new THREE.Mesh(truss(-53, 77, 5, 10), m.bare));
  g.add(at(cyl(0.6, 0.6, 130, m.soot, 6), 0, 5.6, 12, Math.PI / 2));
  // The hub, z -15 to 1: held still (her bridge is in it); the rotor round it turns.
  g.add(at(cyl(10, 10, 16, m.ochre, 16), 0, 0, -7, Math.PI / 2));
  g.add(at(cyl(10.4, 10.4, 1.2, m.hazard, 16), 0, 0, -14.6, Math.PI / 2));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.add(at(box(2.4, 0.8, 0.2, m.window), Math.cos(a) * 10.1, Math.sin(a) * 10.1, -15.2, 0, 0, a + Math.PI / 2));
  }
  const rotor = new THREE.Group();
  rotor.position.set(0, 0, -7);
  for (const s of [-1, 1]) {
    // The tether: two cables and a lift car's rail, from the hub's race to the can.
    rotor.add(new THREE.Mesh(mergeGeometries([rod([1.2, s * 10.5, 0], [1.2, s * 41, 0], 0.22), rod([-1.2, s * 10.5, 0], [-1.2, s * 41, 0], 0.22), rod([0, s * 10.5, 2], [0, s * 41, 2], 0.12)]), m.bare));
    rotor.add(at(box(2.2, 2, 2, m.ochre), 0, s * 24, 2)); // the lift car, part way out
    // The can: a hauler's crew module, 14 m long, its floor toward the hub.
    const can = new THREE.Group();
    can.position.set(0, s * 47, 0);
    can.add(at(cyl(5, 5, 14, m.ochre, 12), 0, 0, 0, Math.PI / 2));
    can.add(at(cyl(5.2, 5.2, 0.6, m.rust, 12), 0, 0, -6.6, Math.PI / 2));
    can.add(at(cyl(5.2, 5.2, 0.6, m.rust, 12), 0, 0, 6.6, Math.PI / 2));
    for (let k = -2; k <= 2; k++) for (const x of [-1, 1]) can.add(at(box(0.2, 0.9, 1.6, m.window), x * 5.05, s * -1.2, k * 2.6));
    rotor.add(can);
    lamp(rotor, 0, s * 52.5, 0, 8);
  }
  g.add(rotor);
  g.userData.rotor = rotor;
  g.userData.rpm = 4.6; // 42–52 m out: about a g at the cans' floors
  // The racks under the truss: a beam each side, four slots on each, a clamp arm at each slot.
  const SLOTS = [];
  for (const s of [-1, 1]) {
    g.add(at(box(1.2, 1.2, 60, m.soot), s * 6.5, -6.6, 44));
    for (let i = 0; i < 4; i++) {
      const z = 22 + i * 14;
      g.add(at(box(0.6, 3.4, 0.6, m.bare), s * 6.5, -8.6, z));
      const slot = new THREE.Group();
      slot.position.set(s * 6.5, -11.8, z);
      g.add(slot);
      SLOTS.push(slot);
    }
    lamp(g, s * 6.5, -7.8, 15, 9);
    lamp(g, s * 6.5, -7.8, 75, 9);
  }
  g.userData.racks = SLOTS.map((slot, i) => {
    const kind = racks[i] ?? null;
    if (kind) {
      const craft = kind === 'clinker' ? clinker() : spark();
      craft.rotation.x = 0; // hung nose forward, level
      slot.add(craft);
      return { slot, kind, craft };
    }
    return { slot, kind: null, craft: null };
  });
  // Turrets: a twin mount on the bow's back and one under it. Named as a ship's hull.glb names hers (`turret-dorsal`,
  // its `turret-dorsal-guns`), so skirmish.mjs trains the gunhouse (rotation.y) and lays the guns (rotation.x, about
  // their trunnions); `muzzles` are the barrels' mouths in the guns' frame.
  g.userData.turrets = [];
  for (const s of [1, -1]) {
    const t = new THREE.Group();
    t.name = s > 0 ? 'turret-dorsal' : 'turret-ventral';
    t.position.set(0, s * 13.6, -72);
    t.add(at(cyl(3, 3.4, 2, m.soot, 10), 0, 0, 0));
    const guns = new THREE.Group();
    guns.name = `${t.name}-guns`;
    guns.position.set(0, s * 0.6, 0);
    for (const x of [-0.9, 0.9]) guns.add(at(cyl(0.3, 0.3, 7, m.black, 6), x, 0, -4, Math.PI / 2));
    guns.userData.muzzles = [[-0.9, 0, -7.5], [0.9, 0, -7.5]];
    t.userData.recoil = 0.8; // metres the guns slam back
    t.add(guns);
    g.add(t);
    g.userData.turrets.push(t);
  }
  // Radiators: two big flat panels off the truss aft, edge on to the sun.
  for (const s of [-1, 1]) {
    g.add(at(box(26, 0.3, 30, m.radiator), s * 19, 0, 55));
    g.add(at(box(26, 0.4, 0.6, m.hazard), s * 19, 0, 40.2));
  }
  // The reactor and the drive, z 77 to 93.
  g.add(at(box(16, 16, 10, m.rust), 0, 0, 82));
  g.add(at(box(14, 3, 8, m.ochre), 0, 9, 82));
  stripes(g, 16, 16, 86.5, 1, 10);
  engine(g, 0, 0, 87, 6.5, g.userData.engMat, g.userData.plumeMat, { len: 5, plume: 9 });
  lamp(g, 0, 13.5, -90, 16);
  lamp(g, 12.5, 12.5, -60, 12);
  lamp(g, -12.5, 12.5, -60, 12);
  lamp(g, 0, 9, 80, 12);
  // Aim points (kiln.mjs `PARTS`): where a torpedo locked on each part goes.
  g.userData.aims = { drive: [0, 0, 86], 'turret-d': [0, 13.6, -72], 'turret-v': [0, -13.6, -72], 'rack-port': [-6.5, -10, 44], 'rack-stbd': [6.5, -10, 44], hub: [0, 0, -7], spine: [0, 0, 25], bow: [0, 0, -73] };
  g.userData.size = [14, 14, 93];
  return g;
}
