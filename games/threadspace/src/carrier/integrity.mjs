// The ship's integrity: what each compartment holds (air, health) and what a hit does to it. Every compartment in the
// layout, walkable or sealed, is a volume of air with a health. A shell comes in from outside on a straight line: it
// crosses the hull wherever that line meets it, then the compartments on its path, and stops where its penetration
// runs out. The first compartment it enters is holed to space; each one after that is holed to the one before (the
// shell's own channel). Every compartment on the path loses health, the one it stops in most.
//
// Then the air does what air does:
//
// - A hole to space vents its compartment: the air goes at a rate set by the hole's area over the room's volume, so a
//   fist-sized hole empties a cabin in a minute and a big one in seconds. A hole between two compartments lets them
//   share air.
// - Pressure doors stand open on every doorway and close by themselves when the air on either side starts to fall
//   below `doorsShut`, sealing the leak off from the rest of the ship. A shut door opens again once both sides are back
//   up; E opens one by hand if the two sides are close enough in pressure, and never onto a vacuum. The ladders' hatches
//   do the same, without the doors you see.
// - Life support puts air back into any compartment that is no longer losing it.
// - The repair drones in the drone bay fly out to every hole to space and seal it, one drone a hole. Inside, you can
//   put a plate over a hole yourself, with the welder and hull plates (the `patch` kit; hold E), which is quicker.
//
// What the damage does to the ship, from each system's health (volume-weighted over its compartments):
//
// - the reactor: below 35% the ship is on emergency power, the lights dim and the main drives stop;
// - the main drive and each manoeuvring cluster (the compartment it is fixed to): their thrust falls with their health;
// - life support: how fast the air comes back;
// - the drone bay: no drones go out once it is wrecked.
//
// And what it does to you: the air you breathe is your compartment's. A venting room pulls you toward the hole; below
// `faint` you have seconds before you black out, and a damage control party drags you to the nearest room with air.
//
// Armour: a belt round her stops some shells outright (a scar on the plating, no hole); the rest come through it with
// less left in them. A torpedo is never stopped: it goes off inside.
//
// Your duty suit: outside the drums everyone wears a fitted pressure suit as working uniform (crew.mjs `OUTFITS`), its
// hood and visor rolled down behind the neck. You change into it and out of it at the lockers by each drum's lift
// (`change()`), and the lift will not take you up to the hub out of it. The grey SUIT AIR lockers in the passages give
// fresh bottles (`don()`). With the visor shut you breathe the suit's air (`suitAir`), not the room's; it shuts by
// itself when the room's air is thin or falling fast, or the ship vents, and opens again when the air is good.
//
// Condition one: at action stations the ship sets condition one. Anyone in the drums suits up at the lift on the way
// up, and once the warning has run the air in the crew spaces is pumped down into the tanks, so a hit cannot blow a
// room out, a shell cannot start a fire, and a hole is only a hole. After the stand-down the air comes back.
//
// Fires, electrical faults and coolant leaks (damage.mjs's jobs) now come from hits: a hit that does real damage to a
// walkable room can start one there. And an attack is what makes hits: every few minutes a raider makes a firing pass
// down one side (`attack`), and the speakers call out what it hit.
//
// The layout's `integrity` entry has every number.

import * as THREE from 'three';
import { box, at, mat, mulberry, clamp } from '../util.mjs';
import { hazardMat } from '../decor.mjs';
import { facing, roomAt } from './layout.mjs';
import { frameOf, sideOf, portals } from './wayfinding.mjs';
import { sectionOf, sectionName } from '../core/announcer.mjs';
import { hullBlast, breachIn, ventOut, weldTick } from './hitfx.mjs';

const DOOR_H = 2.5;
const SIDES = {
  port: new THREE.Vector3(1, 0, 0),
  starboard: new THREE.Vector3(-1, 0, 0),
  above: new THREE.Vector3(0, -1, 0),
  below: new THREE.Vector3(0, 1, 0)
};

// Shared looks.
const HOLE = new THREE.MeshBasicMaterial({ color: '#000000', side: THREE.DoubleSide });
const PLATE = new THREE.MeshLambertMaterial({ color: '#7d848b', side: THREE.DoubleSide }); // a hull plate welded over a hole
const BEAD_HOT = new THREE.Color('#ffc060'), BEAD_COLD = new THREE.Color('#4c4842');
const SCORCH = new THREE.MeshBasicMaterial({ color: '#1c1a18', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
// The specks streaming to a hole: soft round dots, not squares (a radial sprite; none in a page without a canvas).
const dot = (() => {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 32;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(cv);
})();
const MIST = new THREE.PointsMaterial({ color: '#dfe8f0', size: 0.09, map: dot, transparent: true, opacity: 0.6, depthWrite: false });
const MARK_HOLE = new THREE.MeshBasicMaterial({ color: '#ff2a2a', toneMapped: false, depthTest: false, transparent: true });
const MARK_SEALED = new THREE.MeshBasicMaterial({ color: '#e8c040', toneMapped: false, depthTest: false, transparent: true });
const MARK_DRONE = new THREE.MeshBasicMaterial({ color: '#5ff0ff', toneMapped: false, depthTest: false, transparent: true });
const TRACER = new THREE.MeshBasicMaterial({ color: '#ffd890', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
for (const m of [MARK_HOLE, MARK_SEALED, MARK_DRONE]) m.userData.uncut = true;

/** A compartment's box in the ship's frame: x, y and z ranges. A walkable room runs from its deck's floor up. */
export function boxOf(L, c) {
  if (c.access === 'sealed') return { x: c.x, y: c.y, z: c.z };
  const f = L.decks.find((d) => d.id === c.deck).floor;
  return { x: c.x, y: [f, f + (c.h ?? 3)], z: c.z };
}

const inside = (b, p, m = 0) => p.x >= b.x[0] - m && p.x <= b.x[1] + m && p.y >= b.y[0] - m && p.y <= b.y[1] + m && p.z >= b.z[0] - m && p.z <= b.z[1] + m;

/** The hull's cross-section at z (lerped between the layout's sections), or null beyond its ends. */
function section(list, z) {
  if (z < list[0].z || z > list.at(-1).z) return null;
  for (let i = 0; i < list.length - 1; i++) {
    const a = list[i], b = list[i + 1];
    if (z > b.z) continue;
    const k = (z - a.z) / Math.max(1e-6, b.z - a.z);
    return { w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k, y: a.y + (b.y - a.y) * k };
  }
  return null;
}

/** The distance from point `p` to the segment a–b (arrays [x, y, z]). */
const _Z = new THREE.Vector3(0, 0, 1);
const _o = new THREE.Vector3(), _w = new THREE.Vector3();

function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy + (p.z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(p.x - a[0] - dx * t, p.y - a[1] - dy * t, p.z - a[2] - dz * t);
}

export class Integrity {
  /** `dc`: the damage control (jobs, kit, the speakers). `thrusters`: the carrier's thruster list (newton.mjs).
   *  `auto`: attacks come by themselves. `hooks.rescue(room)`: carry the player into that room. An attack says `raid` on
   *  the bus (src/core/events.mjs) for a raider from that side (weapons.mjs); with nobody to answer it, an attack is a
   *  pass of shells from out of sight. */
  constructor(C, { dc, sfx, thrusters = [], auto = true, seed = Date.now(), hooks = {} } = {}) {
    this.C = C;
    this.L = C.L;
    this.N = C.L.integrity;
    this.dc = dc;
    this.sfx = sfx;
    this.hooks = hooks;
    // A damage control job done mends the room it was in.
    C.bus?.on('job-end', ({ job, ok }) => ok && this.mended(job.room.id));
    this.auto = auto && !!this.N?.attack;
    this.far = false; // main.mjs: a raid starts far out and is seen coming (`attack`); `?near=1` keeps the old start
    this.inbound = null; // a raid seen coming, not yet over: { from, side }
    this.rand = mulberry(seed % 2147483647);
    this.time = 0;
    const A = this.N.air;
    // Every compartment is a node of the air network.
    this.nodes = new Map();
    for (const c of C.L.compartments) {
      const b = boxOf(C.L, c);
      const vol = (b.x[1] - b.x[0]) * (b.y[1] - b.y[0]) * (b.z[1] - b.z[0]);
      // A `vacuum` compartment (the spin-drum carrier's hangar) is airless for good: open to space, never refilled.
      const p = c.vacuum ? 0 : A.nominal;
      this.nodes.set(c.id, { c, b, vol, air: p, health: 100, rate: 0, was: p, drain: null, holes: [], low: false, green: 0 });
    }
    this.links = []; // doors and hatches between walkable rooms
    this.holes = [];
    this.events = []; // scheduled: tracers, hits, calls
    this.fx = []; // flashes and tracers in flight
    this.drones = [];
    this.wait = this.N.attack?.first ?? 90;
    this.shake = 0;
    this.hypoxia = 0;
    this.rescuing = false;
    // Condition one, and your duty suit: worn or not (you come aboard in it), the visor shut or not (`helmet`), the
    // seconds of air in its bottles, and how many times you have drawn fresh ones (`donned`: the career's seal check).
    this.cond = null; // { t: when set, venting, secured }
    this.suit = true;
    this.donned = 0;
    this.helmet = false;
    this.suitAir = this.N.suit?.air ?? 1800;
    this.status = null; // () → [[name, 0..1, note]]: rows other systems add to the status board (main.mjs)
    this.log = [];
    this.buildDoors();
    this.buildHatches();
    this.buildOverlay();
    this.buildDrum();
    // Which compartment each manoeuvring cluster is fixed to: the nearest one to it.
    this.thrusters = thrusters;
    for (const t of thrusters) {
      if (t.kind !== 'rcs') continue;
      let best = null, bd = Infinity;
      const p = t.at;
      for (const n of this.nodes.values()) {
        if (!n.b) continue;
        const q = new THREE.Vector3(clamp(p.x, n.b.x[0], n.b.x[1]), clamp(p.y, n.b.y[0], n.b.y[1]), clamp(p.z, n.b.z[0], n.b.z[1]));
        const d = q.distanceTo(p);
        if (d < bd) (bd = d), (best = n);
      }
      t.node = best;
    }
    this.systems();
    this.veil = document.getElementById('c-veil');
    this.helmetEl = document.getElementById('c-helmet');
    this.gauge = document.getElementById('c-air');
    this.board = document.getElementById('c-ship');
    this.boardT = 0;
  }

  node(id) {
    return this.nodes.get(id);
  }

  /** The spin drums (drum.mjs), when she has them: each room and each deck's ring corridor is a node of the air network
   *  too, with no box (`drum`): a room shares its air with its ring through its doorway, which has no door (`drumLinks`),
   *  and a ring corridor is the whole ring, all forty segments of it. A shell's path finds them through `C.drumAt`,
   *  which turns the point back by the drum's spin and reads the segment it lands in. A hole in a drum room vents it and
   *  its ring; the drones seal it (it has no hole drawn yet, so you cannot patch it yourself). */
  buildDrum() {
    this.drumLinks = [];
    const A = this.N.air;
    for (const c of this.C.rooms.values()) {
      if (!c.drum) continue;
      const vol = (c.x[1] - c.x[0]) * (c.z[1] - c.z[0]) * (c.h ?? 3) * (c.seg == null ? this.L.drum.sides : 1);
      this.nodes.set(c.id, { c, b: null, drum: true, vol, air: A.nominal, health: 100, rate: 0, was: A.nominal, drain: null, holes: [], low: false, green: 0 });
      if (c.seg != null) this.drumLinks.push({ a: c.id, b: `ring-${c.half}-${c.ring}`, area: 1.4 * 2.5, x: (c.x[0] + c.x[1]) / 2, z: c.row === 'fore' ? c.z[1] : c.z[0] });
    }
  }

  /** A room's lamps to `mode` (alarm colours): a drum room's in its segment, if built; a ring's in every built segment. */
  alarm(n, mode) {
    const c = n.c;
    if (!c.drum) return this.C.decks.get(c.deck).alarm(c.id, mode);
    for (const b of this.C.drums?.built.values() ?? []) if (b.I.deck.id === c.deck && (c.seg == null || b.seg === c.seg)) b.I.alarm(c.id, mode);
  }

  /** The air in compartment `id`, kPa. */
  airOf(id) {
    return this.nodes.get(id)?.air ?? this.N.air.nominal;
  }

  // --- build: the pressure doors and the hatches ---------------------------------------------------------------------

  buildDoors() {
    const C = this.C;
    const steel = mat('#6a7380'), frame = mat('#3a4048');
    this.L.doors.forEach((d, i) => {
      const [A, B] = d.between.map((id) => C.rooms.get(id));
      const rel = facing(A, B);
      const I = C.decks.get(A.deck);
      const y = I.floorY;
      const alongX = rel.along === 'z'; // the doorway runs along x when you walk through it along z
      const line = (rel.a1 + rel.a2) / 2; // the middle of the gap between the two rooms' walls
      const a = d.at - d.w / 2, b = d.at + d.w / 2;
      // The leaf: a slab with hazard edges and a dogging wheel each side. It slides sideways into the gap between the
      // rooms' walls (or into the wall itself, where they touch), so open, it is out of sight.
      const leaf = new THREE.Group();
      leaf.add(at(box(d.w, DOOR_H, 0.08, steel), 0, 0, 0));
      for (const s of [-1, 1]) {
        leaf.add(at(box(0.12, DOOR_H, 0.1, hazardMat()), s * (d.w / 2 - 0.06), 0, 0));
        leaf.add(at(box(0.36, 0.04, 0.04, frame), 0, 0.05, s * 0.07), at(box(0.04, 0.36, 0.04, frame), 0, 0.05, s * 0.07));
      }
      if (!alongX) leaf.rotation.y = Math.PI / 2;
      const mid = (a + b) / 2;
      leaf.position.set(alongX ? mid : line, y + DOOR_H / 2, alongX ? line : mid);
      const travel = alongX ? new THREE.Vector3(d.w + 0.05, 0, 0) : new THREE.Vector3(0, 0, d.w + 0.05);
      const col = alongX ? [[a, y, line - 0.12], [b, y + DOOR_H, line + 0.12]] : [[line - 0.12, y, a], [line + 0.12, y + DOOR_H, b]];
      const door = I.door(`pdoor-${i}`, leaf, travel, { collide: col });
      door.set(1);
      // A lamp over the doorway, through the wall so both sides see it: green open, amber moving, red shut on a vacuum.
      const lampMat = new THREE.MeshBasicMaterial({ color: '#2aff6a', toneMapped: false });
      const depth = Math.abs(rel.a2 - rel.a1) + 0.7;
      const lamp = alongX ? at(box(0.3, 0.1, depth, lampMat), mid, y + DOOR_H + 0.25, line) : at(box(depth, 0.1, 0.3, lampMat), line, y + DOOR_H + 0.25, mid);
      lamp.userData.live = true;
      I.group.add(lamp);
      const u = I.use(`pdoor-${i}`, 'Open the pressure door', alongX ? mid : line, alongX ? line : mid, () => this.tryOpen(link), { r: 2.2 });
      const link = { kind: 'door', a: A.id, b: B.id, area: d.w * DOOR_H, open: true, k: 1, door, lamp, lampMat, use: u, deck: A.deck, quiet: 0, x: alongX ? mid : line, z: alongX ? line : mid };
      u.hidden = () => link.open || link.k > 0.5;
      // A door onto an airless compartment starts shut. Between an `airlock` and it, it is the airlock's outer door:
      // E cycles the lock (airlockFrame) instead of opening it.
      const vac = [A, B].find((c) => c.vacuum);
      if (vac) {
        link.open = false;
        link.k = 0;
        door.set(0);
        const lock = [A, B].find((c) => c.airlock);
        if (lock) {
          link.airlock = lock.id;
          u.use = () => this.cycle(link);
          u.hidden = () => false;
          Object.defineProperty(u, 'label', { get: () => (link.cyc ? 'The airlock is cycling' : link.open ? 'Cycle the airlock: shut it and fill it' : 'Cycle the airlock: pump it down') });
        }
      }
      this.links.push(link);
    });
  }

  buildHatches() {
    const C = this.C;
    for (const l of this.L.ladders) {
      const ra = roomAt(C, l.a.deck, ...l.a.at), rb = roomAt(C, l.b.deck, ...l.b.at);
      if (!ra || !rb) continue;
      this.links.push({ kind: 'hatch', ladder: l, a: ra.id, b: rb.id, area: 1.2, open: true, k: 1, quiet: 0 });
    }
  }

  /** Whether you can climb through a ladder's hatch: `main.mjs` asks before it moves you up or down. A shut hatch you
   *  open, climb through and dog behind you, as long as the air is the same both sides; never onto a vacuum. */
  hatchOpen(l) {
    const h = this.links.find((k) => k.ladder === l);
    return !h || h.open || Math.abs(this.airOf(h.a) - this.airOf(h.b)) <= this.N.air.openWithin;
  }

  /** E at an airlock's outer door. Shut, with air in the lock: dog the hatches, pump the lock down, open the door (only
   *  in a vac suit). Open: shut it, fill the lock, open the hatches. airlockFrame() does the pumping. */
  cycle(link) {
    if (link.cyc) return;
    const lock = this.nodes.get(link.airlock);
    if (!link.open && lock.air > 1) {
      if (!this.suit) {
        this.sfx?.cue('clunk', { vol: 0.3 });
        this.dc?.say(null, "The airlock won't cycle out of a suit: the hangar is airless. Duty suits are in the lockers by each drum's lift.");
        return;
      }
      link.cyc = 'out';
    } else link.cyc = 'in';
    link.hatches = this.links.filter((l) => l.kind === 'hatch' && (l.a === link.airlock || l.b === link.airlock));
    for (const h of link.hatches) (h.held = true), (h.open = false);
    link.open = false;
    link.pumping = false;
    this.sfx?.cue('servo', { dur: 1.2 });
  }

  airlockFrame(link, dt) {
    const A = this.N.air, lock = this.nodes.get(link.airlock);
    if (link.k > 0 || link.hatches.some((h) => h.k > 0)) return; // the door and the hatches shut first
    if (!link.pumping) {
      link.pumping = true;
      this.sfx?.cue('hiss', { dur: 3.5, vol: 0.5 });
      this.C.bus?.emit('call', { id: 'airlock', how: link.cyc === 'out' ? 'Airlock cycling. Pumping down.' : 'Airlock cycling. Filling.' });
      this.dc?.say(null, link.cyc === 'out' ? 'Airlock: pumping down.' : 'Airlock: filling.', 0, 3);
    }
    const rate = this.N.air.lockRate ?? 25; // kPa a second
    if (link.cyc === 'out') {
      lock.air = Math.max(0, lock.air - rate * dt);
      if (lock.air > 0.5) return;
      lock.air = 0;
      link.open = true;
    } else {
      lock.air = Math.min(A.nominal, lock.air + rate * dt);
      if (lock.air < A.nominal - 0.5) return;
      lock.air = A.nominal;
      for (const h of link.hatches) (h.held = false), (h.open = true);
    }
    link.cyc = null;
    this.sfx?.cue('servo', { dur: 1.2 });
  }

  /** E on a shut door: open it if the two sides are close enough in pressure, else say why not. */
  tryOpen(link) {
    const pa = this.airOf(link.a), pb = this.airOf(link.b);
    if (Math.abs(pa - pb) > this.N.air.openWithin) {
      const far = pa < pb ? link.a : link.b;
      const p = Math.min(pa, pb);
      this.sfx?.cue('clunk', { vol: 0.3 });
      this.dc?.say(null, `The door won't open: ${Math.round(p)} kPa in the ${this.C.rooms.get(far).name.toLowerCase()}${p < 10 ? ', near vacuum' : ''}.`);
      return;
    }
    link.open = true;
    link.hold = 5; // long enough to step through; at action stations it shuts again after that
    this.sfx?.cue('servo', { dur: 1.2 });
  }

  // --- build: the cutaway's damage colours ---------------------------------------------------------------------------

  buildOverlay() {
    this.overlay = new THREE.Group();
    this.C.overlay.add(this.overlay);
    for (const n of this.nodes.values()) {
      const { b } = n;
      const m = new THREE.MeshBasicMaterial({ color: '#ff3a2a', transparent: true, opacity: 0.4, depthWrite: false });
      const mesh = at(new THREE.Mesh(new THREE.BoxGeometry(b.x[1] - b.x[0] + 0.3, b.y[1] - b.y[0] + 0.3, b.z[1] - b.z[0] + 0.3), m), (b.x[0] + b.x[1]) / 2, (b.y[0] + b.y[1]) / 2, (b.z[0] + b.z[1]) / 2);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.overlay.add(mesh);
      n.tint = mesh;
    }
  }

  // --- hits ------------------------------------------------------------------------------------------------------------

  /** Is a point (ship frame) inside the hull? */
  inHull(p) {
    for (const list of [this.L.hull.main, this.L.hull.island]) {
      if (!list) continue; // a hull with no island
      const s = section(list, p.z);
      if (s && Math.abs(p.x) <= s.w / 2 && Math.abs(p.y - s.y) <= s.h / 2) return true;
    }
    return false;
  }

  /** What a shell flying in from outside meets at `p` (ship frame), or null. Outside the drum section, the hull
   *  (`'hull'`). The drum section is an open tube (`drum.structure`): there it meets the sleeve and its end rings
   *  (`'sleeve'`), a drum (`'drum'`), or the exposed structure through the open ends (`'spine'`, `'hub'`, `'spoke'`,
   *  `'strut'`; `half` says which drum's hub or spoke), so a shell can fly in at an end and on past the spokes. */
  meets(p) {
    const D = this.L.drum, ST = D?.structure;
    if (!ST) return this.inHull(p) ? { part: 'hull' } : null;
    for (const s of ST.struts) if (segDist(p, s.a, s.b) <= s.r + 0.2) return { part: 'strut' };
    const z0 = D.halves[0].z[0], z1 = D.halves[D.halves.length - 1].z[1], ring = ST.sleeve.ring;
    const R = D.sleeve.r, ax = Math.abs(p.x), ay = Math.abs(p.y);
    const flat = Math.max(ax, ay, (ax + ay) / Math.SQRT2); // the octagon's own radius: its flats at R
    const inRing = (p.z >= z0 - ring.len && p.z < z0) || (p.z > z1 && p.z <= z1 + ring.len);
    if (inRing && flat >= R - ring.depth + 0.8 && flat <= R + 0.8) return { part: 'sleeve' };
    if (p.z < z0 || p.z > z1) return this.inHull(p) ? { part: 'hull' } : null;
    if (flat <= R && flat >= R - ST.sleeve.t) return { part: 'sleeve' };
    if (flat > R) return null;
    const r = Math.hypot(p.x, p.y);
    if (r >= D.innerR && r <= D.belt.to) return { part: 'drum' };
    if (r <= ST.spine.r && p.z >= ST.spine.z[0] && p.z <= ST.spine.z[1]) return { part: 'spine' };
    const step = (2 * Math.PI) / D.sides;
    for (const h of D.halves) {
      const zc = (h.corridor[0] + h.corridor[1]) / 2;
      if (Math.abs(p.z - zc) > ST.hub.len / 2) continue;
      if (r <= ST.hub.r) return { part: 'hub', half: h.id };
      if (Math.abs(p.z - zc) > ST.spoke.d / 2 || r > D.innerR) continue;
      const hv = this.C.drums?.halves.find((x) => x.id === h.id);
      for (const k of D.spokes.segments) {
        const a = -((hv?.node.rotation.z ?? 0) + k * step), c = Math.cos(a), sn = Math.sin(a);
        const x = p.x * c - p.y * sn, y = p.x * sn + p.y * c; // in the spoke's frame: it runs down -y
        if (Math.abs(x) <= ST.spoke.w / 2 && -y >= ST.hub.r) return { part: 'spoke', half: h.id };
      }
    }
    return null;
  }

  compartmentAt(p) {
    for (const n of this.nodes.values()) if (n.b && inside(n.b, p)) return n;
    const d = this.C.drumAt?.(p); // in a spinning drum (drum.mjs)
    return d ? this.nodes.get(d) ?? null : null;
  }

  /** Picks a compartment, weighted by its volume (a big target is hit more often). */
  pick() {
    const all = [...this.nodes.values()].filter((n) => n.b); // aimed at the fixed hull; a shell can go on into a drum
    let t = this.rand() * all.reduce((s, n) => s + n.vol, 0);
    for (const n of all) if ((t -= n.vol) <= 0) return n;
    return all[0];
  }

  /**
   * A shell, now. `target` (a compartment id) is what it was aimed at, `from` the side it comes from (port, starboard,
   * above, below); `pen` the metres of ship it goes through, `damage` the health it takes from what it passes through,
   * `hole` the hole's area in m². Anything left out is dealt from the layout's `integrity.shell`. Returns what it did.
   */
  hit(opts = {}) {
    const shot = this.aim(opts);
    return shot && this.strike(shot);
  }

  /** Where a shell would come in: its line, where it meets the hull, and its numbers. Nothing happens yet. */
  aim({ target, from, pen, damage, hole } = {}) {
    const S = this.N.shell;
    const n0 = target ? this.nodes.get(target) : this.pick();
    if (!n0) return null;
    const r = this.rand;
    from ??= ['port', 'starboard', 'above', 'below'][Math.floor(r() * 4)];
    pen ??= S.pen[0] + r() * (S.pen[1] - S.pen[0]);
    damage ??= S.damage[0] + r() * (S.damage[1] - S.damage[0]);
    hole ??= S.hole[0] + r() * (S.hole[1] - S.hole[0]);
    // Aim at a point inside the target, come in from that side with a little slant.
    const b = n0.b;
    const aim = new THREE.Vector3(b.x[0] + (b.x[1] - b.x[0]) * (0.2 + 0.6 * r()), b.y[0] + (b.y[1] - b.y[0]) * (0.2 + 0.6 * r()), b.z[0] + (b.z[1] - b.z[0]) * (0.2 + 0.6 * r()));
    const dir = SIDES[from].clone().add(new THREE.Vector3((r() - 0.5) * 0.3, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3)).normalize();
    // Where that line meets the hull.
    const p = aim.clone().addScaledVector(dir, -160);
    let entry = null;
    for (let s = 0; s < 200; s += 0.4) {
      p.addScaledVector(dir, 0.4);
      if (this.inHull(p)) {
        entry = p.clone();
        break;
      }
    }
    if (!entry) return null;
    return { target: n0.c.id, from, dir, entry, pen, damage, hole };
  }

  /** The shell arrives: through the ship along its line, holing and hurting what it passes, bursting where it stops. */
  strike({ from, dir, entry, pen, damage, hole, kick = 'shell' }) {
    const path = [], breaches = [];
    let prev = null, last = null;
    const q = new THREE.Vector3();
    let stop = entry.clone();
    for (let s = 0; s <= pen; s += 0.4) {
      q.copy(entry).addScaledVector(dir, s);
      if (!this.inHull(q) && s > 2) break; // out the other side
      stop.copy(q);
      const n = this.compartmentAt(q);
      if (n && n !== prev) {
        // A new compartment: holed at the face the shell came through, to space or to the compartment before.
        const face = n.b ? this.face(n.b, q, dir) : { at: q.clone(), n: dir.clone() };
        const h = this.makeHole(n, last, face.at, face.n, last ? hole * 0.7 : hole);
        if (!last) h.hull = entry.clone(); // where her skin is holed: a drone plates it from outside (carrier-repair.mjs)
        if (h.look) breaches.push(h);
        this.hurt(n, damage * (1 - (0.5 * s) / pen));
        path.push(n);
        last = n;
      }
      prev = n;
    }
    // It goes off where it stops: the most damage there, some to the compartments round it.
    const burst = this.compartmentAt(stop) ?? last;
    if (burst) this.hurt(burst, damage * 0.8);
    for (const n of this.nodes.values()) {
      if (n === burst || !n.b || !inside(n.b, stop, 4)) continue;
      this.hurt(n, damage * 0.3);
    }
    const res = { from, entry, stop, path: path.map((n) => n.c.id), burst: burst?.c.id ?? null };
    this.log.push(res);
    const first = path[0];
    this.impact(entry, dir, kick, first && !first.c.vacuum && !first.to ? clamp(first.air / this.N.air.nominal, 0, 1) : 0);
    for (const h of breaches) this.breach(h, kick);
    this.consequences(path, burst);
    this.C.bus?.emit('hit', { room: res.burst ?? res.path[0] ?? null, from, holed: res.path });
    return res;
  }

  /** Takes `damage` from a compartment's health. A shell wrecks what is near it, so a big space (a machinery room the
   *  size of a hall) loses less of itself than a cabin does: the damage is scaled by sqrt(600 m³ / its volume). */
  hurt(n, damage) {
    n.health = Math.max(0, n.health - damage * clamp(Math.sqrt(600 / n.vol), 0.2, 1));
  }

  /** Where a ray entering box `b` at `q` (going `dir`) crossed its face: the point on the face, and the face's normal
   *  pointing into the box. */
  face(b, q, dir) {
    const back = q.clone().addScaledVector(dir, -0.4);
    let axis = 'x', best = -Infinity;
    for (const k of ['x', 'y', 'z']) {
      const lo = b[k][0], hi = b[k][1];
      const out = back[k] < lo ? lo - back[k] : back[k] > hi ? back[k] - hi : -1;
      if (out > best) (best = out), (axis = k);
    }
    const n = new THREE.Vector3();
    n[axis] = Math.sign(dir[axis]) || 1;
    const p = q.clone();
    p[axis] = n[axis] > 0 ? b[axis][0] : b[axis][1];
    return { at: p, n };
  }

  makeHole(n, to, p, normal, area) {
    const h = { n, to, at: p.clone(), normal: normal.clone(), area, sealed: false, patch: 0, drone: null, t: 0 };
    n.holes.push(h);
    if (to) to.holes.push(h);
    this.holes.push(h);
    this.C.bus?.emit('breach', { room: n.c.id, area });
    // In a drum: where it is in its segment's own frame (`h.drum`), drawn there once that segment is built (holeFrame).
    if (n.drum) this.drumHole(h, n);
    // In a walkable room you see it: a ragged black hole in the plating, glowing at its edge for a while.
    if (n.c.access === 'walk' && n.b) this.holeLook(h, n);
    else if (to?.c.access === 'walk' && to.b) this.holeLook(h, to, true);
    // In the cutaway: a red dot, yellow once it is sealed.
    h.mark = at(new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), MARK_HOLE), p.x, p.y, p.z);
    h.mark.renderOrder = 6;
    this.overlay.add(h.mark);
    // In a drum the hole turns with it: kept as a point in the half's own (unturned) frame, placed each frame.
    const hv = n.drum ? this.C.drums?.halves.find((x) => x.id === n.c.half) : null;
    if (hv) {
      const r = -hv.node.rotation.z, c = Math.cos(r), s = Math.sin(r);
      h.spin = { hv, x: p.x * c - p.y * s, y: p.x * s + p.y * c };
    }
    return h;
  }

  /** A hole in a drum room or ring corridor, placed in its segment: which segment (a room's own; for a ring corridor,
   *  the one the point is in), the point and the face it came through in that segment's frame (`face()` on the room's
   *  box there), so it is drawn on the wall, floor or deckhead the shell came through and turns with the drum. */
  drumHole(h, n) {
    const D = this.L.drum, hv = this.C.drums?.halves.find((x) => x.id === n.c.half);
    if (!D || !hv) return;
    const S = D.sides, step = (2 * Math.PI) / S, did = n.c.deck.split('-')[2], dk = D.decks.find((d) => d.id === did);
    const rot = hv.node.rotation.z, toHalf = (v) => v.clone().applyAxisAngle(_Z, -rot);
    const p = toHalf(h.at), dir = toHalf(h.normal);
    const seg = n.c.seg ?? (((Math.round((Math.atan2(p.y, p.x) + Math.PI / 2) / step)) % S) + S) % S;
    const q = p.applyAxisAngle(_Z, -seg * step), d = dir.applyAxisAngle(_Z, -seg * step);
    const hw = dk.floorR * Math.tan(Math.PI / S), y0 = -dk.floorR;
    const half = D.halves.find((x) => x.id === n.c.half);
    const b = n.c.seg != null ? { x: n.c.x, y: [y0, y0 + (n.c.h ?? dk.h)], z: n.c.z } : { x: [-hw, hw], y: [y0, y0 + dk.h], z: half.corridor };
    const f = this.face(b, q, d);
    h.drum = { hid: n.c.half, did, seg, key: `${n.c.half}|${did}|${seg}`, b, at: f.at, normal: f.n, hw };
  }

  /** Where a hole is in the ship's frame now: a drum hole turns with its half. */
  holeNow(h, out = new THREE.Vector3()) {
    if (!h.spin) return out.copy(h.at);
    const r = h.spin.hv.node.rotation.z, c = Math.cos(r), s = Math.sin(r);
    return out.set(h.spin.x * c - h.spin.y * s, h.spin.x * s + h.spin.y * c, h.at.z);
  }

  /** The hole's look in `n`: a fixed-hull room's (on its deck, `n.b`), or a drum hole's in its built segment. */
  holeLook(h, n, far = false) {
    const seg = h.drum ? this.C.drums.built.get(h.drum.key) : null;
    const I = seg ? seg.I : this.C.decks.get(n.c.deck);
    const box = seg ? h.drum.b : n.b, hat = seg ? h.drum.at : h.at, hn = seg ? h.drum.normal : h.normal;
    const r = Math.sqrt(h.area / Math.PI);
    const g = new THREE.Group();
    g.userData.live = true;
    // A ragged disc: black, inside a ring of torn metal that glows hot and cools.
    const pts = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, rr = r * (0.75 + 0.5 * this.rand());
      pts.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr));
    }
    const black = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts)), HOLE);
    const rimMat = new THREE.MeshBasicMaterial({ color: '#ff8a3a', transparent: true, opacity: 1, toneMapped: false, side: THREE.DoubleSide });
    const rim = new THREE.Mesh(new THREE.RingGeometry(r * 0.85, r * 1.18, 14), rimMat);
    rim.position.z = -0.004;
    // Round it, the paint burnt off: a ragged scorch.
    const sp = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, rr = r * (1.6 + 0.7 * this.rand());
      sp.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr));
    }
    const scorch = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(sp)), SCORCH);
    scorch.position.z = -0.008;
    g.add(scorch, rim, black);
    // Facing into the room, just proud of the wall (walls are 0.2 thick on their line), the floor or the ceiling. A
    // hole from the compartment next door is on this room's own facing wall, across the gap between them.
    const into = far ? hn.clone().negate() : hn.clone();
    const b = box;
    const on = new THREE.Vector3(clamp(hat.x, b.x[0] + r, b.x[1] - r), clamp(hat.y, b.y[0] + r, b.y[1] - r), clamp(hat.z, b.z[0] + r, b.z[1] - r));
    for (const k of ['x', 'y', 'z']) if (into[k]) on[k] = into[k] > 0 ? b[k][0] : b[k][1];
    g.position.copy(on).addScaledVector(into, 0.13);
    g.lookAt(g.position.clone().add(into));
    this.setClip(HOLE, PLATE, SCORCH, rimMat, MIST);
    I.group.add(g);
    h.look = { g, rimMat, I, r, into, b };
    // The mist: air and loose dust streaming to the hole.
    const N = 70;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const mist = new THREE.Points(geo, MIST);
    mist.frustumCulled = false;
    mist.userData.live = true;
    I.group.add(mist);
    h.look.mist = mist;
    h.look.seeds = Array.from({ length: N }, () => ({ k: this.rand(), a: this.rand() * Math.PI * 2, s: 0.5 + this.rand() }));
    // Inside, you can patch it.
    const u = I.use(`hole-${this.holes.length}`, 'Patch the hole', g.position.x + into.x * (Math.abs(into.y) > 0.5 ? 0 : 0.9), g.position.z + into.z * (Math.abs(into.y) > 0.5 ? 0 : 0.9), () => this.pressPatch(h), { r: 2.6 });
    u.hidden = () => h.sealed;
    h.use = u;
    h.room = n;
  }

  setClip(...mats) {
    if (!this.C.clipPlanes) return;
    for (const m of mats) if (m.clippingPlanes !== this.C.clipPlanes) (m.clippingPlanes = this.C.clipPlanes), (m.needsUpdate = true);
  }

  pressPatch(h) {
    if (h.sealed) return;
    if (!this.dc?.carry.has('patch')) this.dc?.say(null, `You need ${this.dc.D.kits.patch.name} to close it. ${this.dc.whereKit('patch')}`);
  }

  seal(h, by) {
    if (h.sealed) return;
    h.sealed = true;
    h.by = by;
    h.mark.material = MARK_SEALED;
    this.patchLook(h);
    const where = h.n.c.access === 'walk' ? h.n : h.to?.c.access === 'walk' ? h.to : h.n;
    this.dc?.say(null, by === 'you' ? `Hole plated over in the ${where.c.name.toLowerCase()}.` : `Drones have sealed the hole in the ${where.c.name.toLowerCase()}.`, 0, 4);
    this.sfx?.cue('clunk', { vol: 0.4 });
    if (h.arc) h.arc.I.lights.splice(h.arc.I.lights.indexOf(h.arc.light) >>> 0, 1), h.arc.light.anchor.removeFromParent(), (h.arc = null);
  }

  /** A sealed hole's plate over its look, welded all round (if it has one yet: a drum hole's is drawn when its
   *  segment is built). */
  patchLook(h) {
    if (!h.look || h.look.patched) return;
    const pl = this.plate(h);
    for (const b of pl.bead) if (!b.visible) (b.visible = true), (b.userData.t = this.time);
    h.look.mist.visible = false;
    h.look.rimMat.opacity = 0;
    h.look.patched = true;
  }

  /** The plate over a hole, put up when the welding starts: a square of hull plate bigger than the hole, and its weld
   *  bead round it in short runs, laid as the work goes (`weld`), glowing and cooling. */
  plate(h) {
    const L = h.look;
    if (L.plate) return L.plate;
    const g = new THREE.Group(), r = L.r, rb = r * 1.35;
    g.position.z = 0.025;
    g.add(at(new THREE.Mesh(new THREE.BoxGeometry(r * 3.1, r * 3.1, 0.03), PLATE), 0, 0, 0, 0, 0, Math.random() * 0.6));
    const N = 28, len = ((2 * Math.PI * rb) / N) * 1.1, bead = [];
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * Math.PI * 2;
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: BEAD_HOT, toneMapped: false }));
      m.position.set(Math.cos(a) * rb, Math.sin(a) * rb, 0.025);
      m.rotation.z = a + Math.PI / 2;
      m.visible = false;
      g.add(m);
      bead.push(m);
    }
    this.setClip(PLATE, ...bead.map((b) => b.material));
    L.g.add(g);
    L.g.updateMatrix();
    L.plate = { g, rb, bead };
    return L.plate;
  }

  /** You welding a plate over hole `h`, one frame: the plate up, the bead creeping round it, the arc's sparks and its
   *  flickering blue light (hitfx.mjs `weldTick`). */
  weld(h, dt) {
    const L = h.look, pl = this.plate(h);
    const k = clamp(h.patch / this.N.patch.work, 0, 1);
    for (let i = 0, n = Math.ceil(k * pl.bead.length); i < n; i++) if (!pl.bead[i].visible) (pl.bead[i].visible = true), (pl.bead[i].userData.t = this.time);
    const a = k * Math.PI * 2;
    const p = _w.set(Math.cos(a) * pl.rb, Math.sin(a) * pl.rb, 0.08).applyMatrix4(L.g.matrix);
    const B = this.C.blazes?.in(L.I.group);
    if (B) weldTick(B, p, L.into, dt, !!h.room.drum, (h.weldAcc ??= {}));
    if (!h.arc) {
      const anchor = new THREE.Object3D();
      L.I.group.add(anchor);
      const light = { anchor, color: new THREE.Color('#bcd4ff'), intensity: 0, distance: 9, decay: 1.6, room: h.room.c.id };
      L.I.lights.push(light);
      h.arc = { light, I: L.I };
    }
    h.arc.light.anchor.position.copy(p).addScaledVector(L.into, 0.5);
    h.arc.light.intensity = 22 * (0.5 + Math.random());
    h.weldT = this.time;
  }

  /** The hit seen from inside a room it holed (hitfx.mjs `breachIn`): the blast through the hole, a jet of flame,
   *  shrapnel and smoke, and the room lit by it for a moment. */
  breach(h, kick) {
    const L = h.look, n = h.room, B = this.C.blazes?.in(L.I.group);
    if (!B) return;
    const size = kick === 'kick' ? 2.5 : 1;
    breachIn(B, L.g.position, L.into, size, clamp(n.air / this.N.air.nominal, 0, 1), !!n.drum);
    const anchor = new THREE.Object3D();
    anchor.position.copy(L.g.position).addScaledVector(L.into, 1.2);
    L.I.group.add(anchor);
    const light = { anchor, color: new THREE.Color('#ffa850'), intensity: 0, distance: 16, decay: 1.6, room: n.c.id };
    L.I.lights.push(light);
    this.fx.push({ kind: 'lamp', light, I: L.I, t: 0, life: 0.9, base: 90 * size });
  }

  /** The flash where it struck, the bang and the shake you feel aboard, and the kick through her structure that throws
   *  whoever is floating loose (`jolt` on the bus: `kind` is 'kick' for a torpedo, 'shell' or 'glance', the sizes in
   *  the layout's `weapons.brace`; weightless.mjs answers it). */
  impact(p, dir, kind = 'shell', air = 0) {
    // Seen from outside (hitfx.mjs `hullBlast`): the flash, a fireball out of the plating, glowing debris, a dust cloud
    // that hangs, and the air behind the plating (`air` 0..1) venting white; the streaking sparks and the blast's ring
    // in the world (`sparks`, main.mjs). Looks only.
    const out = _o.copy(dir).normalize().negate();
    const B = this.C.blazes?.in(this.C.frame, { clipPlanes: null, near: [1.5, 9] });
    if (B) hullBlast(B, p, out, kind === 'kick' ? 3 : kind === 'glance' ? 0.5 : 1, air);
    this.sparks?.(p, out, kind);
    const you = this.you ?? new THREE.Vector3();
    const d = you.distanceTo(p);
    // A torpedo's warhead is felt the length of her: a hard shake anywhere aboard, and the structure lurching along
    // the blast (`lurch`, its direction in the ship's frame, played on the camera by main.mjs). A shell is felt near.
    // Aboard, the warhead's sound and the slow roll of her whole structure come through `feel` (gunfeel.mjs), and
    // the blast shoves her body (`knock`: weapons/projectiles.mjs `struck`), so she turns and her thrusters fight it.
    if (kind === 'kick') {
      this.shake = Math.max(this.shake, 0.9 + 1.6 / (1 + d / 60));
      this.lurch = { dir: dir.clone().normalize(), size: 0.6 + 1 / (1 + d / 120), t: 0 };
      if (this.aboard !== false && this.feel) this.feel.blast(d);
    } else {
      this.shake = Math.max(this.shake, 1.6 / (1 + d / 25));
      if (this.aboard !== false) this.feel?.thump(0.5 / (1 + d / 30), 8, 3.5, 0.6);
    }
    this.knock?.(p, dir, kind);
    this.sfx?.play('boom', Math.min(1000, 120 + d * 3), 40);
    this.C.bus?.emit('jolt', { at: p.clone(), dir: dir.clone().normalize(), kind });
  }

  /** A tracer streaking in from far out toward `p`, for `secs`. */
  tracer(p, dir, secs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 26), TRACER);
    this.C.frame.add(m);
    this.fx.push({ mesh: m, t: 0, life: secs, kind: 'tracer', from: p.clone().addScaledVector(dir, -900), to: p.clone(), dir: dir.clone() });
    m.position.copy(p).addScaledVector(dir, -900);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  }

  /** What a hit starts: a fire, an electrical fault or a coolant leak in the walkable room it hurt most, called out. */
  consequences(path, burst) {
    const J = this.N.jobs;
    const walk = path.filter((n) => n.c.access === 'walk' && n.c.system !== 'hangar' && n.air > this.N.air.unsafe);
    const hurt = (burst?.c.access === 'walk' && burst.c.system !== 'hangar' && burst.air > this.N.air.unsafe ? burst : null) ?? walk.at(-1);
    if (hurt && this.dc) {
      const c = hurt.c, r = this.rand();
      const elec = ['power', 'bridge', 'sensors', 'aux', 'engineering', 'repair', 'flight'].includes(c.system);
      if (c.system === 'corridor') r < J.leak && this.dc.placesFor(this.dc.D.kinds.leak).includes(c) && this.dc.queue('leak', c.id);
      else if (elec && r < J.electrical) this.dc.queue('electrical', c.id);
      else if (r < J.fire) {
        // The fire burns where the shell came in, if its hole is drawn in this room; else somewhere in the room.
        const hole = hurt.holes.findLast((h) => h.look && h.room === hurt && !h.sealed);
        this.dc.queue('fire', c.id, hole ? { hole } : undefined);
      }
    }
    // The call: the first breach of a walkable space by name, or what was hit.
    const breached = path.find((n) => n.c.access === 'walk') ?? path[0];
    if (!breached) return;
    const h = breached.holes.at(-1);
    const deck = breached.c.access === 'walk' ? this.C.deckName(breached.c.deck).toLowerCase() : null;
    const z = h?.at.z ?? (breached.b ? (breached.b.z[0] + breached.b.z[1]) / 2 : (breached.c.z[0] + breached.c.z[1]) / 2);
    const side = breached.c.drum ? (breached.c.seg != null ? `segment ${breached.c.seg}` : 'the ring') : sideOf(h?.at.x ?? 0);
    const where = deck ? `${deck[0].toUpperCase() + deck.slice(1)}, frame ${frameOf(this.L, z)}, ${side}.` : `Frame ${frameOf(this.L, z)}.`;
    const what = breached.c.access === 'walk' ? 'Hull breach' : 'Hit';
    const spare = breached.c.drum && /^spare/i.test(breached.c.name); // a drum's unnamed rooms are numbered spares
    const shown = spare ? 'empty room' : breached.c.name;
    // The ship names a walkable room and its deck; a sealed one (a tank, a magazine) only by the part of the ship.
    const frame = frameOf(this.L, z), room = breached.c.id;
    if (breached.c.vacuum) {
      // Airless already (the hangar): the plating is holed, nobody's air is going.
    } else if (breached.c.access === 'walk') {
      this.C.bus?.emit('call', { id: 'hull-breach', room, frame, side });
      this.C.bus?.emit('call', { id: 'casualty', room, part: sectionName(this.L, sectionOf(this.L, breached.c)) });
    } else this.C.bus?.emit('call', { id: 'hit', room, frame });
    this.dc?.say(null, `${what}: ${shown}. ${where}`, 0, 6);
  }

  // --- attacks -------------------------------------------------------------------------------------------------------

  /** A raider's firing pass down one side: the alarm, the call, then its shells a second or so apart. `more` goes out
   *  with the bus's `raid` (a mission's `escorts`: missions.mjs). */
  attack(from, more = {}) {
    const A = this.N.attack;
    from ??= ['port', 'starboard', 'above', 'below'][Math.floor(this.rand() * 4)];
    const n = A.hits[0] + Math.floor(this.rand() * (A.hits[1] - A.hits[0] + 1));
    const side = { port: 'to port', starboard: 'to starboard', above: 'from above', below: 'from below' }[from];
    if (this.far && this.C.bus?.has('raid')) {
      // Seen coming (design/COMMAND.md phase 1): a contact far out, closing. Not general quarters yet: you call it
      // (`quarters`), or the captain does before it is in weapons range (contacts.mjs).
      this.wait = A.between[0] + this.rand() * (A.between[1] - A.between[0]);
      this.inbound = { from, side };
      this.C.bus.emit('raid', { from, ...more });
      return 0;
    }
    this.stations = true;
    for (const l of this.links) (l.open = false), (l.hold = 0);
    this.wait = A.between[0] + this.rand() * (A.between[1] - A.between[0]);
    this.setCondition();
    if (this.C.bus?.has('raid')) {
      // A raider you can see and fight (weapons.mjs): its own shells make the hits, and it says when the raid is over.
      this.C.bus?.emit('call', { id: 'gq-raider', side });
      this.dc?.say(null, `General quarters: a raider closing ${side}. Gun crews to their turrets; all pressure doors closing.`, 0, 6);
      this.standAt = Infinity;
      this.C.bus.emit('raid', { from, ...more });
      return 0;
    }
    this.C.bus?.emit('call', { id: 'gq-incoming', side });
    this.dc?.say(null, `General quarters: incoming fire ${side}. All pressure doors closing.`, 0, 6);
    let last = this.time;
    for (let i = 0; i < n; i++) {
      const t = this.time + A.lead + i * (0.8 + this.rand() * 0.9);
      last = t;
      this.events.push({ t, fn: () => this.volley(from) });
    }
    this.standAt = last + A.stand;
    return n;
  }

  /** General quarters for the raid seen coming (`inbound`): battle stations, the pressure doors shut, condition one.
   *  `by` says who called it ('you', or 'captain' from contacts.mjs). False if the ship is there already. */
  quarters(by = 'captain') {
    if (this.stations) return false;
    const side = this.inbound?.side ?? 'to port';
    this.stations = true;
    for (const l of this.links) (l.open = false), (l.hold = 0);
    this.setCondition();
    this.C.bus?.emit('call', { id: 'gq-raider', side });
    this.dc?.say(null, `General quarters${by === 'you' ? ', on your order' : ''}: a raider closing ${side}. Gun crews to their turrets; all pressure doors closing.`, 0, 6);
    this.standAt = this.inbound ? Infinity : this.time + this.N.attack.stand;
    return true;
  }

  /** The raider is gone (destroyed or breaking off): stand down `attack.stand` seconds from now. */
  raidOver() {
    this.inbound = null;
    if (this.stations) this.standAt = this.time + this.N.attack.stand;
  }

  /** A shell that flew here (weapons.mjs) meets the hull at `entry` going `dir` (both in the ship's frame): what it
   *  does is dealt from the layout's `integrity.shell` like any other, unless `opts` says. */
  arrive(entry, dir, opts = {}) {
    const S = this.N.shell, r = this.rand, AR = this.N.armour;
    const ax = Math.abs(dir.x) >= Math.abs(dir.y) ? 'x' : 'y';
    const from = ax === 'x' ? (dir.x > 0 ? 'port' : 'starboard') : dir.y > 0 ? 'below' : 'above';
    // The armour belt: a gun shell is stopped by it some of the time, and loses some of its reach when it is not. The
    // open drum section's exposed structure (`opts.part`, from `meets()`) has its own, heavier armour.
    const exposed = ['spine', 'hub', 'spoke', 'strut'].includes(opts.part?.part);
    const ar = exposed ? AR?.structure ?? AR : AR;
    if (opts.shell && ar && r() < ar.stop) return this.glance(entry, dir, exposed ? opts.part : null);
    if (exposed && opts.part.part !== 'spine') return this.structureHit(entry, dir, opts);
    const pen = opts.pen ?? S.pen[0] + r() * (S.pen[1] - S.pen[0]) - (opts.shell && ar ? ar.pen : 0);
    if (opts.torpedo) {
      this.parts?.blast(entry); // the warhead wrecks the machinery near where it struck (carrier-damage.mjs)
      const z = entry.z;
      this.C.bus?.emit('call', { id: 'torpedo-hit', z, frame: frameOf(this.L, z), side: sideOf(entry.x) });
      this.dc?.say(null, `Torpedo hit: frame ${frameOf(this.L, z)}, ${sideOf(entry.x)}.`, 0, 6);
    }
    return this.strike({
      from, dir: dir.clone().normalize(), entry: entry.clone(),
      pen: Math.max(2, pen),
      damage: opts.damage ?? S.damage[0] + r() * (S.damage[1] - S.damage[0]),
      hole: opts.hole ?? S.hole[0] + r() * (S.hole[1] - S.hole[0]),
      kick: opts.torpedo ? 'kick' : 'shell'
    });
  }

  /** A shell that got through the armour of a hub ring, a spoke or a strut. A hub or a spoke is holed into its drum's
   *  inner ring corridor (the lifts open onto it), and hurts it; a strut is open structure, so it is only hurt metal. */
  structureHit(entry, dir, opts) {
    const S = this.N.shell, r = this.rand, part = opts.part;
    this.impact(entry, dir, opts.torpedo ? 'kick' : 'shell');
    const res = { from: null, entry, stop: entry, path: [], burst: null, part: part.part };
    this.log.push(res);
    const D = this.L.drum, inner = D.decks[D.decks.length - 1].id;
    const n = part.half ? this.nodes.get(`ring-${part.half}-${inner}`) : null;
    if (n) {
      const hole = (opts.hole ?? S.hole[0] + r() * (S.hole[1] - S.hole[0])) * 0.6;
      this.makeHole(n, null, entry, dir.clone(), hole);
      this.hurt(n, (opts.damage ?? S.damage[0] + r() * (S.damage[1] - S.damage[0])) * 0.5);
      res.path.push(n);
    }
    if (part.part === 'hub' && part.half) this.parts?.hub(part.half, opts.damage ?? S.damage[0] + r() * (S.damage[1] - S.damage[0]));
    const half = part.half && D.halves.find((h) => h.id === part.half)?.name.toLowerCase();
    const what = { hub: `the ${half}'s hub ring`, spoke: `a spoke of the ${half}`, strut: 'a sleeve strut' }[part.part];
    this.C.bus?.emit('call', { id: 'structure-hit', room: n?.c.id, what, result: n ? 'The ring corridor is venting.' : 'Structure damaged, no breach.' });
    this.dc?.say(null, `Hit: ${what}.${n ? ' Ring corridor venting.' : ''}`, 0, 5);
    return res;
  }

  /** A shell the armour stopped: a flash and a bang on the plating, a scar, no hole. `part`: on the open drum
   *  section's exposed structure (`meets()`), not the belt. */
  glance(entry, dir, part = null) {
    this.impact(entry, dir, 'glance');
    this.shake *= 0.6;
    const res = { from: null, entry, stop: entry, path: [], burst: null, glance: true, part: part?.part };
    this.log.push(res);
    if (!this.glanceCalled || this.time - this.glanceCalled > 10) {
      this.glanceCalled = this.time;
      const on = part ? { spine: 'the spine', hub: 'a hub ring', spoke: 'a spoke', strut: 'a sleeve strut' }[part.part] + '\'s armour' : 'the armour belt';
      this.dc?.say(null, `Hit on ${on}, frame ${frameOf(this.L, entry.z)}. No breach.`, 0, 4);
    }
    return res;
  }

  /** The raid is over: the doors may open again (each one once the air both sides of it is good). */
  standDown() {
    this.stations = false;
    this.sfx?.cue('chime');
    if (this.cond) {
      this.cond.secured = this.time;
      this.cond.venting = false;
      this.C.bus?.emit('call', { id: 'secure-condition' });
      this.dc?.say(null, 'Secure from general quarters: condition one secured, the air is coming back. Keep your helmet on until it is.', 0, 6);
    } else {
      this.C.bus?.emit('call', { id: 'secure' });
      this.dc?.say(null, 'Secure from general quarters.', 0, 4);
    }
  }

  /** Condition one: suits on, then (after `condition.warn` seconds) the crew spaces are pumped down. Called with
   *  action stations; `__carrier.ship.setCondition()` sets it as a drill. */
  setCondition() {
    const K = this.N.condition;
    if (!K || this.cond) return;
    this.cond = { t: this.time, venting: false, secured: null };
    this.C.bus?.emit('condition', { on: true });
    this.C.bus?.emit('call', { id: K.drums === false ? 'condition-one-hull' : 'condition-one', warn: String(K.warn) });
    const dress = this.suit ? 'your visor shuts by itself' : 'change into your duty suit at the lockers by the lift';
    if (K.drums === false) this.dc?.say(null, `Condition one: ${dress}. The fixed hull vents in ${K.warn} s; the drums keep their air.`, 0, 7);
    else this.dc?.say(null, `Condition one: ${dress}. The ship vents in ${K.warn} s.`, 0, 7);
    this.events.push({ t: this.time + K.warn, fn: () => {
      if (!this.cond || this.cond.secured) return;
      this.cond.venting = true;
      this.C.bus?.emit('call', { id: K.drums === false ? 'venting-hull' : 'venting' });
      if (K.drums === false) this.dc?.say(null, 'Venting: the fixed hull\'s crew spaces are being pumped down.', 0, 5);
      else this.dc?.say(null, 'Venting: the crew spaces are being pumped down.', 0, 5);
    } });
  }

  /** Fresh bottles for your suit (a SUIT AIR locker), and a seal check: a full suit of air. Out of your suit, you put
   *  it on (the career's start and the debug console; aboard, `change()` at a drum's lift). */
  don() {
    const had = this.suit;
    this.suit = true;
    this.suitAir = this.N.suit?.air ?? 1800;
    this.donned++;
    this.sfx?.cue('clunk', { vol: 0.5 });
    this.dc?.say(null, had ? 'You swap your bottles for full ones and check your seals: collar, cuffs, visor. All tight.' : 'You pull on your duty suit. The visor shuts by itself when the air goes thin.', 0, 5);
  }

  /** At the lockers by a drum's lift: into your duty suit (with full bottles), or out of it into the off-duty uniform. */
  change() {
    this.sfx?.cue('clunk', { vol: 0.4 });
    if (this.suit) {
      this.suit = false;
      this.helmet = false;
      this.dc?.say(null, 'You hang up your duty suit and change into the off-duty uniform.', 0, 4);
      return;
    }
    this.suit = true;
    this.suitAir = this.N.suit?.air ?? 1800;
    this.donned++;
    this.dc?.say(null, 'You get into your duty suit: fresh bottles, seals checked, the hood and visor rolled at your neck.', 0, 5);
  }

  /** One shell of a pass: its tracer in to where it will strike, then the strike. */
  volley(from) {
    const shot = this.aim({ from });
    if (!shot) return;
    this.tracer(shot.entry, shot.dir, 0.35);
    this.events.push({ t: this.time + 0.35, fn: () => this.strike(shot) });
  }

  // --- each frame ----------------------------------------------------------------------------------------------------

  /** `walker` and `mode` as for damage control; `f` the input frame (E held, for a patch). */
  frame(dt, f, walker, mode) {
    this.time += dt;
    const N = this.N;
    this.you = walker.pos;
    // Scheduled things.
    for (const e of this.events.splice(0).sort((a, b) => a.t - b.t)) {
      if (e.t <= this.time) e.fn();
      else this.events.push(e);
    }
    if (this.stations && !this.events.length && this.time > this.standAt) this.standDown();
    if (this.auto && !this.stations && !this.inbound) (this.wait -= dt), this.wait <= 0 && this.attack();
    // The air, in small steps (a big hole empties a room in a few seconds).
    this.breached = this.zone();
    const steps = Math.max(1, Math.ceil(dt / (1 / 60)));
    for (let i = 0; i < steps; i++) this.air(dt / steps);
    for (const n of this.nodes.values()) {
      n.rate += ((n.air - n.was) / Math.max(1e-4, dt) - n.rate) * Math.min(1, dt * 4);
      n.was = n.air;
    }
    this.doors(dt);
    this.dronesFrame(dt);
    this.systems();
    this.fxFrame(dt);
    this.holeFrame(dt, f, walker, mode);
    this.rooms(dt);
    this.you3(dt, walker, mode);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    this.overlayFrame();
    if ((this.boardT -= dt) <= 0) (this.boardT = 0.25), this.boardFrame(mode);
  }

  air(h) {
    const A = this.N.air;
    const k = this.N.hole.flow;
    for (const n of this.nodes.values()) n.drain = null;
    const drainTo = (n, rate, x, z, hole = null) => {
      if (!n.drain || rate > n.drain.rate) n.drain = { rate, x, z, hole };
    };
    // Holes: to space, or between two compartments.
    for (const hole of this.holes) {
      if (hole.sealed) continue;
      const a = hole.n, b = hole.to;
      const g = hole.area * k; // m³ of room a second
      if (!b) {
        const lost = a.air * (1 - Math.exp((-g * h) / a.vol));
        a.air -= lost;
        drainTo(a, lost / h / Math.max(1, a.air), hole.at.x, hole.at.z, hole);
      } else this.share(a, b, g, h, hole.at.x, hole.at.z, drainTo, hole);
    }
    // Doors and hatches, as far open as they are.
    for (const l of this.links) {
      if (l.k <= 0.02) continue;
      this.share(this.nodes.get(l.a), this.nodes.get(l.b), l.area * l.k * A.through, h, l.x, l.z, drainTo);
    }
    for (const l of this.drumLinks) this.share(this.nodes.get(l.a), this.nodes.get(l.b), l.area * A.through, h, l.x, l.z, drainTo); // the drum's open doorways
    for (const n of this.nodes.values()) if (n.c.vacuum) n.air = 0; // as good as space
    // Condition one: the crew spaces are pumped down into the tanks, and nothing is put back until it is secured.
    const K = this.N.condition, cond = this.cond;
    if (cond?.venting) {
      // `condition.drums: false` (the spin-drum carrier): the drums stay pressurised; only the fixed hull is pumped down.
      for (const n of this.nodes.values()) if (n.c.access === 'walk' && n.air > K.to && !(n.drum && K.drums === false)) n.air = Math.max(K.to, n.air - K.pump * h * (this.power ? 1 : 0.5));
      return;
    }
    // Life support tops up any compartment that is no longer open to space; the supply to a breached zone is cut. After
    // condition one, the tanks give the air back faster than the plant makes it.
    const fill = cond?.secured != null ? Math.max(A.refill, K.repress) * this.lsFactor : A.refill * this.lsFactor;
    for (const n of this.nodes.values()) {
      if (n.air >= A.nominal || this.breached.has(n)) continue;
      n.air = Math.min(A.nominal, n.air + fill * h);
    }
    // Condition one is over once every crew space that is not open to space has its air back.
    if (cond?.secured != null && [...this.nodes.values()].every((n) => n.c.access !== 'walk' || this.breached.has(n) || n.air > A.nominal - 4)) {
      this.cond = null;
      this.C.bus?.emit('condition', { on: false });
      this.C.bus?.emit('call', { id: 'repressurised' });
      this.dc?.say(null, 'The air is back: helmets may come off.', 0, 5);
    }
  }

  /** The compartments that are open to space: holed to it, or joined to one that is by holes and open doors. */
  zone() {
    const out = new Set();
    let q = [...this.holes.filter((h) => !h.sealed && !h.to).map((h) => h.n), ...[...this.nodes.values()].filter((n) => n.c.vacuum)];
    q.forEach((n) => out.add(n));
    while (q.length) {
      const next = [];
      const add = (n) => !out.has(n) && (out.add(n), next.push(n));
      for (const n of q) {
        for (const h of n.holes) if (!h.sealed && h.to) add(h.n === n ? h.to : h.n);
        for (const l of this.links) if (l.k > 0.02 && (l.a === n.c.id || l.b === n.c.id)) add(this.nodes.get(l.a === n.c.id ? l.b : l.a));
        for (const l of this.drumLinks) if (l.a === n.c.id || l.b === n.c.id) add(this.nodes.get(l.a === n.c.id ? l.b : l.a));
      }
      q = next;
    }
    return out;
  }

  /** Air flowing between two compartments through an opening of conductance `g` (m³/s), without overshooting. */
  share(a, b, g, h, x, z, drainTo, hole = null) {
    const dp = a.air - b.air;
    if (Math.abs(dp) < 1e-3) return;
    const eq = dp / (1 / a.vol + 1 / b.vol); // the amount that would even them out
    let n = dp * g * h;
    n = Math.sign(eq) * Math.min(Math.abs(n), Math.abs(eq) * 0.9);
    a.air -= n / a.vol;
    b.air += n / b.vol;
    const from = n > 0 ? a : b;
    if (from.air > 0.1) drainTo(from, Math.abs(n) / from.vol / from.air / h, x, z, hole);
  }

  doors(dt) {
    const A = this.N.air;
    const falling = (n) => n.rate < -A.falling;
    for (const l of this.links) {
      const a = this.nodes.get(l.a), b = this.nodes.get(l.b);
      if (l.hold > 0) l.hold -= dt;
      const lo = Math.min(a.air, b.air);
      // An airlock's door and hatches are worked by the lock, not by the pressure.
      if (l.airlock) l.cyc && this.airlockFrame(l, dt);
      else if (l.held || a.c.vacuum || b.c.vacuum) {
        if (l.open && !(l.hold > 0) && !l.held) l.open = false; // a door onto a vacuum you opened yourself
      }
      // At action stations every door is kept shut: one you open by hand shuts again behind you.
      else if (this.stations && l.open && !(l.hold > 0)) l.open = false, l.kind === 'door' && this.heard(l, 'servo');
      else if (l.open && !(l.hold > 0) && lo < A.doorsShut && (falling(a) || falling(b))) {
        l.open = false;
        if (l.kind === 'door') this.heard(l, 'servo');
        if (!this.closingCalled || this.time - this.closingCalled > 8) {
          this.closingCalled = this.time;
          this.dc?.say(null, 'Pressure doors closing.', 0, 3);
        }
      } else if (!l.open && !this.stations && Math.min(a.air, b.air) > A.doorsShut + 5 && Math.abs(a.air - b.air) < 3 && !falling(a) && !falling(b)) {
        l.quiet += dt;
        if (l.quiet > 4) (l.open = true), (l.quiet = 0), l.kind === 'door' && this.heard(l, 'servo');
      } else l.quiet = 0;
      const want = l.open ? 1 : 0;
      if (l.k !== want) {
        l.k = want > l.k ? Math.min(1, l.k + dt / 1.0) : Math.max(0, l.k - dt / 1.6);
        l.door?.set(l.k);
        if (l.k === 0) l.kind === 'door' && this.heard(l, 'clunk');
      }
      if (l.lampMat) l.lampMat.color.set(l.k > 0.98 ? '#2aff6a' : l.k > 0.02 ? (this.time * 4) % 1 < 0.5 ? '#ffa020' : '#3a2a10' : lo < A.unsafe ? '#ff2a1a' : '#e8e8e8');
    }
  }

  /** A door's sound, if you are on its deck and near it. */
  heard(l, kind) {
    if (!this.you || this.walkDeck !== l.deck) return;
    const d = Math.hypot(this.you.x - l.x, this.you.z - l.z);
    if (d < 25) this.sfx?.cue(kind, { vol: (1 - d / 25) * 0.8, dur: 1 });
  }

  /** The drones: one to each hole to space, out of the drone bay; they seal it after `seal` seconds a 0.1 m². */
  dronesFrame(dt) {
    if (this.repair) return; // the drones and parties of carrier-repair.mjs do it (ROADMAP phase 9 session 4)
    const D = this.N.drones;
    const bay = this.nodes.get(D.from);
    const free = this.droneCount - this.drones.filter((d) => !d.done).length;
    if (bay && free > 0) {
      const wait = this.holes.filter((h) => !h.sealed && !h.drone && (!h.to || D.inside)).sort((a, b) => (a.to ? 1 : 0) - (b.to ? 1 : 0));
      for (const h of wait.slice(0, free)) {
        const from = new THREE.Vector3((bay.b.x[0] + bay.b.x[1]) / 2, bay.b.y[0] + 1, (bay.b.z[0] + bay.b.z[1]) / 2);
        // A drum hole turns: the drone makes for where it is now, and follows it (below).
        const to = h.spin ? this.holeNow(h) : h.at.clone().addScaledVector(h.normal, h.to ? 0.5 : -1.5);
        const dist = from.distanceTo(to);
        const mesh = at(new THREE.Mesh(new THREE.OctahedronGeometry(1.4), MARK_DRONE), from.x, from.y, from.z);
        mesh.renderOrder = 7;
        this.overlay.add(mesh);
        const d = { h, from, to, mesh, t: 0, fly: dist / D.speed, work: D.seal * clamp(h.area / 0.1, 0.6, 4), done: false };
        h.drone = d;
        this.drones.push(d);
      }
    }
    for (const d of this.drones) {
      if (d.done) continue;
      d.t += dt;
      const k = Math.min(1, d.t / d.fly);
      if (d.h.spin) {
        this.holeNow(d.h, d.to); // just outside it, radially
        const k = 1 + 1.5 / Math.max(1, Math.hypot(d.to.x, d.to.y));
        d.to.x *= k;
        d.to.y *= k;
      }
      d.mesh.position.lerpVectors(d.from, d.to, k);
      if (d.h.sealed) (d.done = true), d.mesh.removeFromParent();
      else if (d.t >= d.fly + d.work) {
        this.seal(d.h, 'drone');
        d.done = true;
        d.mesh.removeFromParent();
      }
    }
    this.drones = this.drones.filter((d) => !d.done);
  }

  /** Each system's health (0 to 1), volume-weighted over its compartments. */
  sys(system) {
    let v = 0, h = 0;
    for (const n of this.nodes.values()) if (n.c.system === system) (v += n.vol), (h += n.vol * n.health);
    return v ? h / v / 100 : 1;
  }

  systems() {
    const P = this.N.power;
    const reactor = this.sys('reactor');
    this.power = reactor >= P.below && this.sys('power') >= P.below; // the reactor, and the switchboards to carry it
    const drive = clamp((this.sys('drive') - 0.2) / 0.5, 0, 1) * (this.power ? 1 : 0);
    for (const t of this.thrusters) {
      if (t.kind === 'main') t.health = drive;
      else if (t.node || t.dmg != null) {
        // Its compartment's health, and its cluster's own (carrier-damage.mjs), worked out afresh so a mend shows.
        const own = t.node ? clamp((t.node.health / 100 - 0.2) / 0.4, 0, 1) : 1;
        t.health = t.dmg != null ? Math.min(own, t.dmg) : own;
      }
    }
    this.driveFactor = drive;
    this.lsFactor = clamp(this.sys('life-support') * 1.25, 0, 1) * (this.power ? 1 : 0.5);
    const bay = this.nodes.get(this.N.drones.from);
    this.droneCount = bay && bay.health >= 40 ? this.N.drones.count : 0;
  }

  fxFrame(dt) {
    for (const e of this.fx) {
      e.t += dt;
      const k = e.t / e.life;
      if (e.kind === 'lamp') {
        // A blast's light in a room: bright at once, flickering down to nothing.
        e.light.intensity = e.base * Math.pow(Math.max(0, 1 - k), 2) * (0.75 + 0.5 * Math.random());
        if (k >= 1) e.I.lights.splice(e.I.lights.indexOf(e.light) >>> 0, 1), e.light.anchor.removeFromParent();
        continue;
      }
      e.mesh.position.lerpVectors(e.from, e.to, Math.min(1, k));
      if (k >= 1) e.mesh.removeFromParent(), e.mesh.geometry.dispose();
    }
    this.fx = this.fx.filter((e) => e.t < e.life);
  }

  /** The draft in room `id` at `p` (its frame, x and z), towards the hole or door it is losing air through: m/s, in
   *  `out`, or null if it is not losing any (damage.mjs: a fire's flames and smoke drift on it). The drums' rooms have
   *  their own frames, so none there. */
  draftAt(id, p, out) {
    const n = this.nodes.get(id), d = n?.drain;
    if (!d || n.drum) return null;
    out.set(d.x - p.x, 0, d.z - p.z);
    const len = out.length();
    if (len < 0.3) return null;
    return out.multiplyScalar(clamp(d.rate * 40, 0, 2.5) / len);
  }

  /** The holes you can see: the hot rim cooling, the mist streaming in, and patching one yourself. */
  holeFrame(dt, f, walker, mode) {
    const P = this.N.patch;
    const near = mode === 'walk' ? walker.nearestUse() : null;
    const outside = this.C.blazes?.in(this.C.frame, { clipPlanes: null, near: [1.5, 9] });
    for (const h of this.holes) {
      h.t += dt;
      // A hole to space breathes its room's air out, white, while there is any (looks only).
      if (outside && !h.sealed && !h.to && h.n.air > 3) {
        const p = this.holeNow(h, _w), out = h.spin ? _o.set(p.x, p.y, 0).normalize() : _o.copy(h.normal).negate();
        ventOut(outside, p, out, clamp(h.n.air / this.N.air.nominal, 0, 1), dt, (h.ventAcc ??= {}), clamp(Math.sqrt(h.area), 0.5, 2));
      }
      if (h.arc && this.time - h.weldT > 0.05) h.arc.light.intensity = 0; // the arc is out when you stop
      if (!h.look && h.drum && h.n.c.access === 'walk' && this.C.drums.built.has(h.drum.key)) {
        this.holeLook(h, h.n);
        if (h.sealed) this.patchLook(h);
      }
      if (!h.look) continue;
      const L = h.look;
      // The weld bead cooling from orange to grey, a run at a time.
      if (L.plate && !L.cold) {
        let hot = false;
        for (const b of L.plate.bead) {
          if (!b.visible) continue;
          const u = clamp((this.time - b.userData.t) / 25, 0, 1);
          b.material.color.lerpColors(BEAD_HOT, BEAD_COLD, u);
          hot ||= u < 1;
        }
        if (!hot && h.sealed) L.cold = true;
      }
      // Hot metal cooling: yellow-orange to a dull red, then gone.
      L.rimMat.opacity = h.sealed ? 0 : Math.max(0, 1 - h.t / 40);
      L.rimMat.color.setHSL(0.09 - Math.min(0.09, h.t / 300), 1, 0.6 - Math.min(0.35, h.t / 60));
      if (h.use && near === h.use && !h.sealed) {
        if (f.keys.has('KeyE') && this.dc?.carry.has('patch')) {
          h.patch += dt;
          this.weld(h, dt);
          if (h.patch >= P.work) {
            this.dc.carry.delete('patch');
            this.seal(h, 'you');
          }
        }
        h.use.label = h.patch > 0 ? `Welding the plate: ${Math.round((100 * h.patch) / P.work)}%` : 'Hold E: weld a plate over the hole';
        h.use.key = f.keys.has('KeyE') && h.patch > 0 ? '' : 'E';
      }
      // The mist: specks drawn from the room toward the hole, quicker as they near it.
      const room = h.room;
      const venting = !h.sealed && room.air > 3 && (h.to ? Math.abs(h.n.air - h.to.air) > 2 : true);
      L.mist.visible = venting && L.I.group.visible;
      if (!L.mist.visible) continue;
      const pos = L.mist.geometry.attributes.position;
      const b = L.b, hp = L.g.position;
      const strength = clamp(room.air / this.N.air.nominal, 0.15, 1);
      for (let i = 0; i < L.seeds.length; i++) {
        const s = L.seeds[i];
        s.k += dt * s.s * 0.6 * strength;
        if (s.k >= 1) (s.k = 0), (s.a = this.rand() * Math.PI * 2), (s.s = 0.5 + this.rand());
        const reach = 2.5 + 3 * s.s;
        const kk = s.k * s.k;
        const ox = Math.cos(s.a) * reach * (1 - kk), oz = Math.sin(s.a) * reach * (1 - kk), oy = (s.s - 1) * 1.6 * (1 - kk);
        pos.setXYZ(i, clamp(hp.x + ox + L.into.x * (1 - kk) * 1.5, b.x[0] + 0.2, b.x[1] - 0.2), clamp(hp.y + oy + L.into.y * (1 - kk) * 1.5, b.y[0] + 0.1, b.y[1] - 0.1), clamp(hp.z + oz + L.into.z * (1 - kk) * 1.5, b.z[0] + 0.2, b.z[1] - 0.2));
      }
      pos.needsUpdate = true;
    }
  }

  /** The rooms' lamps: red while they vent, a dim red on a vacuum, amber while their doors move, green when the air is
   *  back, dim on emergency power. */
  rooms(dt) {
    const A = this.N.air;
    const moving = new Set();
    for (const l of this.links) if (l.kind === 'door' && l.k > 0.02 && l.k < 0.98) moving.add(l.a), moving.add(l.b);
    for (const n of this.nodes.values()) {
      if (n.c.access !== 'walk') continue;
      if (n.air < A.unsafe) n.low = true;
      else if (n.low && n.air > A.nominal - 3) (n.low = false), (n.green = 4);
      if (n.green > 0) n.green -= dt;
      const venting = n.rate < -A.falling * 2 || n.holes.some((h) => !h.sealed && n.air > 3);
      const mode = n.c.vacuum ? null : venting ? 'red' : n.air < 20 ? 'vacuum' : moving.has(n.c.id) ? 'amber' : n.green > 0 ? 'green' : !this.power ? 'dim' : null;
      if (mode !== n.mode) {
        n.mode = mode;
        this.alarm(n, mode);
      }
    }
  }

  /** You: the wind toward a hole, the air you breathe, blacking out and being pulled clear. */
  you3(dt, walker, mode) {
    const A = this.N.air;
    const deck = walker.interior?.deck?.id;
    this.walkDeck = mode === 'walk' ? deck : null;
    const I = walker.interior, inDrum = I?.half != null; // a drum segment (drum.mjs): its room or ring
    const room = mode !== 'walk' ? null : inDrum ? this.C.drumRoomAt(I, walker.pos.x, walker.pos.z) : roomAt(this.C, deck, walker.pos.x, walker.pos.z);
    const n = room ? this.nodes.get(room.id) : null;
    this.here = n;
    if (n?.drain && !this.rescuing) {
      // The wind: up to `wind` m/s toward where the air is going, as strong as it is going fast.
      // In a drum the hole is in its segment's frame: along the ring, as many segments round as it is from yours.
      const dh = inDrum ? n.drain.hole?.drum : null, S = this.L.drum?.sides;
      const wrap = dh ? ((((dh.seg - I.seg) % S) + S + S / 2) % S) - S / 2 : 0;
      const tx = dh ? dh.at.x + wrap * 2 * dh.hw : n.drain.x, tz = dh ? dh.at.z : n.drain.z;
      const dx = tx - walker.pos.x, dz = tz - walker.pos.z;
      const d = Math.hypot(dx, dz);
      const v = Math.min(A.wind, n.drain.rate * 60) * clamp(n.air / A.nominal, 0, 1);
      if (d > 0.6 && v > 0.05) {
        walker.slide((dx / d) * v * dt, 0);
        walker.slide(0, (dz / d) * v * dt);
      }
    }
    // Your suit: the helmet closes on thin air (or while the ship vents) and opens on good air; closed, you breathe the
    // suit's bottles, not the room's air.
    const amb = n ? n.air : A.nominal;
    const U = this.N.suit;
    if (this.suit) {
      const kept = n?.drum && this.N.condition?.drums === false; // a drum kept pressurised: helmets open, as the sick bay's
      const want = amb < A.unsafe + 15 || (!!this.cond?.venting && !kept) || (n?.rate ?? 0) < -A.falling * 3;
      if (want !== this.helmet && (want || amb > A.nominal - 6)) {
        this.helmet = want;
        this.sfx?.cue(want ? 'servo' : 'hiss', { dur: 0.6, vol: 0.4 });
      }
      if (this.helmet) {
        const was = this.suitAir;
        this.suitAir = Math.max(0, this.suitAir - dt);
        if (U && was > U.low && this.suitAir <= U.low) this.dc?.say(null, 'Suit air low. Fresh bottles at a SUIT AIR locker.', 0, 6);
      }
    } else this.helmet = false;
    const sealed = this.helmet && this.suitAir > 0;
    // Breathing: below `faint` the clock runs to blacking out; with air again it runs back.
    const p = sealed ? A.nominal : amb;
    if (p < A.faint) this.hypoxia += dt * (1 + (A.faint - p) / A.faint);
    else this.hypoxia = Math.max(0, this.hypoxia - dt * 0.5);
    if (this.hypoxia >= A.blackout && !this.rescuing) this.rescue(n);
    if (this.veil) {
      const k = clamp(this.hypoxia / A.blackout, 0, 1);
      this.veil.style.opacity = k ? (0.35 + 0.65 * k).toFixed(3) : '0';
    }
    if (this.gauge) {
      const show = mode === 'walk' && (amb < A.nominal - 5 || this.helmet || (!!this.cond && !this.suit));
      this.gauge.hidden = !show;
      if (show) {
        const trend = n && n.rate < -A.falling ? ' · falling' : n && n.rate > A.falling ? ' · rising' : '';
        const word = amb < A.faint ? (sealed ? 'vacuum' : 'NO AIR: get out') : amb < A.unsafe ? 'thin air' : 'air';
        const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
        let html = `<b>${Math.round(amb)} kPa</b> ${word}${trend}`;
        if (this.helmet) html = `<b>SUIT ${mmss(this.suitAir)}</b> helmet closed · amb ${Math.round(amb)} kPa${trend}`;
        else if (this.cond && !this.suit) html += ' · <b>no suit: change at the lift</b>';
        if (html !== this.gaugeHtml) (this.gauge.innerHTML = html), (this.gaugeHtml = html);
        this.gauge.classList.toggle('bad', (p < A.unsafe) || (this.helmet && this.suitAir < (U?.low ?? 240)) || (!!this.cond && !this.suit));
      }
    }
    if (this.helmetEl) this.helmetEl.hidden = !(mode === 'walk' && this.helmet);
  }

  /** You blacked out: a damage control party carries you to the nearest room with good air, or to `want` (a room id:
   *  hurt, to the medical bay, weightless.mjs) if its air is good. */
  rescue(n, want = null) {
    this.rescuing = true;
    const A = this.N.air;
    // Breadth-first through every way between rooms, doors open or not (they carry you through).
    const ways = portals(this.C);
    // In a drum: from a room to its ring, from a ring to its rooms, the other deck's ring (the ladders) and the spine
    // (the lifts). A ring is gone through, not carried to: they take you into a room off it.
    const C = this.C, rings = [...C.rooms.values()].filter((c) => c.drum && c.seg == null);
    const drumWays = (id) => {
      const c = C.rooms.get(id);
      if (id === 'spine') return rings.map((r) => ({ to: r.id }));
      if (!c?.drum) return [];
      if (c.seg != null) return [{ to: `ring-${c.half}-${c.ring}` }];
      // The rooms off it nearest round the ring first (from the segment you fell in), so they carry you next door.
      const S = this.L.drum.sides, from = n?.c.seg ?? 0, far = (r) => Math.min((r.seg - from + S) % S, (from - r.seg + S) % S);
      const off = [...C.rooms.values()].filter((r) => r.drum && r.seg != null && r.deck === c.deck).sort((a, b) => far(a) - far(b));
      return [...off, ...rings.filter((r) => r.half === c.half && r !== c), C.rooms.get('spine')].filter(Boolean).map((r) => ({ to: r.id }));
    };
    const seen = new Set([n?.c.id]);
    let q = [n?.c.id], to = want && this.airOf(want) > A.unsafe + 10 ? want : null;
    while (q.length && !to) {
      const next = [];
      for (const id of q) for (const p of [...(ways.get(id) ?? []), ...drumWays(id)]) {
        if (seen.has(p.to)) continue;
        seen.add(p.to);
        if (this.airOf(p.to) > A.unsafe + 10 && C.rooms.get(p.to)?.seg !== null) {
          to = p.to;
          break;
        }
        next.push(p.to);
      }
      q = next;
    }
    to ??= 'damage-control';
    if (this.cond) {
      // At condition one there is nowhere with air to take you: they get a suit on you where you lie.
      this.suit = true;
      this.helmet = true;
      this.suitAir = this.N.suit?.air ?? 1800;
      if (!this.suit) this.dc?.say(null, 'You blacked out. A damage control party found you and got a suit on you.', 0, 7);
      else this.dc?.say(null, 'You blacked out. A damage control party found you, shut your visor and changed your bottles.', 0, 7);
      this.hooks.rescue?.(n?.c ?? this.C.rooms.get(to), () => {
        this.hypoxia = 0;
        this.rescuing = false;
      });
      return;
    }
    const t = this.C.rooms.get(to), spare = t.drum && /^spare/i.test(t.name); // a drum's unnamed rooms are numbered spares
    const place = spare ? `an empty room off the ring corridor, segment ${t.seg}` : `the ${t.name.toLowerCase()}`;
    this.dc?.say(null, `You blacked out. A damage control party dragged you to ${place}.`, 0, 7);
    this.hooks.rescue?.(this.C.rooms.get(to), () => {
      this.hypoxia = 0;
      this.rescuing = false;
    });
  }

  overlayFrame() {
    if (!this.C.overlay.visible) return;
    const A = this.N.air;
    const blink = (this.time * 2.5) % 1 < 0.6;
    for (const h of this.holes) if (h.spin) this.holeNow(h, h.mark.position);
    for (const n of this.nodes.values()) {
      const venting = n.holes.some((h) => !h.sealed);
      if (!n.tint) continue; // a drum node: the cutaway shows the drum's own blocks
      const m = n.tint.material;
      let show = true;
      if (venting) m.color.set('#ff2a1a'), (m.opacity = blink ? 0.55 : 0.25);
      else if (n.air < A.unsafe) m.color.set('#2a4aff'), (m.opacity = 0.45);
      else if (n.health < 60) m.color.set('#ff9a2a'), (m.opacity = 0.2 + 0.3 * (1 - n.health / 60));
      else show = false;
      n.tint.visible = show;
    }
  }

  /** The ship status board, in the ship view and on the map (a drawer there: screen.mjs, I): the systems, the drones,
   *  the breaches, the rooms without air. */
  boardFrame(mode) {
    if (!this.board) return;
    this.board.hidden = (mode !== 'cutaway' && mode !== 'space') || !document.body.classList.contains('d-status');
    if (this.board.hidden) return;
    const pc = (v) => `${Math.round(v * 100)}%`;
    const cls = (v) => (v >= 0.75 ? 'ok' : v >= 0.4 ? 'warn' : 'bad');
    const rcs = this.thrusters.filter((t) => t.kind === 'rcs');
    const rcsOk = rcs.length ? rcs.reduce((s, t) => s + (t.health ?? 1), 0) / rcs.length : 1;
    const rows = [
      ['Reactor', this.sys('reactor'), this.power ? '' : 'emergency power'],
      ['Power distribution', this.sys('power'), ''],
      ['Main drive', this.driveFactor ?? 1, ''],
      ['Manoeuvring', rcsOk, ''],
      ['Life support', this.sys('life-support'), ''],
      ['Sensors', this.sys('sensors'), ''],
      ...(this.status?.() ?? [])
    ];
    const open = this.holes.filter((h) => !h.sealed).length, shut = this.holes.length - open;
    const busy = this.drones.length;
    const thin = [...this.nodes.values()].filter((n) => n.c.access === 'walk' && n.air < this.N.air.unsafe).map((n) => n.c.name);
    const cond = this.cond ? (this.cond.venting ? ' · <span class="bad">condition one: vented</span>' : this.cond.secured != null ? ' · <span class="warn">repressurising</span>' : ' · <span class="bad">condition one</span>') : '';
    let html = `<div class="s-head">Ship's status${this.stations ? ' · <span class="bad">action stations</span>' : ''}${cond}</div><div class="s-grid">${rows.map(([k, v, note]) => `<span>${k}</span><b class="${cls(v)}">${pc(v)}${note ? ` <i>${note}</i>` : ''}</b>`).join('')}
      <span>Repair drones</span><b class="${this.droneCount ? 'ok' : 'bad'}">${busy} out of ${this.droneCount}</b>
      <span>Hull breaches</span><b class="${open ? 'bad' : 'ok'}">${open} open${shut ? `, ${shut} sealed` : ''}</b></div>`;
    if (thin.length) html += `<div class="s-thin">No air: ${thin.join(', ')}</div>`;
    if (html !== this.boardHtml) (this.board.innerHTML = html), (this.boardHtml = html);
  }

  /** Damage control finished a job in a room: some of its health comes back. */
  mended(roomId, amount = this.N.jobs.mends) {
    const n = this.nodes.get(roomId);
    if (n) n.health = Math.min(100, n.health + amount);
  }
}
