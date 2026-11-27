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
// - **Foes** (`kind: 'foe'`): the raider and its bandits (weapons/), and torpedoes and missiles in flight. Read, never
//   flown: their velocity is measured from frame to frame.
//
// Orders (a plan of steps, done in turn, like the first game's orders.mjs): `move` (a point), `attack` (a foe),
// `escort` (one of ours), `launch`, `recover`, `hold`. A craft still on her pad that is given a move, an attack or an
// escort is launched first. Each unit has a weapons state, HOLD, TIGHT (only at what it was told to attack) or FREE.
//
// Fighting, cheaply: a craft out with its weapons not held fires bursts at a foe in its gun's reach (`GUNS`), the hits
// rolled on this file's own seeded numbers and put on the foe through the weapons' own `foeHit`, so a raider or a bandit
// dies the way it always does. Each foe fires back once a second at the nearest cheap craft in its reach (the raider's
// turrets, laid for a ship, hit a fighter a third as often). The real fighter is the weapons' own business
// (weapons/fighter-guns.mjs, bandits.mjs `wantsYou`).
//
// Nothing here runs until an order is given, so the scripted checks (tools/carrier-check.mjs) do not move.

import * as THREE from 'three';
import { Mover, PHASE_NAME, clockOf } from './flightplan.mjs';
import { foldWings } from '../ships.mjs';
import { setGear } from './fighter-model.mjs';
import { thrustersFromLayout } from './newton.mjs';
import { goAboard, setEva, setPrize } from '../core/voyage.mjs';
import { fetchJson } from '../core/ship.mjs';

export const WEAPONS = { hold: 'HOLD', tight: 'TIGHT', free: 'FREE', auto: 'AUTO' };
export const WEAPONS_WHY = {
  hold: 'not a shot',
  tight: 'only at what it was told to attack',
  free: 'at any foe in reach',
  auto: 'fire control follows the raid by itself'
};
export const MOVES = { move: 'Move', attack: 'Attack', escort: 'Escort', launch: 'Launch', recover: 'Recover', hold: 'Hold', salvage: 'Salvage' };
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
const GUNS = {
  fighter: { range: 1800, rate: 4.5, dmg: 3, every: 0.5, base: 0.65 },
  cutter: { range: 4200, rate: 1.2, dmg: 30, every: 1, base: 0.45 }, // her turret's reach and shell (cutter weapons.json `gun`)
  bandit: { range: 1800, rate: 4, dmg: 3, every: 1, base: 0.3 },
  raider: { range: 4000, rate: 2, dmg: 8, every: 1, base: 0.3 }
};
const LIFT_T = 1.6; // seconds off the pad (fighter.mjs)
const REARM = 25; // seconds on the pad to refuel and rearm a cheap fighter
const PUSH = 2.2; // m/s the cradle's arms reach (berth.mjs)
const STAGGER = 2.5; // seconds between launches in a flight
const smooth = (k) => k * k * (3 - 2 * k);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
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
    this.prop = 1;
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
    this.yours = null; // the craft you were in when you left her to the map (`swapOut`), to go back into
    this.bayMine = false; // the fleet opened the bay doors (and shuts them when it is done)
    this.log = [];
    this.carrier = { id: 'carrier', kind: 'carrier', name: G.L.name ?? 'Carrier', plan: [], weapons: 'auto' };
    this.makeFlights();
    this.makeCutters();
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
      const g = new Group({ id: f.id, kind: 'flight', name: `${f.name} flight`, short: f.name, side: f.side, colour: f.colour, mover: new Mover(spec), spec, crafts: [] });
      pads.forEach((pad, k) => {
        const mesh = C.fighters[pad];
        g.crafts.push(new Craft({
          id: `${f.id}-${k + 1}`, kind: 'fighter', name: `${f.name} ${k + 1}`, group: g, pad, slot: k, mesh,
          home: { parent: mesh.parent, pos: mesh.position.clone(), quat: mesh.quaternion.clone() },
          outward: f.side === 'port' ? -1 : 1, hullMax: this.G.L.weapons?.fighter?.hull ?? 100, ammoMax: this.G.L.weapons?.fighter?.rounds ?? 600,
          missiles: this.G.L.weapons?.missile?.rail ?? 2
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
      const spec = { aMain, thr: 0.75, alpha: 0.15, slack: 2, aJets: 1.5, vMax: 220, vJets: 12, hop: 380, tol: 8, short: 40, tauP: 3 };
      const name = `${SL.name ?? 'Cutter'} ${k + 1}`;
      const g = new Group({ id: `cutter-${b.spec.id}`, kind: 'cutter', name, short: name, side: b.spec.side, colour: '#9fe0b0', mover: new Mover(spec), spec, crafts: [], berth: b });
      g.crafts.push(new Craft({
        id: g.id, kind: 'cutter', name, group: g, berth: b, spec: b.spec, mesh: b.group, slot: 0,
        home: { parent: b.group.parent, pos: b.group.position.clone(), quat: b.group.quaternion.clone() },
        outward: b.spec.out ?? (b.spec.side === 'port' ? -1 : 1), hullMax: 400, ammoMax: (SL.weapons?.gun?.stock ?? 160) * (SL.weapons?.turrets?.length ?? 1), missiles: SL.weapons?.tubes?.length ?? 4
      }));
      this.add(g);
    });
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
    return out;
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
    // A craft on her pad given somewhere to go is launched first.
    const needsOut = step.move === 'move' || step.move === 'attack' || step.move === 'escort' || step.move === 'salvage';
    const steps = needsOut && !u.crafts.some((c) => c.out) && !(then && u.plan.some((s) => s.move === 'launch')) && u.crafts.some((c) => c.state === 'parked') ? [{ move: 'launch', t: this.time }, step] : [step];
    if (step.move === 'escort' && step.of) step.off = this.escortOffset(u, step.of);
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
    for (const c of u.crafts) if (c.s && c.s.ph === 'there') c.s.ph = 'plan';
    if (s?.move === 'attack' && u.weapons === 'hold') u.weapons = 'tight';
    if (u.lead?.s) u.lead.s.ph = 'plan';
  }

  /** Where an escort keeps station: on the side of the one escorted that she is on now, `d` metres off. */
  escortOffset(u, ofId) {
    const of = this.posOfUnit(ofId), from = this.posOfUnit(u.id);
    const d = u.kind === 'cutter' ? 2500 : 1500;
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
    if (s.move === 'move') return `move to a point ${km(s.at.distanceTo(this.G.C.obj.position))} from the carrier`;
    if (s.move === 'attack') return `attack the ${this.foe(s.foe)?.name.toLowerCase() ?? 'contact'}`;
    if (s.move === 'escort') return `escort the ${s.of?.startsWith('m:') ? this.G.missions?.thingName(s.of.slice(2)) ?? 'ship' : this.unit(s.of)?.name.toLowerCase() ?? 'carrier'}`;
    if (s.move === 'salvage') return `${s.why === 'scan' ? 'survey' : s.why === 'board' ? 'board' : 'salvage'} the ${this.G.missions?.thingName(s.thing) ?? 'thing'}`;
    return { launch: 'launch', recover: 'recover aboard', hold: 'hold station' }[s.move] ?? s.move;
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
    return `${bits.join(', ')}${u.note ? ` · ${u.note}` : ''}`;
  }

  // --- each frame ----------------------------------------------------------------------------------------------------

  frame(dt) {
    if (dt <= 0) return;
    this.time += dt;
    const { G } = this;
    this.syncReal();
    for (const f of this.foes()) if (f.ref.obj) this.velOf(f.ref, f.p);
    const any = this.groups.some((g) => g.plan.length || g.crafts.some((c) => c.state !== 'parked' && c.state !== 'lost' && !c.real) || g.crafts.some((c) => !c.ready));
    if (!any && !this.carrier.plan.length) return;
    // The carrier: a finished plan is done with.
    if (this.carrier.plan.length && !G.pilot?.busy) this.carrier.plan = [];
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
        if (!G.doors.openOn(c.spec?.side ?? g.side)) {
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
      if (c.state === 'launch' && !c.real) this.launchFrame(c, dt);
      else if (c.state === 'landing' && !c.real) this.landFrame(c, dt);
      else if (c.state === 'parked' && !c.ready && (c.rearmT -= dt) <= 0) (c.ready = true), (c.ammo = c.ammoMax), (c.prop = 1);
    }
    // Out: the lead flies the plan, the wingmen keep their slots (or, coming home, each flies to the gate in turn).
    const lead = g.lead;
    if (!lead) {
      if (s && (s.move === 'recover' || s.move === 'hold') && !g.crafts.some((c) => c.state === 'landing' || c.state === 'out')) this.next(g);
      return;
    }
    if (s?.move === 'recover') return this.recoverFrame(g, dt);
    const T = _a, vT = _b.set(0, 0, 0);
    let hold = false;
    if (!s || s.move === 'hold' || s.move === 'launch') {
      g.holdAt ??= lead.pos(new THREE.Vector3());
      T.copy(g.holdAt);
      hold = true;
    } else if (s.move === 'move') T.copy(s.at);
    else if (s.move === 'attack') {
      const F = this.foe(s.foe);
      if (!F) return this.next(g);
      const stand = g.kind === 'cutter' ? 3000 : 900;
      T.copy(lead.pos(_c)).sub(F.p);
      if (T.lengthSq() < 1) T.set(1, 0, 0);
      T.setLength(stand).add(F.p);
      vT.copy(F.v);
      g.target = F;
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
    if (!lead.real) {
      const d = g.mover.step(lead.s, T, vT, dt, { hold: hold && (!s || s.move !== 'escort') });
      if ((s?.move === 'escort' || s?.move === 'salvage') && lead.s.ph === 'there') lead.s.ph = 'jets'; // keep station on her: never "done"
      g.note = lead.s.ph === 'jets' && d < 200 ? (s ? '' : 'holding') : `${PHASE_NAME[lead.s.ph] ?? lead.s.ph} · ${km(d)} to go`;
      if (s?.move === 'move' && lead.s.ph === 'there') this.next(g);
      this.place(lead);
      lead.prop = Math.max(0, lead.prop - (lead.s.ph === 'burn' || lead.s.ph === 'brake' ? dt / 600 : lead.s.ph === 'jets' ? dt / 6000 : 0));
    } else g.note = 'flown by you';
    // The wingmen: in their slots off the lead.
    noseQuat(lead.s.nose, _q);
    let k = 1;
    for (const c of g.crafts) {
      if (c === lead || !c.out || c.real) continue;
      const slot = SLOTS[Math.min(k++, SLOTS.length - 1)];
      c.s ??= Mover.state(c.pos(), lead.s.v, lead.s.nose);
      c.s.p.set(...slot).applyQuaternion(_q).add(lead.s.p);
      c.s.v.copy(lead.real ? this.G.fighter.body.vel : lead.s.v);
      c.s.nose.copy(lead.s.nose);
      c.prop = lead.prop;
      this.place(c);
    }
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
    const busy = this.groups.some((g) => g.crafts.some((c) => (c.state === 'launch' || c.state === 'landing') && !c.real) || g.plan.some((s) => s.move === 'launch' || s.move === 'recover'));
    if (busy || this.G.fighter?.inHangar) return;
    this.G.doors.setBay(0);
    this.bayMine = false;
  }

  startLaunch(c) {
    c.state = 'launch';
    c.t = 0;
    c.s = null;
    if (c.kind === 'fighter') this.G.C.bus?.emit('launch', { pad: c.pad, cheap: true });
  }

  /** Off the pad and down the lane (a fighter), or out on the cradle's arms (a cutter); then hers in the world. */
  launchFrame(c, dt) {
    c.t += dt;
    const w = c.mesh, h = c.home;
    const ahead = _a.set(0, 0, -1).applyQuaternion(h.quat);
    let vLocal = 0, done = false;
    if (c.kind === 'fighter') {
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
      const s = Math.min(run, Math.max(0, PUSH * (c.t - 1)));
      w.position.copy(h.pos).add(_b.set(spec.out * s, 0, 0));
      ahead.set(spec.out, 0, 0);
      vLocal = PUSH;
      done = s >= run;
    }
    if (!done) return;
    // The hand-over: a body in the world with the carrier's velocity and the push she left with.
    const { C, body } = this.G;
    C.obj.updateMatrixWorld(true);
    const dir = ahead.clone().transformDirection(h.parent.matrixWorld);
    const vel = body.vel.clone().addScaledVector(dir, vLocal);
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
    const vT = this.G.body.vel;
    out.forEach((c, k) => {
      const gate = this.gateOf(c, new THREE.Vector3());
      if (k) gate.add(_c.set(c.outward * 120 * k, 40 * k, 0).applyQuaternion(this.G.C.obj.quaternion)); // waiting, off the gate
      c.s ??= Mover.state(c.pos(), c.v, _a.set(0, 0, -1).applyQuaternion(c.mesh.quaternion));
      const d = g.mover.step(c.s, gate, vT, dt, { hold: k > 0 && c.s.ph === 'jets' });
      this.place(c);
      if (!k) g.note = `${c.name}: ${PHASE_NAME[c.s.ph] ?? c.s.ph} · ${km(d)} to the gate`;
      if (!k && d < 60 && _a.copy(c.s.v).sub(vT).length() < 8) {
        if (!this.G.doors.openOn(c.spec?.side ?? g.side)) {
          if (this.jammed(c.spec?.side ?? g.side)) g.note = `${c.name}: waiting off the gate, her bay door is jammed`;
          return this.openBay();
        }
        this.startLanding(c);
      }
    });
  }

  startLanding(c) {
    const w = c.mesh, h = c.home;
    this.G.C.obj.updateMatrixWorld(true);
    h.parent.attach(w);
    const p0 = w.position.clone();
    let pts;
    if (c.kind === 'fighter') {
      const hover = h.pos.y + this.G.L.fighter.launch.lift, o = c.outward, G = Math.abs(this.G.L.fighter.landing.gate[0]);
      pts = [p0, new THREE.Vector3(o * G, (p0.y + hover) / 2, h.pos.z), new THREE.Vector3(h.pos.x + o * 8, hover, h.pos.z), new THREE.Vector3(h.pos.x, hover, h.pos.z), h.pos.clone()];
      foldWings(w, 1);
    } else pts = [p0, new THREE.Vector3(c.spec.out * Math.abs(c.spec.clear), h.pos.y, h.pos.z), h.pos.clone()];
    c.path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    c.pathT = Math.max(6, Math.min(40, c.path.getLength() / (c.kind === 'fighter' ? 18 : 2.5)));
    c.q0 = w.quaternion.clone();
    c.state = 'landing';
    c.t = 0;
    c.s = null;
  }

  landFrame(c, dt) {
    c.t += dt;
    const k = Math.min(1, c.t / c.pathT), w = c.mesh;
    w.position.copy(c.path.getPointAt(smooth(k)));
    w.quaternion.slerpQuaternions(c.q0, c.home.quat, smooth(Math.min(1, k * 1.4)));
    if (c.kind === 'fighter') setGear(w, k > 0.5 ? 1 : 0);
    if (k < 1) return;
    w.position.copy(c.home.pos);
    w.quaternion.copy(c.home.quat);
    c.state = 'parked';
    c.ready = false;
    c.rearmT = REARM * (this.rearmK ?? 1); // the flight department's training (crew-life.mjs, phase 7)
    c.hull = Math.max(c.hull, c.hullMax * 0.5); // the deck crew patch her up enough to fly
    if (c.kind === 'fighter') this.G.C.bus?.emit('landed', { pad: c.pad, cheap: true });
  }

  // --- fighting, cheaply ---------------------------------------------------------------------------------------------

  fight(dt) {
    const foes = this.foes().filter((f) => f.kind === 'raider' || f.kind === 'bandit');
    if (!foes.length) return;
    const g = this.G.guns;
    for (const u of this.groups) {
      for (const c of u.crafts) {
        if (!c.out || c.real || c.state === 'lost') continue;
        const p = c.pos(_a);
        // Ours fire.
        const gun = GUNS[c.kind];
        if (u.weapons !== 'hold' && c.ammo > 0 && (c.gunT -= dt) <= 0) {
          c.gunT = gun.every;
          const told = u.step?.move === 'attack' ? u.step.foe : null;
          let F = null, fd = Infinity;
          for (const f of foes) {
            if (u.weapons === 'tight' && f.id !== told) continue;
            const d = f.p.distanceTo(p);
            if (d < gun.range && d < fd) (F = f), (fd = d);
          }
          if (F) {
            const rounds = Math.min(c.ammo, Math.max(1, Math.round(gun.rate * gun.every)));
            c.ammo -= rounds;
            // The pilot's (or the cutter's gunner's) training: `pilotK` (crew-life.mjs, phase 7), ×1 by default.
            const chance = Math.min(0.9, (gun.base * (1 - fd / gun.range) + 0.08) * (F.kind === 'raider' ? 1.6 : 1) * (this.pilotK?.(c) ?? 1));
            let hits = 0;
            for (let i = 0; i < rounds; i++) if (this.rand() < chance) hits++;
            if (hits) g.foeHit(F.ref, F.p.clone(), hits * gun.dmg, false, true);
          }
        }
      }
    }
    // Theirs fire back: each of them once a second, at the nearest of ours in reach (the one you fly is the real
    // weapons' business). The raider's turrets are laid for a ship: against a fighter they hit a third as often.
    const ours = [];
    for (const u of this.groups) for (const c of u.crafts) if (c.out && !c.real && c.state !== 'lost') ours.push(c);
    const T = (this.foeT ??= new Map());
    for (const f of foes) {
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
      const k = K.base * (1 - cd / K.range) * (c.kind === 'cutter' ? 1.5 : f.kind === 'raider' ? 0.35 : 1);
      let hits = 0;
      for (let i = 0; i < Math.round(K.rate); i++) if (this.rand() < k) hits++;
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
    g.flash?.(p, c.kind === 'cutter' ? 40 : 18, '#ffb050', 1);
    g.flash?.(p, 8, '#ffffff', 0.25);
    g.sfx?.play?.('boom', g.ear ? Math.min(900, g.ear.distanceTo(p) * 0.5) : 700, 25);
    this.G.say?.(`${c.name} is down.`);
    this.log.push({ t: Math.round(this.time), lost: c.id });
  }

  /** A lost craft replaced (missions.mjs, the long burn): a new one on her pad or cradle, whole and full. */
  restore(c) {
    if (c.state !== 'lost') return;
    const h = c.home;
    h.parent.attach(c.mesh);
    c.mesh.position.copy(h.pos);
    c.mesh.quaternion.copy(h.quat);
    c.mesh.visible = true;
    if (c.kind === 'fighter') foldWings(c.mesh, 1), setGear(c.mesh, 1);
    Object.assign(c, { state: 'parked', s: null, t: 0, ready: true, rearmT: 0, hull: c.hullMax, ammo: c.ammoMax, prop: 1 });
    c.v.set(0, 0, 0);
  }

  // --- the one you fly -----------------------------------------------------------------------------------------------

  /** Why you can't go into fighter `c`'s pilot now, or null if you can. */
  canBoard(c) {
    const F = this.G.fighter;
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
    if (c.state === 'parked') {
      G.seats.fighter.board(c.pad);
      c.real = true;
      return null;
    }
    // Out: the real fighter, where she is, as fast as she goes.
    const w = c.mesh, wp = w.position.clone(), wq = w.quaternion.clone();
    const tank = G.L.fighter.flight.tank;
    w.userData.prop = { main: tank.main * c.prop, rcs: tank.rcs * Math.max(0.3, c.prop) };
    c.home.parent.add(w);
    w.position.copy(c.home.pos);
    w.quaternion.copy(c.home.quat);
    F.board(c.pad);
    G.guns.fdmg?.attach(F.obj);
    G.approach?.setPad(F.home.pos.z, F.out);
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
    c.state = 'out';
    c.real = false;
    G.cockpit?.detach();
    F.fx.detach();
    F.audio?.powerDown();
    F.phase = 'parked';
    F.index = -1;
    F.obj = null;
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
        out.push({ key: `pilot:${c.id}`, m: null, name: c.name, dept: 'flight', job: `Fighter pilot, ${g.name}`, room: null, seg: null, person: null, seat: 'fighter', craft: c.id, watch: 'On the flying list', where: this.whereOf(c), doing: this.doingOf(c) });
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
    const SL = g.berth?.P.L;
    return (SL?.stations ?? []).filter((s) => s.person).map((s) => {
      const p = this.people.get(s.person) ?? this.far(s.person);
      return { key: `officer:${s.person}`, name: p?.name ?? s.person, job: s.post ?? p?.job ?? 'Crew', dept: p?.dept ?? 'crew', ship: SL.id ?? 'cutter', craft: g.crafts[0].id };
    });
  }

  whereOf(c) {
    if (c.state === 'parked') return c.ready ? 'On her pad' : 'On her pad, refuelling';
    if (c.state === 'lost') return 'Lost';
    if (c.state === 'launch') return 'Launching';
    if (c.state === 'landing') return 'Landing';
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

  info() {
    return {
      carrier: { plan: this.carrier.plan.map((s) => s.move), pilot: this.G.pilot?.busy ? this.G.pilot.phase : null, weapons: this.weaponsOf(this.carrier) },
      groups: this.groups.map((g) => ({ id: g.id, plan: g.plan.map((s) => s.move), weapons: g.weapons, note: g.note, crafts: g.crafts.map((c) => ({ id: c.id, state: c.state, real: c.real, hull: Math.round(c.hull), ammo: c.ammo, ph: c.s?.ph ?? null, at: c.state === 'out' ? Math.round(c.pos(_a).distanceTo(this.G.C.obj.position)) : null })) })),
      log: this.log.slice(-10)
    };
  }
}

export { clockOf };
