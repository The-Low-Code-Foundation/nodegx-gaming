// The crew as Sims (design/COMMAND.md phase 6): about forty named crew with needs, moods, traits and a history, and
// everyone else (about 730) counted per department and watch section: how many, how tired, how happy, how trained.
//
// Free will is the Life Sim game's (games/life-sim/src/game/life.mjs `score` and `choose`): every offer the ship has
// (offers.mjs) scored by what it would do for the needs (needs.mjs `urge`, steep near empty), liked more or less by
// traits (traits.mjs), one of the best three picked, the best most often. Aboard, two things the Life Sim does not
// have decide it:
//
// - **The watch bill.** Someone on watch (their section's watch, watches.json; day work 0800 to 1700; general
//   quarters for everyone) is at their post: their needs fall at the watch's rates, and they choose nothing.
// - **Room.** Each room offers its needs to so many at once (`cap`). The counted crew off watch share out their time
//   by the same scores, all together; where more want an offer than the ship has room for, each gets that share of it
//   (`served`), and the rest of their time does nothing for them. So a department's mood says which room the ship is
//   short of, and the jobs board (`shortages`) says so in words.
//
// Everything is in ship time (the routine's clock: `step(t)` with its `t`), so it runs as fast as the clock does
// (time compression, sleeping through a watch) and catches up a jump in steps of ten ship minutes. It draws its own
// random numbers (`rand`, kept in the state), never Math.random, and touches nothing but its own state: no three.js,
// no DOM, so tools/check.mjs runs it headless.
//
// The state (`this.s`, kept in the voyage by src/carrier/crew-life.mjs) holds all that changes: the clock it last
// stepped to, the dice, the resources, each named person's needs, moodlets and what they are doing, each counted
// group, the recruits waiting, the people hired or named since, the rooms bought, and the running shortages.

import { NEEDS, NEED_IDS, DECAY, urge, CRITICAL, MOODLETS, moodOf, happinessOf, needsAt, EMOTIONS } from './needs.mjs';
import { decayOf, likingOf, alwaysOf, ignoredBy, afterOf, learnOf, rollTraits, TRAITS } from './traits.mjs';
import { offersOf, ALL } from './offers.mjs';
import { periodAt, hm } from '../life.mjs';

const DAY = 86400;
const STEP = 600; // ship seconds a step
const CATCH_UP = 3 * DAY; // the most it catches up at once (a page left for days starts there)
const SECTIONS = ['red', 'white', 'blue'];
/** Training is read in steps this many points apart (`trainingOf`), so a drift of a point or two changes nothing the
 *  guns, the helm or damage control do (the scripted checks' runs keep their hashes). */
export const TRAIN_STEP = 10;
/** How much a step of training does: errors and times ×(1 − this) a step better, ×(1 + this) a step worse. */
const TRAIN_K = 0.12;
/** Ship hours a place in the sick bay takes to send one of the hurt back to duty (× the medical department's `k`). */
const TREAT_H = 8;
/** Which department works in a room, by its system (compartments) or use (drum rooms); the rest (berths, passages, the
 *  gym) hold whoever is off watch there. */
const DEPT_OF = {
  magazine: 'weapons', armoury: 'weapons', pdc: 'weapons', turret: 'weapons',
  sensors: 'command', bridge: 'command', ops: 'command', wardroom: 'command', officers: 'command',
  damage: 'engineering', 'life-support': 'engineering', aux: 'engineering', power: 'engineering', engineering: 'engineering', heat: 'engineering',
  reactor: 'engineering', cooling: 'engineering', drive: 'engineering', water: 'engineering', repair: 'engineering', tanks: 'engineering', workshop: 'engineering',
  stores: 'supply', welfare: 'supply', mess: 'supply', hydro: 'supply',
  hangar: 'flight', flight: 'flight', marines: 'marines', medical: 'medical'
};

/** Dice of its own (mulberry32), kept in the state so a reload goes on where it left off. */
function rng(s) {
  return () => {
    s.rs = (s.rs + 0x6d2b79f5) | 0;
    let t = s.rs;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Which section keeps the watch at ship time `t` (watch.mjs `Routine.watchAt`, from watches.json alone). */
export function sectionAt(W, t) {
  const ws = W.watches.map((w) => [hm(w.from), hm(w.to)]);
  const day = Math.floor(t / DAY), s = t - day * DAY;
  const i = Math.max(0, ws.findIndex(([a, b]) => s >= a && s < b));
  const first = W.sections.findIndex((x) => x.id === W.first);
  return W.sections[(first + day * ws.length + i) % W.sections.length].id;
}

const clamp = (v) => Math.max(0, Math.min(100, v));
/** Health mends by itself (points a ship hour) in someone rested, fed and fit, up to 90; the sick bay does the rest. */
const heal = (n) => (n.health < 90 && n.sleep > 45 && n.food > 35 ? 0.15 + 0.2 * (n.fitness / 100) : 0);
const hourOf = (t) => (((t % DAY) + DAY) % DAY) / 3600;

export class CrewSim {
  /** `D` content/crew/index.json; `W` the ship's watches.json; `L` her layout (rooms, bunks); `kinds` the rooms you
   *  buy (bought.mjs `loadKinds`); `state` a saved state (or null: a fresh crew); `ship` this page's ship. */
  constructor(D, { W, L, kinds = new Map(), state = null, ship = 'carrier', seed = 7 }) {
    Object.assign(this, { D, W, L, kinds, ship });
    this.s = state?.v === 1 ? state : this.fresh(seed);
    this.rand = rng(this.s);
    this.rooms = [...(L.drum?.rooms ?? []), ...(L.compartments ?? [])].map((r) => ({ id: r.id, use: r.use, system: r.system, bunks: r.bunks, name: r.name }));
    this.byRoom = new Map(this.rooms.map((r) => [r.id, r]));
    this.supply();
    // Where each department's training began (`trainingOf` reads it against this): a fresh crew's, or, for a voyage
    // saved before it was kept, where it is now.
    this.s.base ??= Object.fromEntries(Object.keys(D.departments).map((d) => [d, this.dept(d).trained]));
    for (const g of Object.values(this.s.groups)) g.hurt ??= 0;
  }

  // --- the crew ---

  fresh(seed) {
    const s = { v: 1, t: null, rs: seed | 0, resources: this.D.resources ?? 0, people: {}, groups: {}, recruits: [], hired: [], named: [], bought: [], short: {}, made: 0 };
    const r = rng(s);
    for (const [id, d] of Object.entries(this.D.departments)) {
      for (const [sec, n] of Object.entries(d.aboard)) s.groups[`${id}|${sec}`] = { n, needs: needsAt(0, Object.fromEntries(NEED_IDS.map((k) => [k, 62 + r() * 22]))), training: d.training ?? 50 };
    }
    for (const p of this.D.people) s.people[p.id] = this.newState(p, r);
    return s;
  }

  newState(p, r = this.rand, from = null) {
    return { needs: from ? { ...from } : needsAt(0, Object.fromEntries(NEED_IDS.map((k) => [k, 55 + r() * 40]))), moods: {}, doing: null, skill: p.skill ?? 40, mood: 'fine' };
  }

  /** Every named person's definition: the file's, then those hired and those named since. */
  get named() {
    return [...this.D.people, ...this.s.hired, ...this.s.named];
  }

  def(id) {
    return this.named.find((p) => p.id === id) ?? null;
  }

  /** The named person a roster entry (src/carrier/roster.mjs) is: by their person file, their fighter, or the post
   *  they stand in the section on watch now (`section`), or the key they were named by. */
  of(e, section = null) {
    if (!e) return null;
    const N = this.named;
    if (e.person) {
      const p = N.find((x) => x.person === e.person);
      if (p) return p;
    }
    if (e.craft) return N.find((x) => x.craft === e.craft) ?? null;
    const k = e.key?.match(/^post:(\d+)$/);
    if (k && section) return N.find((x) => x.post === Number(k[1]) && x.section === section) ?? null;
    return N.find((x) => x.key && x.key === e.key) ?? null;
  }

  // --- rooms and what they offer ---

  /** The kind bought into room `id`, or null. */
  kindOf(id) {
    return this.s.bought.find((b) => b.room === id)?.kind ?? null;
  }

  /** What the ship can give at once, by offer: { cap, rooms: [{ id, cap }] }; again whenever a room is bought. */
  supply() {
    this.cap = new Map();
    for (const r of this.rooms) {
      const kind = this.kindOf(r.id);
      if (r.use === 'spare' && !kind) continue;
      for (const { offer, cap } of offersOf(r, kind)) {
        const c = this.cap.get(offer.id) ?? this.cap.set(offer.id, { cap: 0, rooms: [] }).get(offer.id);
        c.cap += cap;
        c.rooms.push({ id: r.id, cap, kind });
      }
    }
  }

  /** Whether the keeper of bought room `id` is instructing in it at ship time `t` (its period says `coach`). */
  coaching(id, t) {
    const kind = this.kindOf(id), T = kind && this.kinds.get(kind);
    if (!T || this.keeperOf(id) == null) return false;
    return !!periodAt(T, t)?.coach;
  }

  /** The named keeper of bought room `id`: the person who `keeps` its kind, for the first room of the kind only. */
  keeperOf(id) {
    const kind = this.kindOf(id);
    if (!kind || this.s.bought.find((b) => b.kind === kind)?.room !== id) return null;
    return this.named.find((p) => p.keeps === kind)?.id ?? null;
  }

  /** The share of an offer's room that has an instructor at work in it now (0 to 1). */
  coachShare(id, t) {
    const c = this.cap.get(id);
    if (!c?.cap) return 0;
    let k = 0;
    for (const r of c.rooms) if (r.kind && this.coaching(r.id, t)) k += r.cap;
    return k / c.cap;
  }

  // --- the clock ---

  /** On to ship time `t`. `ctx`: `gq` (general quarters), `flying` (a Set of the fighters out, fleet.mjs ids),
   *  `you` (the named person you are in: their free will waits, and you see to their needs). */
  step(t, ctx = {}) {
    if (this.s.t == null || t < this.s.t) return void (this.s.t = t);
    let t0 = Math.max(this.s.t, t - CATCH_UP);
    while (t - t0 >= 1) {
      const dt = Math.min(STEP, t - t0);
      this.tick(t0, dt, ctx);
      t0 += dt;
    }
    this.s.t = t;
  }

  /** Who is on duty: `watch` (their section's watch, day work), `quarters` (general quarters), `flying`, `keeping`
   *  (their bought room's day), `standby` (a pilot on the flying list), or null (off). */
  dutyOf(p, t, ctx) {
    const h = hourOf(t);
    if (p.ship && p.ship !== this.ship) return 'away';
    if (ctx.gq) return 'quarters';
    if (p.craft && ctx.flying?.has(p.craft)) return 'flying';
    // A keeper keeps their room through the working day and whenever its day has them instructing (`coach`); the rest
    // of its day they are off, like anyone.
    if (p.keeps) {
      const room = this.s.bought.find((b) => b.kind === p.keeps)?.room;
      const P = room && periodAt(this.kinds.get(p.keeps), t);
      if (room) return P?.keeper && (P.coach || (h >= 8 && h < 17)) ? 'keeping' : null;
    }
    if (p.craft) return h >= 8 && h < 12 ? 'standby' : null;
    if (p.section === 'day') return h >= 8 && h < 17 ? 'watch' : null;
    if (SECTIONS.includes(p.section)) return sectionAt(this.W, t) === p.section ? 'watch' : null;
    return null;
  }

  tick(t0, dt, ctx) {
    const hrs = dt / 3600, t = t0 + dt / 2, h = hourOf(t), s = this.s;
    const watchSec = sectionAt(this.W, t);
    // The counted crew: each group on duty, or off and sharing out its time by what it needs.
    const plans = [];
    const demand = new Map();
    for (const [k, g] of Object.entries(s.groups)) {
      const [dept, sec] = k.split('|');
      const on = ctx.gq ? 'quarters' : (sec === 'day' ? h >= 8 && h < 17 : sec === watchSec) ? 'watch' : null;
      const shares = on ? null : this.groupShares(g.needs, h);
      plans.push({ g, dept, on, shares });
      if (shares) for (const [o, w] of shares) demand.set(o, (demand.get(o) ?? 0) + w * g.n);
    }
    // The counted hurt want the sick bay (they are seen to below, as its places allow).
    const hurt = Object.values(s.groups).reduce((a, g) => a + (g.hurt ?? 0), 0);
    if (hurt) demand.set('treat', (demand.get('treat') ?? 0) + hurt);
    // The named off duty: what they are doing, or about to.
    const named = this.named;
    for (const p of named) {
      const st = s.people[p.id] ?? (s.people[p.id] = this.newState(p));
      let duty = p.id === ctx.you ? null : this.dutyOf(p, t, ctx);
      // A need at the bottom takes a keeper or a pilot on standby off it (not a watch or general quarters).
      if ((duty === 'keeping' || duty === 'standby') && Object.entries(CRITICAL).some(([k, low]) => st.needs[k] < low)) duty = null;
      st.duty = duty;
      if (duty || p.id === ctx.you) continue;
      if (!st.doing || t0 >= st.doing.until) this.choose(p, st, t0, h, demand);
      if (st.doing) demand.set(st.doing.offer, (demand.get(st.doing.offer) ?? 0) + 1);
    }
    // What each offer can give: its room against who wants it.
    const served = new Map();
    for (const [o, want] of demand) {
      const cap = this.cap.get(o)?.cap ?? 0;
      served.set(o, want > 0 ? Math.min(1, cap / want) : 1);
      const sh = s.short[o] ?? (s.short[o] = { want: 0, got: 0 });
      const keep = Math.exp(-hrs / 24);
      sh.want = sh.want * keep + want * hrs;
      sh.got = sh.got * keep + Math.min(want, cap) * hrs;
    }
    for (const P of plans) this.tickGroup(P, hrs, h, t, served);
    if (hurt) this.treat(hrs, served.get('treat') ?? 1);
    for (const p of named) this.tickPerson(p, s.people[p.id], t0, dt, h, ctx, served);
    // The hydroponics bay's greens: at every meal, everyone's food goes further (and a moodlet for the named).
    if (s.bought.some((b) => b.kind === 'hydroponics') && [7, 12.5, 18].some((m) => h >= m && h - hrs / 2 < m + 0.25)) {
      for (const p of named) this.add(s.people[p.id], 'greens', t0);
    }
  }

  /** How someone with `needs` (and `traits`) at hour `h` would share out their time among the ship's offers: a Map
   *  offer → share, from free will's scores (`score`), squared as `choose` weighs them, over the best four. */
  shares(needs, traits, h, not = null) {
    const top = this.score(needs, traits, h).filter((o) => o.offer.id !== not).slice(0, 4).filter((o) => o.score > 0.005);
    const sum = top.reduce((a, o) => a + o.score ** 2, 0);
    return new Map(sum ? top.map((o) => [o.offer.id, o.score ** 2 / sum]) : []);
  }

  /** A counted group's shares off watch: so many asleep (more at night and the more tired they are: sleep is taken
   *  in one go, not shared out by score), the rest awake and sharing out their time as `shares` does. */
  groupShares(needs, h) {
    const n = needs.sleep, night = h >= 22 || h < 6;
    const a = night ? Math.max(0.3, Math.min(0.95, (95 - n) / 45)) : Math.max(0, Math.min(0.8, (60 - n) / 40));
    const awake = this.shares(needs, [], h, 'sleep');
    const out = new Map([...awake].map(([o, w]) => [o, w * (1 - a)]));
    if (a > 0) out.set('sleep', a);
    return out;
  }

  /** Every offer the ship has room for, scored by what it would do for the needs (the Life Sim's `score`): each
   *  need's urge now minus its urge after, times how much their traits like it. `only`: a need that cannot wait. */
  score(needs, traits, h, only = null) {
    const out = [];
    for (const [id, c] of this.cap) {
      if (!c.cap) continue;
      const o = ALL.get(id);
      if (only && !(o.gives[only] > 0)) continue;
      if (!only && o.when && !o.when(needs, h)) continue;
      let score = o.bonus?.(needs, h) ?? 0;
      for (const [k, rate] of Object.entries(o.gives)) {
        const v = needs[k];
        score += urge(v) - urge(Math.min(100, v + (rate * o.minutes) / 60));
      }
      // Training gives nothing a body needs; the keen like it anyway (as the Life Sim's study for a happy Sim).
      if (o.skill) score += 0.03;
      score *= likingOf(traits, id);
      out.push({ offer: o, score });
    }
    return out.sort((a, b) => b.score - a.score);
  }

  /** Free will for named person `p`: one of the best three, the best most often; a need at the bottom first; and if
   *  the room for it is full (by its `served` share last time), the next best, with a moodlet for the trouble. */
  choose(p, st, t0, h, demand) {
    const crit = Object.entries(CRITICAL).find(([k, low]) => st.needs[k] < low)?.[0] ?? null;
    let top = this.score(st.needs, p.traits ?? [], h, crit).filter((o) => o.score > 0.005).slice(0, 3);
    if (!top.length) return void (st.doing = null);
    let r = this.rand() * top.reduce((a, o) => a + o.score ** 2, 0);
    let pick = top.find((o) => (r -= o.score ** 2) <= 0) ?? top[0];
    const c = this.cap.get(pick.offer.id), want = (demand.get(pick.offer.id) ?? 0) + 1;
    if (c && want > c.cap && this.rand() > c.cap / want) {
      this.add(st, 'noRoom', t0);
      pick = top.find((o) => o !== pick) ?? pick;
    }
    const rooms = this.cap.get(pick.offer.id)?.rooms ?? [];
    const w = rooms.reduce((a, x) => a + x.cap * (x.kind ? 3 : 1), 0);
    let q = this.rand() * w;
    const room = rooms.find((x) => (q -= x.cap * (x.kind ? 3 : 1)) <= 0) ?? rooms[0];
    st.doing = { offer: pick.offer.id, room: room?.id ?? null, until: t0 + pick.offer.minutes * 60, before: { ...st.needs }, why: crit };
  }

  tickGroup({ g, dept, on, shares }, hrs, h, t, served) {
    const mult = on ? DECAY[on] : null;
    const asleep = shares ? (shares.get('sleep') ?? 0) * (served.get('sleep') ?? 1) : 0;
    for (const n of NEEDS) {
      let k = mult?.[n.id] ?? 1;
      if (!on) k = k * (1 - asleep) + (DECAY.asleep[n.id] ?? 1) * asleep;
      g.needs[n.id] -= n.decay * k * hrs;
    }
    if (shares) {
      for (const [id, w] of shares) {
        const o = ALL.get(id), got = w * (served.get(id) ?? 1), coach = o.coach ? this.coachShare(id, t) : 0;
        for (const [k, rate] of Object.entries(o.gives)) g.needs[k] += rate * got * hrs * (rate > 0 && o.coach?.gives ? 1 + (o.coach.gives - 1) * coach : 1);
        if (o.skill) g.training += o.skill * got * hrs * (1 + ((o.coach?.skill ?? 1) - 1) * coach) * 0.5;
      }
    } else if (on === 'watch') g.training += 0.01 * hrs; // drills on watch
    g.needs.health += heal(g.needs) * hrs;
    for (const id of NEED_IDS) g.needs[id] = clamp(g.needs[id]);
    g.training = Math.min(100, g.training);
  }

  tickPerson(p, st, t0, dt, h, ctx, served) {
    const hrs = dt / 3600, traits = p.traits ?? [];
    const d = st.doing && !st.duty && p.id !== ctx.you ? ALL.get(st.doing.offer) : null;
    const mult = st.duty === 'quarters' || st.duty === 'flying' ? DECAY.quarters : st.duty && st.duty !== 'away' ? DECAY.watch : null;
    for (const n of NEEDS) {
      const k = (mult?.[n.id] ?? 1) * (d?.slows?.[n.id] ?? 1);
      st.needs[n.id] -= n.decay * decayOf(traits, n.id, h) * k * hrs * (st.duty === 'away' ? 0.6 : 1);
    }
    // Keeping their room: in it all day, with people, and what it offers rubs off on them a little.
    if (st.duty === 'keeping') {
      const K = this.kinds.get(p.keeps);
      for (const { offer } of offersOf({}, K?.buy.offers)) for (const [k, rate] of Object.entries(offer.gives)) if (rate > 0) st.needs[k] += rate * 0.25 * hrs;
      st.needs.company += 20 * hrs;
    }
    if (st.duty === 'away') for (const id of NEED_IDS) st.needs[id] += 0.5 * NEEDS.find((x) => x.id === id).decay * hrs; // aboard another ship: her own routine sees to most of it
    if (d) {
      const got = served.get(d.id) ?? 1, coach = d.coach && st.doing.room && this.coaching(st.doing.room, t0) ? d.coach : null;
      for (const [k, rate] of Object.entries(d.gives)) st.needs[k] += rate * got * hrs * (rate > 0 && coach?.gives ? coach.gives : 1);
      if (d.skill) st.skill = Math.min(100, st.skill + d.skill * got * hrs * (coach?.skill ?? 1) * learnOf(traits, this.skillOf(p)));
      const full = d.until && st.needs[d.until] >= 99;
      if (full || t0 + dt >= st.doing.until) {
        if (d.moodlet && (!d.moodletIf || d.moodletIf(st.doing.before))) this.add(st, d.moodlet, t0);
        if (coach?.moodlet) this.add(st, coach.moodlet, t0);
        for (const m of afterOf(traits, d.id)) this.add(st, m, t0);
        st.doing = null;
      }
    } else if (st.duty === 'watch' || st.duty === 'keeping') st.skill = Math.min(100, st.skill + 0.01 * hrs);
    st.needs.health += heal(st.needs) * hrs;
    for (const id of NEED_IDS) st.needs[id] = clamp(st.needs[id]);
    this.moodsOf(p, st, t0 + dt);
  }

  /** Moodlets now: the timed ones still running, the needs' (less those their traits ignore), the traits' own. */
  moodsOf(p, st, t) {
    for (const [id, until] of Object.entries(st.moods)) if (until <= t) delete st.moods[id];
    const ig = ignoredBy(p.traits ?? []), on = new Set(st.active ?? []);
    const needs = Object.entries(MOODLETS).filter(([id, m]) => m.when && !m.trait && !ig.has(id) && m.when(st.needs, on.has(id))).map(([id]) => id);
    const traits = alwaysOf(p.traits ?? []).filter((id) => !MOODLETS[id].when || MOODLETS[id].when(st.needs));
    st.active = [...needs, ...traits, ...Object.keys(st.moods)];
    st.mood = moodOf(st.active).emotion;
  }

  /** Gives `st` moodlet `id` from ship time `t` (a timed one: again from now if they have it). */
  add(st, id, t = this.s.t ?? 0) {
    const m = MOODLETS[id];
    if (m?.minutes) st.moods[id] = t + m.minutes * 60;
  }

  skillOf(p) {
    return this.D.departments[p.dept]?.skill ?? 'ops';
  }

  // --- what happens aboard ---

  /** Something that happened aboard (crew-life.mjs passes the ship's events on): `hit` (everyone tenser; the named
   *  under fire), `stood-down`, `landed` ({ craft }: her pilot came home). */
  event(kind, data = {}) {
    const t = this.s.t ?? 0;
    if (kind === 'hit') {
      for (const g of Object.values(this.s.groups)) g.needs.stress = clamp(g.needs.stress - 6);
      if (data.room) this.injure(data.room, data.holed?.length ?? 1, t);
      for (const p of this.named) {
        const st = this.s.people[p.id];
        if (!st || (p.ship && p.ship !== this.ship)) continue;
        st.needs.stress = clamp(st.needs.stress - 6 * decayOf(p.traits ?? [], 'stress', 12));
        this.add(st, 'underFire', t);
      }
    } else if (kind === 'stood-down') {
      for (const p of this.named) if (this.s.people[p.id] && (!p.ship || p.ship === this.ship)) this.add(this.s.people[p.id], 'stoodDown', t);
    } else if (kind === 'landed') {
      const p = this.named.find((x) => x.craft === data.craft);
      if (p) this.add(this.s.people[p.id], 'cameHome', t);
    }
  }

  // --- the hurt and the sick bay ---

  /** A hit in room `id` through `holed` compartments: some of the people who work there hurt (the counted, by the
   *  section on watch for a workplace, else one off watch), and any of the named who were in it. */
  injure(id, holed = 1, t = this.s.t ?? 0) {
    const r = this.byRoom.get(id);
    if (!r) return 0;
    const dept = DEPT_OF[r.system] ?? DEPT_OF[r.use] ?? null;
    const watch = sectionAt(this.W, t);
    const depts = dept ? [dept] : Object.keys(this.D.departments);
    const pickDept = depts[Math.floor(this.rand() * depts.length)];
    const secs = Object.keys(this.D.departments[pickDept].aboard);
    const sec = dept ? (secs.includes(watch) ? watch : secs[0]) : secs.filter((x) => x !== watch)[Math.floor(this.rand() * Math.max(1, secs.length - 1))] ?? secs[0];
    const g = this.s.groups[`${pickDept}|${sec}`];
    let n = 0;
    if (g && g.n > g.hurt) {
      n = Math.min(g.n - g.hurt, Math.round(this.rand() * (1 + 1.5 * holed)));
      g.hurt += n;
      g.needs.health = clamp(g.needs.health - (n / Math.max(1, g.n)) * 60);
    }
    for (const p of this.named) {
      const st = this.s.people[p.id];
      if (!st || (p.ship && p.ship !== this.ship)) continue;
      const here = st.doing?.room === id || (st.duty && p.post != null && this.L.stations?.[p.post]?.room === id);
      if (!here) continue;
      st.needs.health = clamp(st.needs.health - 25 - this.rand() * 25);
      this.add(st, 'hurt', t);
      n++;
    }
    (this.s.hurtLog ??= []).push({ t, room: id, n });
    if (this.s.hurtLog.length > 20) this.s.hurtLog.shift();
    return n;
  }

  /** The sick bay sees to the counted hurt: each of its places sends one back to duty every `TREAT_H` ship hours (the
   *  medical department's training makes it quicker or slower), the worst-off group first; `got` is the share of its
   *  places the hurt get (sim `served`). */
  treat(hrs, got = 1) {
    const cap = this.cap.get('treat')?.cap ?? 0;
    let mend = (cap * got * hrs) / (TREAT_H * this.trainingOf('medical').k);
    for (const g of Object.values(this.s.groups).filter((x) => x.hurt > 0).sort((a, b) => b.hurt / b.n - a.hurt / a.n)) {
      g.mend = (g.mend ?? 0) + Math.min(mend, g.hurt);
      mend -= Math.min(mend, g.hurt);
      while (g.mend >= 1 && g.hurt > 0) {
        g.mend -= 1;
        g.hurt -= 1;
        g.needs.health = clamp(g.needs.health + 60 / Math.max(1, g.n));
        this.s.mended = (this.s.mended ?? 0) + 1;
      }
      if (!g.hurt) g.mend = 0;
      if (mend <= 0) break;
    }
  }

  /** The counted hurt, all told (in the sick bay's care or waiting for it). */
  get hurt() {
    return Object.values(this.s.groups).reduce((a, g) => a + (g.hurt ?? 0), 0);
  }

  // --- training, as the ship's systems feel it ---

  /** Department `id`'s training now against where it began: `now` and `base` (0–100), `q` the difference in steps of
   *  `TRAIN_STEP`, and `k`, what it does to errors and times (×1 as it began, under 1 better trained). */
  trainingOf(id) {
    if (!this.D.departments[id]) return { now: 0, base: 0, q: 0, k: 1 };
    const now = this.dept(id).trained, base = this.s.base?.[id] ?? now;
    const q = Math.round((now - base) / TRAIN_STEP);
    return { now, base, q, k: Math.max(0.5, Math.min(1.6, 1 - q * TRAIN_K)) };
  }

  /** You, in named person `id`, did something that met their needs: `gives` points, `moodlet`, `train` skill. */
  credit(id, { gives = {}, moodlet = null, train = 0 } = {}) {
    const st = this.s.people[id], p = this.def(id);
    if (!st) return null;
    const before = { ...st.needs };
    for (const [k, v] of Object.entries(gives)) if (k in st.needs) st.needs[k] = clamp(st.needs[k] + v);
    if (moodlet) this.add(st, moodlet);
    if (train) st.skill = Math.min(100, st.skill + train * learnOf(p?.traits ?? [], this.skillOf(p ?? {})));
    this.moodsOf(p ?? {}, st, this.s.t ?? 0);
    return Object.fromEntries(Object.keys(gives).filter((k) => k in st.needs).map((k) => [k, [Math.round(before[k]), Math.round(st.needs[k])]]));
  }

  // --- recruits, the jobs board, rooms bought ---

  /** `n` recruits come aboard (phase 7 ties them to missions): each named, with traits, a history, and the department
   *  their aptitude suits, waiting on the jobs board to be given a job. */
  recruit(n = this.D.recruits?.per ?? 3, { from = null } = {}) {
    const R = this.D.recruits, depts = Object.keys(this.D.departments), out = [];
    const pick = (a) => a[Math.floor(this.rand() * a.length)];
    for (let i = 0; i < n; i++) {
      const id = `recruit-${++this.s.made}`, suits = pick(depts);
      const rec = {
        id, name: `${pick(R.ranks)} ${pick(R.names.first)} ${pick(R.names.last)}`, suits, traits: rollTraits(this.rand),
        history: from ? `${from[0].toUpperCase()}${from.slice(1)}. ${pick(R.pasts)}` : `From ${pick(R.from)}. ${pick(R.pasts)}`, skill: Math.round(15 + this.rand() * 25), age: 18 + Math.floor(this.rand() * 16), t: this.s.t ?? 0
      };
      this.s.recruits.push(rec);
      out.push(rec);
    }
    return out;
  }

  /** Recruit `id` to department `dept`, as `job` (one of its posts or jobs), in watch section `section` (null: the
   *  section of that department with the fewest). A post they stand names that post in that section (roster.mjs):
   *  the nameless hand who stood it goes to general duties, so the counted crew keeps its number. Returns the new
   *  person, or a reason. */
  assign(id, dept, job = null, section = null) {
    const i = this.s.recruits.findIndex((r) => r.id === id), D = this.D.departments[dept];
    if (i < 0) return 'No such recruit.';
    if (!D) return `No department "${dept}".`;
    const rec = this.s.recruits[i];
    section ??= this.leanest(dept);
    job ??= D.jobs[0];
    const postIdx = this.L.stations?.findIndex((s) => s.post === job && D.posts.includes(job)) ?? -1;
    const post = postIdx >= 0 && SECTIONS.includes(section) ? postIdx : null;
    if (post != null) {
      const had = this.named.find((p) => p.post === post && p.section === section);
      if (had) return `${had.name} stands that post in ${section} watch.`;
    }
    const p = { id: rec.id, name: rec.name, dept, job, section, traits: rec.traits, history: rec.history, skill: rec.skill, ...(post != null ? { post } : {}), recruit: true };
    this.s.recruits.splice(i, 1);
    this.s.hired.push(p);
    const st = (this.s.people[p.id] = this.newState(p));
    this.add(st, 'newHere');
    if (rec.suits === dept) this.add(st, 'welcomed');
    return p;
  }

  /** The section of department `dept` with the fewest people, counted and named. */
  leanest(dept) {
    const secs = Object.keys(this.D.departments[dept].aboard);
    const n = (sec) => (this.s.groups[`${dept}|${sec}`]?.n ?? 0) + this.named.filter((p) => p.dept === dept && p.section === sec).length;
    return secs.sort((a, b) => n(a) - n(b))[0];
  }

  /** A nameless person you went into is named from then on (`key`: their roster key; `post`: the watch bill's post
   *  they stand, with `section`): drawn from their group, which counts one fewer. */
  name(e, { dept, section, post = null, job }) {
    const had = this.of(e, section);
    if (had) return had;
    const R = this.D.recruits, pick = (a) => a[Math.floor(this.rand() * a.length)];
    const g = this.s.groups[`${dept}|${section}`];
    const p = {
      id: `named-${++this.s.made}`, name: `${pick(['Able Hand', 'Leading Hand', 'Able Hand', 'Ordinary Hand'])} ${pick(R.names.last)}`, dept, job, section,
      traits: rollTraits(this.rand), history: `From ${pick(R.from)}. ${pick(R.pasts)}`, skill: Math.round(g?.training ?? 50),
      ...(post != null ? { post } : { key: e.key })
    };
    if (g && g.n > 0) g.n--;
    this.s.named.push(p);
    this.s.people[p.id] = this.newState(p, this.rand, g?.needs);
    return p;
  }

  /** Buys kind `kind` into spare room `room` (a drum room whose use is `spare`). Returns null, or why not. */
  buy(kind, room) {
    const T = this.kinds.get(kind), r = this.byRoom.get(room);
    if (!T) return `No such room to buy: "${kind}".`;
    if (!r || r.use !== 'spare') return 'That is not a spare room.';
    if (this.kindOf(room)) return 'That room is already fitted out.';
    if (this.s.resources < T.buy.cost) return `Not enough resources: it costs ${T.buy.cost}, you have ${Math.floor(this.s.resources)}.`;
    this.s.resources -= T.buy.cost;
    this.s.bought.push({ room, kind, t: this.s.t ?? 0 });
    this.supply();
    const k = this.keeperOf(room);
    if (k) this.add(this.s.people[k], 'ownRoom');
    return null;
  }

  /** The spare rooms not yet bought into. */
  spares() {
    return this.rooms.filter((r) => r.use === 'spare' && !this.kindOf(r.id));
  }

  // --- what the panels show ---

  /** Named person `id` now: their definition, needs, mood, happiness, moodlets, what they are doing and where. */
  person(id, roomName = (r) => this.byRoom.get(r)?.name ?? r) {
    const p = this.def(id), st = this.s.people[id];
    if (!p || !st) return null;
    const o = st.doing && !st.duty ? ALL.get(st.doing.offer) : null;
    const DUTY = { watch: 'on watch, at their post', quarters: 'at their station: general quarters', flying: 'flying', standby: 'on the flying list, in the ready room', away: `aboard the ${p.ship}`, keeping: `keeping the ${this.kinds.get(p.keeps)?.buy.name.toLowerCase() ?? 'room'}` };
    return {
      def: p, needs: st.needs, mood: st.mood, emotion: EMOTIONS[st.mood], happy: happinessOf(st.needs, st.active), skill: st.skill,
      moodlets: (st.active ?? []).map((m) => ({ id: m, ...MOODLETS[m] })),
      doing: st.duty ? DUTY[st.duty] : o ? o.doing : 'between things',
      where: o && st.doing.room ? roomName(st.doing.room) : null,
      traits: (p.traits ?? []).map((t) => ({ id: t, ...TRAITS[t] }))
    };
  }

  /** Department `id`: the counted crew by section and all together, with the named; how tired, how happy, how
   *  trained (0–100); how many the ship wants. */
  dept(id) {
    const D = this.D.departments[id], secs = {};
    let n = 0, tired = 0, happy = 0, trained = 0;
    for (const sec of Object.keys(D.aboard)) {
      const g = this.s.groups[`${id}|${sec}`];
      const ppl = this.named.filter((p) => p.dept === id && p.section === sec && (!p.ship || p.ship === this.ship));
      const named = ppl.map((p) => this.s.people[p.id]).filter(Boolean);
      const cnt = g.n + named.length;
      const avg = (f) => (g.n * f(g.needs, g) + named.reduce((a, st) => a + f(st.needs, st), 0)) / Math.max(1, cnt);
      const S = { n: cnt, counted: g.n, named: ppl.length, hurt: g.hurt ?? 0, tired: avg((nd) => 100 - nd.sleep), happy: avg((nd, x) => happinessOf(nd, x.active ?? [])), trained: avg((nd, x) => x.training ?? x.skill), needs: Object.fromEntries(NEED_IDS.map((k) => [k, avg((nd) => nd[k])])) };
      secs[sec] = S;
      n += cnt;
      tired += S.tired * cnt;
      happy += S.happy * cnt;
      trained += S.trained * cnt;
    }
    const noSec = this.named.filter((p) => p.dept === id && !D.aboard[p.section] && (!p.ship || p.ship === this.ship)).length;
    const away = this.named.filter((p) => p.dept === id && p.ship && p.ship !== this.ship).length;
    n += noSec;
    const hurt = Object.values(secs).reduce((a, x) => a + x.hurt, 0);
    return { id, name: D.name, collar: D.collar, n, away, hurt, complement: D.complement, short: Math.max(0, D.complement - n - away), sections: secs, tired: tired / Math.max(1, n), happy: happy / Math.max(1, n), trained: trained / Math.max(1, n) };
  }

  /** Everyone aboard this ship, counted and named. */
  get aboard() {
    return Object.keys(this.D.departments).reduce((a, d) => a + this.dept(d).n, 0);
  }

  /** What the ship is short of: each offer where those who want it get less than `under` of it (over the last day or
   *  so), worst first, with the needs it would meet and the rooms you could buy that give it. */
  shortages(under = 0.85) {
    const out = [];
    for (const [id, sh] of Object.entries(this.s.short)) {
      if (sh.want < 1) continue;
      const share = sh.got / sh.want;
      if (share >= under) continue;
      const o = ALL.get(id);
      const kinds = [...this.kinds].filter(([, T]) => (offersOf({}, T.buy.offers).some((x) => x.offer.id === id))).map(([k, T]) => ({ kind: k, name: T.buy.name, cost: T.buy.cost }));
      out.push({ offer: id, label: o.label, share, needs: Object.keys(o.gives).filter((k) => o.gives[k] > 0), kinds });
    }
    // Needs no room on board meets at all (calm, with no meditation room, chapel or bar): the lowest of the crew's.
    return out.sort((a, b) => a.share - b.share);
  }

  /** The crew's needs, everyone aboard together (counted and named): the lowest is what the ship is short of most. */
  needsAll() {
    const tot = Object.fromEntries(NEED_IDS.map((k) => [k, 0]));
    let n = 0;
    for (const g of Object.values(this.s.groups)) {
      for (const k of NEED_IDS) tot[k] += g.needs[k] * g.n;
      n += g.n;
    }
    return Object.fromEntries(NEED_IDS.map((k) => [k, tot[k] / Math.max(1, n)]));
  }

  /** Where the counted crew are at ship time `t` (the clock it last stepped to): a Map room id → { n, asleep, waiting,
   *  dept: { id: n } }, people as fractions (round them to draw them). It reads only, and draws no random numbers, so
   *  the ship view can ask it every second (wheel.mjs draws the drums' share).
   *
   *  As `tick` has them: a group on watch (or at general quarters) is at its department's workplaces (DEPT_OF), shared
   *  evenly, berths left out where it has another; a group off watch shares out as `groupShares` says, each offer's
   *  share over the rooms that give it by their places (`cap`). Where more want an offer than it has places (the named
   *  doing it counted in), the rest wait in its rooms (`waiting`). The hurt are in the sick bay, or waiting for it. */
  placed(t = this.s.t ?? 0, { gq = false } = {}) {
    const h = hourOf(t), watchSec = sectionAt(this.W, t), s = this.s;
    const out = new Map();
    const at = (id) => out.get(id) ?? out.set(id, { n: 0, asleep: 0, waiting: 0, dept: {} }).get(id);
    const put = (id, dept, n, { asleep = 0, waiting = 0 } = {}) => {
      const o = at(id);
      o.n += n;
      o.asleep += asleep;
      o.waiting += waiting;
      o.dept[dept] = (o.dept[dept] ?? 0) + n;
    };
    // Each department's workplaces (where it stands its watch).
    this.posts ??= new Map();
    const postsOf = (dept) => {
      if (this.posts.has(dept)) return this.posts.get(dept);
      const all = this.rooms.filter((r) => (DEPT_OF[r.system] ?? DEPT_OF[r.use]) === dept);
      const work = all.filter((r) => !offersOf(r).some((o) => o.offer.id === 'sleep'));
      const list = (work.length ? work : all).map((r) => r.id);
      this.posts.set(dept, list);
      return list;
    };
    // The demand for each offer, as `tick` adds it up, and who wants it.
    const demand = new Map(), wants = [];
    for (const [k, g] of Object.entries(s.groups)) {
      const [dept, sec] = k.split('|');
      const hurt = Math.min(g.hurt ?? 0, g.n), well = g.n - hurt;
      if (hurt) demand.set('treat', (demand.get('treat') ?? 0) + hurt), wants.push({ dept, offer: 'treat', n: hurt });
      const on = gq || (sec === 'day' ? h >= 8 && h < 17 : sec === watchSec);
      if (on) {
        const posts = postsOf(dept);
        for (const id of posts) put(id, dept, well / posts.length);
        continue;
      }
      for (const [o, w] of this.groupShares(g.needs, h)) {
        demand.set(o, (demand.get(o) ?? 0) + w * well);
        wants.push({ dept, offer: o, n: w * well });
      }
    }
    for (const p of this.named) {
      const st = s.people[p.id];
      if (st?.doing && !st.duty && (!p.ship || p.ship === this.ship)) demand.set(st.doing.offer, (demand.get(st.doing.offer) ?? 0) + 1);
    }
    for (const { dept, offer, n } of wants) {
      const c = this.cap.get(offer);
      if (!c?.cap || !n) continue;
      const got = Math.min(1, c.cap / (demand.get(offer) || 1));
      for (const r of c.rooms) {
        const k = r.cap / c.cap;
        put(r.id, dept, n * k, { asleep: offer === 'sleep' ? n * got * k : 0, waiting: n * (1 - got) * k });
      }
    }
    return out;
  }

  /** The jobs board: each department's shortfall against its complement and its training, worst first. */
  jobs() {
    return Object.keys(this.D.departments).map((d) => this.dept(d)).sort((a, b) => b.short / b.complement - a.short / a.complement);
  }
}
