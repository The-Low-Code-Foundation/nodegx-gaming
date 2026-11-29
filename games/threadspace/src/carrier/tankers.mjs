// Jet gas on the space map, and the two tankers as units of the fleet (design review after the 28 November 2026 play:
// D2 = A, three times the gas and a crossfeed reserve; D3 = the rescue tankers become ships you order).
//
// - **Gas, cheaply.** A cheap fighter (fleet.mjs `Craft`) keeps `prop` (her drive's propellant) and `gas` (her jets'),
//   each a share of her tanks (the layout's `fighter.flight.tank`). `burn` takes the gas her jets would use: `GAS.fight`
//   kg/s while she is fighting (a foe within `GAS.reach`, or her attack's target), less as she turns, hops or holds.
//   Dry of gas, it comes off her propellant at `flight.cross` times the burn, as the real crossfeed does (flight.mjs).
//   The real fighter, while you fly her, gives her numbers to her craft (fleet.mjs `syncReal`), so the map and the
//   cockpit agree.
// - **Bingo.** At `flight.bingo` of her gas a flight's lead calls bingo on the radio and her card goes amber. A flight
//   under the map's orders breaks off to the nearest tanker out within `rescue.map.reach` metres with gas to give
//   (a `refuel` step put in front of the rest of her plan, so she rejoins after), else she recovers home. A flight you
//   lead yourself only calls it: you choose (1 calls a tanker to you, below).
// - **The tankers.** Each of the hangar's two (rescue-craft.mjs stands, `C.craft`) is a unit, `kind: 'tanker'`:
//   Launch, Move, Escort, Hold, Recover; unarmed. Off her stand, along the hangar and out through her door, and home
//   again, she flies the rescue code's own legs (`Rescue` launchFrame, stowing, inFrame: a `Rescue` of her own, `hand`);
//   out, the fleet's cheap mover flies her. Escorting, she hangs `map.behind` metres behind the one she escorts (behind
//   the way it is going against the carrier, or on the carrier's side of it while it holds). A flight come to her for gas
//   waits `map.queue` metres off; each fighter in turn comes in under her hose (`kinds.tanker.station`, her frame),
//   matched, and fills at `kinds.tanker.flow` kg/s after `map.hook` s, out of her `load`; the tanker holds where she
//   is while she serves. Empty, she says so and goes home, where she is filled again in `map.refill` s.
// - **1 from the cockpit** (rescue.mjs `call`): a tanker of the fleet out within `map.reach` m with gas to give is lent
//   to the rescue (`lend`): she comes to you as the one from the hangar would, fills you from her load, and is handed
//   back to her orders after (`giveBack`). With none, the stand's tanker launches as before.
//
// Draws no random numbers; nothing runs until the map gives an order, so the scripted checks do not move.

import * as THREE from 'three';
import { Mover } from './flightplan.mjs';
import { Rescue, lineMesh, stretch } from './rescue.mjs';
import { craftThrust } from './rescue-craft.mjs';

/** Jet gas a cheap fighter burns, kg/s: fighting, and by what her mover is doing otherwise (flightplan.mjs phases). */
export const GAS = { fight: 4, turn: 1.2, flip: 1.2, jets: 0.5, plan: 0.5, there: 0.05, cruise: 0.1, reach: 3000 };
const NAMES = ['Tanker 1', 'Tanker 2'];
const COLOUR = '#9fd8e8';
const LOW = 0.15; // a tanker with under this share of a fighter's gas (and of her propellant) left to give goes home
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const km = (d) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`);

export class Tankers {
  /** `F` the fleet; `Group`, `Craft` its classes (fleet.mjs hands them in, so this file needs nothing else of it). */
  constructor(F, { Group, Craft }) {
    this.F = F;
    this.G = F.G;
    const L = F.G.L.fighter;
    this.S = L?.rescue;
    this.K = this.S?.kinds?.tanker;
    this.M = { behind: 2000, reach: 15000, queue: 120, hook: 6, refill: 90, ...this.S?.map };
    this.T = L?.flight?.tank ?? { main: 3000, rcs: 1200 };
    this.FS = L?.flight ?? {};
    this.groups = [];
    if (!this.K) return;
    const spots = (F.G.C.craft ?? []).filter((s) => s.kind === 'tanker');
    // One spec for both: a light hull with full tanks is quick (rescue.mjs flies them at 4 g), but loaded for the map
    // she keeps to 2 g and a slower cruise than a fighter's.
    const spec = { aMain: 20, thr: 1, alpha: 0.8, slack: 0.6, aJets: this.S.jets ?? 6, vMax: 300, vJets: 20, hop: 200, tol: 8, short: 40, tauP: 2, face: true };
    spots.sort((a, b) => a.out - b.out).forEach((spot, i) => {
      const id = `tanker-${i + 1}`, name = NAMES[i] ?? `Tanker ${i + 1}`;
      const g = new Group({ id, kind: 'tanker', name, short: name, side: spot.side, colour: COLOUR, mover: new Mover(spec), spec, crafts: [], weapons: 'hold' });
      const c = new Craft({
        id, kind: 'tanker', name, group: g, slot: 0, mesh: spot.obj, spot, outward: spot.out,
        home: { parent: spot.parent, pos: spot.at.clone(), quat: spot.q.clone() }, hullMax: 60, ammoMax: 0, missiles: 0
      });
      c.load = { ...this.K.load };
      c.hand = new Rescue(F.G, { scene: F.G.scene });
      g.crafts.push(c);
      this.groups.push(g);
    });
  }

  /** What a tanker has left to give, as a share of what she carries (the less of the two). */
  left(c) {
    const L = this.K.load;
    return Math.min(c.load.main / L.main, c.load.rcs / L.rcs);
  }

  /** Enough left to be worth a fighter's coming to her. */
  hasGas(c) {
    return c.load.rcs > this.T.rcs * LOW && c.load.main > this.T.main * LOW;
  }

  // --- gas, cheaply --------------------------------------------------------------------------------------------------

  /** `dt` seconds of a cheap fighter's jets, her mover in phase `ph` (fleet.mjs `groupFrame`, as her propellant burns). */
  burn(c, g, ph, dt) {
    if (c.kind !== 'fighter') return;
    const kg = (g.engaged || g.fighting ? GAS.fight : GAS[ph] ?? GAS.cruise) * dt;
    const fromGas = Math.min(c.gas * this.T.rcs, kg);
    c.gas = Math.max(0, c.gas - fromGas / this.T.rcs);
    if (kg > fromGas) c.prop = Math.max(0, c.prop - ((kg - fromGas) * (this.FS.cross ?? 3)) / this.T.main);
  }

  /** The radio: the map's subtitles in the unit's colour (screen.mjs `radio`). */
  radio(g, text) {
    const who = g.kind === 'flight' && !g.rider ? `${g.short ?? g.name} lead` : g.name;
    if (this.G.screen?.radio) this.G.screen.radio(who, text, g.colour);
    else this.G.say?.(`${who}: ${text}`);
    this.F.log.push({ t: Math.round(this.F.time), id: g.id, say: text });
  }

  // --- each frame (fleet.mjs `frame`, before the groups) -------------------------------------------------------------

  frame(dt) {
    const F = this.F;
    const foes = F.foes().filter((f) => f.kind === 'raider' || f.kind === 'bandit');
    for (const g of F.groups) {
      if (g.kind === 'flight') this.flightFrame(g, foes);
      else if (g.kind === 'tanker') this.tankerFrame(g, dt);
    }
  }

  /** A flight: is she fighting (for her gas), and has her lead gone bingo? */
  flightFrame(g, foes) {
    const lead = g.lead;
    if (!lead) return void (g.engaged = false);
    const p = lead.pos(_a), told = g.step?.move === 'attack' ? g.step.foe : null;
    g.engaged = foes.some((f) => (g.weapons !== 'hold' || f.id === told) && f.p.distanceTo(p) < (f.id === told ? GAS.reach * 1.7 : GAS.reach));
    const bingo = lead.gas <= (this.FS.bingo ?? 0.333);
    if (!bingo) return void (g.bingo = false);
    if (g.bingo) return;
    g.bingo = true;
    if (lead.real) return; // you lead her: your cockpit calls it (status-calls.mjs), and you choose
    const s = g.step;
    if (s?.move === 'recover' || s?.move === 'refuel') return this.radio(g, 'Bingo gas.');
    const T = this.nearest(lead.pos(_a));
    if (T) {
      const d = T.crafts[0].pos(_b).distanceTo(p);
      g.plan = [{ move: 'refuel', of: T.id, t: F_time(this.F) }, ...g.plan.filter((st) => st.move !== 'launch')];
      this.F.begin(g);
      this.radio(g, `Bingo, bingo. Going to ${T.name}, ${km(d)}.${g.plan.length > 1 ? ' We rejoin after.' : ''}`);
    } else {
      g.plan = [{ move: 'recover', t: F_time(this.F) }];
      g.form = null;
      this.F.begin(g);
      this.radio(g, 'Bingo, bingo. No tanker in reach: coming home.');
    }
  }

  /** The nearest tanker out (not lent, not going home) within reach of `p` with gas to give, or null. */
  nearest(p) {
    let best = null, bd = this.M.reach;
    for (const T of this.groups) {
      const c = T.crafts[0];
      if (c.state !== 'out' || c.real || T.step?.move === 'recover' || !this.hasGas(c)) continue;
      const d = c.pos(_b).distanceTo(p);
      if (d < bd) (best = T), (bd = d);
    }
    return best;
  }

  /** A tanker: where she hangs when escorting, her drive lit, her beacon, and home when she is empty. */
  tankerFrame(g, dt) {
    const c = g.crafts[0], s = g.step;
    if (c.state === 'parked' && !c.spot.home && !c.real && !c.rc) g.note = 'out on a rescue from the cockpit';
    if (c.state === 'parked' && !c.ready) g.note = `filling: ${Math.max(0, Math.ceil(c.rearmT))} s`;
    if (c.state !== 'out' || c.real) return;
    // The customers she has (flights on a `refuel` step to her): while she serves she holds where she is.
    const serving = this.F.groups.some((f) => f.step?.move === 'refuel' && f.step.of === g.id && f.lead);
    if (serving !== !!g.serving) (g.serving = serving), (g.holdAt = null);
    // Escorting: behind the one she escorts, the way it is going against the carrier, or toward the carrier while it holds.
    if (s?.move === 'escort' && s.of && !serving) {
      const of = this.F.posOfUnit(s.of, _a), v = this.F.velOfUnit(s.of, _b).sub(this.G.body.vel);
      if (of) {
        const want = v.length() > 20 ? v.normalize().negate() : _c.copy(this.G.C.obj.position).sub(of).normalize();
        if (want.lengthSq() < 0.5) want.set(0, 0, 1);
        s.dir ??= want.clone();
        s.dir.lerp(want, Math.min(1, dt / 6)).normalize();
        s.off = (s.off ?? new THREE.Vector3()).copy(s.dir).multiplyScalar(this.M.behind);
      }
    }
    // Her own looks: her drive while her mover burns, her strobe.
    craftThrust(c.mesh, c.s && (c.s.ph === 'burn' || c.s.ph === 'brake') ? 0.8 : 0, this.F.time);
    if (c.rc) c.hand.beacon(c.rc, dt);
    // Nothing worth giving left: home.
    if (!this.hasGas(c) && s?.move !== 'recover' && !serving) {
      g.plan = [{ move: 'recover', t: F_time(this.F) }];
      this.F.begin(g);
      this.radio(g, `Dry: ${Math.round(c.load.rcs)} kg of gas left. Coming home to fill.`);
    }
  }

  // --- launch and home (fleet.mjs hands these over for a tanker) ----------------------------------------------------

  /** Off her stand and out through her door: the rescue code's own legs. Waits while the cockpit's rescue has her. */
  launchFrame(c, dt) {
    if (!c.rc) {
      if (!c.spot.home) return void (c.group.note = 'out on a rescue from the cockpit');
      c.rc = c.hand.launch('tanker', c.spot);
      c.hand.craft = null; // her `hand` only flies her legs: nothing of the cockpit's rescue
    }
    c.rc.t += dt; // the rescue's own clock (its `frame` keeps it; this is her `frame`)
    c.hand.launchFrame(c.rc, dt);
    if (c.rc.state === 'launch') return;
    // In the world: hers to fly.
    c.rc.state = 'out';
    const o = c.mesh;
    c.state = 'out';
    c.s = Mover.state(o.position, c.rc.vel, _a.set(0, 0, -1).applyQuaternion(o.quaternion));
    c.v.copy(c.rc.vel);
    c.group.holdAt = null;
  }

  /** The point off her own stretch of door she comes home through, at her ride height. */
  gateOf(c, out) {
    this.ensure(c);
    return c.hand.gateOf(c.rc, c.rc.zIn, this.S.home ?? 12, out, c.spot.ride);
  }

  /** At her gate: in through the door and down onto her stand. */
  startLanding(c) {
    this.ensure(c);
    c.rc.vel.copy(c.s?.v ?? c.v);
    c.hand.stowing(c.rc);
    c.state = 'landing';
    c.s = null;
  }

  landFrame(c, dt) {
    c.hand.craft = c.rc; // `inFrame` lets go of her when she is down
    c.rc.t += dt;
    c.hand.inFrame(c.rc, dt);
    if (c.hand.craft) return void (c.hand.craft = null);
    c.rc = null;
    c.state = 'parked';
    c.ready = false;
    c.rearmT = this.M.refill;
    craftThrust(c.mesh, 0, 0);
  }

  /** Filled again on her stand (fleet.mjs, as a fighter is rearmed). */
  refilled(c) {
    c.load = { ...this.K.load };
  }

  /** Her rescue craft (rescue.mjs's shape) for a tanker that is out with none: put out by `load` after a crossing. */
  ensure(c) {
    if (c.rc) return c.rc;
    const s = c.spot;
    s.home = false;
    c.rc = { kind: 'tanker', K: this.K, spot: s, obj: c.mesh, berth: s.parent, out: s.out, zIn: s.exitZ, state: 'out', t: 0, vel: (c.s?.v ?? c.v).clone(), vLocal: new THREE.Vector3(), line: null, main: 0, hoseT: 0, beaconT: 0, grabDir: null, grabbed: false, legs: [], leg: null, run: true };
    return c.rc;
  }

  // --- a flight at her hose ------------------------------------------------------------------------------------------

  /** The flight `g` on its `refuel` step (fleet.mjs `groupFrame`): to the tanker, each in turn under her hose, then on. */
  refuelFrame(g, dt) {
    const F = this.F, s = g.step, T = F.unit(s.of), tc = T?.crafts[0];
    const ours = g.crafts.filter((c) => c.out && !c.real);
    if (!tc || tc.state !== 'out' || tc.real || !ours.length) return this.done(g, tc ? (tc.real ? `${T.name} is with another fighter` : `${T.name} has gone`) : 'no tanker');
    const tp = tc.pos(new THREE.Vector3()), tv = tc.s.v, tq = tc.mesh.quaternion;
    // Who is on the hose: the one there until she is full, else the first who wants filling (under 90%: one filled
    // and waiting for the rest burns a little and does not come round again).
    const need = (c) => c.gas < 0.9 || c.prop < 0.9, full = (c) => c.gas >= 0.995 && c.prop >= 0.995;
    if (g.hose && (!ours.includes(g.hose) || full(g.hose))) this.hoseOff(g);
    if (!g.hose) g.hose = ours.find(need) ?? null;
    if (!g.hose) return this.done(g, null);
    if (!this.hasGas(tc) && !g.hose.flowing) return this.done(g, `${T.name} is dry`);
    let k = 0;
    for (const c of ours) {
      c.s ??= Mover.state(c.pos(), c.v, _a.set(0, 0, -1).applyQuaternion(c.mesh.quaternion));
      const on = c === g.hose;
      // Under her hose: her station is over the fighter's spine, so the fighter is that far under her, the same way up.
      const at = on ? _a.set(...this.K.station).negate().applyQuaternion(tq).add(tp) : _a.set((k % 2 ? 1 : -1) * this.M.queue * (1 + (k >> 1)), -20, this.M.queue * 0.5).applyQuaternion(tq).add(tp);
      if (!on) k++;
      const d = c.s.p.distanceTo(at), rel = _b.copy(c.s.v).sub(tv).length();
      if (on && (c.flowing || (d < 3 && rel < 1.5))) {
        // Made fast: held under her, her nose hers, filling.
        if (!c.flowing) this.hoseOn(g, c, T);
        c.s.p.copy(at);
        c.s.v.copy(tv);
        c.s.nose.set(0, 0, -1).applyQuaternion(tq);
        c.s.ph = 'there';
        this.fill(c, tc, dt);
        const hoseA = tc.mesh.localToWorld(_b.set(...this.K.hoseAt)), port = _c.set(...this.K.port).applyQuaternion(tq).add(at);
        if (c.line) stretch(c.line, hoseA, port);
      } else {
        g.mover.step(c.s, at, tv, dt, { hold: !on || d < 40 });
        this.burn(c, g, c.s.ph, dt);
      }
      F.place(c);
    }
    g.note = `at ${T.name}: ${g.hose.name} ${g.hose.flowing ? `on the hose, gas ${Math.round(g.hose.gas * 100)}%` : `closing, ${km(g.hose.s.p.distanceTo(tp))}`}`;
  }

  hoseOn(g, c, T) {
    c.flowing = true;
    c.hoseT = 0;
    c.line = lineMesh('#20262c', 0.09);
    this.G.scene.add(c.line);
    if (c === g.crafts.find((x) => x.out && !x.real)) this.radio(T, `${g.short ?? g.name} lead, hose is on.`);
  }

  hoseOff(g) {
    const c = g.hose;
    if (c) {
      c.flowing = false;
      c.line?.removeFromParent();
      c.line = null;
    }
    g.hose = null;
  }

  /** `dt` seconds on the hose: nothing for the first `map.hook` s (the coupling), then the tanker's flow, out of her load. */
  fill(c, tc, dt) {
    c.hoseT += dt;
    if (c.hoseT < this.M.hook) return;
    const [fm, fg] = this.K.flow, T = this.T;
    const m = Math.min(fm * dt, (1 - c.prop) * T.main, tc.load.main), q = Math.min(fg * dt, (1 - c.gas) * T.rcs, tc.load.rcs);
    c.prop = Math.min(1, c.prop + m / T.main);
    c.gas = Math.min(1, c.gas + q / T.rcs);
    tc.load.main -= m;
    tc.load.rcs -= q;
  }

  /** The flight's refuel over: on with the rest of her plan (she rejoins), or, if she is still bingo, home. */
  done(g, why) {
    this.hoseOff(g);
    for (const c of g.crafts) if (c.line) (c.line.removeFromParent(), (c.line = null), (c.flowing = false));
    const lead = g.crafts.find((c) => c.out && !c.real);
    const low = lead && lead.gas <= (this.FS.bingo ?? 0.333) + 0.02;
    if (low) {
      // Still low (the tanker went dry, or went): another tanker, or home.
      const T = lead && this.nearest(lead.pos(_a));
      if (T && T.id !== g.step?.of) {
        g.plan[0] = { move: 'refuel', of: T.id, t: F_time(this.F) };
        this.F.begin(g);
        return this.radio(g, `${why ?? 'Tanker gone'}. Going to ${T.name}.`);
      }
      g.plan = [{ move: 'recover', t: F_time(this.F) }];
      this.F.begin(g);
      return this.radio(g, `${why ?? 'Tanker gone'}. Still bingo: coming home.`);
    }
    g.bingo = false;
    this.F.next(g);
    this.radio(g, g.step ? `Topped up. Rejoining: ${this.F.label(g.step, g)}.` : 'Topped up. Holding here.');
  }

  // --- lent to the cockpit's rescue (rescue.mjs) ---------------------------------------------------------------------

  /** A tanker of the fleet for the fighter you fly, if one is out within reach with gas to give and not serving: lent to
   *  the rescue as its craft, flying to you from where she is. Null with none. */
  lend(fi) {
    const p = fi?.obj?.getWorldPosition(_a);
    if (!p) return null;
    const T = this.groups.find((g) => g === this.nearest(p) && !g.serving);
    if (!T) return null;
    const c = T.crafts[0], rc = this.ensure(c);
    Object.assign(rc, { state: 'out', t: 0, grabDir: null, grabbed: false, line: null, home: null });
    rc.vel.copy(c.s.v);
    rc.name = T.name;
    rc.load = c.load; // the hose fills you out of what she carries (rescue.mjs `fuelFrame`)
    rc.lent = (why) => this.giveBack(c, why);
    c.real = true; // flown by the rescue now, not the map
    T.note = 'gone to your fighter';
    this.radio(T, `Coming to you, ${km(c.pos(_b).distanceTo(p))}. Hold your course.`);
    return rc;
  }

  /** Back from the rescue (full, recalled, or you landed or were lost): she takes up her orders where she is. */
  giveBack(c, why) {
    const rc = c.rc;
    rc.lent = null;
    rc.load = null;
    c.real = false;
    c.s = Mover.state(c.mesh.position, rc.vel, _a.set(0, 0, -1).applyQuaternion(c.mesh.quaternion));
    c.v.copy(rc.vel);
    c.group.holdAt = null;
    this.F.begin(c.group);
    this.radio(c.group, why === 'full' ? `Hose away. Back to ${c.group.step ? this.F.label(c.group.step, c.group) : 'holding'}.` : 'Back to my orders.');
  }

  // --- the card -------------------------------------------------------------------------------------------------------

  /** A tanker's line on her card: her state and what she has left to give. */
  stat(c) {
    return `${this.F.whereOf(c)} · ${(c.load.main / 1000).toFixed(1)} t propellant · ${(c.load.rcs / 1000).toFixed(1)} t gas to give`;
  }
}

/** The fleet's clock (an order's `t`). */
const F_time = (F) => F.time;

