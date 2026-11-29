// Who is aboard, for the ship view (ship-view.mjs) and possession (possess.mjs): design/COMMAND.md phase 3.
//
// The crew are drawn by several systems, each keeping its own: the officers the career brings aboard (career.mjs
// `people`, also in free roam), the posts the watch bill mans (watch.mjs `posts`; a ship with no routine has her
// stations' crew, crew.mjs `boardCrew`), and the keepers of the rooms brought to life (life.mjs). The roster reads
// them all, as they are now, into one list of entries; it keeps nothing and changes nothing. The off-watch hands in the
// drums (hands.mjs) are a crowd drawn only round you while you walk there, so they are not on it.
//
// An entry: { key (the same on every page: `officer:<id>`, `post:<station index>`, `keeper:<room id>`), m (the crew
// member drawn, or null), name (or null: a nameless hand, known by their post), dept, job, room, seg, person (their
// file's id), seat ('helm', 'gun' or null: what going into them puts you in), watch (a line), ship (set only for
// someone aboard another ship: reached through the crossing, main.mjs), craft (a fighter pilot of the space map's flights:
// her id in fleet.mjs; `seat: 'fighter'`) }.
//
// People aboard another ship come from the player's career (`K.everyone`, career.mjs `careerFor`): its officers who
// stand on her. Their names are read from their own files once.

import { fetchJson } from '../core/ship.mjs';
import { fmt } from './watch.mjs';

/** A craft's pilot (fleet.mjs): where she is or what she is doing, now. */
const craftLine = (G, e, how) => {
  const c = G.fleet?.craft(e.craft);
  return c ? G.fleet[how](c) : e[how === 'whereOf' ? 'where' : 'doing'] ?? '';
};

/** What a pose looks like someone is doing. */
const POSE = {
  sitChair: 'sitting at their station',
  workTable: 'at work',
  talk: 'talking',
  lookAround: 'keeping a lookout',
  idle: 'standing by',
  walk: 'walking'
};
/** A hangar crew member's job (hangar-crew.mjs `WORK.own`). */
const HANGAR_JOB = { tow: 'Hangar crew, stores', check: 'Hangar crew, fighter checks', hose: 'Hangar crew, fuelling', drift: 'Hangar crew, rigging' };
export const DEPT_NAME = { command: 'Command', flight: 'Flight', engineering: 'Engineering', crew: 'Ship’s company' };

export class Roster {
  /** `G` the game in hand (main.mjs): its `career`, `routine`, `life`, `orders`, `guns`, `C`, `L`. `ctx`: `here` the
   *  ship this page runs, `people` (the people loaded: content/people/), `helmRoom`. */
  constructor(G, { here, people, helmRoom }) {
    Object.assign(this, { G, here, people, helmRoom });
    this.far = new Map(); // id → the person's file, for someone aboard another ship
    for (const p of G.career?.K?.everyone ?? []) {
      if (p.ship === here || this.far.has(p.id) || people.get(p.id)) continue;
      this.far.set(p.id, null);
      fetchJson(`content/people/${p.id}.json`).then((f) => this.far.set(p.id, f), () => {});
    }
  }

  /** Everyone, now: this ship's people first, then those aboard another ship. */
  list() {
    const { G } = this, out = [], seen = new Set();
    const add = (e) => {
      if (seen.has(e.key)) return;
      seen.add(e.key);
      out.push(e);
    };
    // The officers (career.mjs `place`): aboard in free roam as in the career.
    for (const [id, p] of G.career?.people ?? []) {
      add({ key: `officer:${id}`, m: p.m, name: p.name, dept: p.dept ?? 'command', job: p.job ?? this.postOf(id) ?? 'Officer', room: p.room, seg: p.seg, person: id, seat: this.crewSeat(id), watch: this.watchOfLeader(id) });
    }
    // The posts the watch bill mans (watch.mjs), or, on a ship with no routine, her stations' crew (crew.mjs).
    const R = G.routine;
    if (R?.posts) {
      for (const p of R.posts) {
        if (!p.m) continue;
        const s = p.s;
        add({ key: `post:${p.k}`, m: p.m, name: null, dept: s.dept ?? 'crew', job: s.post ?? 'Hand', room: s.room, seg: s.seg, person: null, seat: this.postSeat(s), watch: this.watchOf(s) });
      }
    } else {
      for (const m of R?.crew ?? []) {
        const s = m.spec;
        if (!s || s.hostile || s.surrender) continue; // a prize's crew are not ours (boarding.mjs)
        const k = G.L.stations.indexOf(s);
        const name = s.person ? (this.people.get(s.person)?.name ?? G.orders?.crew.find((c) => c.id === s.person)?.who ?? null) : null;
        add({ key: s.person ? `officer:${s.person}` : `post:${k}`, m, name, dept: s.dept ?? 'crew', job: s.post ?? 'Hand', room: s.room, seg: s.seg, person: s.person ?? null, seat: s.person ? this.crewSeat(s.person) : this.postSeat(s), watch: 'Stands her watch all the time' });
      }
    }
    // The keepers of the rooms brought to life (life.mjs).
    for (const [id, s] of G.life?.st ?? []) {
      const k = s.keeper, K = s.R.keeper;
      if (!k?.m || k.out || !K) continue;
      const who = this.people.get(K.who);
      add({ key: `keeper:${id}`, m: k.m, name: who?.name ?? K.who, dept: who?.dept ?? K.dept ?? 'crew', job: who?.job ?? `Keeper of the ${(s.room?.name ?? id).toLowerCase()}`, room: s.room?.id ?? id, seg: s.room?.seg, person: K.who, seat: null, watch: s.period?.id ? `The room’s day: ${s.period.id}` : 'Day work' });
    }
    // The hangar's crews at work (hangar-crew.mjs; the routine's posts they took are on the list as posts already) and
    // the people passing along the fixed hull's passages (traffic.mjs): nameless hands, known by their work.
    for (const w of G.hangarCrew?.workers ?? []) {
      if (w.adopted || w.key == null || !w.m) continue;
      add({ key: `hangar:${w.key}`, m: w.m, name: null, dept: 'flight', job: HANGAR_JOB[w.kind] ?? 'Hangar crew', room: G.hangarCrew.room?.id, seg: null, person: null, seat: null, watch: 'Day work' });
    }
    for (const m of G.traffic?.crew ?? []) {
      if (m.passKey == null) continue;
      add({ key: `passer:${m.passKey}`, m, name: null, dept: m.dept ?? 'crew', job: 'Hand, on an errand', room: m.room?.id, seg: null, person: null, seat: null, watch: 'Day work' });
    }
    // A boarding party across in a prize (boarding.mjs): the cutter's crew, as aboard her.
    for (const e of G.boarding?.entries() ?? []) add(e);
    // The fighter pilots of her flights (fleet.mjs, the space map): no body drawn, a fighter to go into.
    for (const e of G.fleet?.pilots() ?? []) add(e);
    // Aboard another ship: the player's career's officers who stand on her.
    for (const p of G.career?.K?.everyone ?? []) {
      if (p.ship === this.here || seen.has(`officer:${p.id}`)) continue;
      const f = this.people.get(p.id) ?? this.far.get(p.id);
      add({ key: `officer:${p.id}`, m: null, name: f?.name ?? p.id, dept: f?.dept ?? 'crew', job: f?.job ?? 'Crew', room: null, seg: null, person: p.id, seat: null, watch: '', ship: p.ship });
    }
    // The crew as Sims (crew-life.mjs, design/COMMAND.md phase 6): their names put in, and the named crew with no body
    // drawn added (`bodiless`).
    return this.G.crew?.decorate(out) ?? out;
  }

  /** The entry with `key`, now (or null). */
  find(key) {
    return this.list().find((e) => e.key === key) ?? null;
  }

  /** The post of the layout station that names person `id`. */
  postOf(id) {
    return this.G.L.stations?.find((s) => s.person === id)?.post ?? null;
  }

  /** What going into a small ship's hand puts you in: their job (crew-orders.mjs), the helm or the gun, or their suit
   *  out on a space walk. */
  crewSeat(id) {
    const c = this.G.orders?.crew.find((x) => x.id === id), job = c?.job;
    if (c && this.G.eva?.isOut(c)) return 'eva'; // out on a space walk (eva.mjs): going into them is into their suit, out there
    return job === 'helm' ? 'helm' : job === 'gun' && this.G.guns?.turrets?.length ? 'gun' : null;
  }

  /** A post at the helm (the carrier's helmsman) is the helm seat. */
  postSeat(s) {
    return s.room === this.helmRoom && /helm/i.test(s.post ?? '') ? 'helm' : null;
  }

  /** The watch line for post `s` (watch.mjs: on every watch, day work, off watch). */
  watchOf(s) {
    const R = this.G.routine;
    if (!R?.watchAt) return '';
    if (s.watch === 'day') return 'Day worker, 0800 to 1700';
    if (s.watch === 'off') return s.hours ? `Off watch, here ${s.hours.join(' to ').replace(/:/g, '')}` : 'Off watch';
    const w = R.watchAt();
    return `${w.section.name}, ${w.w.name.toLowerCase()} watch, until ${fmt(w.end)}`;
  }

  /** An officer who leads a watch section (watches.json `sections[].leader`). */
  watchOfLeader(id) {
    const s = this.G.routine?.sections?.find((x) => x.leader?.id === id);
    return s ? `Leads ${s.name.toLowerCase()}` : 'Keeps no watch';
  }

  /** Where entry `e` is: the room and the deck (or the ship they are aboard). */
  whereOf(e) {
    const { C } = this.G;
    if (e.craft) return craftLine(this.G, e, 'whereOf');
    if (e.ship) return `Aboard the ${e.ship}`;
    const room = e.m?.room ?? C.rooms.get(e.room);
    const deck = e.m?.deck ?? room?.deck;
    return [room?.name, deck != null ? C.deckName(deck) : null].filter(Boolean).join(' · ');
  }

  /** What entry `e` is doing now: their seat, their job aboard a small ship, a room's day, or their pose. */
  doingOf(e, mode) {
    const { G } = this, m = e.m;
    if (e.craft) return craftLine(G, e, 'doingOf');
    if (e.ship) return 'At their post aboard her: go across to see';
    const c = e.person && G.orders?.crew.find((x) => x.id === e.person);
    if (c) return G.orders.doing(c, mode);
    if (e.key.startsWith('keeper:')) {
      const p = G.life?.period(e.key.slice(7));
      if (p?.doing) return p.doing;
    }
    if (e.bodiless) return e.doing ?? 'off watch';
    if (!m) return 'coming aboard';
    if (m.route && !(m.once && m.arrived)) return m.float ? 'on the move, hand over hand' : 'walking';
    const pose = POSE[m.pose] ?? 'standing by';
    return m.float && m.pose === 'idle' ? 'holding on, standing by' : pose;
  }
}
