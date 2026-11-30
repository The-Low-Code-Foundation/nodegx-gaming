// The fleet on the space map (design/COMMAND.md phase 4): every ship in the patch of space, cheaply, and the orders
// they fly. "One world, one ship in detail": the ship you are aboard (this page's) is the only one built in full; the
// rest are a cheap model here, a place, a velocity, a nose, a hull, magazines and propellant, flown by the sums in
// flightplan.mjs. The fighter you fly is the one exception, and only while you fly her: going into her pilot hands
// her from the cheap model to the real one (fighter.mjs, `board`), and Tab out of her hands her back (`swapOut`), so
// she carries on with her flight's orders.
//
// Units, as the map shows them:
//
// - **The carrier** (`kind: 'carrier'`): this page's ship. She moves only by a plan her helm flies: a move order is a
//   `goto` for the crew pilot at her helm (pilot.mjs, made the first time it is wanted, flying without the cutter
//   commander's calls), a hold is its `hold … until told`. Her weapons state is fire control's (firecontrol.mjs:
//   HOLD, TIGHT, FREE, or back to its own logic, AUTO).
// - **Flights** (`kind: 'flight'`): her fighters in flights of three, Red and Gold from the port bay and Blue and Green
//   from the starboard (the 314 m carrier's six were Red and Blue only). A flight's lead flies the plan, her wingmen hold their slots off her (a cheap formation: their place
//   and velocity are hers, offset). Launch runs each one up off her pad and out down the lane as the real launch does
//   (lift, then the run at `fighter.launch.accel` to `clear`); recover flies each to her side's landing gate and in
//   along a path to her pad, where she is refuelled and rearmed.
// - **Cutters** (`kind: 'cutter'`): the carried ships in the hangar's berths (berths.mjs), a flight of one each.
//   Launch is the cradle's push out of the door; recover is to the gate off her door, then in onto the cradle.
// - **Frigates** (`kind: 'frigate'`): the Heron and the Shrike at her moorings (moorings.mjs), a flight of one each.
//   Launch is casting off: her lines let go and she slides out along the mooring's `out` on her jets to `clear`, then
//   the Heron puts her pods out and spins them up (fittings.mjs). Recover is to the point off her mooring, the pods
//   stowed first (spun down, levelled and run in: she waits for it), then in alongside, where her lines take her.
// - **A frigate's fighter** (`kind: 'flight'`, `rider: true`, a flight of one; rider.mjs): one of the carrier's
//   fighters in a bay under each frigate's belly (design/PLAYABLE.md, "The frigates' fighters"). Launch opens the clamps
//   and drops her `drop` metres on her jets, then she is out with her frigate's velocity; recover flies her to the
//   point under the bay and up into it. In the bay her frigate refuels her and reloads her guns; her missiles and her
//   hull are made good only while the frigate lies at her mooring (the carrier's deck crew). Her pilot is a frigate's
//   post: there is no going into her from the map yet.
// - **Foes** (`kind: 'foe'`): the raider and its bandits (weapons/), and torpedoes and missiles in flight. Read, never
//   flown: their velocity is measured from frame to frame.
//
// Orders (a plan of steps, done in turn, like the first game's orders.mjs): `move` (a point), `attack` (a foe),
// `escort` (one of ours), `launch`, `recover`, `hold`, and for a flight of bombers `strike` (a foe and one of its aim
// points, src/core/aims.mjs: out to `stand` of it, the nose held on the part until the Mattocks lock, as many off the
// rails as the part needs, then home; design/PLAYABLE.md, "The Skua"). A craft still on her pad that is given a move, an attack or an
// escort is launched first. Each unit has a weapons state, HOLD, TIGHT (only at what it was told to attack) or FREE.
//
// Fighting, cheaply: a craft out with its weapons not held fires bursts at a foe in its gun's reach (`GUNS`), the hits
// rolled on this file's own seeded numbers and put on the foe through the weapons' own `foeHit`, so a raider or a bandit
// dies the way it always does. Each foe fires back once a second at the nearest cheap craft in its reach (the raider's
// turrets, laid for a ship, hit a fighter a third as often). The real fighter is the weapons' own business
// (weapons/fighter-guns.mjs, bandits.mjs `wantsYou`).
//
// Jet gas and the tankers (tankers.mjs): a cheap fighter keeps her jets' gas (`gas`) beside her drive's propellant
// (`prop`), calls bingo at a third, and goes to a tanker or home; the hangar's two tankers are units (`kind: 'tanker'`)
// that escort a flight or formation and fill it from their load.
//
// Nothing here runs until an order is given, so the scripted checks (tools/carrier-check.mjs) do not move.

import * as THREE from 'three';
import { Mover, PHASE_NAME, clockOf } from './flightplan.mjs';
import { foldWings } from '../ships.mjs';
import { setGear } from './fighter-model.mjs';
import { thrustersFromLayout, updatePlumes } from './newton.mjs';
import { goAboard, setEva, setPrize } from '../core/voyage.mjs';
import { fetchJson } from '../core/ship.mjs';
import { keepOut, route } from './pilot.mjs';
import { Tankers } from './tankers.mjs';
import { padSpec } from './craft.mjs';
import { chase, dogfight, turnTo, hitChance, underGun, THREAT } from './tactics.mjs';

export const WEAPONS = { hold: 'HOLD', tight: 'TIGHT', free: 'FREE', auto: 'AUTO' };
export const WEAPONS_WHY = {
  hold: 'not a shot',
  tight: 'at what it was told to attack, and at anything shooting at us',
  free: 'at any foe in reach',
  auto: 'fire control follows the raid by itself'
};
export const MOVES = { move: 'Move', attack: 'Attack', escort: 'Escort', launch: 'Launch', recover: 'Recover', hold: 'Hold', salvage: 'Salvage', strike: 'Strike' };
/** The flights, in the order a side's pads are dealt to them: three pads each, forward first (a side's first three to
 *  its first flight). Six fighters made Red and Blue; the twelve of the bigger carrier (COMMAND.md phase 5) add Gold
 *  (port) and Green (starboard), aft of them. */
const FLIGHTS = [
  { id: 'red', name: 'Red', side: 'port', colour: '#ff8a7a' },
  { id: 'blue', name: 'Blue', side: 'starboard', colour: '#8ac4ff' },
  { id: 'gold', name: 'Gold', side: 'port', colour: '#ffd36a' },
  { id: 'green', name: 'Green', side: 'starboard', colour: '#8ee08a' }
];
const FLIGHT_SIZE = 3;
/** Wingmen's slots off the lead, in her frame (x to starboard, z aft), metres. */
const SLOTS = [[0, 0, 0], [-90, 10, 70], [90, -10, 70], [-180, 20, 140], [180, -20, 140]];
/** Cheap guns: reach (m), rounds a second while firing, damage a hit, how often a burst is rolled (s). */
export const GUNS = {
  fighter: { range: 1800, rate: 4.5, dmg: 3, every: 0.5, base: 0.65, speed: 1100, cone: 0.06, fixed: true }, // her chin guns: along her nose only
  skua: { range: 1800, rate: 5.5, dmg: 2.2, every: 0.5, base: 0.5 }, // her gunner's twin cannon (tools/skua.mjs `turret.gun`), aft only, rolled as any

  cutter: { range: 4200, rate: 1.2, dmg: 30, every: 1, base: 0.45 }, // her turret's reach and shell (cutter weapons.json `gun`)
  frigate: { range: 5000, rate: 1.2, dmg: 45, every: 1, base: 0.45 }, // a turret's (heron/shrike weapons.json `gun`); × her turrets
  bandit: { range: 1800, rate: 4, dmg: 3, every: 1, base: 0.3 },
  raider: { range: 4000, rate: 2, dmg: 8, every: 1, base: 0.3 }
};
const LIFT_T = 1.6; // seconds off the pad (fighter.mjs)
const REARM = 25; // seconds on the pad to refuel and rearm a cheap fighter (a Skua: her layout's `rearm.cheap`)
/** A bomber flight's strike: the share of the Mattock's reach it stands off the part at, the most m/s it may be
 *  opening on her and still fire, seconds between releases, and how many more than the part's hits to have in the air
 *  at once (her point defence takes one dart at a time: a lone Mattock seldom gets through, a salvo does). */
const STRIKE = { stand: 0.8, opening: 40, gap: 1.2, spare: 2 };
/** Fighting (tactics.mjs, design/TACTICS.md): how far round her a unit looks for the next foe once hers is down
 *  (`next`), how near a foe must come before a unit with nothing to do takes it on by itself (`idle`; a flight on a
 *  move only for one this close, `moving`; an escort for one this near what she escorts, `escort`), and a gunship's
 *  station off her target as a share of her gun's reach (`stand`). A Kiln ship with guns on her bow (a Cleaver's
 *  spinal, the Crucible's turrets) is taken from her quarter, out of their arc (`quarter`: the share aft). */
const ENGAGE = { next: { flight: 9000, ship: 12000 }, idle: { flight: 7000, ship: 1500 }, moving: 3000, escort: 8000, stand: 0.7, quarter: 0.75, every: 1 };
/** Wingmen: how fast the slots turn to a new course (rad/s), each one's beat behind the lead's turn (s), and how hard
 *  they may push to keep their slot (× the drive). */
const WING = { turn: 0.25, beat: 0.45, push: 1.25, gain: 0.25, far: 160 };
/** Kiln and raid states that are no longer a threat (no drive, broken, gone home): an attack on one is done. */
const SPENT = new Set(['adrift', 'broken', 'taken', 'racked', 'jumped', 'destroyed', 'gone', 'home']);
const PUSH = 2.2; // m/s the cradle's arms reach (berth.mjs)
const SLIP = 3; // m/s a frigate slides out off her mooring, and in to it
const NEAR = { range: 900, speed: 20, ramp: 0.2 }; // a cutter near the carrier: 20 m/s inside 900 m, +0.2 m/s a metre past it
const STAGGER = 2.5; // seconds between launches in a flight
// The time you spent aboard another ship, flown through by the rest of the fleet as her page loads again (`catchUp`):
// in steps of `step` game seconds, at most `max` of them.
const CATCH_UP = { step: 0.25, max: 600 };
/** A frigate's fighter (rider.mjs): seconds for the clamps to open, seconds of the drop, m/s ahead she leaves with,
 *  metres under the drop's end she comes home to. */
const BAY = { open: 0.8, drop: 5, away: 3, gate: 30 };
// Formations (design/PLAYABLE.md, "Formations"): ships moved together form up round a point, facing the way they go,
// fly there as one at the slowest one's pace and stop there together, as Homeworld's do. `gap` metres between two
// ships' room (`formRoom`); `wait` seconds the formation waits for its stragglers before it goes without them (they
// catch up), and `slowWait` for the one whose pace it keeps (she never could); a ship within `lock` metres of her slot
// and under `lockV` m/s off its speed is in it (held there from then on); `clear` metres the form-up point keeps off the
// carrier's hull, and `astern` metres behind her a formation sent with her stops.
const FORM = { gap: 140, wait: 90, slowWait: 360, lock: 30, lockV: 3, clear: 300, astern: 300 };
export const FORM_SHAPES = ['wedge', 'abreast', 'column'];
export const FORM_NAME = { wedge: 'a wedge', abreast: 'line abreast', column: 'column' };
/** How much room a unit takes in a formation either side of her place, metres: a flight's wingmen fly up to 90 m off
 *  their lead (`SLOTS`), a frigate's pods turn 40 m out. */
const formRoom = (g) => (g.kind === 'frigate' ? 70 : g.kind === 'cutter' ? 30 : g.rider ? 15 : 110);
const smooth = (k) => k * k * (3 - 2 * k);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();

/** A fighter's drive and jets for the map to light as it flies her (`drives`), as a cutter's are: her layout's
 *  thrusters (fighter.json, the ones the real flight model pushes with), each a bare point on her model (`plume`) where
 *  the exhaust (gas.mjs) and the jets' puffs (puff.mjs) come from. No meshes: her model has its own nozzles, and
 *  nothing is added that a ray or a collider could meet. Built once for each model and kept on it. Before this the map
 *  slid her about with nothing alight (Richard, 28 November 2026: "magic sliding, no drive, no puffers"). */
function fighterJets(mesh, F) {
  if (!F?.thrusters) return null;
  if (mesh.userData.mapJets) return mesh.userData.mapJets;
  const thr = thrustersFromLayout(F, { s: 0.2 });
  const up = new THREE.Vector3(0, 1, 0);
  for (const t of thr) {
    const o = new THREE.Object3D();
    o.name = 'map-jet';
    o.quaternion.setFromUnitVectors(up, t.dir);
    o.position.copy(t.at);
    if (t.kind === 'main') o.position.z += t.r * 1.8, (o.visible = false);
    mesh.add(o);
    t.plume = o;
  }
  return (mesh.userData.mapJets = thr);
}
const ZERO = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const km = (d) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(d < 10000 ? 1 : 0)} km`);

/** The attitude with the nose (-z) along `dir`, head up. */
export function noseQuat(dir, out = new THREE.Quaternion()) {
  const up = Math.abs(dir.y) > 0.97 * dir.length() ? _c.set(0, 0, 1) : UP;
  return out.setFromRotationMatrix(_m.lookAt(ZERO, dir, up));
}

const mulberry = (a) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** One fighter or cutter: what the cheap model keeps of her. */
class Craft {
  constructor(o) {
    Object.assign(this, { state: 'parked', s: null, t: 0, gunT: 0, real: false, ready: true, rearmT: 0, lostT: 0 }, o);
    this.hull = this.hullMax;
    this.ammo = this.ammoMax;
    this.prop = 1; // her drive's propellant, a share of her tank
    this.gas = 1; // her jets' gas (tankers.mjs `burn`)
    this.v = new THREE.Vector3();
  }

  get out() {
    return this.state === 'out';
  }

  /** Where she is (world). */
  pos(out = new THREE.Vector3()) {
    if (this.state === 'out' && this.s && !this.real) return out.copy(this.s.p);
    return this.mesh.getWorldPosition(out);
  }

  /** Where she is to the eye: a cutter's middle (her centre of mass, `berth.P.obj`), not her layout's origin, which
   *  is what she is flown by; the space map draws her name and brackets here. */
  mid(out = new THREE.Vector3()) {
    return this.berth?.P?.obj ? this.berth.P.obj.getWorldPosition(out) : this.pos(out);
  }
}

/** A flight of fighters, or a cutter (a flight of one): what takes the orders. */
class Group {
  constructor(o) {
    Object.assign(this, { plan: [], weapons: 'tight', holdAt: null, began: 0, note: '' }, o);
  }

  get lead() {
    return this.crafts.find((c) => c.out && c.real) ?? this.crafts.find((c) => c.out) ?? null;
  }

  get step() {
    return this.plan[0] ?? null;
  }
}

/** A point in ship `G`'s frame (three numbers) as a world point. */
const C_toWorld = (G, at) => (G.C.obj.updateMatrixWorld(true), G.C.frame.localToWorld(new THREE.Vector3(...at)));

export class Fleet {
  /** `G` the game in hand (main.mjs): `C`, `L`, `body`, `guns`, `doors`, `fighter`, `berths`, `helmSight`, `crewPilot()`,
   *  `say(text)`. `people`: the people loaded (content/people/), for a cutter crew's names. */
  constructor(G, { people = new Map() } = {}) {
    this.G = G;
    this.people = people;
    this.rand = mulberry(4242); // its own numbers: the weapons' dice are left as they were
    this.groups = [];
    this.byId = new Map();
    this.time = 0;
    this.vel = new WeakMap(); // a foe's last place, for its velocity
    this.acc = new WeakMap(); // a foe's velocity a moment ago, for its acceleration (`track`)
    this.yours = null; // the craft you were in when you left her to the map (`swapOut`), to go back into
    this.bayMine = false; // the fleet opened the bay doors (and shuts them when it is done)
    this.log = [];
    this.forms = new Map(); // id → formation (`formUp`): ships moved together, flying as one
    this.formN = 0;
    this.carrier = { id: 'carrier', kind: 'carrier', name: G.L.name ?? 'Carrier', plan: [], weapons: 'auto' };
    this.makeFlights();
    this.makeCutters();
    this.makeFrigates();
    for (const g of this.riders ?? []) this.add(g); // after every frigate, so the map's keys stay theirs
    this.tankers = new Tankers(this, { Group, Craft }); // the hangar's two tankers, units of their own, last
    for (const g of this.tankers.groups) this.add(g);
  }

  // --- what there is -------------------------------------------------------------------------------------------------

  makeFlights() {
    const { C, L } = this.G;
    if (!C.fighters?.length || !L.fighter) return;
    const F = L.fighter, aMain = F.thrusters.main[0].force / F.mass;
    const spec = { aMain, thr: 1, alpha: 1.2, slack: 0.5, aJets: 6, vMax: 450, vJets: 30, hop: 200, tol: 25, short: 60, tauP: 2 };
    const dealt = {};
    for (const f of FLIGHTS) {
      const k0 = (dealt[f.side] = (dealt[f.side] ?? -FLIGHT_SIZE) + FLIGHT_SIZE);
      const pads = L.fighters.map((p, i) => (p.side === f.side ? i : -1)).filter((i) => i >= 0 && C.fighters[i]).slice(k0, k0 + FLIGHT_SIZE);
      if (!pads.length) continue;
      // A flight whose pads all hold Skuas (craft.mjs `padSpec`) is a flight of bombers: her own drive, hull, turret
      // rounds and Mattocks (tools/skua.mjs), and the Strike order.
      const S = padSpec(L, pads[0]), bombers = S !== F && pads.every((i) => padSpec(L, i) === S);
      const gs = bombers ? { ...spec, aMain: S.thrusters.main[0].force / S.mass, alpha: 0.7, vMax: 380 } : spec;
      const g = new Group({ id: f.id, kind: 'flight', name: `${f.name} ${bombers ? 'bombers' : 'flight'}`, short: f.name, side: f.side, colour: f.colour, mover: new Mover(gs), spec: gs, crafts: [], bombers });
      pads.forEach((pad, k) => {
        const mesh = C.fighters[pad];
        const hull = this.G.L.weapons?.fighter?.hull ?? 100;
        g.crafts.push(new Craft({
          id: `${f.id}-${k + 1}`, kind: 'fighter', name: `${f.name} ${k + 1}`, group: g, pad, slot: k, mesh,
          home: { parent: mesh.parent, pos: mesh.position.clone(), quat: mesh.quaternion.clone() }, thr: fighterJets(mesh, bombers ? S : F),
          outward: f.side === 'port' ? -1 : 1, hullMax: bombers ? hull * (S.damage?.hull ?? 1) : hull, ammoMax: bombers ? S.turret.gun.rounds : this.G.L.weapons?.fighter?.rounds ?? 600,
          missiles: bombers ? 0 : this.G.L.weapons?.missile?.rail ?? 2, bomber: bombers
        }));
      });
      this.add(g);
    }
  }

  makeCutters() {
    const B = this.G.berths;
    if (!B?.ships?.length) return;
    B.ships.forEach((b, k) => {
      const SL = b.P.L;
      const mains = thrustersFromLayout(SL).filter((t) => t.kind === 'main');
      const aMain = mains.reduce((a, t) => a + t.force, 0) / (SL.mass || 4e5) || 10;
      // `hop` 200: past that she uses her drive (the map showed her sliding on the jets for 380 m); `face`: on the
      // jets she turns to face the way she goes.
      const spec = { aMain, thr: 0.75, alpha: 0.15, slack: 2, aJets: 1.5, vMax: 220, vJets: 12, hop: 200, tol: 8, short: 40, tauP: 3, face: true };
      const name = `${SL.name ?? 'Cutter'} ${k + 1}`;
      const g = new Group({ id: `cutter-${b.spec.id}`, kind: 'cutter', name, short: name, side: b.spec.side, colour: '#9fe0b0', mover: new Mover(spec), spec, crafts: [], berth: b });
      g.crafts.push(new Craft({
        id: g.id, kind: 'cutter', name, group: g, berth: b, spec: b.spec, mesh: b.group, slot: 0,
        home: { parent: b.group.parent, pos: b.group.position.clone(), quat: b.group.quaternion.clone() },
        thr: b.thr ?? null, outward: b.spec.out ?? (b.spec.side === 'port' ? -1 : 1), hullMax: 400, ammoMax: (SL.weapons?.gun?.stock ?? 160) * (SL.weapons?.turrets?.length ?? 1), missiles: SL.weapons?.tubes?.length ?? 4
      }));
      this.add(g);
    });
  }

  /** The frigates at her moorings (moorings.mjs): a flight of one each. */
  makeFrigates() {
    const M = this.G.moorings;
    if (!M?.ships?.length) return;
    for (const m of M.ships) {
      const SL = m.P.L, spec = m.spec;
      const mains = thrustersFromLayout(SL).filter((t) => t.kind === 'main');
      const aMain = mains.reduce((a, t) => a + t.force, 0) / (SL.mass || 3e6) || 4;
      // Heavier than a cutter: slower to turn and on the jets, the same cruise.
      const flight = { aMain, thr: 0.75, alpha: 0.05, slack: 3, aJets: 0.5, vMax: 200, vJets: 10, hop: 300, tol: 10, short: 60, tauP: 4, face: true };
      const name = SL.name ?? 'Frigate';
      const out = spec.out ?? (spec.side === 'w' ? -1 : 1);
      const at = new THREE.Vector3(...spec.at);
      // Where the fleet's launch and gate sums want her: `clear` (how far out from the centreline she is free of the
      // mooring), `side` for the map, `out`.
      const fs = { ...spec, out, clear: out * (Math.abs(at.x) + (SL.envelope?.size?.[0] ?? 16) / 2 + 30), side: out < 0 ? 'port' : 'starboard', mooring: true };
      const g = new Group({ id: `frigate-${spec.ship}`, kind: 'frigate', name, short: name, side: fs.side, colour: '#c9a6ff', mover: new Mover(flight), spec: flight, crafts: [], berth: m, mooring: spec.id });
      const W = SL.weapons ?? {};
      g.crafts.push(new Craft({
        id: g.id, kind: 'frigate', name, group: g, berth: m, spec: fs, mesh: m.group, slot: 0,
        home: { parent: m.group.parent, pos: m.group.position.clone(), quat: m.group.quaternion.clone() },
        thr: m.thr ?? null, outward: out, hullMax: 900, turrets: W.turrets?.length ?? 1,
        ammoMax: (W.gun?.stock ?? 300) * (W.turrets?.length ?? 1), missiles: W.tubes?.length ?? 0
      }));
      this.add(g);
      if (m.rider) this.makeRider(g, m);
    }
  }

  /** A frigate's fighter (rider.mjs): a flight of one, `rider`, whose `mother` is the frigate's group (her `carries`). */
  makeRider(fg, m) {
    const L = this.G.L, F = L.fighter;
    const aMain = F ? F.thrusters.main[0].force / F.mass : 40;
    const spec = { aMain, thr: 1, alpha: 1.2, slack: 0.5, aJets: 6, vMax: 450, vJets: 30, hop: 200, tol: 25, short: 60, tauP: 2 };
    const R = m.rider, w = R.obj, name = `${fg.name}'s fighter`;
    const g = new Group({ id: `rider-${m.spec.ship}`, kind: 'flight', rider: true, mother: fg, name, short: `${fg.short}'s fighter`, side: fg.side, colour: '#e6d2ff', mover: new Mover(spec), spec, crafts: [] });
    g.crafts.push(new Craft({
      id: g.id, kind: 'fighter', bay: R, name, group: g, slot: 0, mesh: w,
      home: { parent: w.parent, pos: w.position.clone(), quat: w.quaternion.clone() }, thr: fighterJets(w, F),
      outward: fg.crafts[0]?.outward ?? 1, hullMax: L.weapons?.fighter?.hull ?? 100, ammoMax: L.weapons?.fighter?.rounds ?? 600,
      missiles: L.weapons?.missile?.rail ?? 2
    }));
    g.crafts[0].missilesMax = g.crafts[0].missiles;
    fg.carries = g;
    (this.riders ??= []).push(g);
  }

  /** A rider's frigate (her craft), and whether it can take her or let her go now: lying at her mooring, or out and
   *  not casting off or coming alongside. */
  motherOf(c) {
    return c.group.mother?.crafts[0] ?? null;
  }

  motherSteady(c) {
    const m = this.motherOf(c);
    return !!m && (m.state === 'parked' || m.state === 'out');
  }

  /** The velocity of the frame a rider's bay moves with: her frigate's, out; the carrier's, moored. */
  motherVel(c) {
    const m = this.motherOf(c);
    return m?.state === 'out' && m.s ? m.s.v : this.G.body.vel;
  }

  /** A frigate's pods (fittings.mjs): out while she is out and not coming home, in to moor. */
  pods(c) {
    const F = c.berth?.P?.fittings;
    if (!F) return true;
    F.goal.pods = c.state === 'out' && c.group.step?.move !== 'recover';
    return F.podsIn();
  }

  add(g) {
    this.groups.push(g);
    this.byId.set(g.id, g);
  }

  /** Ours, for the map: the carrier, then each flight and cutter. */
  units() {
    return [this.carrier, ...this.groups];
  }

  unit(id) {
    return id === 'carrier' ? this.carrier : this.byId.get(id) ?? null;
  }

  craft(id) {
    for (const g of this.groups) for (const c of g.crafts) if (c.id === id) return c;
    return null;
  }

  /** The enemy, now: { ref, id, kind ('raider' | 'bandit' | 'torpedo' | 'missile'), name, p, v, hull (0–1) }. */
  foes() {
    const g = this.G.guns, out = [];
    const R = g.raider;
    if (R && !R.gone && !R.dead && !R.target) out.push({ ref: R, id: 'raider', kind: 'raider', name: R.label ?? 'Raider', p: R.obj.position, v: this.velOf(R, R.obj.position), hull: Math.max(0, R.hull / (R.K?.hull ?? 940)), known: !!R.known || /RAIDER|ROOK/i.test(R.label ?? '') });
    g.bandits.forEach((B, i) => {
      if (!B.gone && !B.dead) out.push({ ref: B, id: `bandit-${i}`, kind: 'bandit', name: B.label ?? `Bandit ${i + 1}`, p: B.obj.position, v: B.body?.vel ?? this.velOf(B, B.obj.position), hull: Math.max(0, B.hull / (g.W.bandit?.hull ?? 90)), state: B.state });
    });
    for (const t of g.torps ?? []) if (!t.dead && !t.ours) out.push({ ref: t, id: null, kind: 'torpedo', name: 'Torpedo', p: t.pos, v: t.vel ?? ZERO });
    for (const m of g.missiles ?? []) if (!m.dead && !m.ours) out.push({ ref: m, id: null, kind: 'missile', name: 'Missile', p: m.pos, v: m.vel ?? ZERO });
    for (const f of this.G.kiln?.foes() ?? []) out.push(f); // the Kiln Compact's ships (kiln.mjs), `kiln: true`
    for (const f of out) {
      f.a = this.acc.get(f.ref)?.a ?? ZERO; // its acceleration, measured (`track`): a chase leads it
      if (!f.nose && f.ref.obj && f.kind !== 'torpedo') f.nose = new THREE.Vector3(0, 0, -1).applyQuaternion(f.ref.obj.quaternion);
    }
    return out;
  }

  /** Each foe's acceleration from its velocity a moment ago, smoothed (`foes()` hands it on as `a`). */
  track(dt) {
    for (const f of this.foes()) {
      if (!f.ref || f.kind === 'torpedo' || f.kind === 'missile') continue;
      const k = this.acc.get(f.ref);
      if (!k) {
        this.acc.set(f.ref, { v: f.v.clone(), a: new THREE.Vector3(), t: 0 });
        continue;
      }
      if ((k.t += dt) < 0.25) continue;
      const a = _c.copy(f.v).sub(k.v).multiplyScalar(1 / k.t);
      k.a.lerp(a.clampLength(0, 60), 0.5);
      k.v.copy(f.v);
      k.t = 0;
    }
  }

  /** Is foe `f` still a threat worth fighting: armed and under way (a torpedo or a missile is the point defence's)? */
  hostile(f) {
    if (!f || f.kind === 'torpedo' || f.kind === 'missile') return false;
    if (f.kiln) return !SPENT.has(f.ref.state);
    if (f.kind === 'bandit') return f.ref.state !== 'leave' && !f.ref.gone;
    return !f.ref.gone && !f.ref.dead;
  }

  /** The nearest hostile foe to `p` inside `R` metres, or null; `not` passed over. */
  nearestFoe(p, R, foes = this.foes(), not = null) {
    let best = null, bd = R;
    for (const f of foes) {
      if (f.id == null || f.id === not || !this.hostile(f)) continue;
      const d = f.p.distanceTo(p);
      if (d < bd) (bd = d), (best = f);
    }
    return best;
  }

  foe(id) {
    return id ? this.foes().find((f) => f.id === id) ?? null : null;
  }

  /** A thing's velocity from where it was the last time this was asked in a frame of its own. */
  velOf(ref, p) {
    const k = this.vel.get(ref);
    if (!k) return this.vel.set(ref, { p: p.clone(), t: this.time, v: new THREE.Vector3() }).get(ref).v;
    if (this.time > k.t + 1e-6) {
      k.v.copy(p).sub(k.p).multiplyScalar(1 / (this.time - k.t));
      k.p.copy(p);
      k.t = this.time;
    }
    return k.v;
  }

  // --- the carrier ---------------------------------------------------------------------------------------------------

  /** The carrier's place, velocity and nose, now. */
  carrierState() {
    const { C, body } = this.G;
    return { p: C.obj.position, v: body.vel, nose: _a.set(0, 0, -1).applyQuaternion(C.obj.quaternion).clone() };
  }

  /** Her sums, from her pilot's hands and her drive as it is (helmsight.mjs `mainAcc`). */
  carrierMover() {
    const { helmSight } = this.G, rcs = this.G.helm?.thr, P = this.G.crewPilot?.(), K = P?.K ?? { thr: 0.75, vMax: 188, vJets: 14, turn: 0.77, brake: 0.72, tol: 2.8, tauP: 2.9, tauA: 1, react: 0.13, hop: 380 };
    const alpha = Math.min(rcs?.capOf(3, 1, true) ?? 0.004, rcs?.capOf(4, 1, true) ?? 0.004) * K.turn;
    const aJets = Math.min(rcs?.capOf(0, 1, true) ?? 0.3, rcs?.capOf(1, 1, true) ?? 0.3, rcs?.capOf(2, 1, true) ?? 0.3) * K.brake;
    return new Mover({ aMain: helmSight.mainAcc(), thr: K.thr, alpha, slack: 2 * K.tauA + K.react, aJets, vMax: K.vMax, vJets: K.vJets, hop: K.hop, tol: K.tol, short: 35 + K.tol, tauP: K.tauP, light: helmSight.lightDelay?.() ?? 0 });
  }

  // --- orders --------------------------------------------------------------------------------------------------------

  /** Gives unit `id` the step { move, at?, foe?, of? }: now (the plan is this step), or `then` (after the rest). */
  order(id, step, { then = false } = {}) {
    const u = this.unit(id);
    if (!u) return null;
    step = { ...step, t: this.time };
    if (u.kind === 'carrier') return this.orderCarrier(step);
    if (u.kind === 'tanker' && (step.move === 'attack' || step.move === 'salvage')) return this.tankers.radio(u, 'Negative: we are unarmed. Escort, move, hold or recover.'), null;
    // A craft on her pad given somewhere to go is launched first.
    const needsOut = step.move === 'move' || step.move === 'attack' || step.move === 'escort' || step.move === 'salvage' || step.move === 'strike';
    if (step.move === 'strike' && !u.bombers) return null; // only bombers carry Mattocks
    const steps = needsOut && !u.crafts.some((c) => c.out) && !(then && u.plan.some((s) => s.move === 'launch')) && u.crafts.some((c) => c.state === 'parked') ? [{ move: 'launch', t: this.time }, step] : [step];
    if (step.move === 'escort' && step.of) step.off = this.escortOffset(u, step.of);
    // An attack on a ship already spent (adrift, broken): to finish her off, so it is not "done" at once.
    if (step.move === 'attack' && !this.hostile(this.foe(step.foe))) step.hulk = true;
    // A formation's move puts her in it; any other order given now takes her out (ordered alone, she flies alone).
    if (step.form) u.form = step.form;
    else if (!then) u.form = null;
    if (then) u.plan.push(...steps);
    else u.plan = steps;
    if (!then || u.plan.length === steps.length) this.begin(u);
    this.log.push({ t: Math.round(this.time), id, move: step.move });
    return u;
  }

  orderCarrier(step) {
    const P = this.G.crewPilot?.();
    const u = this.carrier;
    if (!P) return null;
    if (step.move === 'move') {
      P.fly({ do: 'goto', at: step.at.toArray(), max: 7200 }, { who: 'Helmsman' });
      u.plan = [step];
    } else if (step.move === 'hold') {
      P.fly({ do: 'hold', until: 'told', secs: Infinity }, { who: 'Helmsman' });
      u.plan = [step];
    }
    this.G.say?.(step.move === 'move' ? `Helm: making for that point, ${km(step.at.distanceTo(this.G.C.obj.position))} off.` : 'Helm: holding her here.');
    return u;
  }

  /** The carrier's weapons state: fire control's order, or back to its own logic (`auto`). */
  carrierWeapons(state) {
    const FC = this.G.guns.fireControl;
    if (!FC) return;
    if (state === 'auto') FC.auto();
    else FC.order(state, { by: 'command' });
  }

  weaponsOf(u) {
    if (u.kind !== 'carrier') return u.weapons;
    const FC = this.G.guns.fireControl;
    return FC?.ordered ? FC.state : 'auto';
  }

  setWeapons(id, state) {
    const u = this.unit(id);
    if (!u) return;
    if (u.kind === 'carrier') return this.carrierWeapons(state);
    u.weapons = state === 'auto' ? 'tight' : state;
  }

  /** Drops step `i` of unit `id`'s plan (the carrier: her helm's plan ends). */
  drop(id, i = 0) {
    const u = this.unit(id);
    if (!u) return;
    if (u.kind === 'carrier') {
      if (this.G.pilot?.busy) this.G.pilot.abort('stood down');
      u.plan = [];
      return;
    }
    u.plan.splice(i, 1);
    if (i === 0) this.begin(u);
  }

  /** The first step starts: where a hold holds, an attack's weapons. */
  begin(u) {
    const s = u.step;
    u.began = this.time;
    u.holdAt = null;
    if (u.locked && u.locked !== s?.form) u.locked = null; // held in a formation's slot only while on its move
    for (const c of u.crafts) if (c.s && c.s.ph === 'there') c.s.ph = 'plan';
    if (s?.move === 'attack' && u.weapons === 'hold') u.weapons = 'tight';
    if (u.lead?.s) u.lead.s.ph = 'plan';
  }

  /** Where an escort keeps station: on the side of the one escorted that she is on now, `d` metres off. */
  escortOffset(u, ofId) {
    const of = this.posOfUnit(ofId), from = this.posOfUnit(u.id);
    const d = u.kind === 'flight' ? 1500 : 2500;
    if (!of) return new THREE.Vector3(d, 0, 0);
    const off = from && from.distanceTo(of) > 50 ? from.clone().sub(of) : new THREE.Vector3(u.crafts[0]?.outward ?? -1, 0.15, 0).applyQuaternion(this.G.C.obj.quaternion);
    return off.setLength(d);
  }

  /** A unit's place (the carrier's, a group's lead, or its first craft on her pad). */
  posOfUnit(id, out = new THREE.Vector3()) {
    if (id === 'carrier') return out.copy(this.G.C.obj.position);
    if (id?.startsWith('m:')) return this.G.missions?.posOfThing(id.slice(2), out) ?? null; // a mission's thing (missions.mjs)
    const u = this.unit(id);
    if (!u) return null;
    const c = u.lead ?? u.crafts.find((x) => x.state !== 'lost');
    return c ? c.pos(out) : null;
  }

  velOfUnit(id, out = new THREE.Vector3()) {
    if (id === 'carrier') return out.copy(this.G.body.vel);
    if (id?.startsWith('m:')) return this.G.missions?.velOfThing(id.slice(2), out) ?? out.set(0, 0, 0);
    const c = this.unit(id)?.lead;
    return c ? out.copy(c.real ? this.G.fighter.body.vel : c.s.v) : out.copy(this.G.body.vel);
  }

  /** The step a unit is on, in words. */
  label(s, u = null) {
    if (!s) return u?.kind === 'carrier' ? 'no orders: as she is' : 'holding where she is';
    const f = s.move === 'move' && s.form ? this.forms.get(s.form) : null;
    if (f) return `move in ${FORM_NAME[f.shape]} to a point ${km(f.at.distanceTo(this.G.C.obj.position))} from the carrier`;
    if (s.move === 'move') return `move to a point ${km(s.at.distanceTo(this.G.C.obj.position))} from the carrier`;
    if (s.move === 'attack') return `attack the ${this.foe(s.foe)?.name.toLowerCase() ?? 'contact'}${s.board ? `, then ${u?.kind === 'frigate' ? 'breach' : 'board'} her once her drive is out` : ''}`;
    if (s.move === 'strike') return `strike the ${this.foe(s.foe)?.name.toLowerCase() ?? 'contact'}'s ${this.strikeTarget(s)?.part.name.toLowerCase() ?? s.part}`;
    if (s.move === 'escort') return `escort the ${s.of?.startsWith('m:') ? this.G.missions?.thingName(s.of.slice(2)) ?? 'ship' : this.unit(s.of)?.name.toLowerCase() ?? 'carrier'}`;
    if (s.move === 'refuel') return `to ${this.unit(s.of)?.name ?? 'a tanker'} for gas`;
    if (s.move === 'salvage') return `${s.why === 'scan' ? 'survey' : s.why === 'board' ? 'board' : 'salvage'} the ${this.G.missions?.thingName(s.thing) ?? 'thing'}`;
    if (u?.rider) return { launch: 'drop from her bay', recover: `back to her bay under the ${u.mother?.name ?? 'frigate'}`, hold: 'hold station' }[s.move] ?? s.move;
    return { launch: u?.kind === 'frigate' ? 'cast off' : 'launch', recover: u?.kind === 'frigate' ? 'back to her mooring' : 'recover aboard', hold: 'hold station' }[s.move] ?? s.move;
  }

  /** What unit `u` is doing now, in words. */
  status(u) {
    if (u.kind === 'carrier') {
      const P = this.G.pilot;
      if (P?.busy) return `the helmsman has her: ${P.phase || 'flying'}`;
      return u.plan.length ? 'on station' : 'nobody flying her from the map';
    }
    const n = (st) => u.crafts.filter((c) => c.state === st).length;
    const bits = [];
    if (n('out')) bits.push(`${n('out')} out`);
    if (n('launch')) bits.push(`${n('launch')} launching`);
    if (n('landing')) bits.push(`${n('landing')} landing`);
    if (n('parked')) bits.push(`${n('parked')} aboard`);
    if (n('lost')) bits.push(`${n('lost')} lost`);
    return `${u.bingo ? 'BINGO · ' : ''}${bits.join(', ')}${u.note ? ` · ${u.note}` : ''}`;
  }

  // --- formations ----------------------------------------------------------------------------------------------------

  /** Slots for units `us` in `shape`, in the formation's own frame (x to starboard of the way they go, z aft, as a
   *  ship's), spaced by each one's room (`formRoom`), the formation's middle at 0: a wedge has the first at its point
   *  and the rest down each arm in turn, starboard then port; line abreast and column put them in order. */
  formSlots(us, shape = 'wedge') {
    const r = us.map(formRoom), out = us.map(() => new THREE.Vector3());
    const sep = (a, b) => r[a] + r[b] + FORM.gap;
    if (shape === 'abreast' || shape === 'column') {
      for (let i = 1; i < us.length; i++) out[i].copy(out[i - 1]).add(_c.set(shape === 'abreast' ? sep(i - 1, i) : 0, 0, shape === 'column' ? sep(i - 1, i) : 0));
    } else {
      const arm = [0, 0]; // the last one down each arm (0: the point)
      for (let i = 1; i < us.length; i++) {
        const k = (i - 1) % 2, j = arm[k], d = sep(j, i);
        out[i].set(out[j].x + (k ? -0.8 : 0.8) * d, 0, out[j].z + 0.6 * d);
        arm[k] = i;
      }
    }
    const mid = out.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(out.length);
    for (const p of out) p.sub(mid);
    return out;
  }

  /** A formation for units `ids` (ours, not the carrier) to the point `at` (world), not yet in force: its shape, the
   *  way it faces (level, from where they are now to the point; `dir` when that is too short to tell), each one's
   *  slot, its sums (the slowest one's, `formMover`) and its extent. `astern`: sent with the carrier, who makes for the
   *  point herself, it stops astern of her there. */
  makeForm(ids, at, { shape = 'wedge', dir = null, astern = false } = {}) {
    const us = ids.map((id) => this.unit(id)).filter((u) => u && u.kind !== 'carrier' && u.crafts.some((c) => c.state !== 'lost'));
    if (us.length < 2) return null;
    const from = new THREE.Vector3();
    let n = 0;
    for (const u of us) {
      const p = this.posOfUnit(u.id, _c);
      if (p) from.add(p), n++;
    }
    from.divideScalar(Math.max(n, 1));
    const d = at.clone().sub(from).setY(0);
    if (d.lengthSq() < 2500) d.copy(dir ?? _c.set(0, 0, -1)).setY(0);
    if (d.lengthSq() < 1e-6) d.set(0, 0, -1);
    d.normalize();
    const f = { id: null, shape: FORM_NAME[shape] ? shape : 'wedge', members: us.map((u) => u.id), at: at.clone(), dir: d, q: noseQuat(d), slots: new Map(), phase: 'form', guide: null, t: 0 };
    this.layForm(f, us);
    if (astern) f.at.addScaledVector(d, -((this.G.L.length ?? 373) / 2 + f.extent + FORM.astern));
    return f;
  }

  /** Each member's slot in `f`'s shape, how far it reaches from its middle, its sums and whose pace it keeps. */
  layForm(f, us) {
    const sl = this.formSlots(us, f.shape);
    f.slots = new Map(us.map((u, i) => [u.id, sl[i]]));
    f.extent = Math.max(...us.map((u, i) => sl[i].length() + formRoom(u)));
    f.mover = this.formMover(us);
    f.pace = this.slowest(us)?.id ?? null;
    f.nOn = us.length;
  }

  /** The sums a formation flies by: the slowest of its ships' in everything (drive, turn, jets, top speed). */
  formMover(us) {
    const S = us.map((u) => u.mover.S), lo = (k) => Math.min(...S.map((x) => x[k])), hi = (k) => Math.max(...S.map((x) => x[k]));
    const thr = lo('thr');
    return new Mover({ aMain: Math.min(...S.map((x) => x.aMain * x.thr)) / thr, thr, alpha: lo('alpha'), slack: hi('slack'), aJets: lo('aJets'), vMax: lo('vMax'), vJets: lo('vJets'), hop: hi('hop'), tol: hi('tol'), short: hi('short'), tauP: hi('tauP') });
  }

  /** The one whose pace a formation keeps: the weakest drive, then the lowest top speed. */
  slowest(us) {
    const a = (u) => u.mover.S.aMain * u.mover.S.thr;
    return [...us].sort((x, y) => a(x) - a(y) || x.mover.S.vMax - y.mover.S.vMax)[0] ?? null;
  }

  /** Units `ids` sent to `at` together, in formation (space-map.mjs `moveAll`): the formation put in force, and each
   *  one's step, her move to her slot at the point with the formation's id, for `order`. Null under two ships. */
  formUp(ids, at, opts = {}) {
    const f = this.makeForm(ids, at, opts);
    if (!f) return null;
    f.id = `form-${++this.formN}`;
    this.forms.set(f.id, f);
    return { form: f, steps: new Map(f.members.map((id) => [id, { move: 'move', at: this.slotAt(f, id), form: f.id }])) };
  }

  /** Member `id`'s slot off the formation's middle (world); `slotAt`, where it is at the point. */
  slotOff(f, id, out = new THREE.Vector3()) {
    const s = f.slots.get(id);
    return s ? out.copy(s).applyQuaternion(f.q) : out.set(0, 0, 0);
  }

  slotAt(f, id, out = new THREE.Vector3()) {
    return this.slotOff(f, id, out).add(f.at);
  }

  /** The formation unit `u` is in, or null; `formMembers`, its ships still in it, in its order. */
  formOf(u) {
    return (u?.form && this.forms.get(u.form)) || null;
  }

  formMembers(f) {
    return f.members.map((id) => this.unit(id)).filter((g) => g && g.form === f.id && g.crafts.some((c) => c.state !== 'lost'));
  }

  /** Out of her formation: her steps are her own again (a move to her slot stays a move to that point). */
  leaveForm(g) {
    g.form = null;
    g.locked = null;
    for (const s of g.plan) delete s.form;
  }

  /** Where a formation's guide starts, once the first of its ships is out on its move: the middle of those out, going
   *  as they go, moved off the carrier along the way to the point if it would put a slot inside her (then at her
   *  speed: they form up clear of her). */
  formStart(f, gs) {
    const p = new THREE.Vector3(), v = new THREE.Vector3();
    let n = 0;
    for (const g of gs) {
      const c = g.lead;
      if (!c) continue;
      p.add(c.pos(_c));
      v.add(c.real ? this.G.fighter.body.vel : c.s?.v ?? this.G.body.vel);
      n++;
    }
    if (!n) for (const g of gs) {
      // None out yet (a formation still to come, on the map): from where they lie.
      const q = this.posOfUnit(g.id, _c);
      if (q) p.add(q), v.add(this.G.body.vel), n++;
    }
    p.divideScalar(Math.max(n, 1));
    v.divideScalar(Math.max(n, 1));
    const C = this.G.C.obj.position, R = (this.G.L.length ?? 373) / 2 + f.extent + FORM.clear;
    if (p.distanceTo(C) < R) {
      const way = f.at.clone().sub(C).setY(0);
      if (way.lengthSq() < 1) way.copy(f.dir);
      p.copy(C).addScaledVector(way.normalize(), R);
      v.copy(this.G.body.vel);
    }
    return Mover.state(p, v, f.dir);
  }

  /** The plan a formation's guide flies (or will, from where it would start), for the map: its middle's path. */
  formPlan(f) {
    const on = f.id ? this.formMembers(f) : f.members.map((id) => this.unit(id)).filter(Boolean); // (one not yet in force: `makeForm`)
    const out = on.filter((g) => g.lead);
    const G0 = f.guide ?? this.formStart(f, out.length ? out : on);
    const s = { ...G0, p: G0.p.clone(), v: G0.v.clone(), nose: G0.nose.clone(), ph: f.phase === 'go' ? G0.ph : 'plan', t: 0 };
    return f.mover.predict(s, f.at, ZERO, { dt: 1, max: 3600, every: 2 });
  }

  /** Each formation, before its ships (`frame`, `catchUp`): its guide, the point whose path its ships' slots ride on.
   *  Forming up, it drifts as they were going until every ship on its move is in her slot (or `FORM.wait` has gone by,
   *  and a straggler catches up); then it flies to the point by the slowest one's sums; stopped there, each ship in
   *  her slot is there, any other flies on to her slot as a plain move. With under two ships left in it, it is over. */
  formsFrame(dt) {
    const { G } = this;
    for (const f of [...this.forms.values()]) {
      const on = this.formMembers(f);
      if (on.length < 2) {
        for (const g of on) this.leaveForm(g);
        this.forms.delete(f.id);
        continue;
      }
      if (f.phase === 'there') continue;
      // One gone (ordered alone, or lost): the pace is the slowest of the rest.
      if (on.length !== f.nOn) (f.nOn = on.length), (f.mover = this.formMover(on)), (f.pace = this.slowest(on)?.id ?? null);
      const flying = on.filter((g) => g.step?.form === f.id);
      if (!f.guide) {
        const out = flying.filter((g) => g.lead);
        if (!out.length) continue;
        f.guide = this.formStart(f, out);
        f.t = 0;
      }
      const Gd = f.guide;
      f.t += dt;
      const H = (f.noseHist ??= []); // the guide's nose a moment ago: each ship turns a beat behind (`groupFrame`)
      if (!H.length || this.time - H[H.length - 1].t > 0.1) H.push({ t: this.time, n: Gd.nose.clone() });
      while (H.length > 80) H.shift();
      if (f.phase === 'form') {
        Gd.p.addScaledVector(Gd.v, dt);
        const waiting = on.filter((g) => (g.step?.form === f.id ? g.locked !== f.id && !g.lead?.real : g.plan.some((s) => s.form === f.id)));
        if (!waiting.length || (f.t > FORM.wait && (f.t > FORM.slowWait || !waiting.some((g) => g.id === f.pace)))) (f.phase = 'go'), (Gd.ph = 'plan'), (Gd.t = 0);
        continue;
      }
      // Under way: round the carrier, not through her, and at a cutter's pace near her, as each would go alone.
      const C = G.C.obj.position;
      const near = on.some((g) => g.kind !== 'flight') ? NEAR.speed + Math.max(0, Gd.p.distanceTo(C) - NEAR.range - f.extent) * NEAR.ramp : Infinity;
      const m = Math.max(...on.map((g) => (g.kind === 'flight' ? 15 : g.kind === 'frigate' ? 45 : 30))) + f.extent;
      const W = this.roundHer(f, Gd.p, f.at, m, dt, Gd);
      f.mover.step(Gd, W ?? f.at, W ? G.body.vel : ZERO, dt, { vMax: near });
      if (W && Gd.ph === 'there') Gd.ph = 'jets';
      if (Gd.ph !== 'there' || W) continue;
      f.phase = 'there';
      for (const g of flying) {
        const c = g.lead;
        if (g.locked === f.id && c?.s && !c.real) {
          this.slotAt(f, g.id, c.s.p);
          c.s.v.copy(Gd.v);
          c.s.ph = 'there';
          this.place(c);
          this.next(g);
        } else delete g.step.form; // on to her slot by herself
      }
      this.log.push({ t: Math.round(this.time), id: f.id, move: 'formation there' });
    }
  }

  /** Formation `id` in a new shape (space-map.mjs, V): each ship to her new slot; stopped, it forms up again there. */
  reshape(id, shape) {
    const f = this.forms.get(id);
    if (!f || !FORM_NAME[shape]) return null;
    const on = this.formMembers(f);
    f.shape = shape;
    f.members = on.map((g) => g.id);
    this.layForm(f, on);
    if (f.phase === 'there') {
      f.phase = 'form';
      f.t = 0;
      if (f.guide) f.guide.ph = 'plan';
      for (const g of on) this.order(g.id, { move: 'move', at: this.slotAt(f, g.id), form: f.id });
    } else for (const g of on) for (const s of g.plan) if (s.form === f.id) s.at = this.slotAt(f, g.id);
    for (const g of on) g.locked = null;
    return f;
  }

  // --- each frame ----------------------------------------------------------------------------------------------------

  frame(dt) {
    if (dt <= 0) return;
    this.time += dt;
    const { G } = this;
    this.syncReal();
    for (const f of this.foes()) if (f.ref.obj) this.velOf(f.ref, f.p);
    this.track(dt);
    const any = this.groups.some((g) => g.plan.length || g.crafts.some((c) => c.state !== 'parked' && c.state !== 'lost' && !c.real) || g.crafts.some((c) => !c.ready));
    if (!any && !this.carrier.plan.length) return;
    // The carrier: a finished plan is done with.
    if (this.carrier.plan.length && !G.pilot?.busy) this.carrier.plan = [];
    this.formsFrame(dt);
    this.tankers.frame(dt); // who is fighting (for their gas), bingo, the tankers' stations
    for (const g of this.groups) this.groupFrame(g, dt);
    this.fight(dt);
    this.bay();
  }

  /** The real fighter is one of the flights' craft while you fly her: her state and place are hers. */
  syncReal() {
    const F = this.G.fighter;
    for (const g of this.groups) {
      if (g.kind !== 'flight') continue;
      for (const c of g.crafts) {
        const mine = !!F?.obj && F.obj === c.mesh;
        if (c.real && !mine) {
          // She is not yours any more: back on her pad (you climbed out, or her spare after a wreck), or in space if
          // the map took her (`swapOut` sets `real` false itself).
          c.real = false;
          c.state = c.mesh.parent === c.home.parent ? 'parked' : c.state === 'out' ? 'out' : 'lost';
          if (c.state === 'parked') (c.hull = c.hullMax), (c.ready = true);
        }
        if (!mine) continue;
        c.real = true;
        const ph = F.phase;
        c.state = ph === 'flying' ? 'out' : ph === 'launch' ? 'launch' : ph === 'landing' || ph === 'turn' ? 'landing' : ph === 'wrecked' ? 'lost' : 'parked';
        c.v.copy(F.body.vel);
        const T = this.G.L.fighter.flight.tank; // her tanks as the cockpit has them, for her card and her bingo
        c.prop = Math.max(0, Math.min(1, F.flight.prop.main / T.main));
        c.gas = Math.max(0, Math.min(1, F.flight.prop.rcs / T.rcs));
        if (c.state === 'out') {
          c.s ??= Mover.state(c.mesh.position, F.body.vel, _a.set(0, 0, -1).applyQuaternion(c.mesh.quaternion));
          c.s.p.copy(c.mesh.position);
          c.s.v.copy(F.body.vel);
          c.s.nose.set(0, 0, -1).applyQuaternion(c.mesh.quaternion);
        }
      }
    }
  }

  groupFrame(g, dt) {
    const { G } = this;
    let s = g.step;
    g.note = '';
    // Launches: each one on her pad, in turn, once her door is open.
    if (s?.move === 'launch') {
      let k = 0;
      for (const c of g.crafts) {
        if (c.state !== 'parked' || c.real) continue;
        if (!c.ready) {
          g.note = 'refuelling';
          continue;
        }
        if (this.time - (g.lastLaunch ?? -99) < STAGGER * (k++ ? 1 : 0)) continue;
        if (c.bay) {
          const m = this.motherOf(c);
          if (!m || m.state === 'lost') {
            g.note = 'her frigate is lost';
            break;
          }
          if (!this.motherSteady(c)) {
            g.note = m.state === 'launch' ? 'her frigate is casting off' : 'her frigate is coming alongside';
            break;
          }
        } else if (c.kind !== 'frigate' && !G.doors.openOn(c.spec?.side ?? g.side)) {
          this.openBay();
          g.note = this.jammed(c.spec?.side ?? g.side) ? 'her bay door is jammed: damage control are on it' : 'bay door opening';
          break;
        }
        this.startLaunch(c);
        g.lastLaunch = this.time;
        break;
      }
      if (!g.crafts.some((c) => c.state === 'launch' || (c.state === 'parked' && !c.real && c.ready))) this.next(g), (s = g.step);
    }
    for (const c of g.crafts) {
      if (c.bomber && !c.real) c.mesh.userData.away = c.state !== 'parked'; // off her pad: the deck crew can't load her rails (weapons/mattocks.mjs)
      if (c.state === 'launch' && !c.real) this.launchFrame(c, dt);
      else if (c.state === 'landing' && !c.real) this.landFrame(c, dt);
      else if (c.state === 'parked' && !c.ready && (c.rearmT -= dt) <= 0) {
        c.ready = true;
        c.ammo = c.ammoMax;
        c.prop = c.gas = 1;
        if (c.kind === 'tanker') this.tankers.refilled(c);
        if (c.bomber) this.railsFill(c); // the deck crew's last job on a Skua: her rails
        // In her frigate's bay: fuel and rounds from the frigate; missiles and repairs only from the carrier's deck crew,
        // so only while the frigate lies at her mooring.
        if (c.bay && this.motherOf(c)?.state === 'parked') (c.missiles = c.missilesMax), (c.hull = c.hullMax);
      } else if (c.bay && c.state === 'parked' && c.ready && this.motherOf(c)?.state === 'parked' && (c.missiles < c.missilesMax || c.hull < c.hullMax)) (c.ready = false), (c.rearmT = REARM * (this.rearmK ?? 1));
      if (c.kind === 'frigate') this.pods(c);
    }
    // Out: the lead flies the plan, the wingmen keep their slots (or, coming home, each flies to the gate in turn).
    const lead = g.lead;
    if (!lead) {
      if (s && (s.move === 'recover' || s.move === 'hold') && !g.crafts.some((c) => c.state === 'landing' || c.state === 'out')) this.next(g);
      return;
    }
    if (s?.move === 'recover') return this.recoverFrame(g, dt);
    if (s?.move === 'refuel') return this.tankers.refuelFrame(g, dt);
    g.fighting = false;
    if (this.autoEngage(g, dt)) s = g.step;
    if (s?.move === 'attack' && s.board && this.boardNow(g, s)) s = g.step;
    if (s?.move === 'attack') {
      const F = this.attackTarget(g, s);
      if (!F) return this.attackOver(g, s);
      g.target = F;
      if (g.kind === 'flight' && !g.bombers) return this.dogfightFrame(g, F, dt); // the one you fly, if she is one, is yours
      if (!lead.real) return this.gunshipFrame(g, F, dt);
    }
    const T = _a, vT = _b.set(0, 0, 0);
    let hold = false, form = null;
    if (!s || s.move === 'hold' || s.move === 'launch' || g.serving) {
      g.holdAt ??= lead.pos(new THREE.Vector3());
      T.copy(g.holdAt);
      hold = true;
    } else if (s.move === 'move') {
      // In a formation under way: her slot off its guide, moving with it (`formsFrame`).
      const f = s.form && g.form === s.form ? this.forms.get(s.form) : null;
      if (f?.guide && f.phase !== 'there') {
        form = f;
        T.copy(f.guide.p).add(this.slotOff(f, g.id, _c));
        vT.copy(f.guide.v);
      } else T.copy(s.at);
    } else if (s.move === 'attack') {
      const F = g.target;
      const stand = g.kind === 'flight' ? 900 : 3000;
      T.copy(lead.pos(_c)).sub(F.p);
      if (T.lengthSq() < 1) T.set(1, 0, 0);
      T.setLength(stand).add(F.p);
      vT.copy(F.v);
      g.target = F;
    } else if (s.move === 'strike') {
      const F = this.foe(s.foe), A = F && this.strikeTarget(s);
      if (!A || A.part.out || !g.crafts.some((c) => c.out && this.railsLeft(c))) return this.strikeOver(g, !A ? 'gone' : A.part.out ? 'out' : 'empty');
      T.copy(lead.pos(_c)).sub(A.at);
      if (T.lengthSq() < 1) T.set(1, 0, 0);
      T.setLength(this.G.L.skua.mattock.range * STRIKE.stand).add(A.at);
      vT.copy(F.v);
      g.target = F;
      this.strikeFire(g, A, F, dt);
      if (!lead.real) {
        // Chased, not flown to as a point: she runs, they follow. Inside the Mattock's reach the nose goes on the part
        // (the lock wants it there), the drive helping when the change she needs is ahead of it.
        const d = lead.s.p.distanceTo(A.at), K = this.G.L.skua.mattock;
        const nose = d < K.range ? _c.copy(A.at).sub(lead.s.p).normalize().clone() : null;
        chase(lead.s, g.mover.S, T, vT, F.a, dt, { nose });
        g.note = `strike · ${PHASE_NAME[lead.s.ph] ?? lead.s.ph} · ${km(d)} from her ${A.part.name.toLowerCase()}${g.note ? ` · ${g.note.replace(/^strike: /, '')}` : ''}`;
        this.place(lead);
        lead.prop = Math.max(0, lead.prop - (lead.s.ph === 'burn' || lead.s.ph === 'brake' ? dt / 600 : dt / 6000));
        this.tankers.burn(lead, g, lead.s.ph, dt);
        return this.wingmen(g, dt, A.at);
      }
    } else if (s.move === 'escort') {
      const of = this.posOfUnit(s.of, _c);
      if (!of) return this.next(g);
      T.copy(of).add(s.off);
      this.velOfUnit(s.of, vT);
      hold = lead.s && lead.s.ph === 'there';
    } else if (s.move === 'salvage') {
      // A mission's thing (missions.mjs): alongside it to take it aboard, or off it to survey it; then, with a load,
      // home (design/COMMAND.md phase 7).
      const M = G.missions, p = M?.posOfThing(s.thing, _c);
      if (!p || M.doneWith(s)) {
        if (M?.carrying(g) || s.why === 'board') (g.plan = [{ move: 'recover', t: this.time }, ...g.plan.slice(1)]), this.begin(g);
        else this.next(g);
        return;
      }
      T.copy(p);
      if (s.off) T.add(s.off);
      M.velOfThing(s.thing, vT);
    }
    if (!lead.real && form && g.locked === form.id) {
      // In her slot: held there, flying as the formation flies (its guide's sums are the slowest one's).
      const Gd = form.guide;
      lead.s.p.copy(T);
      lead.s.v.copy(vT);
      // Her nose: the guide's, a beat behind the one before her in the formation, turned by her own hands.
      const t = this.time - WING.beat * 1.4 * Math.max(0, form.members.indexOf(g.id)), H = form.noseHist ?? [];
      let n = Gd.nose;
      for (let i = H.length - 1; i >= 0; i--) if (H[i].t <= t) {
        n = H[i].n;
        break;
      }
      turnTo(lead.s, n, g.mover.S.alpha, dt);
      lead.s.ph = Gd.ph === 'plan' || Gd.ph === 'there' ? 'jets' : Gd.ph;
      g.note = form.phase === 'form' ? 'in her slot, waiting on the rest' : `in formation · ${PHASE_NAME[Gd.ph] ?? Gd.ph} · ${km(Gd.p.distanceTo(form.at))} to go`;
      this.place(lead);
      lead.prop = Math.max(0, lead.prop - (Gd.ph === 'burn' || Gd.ph === 'brake' ? dt / 600 : Gd.ph === 'jets' ? dt / 6000 : 0));
      this.tankers.burn(lead, g, lead.s.ph, dt);
    } else if (!lead.real) {
      // A cutter keeps to flight control's speed near the carrier, as her crew pilot does when she is flown for real
      // (berth.mjs `RECOVER`: 20 m/s inside 900 m), and opens up to her cruise over the next kilometre.
      const near = g.kind !== 'flight' ? NEAR.speed + Math.max(0, lead.s.p.distanceTo(G.C.obj.position) - NEAR.range) * NEAR.ramp : Infinity;
      // Round her, not through her (the 3D map shows it): a waypoint over, under or round the carrier first.
      const W = this.roundHer(g, lead.s.p, T, g.kind === 'flight' ? 15 : g.kind === 'frigate' ? 45 : 30, dt, lead.s);
      const d0 = g.mover.step(lead.s, W ?? T, W ? G.body.vel : vT, dt, { hold: hold && !W && (!s || s.move !== 'escort'), vMax: near });
      const d = W ? lead.s.p.distanceTo(T) : d0;
      if (W && lead.s.ph === 'there') lead.s.ph = 'jets'; // a waypoint is not the end: on to the next
      if ((s?.move === 'escort' || s?.move === 'salvage') && lead.s.ph === 'there') lead.s.ph = 'jets'; // keep station on her: never "done"
      g.note = lead.s.ph === 'jets' && d < 200 ? (s ? '' : 'holding') : `${PHASE_NAME[lead.s.ph] ?? lead.s.ph} · ${km(d)} to go`;
      if (form) {
        // Coming up into her slot: in it once close and matched with it.
        g.note = `${form.phase === 'form' ? 'forming up' : 'catching up the formation'} · ${km(d)} to her slot`;
        if (lead.s.ph === 'there') lead.s.ph = 'jets';
        if (!W && d < FORM.lock && _c.copy(lead.s.v).sub(vT).length() < FORM.lockV) g.locked = form.id;
      } else if (s?.move === 'move' && lead.s.ph === 'there' && !W) this.next(g);
      this.place(lead);
      lead.prop = Math.max(0, lead.prop - (lead.s.ph === 'burn' || lead.s.ph === 'brake' ? dt / 600 : lead.s.ph === 'jets' ? dt / 6000 : 0));
      this.tankers.burn(lead, g, lead.s.ph, dt);
    } else g.note = lead.kind === 'tanker' ? 'gone to your fighter with her hose' : 'flown by you';
    this.wingmen(g, dt, hold ? null : T);
  }

  /** The wingmen in their slots off the lead (`SLOTS`), each flown, not pinned: the slots are laid along the flight's
   *  course (the way to where she is going, turning at `WING.turn`), not along the lead's nose, so a flip and burn does
   *  not swing the whole flight round her like one ship; each wingman turns over by herself, a beat behind the one
   *  before (`WING.beat`), and pushes to keep her slot as the lead burns or brakes. Off her slot (back from a fight)
   *  she flies to it, nose the way she goes. `T` (world) is where the flight is going, or null (holding). */
  wingmen(g, dt, T) {
    const lead = g.lead;
    if (!lead?.s) return;
    const lv = lead.real ? this.G.fighter.body.vel : lead.s.v;
    // The course: toward T while it is well off, else as it was.
    g.course ??= noseQuat(lead.s.nose, new THREE.Quaternion());
    if (T && _c.copy(T).sub(lead.s.p).lengthSq() > 400 * 400) g.course.rotateTowards(noseQuat(_c.normalize(), _q), WING.turn * dt);
    // The lead's nose a moment ago, for each wingman's beat.
    const H = (g.noseHist ??= []);
    if (!H.length || this.time - H[H.length - 1].t > 0.1) H.push({ t: this.time, n: lead.s.nose.clone() });
    while (H.length > 40) H.shift();
    const S = g.mover.S, a = S.aMain * (S.thr ?? 1) * WING.push;
    let k = 1;
    for (const c of g.crafts) {
      if (c === lead || !c.out || c.real) continue;
      const kk = Math.min(k++, SLOTS.length - 1), slot = _a.set(...SLOTS[kk]).applyQuaternion(g.course).add(lead.s.p);
      c.s ??= Mover.state(slot, lv, lead.s.nose);
      if (c.df) c.df = null;
      // Toward the slot, and moving as it moves: the push capped at what her drive can do.
      const off = _b.copy(slot).sub(c.s.p), d = off.length();
      const want = off.multiplyScalar(WING.gain).clampLength(0, d > 600 ? 220 : 90).add(lv);
      const dv = want.sub(c.s.v);
      c.s.v.add(dv.clampLength(0, a * dt));
      c.s.p.addScaledVector(c.s.v, dt);
      // Her nose: the lead's, a beat late; or, well off her slot, the way she is going to it.
      let n = lead.s.nose;
      if (d > WING.far) n = _c.copy(c.s.v).sub(lv).lengthSq() > 25 ? _c.normalize() : lead.s.nose;
      else {
        const t = this.time - WING.beat * kk;
        for (let i = H.length - 1; i >= 0; i--) if (H[i].t <= t) {
          n = H[i].n;
          break;
        }
      }
      turnTo(c.s, n, S.alpha, dt);
      c.s.ph = d > WING.far ? 'rejoin' : lead.s.ph;
      c.prop = lead.prop;
      c.gas = lead.gas;
      this.place(c);
    }
  }

  // --- fighting (tactics.mjs, design/TACTICS.md) ---------------------------------------------------------------------

  /** Takes on a foe that comes near a unit with nothing better to do (no orders, holding, escorting, or a flight on a
   *  plain move with one very near), under weapons TIGHT or FREE: an attack put first in her plan (`auto`), which ends
   *  when no foe is left near and gives her back the rest. Checked once a second. True if she took one on. */
  autoEngage(g, dt) {
    if (g.weapons === 'hold' || g.kind === 'tanker' || g.bingo || g.rider) return false;
    const s = g.step, lead = g.lead;
    if (!lead || lead.real || !lead.s) return false;
    const flight = g.kind === 'flight', m = s?.move;
    const idle = !s || m === 'hold' || m === 'escort' || (flight && m === 'move' && !s.form);
    if (!idle) return false;
    if ((g.engageT = (g.engageT ?? 0) - dt) > 0) return false;
    g.engageT = ENGAGE.every;
    const p = lead.pos(_c), reach = (GUNS[g.bombers ? 'skua' : g.kind]?.range ?? 2000);
    let F = null;
    if (m === 'escort') F = this.nearestFoe(this.posOfUnit(s.of, new THREE.Vector3()) ?? p, ENGAGE.escort) ?? this.nearestFoe(p, reach + ENGAGE.idle.ship);
    else F = this.nearestFoe(p, flight ? (m === 'move' ? ENGAGE.moving : ENGAGE.idle.flight) : reach + ENGAGE.idle.ship);
    if (!F) return false;
    g.plan.unshift({ move: 'attack', foe: F.id, auto: true, t: this.time });
    this.begin(g);
    this.tankers.radio(g, `${F.name} closing. Engaging.`);
    this.log.push({ t: Math.round(this.time), id: g.id, engage: F.id });
    return true;
  }

  /** The foe an attack step is on now: hers while it is a threat; once it is down, adrift or gone, the nearest threat
   *  left about the fight (`ENGAGE.next`), which the step takes on; null when there is none. */
  attackTarget(g, s) {
    const F = this.foe(s.foe);
    if (F && (s.hulk || this.hostile(F))) return (s.lastAt = (s.lastAt ?? new THREE.Vector3()).copy(F.p)), F;
    const lead = g.lead, R = ENGAGE.next[g.kind === 'flight' ? 'flight' : 'ship'];
    const N = this.nearestFoe(lead.pos(_c), R) ?? (s.lastAt ? this.nearestFoe(s.lastAt, R) : null);
    if (!N) return null;
    const was = F ? `${F.name} ${F.kiln && F.ref.state === 'adrift' ? (F.kind === 'cleaver' || F.kind === 'crucible' ? 'is adrift, her drive out: she can be boarded' : 'is adrift') : 'is out of it'}` : 'Splash';
    this.tankers.radio(g, `${was}. Engaging ${N.name}.`);
    s.foe = N.id;
    s.hulk = false;
    for (const c of g.crafts) c.tgtId = null;
    return N;
  }

  /** An attack that is to board her (missions.mjs `kilnOrder`, `board`): once she is adrift, the boarding order in its
   *  place (the Shrike's breach, a cutter's dock). True when it was given. */
  boardNow(g, s) {
    const F = this.foe(s.foe);
    if (!F?.kiln || F.ref.state !== 'adrift') return false;
    const st = this.G.missions?.kilnOrder?.(g, s.board);
    if (!st || st.move !== 'salvage') return false;
    g.plan[0] = { ...st, t: this.time };
    this.begin(g);
    this.tankers.radio(g, `${F.name} is adrift. Going in to ${g.kind === 'frigate' ? 'breach' : 'board'} her.`);
    return true;
  }

  /** The attack is over, nothing left to fight: on with the rest of the plan (or holding), the flight forming up. */
  attackOver(g, s) {
    this.tankers.radio(g, s.auto ? 'Clear. Back to it.' : 'No more contacts. Holding.');
    for (const c of g.crafts) (c.tgtId = null), (c.aimAt = null), c.df && (c.df = null);
    g.target = null;
    this.next(g);
  }

  /** The foes as a fighter sees them: their craft (each { p, v, nose, ref }) for her threats. */
  threats(foes) {
    return foes.filter((f) => this.hostile(f) && (f.kind === 'bandit' || f.kind === 'spark' || f.kind === 'clinker')).map((f) => ({ p: f.p, v: f.v, nose: f.nose, ref: f.ref }));
  }

  /** A flight of fighters in a fight: formation broken, each one flying her own fight (tactics.mjs `dogfight`) on her
   *  own target: the lead on the one she was told, a wingman on whatever is on a flight-mate's tail, else on one of the
   *  foe's own wingmen near it, else the lead's. Re-picked every few seconds and whenever she turns into a threat. */
  dogfightFrame(g, F, dt) {
    const foes = this.foes(), threats = this.threats(foes), S = g.mover.S, gun = GUNS.fighter;
    g.fighting = true;
    const mates = g.crafts.filter((c) => c.out && !c.real && c.s);
    let n = 0;
    for (const c of mates) {
      let T = c.tgtId ? foes.find((f) => f.id === c.tgtId && this.hostile(f)) : null;
      if (!T || this.time - (c.tgtT ?? -99) > 4) {
        T = this.pickFor(c, g, F, foes, mates);
        c.tgtId = T?.id ?? null;
        c.tgtT = this.time;
      }
      T ??= F;
      const r = dogfight(c.s, S, gun, T, threats, dt, this.rand);
      if (r.retarget) {
        const N = foes.find((f) => f.ref === r.retarget && this.hostile(f));
        if (N) (c.tgtId = N.id), (c.tgtT = this.time);
      }
      c.df = r;
      c.aimAt = T;
      this.place(c);
      c.prop = Math.max(0, c.prop - dt / 900);
      this.tankers.burn(c, g, c.s.ph, dt);
      if (r.onTarget) n++;
    }
    const L = g.lead;
    g.note = `fighting · ${mates.length} engaged${n ? ` · ${n} on target` : ''} · ${km(L.s.p.distanceTo(F.p))} off the ${F.name.toLowerCase()}`;
  }

  /** What wingman (or lead) `c` of flight `g` goes for: see `dogfightFrame`. */
  pickFor(c, g, F, foes, mates) {
    if (c === g.lead) return F;
    // On a flight-mate's tail: clear it.
    for (const m of mates) {
      if (m === c) continue;
      const t = underGun(m.s, this.threats(foes));
      if (t) {
        const f = foes.find((x) => x.ref === t.ref);
        if (f) return f;
      }
    }
    // Another of theirs near the lead's target: take it, so two of ours are not on one while another goes free.
    const k = mates.indexOf(c);
    if (k % 2 === 0) {
      const N = foes.filter((f) => f.id !== F.id && this.hostile(f) && f.p.distanceTo(F.p) < 5000 && (f.kind === 'spark' || f.kind === 'bandit' || f.kind === 'clinker'));
      if (N.length) return N.sort((a, b) => a.p.distanceTo(c.s.p) - b.p.distanceTo(c.s.p))[0];
    }
    return F;
  }

  /** Where a gunship keeps station on her target: `ENGAGE.stand` of her gun's reach off it; a Kiln ship with her guns
   *  on her bow from her quarter, on the side she is on (out of her spinal's line and her turrets' arc), else on the
   *  line from it to her. Into `out`. */
  stationOf(g, F, out) {
    const lead = g.lead, gun = GUNS[g.bombers ? 'skua' : g.kind] ?? GUNS.cutter;
    const stand = gun.range * ENGAGE.stand;
    const off = _b.copy(lead.s.p).sub(F.p);
    if (off.lengthSq() < 1) off.set(1, 0, 0);
    if (F.kiln && (F.kind === 'cleaver' || F.kind === 'crucible') && F.nose) {
      const n = F.nose, side = off.clone().addScaledVector(n, -off.dot(n));
      if (side.lengthSq() < 1) side.set(n.z, 0, -n.x);
      off.copy(side.normalize().multiplyScalar(Math.sqrt(1 - ENGAGE.quarter ** 2))).addScaledVector(n, -ENGAGE.quarter);
    }
    return out.copy(F.p).addScaledVector(off.normalize(), stand);
  }

  /** A cutter, a frigate or a flight of Skuas on an attack: the lead chases her station off the target (tactics.mjs
   *  `chase`: a target that runs is run down, not stopped short of), her turrets firing all the while (`fight`); the
   *  wingmen in their slots. */
  gunshipFrame(g, F, dt) {
    const lead = g.lead, G = this.G;
    g.fighting = true;
    const P = this.stationOf(g, F, new THREE.Vector3());
    const near = g.kind !== 'flight' ? NEAR.speed + Math.max(0, lead.s.p.distanceTo(G.C.obj.position) - NEAR.range) * NEAR.ramp : Infinity;
    const W = this.roundHer(g, lead.s.p, P, g.kind === 'flight' ? 15 : g.kind === 'frigate' ? 45 : 30, dt, null);
    const d = chase(lead.s, g.mover.S, W ?? P, W ? G.body.vel : F.v, W ? ZERO : F.a, dt, { vMax: near });
    const dF = lead.s.p.distanceTo(F.p);
    g.note = `${PHASE_NAME[lead.s.ph] ?? lead.s.ph} · ${km(dF)} off the ${F.name.toLowerCase()}${d > 400 ? ` · ${km(d)} to her station` : ''}`;
    this.place(lead);
    lead.prop = Math.max(0, lead.prop - (lead.s.ph === 'burn' || lead.s.ph === 'brake' ? dt / 600 : dt / 6000));
    this.tankers.burn(lead, g, lead.s.ph, dt);
    this.wingmen(g, dt, F.p);
  }

  /** The next step of `g`'s plan. */
  next(g) {
    g.plan.shift();
    this.begin(g);
  }

  /** A craft's mesh where the cheap model has her. */
  place(c) {
    if (c.real || !c.s) return;
    c.mesh.position.copy(c.s.p);
    noseQuat(c.s.nose, c.mesh.quaternion);
    c.v.copy(c.s.v);
  }

  // --- launch and recovery (cheap: the real ones are fighter.mjs and berth.mjs) ---------------------------------------

  openBay() {
    if (!this.G.doors.want) (this.G.doors.setBay(1), (this.bayMine = true));
  }

  /** The bay door on `side` ('port', 'starboard') is jammed (carrier-damage.mjs), so nothing goes out or comes in there. */
  jammed(side) {
    return !!this.G.doors.sides?.[side === 'port' ? 'w' : side === 'starboard' ? 'e' : side]?.jammed;
  }

  /** Shuts the bay doors the fleet opened, once nothing of its is going out or coming in. */
  bay() {
    if (!this.bayMine) return;
    const busy = this.groups.some((g) => g.kind !== 'frigate' && !g.rider && (g.crafts.some((c) => (c.state === 'launch' || c.state === 'landing') && !c.real) || g.plan.some((s) => s.move === 'launch' || s.move === 'recover')));
    if (busy || this.G.fighter?.inHangar) return;
    this.G.doors.setBay(0);
    this.bayMine = false;
  }

  startLaunch(c) {
    c.state = 'launch';
    c.t = 0;
    c.s = null;
    if (c.kind === 'fighter' && !c.bay) this.G.C.bus?.emit('launch', { pad: c.pad, cheap: true });
  }

  /** Off the pad and down the lane (a fighter), or out on the cradle's arms (a cutter); then hers in the world. */
  launchFrame(c, dt) {
    if (c.kind === 'tanker') return this.tankers.launchFrame(c, dt); // off her stand along the hangar (tankers.mjs)
    c.t += dt;
    const w = c.mesh, h = c.home;
    const ahead = _a.set(0, 0, -1).applyQuaternion(h.quat);
    let vLocal = 0, done = false;
    if (c.bay) {
      // The clamps let go, she falls clear on her jets, and her drive lights below the hull.
      const R = c.bay, open = Math.min(1, c.t / BAY.open), u = Math.max(0, Math.min(1, (c.t - BAY.open) / BAY.drop));
      R.set?.(1 - open);
      w.position.copy(h.pos).add(_b.set(0, -(R.drop ?? 16) * smooth(u), 0));
      vLocal = BAY.away;
      done = u >= 1;
    } else if (c.kind === 'fighter') {
      const L = this.G.L.fighter.launch;
      if (c.t < LIFT_T) w.position.set(h.pos.x, h.pos.y + L.lift * smooth(c.t / LIFT_T), h.pos.z);
      else {
        const tt = c.t - LIFT_T;
        w.position.copy(h.pos).add(_b.set(0, L.lift, 0)).addScaledVector(ahead, 0.5 * L.accel * tt * tt);
        vLocal = L.accel * tt;
      }
      setGear(w, Math.max(0, 1 - c.t / 1.4));
      if (Math.abs(w.position.x) > (L.wings ?? Math.abs(L.clear) - 10)) foldWings(w, 0);
      done = Math.abs(w.position.x) > Math.abs(L.clear);
    } else {
      // The cradle's arms: out sideways, gently, to `clear` off the centreline.
      const spec = c.spec, run = Math.abs(spec.clear) - Math.abs(h.pos.x);
      const push = c.kind === 'frigate' ? SLIP : PUSH; // a frigate's lines let go and her jets slide her out
      const s = Math.min(run, Math.max(0, push * (c.t - 1)));
      w.position.copy(h.pos).add(_b.set(spec.out * s, 0, 0));
      ahead.set(spec.out, 0, 0);
      vLocal = push;
      done = s >= run;
    }
    if (!done) return;
    // The hand-over: a body in the world with the carrier's velocity and the push she left with.
    const { C, body } = this.G;
    C.obj.updateMatrixWorld(true);
    const dir = ahead.clone().transformDirection(h.parent.matrixWorld);
    const vel = (c.bay ? this.motherVel(c) : body.vel).clone().addScaledVector(dir, vLocal);
    this.G.scene.attach(w);
    c.state = 'out';
    c.s = Mover.state(w.position, vel, c.kind === 'fighter' ? dir : _c.set(0, 0, -1).applyQuaternion(w.quaternion));
    c.v.copy(vel);
    if (c.kind === 'fighter') foldWings(w, 0), setGear(w, 0);
    c.group.holdAt = null;
  }

  /** The point off her door that a craft comes home through, in the world. */
  gateOf(c, out = new THREE.Vector3()) {
    const { C, L } = this.G;
    if (c.kind === 'tanker') return this.tankers.gateOf(c, out);
    if (c.bay) return c.home.parent.localToWorld(out.set(c.home.pos.x, c.home.pos.y - (c.bay.drop ?? 16) - BAY.gate, c.home.pos.z));
    if (c.kind === 'fighter') {
      const [gx, gy] = L.fighter.landing.gate;
      const z = c.home.parent.localToWorld(_c.copy(c.home.pos));
      C.frame.worldToLocal(z);
      return C.frame.localToWorld(out.set(c.outward * (Math.abs(gx) + 30), gy, z.z));
    }
    const spec = c.spec;
    return c.home.parent.localToWorld(out.set(spec.out * (Math.abs(spec.clear) + 30), c.home.pos.y, c.home.pos.z));
  }

  /** Coming home: one at a time to the gate and in; the others hold off it. */
  recoverFrame(g, dt) {
    const out = g.crafts.filter((c) => c.out && !c.real);
    const first = out[0];
    if (!first) {
      g.note = g.crafts.some((c) => c.state === 'landing') ? 'landing' : g.crafts.some((c) => c.real && c.out) ? 'waiting for you to land' : '';
      if (!g.crafts.some((c) => c.state === 'landing' || (c.out && c.real))) this.next(g);
      return;
    }
    out.forEach((c, k) => {
      const vT = c.bay ? this.motherVel(c) : this.G.body.vel;
      if (c.bay && (!this.motherOf(c) || this.motherOf(c).state === 'lost')) return (g.note = `${c.name}: her frigate is lost, nowhere to land`);
      const gate = this.gateOf(c, new THREE.Vector3());
      if (k) gate.add(_c.set(c.outward * 120 * k, 40 * k, 0).applyQuaternion(this.G.C.obj.quaternion)); // waiting, off the gate
      c.s ??= Mover.state(c.pos(), c.v, _a.set(0, 0, -1).applyQuaternion(c.mesh.quaternion));
      const W = this.roundHer(c, c.s.p, gate, c.kind === 'fighter' ? 15 : c.kind === 'frigate' ? 45 : 30, dt, c.s);
      if (W && c.s.ph === 'there') c.s.ph = 'jets';
      const d = W ? c.s.p.distanceTo(gate) + 999 : g.mover.step(c.s, gate, vT, dt, { hold: k > 0 && c.s.ph === 'jets' });
      if (W) g.mover.step(c.s, W, vT, dt);
      this.place(c);
      if (!k) g.note = `${c.name}: ${PHASE_NAME[c.s.ph] ?? c.s.ph} · ${km(d)} to the gate`;
      if (!k && d < 60 && _a.copy(c.s.v).sub(vT).length() < 8) {
        if (c.bay) {
          if (!this.motherSteady(c)) return (g.note = `${c.name}: under her frigate, waiting for her to be still`);
          return this.startLanding(c);
        }
        if (c.kind === 'frigate') {
          // Her pods in before she goes alongside (fittings.mjs: spun down, levelled, run in).
          if (!this.pods(c)) return (g.note = `${c.name}: off her mooring, stowing her pods`);
          return this.startLanding(c);
        }
        if (!this.G.doors.openOn(c.spec?.side ?? g.side)) {
          if (this.jammed(c.spec?.side ?? g.side)) g.note = `${c.name}: waiting off the gate, her bay door is jammed`;
          return this.openBay();
        }
        this.startLanding(c);
      }
    });
  }

  /** Each step (main.mjs, after the ship's own plumes): a cheap cutter's drive and jets lit as the map's model flies
   *  her, as when she is flown for real: the main drive by how hard she speeds up along her nose, the jets by what is
   *  left over (her slides) and by her turn speeding up or slowing. `fx` the exhaust (gas.mjs), `puffs` the jets'. */
  drives(dt, time, fx, puffs) {
    if (dt <= 0) return;
    for (const g of this.groups) for (const c of g.crafts) {
      if (!c.thr) continue;
      const on = c.out && !c.real && c.s;
      if (!on) {
        if (c.lit) for (const t of c.thr) t.throttle = 0;
        if (c.lit) updatePlumes(c.thr, time, null, dt, null), (c.lit = false);
        c.vWas = null;
        continue;
      }
      const S = g.mover.S;
      if (!c.vWas) (c.vWas = c.s.v.clone()), (c.wWas = c.s.w), (c.noseWas = c.s.nose.clone());
      const qi = _q.copy(c.mesh.quaternion).invert();
      const a = _a.copy(c.s.v).sub(c.vWas).divideScalar(dt).applyQuaternion(qi); // her push, in her own frame
      const axis = _b.copy(c.noseWas).cross(c.s.nose).applyQuaternion(qi);
      const spin = axis.lengthSq() > 1e-12 ? axis.normalize().multiplyScalar(Math.sign(c.s.w - c.wWas) || 1) : null;
      const kSpin = Math.min(1, Math.abs(c.s.w - c.wWas) / dt / Math.max(S.alpha, 1e-6));
      const main = Math.max(0, Math.min(1, -a.z / S.aMain));
      a.z += main * S.aMain; // what the drive did not do: the jets'
      for (const t of c.thr) {
        if (t.kind === 'main') {
          t.throttle = main;
          continue;
        }
        // A jet pushes her against its mouth (`dir`): it fires for the slide that way, and for the turn its push makes.
        const slide = Math.max(0, -t.dir.dot(a) / S.aJets);
        const turn = spin && kSpin > 0.05 ? Math.max(0, _c.copy(t.pos).cross(t.dir).negate().normalize().dot(spin)) * kSpin : 0;
        t.throttle = Math.min(1, slide > 0.15 ? slide : 0) + Math.min(1, turn > 0.5 ? turn : 0);
      }
      updatePlumes(c.thr, time, fx, dt, puffs);
      c.lit = true;
      c.vWas.copy(c.s.v);
      c.wWas = c.s.w;
      c.noseWas.copy(c.s.nose);
    }
  }

  /** The way round the carrier from `p` to `T` (world), for a cheap ship: the next waypoint (world) while the straight
   *  line would go through her hull, else null. The real pilot's sums (pilot.mjs `route`, round her hull's boxes
   *  `m` metres clear), worked out once a second of game time and kept on `o` (a flight, or a craft coming home). */
  roundHer(o, p, T, m, dt, st = null) {
    const C = this.G.C;
    this.keep ??= keepOut(this.G.L);
    if ((o.wpT = (o.wpT ?? 0) - dt) <= 0 || (o.wp && C.frame.localToWorld(o.wp.clone()).distanceTo(p) < m + 10)) {
      o.wpT = 1;
      const a = C.frame.worldToLocal(p.clone()), b = C.frame.worldToLocal(T.clone());
      const r = route(this.keep, a, b, m) ?? route(this.keep, a, b, m / 3);
      // The first of its waypoints (not the end) further off than "reached": the push out of her keep-out comes first.
      const was = o.wp;
      o.wp = r?.slice(0, -1).find((q) => q.distanceTo(a) > m + 10) ?? null;
      // A new point to fly to (or none: on to the real one): her mover plans afresh, not mid-flip for the old one.
      if (st && (was ? !o.wp || was.distanceTo(o.wp) > 1 : !!o.wp)) st.ph = 'plan';
    }
    return o.wp ? C.frame.localToWorld(o.wp.clone()) : null;
  }

  startLanding(c) {
    if (c.kind === 'tanker') return this.tankers.startLanding(c);
    const w = c.mesh, h = c.home;
    this.G.C.obj.updateMatrixWorld(true);
    h.parent.attach(w);
    const p0 = w.position.clone();
    let pts;
    if (c.bay) {
      const below = h.pos.clone().add(_b.set(0, -(c.bay.drop ?? 16), 0));
      pts = [p0, p0.clone().lerp(below, 0.5), below, h.pos.clone()];
    } else if (c.kind === 'fighter') {
      const hover = h.pos.y + this.G.L.fighter.launch.lift, o = c.outward, G = Math.abs(this.G.L.fighter.landing.gate[0]);
      pts = [p0, new THREE.Vector3(o * G, (p0.y + hover) / 2, h.pos.z), new THREE.Vector3(h.pos.x + o * 8, hover, h.pos.z), new THREE.Vector3(h.pos.x, hover, h.pos.z), h.pos.clone()];
      foldWings(w, 1);
    } else pts = [p0, new THREE.Vector3(c.spec.out * Math.abs(c.spec.clear), h.pos.y, h.pos.z), h.pos.clone()];
    c.path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    c.pathT = c.bay ? Math.max(8, Math.min(30, c.path.getLength() / 6)) : Math.max(6, Math.min(c.kind === 'frigate' ? 60 : 40, c.path.getLength() / (c.kind === 'fighter' ? 18 : c.kind === 'frigate' ? SLIP : 2.5)));
    c.q0 = w.quaternion.clone();
    c.state = 'landing';
    c.t = 0;
    c.s = null;
  }

  landFrame(c, dt) {
    if (c.kind === 'tanker') return this.tankers.landFrame(c, dt);
    c.t += dt;
    const k = Math.min(1, c.t / c.pathT), w = c.mesh;
    w.position.copy(c.path.getPointAt(smooth(k)));
    w.quaternion.slerpQuaternions(c.q0, c.home.quat, smooth(Math.min(1, k * 1.4)));
    if (c.kind === 'fighter' && !c.bay) setGear(w, k > 0.5 ? 1 : 0);
    if (c.bay) c.bay.set?.(Math.max(0, (k - 0.85) / 0.15)); // the arms come down onto her back as she rises in
    if (k < 1) return;
    w.position.copy(c.home.pos);
    w.quaternion.copy(c.home.quat);
    c.state = 'parked';
    c.ready = false;
    c.rearmT = this.rearmOf(c) * (this.rearmK ?? 1); // the flight department's training (crew-life.mjs, phase 7)
    // The deck crew patch her up enough to fly; in a frigate's bay there is nobody to (the carrier's crew, at her mooring).
    if (!c.bay) c.hull = Math.max(c.hull, c.hullMax * 0.5);
    if (c.kind === 'fighter' && !c.bay) this.G.C.bus?.emit('landed', { pad: c.pad, cheap: true });
  }

  // --- fighting, cheaply ---------------------------------------------------------------------------------------------

  fight(dt) {
    const foes = this.foes().filter((f) => f.kind === 'raider' || f.kind === 'bandit' || f.kiln);
    const FX = this.G.skirmish;
    if (!foes.length) {
      if (FX) for (const u of this.groups) for (const c of u.crafts) if ((c.kind === 'cutter' || c.kind === 'frigate') && c.out && !c.real) FX.aim(c.mesh, null, dt);
      return;
    }
    const g = this.G.guns;
    for (const u of this.groups) {
      const told = u.step?.move === 'attack' || u.step?.move === 'strike' ? u.step.foe : null;
      for (const c of u.crafts) {
        if (!c.out || c.real || c.state === 'lost') continue;
        const p = c.pos(_a);
        const gun = GUNS[c.bomber ? 'skua' : c.kind];
        const turrets = c.kind === 'cutter' || c.kind === 'frigate';
        // What she may shoot at: HOLD nothing; TIGHT what she was told, her own target in a fight, and anything
        // shooting at us near her (self-defence); FREE any foe in reach.
        const may = (f) => u.weapons === 'free' || f.id === told || f.id === c.tgtId || (this.hostile(f) && f.p.distanceTo(p) < gun.range * 1.2);
        let F = null, fd = Infinity;
        if (u.weapons !== 'hold' && c.ammo > 0) {
          if (gun.fixed) {
            // Fixed guns fire along her nose: at her target while it is in her sights (tactics.mjs `dogfight`), else at
            // a foe that happens to be in front of her.
            if (c.df?.onTarget && c.aimAt) (F = c.aimAt), (fd = F.p.distanceTo(p));
            else if (c.s) for (const f of foes) {
              const d = f.p.distanceTo(p);
              if (d < gun.range && d < fd && may(f) && _b.copy(f.p).sub(p).normalize().dot(c.s.nose) > Math.cos(gun.cone)) (F = f), (fd = d);
            }
          } else {
            // A turret bears all round: the one she was told first, else the nearest she may.
            const T = told && foes.find((f) => f.id === told);
            if (T && T.p.distanceTo(p) < gun.range) (F = T), (fd = T.p.distanceTo(p));
            else for (const f of foes) {
              const d = f.p.distanceTo(p);
              if (d < gun.range && d < fd && may(f)) (F = f), (fd = d);
            }
          }
        }
        // Her turrets train on it as she goes (skirmish.mjs), whether or not this is the moment they fire.
        if (turrets && FX) FX.aim(c.mesh, F ? F.p : told ? foes.find((f) => f.id === told)?.p ?? null : null, dt);
        if (!F || (c.gunT -= dt) > 0) continue;
        c.gunT = gun.every;
        const rounds = Math.min(c.ammo, Math.max(1, Math.round(gun.rate * gun.every * (c.turrets ?? 1))));
        c.ammo -= rounds;
        // The pilot's (or the cutter's gunner's) training: `pilotK` (crew-life.mjs, phase 7), ×1 by default. Worse
        // across a fast-crossing line; a ship is a bigger target than a fighter.
        const rh = _b.copy(F.p).sub(p).normalize(), vs = c.s?.v ?? c.v, rv = _c.copy(F.v).sub(vs);
        const crossing = rv.addScaledVector(rh, -rv.dot(rh)).length();
        const big = F.kind === 'raider' || F.kind === 'crucible' || F.kind === 'cleaver' ? 1.6 : 1;
        const chance = Math.min(0.9, hitChance(gun.base, fd, gun.range, turrets ? crossing * 0.7 : crossing) * big * (this.pilotK?.(c) ?? 1));
        let hits = 0;
        for (let i = 0; i < rounds; i++) if (this.rand() < chance) hits++;
        // The part a round meets is the one facing her (from astern, a Cleaver's drive).
        const at = F.ref.K?.size ? F.p.clone().addScaledVector(rh, -Math.max(...F.ref.K.size) * 0.4) : F.p.clone();
        // A big ship of theirs shot from abaft her beam: our gunners lay on her drive, to stop her for boarding
        // (design/TACTICS.md "Taking a ship"), not on whatever part is nearest (her keel: she breaks up, no prize).
        const U = F.ref, astern = F.kiln && (F.kind === 'cleaver' || F.kind === 'crucible') && F.nose && U.parts?.drive?.hp > 0 && rh.dot(F.nose) > Math.cos(1.3);
        if (hits && F.kiln) U.kiln.hit(U, hits * gun.dmg, { from: p.clone(), at, part: astern ? 'drive' : null });
        else if (hits) g.foeHit(F.ref, F.p.clone(), hits * gun.dmg, false, true);
        FX?.shot({ from: gun.fixed && c.s ? _c.copy(p).addScaledVector(c.s.nose, 6) : p, to: F.p, vFrom: vs, vTo: F.v, kind: gun.fixed ? 'cannon' : 'turret', n: rounds, hit: hits, side: 'ours', mesh: turrets ? c.mesh : null, scale: c.kind === 'frigate' ? 1.6 : c.kind === 'cutter' ? 1 : 0.6 });
      }
    }
    // Theirs fire back: each of them once a second, at the nearest of ours in reach (the one you fly is the real
    // weapons' business). The raider's turrets are laid for a ship: against a fighter they hit a third as often.
    const ours = [];
    for (const u of this.groups) for (const c of u.crafts) if (c.out && !c.real && c.state !== 'lost') ours.push(c);
    const T = (this.foeT ??= new Map());
    for (const f of foes) {
      if (f.kiln) continue; // the Kiln fire for themselves (kiln.mjs)
      const left = (T.get(f.id) ?? 0) - dt;
      if (left > 0) {
        T.set(f.id, left);
        continue;
      }
      T.set(f.id, 1);
      const K = GUNS[f.kind];
      let c = null, cd = Infinity;
      for (const o of ours) {
        const d = f.p.distanceTo(o.pos(_a));
        if (d < K.range && d < cd) (c = o), (cd = d);
      }
      if (!c || c.state === 'lost') continue;
      const k = K.base * (1 - cd / K.range) * (c.kind !== 'fighter' ? 1.5 : f.kind === 'raider' ? 0.35 : 1);
      let hits = 0;
      for (let i = 0; i < Math.round(K.rate); i++) if (this.rand() < k) hits++;
      this.G.skirmish?.shot({ from: f.p, to: c.pos(_b), vFrom: f.v, vTo: c.s?.v ?? c.v, kind: f.kind === 'raider' ? 'turret' : 'cannon', n: Math.round(K.rate), hit: hits, side: 'theirs', scale: f.kind === 'raider' ? 1.2 : 0.6 });
      if (!hits) continue;
      c.hull -= hits * K.dmg;
      if (c.hull <= 0) this.lose(c);
    }
  }

  lose(c) {
    const p = c.pos(new THREE.Vector3()), g = this.G.guns;
    c.state = 'lost';
    c.hull = 0;
    c.mesh.visible = false;
    if (this.G.skirmish) this.G.skirmish.boom(p, { size: c.kind === 'frigate' ? 70 : c.kind === 'cutter' ? 40 : 18, v: c.s?.v ?? c.v, kind: c.kind === 'fighter' || c.kind === 'tanker' ? 'craft' : 'ship' });
    else g.flash?.(p, c.kind === 'frigate' ? 70 : c.kind === 'cutter' ? 40 : 18, '#ffb050', 1), g.flash?.(p, 8, '#ffffff', 0.25);
    g.sfx?.play?.('boom', g.ear ? Math.min(900, g.ear.distanceTo(p) * 0.5) : 700, 25);
    this.G.say?.(`${c.name} is down.`);
    this.log.push({ t: Math.round(this.time), lost: c.id });
    // A frigate going down takes her fighter with her if she is in her bay.
    for (const r of c.group.carries?.crafts ?? []) if (r.state === 'parked' || r.state === 'launch' || r.state === 'landing') (r.state = 'lost'), (r.hull = 0);
  }

  // --- bombers: the Strike order (design/PLAYABLE.md, "The Skua") ----------------------------------------------------

  /** Seconds on her pad before a craft is ready again: a Skua's rails take longer than a fighter's turnaround. */
  rearmOf(c) {
    return c.bomber ? this.G.L.skua?.rearm?.cheap ?? REARM : REARM;
  }

  /** A Skua's rails (her model's `userData.rails`: weapons/mattocks.mjs keeps them for the one you fly, the same). */
  railsOf(c) {
    return (c.mesh.userData.rails ??= Array(this.G.L.skua?.mattock?.count ?? 0).fill(true));
  }

  railsLeft(c) {
    return c.bomber ? this.railsOf(c).filter(Boolean).length : 0;
  }

  railsFill(c) {
    const r = this.railsOf(c);
    r.fill(true);
    c.mesh.userData.mattocks?.forEach((m) => m && (m.visible = true));
  }

  /** What a strike step aims at: `{ foe` (weapons/mattocks.mjs `aimFoes`), `part` (its aim point), `at` (world) } or null. */
  strikeTarget(s) {
    const foe = this.G.guns?.aimFoes?.().find((x) => x.key === s.foe);
    const part = foe?.aims.by[s.part];
    if (!part) return null;
    foe.obj.updateWorldMatrix(true, false);
    return { foe, part, at: foe.obj.localToWorld(new THREE.Vector3(...part.at)) };
  }

  /** The cheap bombers' releases: each out within reach of the part and not opening on her holds her nose on it for the
   *  Mattock's `lock` s, then they release in turn, `gap` s apart, as many as the part still needs and `spare` more (its
   *  hits less those already on it and those on their way: one shot down in its last kilometre is made good). */
  strikeFire(g, A, F, dt) {
    const K = this.G.L.skua.mattock, guns = this.G.guns;
    // Within reach and not opening on her faster than `STRIKE.opening` (a Mattock has its own drive: closing is fine).
    const ready = g.crafts.filter((c) => {
      if (!c.out || c.real || !this.railsLeft(c)) return false;
      const to = _b.subVectors(A.at, c.pos(_c)), d = to.length();
      return d < K.range * 0.92 && -_c.copy(c.v).sub(F.v).dot(to) / Math.max(1, d) < STRIKE.opening;
    });
    const flying = guns.torps.filter((t) => !t.dead && t.mattock && t.mattock.foe === A.foe && t.mattock.part === A.part.id).length;
    const need = (A.part.hits ?? 1) - A.part.got + STRIKE.spare - flying; // a salvo: one alone meets all her point defence
    const tag = `${A.part.name.toLowerCase()}`;
    if (!ready.length) {
      g.strikeLockT = 0;
      if (flying) g.note = `strike: ${flying} Mattock${flying > 1 ? 's' : ''} on the way to her ${tag}`;
      return;
    }
    if ((g.strikeLockT = (g.strikeLockT ?? 0) + dt) < K.lock) return void (g.note = `strike: locking on her ${tag}`);
    g.strikeGapT = (g.strikeGapT ?? 0) - dt;
    if (need <= 0) return void (g.note = `strike: ${flying} Mattock${flying > 1 ? 's' : ''} on the way to her ${tag}`);
    if (g.strikeGapT > 0) return;
    g.strikeN = ((g.strikeN ?? -1) + 1) % ready.length;
    this.fireFrom(ready[g.strikeN], A);
    g.strikeGapT = STRIKE.gap;
    g.note = `strike: Mattock away at her ${tag}`;
  }

  /** One Mattock off cheap craft `c`'s next loaded rail at `A` (weapons/mattocks.mjs `launchMattock`). */
  fireFrom(c, A) {
    const K = this.G.L.skua.mattock, w = c.mesh, rails = this.railsOf(c), k = rails.findIndex(Boolean);
    if (k < 0) return;
    w.updateWorldMatrix(true, false);
    const p = w.localToWorld(new THREE.Vector3(...K.rails[k]));
    const down = _b.set(0, -1, 0).transformDirection(w.matrixWorld);
    this.G.guns.launchMattock({ p, vel: c.v.clone().addScaledVector(down, K.push), q: w.getWorldQuaternion(new THREE.Quaternion()), K, foe: A.foe, part: A.part, by: c.id });
    rails[k] = false;
    if (w.userData.mattocks?.[k]) w.userData.mattocks[k].visible = false;
    this.log.push({ t: Math.round(this.time), id: c.id, mattock: A.part.id });
  }

  /** The strike is over: on to the next strike if there is one and Mattocks left, else home. */
  strikeOver(g, why) {
    const left = g.crafts.some((c) => c.out && this.railsLeft(c));
    const say = { out: 'target is out', empty: 'rails empty', gone: 'target gone', 'no part': 'no such part on her' }[why] ?? why;
    g.strikeLockT = 0;
    if (g.plan[1]?.move === 'strike' && left) {
      this.G.say?.(`${g.short}: ${say}. On to the next.`);
      return this.next(g);
    }
    g.plan = [{ move: 'recover', t: this.time }, ...g.plan.slice(1).filter((st) => st.move !== 'strike')];
    this.begin(g);
    this.G.say?.(`${g.short}: ${say}. Turning for home.`);
  }

  /** The real Skua's AI pilot is done with its strike (skua-crew.mjs). */
  strikeDone(fi, why) {
    const g = this.realGroup();
    if (g?.step?.move === 'strike') this.strikeOver(g, why);
  }

  /** The flight the craft you are in belongs to. */
  realGroup() {
    return this.groups.find((g) => g.kind === 'flight' && g.crafts.some((c) => c.real)) ?? null;
  }

  /** Where flight `g`'s step wants her lead now, for a real lead's own pilot (skua-crew.mjs `pilot`): `{ move, T, vT,
   *  hold, F` (the foe, for an attack or a strike), `foe, part }`. As `groupFrame` works it out for a cheap lead. */
  goalFor(g) {
    if (!g) return null;
    const s = g.step, lead = g.lead;
    const vT = new THREE.Vector3();
    if (!s || s.move === 'hold' || s.move === 'launch') {
      if (lead) g.holdAt ??= lead.pos(new THREE.Vector3());
      return { move: s?.move ?? 'hold', hold: true, T: g.holdAt, vT };
    }
    if (s.move === 'recover') return { move: 'recover' };
    if (s.move === 'move') return { move: 'move', T: s.at.clone(), vT };
    if (s.move === 'attack' || s.move === 'strike') {
      const F = this.foe(s.foe);
      if (!F) return { move: 'hold', hold: true, T: lead?.pos(new THREE.Vector3()) ?? null, vT };
      const T = (lead?.pos(new THREE.Vector3()) ?? F.p.clone()).sub(F.p);
      if (T.lengthSq() < 1) T.set(1, 0, 0);
      T.setLength(s.move === 'attack' ? 900 : this.G.L.skua.mattock.range * STRIKE.stand).add(F.p);
      return { move: s.move, T, vT: vT.copy(F.v), F, foe: s.foe, part: s.part };
    }
    if (s.move === 'escort') {
      const of = this.posOfUnit(s.of);
      if (!of) return null;
      return { move: 'escort', T: of.add(s.off ?? vT), vT: this.velOfUnit(s.of, new THREE.Vector3()) };
    }
    if (s.move === 'salvage') {
      const p = this.G.missions?.posOfThing(s.thing);
      return p ? { move: 'move', T: s.off ? p.add(s.off) : p, vT: this.G.missions.velOfThing(s.thing, vT) } : null;
    }
    return null;
  }

  /** A lost craft replaced (missions.mjs, the long burn): a new one on her pad or cradle, whole and full. */
  restore(c) {
    if (c.state !== 'lost') return;
    const h = c.home;
    h.parent.attach(c.mesh);
    c.mesh.position.copy(h.pos);
    c.mesh.quaternion.copy(h.quat);
    c.mesh.visible = true;
    if (c.bay) foldWings(c.mesh, 0), setGear(c.mesh, 0), c.bay.set?.(1);
    else if (c.kind === 'fighter') foldWings(c.mesh, 1), setGear(c.mesh, 1);
    if (c.bay) c.missiles = c.missilesMax;
    c.berth?.P?.fittings?.snap(true);
    Object.assign(c, { state: 'parked', s: null, t: 0, ready: true, rearmT: 0, hull: c.hullMax, ammo: c.ammoMax, prop: 1 });
    if (c.bomber) this.railsFill(c);
    c.v.set(0, 0, 0);
  }

  // --- the one you fly -----------------------------------------------------------------------------------------------

  /** Why a frigate's fighter can't drop or be taken up now (her frigate casting off, coming alongside or lost), or null. */
  riderWhy(c) {
    const m = this.motherOf(c), name = c.group.mother?.name ?? 'frigate';
    if (!m || m.state === 'lost') return `the ${name} is lost`;
    if (m.state === 'launch') return `the ${name} is casting off`;
    if (m.state === 'landing') return `the ${name} is coming alongside`;
    return null;
  }

  /** A frigate's fighter as the real fighter flies her (fighter.mjs `board(i, rider)`): her bay, and her frigate. */
  riderOf(c) {
    return {
      craft: c, obj: c.mesh, bay: c.bay, home: c.home, outward: c.outward, name: c.group.mother?.name ?? 'frigate',
      vel: () => this.motherVel(c), ok: () => !this.riderWhy(c), why: () => this.riderWhy(c)
    };
  }

  /** Out of a frigate's fighter in her bay, up through the hatch over her canopy: across to the frigate's page, into her
   *  fighter pilot (her `Fighter pilot` post, roster.mjs `post:<station index>`). */
  climbUp(c) {
    const fg = c.group.mother, SL = fg?.berth?.P?.L;
    const k = (SL?.stations ?? []).findIndex((s) => s.post === 'Fighter pilot');
    if (!fg) return this.G.say?.('Her frigate is not there.');
    this.crossToFrigate(fg, k >= 0 ? `post:${k}` : null, `Canopy up, through the hatch and up into the ${fg.name}.`);
  }

  /** Why you can't go into fighter `c`'s pilot now, or null if you can. */
  canBoard(c) {
    const F = this.G.fighter;
    if (c?.bay) {
      if (c.state === 'lost') return `${c.name} is lost.`;
      if (c.state === 'launch' || c.state === 'landing') return `${c.name} is ${c.state === 'launch' ? 'dropping from her bay' : 'rising into her bay'}: a moment.`;
      const why = c.state === 'parked' ? this.riderWhy(c) : null;
      if (why) return `Not while ${why}: a moment.`;
      if (F?.obj && F.obj !== c.mesh && !F.flying && F.phase !== 'seated') return 'The other fighter is launching or landing: a moment.';
      return F ? null : 'She is not a fighter of this ship.';
    }
    if (!c || c.kind !== 'fighter' || !F) return 'She is not a fighter of this ship.';
    if (c.state === 'lost') return `${c.name} is lost.`;
    if (c.state === 'launch' || c.state === 'landing') return `${c.name} is ${c.state === 'launch' ? 'launching' : 'landing'}: a moment.`;
    if (F.obj && F.obj !== c.mesh && !F.flying && F.phase !== 'seated') return 'The other fighter is launching or landing: a moment.';
    return null;
  }

  /** Into fighter `c`'s cockpit (possess.mjs: going into her pilot). On her pad: seated, as boarding her does. Out in
   *  space: the real fighter takes her over where the cheap model had her. Returns a reason she can't, or null. */
  board(c) {
    const { G } = this, F = G.fighter;
    const why = this.canBoard(c);
    if (why) return why;
    if (F.obj && F.obj !== c.mesh) {
      // Someone (you, by hand) is in another: she flies on with her flight, or is climbed out of on her pad.
      if (F.flying) this.swapOut();
      else G.seats.fighter.leave();
    }
    if (c.real) return G.setMode('fighter'), null;
    const rider = c.bay ? this.riderOf(c) : null;
    if (c.state === 'parked') {
      G.seats.fighter.board(c.pad, rider);
      c.real = true;
      return null;
    }
    // Out: the real fighter, where she is, as fast as she goes.
    const w = c.mesh, wp = w.position.clone(), wq = w.quaternion.clone();
    const tank = G.L.fighter.flight.tank;
    w.userData.prop = { main: tank.main * c.prop, rcs: tank.rcs * c.gas };
    c.home.parent.add(w);
    w.position.copy(c.home.pos);
    w.quaternion.copy(c.home.quat);
    F.board(c.pad, rider);
    G.guns.fdmg?.attach(F.obj);
    if (!rider) G.approach?.setPad(F.home.pos.z, F.out);
    G.cockpit?.attach(F.obj);
    F.scene.add(w);
    w.position.copy(wp);
    w.quaternion.copy(wq);
    w.updateMatrixWorld(true);
    F.body.vel.copy(c.s.v);
    F.body.ang.set(0, 0, 0);
    F.flight.aim.copy(wq);
    F.flight.popLock?.fill(0);
    F.flight.online = true;
    F.powerT = 99;
    F.phase = 'flying';
    F.gear = F.gearWant = 0;
    F.wings = F.wingsWant = 0;
    F.canopy = F.canopyWant = 0;
    F.stick.x = F.stick.y = 0;
    c.real = true;
    G.setMode('fighter');
    return null;
  }

  /** Out of the fighter you fly, while she flies on: the cheap model has her again, flying her flight's orders.
   *  Returns the craft (or null if you were not flying one). */
  swapOut() {
    const { G } = this, F = G.fighter;
    if (!F?.flying || !F.obj) return null;
    const c = this.groups.flatMap((g) => g.crafts).find((x) => x.mesh === F.obj);
    if (!c) return null;
    const w = F.obj;
    c.s = Mover.state(w.position, F.body.vel, _a.set(0, 0, -1).applyQuaternion(w.quaternion));
    c.prop = Math.max(0, Math.min(1, F.flight.prop.main / G.L.fighter.flight.tank.main));
    c.gas = Math.max(0, Math.min(1, F.flight.prop.rcs / G.L.fighter.flight.tank.rcs));
    c.state = 'out';
    c.real = false;
    G.cockpit?.detach();
    F.fx.detach();
    F.audio?.powerDown();
    F.phase = 'parked';
    F.index = -1;
    F.obj = null;
    F.rider = null;
    c.group.holdAt = null;
    this.yours = c;
    return c;
  }

  // --- crews, for possession -----------------------------------------------------------------------------------------

  /** The flights' pilots, as roster entries (roster.mjs): `seat: 'fighter'`, `craft` her id. */
  pilots() {
    const out = [];
    for (const g of this.groups) {
      if (g.kind !== 'flight') continue;
      for (const c of g.crafts) {
        // A frigate's fighter's pilot is one of the frigate's posts too (aboard her, on repairs until she flies); from
        // here you go into her cockpit, in the bay or out where she flies.
        out.push({ key: `pilot:${c.id}`, m: null, name: c.name, dept: 'flight', job: g.rider ? `Fighter pilot, the ${g.mother?.name ?? 'frigate'}` : `Fighter pilot, ${g.name}`, room: null, seg: null, person: null, seat: 'fighter', craft: c.id, watch: 'On the flying list', where: this.whereOf(c), doing: this.doingOf(c) });
      }
    }
    return out;
  }

  /** A cutter's crew, from her layout's stations (each names its person): to go into, across to her page. */
  /** Someone not loaded on this page (a cutter's hand): their file, read once; null until it comes. */
  far(id) {
    const F = (this.farPeople ??= new Map());
    if (!F.has(id)) F.set(id, null), fetchJson(`content/people/${id}.json`).then((f) => F.set(id, f), () => {});
    return F.get(id);
  }

  crewOf(g) {
    const SL = g.berth?.P.L, ship = g.berth?.spec?.ship ?? SL?.id ?? 'cutter';
    // A cutter's crew are named people; a frigate's are her posts (a hand at each, roster.mjs `post:<station index>`).
    return (SL?.stations ?? []).map((s, k) => {
      if (s.hostile || (!s.person && g.kind !== 'frigate')) return null;
      if (!s.person) return { key: `post:${k}`, name: s.post ?? 'Hand', job: s.room ? (SL.compartments?.find((c) => c.id === s.room)?.name ?? '') : '', dept: s.dept ?? 'crew', ship, craft: g.crafts[0].id };
      const p = this.people.get(s.person) ?? this.far(s.person);
      return { key: `officer:${s.person}`, name: p?.name ?? s.person, job: s.post ?? p?.job ?? 'Crew', dept: p?.dept ?? 'crew', ship, craft: g.crafts[0].id };
    }).filter(Boolean);
  }

  whereOf(c) {
    const fr = c.kind === 'frigate', home = c.bay ? `In her bay under the ${c.group.mother?.name ?? 'frigate'}` : fr ? 'At her mooring' : c.kind === 'cutter' ? 'On her cradle' : c.kind === 'tanker' ? 'On her stand' : 'On her pad';
    if (c.bay && c.state === 'launch') return 'Dropping from her bay';
    if (c.kind === 'tanker' && c.state === 'parked') return c.ready ? (c.spot.home ? home : 'Out on a rescue from the cockpit') : `${home}, filling`;
    if (c.bay && c.state === 'landing') return 'Rising into her bay';
    if (c.state === 'parked') return c.ready ? home : `${home}, refuelling`;
    if (c.state === 'lost') return 'Lost';
    if (c.state === 'launch') return fr ? 'Casting off' : 'Launching';
    if (c.state === 'landing') return fr ? 'Coming alongside' : 'Landing';
    return `Out, ${km(c.pos(_a).distanceTo(this.G.C.obj.position))} from the carrier`;
  }

  doingOf(c) {
    if (c.real) return 'flown by you';
    if (c.state !== 'out') return this.whereOf(c).toLowerCase();
    return `${this.label(c.group.step, c.group)}${c.group.note ? ` · ${c.group.note}` : ''}`;
  }

  /** Across to a cutter's page to go into one of her crew (`key`). Out in space, her page starts her out there
   *  (`?out=`, main.mjs), at her place, velocity and attitude against the carrier. */
  crossTo(g, key) {
    if (g.kind === 'frigate') return this.crossToFrigate(g, key);
    const c = g.crafts[0], spec = g.berth.spec;
    if (c.state === 'lost') return this.G.say?.(`${c.name} is lost.`);
    if (c.state === 'launch' || c.state === 'landing') return this.G.say?.(`${c.name} is ${c.state === 'launch' ? 'launching' : 'coming aboard'}: a moment.`);
    const params = { host: this.G.ship_id, berth: spec.id, possess: key };
    if (c.state === 'out') {
      const { C, body } = this.G;
      C.obj.updateMatrixWorld(true);
      const p = C.frame.worldToLocal(g.berth.P.obj.getWorldPosition(new THREE.Vector3())); // her centre of mass
      const qi = C.frame.getWorldQuaternion(new THREE.Quaternion()).invert();
      const v = c.s.v.clone().sub(body.vel).applyQuaternion(qi);
      const q = qi.clone().multiply(c.mesh.quaternion);
      params.out = [...p.toArray(), ...v.toArray(), ...q.toArray()].map((x) => Math.round(x * 1000) / 1000).join(',');
      // What only a space walk brings in, adrift near her (missions.mjs `evaThings`): handed to her page (eva.mjs).
      // Her orders go with her (design/PLAYABLE.md): the hand at her helm flies what the map told her, so going into
      // her gunner is riding along, not taking her off her mission. `order`: home, hold, fight, or goto with `at` (a
      // point in the carrier's frame: a move's point, or alongside a mission's thing).
      Object.assign(params, this.orderFor(g));
      const things = this.G.missions?.evaThings?.(g.berth.P.obj.getWorldPosition(new THREE.Vector3()), 400);
      if (things) setEva(`${this.G.ship_id}/${spec.id}`, { things });
      // Sent to board a prize (design/COMMAND.md phase 9): her page has the prize, and the cutter docked to her
      // (`docked`, where the cheap model has her docked: her `out` is the docked pose) or flying in (`dock`: her crew
      // pilot docks her, docking.mjs).
      const P = g.step?.why === 'board' ? this.G.missions?.prizeFor?.(g) : null;
      if (P) {
        setPrize(P.rec);
        if (P.out) (params.out = P.out), (params.docked = 1);
        else params.dock = 1;
      }
    }
    goAboard(spec.ship, params, { line: `Across to the ${c.name.toLowerCase()}.` });
  }

  /** Across to a frigate's page (`?ship=<id>&host=<this ship>&mooring=<id>`, main.mjs): at her mooring, or out in space
   *  where the map has her (`out`: her centre of mass, velocity and attitude in this ship's frame, as a cutter's), with
   *  her orders for the hand at her helm. */
  crossToFrigate(g, key, line = null) {
    const c = g.crafts[0], spec = g.berth.spec;
    if (c.state === 'lost') return this.G.say?.(`The ${c.name} is lost.`);
    if (c.state === 'launch' || c.state === 'landing') return this.G.say?.(`The ${c.name} is ${c.state === 'launch' ? 'casting off' : 'coming alongside'}: a moment.`);
    const params = { host: this.G.ship_id, mooring: spec.id, ...(key ? { possess: key } : {}) };
    // Her fighter not in her bay (out, or lost): her page shows the bay empty (main.mjs, `?rider=out`).
    const rc = g.carries?.crafts[0];
    if (rc && rc.state !== 'parked') params.rider = 'out';
    if (c.state === 'out') {
      const { C, body } = this.G;
      C.obj.updateMatrixWorld(true);
      const p = C.frame.worldToLocal(g.berth.P.obj.getWorldPosition(new THREE.Vector3()));
      const qi = C.frame.getWorldQuaternion(new THREE.Quaternion()).invert();
      const v = c.s.v.clone().sub(body.vel).applyQuaternion(qi);
      const q = qi.clone().multiply(c.mesh.quaternion);
      params.out = [...p.toArray(), ...v.toArray(), ...q.toArray()].map((x) => Math.round(x * 1000) / 1000).join(',');
      Object.assign(params, this.orderFor(g));
    }
    goAboard(spec.ship, params, { line: line ?? `Across to the ${c.name}.` });
  }

  /** The unit going aboard ship `id` with `params` takes with her (`goAboard`): a cutter by her berth (`berth`, or
   *  `from` when a prize is boarded through her), a frigate by her mooring. Her own page and the way she comes back
   *  (`arrive`, or her cradle) say where she is, so `save` leaves her out. */
  awayFor(id, params = {}) {
    for (const g of this.groups) {
      const spec = g.berth?.spec;
      if (!spec || g.rider) continue;
      if (spec.ship === id && (params.berth === spec.id || params.mooring === spec.id)) return g.id;
      if (params.from && g.kind === 'cutter' && params.from === spec.id) return g.id;
    }
    return null;
  }

  /** What the fleet is doing, in this ship's frame, for the voyage (voyage.mjs `onLeave`, main.mjs): each group's plan
   *  and weapons, each craft's state, stores and, out, her place, velocity against this ship and attitude. Going
   *  across to another ship's page and back (design/PLAYABLE.md) finds them where they were; `load` puts it back. A
   *  craft launching is noted on her pad with her launch still to come; one landing, on her pad, rearming. */
  save(away = null) {
    const { C, body } = this.G;
    C.obj.updateMatrixWorld(true);
    const qi = C.frame.getWorldQuaternion(new THREE.Quaternion()).invert();
    const r3 = (v) => v.toArray().map((x) => Math.round(x * 1000) / 1000);
    const pt = (p) => r3(C.frame.worldToLocal(p.clone()));
    const dir = (d) => r3(d.clone().applyQuaternion(qi));
    const step = (st) => {
      const o = {};
      for (const [k, x] of Object.entries(st)) o[k] = x?.isVector3 ? { [k === 'at' ? 'pt' : 'dir']: k === 'at' ? pt(x) : dir(x) } : x;
      return o;
    };
    const groups = this.groups.map((g) => ({
      id: g.id, weapons: g.weapons, plan: g.plan.map(step), holdAt: g.holdAt ? pt(g.holdAt) : null,
      began: g.began, lastLaunch: g.lastLaunch ?? null, form: g.form ?? null, locked: g.locked ?? null,
      crafts: g.crafts.map((c) => {
        const o = { id: c.id, state: c.state === 'launch' ? 'parked' : c.state === 'landing' ? 'parked' : c.state, hull: c.hull, ammo: c.ammo, prop: c.prop, gas: c.gas, load: c.load ? { ...c.load } : undefined, missiles: c.missiles, ready: c.ready, rearmT: c.rearmT };
        if (c.state === 'landing') Object.assign(o, { ready: false, rearmT: this.rearmOf(c) * (this.rearmK ?? 1) });
        if (c.state === 'launch') Object.assign(o, { ready: true });
        if (c.state === 'out') {
          const w = c.mesh, v = (c.s?.v ?? c.v).clone().sub(body.vel);
          o.p = pt(w.getWorldPosition(new THREE.Vector3()));
          o.q = qi.clone().multiply(w.getWorldQuaternion(new THREE.Quaternion())).toArray().map((x) => Math.round(x * 1e5) / 1e5);
          o.v = dir(v);
          o.nose = c.s ? dir(c.s.nose) : null;
          o.ph = c.s?.ph ?? 'plan';
        }
        return o;
      })
    }));
    // What her page was told to fly (`orderFor`, as `crossTo` sent it), so `arrive` can tell whether it was changed there.
    const ag = away ? this.unit(away) : null;
    const sent = ag?.crafts[0]?.state === 'out' ? this.orderFor(ag) : null;
    // The formations: each one's shape, ships, point, facing and guide (its slots are worked out again from them).
    const forms = [...this.forms.values()].map((f) => ({
      id: f.id, shape: f.shape, members: f.members, at: pt(f.at), dir: dir(f.dir), phase: f.phase, t: f.t,
      guide: f.guide ? { p: pt(f.guide.p), v: dir(f.guide.v.clone().sub(body.vel)), nose: dir(f.guide.nose), ph: f.guide.ph, w: f.guide.w } : null
    }));
    return { ship: this.G.ship_id, time: this.time, away, sent, groups, forms, formN: this.formN };
  }

  /** Puts back what `save` noted (main.mjs, as this ship's page loads), all but the unit `away`, whose own way back
   *  says where she is. Her plan as the map had it is kept for `arrive` (`pending`). Her fighter, if she is a frigate,
   *  is put back like any other: in her bay she rode across with her (and is back with her), and out she was never on
   *  the frigate's page at all (before 28 November 2026 she was dropped, and came back clamped in the bay). */
  load(snap) {
    if (!snap?.groups) return;
    const { C, body } = this.G;
    C.obj.updateMatrixWorld(true);
    const qf = C.frame.getWorldQuaternion(new THREE.Quaternion());
    const pt = (a) => C.frame.localToWorld(new THREE.Vector3(...a));
    const dir = (a) => new THREE.Vector3(...a).applyQuaternion(qf);
    const planOf = (s) => (s.plan ?? []).map((st) => {
      const o = {};
      for (const [k, x] of Object.entries(st)) o[k] = x?.pt ? pt(x.pt) : x?.dir ? dir(x.dir) : x;
      return o;
    });
    this.time = snap.time ?? 0;
    this.pending = null;
    for (const s of snap.groups) {
      const g = this.byId.get(s.id);
      if (!g) continue;
      if (g.id === snap.away) {
        this.pending = { id: g.id, plan: planOf(s), weapons: s.weapons, sent: snap.sent ?? null };
        g.form = s.form ?? null; // still one of hers until she is back (`arrive`), but never held in her slot: her page flew her
        continue;
      }
      Object.assign(g, { weapons: s.weapons ?? g.weapons, began: s.began ?? 0, holdAt: s.holdAt ? pt(s.holdAt) : null, form: s.form ?? null, locked: s.locked ?? null });
      if (s.lastLaunch !== null && s.lastLaunch !== undefined) g.lastLaunch = s.lastLaunch;
      g.plan = planOf(s);
      for (const cs of s.crafts ?? []) {
        const c = g.crafts.find((x) => x.id === cs.id);
        if (!c) continue;
        Object.assign(c, { hull: cs.hull, ammo: cs.ammo, prop: cs.prop, gas: cs.gas ?? 1, missiles: cs.missiles, ready: cs.ready, rearmT: cs.rearmT ?? 0 });
        if (c.load && cs.load) Object.assign(c.load, cs.load);
        if (cs.state === 'lost') {
          this.G.scene.attach(c.mesh);
          Object.assign(c, { state: 'lost', hull: 0, s: null });
          c.mesh.visible = false;
        } else if (cs.state === 'out' && cs.p && cs.q && cs.v) {
          const w = c.mesh, q = qf.clone().multiply(new THREE.Quaternion(...cs.q).normalize());
          this.G.scene.attach(w);
          w.quaternion.copy(q);
          w.position.copy(pt(cs.p));
          const vel = dir(cs.v).add(body.vel);
          Object.assign(c, { state: 'out', t: 0, real: false });
          c.s = Mover.state(w.position, vel, cs.nose ? dir(cs.nose) : _c.set(0, 0, -1).applyQuaternion(q));
          c.s.ph = cs.ph ?? 'plan';
          c.v.copy(vel);
          if (c.kind === 'fighter') foldWings(w, 0), setGear(w, 0);
          if (c.bay) c.bay.set?.(0);
          if (c.kind === 'tanker') this.tankers.ensure(c);
          c.berth?.P?.fittings?.snap(false);
        }
      }
    }
    this.formN = snap.formN ?? this.formN;
    this.forms = new Map();
    for (const fs of snap.forms ?? []) {
      const us = (fs.members ?? []).map((id) => this.unit(id)).filter(Boolean);
      if (us.length < 2 || !fs.at || !fs.dir) continue;
      const d = dir(fs.dir).setY(0);
      if (d.lengthSq() < 1e-6) d.set(0, 0, -1);
      d.normalize();
      const f = { id: fs.id, shape: FORM_NAME[fs.shape] ? fs.shape : 'wedge', members: us.map((u) => u.id), at: pt(fs.at), dir: d, q: noseQuat(d), slots: new Map(), phase: fs.phase ?? 'form', guide: null, t: fs.t ?? 0 };
      this.layForm(f, us);
      if (fs.guide) {
        f.guide = Mover.state(pt(fs.guide.p), dir(fs.guide.v).add(body.vel), dir(fs.guide.nose), fs.guide.w ?? 0);
        f.guide.ph = fs.guide.ph ?? 'plan';
      }
      this.forms.set(f.id, f);
    }
  }

  /** The fleet flies on through the game time `secs` you spent aboard another ship (Richard, 28 November 2026: before,
   *  it stood still while you were away, so a flight coasting at 450 m/s came back 19 km short after 44 s). Run as this
   *  ship's page loads, after `load`, the missions and `arrive` (main.mjs): every group but those in `skip` (the ship you
   *  were aboard, whose own page flew her) steps its plan, launches, landings and rearming, with the bay
   *  doors and the moored frigates' fittings stepped too, so nothing waits on a door that never moved. No fighting: the
   *  raids stood still with you. Returns the seconds flown. */
  catchUp(secs, skip = []) {
    const n = Math.ceil(Math.min(secs, CATCH_UP.max) / CATCH_UP.step);
    if (!(n > 0)) return 0;
    const out = new Set(skip.filter(Boolean));
    const groups = this.groups.filter((g) => !out.has(g.id));
    const { G } = this, dt = CATCH_UP.step;
    for (let i = 0; i < n; i++) {
      this.time += dt;
      this.formsFrame(dt);
      for (const g of groups) this.groupFrame(g, dt);
      this.bay();
      G.doors?.frame(dt);
      G.moorings?.frame?.(dt);
    }
    this.log.push({ t: Math.round(this.time), id: 'fleet', move: `caught up ${Math.round(n * dt)} s` });
    return n * dt;
  }

  /** Back from her own page to the map (main.mjs `toHostMap`, `?view=space&from=`): unit `id` put out where she was,
   *  `out` ten numbers in this ship's frame as `crossTo` writes them (her centre of mass, her velocity against this
   *  ship, her attitude), or null if she lay at her cradle or mooring; and her helm's order in her page's words
   *  (`order` home, hold, fight, goto with `at`) given as the map's.
   *  Her page knows only those four, so an escort went across as a hold, a salvage as a goto, an attack as "fight" with
   *  no target, and any steps queued after lost. If she comes back with the order her page was sent (`pending.sent`,
   *  `load`), nobody changed it there, and the map's own plan is put back whole (`same`); an order changed aboard
   *  her is yours, and wins. */
  arrive(id, out, { order = 'hold', at = null } = {}) {
    const g = this.unit(id), c = g?.crafts?.[0];
    if (!c || c.state === 'lost' || !c.berth?.P) return null;
    const P = this.pending?.id === id ? this.pending : null;
    this.pending = null;
    // `keep`: her page says the map's plan goes on (a cutter docked to a prize, main.mjs `toHostMap`, `prizeToMap`).
    const same = P && (order === 'keep' || (P.sent ? !!out && order === P.sent.order && (order !== 'goto' || (at ?? []).join(',') === P.sent.at) : !out));
    if (out) {
      const { C, body } = this.G;
      C.obj.updateMatrixWorld(true);
      const qf = C.frame.getWorldQuaternion(new THREE.Quaternion());
      const q = qf.clone().multiply(new THREE.Quaternion(...out.slice(6, 10)).normalize());
      const com = C.frame.localToWorld(new THREE.Vector3(...out.slice(0, 3)));
      const w = c.mesh;
      this.G.scene.attach(w);
      w.quaternion.copy(q);
      w.position.copy(com).sub(c.berth.P.obj.position.clone().applyQuaternion(q)); // her layout's origin, from her centre of mass
      const vel = new THREE.Vector3(...out.slice(3, 6)).applyQuaternion(qf).add(body.vel);
      Object.assign(c, { state: 'out', t: 0, real: false });
      c.s = Mover.state(w.position, vel, _c.set(0, 0, -1).applyQuaternion(q));
      c.v.copy(vel);
      c.berth.P.fittings?.snap(false);
      g.holdAt = null;
    }
    g.locked = null; // her own page flew her: she comes back into her slot, if she has one, not snapped into it
    if (!same) this.leaveForm(g);
    if (same) {
      g.plan = P.plan;
      if (P.weapons) g.weapons = P.weapons;
      this.begin(g);
      const s = g.step;
      // Her target may not have lived through the crossing (a raid is not kept across pages): the nearest, below.
      if (!(s?.move === 'attack' && !this.foe(s.foe))) return this.log.push({ t: Math.round(this.time), id, move: `${s?.move ?? 'nothing'}, as before` }), g;
      g.plan = [];
    }
    if (!out) return g;
    const step = order === 'home' ? { move: 'recover' } : order === 'goto' && at ? { move: 'move', at: C_toWorld(this.G, at) } : { move: 'hold' };
    if (order === 'fight') {
      const foe = this.foes().filter((f) => f.kind === 'raider' || f.kind === 'bandit' || f.kiln).sort((a, b) => a.p.distanceTo(c.pos(_a)) - b.p.distanceTo(c.pos(_a)))[0];
      if (foe) return this.order(id, { move: 'attack', foe: foe.id });
    }
    return this.order(id, step);
  }

  /** The map's order for cutter group `g` in her own page's words (crew-orders.mjs `fromMap`): `{ order, at?, what? }`. */
  orderFor(g) {
    const s = g.step, C = this.G.C;
    const local = (p) => C.frame.worldToLocal(p.clone()).toArray().map((x) => Math.round(x)).join(',');
    if (!s || s.move === 'hold' || s.move === 'launch' || s.move === 'escort') return { order: 'hold' };
    if (s.move === 'recover') return { order: 'home' };
    if (s.move === 'attack') return { order: 'fight' };
    if (s.move === 'move') return { order: 'goto', at: local(s.at) };
    if (s.move === 'salvage') {
      const p = this.G.missions?.posOfThing(s.thing, new THREE.Vector3());
      if (!p) return { order: 'hold' };
      if (s.off) p.add(s.off);
      return { order: 'goto', at: local(p), what: this.label(s, g) };
    }
    return { order: 'hold' };
  }

  info() {
    return {
      carrier: { plan: this.carrier.plan.map((s) => s.move), pilot: this.G.pilot?.busy ? this.G.pilot.phase : null, weapons: this.weaponsOf(this.carrier) },
      groups: this.groups.map((g) => ({ id: g.id, plan: g.plan.map((s) => s.move), weapons: g.weapons, note: g.note, crafts: g.crafts.map((c) => ({ id: c.id, state: c.state, real: c.real, hull: Math.round(c.hull), ammo: c.ammo, ph: c.s?.ph ?? null, at: c.state === 'out' ? Math.round(c.pos(_a).distanceTo(this.G.C.obj.position)) : null })) })),
      log: this.log.slice(-10)
    };
  }
}

export { clockOf };
