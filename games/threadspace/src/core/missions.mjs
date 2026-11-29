// Missions in patches of space (design/COMMAND.md phase 7), as data and as rules, with no three.js and no DOM, so
// tools/check.mjs plays every mission headless. The game's side (what is drawn, the map, the cards, the raids, the
// burn between missions) is src/carrier/missions.mjs.
//
// A mission is a file, content/missions/<id>.json, listed in content/missions/index.json (`order`, the first is the
// opening). It holds:
//
//   name, place, brief      what the patch of space is, and the briefing card's words
//   dock                    true: the station she leaves at the start is here (main.mjs's `dock`, already built)
//   things                  what is in it: { id, kind, name, at: [x, y, z] metres from the carrier on arrival (her nose
//                           is -z, starboard +x, up +y), and by kind: `size` (a rock), `radius` and `count` (a field
//                           of rocks), `value` (resources when it is brought home), `take` ('any', 'fighter',
//                           'cutter' or 'eva': what can take it aboard; 'eva' is a small thing adrift that no craft's
//                           doors can take, brought in by a space walk from a cutter alongside, phase 8), `secs`
//                           (seconds alongside to take it; for 'eva', how long her crew are out for it), `reach` (metres:
//                           how close is alongside), `survivors` (people in it, who come aboard as recruits),
//                           `path` [to] and `speed` (m/s: a ship under way to `to` once started), `hull`, `hidden`
//                           (not there until an event reveals it); a `prize` (a ship adrift to board and take, phase 9:
//                           src/core/prize.mjs) has `ship` (her layout folder, ships/<id>/), `crew` (how many of her
//                           crew are aboard to fight) and `value` (what scuttling her pays); a `kiln` (a ship of the
//                           Kiln Compact's fleet, design/HOT-WORK.md) has `unit` (her id in the mission's `kiln`
//                           layout, src/core/kiln-layout.mjs): she is where that fleet has her (`at` is only where she
//                           starts), she is boarded only once she is adrift (her drive out), by a cutter or by the
//                           Shrike's breach (prize.mjs `BREACH`), her wardens fight and her hands surrender, and she is
//                           lost to you if she jumps, breaks up or is destroyed }
//   kiln                    the Kiln fleet in this patch of space: a layout's key in src/core/kiln-layout.mjs
//                           (`KILN_LAYOUTS`), spawned as the mission starts (src/carrier/kiln.mjs)
//   objectives              in order: { id, kind, text, after: [objective ids], optional, reward, and by kind:
//                             possess                                 go into someone (the person view)
//                             view: 'cutaway' | 'space' | 'crew'      open the ship view, the space map, the crew panel
//                             order: a move ('launch', 'move'…) or 'any'   give an order on the map
//                             scan: thing, reach, secs, by            one of ours within `reach` of it for `secs`
//                             salvage: things, need                   `need` of `things` brought home
//                             rescue: thing                           its survivors brought home
//                             escort: thing, guard, threat, dps       it gets to the end of its path with hull left;
//                                                                     foes within `threat` hurt it at `dps`, a third as
//                                                                     much while one of ours is within `guard` of it
//                             raid: event                             the raid that event brings is seen off
//                             board: thing, want                      a cutter docks with the prize `thing`, her party
//                                                                     takes her, and she is claimed or scuttled
//                                                                     (`want`: 'claim', 'scuttle' or 'either') }
//   events                  what comes in and when: { at: seconds | after: objective id (and `delay`), do, and by do:
//                             raid: id, from, escorts                 a raider seen coming from far out (phase 1)
//                             say: text                               a line on the screen (the CIC, the captain)
//                             reveal: thing                           a hidden thing turns up
//                             start: thing                            a ship sets off along her path }
//   burn                    the long burn out: { to (the next mission's id, or null: the last), days, text,
//                           recruits: { come, from, cost } (volunteers who join, so many resources each; the rescued
//                           come free) }
//
// `Mission` runs the rules over a world the host describes each step (`world`, below) and keeps its state in plain
// JSON (`s`, kept in the voyage by the game). It hands back what the host must do (`acts`): fire a raid, say a line,
// show a thing, credit resources.

export const MISSIONS = 'content/missions';

/** The kinds of thing a patch of space holds, and what each can be. */
export const KINDS = {
  rock: { scan: true },
  rocks: { scan: true },
  derelict: { scan: true, take: true },
  wreck: { scan: true, take: true },
  crates: { take: true, small: true },
  // Small things adrift, for a space walk (design/COMMAND.md phase 8): a ship's data core, a sensor pod, a body.
  core: { take: true, small: true },
  sensor: { take: true, small: true },
  body: { take: true, small: true },
  station: { scan: true },
  hauler: { scan: true, ship: true },
  lifeboat: { take: true, ship: true },
  beacon: { scan: true },
  // A ship adrift with her crew aboard (design/COMMAND.md phase 9): docked with, boarded, taken, then claimed or scuttled.
  prize: { scan: true, board: true },
  // A ship of the Kiln's fleet (design/HOT-WORK.md): where their fleet has her; boarded once she is adrift.
  kiln: { scan: true, board: true, kiln: true }
};
export const OBJECTIVES = ['possess', 'view', 'order', 'scan', 'salvage', 'rescue', 'escort', 'raid', 'board'];
export const WANTS = ['claim', 'scuttle', 'either'];
export const DOES = ['raid', 'say', 'reveal', 'start'];
export const VIEWS = ['cutaway', 'space', 'crew'];
export const TAKERS = ['any', 'fighter', 'cutter', 'eva'];
export const SIDES = ['port', 'starboard', 'above', 'below'];
/** How much each kind of craft can carry home at once (salvage and survivors are loads). */
export const HOLDS = { fighter: 1, cutter: 3 };
/** Alongside: within `reach` (metres, the thing's own or this) and slower than `STILL` (m/s) against it. */
export const REACH = 300;
export const STILL = 25;
/** A space walk (take 'eva'): the cutter within `reach` (her lanyard's length and her own size) and as still as a
 *  hand outside needs her (m/s against it). Its loads are small: they go in her hold lockers, not against `HOLDS`. */
export const EVA_REACH = 70;
export const EVA_STILL = 2;
export const EVA_SECS = 90;

import { PRIZE, BREACH, CheapBoarding, debriefOf } from './prize.mjs';
import { KILN_LAYOUTS, KILN_CREW } from './kiln-layout.mjs';

/** The states of a Kiln ship that lose her to you as a prize: she jumped, broke up, or was blown apart. */
const KILN_GONE = ['jumped', 'broken', 'destroyed'];

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const v3 = (a) => ({ x: a[0], y: a[1], z: a[2] });
/** A thing's own seed (its id), for the dice of a boarding of it. */
const seedOf = (id) => [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);

/** The missions: { index, byId: Map }. `read(path)` reads a JSON file (fetchJson in the browser). */
export async function loadMissions(read, dir = MISSIONS) {
  const index = await read(`${dir}/index.json`);
  const all = await Promise.all(index.order.map((id) => read(`${dir}/${id}.json`)));
  return { index, byId: new Map(all.map((M) => [M.id, M])) };
}

/** A fresh mission state for mission `M`. */
export function freshState(M) {
  const things = {};
  for (const T of M.things ?? []) things[T.id] = { gone: false, hull: T.hull ?? 100, shown: !T.hidden, t0: null, k: 0, credited: false };
  return { v: 1, id: M.id, t: 0, done: {}, failed: {}, prog: {}, work: {}, things, carry: {}, fired: {}, raids: {}, got: 0, survivors: 0, said: [] };
}

export class Mission {
  /** `M` the mission's file; `s` its saved state (or null: from the start). */
  constructor(M, s = null) {
    this.M = M;
    this.s = s?.v === 1 && s.id === M.id ? s : freshState(M);
    this.byThing = new Map((M.things ?? []).map((T) => [T.id, T]));
    this.byObj = new Map((M.objectives ?? []).map((O) => [O.id, O]));
    // Things added to the file since the save was made are there from the start.
    for (const T of M.things ?? []) this.s.things[T.id] ??= { gone: false, hull: T.hull ?? 100, shown: !T.hidden, t0: null, k: 0, credited: false };
  }

  thing(id) {
    return this.byThing.get(id) ?? null;
  }

  /** Where thing `id` is now: its place, or along its path once started ({ x, y, z }). */
  posOf(id) {
    const T = this.byThing.get(id), st = this.s.things[id];
    if (!T) return null;
    if (st?.at) return v3(st.at); // a Kiln ship: where their fleet last had her
    const a = v3(T.at);
    if (!T.path || !st) return a;
    const b = v3(T.path), k = st.k ?? 0;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
  }

  /** Its velocity (m/s), { x, y, z }: zero unless it is under way. */
  velOf(id) {
    const T = this.byThing.get(id), st = this.s.things[id];
    if (st?.vel) return v3(st.vel);
    if (!T?.path || st?.t0 == null || st.k >= 1 || st.hull <= 0) return { x: 0, y: 0, z: 0 };
    const a = v3(T.at), b = v3(T.path), L = dist(a, b) || 1, sp = T.speed ?? 20;
    return { x: ((b.x - a.x) / L) * sp, y: ((b.y - a.y) / L) * sp, z: ((b.z - a.z) / L) * sp };
  }

  /** Whether thing `id` is there to be seen (not taken, not hidden, not sunk). */
  here(id) {
    const st = this.s.things[id];
    return !!st && st.shown && !st.gone;
  }

  /** Objective `O` is open: everything it comes after is done (or failed), and it is not yet done or failed. */
  open(O) {
    const s = this.s;
    if (s.done[O.id] || s.failed[O.id]) return false;
    return (O.after ?? []).every((a) => s.done[a] || s.failed[a]);
  }

  /** The objectives as the card shows them: { O, state: 'done' | 'failed' | 'open' | 'later', prog (0–1 or null) }. */
  list() {
    return (this.M.objectives ?? []).map((O) => {
      const s = this.s, state = s.done[O.id] ? 'done' : s.failed[O.id] ? 'failed' : this.open(O) ? 'open' : 'later';
      return { O, state, prog: this.progress(O), text: this.textOf(O) };
    });
  }

  progress(O) {
    const s = this.s;
    if (O.kind === 'scan') return Math.min(1, (s.prog[O.id] ?? 0) / (O.secs ?? 20));
    if (O.kind === 'salvage') return Math.min(1, O.things.filter((id) => s.things[id]?.credited).length / (O.need ?? O.things.length));
    if (O.kind === 'escort') return s.things[O.thing]?.k ?? 0;
    if (O.kind === 'board') {
      const b = s.things[O.thing]?.board;
      return !b ? 0 : b.phase === 'docking' ? 0.25 * Math.min(1, b.dockT / (b.breach ? BREACH.secs : PRIZE.secs)) : b.phase === 'fight' ? 0.25 + 0.5 * this.fightK(O.thing) : b.phase === 'taken' ? 0.75 : 0;
    }
    return null;
  }

  /** How far a boarding of thing `id` has got: the share of her crew down (0–1). */
  fightK(id) {
    const f = this.s.things[id]?.board?.fight;
    if (!f) return 0;
    return f.down.filter((h) => h >= PRIZE.fight.foeHp).length / Math.max(1, f.down.length);
  }

  textOf(O) {
    const s = this.s;
    if (O.kind === 'salvage') return `${O.text} (${O.things.filter((id) => s.things[id]?.credited).length} of ${O.need ?? O.things.length})`;
    if (O.kind === 'escort') {
      const st = s.things[O.thing];
      return `${O.text} (hull ${Math.max(0, Math.round(st?.hull ?? 0))}%)`;
    }
    if (O.kind === 'board') {
      const b = s.things[O.thing]?.board, st = s.things[O.thing];
      const T = this.byThing.get(O.thing), kiln = T?.kind === 'kiln';
      const how = st?.prize ? st.prize : st?.end ? `lost: she ${st.end === 'jumped' ? 'jumped' : st.end === 'broken' ? 'broke up' : 'was destroyed'}` : kiln && st?.ks !== 'adrift' && !b ? 'stop her: her drive out (two Mattocks on it), then board her' : !b ? (kiln ? 'adrift: the Shrike to breach her, or a cutter to dock' : 'send a cutter to dock with her') : b.phase === 'docking' ? 'docking' : b.phase === 'fight' ? `boarding: ${this.foesDown(O.thing)} of her crew down` : b.phase === 'taken' ? 'taken: claim her or scuttle her' : 'repelled: dock again';
      return `${O.text} (${how})`;
    }
    return O.text;
  }

  /** Every objective that must be done is done or failed, and no raid of this mission's is on. */
  get complete() {
    const s = this.s;
    return (this.M.objectives ?? []).every((O) => O.optional || s.done[O.id] || s.failed[O.id]) && !Object.values(s.raids).some((r) => !r.over);
  }

  /** How many of prize `id`'s crew are down, "n of m". */
  foesDown(id) {
    const f = this.s.things[id]?.board?.fight;
    return f ? `${f.down.filter((h) => h >= PRIZE.fight.foeHp).length} of ${f.down.length}` : '0';
  }

  /** The boarding of prize `id`, or null: { by (the cutter docked), phase ('docking' | 'fight' | 'taken' | 'repelled'),
   *  dockT, fight (CheapBoarding's state), real (the fight is being fought aboard her, on her page: the cheap one waits) }. */
  boarding(id) {
    return this.s.things[id]?.board ?? null;
  }

  /** Kiln ship `id`, taken: her hands surrender, her wardens who lived go to the brig, and the debrief says who signs
   *  on (prize.mjs `debriefOf`). Once; the act, or null. */
  debrief(id) {
    const s = this.s, st = s.things[id], T = this.byThing.get(id);
    if (!st || T?.kind !== 'kiln' || st.board?.phase !== 'taken' || st.debrief) return null;
    st.debrief = { ...debriefOf(st.board.fight, st.hands ?? 0, st.lostHands ?? 0), by: st.board.by, breach: !!st.board.breach, name: T.name };
    s.brig = (s.brig ?? 0) + st.debrief.wardens;
    s.joined = (s.joined ?? 0) + st.debrief.joined;
    return { do: 'debrief', thing: id, ...st.debrief };
  }

  /** Prize `id` taken (her helm held) or the party thrown off, as the real fight on her own page ended
   *  (src/carrier/boarding.mjs, through the voyage): `over` 'taken' or 'repelled', `fight` its state (who is down). */
  boarded(id, over, fight = null) {
    const b = this.boarding(id);
    if (!b || this.s.things[id].prize) return false;
    if (fight) b.fight = fight;
    b.real = false;
    b.phase = over === 'taken' ? 'taken' : 'repelled';
    if (over === 'repelled') b.dockT = 0;
    return true;
  }

  /** Prize `id`, taken, is claimed (her prize crew sent across: the host took them, src/core/prize.mjs `takeCrew`) or
   *  scuttled (her `value` paid). Either way she is gone from the patch of space as a thing to do. Returns the acts. */
  decide(id, how) {
    const st = this.s.things[id], T = this.byThing.get(id), acts = [];
    if (!st || st.board?.phase !== 'taken' || st.prize) return acts;
    st.prize = how === 'scuttle' ? 'scuttled' : 'claimed';
    st.gone = true;
    st.credited = true;
    acts.push({ do: st.prize, thing: id, by: st.board.by, unit: T.unit ?? null });
    if (st.prize === 'scuttled' && T.value) acts.push({ do: 'credit', n: T.value, why: `${T.name} stripped and scuttled` }), (this.s.got += T.value);
    return acts;
  }

  /** What can take thing `T` aboard: kind `k` of craft. A space walk's thing is a cutter's (her crew go out for it). */
  takes(T, k) {
    const by = T.take ?? 'any';
    return by === 'any' ? k === 'fighter' || k === 'cutter' : by === 'eva' ? k === 'cutter' : by === k;
  }

  /** Thing `id` was brought in by a space walk (src/carrier/eva.mjs, on her page), stowed in craft `by`'s hold: gone
   *  from space and her load, credited when she is back aboard. False if it was not there to take. */
  walked(id, by) {
    const T = this.byThing.get(id);
    if (!T || !this.here(id)) return false;
    this.s.things[id].gone = true;
    (this.s.carry[by] ??= []).push(id);
    return true;
  }

  /** Whether thing `id` is one an open objective wants taken (a salvage or a rescue), or is worth something. */
  wanted(id) {
    const T = this.byThing.get(id);
    if (!T || !KINDS[T.kind]?.take || !T.take || !this.here(id)) return false;
    return T.value > 0 || T.survivors > 0 || (this.M.objectives ?? []).some((O) => this.open(O) && ((O.kind === 'salvage' && O.things.includes(id)) || (O.kind === 'rescue' && O.thing === id)));
  }

  /** One step of `dt` seconds over `world`:
   *    ours()      our ships: [{ id, kind ('carrier' | 'fighter' | 'cutter'), p, v, out (in space), parked (aboard,
   *                on her pad or cradle), lost, board (the prize her order is to board, or null) }]
   *    foes()      the enemy: [{ kind ('raider' | 'bandit'), p }]
   *    raidOn      a raid is on (seen coming or in reach)
   *    views       a Set of the views opened ('cutaway', 'space', 'crew')
   *    possessed   you have gone into someone
   *    ordered     a Set of the moves ordered on the map
   *  Returns what the host must do: [{ do: 'raid' | 'say' | 'reveal' | 'start' | 'credit' | 'done' | 'failed' |
   *  'taken' | 'lost', … }]. */
  step(dt, world) {
    const s = this.s, M = this.M, acts = [];
    s.t += dt;
    const ours = world.ours(), foes = world.foes();
    // The Kiln's ships where their fleet has them (src/carrier/kiln.mjs, through `world.kiln(unit)`): her place, her
    // velocity, what she is doing and who is aboard. One that jumps, breaks up or is blown apart is lost as a prize.
    for (const T of M.things ?? []) {
      if (T.kind !== 'kiln') continue;
      const st = s.things[T.id], k = world.kiln?.(T.unit);
      if (!k || st.prize || st.end) continue;
      st.at = [k.p.x, k.p.y, k.p.z].map((n) => Math.round(n * 10) / 10);
      st.vel = [k.v.x, k.v.y, k.v.z].map((n) => Math.round(n * 100) / 100);
      st.ks = k.state;
      st.kk = k.kind;
      st.wardens = k.wardens;
      st.hands = k.hands;
      st.lostHands = k.lostHands ?? 0;
      if (KILN_GONE.includes(k.state)) {
        st.end = k.state;
        st.gone = true;
        acts.push({ do: 'escaped', thing: T.id, how: k.state });
      }
    }
    // What comes in and when. A raid waits while another is on: one raider at a time.
    (M.events ?? []).forEach((E, i) => {
      if (s.fired[i] != null) return;
      if (E.at != null && s.t < E.at) return;
      if (E.after) {
        const t = s.done[E.after] ?? s.failed[E.after];
        if (t == null || s.t < t + (E.delay ?? 0)) return;
      }
      if (E.do === 'raid' && (world.raidOn || Object.values(s.raids).some((r) => !r.over))) return;
      s.fired[i] = s.t;
      if (E.do === 'raid') s.raids[E.id] = { t: s.t, over: false, seen: false };
      if (E.do === 'reveal' && s.things[E.thing]) s.things[E.thing].shown = true;
      if (E.do === 'start' && s.things[E.thing]) s.things[E.thing].t0 = s.t;
      if (E.do === 'say' && !s.said.includes(i)) s.said.push(i);
      acts.push({ ...E, i });
    });
    // A raid that came is over once the host says no raid is on (a moment after it was fired, so it has begun).
    for (const r of Object.values(s.raids)) {
      if (r.over) continue;
      if (world.raidOn) r.seen = true;
      else if (r.seen || s.t - r.t > 30) r.over = s.t;
    }
    // Ships under way, and the harm foes near them do.
    for (const T of M.things ?? []) {
      const st = s.things[T.id];
      if (!T.path || st.t0 == null || st.hull <= 0 || st.k >= 1) continue;
      const L = dist(v3(T.at), v3(T.path)) || 1;
      st.k = Math.min(1, st.k + ((T.speed ?? 20) * dt) / L);
      const O = (M.objectives ?? []).find((o) => o.kind === 'escort' && o.thing === T.id);
      if (!O) continue;
      const p = this.posOf(T.id);
      const near = foes.filter((f) => dist(f.p, p) < (O.threat ?? 5000)).reduce((a, f) => a + (f.kind === 'raider' ? 1 : 0.5), 0);
      if (!near) continue;
      const guarded = ours.some((u) => (u.out || u.kind === 'carrier') && dist(u.p, p) < (O.guard ?? 4000));
      st.hull -= (O.dps ?? 5) * near * (guarded ? 1 / 3 : 1) * dt;
      if (st.hull <= 0) acts.push({ do: 'sunk', thing: T.id });
    }
    // Taking things aboard: one of ours that can, alongside and still against it, with room in her hold.
    for (const T of M.things ?? []) {
      if (!T.take || !this.here(T.id) || !this.wanted(T.id)) continue;
      const eva = T.take === 'eva', p = this.posOf(T.id), v = this.velOf(T.id), reach = T.reach ?? (eva ? EVA_REACH : REACH);
      let by = null;
      for (const u of ours) {
        if (!u.out || !this.takes(T, u.kind)) continue;
        // A load against her hold; a space walk's small things go in her lockers and do not count.
        if (!eva && (s.carry[u.id] ?? []).filter((t) => this.byThing.get(t)?.take !== 'eva').length >= (HOLDS[u.kind] ?? 1)) continue;
        if (dist(u.p, p) > reach || dist(u.v, v) > (eva ? EVA_STILL : STILL)) continue;
        by = u;
        break;
      }
      if (!by) continue;
      s.work[T.id] = (s.work[T.id] ?? 0) + dt;
      if (s.work[T.id] < (T.secs ?? (eva ? EVA_SECS : 15))) continue;
      s.things[T.id].gone = true;
      (s.carry[by.id] ??= []).push(T.id);
      acts.push({ do: 'taken', thing: T.id, by: by.id });
    }
    // Boarding a prize (design/COMMAND.md phase 9): a cutter ordered to board her, alongside her port and still against
    // her for `PRIZE.secs`, is docked; her party then fights her crew, cheaply (src/core/prize.mjs `CheapBoarding`),
    // unless the fight is being fought for real aboard her (`real`: her own page, through the voyage). Taken, she waits
    // for the host's claim or scuttle (`decide`). Repelled, the party is back aboard and the cutter may dock again.
    for (const T of M.things ?? []) {
      if (!KINDS[T.kind]?.board || !this.here(T.id)) continue;
      const st = s.things[T.id];
      const b = st.board;
      const kiln = T.kind === 'kiln';
      if (!b || b.phase === 'docking' || b.phase === 'repelled') {
        // A Kiln ship is boarded only once she is adrift: under way, her guns up, nothing docks with her.
        if (kiln && st.ks !== 'adrift') continue;
        const p = this.posOf(T.id), v = this.velOf(T.id);
        const u = ours.find((x) => {
          if (!x.out || x.board !== T.id || !(x.kind === 'cutter' || x.breach)) return false;
          const reach = T.reach ?? (x.breach ? (T.big ? BREACH.big : BREACH.reach) : PRIZE.reach);
          return dist(x.p, p) < reach && dist(x.v, v) < (x.breach ? BREACH.still : PRIZE.still);
        });
        if (!u) {
          if (b?.phase === 'docking') b.dockT = Math.max(0, b.dockT - dt);
          continue;
        }
        const breach = !!u.breach, secs = breach ? BREACH.secs : PRIZE.secs;
        st.board = { by: u.id, phase: 'docking', dockT: (b?.phase === 'docking' && b.by === u.id ? b.dockT : 0) + dt, fight: b?.fight ?? null, real: false };
        if (breach) st.board.breach = true;
        if (st.board.dockT >= secs) {
          st.board.phase = 'fight';
          const foes = kiln ? st.wardens ?? KILN_CREW[st.kk]?.wardens ?? 6 : T.crew ?? 6;
          const party = u.party ?? (breach ? BREACH.party : T.party ?? 3);
          const fresh = !st.board.fight || b?.fight?.hits?.length !== party;
          if (fresh) {
            const was = st.board.fight;
            st.board.fight = new CheapBoarding({ party, foes, seed: seedOf(T.id), ...(breach ? { k: BREACH.k, kf: BREACH.kf } : {}) }).s;
            if (was?.down?.length === foes) st.board.fight.down = was.down.slice(); // her crew already down stay down
          }
          else if (b?.phase === 'repelled') st.board.fight.hits = st.board.fight.hits.map(() => 0); // a fresh party: the hurt stay aboard
          st.board.fight.over = null;
          acts.push({ do: 'docked', thing: T.id, by: u.id, breach });
        }
        continue;
      }
      if (b.phase === 'fight' && !b.real) {
        const over = new CheapBoarding({ state: b.fight }).step(dt);
        if (over) {
          b.phase = over;
          if (over === 'repelled') b.dockT = 0;
          acts.push({ do: over === 'taken' ? 'boarded' : 'repelled', thing: T.id, by: b.by });
        }
      }
      // Taken: a Kiln ship's hands surrender, her wardens who lived go to the brig, and the debrief says who signs on.
      if (kiln) { const a = this.debrief(T.id); if (a) acts.push(a); }
    }
    // Loads home: a craft back aboard (on her pad or cradle) hands hers over; one lost loses them.
    for (const [id, load] of Object.entries(s.carry)) {
      const u = ours.find((x) => x.id === id);
      if (!u || !load.length) continue;
      if (u.lost) {
        for (const t of load) acts.push({ do: 'lost', thing: t, by: id });
        s.carry[id] = [];
        continue;
      }
      if (!u.parked) continue;
      for (const t of load) {
        const T = this.byThing.get(t);
        s.things[t].credited = true;
        if (T.value) acts.push({ do: 'credit', n: T.value, why: `${T.name} brought aboard` }), (s.got += T.value);
        if (T.survivors) (s.survivors += T.survivors), acts.push({ do: 'survivors', n: T.survivors, thing: t });
        acts.push({ do: 'home', thing: t, by: id });
      }
      s.carry[id] = [];
    }
    // The objectives.
    for (const O of M.objectives ?? []) {
      if (!this.open(O)) continue;
      let ok = false, bad = false;
      if (O.kind === 'possess') ok = !!world.possessed;
      else if (O.kind === 'view') ok = world.views?.has(O.view);
      else if (O.kind === 'order') ok = O.order === 'any' ? world.ordered?.size > 0 : world.ordered?.has(O.order);
      else if (O.kind === 'scan') {
        const p = this.posOf(O.thing), by = O.by ?? 'any';
        const near = this.here(O.thing) && ours.some((u) => (u.out || u.kind === 'carrier') && (by === 'any' || by === u.kind) && dist(u.p, p) < (O.reach ?? 2000));
        if (near) s.prog[O.id] = (s.prog[O.id] ?? 0) + dt;
        ok = (s.prog[O.id] ?? 0) >= (O.secs ?? 20);
      } else if (O.kind === 'salvage') ok = O.things.filter((id) => s.things[id]?.credited).length >= (O.need ?? O.things.length);
      else if (O.kind === 'rescue') ok = !!s.things[O.thing]?.credited;
      else if (O.kind === 'escort') {
        const st = s.things[O.thing];
        ok = st?.k >= 1 && st.hull > 0;
        bad = st?.hull <= 0;
      } else if (O.kind === 'raid') {
        const i = (M.events ?? []).findIndex((E) => E.do === 'raid' && E.id === O.event);
        ok = s.fired[i] != null && !!s.raids[O.event]?.over;
      } else if (O.kind === 'board') {
        const how = s.things[O.thing]?.prize, want = O.want ?? 'either';
        ok = !!how && (want === 'either' || how === `${want === 'claim' ? 'claimed' : 'scuttled'}`);
        bad = (!!how && !ok) || (!how && !!s.things[O.thing]?.end);
      }
      if (ok) {
        s.done[O.id] = s.t;
        acts.push({ do: 'done', O });
        if (O.reward) acts.push({ do: 'credit', n: O.reward, why: O.text }), (s.got += O.reward);
      } else if (bad) {
        s.failed[O.id] = s.t;
        acts.push({ do: 'failed', O });
      }
    }
    return acts;
  }
}

/** The problems with mission file `M` (`at` names it in each line): its things, objectives, events and burn against
 *  what the code knows, and `ids` (every mission's id, for `burn.to`). */
export function checkMission(M, at, ids) {
  const out = [], things = new Set(), objs = new Set(), raids = new Set();
  const num3 = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
  if (!M.id || !M.name || !M.brief) out.push(`${at}: wants id, name and brief`);
  for (const [i, T] of (M.things ?? []).entries()) {
    const w = `${at} things[${i}] (${T.id})`;
    if (!T.id || things.has(T.id)) out.push(`${w}: no id, or one used twice`);
    things.add(T.id);
    const K = KINDS[T.kind];
    if (!K) out.push(`${w}: kind "${T.kind}" is not one of ${Object.keys(KINDS).join(', ')}`);
    if (!T.name) out.push(`${w}: no name`);
    if (!num3(T.at)) out.push(`${w}: at wants [x, y, z] in metres`);
    else if (Math.hypot(...T.at) > 60000) out.push(`${w}: ${Math.round(Math.hypot(...T.at) / 1000)} km out (60 km at most: the map and the fleet's plans)`);
    if (T.take && !TAKERS.includes(T.take)) out.push(`${w}: take "${T.take}" (${TAKERS.join(', ')})`);
    if (T.take && K && !K.take) out.push(`${w}: a ${T.kind} cannot be taken aboard`);
    if (T.take === 'eva' && K && !K.small) out.push(`${w}: a ${T.kind} is too big for a space walk (crates, core, sensor, body)`);
    if (T.path && (!num3(T.path) || !(T.speed > 0))) out.push(`${w}: path wants [x, y, z] and a speed over 0`);
    if (T.path && K && !K.ship) out.push(`${w}: a ${T.kind} does not move`);
    if (T.kind === 'rocks' && !(T.radius > 0 && T.count > 0)) out.push(`${w}: a field wants radius and count`);
    if (T.kind === 'prize' && (!/^[a-z0-9-]+$/.test(T.ship ?? '') || !(T.crew > 0))) out.push(`${w}: a prize wants ship (a layout folder's id) and crew (over 0)`);
    if (T.kind === 'kiln') {
      const lay = KILN_LAYOUTS[M.kiln];
      if (!lay) out.push(`${w}: a Kiln ship wants the mission's kiln to name a layout (${Object.keys(KILN_LAYOUTS).join(', ')})`);
      else if (!lay.ships.some((u) => u.id === T.unit && (u.kind === 'crucible' || u.kind === 'cleaver'))) out.push(`${w}: unit "${T.unit}" is not a Crucible or Cleaver of the ${M.kiln} layout`);
    }
  }
  for (const [i, E] of (M.events ?? []).entries()) {
    if (E.do === 'raid' && E.id) raids.add(E.id);
    const w = `${at} events[${i}]`;
    if (!DOES.includes(E.do)) out.push(`${w}: do "${E.do}" is not one of ${DOES.join(', ')}`);
    if ((E.at == null) === (E.after == null)) out.push(`${w}: wants either at (seconds) or after (an objective)`);
    if (E.do === 'raid' && (!E.id || (E.from && !SIDES.includes(E.from)))) out.push(`${w}: a raid wants an id, and from one of ${SIDES.join(', ')}`);
    if ((E.do === 'reveal' || E.do === 'start') && !things.has(E.thing)) out.push(`${w}: thing "${E.thing}" is not a thing here`);
    if (E.do === 'start' && !M.things.find((T) => T.id === E.thing)?.path) out.push(`${w}: "${E.thing}" has no path to start along`);
    if (E.do === 'say' && !E.text) out.push(`${w}: say wants text`);
  }
  for (const [i, O] of (M.objectives ?? []).entries()) {
    const w = `${at} objectives[${i}] (${O.id})`;
    if (!O.id || objs.has(O.id)) out.push(`${w}: no id, or one used twice`);
    if (!OBJECTIVES.includes(O.kind)) out.push(`${w}: kind "${O.kind}" is not one of ${OBJECTIVES.join(', ')}`);
    if (!O.text) out.push(`${w}: no text`);
    for (const a of O.after ?? []) if (!objs.has(a)) out.push(`${w}: after "${a}", which is not an objective before it`);
    objs.add(O.id);
    if (O.kind === 'view' && !VIEWS.includes(O.view)) out.push(`${w}: view "${O.view}" (${VIEWS.join(', ')})`);
    if (['scan', 'rescue', 'escort'].includes(O.kind) && !things.has(O.thing)) out.push(`${w}: thing "${O.thing}" is not a thing here`);
    if (O.kind === 'scan' && things.has(O.thing) && !KINDS[M.things.find((T) => T.id === O.thing).kind]?.scan) out.push(`${w}: a ${M.things.find((T) => T.id === O.thing).kind} cannot be surveyed`);
    if (O.kind === 'salvage') {
      if (!O.things?.length) out.push(`${w}: salvage wants things`);
      for (const t of O.things ?? []) if (!M.things.find((T) => T.id === t)?.take) out.push(`${w}: "${t}" is not a thing that can be taken aboard`);
      if (O.need > (O.things?.length ?? 0)) out.push(`${w}: needs ${O.need} of ${O.things?.length ?? 0}`);
    }
    if (O.kind === 'rescue' && !(M.things.find((T) => T.id === O.thing)?.survivors > 0)) out.push(`${w}: "${O.thing}" has nobody aboard to rescue`);
    if (O.kind === 'escort' && !M.things.find((T) => T.id === O.thing)?.path) out.push(`${w}: "${O.thing}" has no path`);
    if (O.kind === 'escort' && !(M.events ?? []).some((E) => E.do === 'start' && E.thing === O.thing)) out.push(`${w}: no event starts "${O.thing}"`);
    if (O.kind === 'raid' && !raids.has(O.event)) out.push(`${w}: event "${O.event}" is not a raid here`);
    if (O.kind === 'board') {
      const T = M.things.find((x) => x.id === O.thing);
      if (!T || !KINDS[T.kind]?.board) out.push(`${w}: "${O.thing}" is not a ship to board (kind prize or kiln)`);
      if (O.want && !WANTS.includes(O.want)) out.push(`${w}: want "${O.want}" (${WANTS.join(', ')})`);
    }
    if (O.reward != null && !(O.reward >= 0)) out.push(`${w}: reward ${O.reward}`);
  }
  for (const E of M.events ?? []) if (E.after && !objs.has(E.after)) out.push(`${at}: an event comes after "${E.after}", which is not an objective`);
  const B = M.burn;
  if (!B || !(B.days > 0) || !B.text) out.push(`${at}: burn wants days (over 0) and text`);
  else if (B.to != null && !ids.includes(B.to)) out.push(`${at}: burn.to "${B.to}" is not a mission`);
  else if (B.to === M.id) out.push(`${at}: burns to itself`);
  if (B?.recruits && !(B.recruits.come >= 0 && B.recruits.cost >= 0)) out.push(`${at}: burn.recruits wants come and cost`);
  if (M.kiln != null && !KILN_LAYOUTS[M.kiln]) out.push(`${at}: kiln "${M.kiln}" is not a layout (${Object.keys(KILN_LAYOUTS).join(', ')})`);
  return out;
}

/** Plays mission `M` headless as a player who does everything it asks (tools/check.mjs): every view opened, someone
 *  gone into, an order given; for each open objective a craft of the kind it needs flown to its thing, held there and
 *  brought home; each raid on for a minute and then seen off. Returns { done, failed, t, got, survivors, problems }. */
export function playThrough(M, { maxT = 3600, dt = 1 } = {}) {
  const m = new Mission(M), problems = [];
  const craft = { fighter: { id: 'red-1', kind: 'fighter', p: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 }, out: false, parked: true }, cutter: { id: 'cutter-1', kind: 'cutter', p: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 }, out: false, parked: true } };
  craft.frigate = { id: 'frigate-shrike', kind: 'frigate', breach: true, party: BREACH.party, p: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 }, out: false, parked: true };
  const carrier = { id: 'carrier', kind: 'carrier', p: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 }, out: true };
  let raidUntil = -1;
  // The Kiln, as a player who does what it asks finds them: where the layout put them, and adrift once struck (a
  // minute after the board objective opens, the time two Mattocks take to get there).
  const lay = KILN_LAYOUTS[M.kiln], struck = {};
  const kilnOf = (unit) => {
    const u = lay?.ships.find((x) => x.id === unit);
    if (!u) return null;
    const c = KILN_CREW[u.kind];
    return { kind: u.kind, p: v3(u.at), v: { x: 0, y: 0, z: 0 }, state: struck[unit] != null && m.s.t > struck[unit] ? 'adrift' : u.state, wardens: c.wardens, hands: c.hands };
  };
  const world = {
    ours: () => [carrier, craft.fighter, craft.cutter, craft.frigate], foes: () => [], get raidOn() { return m.s.t < raidUntil; }, kiln: kilnOf,
    views: new Set(VIEWS), possessed: true, ordered: new Set(['any', 'launch', 'move', 'attack', 'escort', 'salvage'])
  };
  const send = (u, id) => {
    u.p = m.posOf(id);
    u.v = m.velOf(id);
    u.out = true;
    u.parked = false;
  };
  const home = (u) => Object.assign(u, { p: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 }, out: false, parked: true, target: null, scan: null });
  while (m.s.t < maxT && !m.complete) {
    // A craft with a load comes home (and hands it over on the next step); one whose job is gone or done comes home.
    for (const u of Object.values(craft)) {
      if (m.s.carry[u.id]?.length) home(u);
      else if (u.out && (!u.target || !m.here(u.target) || (u.scan && m.s.done[u.scan]))) home(u);
    }
    // What to do next: each thing an open objective wants, by a craft that can take it and is free.
    for (const O of M.objectives ?? []) {
      if (!m.open(O)) continue;
      const want = O.kind === 'salvage' ? O.things.filter((id) => m.here(id)) : O.kind === 'rescue' ? [O.thing].filter((id) => m.here(id)) : [];
      for (const id of want) {
        const u = m.takes(m.thing(id), 'fighter') ? craft.fighter : craft.cutter;
        if (u.out || m.s.carry[u.id]?.length || Object.values(craft).some((x) => x.target === id)) continue;
        send(u, id);
        u.target = id;
      }
      if (O.kind === 'scan' && m.here(O.thing) && !craft.fighter.out && !m.s.carry[craft.fighter.id]?.length) send(craft.fighter, O.thing), (craft.fighter.target = O.thing), (craft.fighter.scan = O.id);
      if (O.kind === 'escort') Object.assign(carrier, { p: m.posOf(O.thing) });
      if (O.kind === 'board' && m.here(O.thing)) {
        // A cutter sent to dock with her and board (a Kiln ship: struck first, then the Shrike to breach her); taken,
        // she is claimed (or scuttled, if that is what is wanted).
        const kiln = m.thing(O.thing).kind === 'kiln';
        if (kiln) struck[m.thing(O.thing).unit] ??= m.s.t + 60;
        if (kiln && m.s.things[O.thing].ks !== 'adrift') continue;
        const u = kiln ? craft.frigate : craft.cutter;
        if (!u.out && !m.s.carry[u.id]?.length) send(u, O.thing), (u.target = O.thing), (u.board = O.thing);
        if (m.boarding(O.thing)?.phase === 'taken') m.decide(O.thing, O.want === 'scuttle' ? 'scuttle' : 'claim');
      }
    }
    for (const a of m.step(dt, world)) {
      if (a.do === 'raid') raidUntil = m.s.t + 60;
      if (a.do === 'failed') problems.push(`${M.id}: "${a.O.id}" failed with nothing against it`);
    }
  }
  if (!m.complete) problems.push(`${M.id}: not finished after ${maxT} s of doing what it asks (left: ${(M.objectives ?? []).filter((O) => !O.optional && !m.s.done[O.id]).map((O) => O.id).join(', ')})`);
  return { done: Object.keys(m.s.done), failed: Object.keys(m.s.failed), t: m.s.t, got: m.s.got, survivors: m.s.survivors, problems };
}
