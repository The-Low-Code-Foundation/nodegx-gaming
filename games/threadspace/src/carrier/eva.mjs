// Space walks from the cutter (design/COMMAND.md phase 8): out of her airlock in the heavy suit, on a lanyard paid out
// from a reel at the lock, with the suit's puffer, to bring in what no craft's doors can take: a data core, a sensor
// pod, a body, loose cargo. Pulled back to the lock and stowed in her hold, it counts in the mission once she is home
// (src/core/missions.mjs `walked`, src/carrier/missions.mjs `fromHolds`).
//
// The first game's `controllers/eva.mjs` was the start (a jetpack with six degrees of freedom, a use within reach);
// what is here is weightless.mjs's way of moving, taken outside:
//
// - **The lock** (the layout's `dock`, her docking port): E at it from inside, with her out in space and not under way,
//   is "Suit up and go out on the lanyard" (main.mjs). The lock cycles (`EVA.cycle` s, the ship's `airlock` call) and
//   you are outside the door in the heavy suit (`vac`), clipped to the reel. E at the door from outside goes back in.
// - **The lanyard** pays out from the reel by the door as you go, up to its set length (`EVA.line`, `[` `]` change it
//   between `EVA.lines`), and takes up its own slack, so it is always taut, drawn from your chest to the reel. At its
//   length it stops you (what you had outward is taken off with a little spring back). Space, with no hold in reach,
//   runs the reel's motor: it hauls you back toward the lock.
// - **The puffer** (the suit's, weightless.mjs `Floater`: the same bottle, `floater.gas`, m/s of Δv): W S A D R F puff
//   you along your look's axes, Shift harder, X brakes you against her. Carrying something heavy, every push does
//   less (`LOOT` masses against yours, `EVA.you`). At the lock the bottle tops up from her line.
// - **Her skin** (`holds`, built from the dock and found on her real hull, `Solids` of collide.mjs): rails either side of
//   the door, over and under it, and two runs along her flank fore and aft. Space takes the one in reach (or one you
//   look at a little further off); A D pull you along it, hand over hand, onto the next; W pushes off (held: harder)
//   where you look; Space again lets go. Her hull is solid: you meet it (`hullNear`), slide along it, and a hard knock
//   hurts. Holding a rail, her machinery comes to you through your gloves (ambience.mjs `outside.touch`).
// - **What is out there** (`loot`): the mission's small things near her, handed over by the space map's crossing
//   (fleet.mjs `crossTo`, voyage.mjs `eva`), each a mesh in the world at its place against the host. E within reach
//   takes hold of it; it comes with you (`LOOT`: its mass slows you), G lets it go; E by the door stows it in her hold
//   (`voyage.eva[berth].hold`). `scatter()` puts a test set round her (the console and the scripted check).
// - **A hand of hers** can go instead of you (crew-orders.mjs, 9): their body leaves their post, the lock cycles, and
//   they go out, take the nearest thing in reach, bring it back and stow it, and come in when nothing more is in reach
//   (`brain`). Going into them (possess.mjs, seat `eva`) puts you in their suit where they are; letting go hands them
//   back to it.
//
// The walk is kept in the world frame (your place and velocity, `w.p`, `w.v`), so whatever she does under you (a turn,
// a burn) is felt as it would be: held to a rail you go with her; adrift, the lanyard catches you. Your look `w.q` is in
// her frame. The view is first person, or V for one from behind (your figure, the line). Nothing here runs until
// someone goes out, and it draws no random numbers (each thing's tumble is seeded by its id), so the scripted checks
// that do not walk keep their hashes.

import * as THREE from 'three';
import { Solids } from './collide.mjs';
import { HOLD } from './weightless.mjs';
import { crewMember, removeCrew } from './crew.mjs';
import { mulberry } from '../util.mjs';
import { loadVoyage, saveVoyage } from '../core/voyage.mjs';

export const EVA = {
  line: 50, // m: the lanyard's set length
  lines: [15, 80], // m: what `[` `]` set it between, `lineStep` at a time
  lineStep: 5,
  look: 0.0022, // rad a pixel of the mouse
  roll: 1.1, // rad/s: Z C
  turn: 1.2, // rad/s: the arrow keys
  puff: 0.45, // m/s²: the puffer pushing you (you and the suit, carrying nothing)
  fast: 0.9, // m/s²: with Shift
  brake: 0.9, // m/s²: X, against your drift (against her)
  haul: [0.7, 1.5], // m/s² and m/s: the reel hauling you in (Space with nothing in reach)
  reach: 1.4, // m from your eye to a rail you can take
  catch: 2.6, // m: one you look at this far off you can still take: you pull yourself in to it
  pull: 0.9, // m/s along a rail, hand over hand (A D)
  swap: 1.9, // m from your hand to the next rail you reach for, at a rail's end
  push: [0.7, 1.8], // m/s: a tap of W off a rail, and W held for `charge` s
  charge: 0.8,
  r: 0.42, // m: your body's radius against her hull, round your eye
  hurt: 2.2, // m/s into her hull that hurts
  per: 0.12, // how hurt, a m/s over `hurt`
  grab: 1.5, // m from your eye to a thing's skin: E takes hold of it
  stow: 2.4, // m from the door: E stows what you carry
  lock: 1.9, // m from the door: E goes back in
  you: 160, // kg: you in the heavy suit
  cycle: 6, // s the lock takes to cycle, each way
  refill: 8, // s for her line to fill your bottle at the lock
  eye: 1.62 // m from a figure's feet to its eye
};

/** What each kind of thing weighs (kg), how far round its middle it reaches (m), and what it is called. */
export const LOOT = {
  core: { mass: 25, r: 0.45, word: 'data core' },
  sensor: { mass: 60, r: 0.75, word: 'sensor pod' },
  body: { mass: 140, r: 0.95, word: 'body' },
  crates: { mass: 220, r: 0.8, word: 'cargo' }
};

const RAIL_COL = '#d8a530'; // as the airless hangar's rails (sets/hangar.mjs)
const LINE_COL = '#ff7a30'; // as the hangar's lanyards (weightless.mjs)
const Y = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _e = new THREE.Vector3(), _f = new THREE.Vector3(), _g = new THREE.Vector3(), _h = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _fq = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const OUT = { point: new THREE.Vector3(), normal: new THREE.Vector3(), dist: 0 };
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.3, ...o });
const lit = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });

/** The mesh of a small thing adrift, of `kind` (its own materials: the cutaway's planes go on shared ones). */
export function lootMesh(kind) {
  const g = new THREE.Group();
  const add = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    g.add(o);
    return o;
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  if (kind === 'core') {
    // A ship's data core: a dark armoured case, a cyan status strip, two yellow handles, its torn connector.
    const dark = std('#2b3036', { metalness: 0.6, roughness: 0.4 }), hand = std('#d8a530'), cyan = lit('#46d0ff');
    add(B(0.5, 0.36, 0.7), dark);
    add(B(0.04, 0.05, 0.6), cyan, 0.24, 0.12, 0);
    add(B(0.04, 0.05, 0.6), cyan, -0.24, 0.12, 0);
    for (const z of [-0.22, 0.22]) add(B(0.3, 0.04, 0.04), hand, 0, 0.24, z), add(B(0.04, 0.08, 0.04), hand, -0.13, 0.2, z), add(B(0.04, 0.08, 0.04), hand, 0.13, 0.2, z);
    add(B(0.38, 0.26, 0.05), std('#5a5f66'), 0, 0, 0.37);
    for (const x of [-0.1, 0, 0.1]) add(new THREE.CylinderGeometry(0.015, 0.015, 0.25, 5), std('#b06030'), x, -0.05, 0.5, Math.PI / 2 + x, 0, x * 2);
  } else if (kind === 'sensor') {
    // A sensor pod torn off a mast: a white cylinder, a dish at its end, a cable bundle, a red lamp still blinking.
    const white = std('#c9ccd0', { metalness: 0.2 }), grey = std('#7b8188');
    add(new THREE.CylinderGeometry(0.28, 0.28, 1.2, 14), white, 0, 0, 0, Math.PI / 2);
    add(new THREE.SphereGeometry(0.45, 16, 8, 0, Math.PI * 2, 0, 0.9), grey, 0, 0, -0.62, -Math.PI / 2);
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 6), grey, 0, 0, -0.85, Math.PI / 2);
    for (const a of [0, 2.1, 4.2]) add(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 5), std('#303438'), Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.78, Math.PI / 2 + Math.cos(a) * 0.3, 0, Math.sin(a) * 0.4);
    add(B(0.6, 0.06, 0.2), std('#d8a530'), 0, 0.3, 0.1);
    const lamp = add(new THREE.SphereGeometry(0.05, 8, 6), lit('#ff3030'), 0, 0.3, 0.45);
    g.userData.blink = lamp;
  } else if (kind === 'body') {
    // A body in a white pressure suit, limbs loose, the visor gold and dark.
    const suit = std('#d8d2c4', { metalness: 0.05, roughness: 0.85 }), band = std('#c25a2a', { metalness: 0.05 });
    add(B(0.46, 0.6, 0.3), suit, 0, 0.3, 0);
    add(B(0.4, 0.5, 0.18), std('#9aa0a6'), 0, 0.32, 0.22);
    add(B(0.48, 0.06, 0.32), band, 0, 0.45, 0);
    add(new THREE.SphereGeometry(0.17, 14, 10), suit, 0, 0.78, 0);
    add(new THREE.SphereGeometry(0.14, 14, 8, -1.1, 2.2, 0.8, 1.2), std('#c89b3c', { metalness: 1, roughness: 0.15 }), 0, 0.79, -0.05);
    const limb = (len) => new THREE.CapsuleGeometry(0.075, len, 4, 8);
    add(limb(0.5), suit, -0.33, 0.35, -0.05, 0.4, 0, 0.9);
    add(limb(0.5), suit, 0.33, 0.42, 0.05, -0.3, 0, -1.3);
    add(limb(0.7), suit, -0.13, -0.38, 0.05, 0.35, 0, 0.12);
    add(limb(0.7), suit, 0.14, -0.36, -0.1, -0.5, 0, -0.2);
  } else {
    // Loose cargo: a crate in straps, a stencilled band.
    const wood = std('#9a6b2f', { metalness: 0.1, roughness: 0.8 }), strap = std('#2a2622');
    add(B(1.1, 0.75, 0.75), wood);
    for (const x of [-0.35, 0.35]) add(B(0.06, 0.78, 0.78), strap, x, 0, 0);
    add(B(1.12, 0.12, 0.77), std('#c8b050'), 0, 0.2, 0);
  }
  g.traverse((o) => o.isMesh && (o.castShadow = false));
  return g;
}

/** A ring that keeps its size on the screen: where a thing adrift is, from further off than you can see it. */
let RING = null;
function ringSprite(color) {
  if (!RING) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    x.strokeStyle = '#fff';
    x.lineWidth = 4;
    x.beginPath();
    x.arc(32, 32, 22, 0, Math.PI * 2);
    x.stroke();
    RING = new THREE.CanvasTexture(c);
    RING.colorSpace = THREE.SRGBColorSpace;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: RING, color, transparent: true, depthWrite: false, sizeAttenuation: false, opacity: 0.8 }));
  s.scale.set(0.03, 0.03, 1);
  s.renderOrder = 900;
  return s;
}

export class SpaceWalk {
  /** `G` the game in hand (main.mjs): `C`, `body`, `berth`, `walk`, `walker`, `setMode`, `fadeThen`, `hud`, `sfx`,
   *  `possession`, `roster`, `orders`. `ctx`: `world` (the group outside the ship), `key` (her berth's voyage key, or
   *  null), `say(text, secs)`. */
  constructor(G, { world, host = null, key = null, say = () => {} }) {
    Object.assign(this, { G, world, host, vkey: key, say });
    const { C, L } = G;
    this.C = C;
    this.dk = L.dock;
    this.lock = this.dk && C.rooms.get(this.dk.room);
    this.line = EVA.line;
    this.w = null; // the one outside: { who, c, e, m, fig, p, v, q, held, carry, gas, ai, view }
    this.cycling = null; // the lock working: { dir: 'out' | 'in', t, w }
    this.loot = []; // what is out there: { id, kind, name, value, obj, ring, p, v, spin, taken, stowed }
    this.was = new Set();
    this.html = '';
    this.el = document.getElementById('c-eva');
    this.prev = new THREE.Matrix4(); // her frame's matrix at the last frame
    this.before = new THREE.Matrix4(); // and at the one before (`pointVel` between frames)
    this.inFrame = false;
    this.started = false;
    this.lastVel = new THREE.Vector3();
    if (!this.dk || !this.lock) return;
    // Where things are on her, in her frame: the door's middle, just outside (where you come out and stow), and the
    // reel beside it, aft and low, that the line pays out from.
    const out = (this.out = new THREE.Vector3(...(this.dk.out ?? [1, 0, 0])).normalize());
    const [dx, dy, dz] = this.dk.at;
    this.sill = dy - this.dk.h / 2;
    this.door = new THREE.Vector3(this.dk.skin ?? dx, dy, dz);
    this.stowAt = this.door.clone().addScaledVector(out, 0.9);
    this.solids = new Solids(C, { scaled: true });
    this.holds = [];
    this.group = new THREE.Group();
    this.group.name = 'eva-holds';
    this.buildHolds();
    (C.exterior ?? C.frame).add(this.group);
    this.lanyard = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: LINE_COL }));
    this.lanyard.frustumCulled = false;
    this.lanyard.visible = false;
    world.add(this.lanyard);
    // What the crossing handed over (fleet.mjs `crossTo`): the mission's small things near her.
    const rec = this.vkey && loadVoyage().eva?.[this.vkey];
    for (const t of rec?.things ?? []) if (!(rec.hold ?? []).includes(t.id)) this.addLoot(t);
  }

  // --- her skin ------------------------------------------------------------------------------------------------------

  /** The nearest point of her hull to `p` (world) within `r` m: { p, n (out of it), d } in the world, or null. */
  hullNear(p, r) {
    let best = null;
    for (const s of this.solids.list) {
      if (s.kind !== 'mesh' || !s.obj.visible) continue;
      const g = s.obj.geometry, sc = s.obj.matrixWorld.getMaxScaleOnAxis() || 1;
      _m.copy(s.obj.matrixWorld).invert();
      const lp = _a.copy(p).applyMatrix4(_m);
      if (g.boundingSphere && lp.distanceTo(g.boundingSphere.center) > g.boundingSphere.radius + r / sc) continue;
      if (!s.closest(lp, r / sc, OUT)) continue;
      const d = OUT.dist * sc;
      if (best && d >= best.d) continue;
      best ??= { p: new THREE.Vector3(), n: new THREE.Vector3(), d };
      best.d = d;
      best.p.copy(OUT.point).applyMatrix4(s.obj.matrixWorld);
      best.n.copy(OUT.normal).transformDirection(s.obj.matrixWorld);
    }
    return best;
  }

  /** Rails on her skin round the door and along her flank: each end found on her hull and stood 12 cm off it. */
  buildHolds() {
    const { C, out, door, dk } = this, L = C.L;
    C.obj.updateMatrixWorld(true);
    const hw = dk.w / 2, top = dk.at[1] + dk.h / 2, z0 = dk.at[2];
    const env = L.envelope ?? { min: [-5, -3, -17], max: [5, 3, 17] };
    const want = [
      [[this.sill + 0.25, z0 - hw - 0.25], [top - 0.15, z0 - hw - 0.25], 'upright'],
      [[this.sill + 0.25, z0 + hw + 0.25], [top - 0.15, z0 + hw + 0.25], 'upright'],
      [[top + 0.3, z0 - hw], [top + 0.3, z0 + hw], 'rail'],
      [[this.sill - 0.3, z0 - hw], [this.sill - 0.3, z0 + hw], 'foot']
    ];
    // Two runs along her flank, fore and aft of the door, in lengths with gaps (as dressHolds lays a wall's).
    for (const y of [top + 0.3, this.sill - 0.3]) {
      for (let z = z0 - hw - 1.6; z > env.min[2] + 3; z -= 2.6) want.push([[y, z - 1.3], [y, z], 'rail']);
      for (let z = z0 + hw + 0.9; z < env.max[2] - 4; z += 2.6) want.push([[y, z], [y, z + 1.3], 'rail']);
    }
    const onSkin = ([y, z]) => {
      const probe = C.frame.localToWorld(_b.set(door.x, y, z).addScaledVector(out, 1.5));
      const h = this.hullNear(probe, 3);
      if (!h) return null;
      const p = C.frame.worldToLocal(h.p.clone());
      const n = h.n.clone().transformDirection(_m.copy(C.frame.matrixWorld).invert());
      if (n.dot(out) < 0.35) return null; // not her flank here (a fold, a fitting's top)
      return { s: p, p: p.clone().addScaledVector(n, 0.12), n };
    };
    const rail = std(RAIL_COL, { metalness: 0.5, roughness: 0.45 }), foot = std('#5b626c', { metalness: 0.5 });
    for (const [A, B, kind] of want) {
      const a = onSkin(A), b = onSkin(B);
      if (!a || !b || a.p.distanceTo(b.p) < 0.4) continue;
      const n = a.n.clone().add(b.n).normalize();
      this.holds.push({ a: a.p, b: b.p, n, kind });
      // The bar, and a standoff to her skin at each end.
      const len = a.p.distanceTo(b.p), m = kind === 'foot' ? foot : rail;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, len, 6), m);
      bar.position.copy(a.p).lerp(b.p, 0.5);
      bar.quaternion.setFromUnitVectors(Y, _c.subVectors(b.p, a.p).normalize());
      this.group.add(bar);
      for (const e of [a, b]) {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.13, 5), m);
        st.position.copy(e.s).lerp(e.p, 0.5);
        st.quaternion.setFromUnitVectors(Y, e.n);
        this.group.add(st);
      }
    }
    // The reel: a drum on a bracket aft of the door, low, the line leaving it from its face.
    const r = onSkin([this.sill + 0.35, z0 + hw + 0.75]);
    const at = r ? r.s.clone() : door.clone().setY(this.sill + 0.35).setZ(z0 + hw + 0.75);
    const n = r?.n ?? out;
    const reel = new THREE.Group();
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16), std('#3d444c', { metalness: 0.6 }));
    drum.position.y = 0.14;
    reel.add(drum);
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.11, 16), std(LINE_COL, { metalness: 0.05, roughness: 0.9 }));
    coil.position.y = 0.14;
    reel.add(coil);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.36), std('#5b626c', { metalness: 0.5 }));
    plate.position.y = 0.02;
    reel.add(plate);
    reel.position.copy(at);
    reel.quaternion.setFromUnitVectors(Y, n);
    this.group.add(reel);
    this.reel = at.clone().addScaledVector(n, 0.28);
    // A refill point beside it: the lock's gas line (a dark panel, a cyan ring).
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 18), lit('#46d0ff'));
    ring.position.copy(at).addScaledVector(n, 0.06).add(_c.set(0, 0.45, 0));
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    this.group.add(ring);
  }

  // --- what is out there ---------------------------------------------------------------------------------------------

  /** A thing adrift: `t` { id, kind, name, value, p: [x, y, z] against the host (or `world` true: in the world),
   *  v: [x, y, z] }. */
  addLoot(t) {
    const H = this.host;
    const p = new THREE.Vector3(...t.p);
    if (!t.world && H) H.frame.localToWorld(p);
    const v = new THREE.Vector3(...(t.v ?? [0, 0, 0]));
    if (!t.world && H) v.applyQuaternion(H.frame.getWorldQuaternion(_q));
    const obj = lootMesh(t.kind);
    obj.name = `loot-${t.id}`;
    obj.position.copy(p);
    const r = mulberry([...t.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0);
    obj.rotation.set(r() * 6, r() * 6, r() * 6);
    const ring = ringSprite('#ffc850');
    obj.add(ring);
    this.world.add(obj);
    const spin = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.25);
    this.loot.push({ ...t, obj, ring, p, v, spin, K: LOOT[t.kind] ?? LOOT.crates, taken: false, stowed: false });
  }

  /** A test set round her (the console, the scripted check): a core, a sensor, a body and a crate, 10 to 30 m out from
   *  her side by the door. */
  scatter() {
    const { C, out, door } = this;
    C.obj.updateMatrixWorld(true);
    const set = [['test-core', 'core', 'A data core', 300, [12, 1.5, -2]], ['test-sensor', 'sensor', 'A sensor pod', 200, [18, -2, 5]], ['test-body', 'body', 'A body', 0, [24, 3, -8]], ['test-crate', 'crates', 'Loose cargo', 150, [30, -1, 2]]];
    for (const [id, kind, name, value, [o, y, z]] of set) {
      if (this.loot.some((l) => l.id === id)) continue;
      const p = C.frame.localToWorld(door.clone().addScaledVector(out, o).add(_c.set(0, y, z)));
      this.addLoot({ id, kind, name, value, p: p.toArray(), v: this.G.body.vel.toArray(), world: true });
    }
    return this.loot.map((l) => l.id);
  }

  /** The things you could take: not stowed, not carried by anyone. */
  free() {
    return this.loot.filter((l) => !l.stowed && !l.taken);
  }

  // --- going out and coming in ---------------------------------------------------------------------------------------

  /** Why nobody can go out now, or null: she must be out in space (off her cradle) and not burning, with nobody out. */
  cant() {
    const { G } = this;
    if (!this.dk) return 'She has no airlock to go out by.';
    if (this.w || this.cycling) return `${this.cycling ? 'The lock is cycling' : `${this.nameOf(this.w)} is outside`}: one on the line at a time.`;
    if (G.berth && G.berth.phase !== 'out') return 'Not in the hangar: she has to be out in space for a walk.';
    if (this.accel > 0.3) return 'Not while she is burning: have the helm hold her (O, then 6).';
    return null;
  }

  nameOf(w) {
    return w?.c?.who ?? w?.e?.name ?? 'You';
  }

  /** Out through the lock: `c` a hand of hers (crew-orders.mjs) to go by themselves, or null for you (as whoever you
   *  are in). */
  goOut(c = null) {
    const why = this.cant();
    if (why) return this.say(why, 4), false;
    const { G } = this;
    const you = !c;
    const cur = G.possession?.cur;
    if (you && cur) c = G.orders?.crew.find((x) => x.id === cur.e.person) ?? null;
    const e = c ? G.roster?.find(`officer:${c.id}`) : cur?.e ?? null;
    const m = e?.m ?? null;
    const w = { c, e, m, you, ai: !you, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), held: null, carry: null, gas: you ? G.walker.floater?.gas ?? HOLD.gas : HOLD.gas, view: 'eye', charge: -1, brain: { state: 'pick', t: 0 }, was: c?.job ?? null };
    if (c) c.job = 'eva';
    // Their body leaves their post (yours, the one you are in, is hidden already).
    if (m && !you) {
      w.home = { g: m.root.parent, pos: m.root.position.clone(), rot: m.root.rotation.y, pose: m.pose };
      m.outside = true;
      m.root.visible = false;
    }
    this.cycling = { dir: 'out', t: EVA.cycle, w };
    this.started = true;
    G.C.bus?.emit('call', { id: 'airlock', how: 'Airlock cycling. Pumping down.' });
    G.sfx?.cue('hiss', { vol: 0.35 });
    if (you) {
      this.say('Heavy suit on, helmet sealed, lanyard clipped to the reel. The lock pumps down.', 5);
      G.fadeThen(() => {
        this.cycling.t = 0; // your cycle is the fade
        this.cycled();
      });
    } else this.say(`${this.nameOf(w)} is suiting up in the lock to go out on the lanyard.`, 5);
    // Their suit, to be seen from outside (and from behind you, V).
    crewMember(m?.name ?? 0, m?.dept ?? e?.dept ?? 'crew', { outfit: 'vac', lod: false }).then((fig) => {
      if (this.w !== w && this.cycling?.w !== w) return removeCrew(fig);
      w.fig = fig;
      fig.root.visible = false;
      this.world.add(fig.root);
      fig.clip?.('floatHold');
    }, (err) => console.warn('no suit figure', err));
    return true;
  }

  /** The lock has cycled out: the one going is outside the door, clipped on. */
  cycled() {
    const { G, C, out } = this, w = this.cycling.w;
    this.cycling = null;
    this.w = w;
    C.obj.updateMatrixWorld(true);
    // Just outside the door, eye at a standing height off the sill, looking out from her.
    w.p.copy(this.stowAt).add(_c.set(0, EVA.eye - (this.stowAt.y - this.sill) - 0.05, 0));
    C.frame.localToWorld(w.p);
    w.v.copy(this.pointVel(w.p, _d));
    w.q.setFromUnitVectors(_c.set(0, 0, -1), out);
    // Take the door's rail at once (a hand on the upright as you come out).
    this.take(this.nearHold(w, EVA.catch) ?? null, w);
    G.sfx?.cue('clunk', { vol: 0.3 });
    if (w.you) G.setMode('eva');
    else this.say(`${this.nameOf(w)} is outside, on the lanyard.`, 4);
  }

  /** Back in through the lock. */
  goIn(w = this.w) {
    if (!w) return;
    const { G } = this;
    if (w.carry) this.stow(w);
    this.w = null;
    this.lanyard.visible = false;
    if (w.fig) w.fig.root.visible = false;
    G.C.bus?.emit('call', { id: 'airlock', how: 'Airlock cycling. Filling.' });
    G.sfx?.cue('hiss', { vol: 0.35 });
    const done = () => {
      if (w.fig) removeCrew(w.fig), (w.fig = null);
      if (w.c) w.c.job = w.was && w.was !== 'eva' ? w.was : 'repair';
      if (w.you) {
        if (w.m) w.m.outside = false; // you are in them: possess.mjs shows them where you stand when you let go
        const f = G.walker.floater;
        if (f) f.gas = w.gas;
        const lk = this.lock;
        G.walk.goDeck(lk.deck, (lk.x[0] + lk.x[1]) / 2, (lk.z[0] + lk.z[1]) / 2, Math.atan2(this.out.x, this.out.z));
        G.walker.floater?.reset?.();
        G.setMode('walk');
        this.say('Through the lock and the inner door. Helmet off: her air.', 4);
      } else {
        this.home(w);
        this.say(`${this.nameOf(w)} is back in through the lock.`, 4);
      }
      this.cycling = null;
    };
    if (w.you && G.mode() === 'eva') return G.fadeThen(done);
    this.cycling = { dir: 'in', t: EVA.cycle, w, done };
  }

  /** A hand's body back at their post. */
  home(w) {
    const m = w.m, h = w.home;
    if (!m) return;
    m.outside = false;
    if (m.possessed) return; // you are in them: possess.mjs shows them when you let go
    m.root.visible = true;
    if (h?.g) {
      h.g.add(m.root);
      m.root.position.copy(h.pos);
      m.root.rotation.y = h.rot;
      if (h.pose) m.play(h.pose);
    }
  }

  // --- possession (possess.mjs) --------------------------------------------------------------------------------------

  /** Whether hand `c` (or roster entry `e`) is the one outside. */
  isOut(c) {
    const w = this.w;
    if (!w || !c) return false;
    return (!!w.c && (w.c === c || w.c.id === c.id)) || (!!w.e?.key && w.e.key === c.key);
  }

  /** Into the one outside: their walk is yours from where they are. */
  takeOver() {
    const w = this.w;
    if (!w) return false;
    w.ai = false;
    w.you = true;
    w.view = 'eye';
    this.G.setMode('eva');
    return true;
  }

  /** Let go of them, out here: they carry on by themselves (and come in when there is nothing more in reach). */
  handBack() {
    const w = this.w;
    if (!w) return;
    w.ai = true;
    w.you = false;
    w.brain = { state: w.carry ? 'back' : 'pick', t: 0 };
    if (w.m && !w.home) w.home = { g: w.m.root.parent, pos: w.m.root.position.clone(), rot: w.m.root.rotation.y, pose: w.m.pose };
    if (w.m) w.m.outside = true;
  }

  /** Where the one outside is (world), for the ship view's dot and possess.mjs. */
  worldPos(out = new THREE.Vector3()) {
    return this.w ? out.copy(this.w.p) : null;
  }

  // --- each frame ----------------------------------------------------------------------------------------------------

  /** The velocity of her structure at world point `p`: her move over this frame's step while the frame runs, else over
   *  the last one (between frames her matrix and `prev` are the same, so `before` is the one to go by: the HUD, the
   *  card, the lock's fade and scripts call this between frames). */
  pointVel(p, out) {
    const dt = this.dt || 1 / 60;
    _m.copy(this.C.frame.matrixWorld).invert();
    _e.copy(p).applyMatrix4(_m).applyMatrix4(this.inFrame ? this.prev : this.before); // where that point of her was a step ago
    return out.subVectors(p, _e).divideScalar(dt);
  }

  /** Every tick (main.mjs, after she has moved): the lock, the one outside (your keys `f` while you are them, else
   *  their own `brain`), the things adrift, the line. */
  frame(dt, f, mode) {
    if (!this.dk || !this.lock) return;
    const { G, C } = this;
    this.dt = dt;
    this.accel = dt > 0 ? _a.subVectors(G.body.vel, this.lastVel).length() / dt : 0;
    this.lastVel.copy(G.body.vel);
    this.show(mode === 'eva' && !!this.w);
    if (dt <= 0) return;
    if (!this.started) return this.before.copy(this.prev), this.prev.copy(C.frame.matrixWorld), undefined;
    this.inFrame = true;
    if (this.cycling && this.cycling.t > 0 && (this.cycling.t -= dt) <= 0) {
      if (this.cycling.dir === 'out') this.cycled();
      else this.cycling.done();
    }
    const w = this.w;
    // The things adrift drift and tumble; one carried is in front of whoever has it.
    for (const l of this.loot) {
      if (l.stowed) continue;
      if (!l.taken) {
        l.p.addScaledVector(l.v, dt);
        l.obj.position.copy(l.p);
      }
      l.obj.rotation.x += l.spin.x * dt;
      l.obj.rotation.y += l.spin.y * dt;
      if (l.obj.userData.blink) l.obj.userData.blink.visible = (performance.now() / 700) % 1 < 0.5;
      l.ring.visible = !l.taken && (!w || l.p.distanceTo(w.p) > 3);
    }
    if (w) {
      const ctl = w.ai ? this.brain(w, dt) : this.keys(w, mode === 'eva' && !G.fading ? f : null, dt);
      this.step(w, ctl, dt);
      this.draw(w, dt, mode);
    }
    this.before.copy(this.prev);
    this.prev.copy(C.frame.matrixWorld);
    this.inFrame = false;
  }

  /** Your keys as controls: { move (look frame), fast, brake, haul, take, pull, push, look }. */
  keys(w, f, dt) {
    const ctl = { move: new THREE.Vector3(), fast: false, brake: false, haul: false, take: false, letGo: false, pull: 0, push: false };
    if (!f) return (this.was = new Set()), ctl;
    const k = f.keys, press = (c) => k.has(c) && !this.was.has(c);
    if (k.has('KeyW')) ctl.move.z -= 1;
    if (k.has('KeyS')) ctl.move.z += 1;
    if (k.has('KeyA')) ctl.move.x -= 1;
    if (k.has('KeyD')) ctl.move.x += 1;
    if (k.has('KeyR')) ctl.move.y += 1;
    if (k.has('KeyF')) ctl.move.y -= 1;
    ctl.fast = k.has('ShiftLeft') || k.has('ShiftRight');
    ctl.brake = k.has('KeyX');
    const space = k.has('Space');
    if (press('Space')) (w.held ? (ctl.letGo = true) : (ctl.take = true));
    ctl.haul = space && !w.held && !this.nearHold(w, EVA.catch);
    if (w.held) {
      ctl.pull = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
      ctl.push = k.has('KeyW');
    }
    if (press('BracketLeft') || press('Minus')) this.setLine(this.line - EVA.lineStep);
    if (press('BracketRight') || press('Equal')) this.setLine(this.line + EVA.lineStep);
    // The look, in her frame: the mouse yaws and pitches about your own axes, Z C roll, the arrows turn.
    const yaw = -f.dx * EVA.look + ((k.has('ArrowLeft') ? 1 : 0) - (k.has('ArrowRight') ? 1 : 0)) * EVA.turn * dt;
    const pitch = -f.dy * EVA.look + ((k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0)) * EVA.turn * dt;
    const roll = ((k.has('KeyZ') ? 1 : 0) - (k.has('KeyC') ? 1 : 0)) * EVA.roll * dt;
    if (yaw) w.q.multiply(_q.setFromAxisAngle(_c.set(0, 1, 0), yaw));
    if (pitch) w.q.multiply(_q.setFromAxisAngle(_c.set(1, 0, 0), pitch));
    if (roll) w.q.multiply(_q.setFromAxisAngle(_c.set(0, 0, 1), roll));
    w.q.normalize();
    this.was = new Set(k);
    return ctl;
  }

  setLine(m) {
    this.line = Math.max(EVA.lines[0], Math.min(EVA.lines[1], m));
    this.say(`Lanyard set to ${this.line} m.`, 2);
  }

  /** Your look in the world, and its axes. */
  lookWorld(w, out = new THREE.Quaternion()) {
    return out.copy(this.C.frame.getWorldQuaternion(_fq)).multiply(w.q);
  }

  /** How much of a push you get, carrying what you carry. */
  massK(w) {
    return EVA.you / (EVA.you + (w.carry?.K.mass ?? 0));
  }

  /** The rail in reach of `w`'s eye (world), favouring one you look at: { h, t, d, p (world) }, or null. */
  nearHold(w, reach = EVA.reach) {
    const { C } = this;
    const eye = C.frame.worldToLocal(_f.copy(w.p));
    const fwd = _g.set(0, 0, -1).applyQuaternion(w.q);
    let best = null;
    for (const h of this.holds) {
      _d.subVectors(h.b, h.a);
      const L2 = _d.lengthSq() || 1, t = Math.max(0, Math.min(1, _d.dot(_h.subVectors(eye, h.a)) / L2));
      const p = _h.copy(h.a).addScaledVector(_d, t);
      const d = p.distanceTo(eye);
      const looked = _c.subVectors(p, eye).normalize().dot(fwd);
      const lim = looked > 0.85 ? reach : Math.min(reach, EVA.reach);
      if (d > lim) continue;
      const score = d - looked * 0.5;
      if (!best || score < best.score) best = { h, t, d, score, p: C.frame.localToWorld(p.clone()) };
    }
    return best;
  }

  /** Takes hold `n` (from `nearHold`): your hand on it, your eye where it is now from it (no further than an arm). */
  take(n, w = this.w) {
    if (!n) return false;
    const eye = this.C.frame.worldToLocal(_f.copy(w.p));
    const g = _g.copy(n.h.a).lerp(n.h.b, n.t);
    const off = eye.clone().sub(g);
    if (off.length() > 0.75) off.setLength(0.75); // pulled in to it
    if (off.dot(n.h.n) < 0.25) off.addScaledVector(n.h.n, 0.25 - off.dot(n.h.n)); // never into her skin
    w.held = { h: n.h, t: n.t, off };
    w.charge = -1;
    this.G.sfx?.cue('clunk', { vol: 0.12 });
    return true;
  }

  /** One step of `w` under controls `ctl`. */
  step(w, ctl, dt) {
    const { C, G } = this;
    if (ctl.take) {
      const n = this.nearHold(w, EVA.catch);
      if (n) this.take(n, w);
    }
    if (ctl.letGo && w.held) w.held = null;
    const mk = this.massK(w);
    if (w.held) {
      const h = w.held.h, len = h.a.distanceTo(h.b) || 1;
      // Hand over hand along it, by which way the rail runs across your look.
      if (ctl.pull) {
        const right = _c.set(1, 0, 0).applyQuaternion(w.q), up = _e.set(0, 1, 0).applyQuaternion(w.q);
        const dir = _d.subVectors(h.b, h.a).normalize();
        const s = Math.abs(dir.dot(right)) > 0.3 ? Math.sign(dir.dot(right)) : Math.sign(dir.dot(up)) || 1;
        w.held.t += (ctl.pull * s * EVA.pull * mk * dt) / len;
        if (w.held.t < 0 || w.held.t > 1) {
          // At its end: reach for the next one on that way.
          const end = w.held.t < 0 ? h.a : h.b;
          w.held.t = Math.max(0, Math.min(1, w.held.t));
          let next = null, nd = EVA.swap;
          for (const o of this.holds) {
            if (o === h) continue;
            for (const [p, t] of [[o.a, 0], [o.b, 1]]) {
              const d = p.distanceTo(end);
              if (d < nd) (nd = d), (next = { h: o, t });
            }
          }
          if (next) w.held = { h: next.h, t: next.t, off: w.held.off };
        }
      }
      // W: push off where you look (held for harder). Never into her skin: the part of it into her is taken off.
      if (ctl.push) w.charge = w.charge < 0 ? 0 : w.charge + dt;
      else if (w.charge >= 0) {
        const k = Math.min(1, w.charge / EVA.charge), sp = (EVA.push[0] + (EVA.push[1] - EVA.push[0]) * k) * mk;
        const dir = _c.set(0, 0, -1).applyQuaternion(this.lookWorld(w, _q2));
        const n = _d.copy(w.held.h.n).transformDirection(C.frame.matrixWorld);
        const into = dir.dot(n);
        if (into < 0.15) dir.addScaledVector(n, 0.15 - into).normalize();
        w.held = null;
        w.charge = -1;
        w.v.copy(this.pointVel(w.p, _e)).addScaledVector(dir, sp);
        G.sfx?.cue('clunk', { vol: 0.15 });
      }
      if (w.held) {
        const g = _g.copy(w.held.h.a).lerp(w.held.h.b, w.held.t).add(w.held.off);
        const was = _f.copy(w.p);
        C.frame.localToWorld(w.p.copy(g));
        w.v.copy(this.pointVel(w.p, _e));
        w.moved = was.distanceTo(w.p);
      }
    }
    if (!w.held) {
      // The puffer: along your look's axes (in the world), harder with Shift; X brakes against her.
      const qw = this.lookWorld(w, _q2);
      if (ctl.move.lengthSq() || ctl.world) {
        const dir = ctl.world ? _c.copy(ctl.world) : _c.copy(ctl.move).normalize().applyQuaternion(qw);
        const a = (ctl.world ? Math.min(ctl.world.length(), EVA.fast) : ctl.fast ? EVA.fast : EVA.puff) * mk;
        const dv = Math.min(a * dt, w.gas);
        if (ctl.world) dir.normalize();
        w.v.addScaledVector(dir, dv);
        w.gas -= dv;
        w.puff = dv > 0 ? 1 : 0;
      } else w.puff = 0;
      const rel = _d.subVectors(w.v, this.pointVel(w.p, _e));
      if (ctl.brake && rel.lengthSq() > 1e-6 && w.gas > 0) {
        const dv = Math.min(rel.length(), EVA.brake * mk * dt, w.gas);
        w.v.addScaledVector(rel.normalize(), -dv);
        w.gas -= dv;
        w.puff = 1;
      }
      // The reel's motor: in toward the lock, to its haul speed, slowing at the door.
      if (ctl.haul) {
        const R = C.frame.localToWorld(_f.copy(this.reel));
        const to = _g.subVectors(R, w.p), d = to.length();
        if (d > 0.01) {
          to.divideScalar(d);
          const vr = _h.subVectors(w.v, this.pointVel(R, _a)).dot(to);
          const want = Math.min(EVA.haul[1] * mk, Math.sqrt(2 * EVA.haul[0] * Math.max(0, d - 1.4)));
          const dv = Math.max(-EVA.haul[0] * dt * 2, Math.min(EVA.haul[0] * mk * dt, want - vr));
          w.v.addScaledVector(to, dv);
          w.hauling = true;
        }
      } else w.hauling = false;
      const was = _f.copy(w.p);
      w.p.addScaledVector(w.v, dt);
      w.moved = was.distanceTo(w.p);
      this.hull(w);
    }
    this.leash(w);
    // At the lock her line fills your bottle.
    const S = C.frame.localToWorld(_f.copy(this.stowAt));
    w.atLock = w.p.distanceTo(S) < EVA.lock + 0.6;
    if (w.atLock) w.gas = Math.min(HOLD.gas, w.gas + (HOLD.gas / EVA.refill) * dt);
    if (w.you && G.walker.floater) G.walker.floater.gas = w.gas;
    // What you carry is in front of you, a little low.
    if (w.carry) {
      const qw = this.lookWorld(w, _q2);
      w.carry.p.copy(w.p).add(_c.set(0, -0.45, -(0.55 + w.carry.K.r)).applyQuaternion(qw));
      w.carry.obj.position.copy(w.carry.p);
      w.carry.v.copy(w.v);
    }
  }

  /** Her hull is solid: out of it along its normal, what you had into it gone, a slide along it kept; hard, it hurts. */
  hull(w) {
    const h = this.hullNear(w.p, EVA.r);
    w.touch = !!h;
    if (!h) return;
    w.p.copy(h.p).addScaledVector(h.n, EVA.r);
    const vs = this.pointVel(w.p, _e), rel = _d.subVectors(w.v, vs);
    const into = -rel.dot(h.n);
    if (into <= 0) return;
    rel.addScaledVector(h.n, into).multiplyScalar(0.9);
    w.v.copy(vs).add(rel);
    if (into > 0.5) this.G.sfx?.cue('clunk', { vol: Math.min(0.6, 0.1 + into * 0.15) });
    if (into > EVA.hurt && w.you) {
      const F = this.G.walker.floater;
      if (F) {
        const add = (into - EVA.hurt) * EVA.per;
        F.hurt = Math.min(0.9, F.hurt + add);
        F.flash = Math.min(1, 0.35 + add * 2.5);
      }
      this.say(`You hit her hull at ${into.toFixed(1)} m/s. That hurt.`, 3);
    }
  }

  /** The lanyard: never longer than it is set, its slack taken up by the reel. */
  leash(w) {
    const R = this.C.frame.localToWorld(_f.copy(this.reel));
    const d = w.p.distanceTo(R);
    w.paid = Math.min(d, this.line);
    w.taut = d >= this.line - 0.05;
    if (d <= this.line) return;
    const dir = _d.subVectors(w.p, R).divideScalar(d);
    w.p.copy(R).addScaledVector(dir, this.line);
    const out = _g.subVectors(w.v, this.pointVel(R, _e)).dot(dir);
    if (out > 0) {
      w.v.addScaledVector(dir, -out * 1.1); // a little spring back off the line's stretch
      if (out > 0.4) this.G.sfx?.cue('clunk', { vol: Math.min(0.4, 0.08 + out * 0.12) });
      if (w.held) w.held = null;
    }
  }

  // --- uses ----------------------------------------------------------------------------------------------------------

  /** What E does for `w` here: { label, go }, or null. */
  use(w = this.w) {
    if (!w) return null;
    const S = this.C.frame.localToWorld(_f.copy(this.stowAt));
    const dS = w.p.distanceTo(S);
    if (w.carry && dS < EVA.stow) return { label: `Stow the ${w.carry.name.replace(/^(A|The) /, '').toLowerCase()} in her hold`, go: () => this.stow(w) };
    if (!w.carry && dS < EVA.lock) return { label: 'Back in through the lock', go: () => this.goIn(w) };
    if (!w.carry) {
      const l = this.reachable(w);
      if (l) return { label: `Take hold of ${l.name.replace(/^A /, 'the ')}`, go: () => this.grab(w, l) };
    }
    return null;
  }

  /** The thing within `EVA.grab` of `w`'s eye (to its skin), or null. */
  reachable(w) {
    let best = null, bd = EVA.grab;
    for (const l of this.free()) {
      const d = l.p.distanceTo(w.p) - l.K.r;
      if (d < bd) (bd = d), (best = l);
    }
    return best;
  }

  grab(w, l) {
    if (!l || l.taken || l.stowed || w.carry) return false;
    l.taken = true;
    w.carry = l;
    this.G.sfx?.cue('clunk', { vol: 0.25 });
    if (w.you) this.say(`You have the ${l.name.replace(/^(A|The) /, '').toLowerCase()} (${l.K.mass} kg): back to the lock with it (Space hauls you in). G lets it go.`, 5);
    return true;
  }

  letGo(w = this.w) {
    const l = w?.carry;
    if (!l) return false;
    l.taken = false;
    l.v.copy(w.v);
    w.carry = null;
    this.say(`You let the ${l.name.replace(/^(A|The) /, '').toLowerCase()} go.`, 3);
    return true;
  }

  /** What `w` carries into her hold: out of the world, into the voyage's record of her hold (counted once she is
   *  home: missions.mjs `fromHolds`). */
  stow(w = this.w) {
    const l = w?.carry;
    if (!l) return false;
    w.carry = null;
    l.taken = false;
    l.stowed = true;
    this.world.remove(l.obj);
    if (this.vkey) {
      const v = loadVoyage();
      v.eva ??= {};
      const rec = (v.eva[this.vkey] ??= { things: [], hold: [] });
      (rec.hold ??= []).includes(l.id) || rec.hold.push(l.id);
      saveVoyage(v);
    }
    this.G.sfx?.cue('clunk', { vol: 0.3 });
    this.say(`${w.you ? 'You stow' : `${this.nameOf(w)} stows`} the ${l.name.replace(/^(A|The) /, '').toLowerCase()} in her hold${l.value ? ` (worth ${l.value})` : ''}. It counts once she is home.`, 5);
    return true;
  }

  /** What is in her hold from a walk: the things' names. */
  inHold() {
    return this.loot.filter((l) => l.stowed).map((l) => l.name);
  }

  /** A key in the space walk's seat (main.mjs): E the use, G lets go of what you carry, V the view. */
  key(code) {
    const w = this.w;
    if (!w || w.ai) return;
    if (code === 'KeyE') this.use(w)?.go();
    else if (code === 'KeyG') this.letGo(w);
    else if (code === 'KeyV') w.view = w.view === 'eye' ? 'behind' : 'eye';
  }

  // --- a hand out by themselves ----------------------------------------------------------------------------------------

  /** Hand `c` goes out (crew-orders.mjs, 9), or comes in if they are out. */
  send(c) {
    if (this.isOut(c)) {
      this.w.brain = { state: 'home', t: 0 };
      this.say(`${c.who}: coming in.`, 3);
      return true;
    }
    return this.goOut(c);
  }

  /** What a hand out by themselves wants this step, as controls: out to the nearest thing the line reaches, take it, back
   *  to the lock, stow it; in when there is nothing more. */
  brain(w, dt) {
    const B = w.brain, ctl = { move: new THREE.Vector3(), world: null, take: false, letGo: false, pull: 0, push: false };
    const { C } = this;
    const R = C.frame.localToWorld(_f.copy(this.reel)).clone();
    const S = C.frame.localToWorld(_f.copy(this.stowAt).addScaledVector(this.out, 0.5)).clone();
    if (w.held && B.state !== 'home') w.held = null; // they go by the puffer
    B.t += dt;
    if (B.state === 'pick') {
      const l = this.free().filter((x) => x.p.distanceTo(R) < this.line - 1).sort((a, b) => a.p.distanceTo(w.p) - b.p.distanceTo(w.p))[0];
      if (l) Object.assign(B, { state: 'go', l, t: 0 });
      else Object.assign(B, { state: 'home', t: 0 });
    }
    let T = null;
    if (B.state === 'go') {
      const l = B.l;
      if (l.taken || l.stowed) return Object.assign(B, { state: 'pick' }), ctl;
      T = _a.subVectors(w.p, l.p).setLength(l.K.r + 0.8).add(l.p);
      if (w.p.distanceTo(T) < 0.5 && _b.subVectors(w.v, l.v).length() < 0.3) {
        if ((B.hold = (B.hold ?? 0) + dt) > 1.5) this.grab(w, l), Object.assign(B, { state: 'back', t: 0, hold: 0 });
      }
    } else if (B.state === 'back') {
      T = S;
      if (w.p.distanceTo(S) < 0.7 && _b.subVectors(w.v, this.pointVel(S, _c)).length() < 0.3) {
        if ((B.hold = (B.hold ?? 0) + dt) > 1.5) this.stow(w), Object.assign(B, { state: 'pick', t: 0, hold: 0 });
      }
    } else if (B.state === 'home') {
      T = S;
      if (w.p.distanceTo(S) < 0.8) this.goIn(w);
    }
    if (T) {
      T = this.around(w, T);
      // Toward the point on a braking profile, with what the puffer can do.
      const to = _b.subVectors(T, w.p), d = to.length();
      const a = EVA.puff * this.massK(w);
      const want = to.normalize().multiplyScalar(Math.min(1.1, Math.sqrt(2 * a * 0.7 * d)));
      const vs = this.pointVel(w.p, _c);
      const dv = want.add(vs).sub(w.v);
      if (dv.length() > 0.03) ctl.world = dv.clone().setLength(Math.min(EVA.fast, dv.length() * 3));
      // Turned to look where they go (in her frame).
      const look = _d.subVectors(T, w.p);
      if (look.lengthSq() > 0.25) {
        look.transformDirection(_m.copy(C.frame.matrixWorld).invert());
        _q.setFromUnitVectors(_e.set(0, 0, -1), look.normalize());
        w.q.slerp(_q, Math.min(1, dt * 1.5));
      }
    }
    return ctl;
  }

  /** The way to `T` (world) for `w`: over her back first when it is on her far side (the line runs over her). */
  around(w, T) {
    const { C } = this, L = C.L, env = L.envelope;
    if (!env) return T;
    _m.copy(C.frame.matrixWorld).invert();
    const p = _g.copy(w.p).applyMatrix4(_m), t = _h.copy(T).applyMatrix4(_m);
    const side = (v) => v.dot(this.out) - this.door.dot(this.out);
    const inBox = (v, m) => v.y > env.min[1] - m && v.y < env.max[1] + m && v.z > env.min[2] - m && v.z < env.max[2] + m;
    if (side(t) > 0.5 || !inBox(t, 1.5) || side(p) < -0.5) return T;
    // Out from her flank, then up and over: a point above her back, over the place.
    const top = env.max[1] + 2.5;
    if (p.y < top - 0.8) return C.frame.localToWorld(_e.set(this.door.x + 2.5, top, p.z)).clone();
    return C.frame.localToWorld(_e.set(t.x, top, t.z)).clone();
  }

  // --- what is drawn and said --------------------------------------------------------------------------------------------

  draw(w, dt, mode) {
    const { C } = this;
    const qw = this.lookWorld(w, _q2);
    // The lanyard, from your chest to the reel.
    const pos = this.lanyard.geometry.attributes.position;
    const chest = _a.copy(w.p).add(_c.set(0, -0.42, -0.18).applyQuaternion(qw));
    const R = C.frame.localToWorld(_f.copy(this.reel));
    pos.setXYZ(0, chest.x, chest.y, chest.z);
    pos.setXYZ(1, R.x, R.y, R.z);
    pos.needsUpdate = true;
    this.lanyard.visible = true;
    // Their suit, but not round your own eye.
    const fig = w.fig;
    if (fig) {
      const mine = mode === 'eva' && !w.ai && w.view === 'eye';
      fig.root.visible = !mine;
      fig.root.quaternion.copy(qw);
      fig.root.position.copy(w.p).add(_c.set(0, -EVA.eye, 0).applyQuaternion(qw));
      if (fig.lean) fig.lean.rotation.set(0, 0, 0);
      const clip = w.held ? 'floatHold' : w.carry ? 'floatCatch' : 'nbp';
      if (fig.clipNow !== clip) (fig.clipNow = clip), fig.clip?.(clip, 0.4);
      fig.update?.(dt);
    }
    // Their body, hidden, kept where they are (the ship view's dot, the roster's place).
    if (w.m && w.m.outside && w.m.root.parent) {
      const g = w.m.root.parent;
      g.updateMatrixWorld?.();
      w.m.root.position.copy(g.worldToLocal(_e.copy(w.p))).y -= EVA.eye;
    }
  }

  /** The seat (main.mjs `seats.eva`): the camera on you, the HUD's line and prompt, the card. */
  seat(camera) {
    const w = this.w, { G } = this;
    if (!w) return;
    const qw = this.lookWorld(w, _q2);
    if (w.view === 'behind') {
      camera.position.copy(w.p).add(_c.set(0, 0.55, 3.6).applyQuaternion(qw));
      camera.quaternion.copy(qw);
    } else {
      camera.position.copy(w.p);
      camera.quaternion.copy(qw);
    }
    camera.up.set(0, 1, 0).applyQuaternion(qw);
    const S = this.C.frame.localToWorld(_f.copy(this.stowAt));
    const pct = Math.round((100 * w.gas) / HOLD.gas);
    const rel = _d.subVectors(w.v, this.pointVel(w.p, _e)).length();
    const doing = w.held ? `holding a ${w.held.h.kind === 'foot' ? 'foot bar' : 'rail'} on her skin` : w.hauling ? 'hauling in on the reel' : rel < 0.05 ? 'adrift, still against her' : `drifting ${rel.toFixed(1)} m/s against her`;
    G.hud.where(`Outside the ${G.L.name?.toLowerCase() ?? 'ship'} · ${doing} · lanyard ${Math.round(w.paid ?? 0)} of ${this.line} m${w.taut ? ' (taut)' : ''} · puffer ${pct}%${w.atLock && pct < 100 ? ' (filling from her line)' : ''} · ${Math.round(w.p.distanceTo(S))} m from the lock${w.carry ? ` · carrying the ${w.carry.name.replace(/^(A|The) /, '').toLowerCase()}` : ''}`);
    const u = G.fading ? null : this.use(w);
    if (u) G.hud.use({ key: 'E', label: u.label });
    else if (!w.held && this.nearHold(w, EVA.catch)) G.hud.use({ key: 'Space', label: 'Take hold of the rail' });
    else if (w.held) G.hud.use({ key: 'W', label: 'Push off where you look (hold for harder) · A D along the rail · Space let go' });
    else if (w.gas <= 0) G.hud.use({ key: 'Space', label: 'Puffer empty: haul in on the reel' });
    else G.hud.use({ key: 'Space', label: 'Haul in on the reel · W A S D R F puff · X brake' });
    this.card(w);
  }

  card(w) {
    if (!this.el) return;
    const { C } = this;
    const pct = (k) => Math.round(Math.max(0, Math.min(1, k)) * 100);
    const near = this.free().map((l) => ({ l, d: l.p.distanceTo(w.p) })).sort((a, b) => a.d - b.d).slice(0, 4);
    const R = C.frame.localToWorld(_f.copy(this.reel));
    const rows = near.map(({ l, d }) => `<div class="e-row"><b>${l.name}</b><span>${d < 10 ? d.toFixed(1) : Math.round(d)} m${l.p.distanceTo(R) > this.line ? ' · past the line' : ''}${l.value ? ` · ${l.value}` : ''}</span></div>`).join('');
    const hold = this.inHold();
    const html = `<div class="e-head">SPACE WALK <span>${this.nameOf(w)}</span></div>
      <div class="e-bar"><span>Puffer</span><i><i style="width:${pct(w.gas / HOLD.gas)}%"${w.gas < HOLD.gas * 0.25 ? ' class="low"' : ''}></i></i><b>${pct(w.gas / HOLD.gas)}%</b></div>
      <div class="e-bar"><span>Lanyard</span><i><i style="width:${pct((w.paid ?? 0) / this.line)}%"${w.taut ? ' class="low"' : ''}></i></i><b>${Math.round(w.paid ?? 0)}/${this.line} m</b></div>
      ${w.carry ? `<div class="e-carry">Carrying: ${w.carry.name} (${w.carry.K.mass} kg)</div>` : ''}
      ${rows ? `<div class="e-sub">Adrift near her</div>${rows}` : '<div class="e-sub">Nothing adrift near her</div>'}
      ${hold.length ? `<div class="e-sub">In her hold</div><div class="e-hold">${hold.join(', ')}</div>` : ''}
      <div class="e-keys">[ ] the line's length · V the view · G let go</div>`;
    if (html !== this.html) (this.el.innerHTML = html), (this.html = html);
  }

  /** What your helmet hears out here (ambience.mjs `outside`): her machinery through a hand on a rail or your body on
   *  her hull, and the puffer's valve. */
  sound() {
    const w = this.w;
    return { touch: !!(w && (w.held || w.touch)), puff: !!(w && w.puff) };
  }

  /** The card shown only in the walk's own seat. */
  show(on) {
    if (this.el) this.el.hidden = !on;
  }

  /** What hand `c` is doing (crew-orders.mjs's line). */
  doing(c) {
    const w = this.w, B = w?.brain;
    if (this.cycling?.w?.c === c) return this.cycling.dir === 'out' ? 'in the lock, suiting up' : 'in the lock, coming in';
    if (!this.isOut(c)) return null;
    if (!w.ai) return 'outside: you have control';
    const l = B.l?.name?.replace(/^(A|The) /, '').toLowerCase();
    return B.state === 'go' ? `outside, going for the ${l}` : B.state === 'back' ? `outside, bringing the ${w.carry?.name.replace(/^(A|The) /, '').toLowerCase() ?? 'load'} to the lock` : B.state === 'home' ? 'outside, coming back to the lock' : 'outside on the lanyard';
  }

  /** For the console and tests. */
  info() {
    const w = this.w, C = this.C;
    const loc = (p) => (p ? C.frame.worldToLocal(p.clone()).toArray().map((x) => Math.round(x * 100) / 100) : null);
    return {
      out: !!w, who: w ? this.nameOf(w) : null, ai: w?.ai ?? null, state: w?.brain?.state ?? null, cycling: this.cycling?.dir ?? null,
      at: loc(w?.p), held: w?.held ? w.held.h.kind : null, carry: w?.carry?.id ?? null, gas: w ? Math.round(w.gas * 100) / 100 : null,
      line: this.line, paid: w ? Math.round((w.paid ?? 0) * 100) / 100 : null, holds: this.holds.length,
      loot: this.loot.map((l) => ({ id: l.id, at: loc(l.p), taken: l.taken, stowed: l.stowed })), hold: this.inHold()
    };
  }
}
