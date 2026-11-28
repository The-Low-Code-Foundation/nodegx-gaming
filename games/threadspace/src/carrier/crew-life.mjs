// The crew as Sims, in the game (design/COMMAND.md phase 6). The sim itself is src/core/crew/sim.mjs (no three.js, no
// DOM); this puts it aboard:
//
// - runs it on the routine's clock (`routine.t`), with general quarters, the fighters out and whoever you are in;
// - tells it what happens (a hit, the stand-down, a fighter home, a task you finished in a room);
// - keeps its state in the voyage (`voyage.crew`), so it lasts across a reload and the crossing to the cutter;
// - fits out the rooms you buy (`buy`): the drum room's name, use and furniture change (sets/bought-sets.mjs, through
//   drum.mjs's `C.furnish` while its segment is built, or at once if it is up), and its kind (content/rooms/bought/)
//   comes to life in life.mjs with its keeper, its day and its tasks;
// - names the people on the roster (roster.mjs `list` calls `decorate`): the pilots, the posts' named holders in the
//   section on watch, and the named crew with no body drawn; anyone nameless you go into is named from then on;
// - feeds each department's training into what the ship does (`feel`, design/COMMAND.md phase 7): the gunners' laying
//   error (weapons/turrets.mjs `crewK`), damage control's pace (carrier-repair.mjs `crewK`), the helmsman's hands
//   (pilot.mjs `skill`), the pilots' and the cutters' gunners' aim on the map and the deck crew's turn-round
//   (fleet.mjs `pilotK`, `rearmK`). Training is read in steps (sim.mjs `TRAIN_STEP`), so a fresh crew's is ×1
//   everywhere, as the scripted checks have it;
// - in someone named, puts their needs up (`#c-needs`) and gives each drum room you walk into a use for the best
//   thing it offers them now (eat in a mess, sleep in a berth, work out in a gym…), held for a few seconds, that meets
//   their needs as an hour of it would (`sim.credit`). A bought room's own tasks (life.mjs) do the same with their
//   `gives`.
//
// It draws no random numbers but the sim's own (kept in its state), and adds no colliders unless you buy a room, so
// `runAll` keeps every hash (its pages start from a fresh voyage with nothing bought). `__carrier.sims`.

import { CrewSim } from '../core/crew/sim.mjs';
import { instantiate, nameFor } from '../core/crew/bought.mjs';
import { offersOf } from '../core/crew/offers.mjs';
import { NEEDS, urge } from '../core/crew/needs.mjs';
import { loadVoyage, saveVoyage } from '../core/voyage.mjs';
import { furnish } from './sets/bought-sets.mjs';
import { doorSign } from './drum.mjs';

const DOOR = 1.4; // drum.mjs's doorway
const HOLD = 10; // real seconds a use takes
const SAVE = 10; // real seconds between saves
/** The departments of the crew for a collar (crew.mjs DEPTS), for someone nameless with no post that says. */
const OF_COLLAR = { command: 'command', flight: 'flight', engineering: 'engineering', crew: 'supply' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export class CrewLife {
  /** `D` content/crew/index.json; `kinds` the rooms you buy (bought.mjs `loadKinds`); `W` watches.json. */
  constructor(G, { D, kinds, W, ship }) {
    Object.assign(this, { G, D, kinds, W, ship });
    const { C } = G;
    this.sim = new CrewSim(D, { W, L: G.L, kinds, state: loadVoyage().crew ?? null, ship });
    C.furnish = (I, r, o) => furnish(C, I, r, o);
    for (const b of this.sim.s.bought) this.fit(b, false);
    this.t = 0;
    this.saveT = SAVE;
    this.gq = false;
    this.act = null; // a use in hand: { r, offer, t, u }
    this.given = new Set(); // segment keys whose rooms have their uses
    this.hud = document.getElementById('c-needs');
    C.bus?.on('hit', (e) => this.sim.event('hit', e ?? {})); // its room: who was hurt (sim.mjs `injure`)
    C.bus?.on('landed', ({ pad }) => {
      const c = G.fleet?.groups.flatMap((g) => g.crafts).find((x) => x.pad === pad);
      if (c) this.sim.event('landed', { craft: c.id });
    });
    C.bus?.on('task', ({ T }) => this.didTask(T));
    addEventListener('pagehide', () => this.save());
  }

  /** Where the counted crew are now, by room (sim.mjs `placed`), worked out again only when the sim has stepped. */
  placed() {
    const k = `${this.sim.s.t}|${this.gq}|${this.sim.s.bought.length}`;
    if (this.placedKey !== k) (this.placedKey = k), (this.placedMap = this.sim.placed(this.sim.s.t ?? 0, { gq: this.gq }));
    return this.placedMap;
  }

  /** The section keeping the watch now (watch.mjs). */
  get section() {
    return this.G.routine?.watchAt?.().section?.id ?? null;
  }

  // --- rooms you buy ---

  /** Buys kind `kind` into spare room `room` (null: the first spare). Returns null, or why not. */
  buy(kind, room = null) {
    room ??= this.sim.spares()[0]?.id;
    if (!room) return 'There are no spare rooms left.';
    const why = this.sim.buy(kind, room);
    if (why) return why;
    const b = this.sim.s.bought.at(-1);
    this.fit(b, true);
    this.save();
    this.G.C.bus?.emit('crew', { what: 'bought', room, kind });
    return null;
  }

  /** Room `b.room` as kind `b.kind`: its name, use and `bought` (drum.mjs furnishes it when its segment is built), its
   *  life (life.mjs), and if its segment is up already (`live`), its furniture and the sign over its door now. */
  fit(b, live) {
    const { C, L } = this.G, T = this.kinds.get(b.kind);
    const r = C.rooms.get(b.room), Lr = L.drum?.rooms.find((x) => x.id === b.room);
    if (!T || !r) return;
    const n = this.sim.s.bought.filter((x) => x.kind === b.kind).findIndex((x) => x.room === b.room) + 1;
    for (const x of [r, Lr]) if (x) Object.assign(x, { name: nameFor(T, n), use: T.buy.use, bought: b.kind, spare: x.name.startsWith('Spare') ? x.name : x.spare });
    // Only the first room of a kind has the named keeper (sim.mjs `keeperOf`); a second gym is a gym.
    const R = instantiate(T, Lr ?? r, this.ship);
    if (n > 1) delete R.keeper;
    this.G.life?.add(R);
    if (!live) return;
    const seg = C.drums?.built.get(`${r.half}|${r.ring}|${r.seg}`);
    if (!seg) return;
    const fore = r.row === 'fore', cx = (r.x[0] + r.x[1]) / 2, open = { n: [], s: [], w: [], e: [] };
    open[fore ? 's' : 'n'].push({ a: cx - DOOR / 2, b: cx + DOOR / 2, kind: 'door' });
    furnish(C, seg.I, r, open, { live: true });
    doorSign(C, seg.I, r, null, 0.02);
    this.given.delete(seg.key);
  }

  // --- each frame ---

  /** `you`: main.mjs's (mode, room, x, z, drum). */
  frame(dt, you) {
    this.you = you;
    this.actFrame(dt);
    if ((this.t -= dt) > 0) return;
    this.t = 0.5;
    const { G } = this, gq = !!G.ship?.stations;
    if (this.gq && !gq) this.sim.event('stood-down');
    this.gq = gq;
    const flying = new Set((G.fleet?.groups ?? []).flatMap((g) => g.crafts).filter((c) => c.out).map((c) => c.id));
    this.youId = this.who()?.id ?? null;
    this.sim.step(G.routine?.t ?? 0, { gq, flying, you: this.youId });
    this.giveUses();
    this.feel();
    this.drawHud();
    if ((this.saveT -= 0.5) <= 0) this.save();
  }

  // --- training, felt ---

  /** Each department's training (sim.mjs `trainingOf`) into the systems it works: ×1 for a fresh crew. */
  feel() {
    const { G, sim } = this, k = (d) => sim.trainingOf(d).k;
    this.k = { weapons: k('weapons'), engineering: k('engineering'), command: k('command'), flight: k('flight'), medical: k('medical') };
    if (G.guns) G.guns.crewK = this.k.weapons; // the turret crews lay closer, or wider
    if (G.repair) G.repair.crewK = 1 / this.k.engineering; // damage control's parties get there and work faster, or slower
    if (G.fleet) {
      G.fleet.rearmK = this.k.flight; // the deck crew turn a fighter round
      G.fleet.pilotK = (c) => this.aimOf(c);
    }
    // The carrier's helmsman (main.mjs `crewPilot`): the cutter's crew pilot's default hands (0.8), better or worse by
    // the command department's training.
    const P = G.pilot;
    if (P && P.who === 'Helmsman') {
      const want = this.helmSkill();
      if (Math.abs(P.skill - want) > 1e-6) P.skill = want;
    }
  }

  /** The helmsman's skill (pilot.mjs, 0 to 1): 0.8 as she began, a twentieth a step of command's training. */
  helmSkill() {
    return Math.max(0.3, Math.min(0.98, 0.8 + 0.05 * this.sim.trainingOf('command').q));
  }

  /** How well craft `c` (fleet.mjs) shoots: her named pilot's skill (fighters), or the weapons department's training
   *  (a cutter's gunner), ×1 at 50. */
  aimOf(c) {
    const p = c.kind === 'fighter' ? this.sim.named.find((x) => x.craft === c.id) : null;
    const skill = p ? this.sim.s.people[p.id]?.skill ?? 50 : 50 / this.k.weapons;
    return Math.max(0.5, Math.min(1.5, 0.6 + (0.8 * skill) / 100));
  }

  save() {
    this.saveT = SAVE;
    const v = loadVoyage();
    v.crew = this.sim.s;
    saveVoyage(v);
  }

  // --- who is who ---

  /** The named person you are in now (naming them if they had no name: they are someone from then on), or null. */
  who() {
    const cur = this.G.possession?.cur, e = cur?.e;
    if (!e) return (this.youKey = null);
    // The same body as last time is the same person, whatever the watch bill now says stands that post.
    if (cur.key === this.youKey && this.sim.def(this.youId)) return this.sim.def(this.youId);
    this.youKey = cur.key;
    return this.named(e) ?? this.nameOf(e);
  }

  /** The named person roster entry `e` is, or null. */
  named(e) {
    return this.sim.of(e, this.section);
  }

  /** Names nameless entry `e` (a post's hand in the section on watch, a hangar hand, a passer-by). */
  nameOf(e) {
    if (e.ship || e.craft || e.person) return null;
    const k = e.key.match(/^post:(\d+)$/);
    const st = k ? this.G.L.stations?.[Number(k[1])] : null;
    const dept = Object.entries(this.D.departments).find(([, d]) => st && d.posts.includes(st.post))?.[0] ?? OF_COLLAR[e.dept] ?? 'supply';
    const section = k ? this.section : this.section ?? 'red';
    const p = this.sim.name(e, { dept, section, post: k ? Number(k[1]) : null, job: e.job });
    this.G.C.bus?.emit('crew', { what: 'named', id: p.id });
    return p;
  }

  /** Roster entries (roster.mjs `list`) with the crew's names put in, and the named crew with no body drawn added. */
  decorate(list) {
    const sec = this.section, seen = new Set();
    for (const e of list) {
      const p = this.sim.of(e, sec);
      if (!p) continue;
      seen.add(p.id);
      e.named = p.id;
      if (!e.name || e.craft || e.key.startsWith('post:')) e.name = p.name;
      if (e.craft) e.job = p.job;
    }
    for (const p of this.sim.named) {
      if (seen.has(p.id) || (p.ship && p.ship !== this.ship) || (p.person && list.some((e) => e.person === p.person))) continue;
      const P = this.sim.person(p.id, (id) => this.roomName(id));
      const room = this.sim.s.people[p.id]?.doing?.room ?? null;
      list.push({ key: `crew:${p.id}`, m: null, name: p.name, dept: this.D.departments[p.dept]?.collar ?? 'crew', job: p.job, room, seg: null, person: p.person ?? null, named: p.id, bodiless: true, seat: null, watch: this.watchLine(p), doing: P?.doing, where: P?.where });
    }
    return list;
  }

  watchLine(p) {
    if (p.section === 'day') return 'Day work, 0800 to 1700';
    if (p.section === 'none') return 'Keeps no watch';
    return `${p.section[0].toUpperCase()}${p.section.slice(1)} watch`;
  }

  roomName(id) {
    const r = this.G.C.rooms.get(id);
    return r ? [r.name, r.drum ? this.G.C.deckName(r.deck) : null].filter(Boolean).join(' · ') : id;
  }

  // --- what you do as them ---

  /** Each built drum segment's rooms that offer something get a use for whoever you are in (not a bought room: its
   *  tasks are its uses). */
  giveUses() {
    const { C } = this.G;
    for (const [key, b] of C.drums?.built ?? []) {
      if (this.given.has(key)) continue;
      this.given.add(key);
      for (const r of C.L.drum.rooms.filter((x) => x.half === b.hid && x.deck === b.did && x.seg === b.seg)) {
        if (r.bought || !offersOf(r).length) continue;
        const room = C.rooms.get(r.id), fore = r.row !== 'aft';
        const z = fore ? r.z[0] + 4.6 : r.z[1] - 4.6, x = (r.x[0] + r.x[1]) / 2 + 1.6;
        const u = b.I.use(`crew-${r.id}`, '', x, z, () => this.press(room, u), { r: 3.4, y: b.I.floorY + 1.0 });
        u.hidden = () => !this.youId || !this.best(room);
        Object.defineProperty(u, 'label', { get: () => this.labelOf(room, u) });
      }
    }
  }

  /** The best thing room `room` offers whoever you are in now (by free will's own score), or null. */
  best(room) {
    const st = this.sim.s.people[this.youId], p = this.sim.def(this.youId);
    if (!st) return null;
    const h = (((this.G.routine?.t ?? 0) % 86400) + 86400) % 86400 / 3600;
    let top = null;
    for (const { offer } of offersOf(room, room.bought)) {
      if (offer.when && !offer.when(st.needs, h) && offer.id !== 'sleep') continue;
      let s = 0;
      for (const [k, v] of Object.entries(offer.gives)) s += urge(st.needs[k]) - urge(Math.min(100, st.needs[k] + v));
      if (!top || s > top.s) top = { offer, s };
    }
    return top && top.s > 0.002 ? top.offer : null;
  }

  labelOf(room, u) {
    if (this.act?.u === u) return `${this.act.offer.label}… ${Math.max(1, Math.ceil(HOLD - this.act.t))} s (E to stop)`;
    const o = this.best(room);
    if (!o) return '';
    const need = Object.entries(o.gives).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])[0]?.[0];
    const N = NEEDS.find((n) => n.id === need);
    return `${o.label}${N ? ` · ${N.label} ${Math.round(this.sim.s.people[this.youId].needs[need])}` : ''}`;
  }

  press(room, u) {
    if (this.act?.u === u) return (this.act = null), this.G.routine?.note('You leave it for now.', 3);
    const o = this.best(room);
    if (o) this.act = { room, offer: o, t: 0, u };
  }

  actFrame(dt) {
    const a = this.act, you = this.you;
    if (!a) return;
    if (!this.youId || you?.mode !== 'walk' || you.room !== a.room.id) return void (this.act = null);
    if ((a.t += dt) < HOLD) return;
    this.act = null;
    // As much as an hour of it would do (a meal, a shower, a workout); sleep, three hours' worth: a short night.
    const hrs = a.offer.id === 'sleep' ? 3 : Math.min(a.offer.minutes, 60) / 60;
    const gives = Object.fromEntries(Object.entries(a.offer.gives).map(([n, v]) => [n, v * hrs]));
    const moodlet = a.offer.moodlet && (!a.offer.moodletIf || a.offer.moodletIf(this.sim.s.people[this.youId].needs)) ? a.offer.moodlet : null;
    const got = this.sim.credit(this.youId, { gives, moodlet, train: a.offer.skill ? a.offer.skill * 2 : 0 });
    this.tellGot(`${this.sim.def(this.youId).name}: ${a.offer.doing}.`, got);
  }

  /** A task in a room brought to life is done (life.mjs `task`): its `gives` and `train` for whoever you are in. */
  didTask(T) {
    if (!this.youId || !(T?.gives || T?.train)) return;
    const got = this.sim.credit(this.youId, { gives: T.gives ?? {}, train: T.train ?? 0 });
    this.tellGot(null, got, 9);
  }

  tellGot(head, got, secs = 6) {
    const parts = Object.entries(got ?? {}).filter(([, [a, b]]) => a !== b).map(([n, [a, b]]) => `${NEEDS.find((x) => x.id === n)?.label ?? n} ${a} → ${b}`);
    if (!parts.length && !head) return;
    this.G.routine?.note([head, parts.join(', ')].filter(Boolean).join(' '), secs);
  }

  // --- the needs of whoever you are in ---

  drawHud() {
    const el = this.hud;
    if (!el) return;
    const mode = this.G.mode?.(), show = !!this.youId && mode !== 'cutaway' && mode !== 'space';
    el.hidden = !show;
    if (!show) return;
    const P = this.sim.person(this.youId);
    const html = `<div class="n-head"><b>${esc(P.def.name)}</b><span>${P.emotion.icon} ${esc(P.emotion.text)}</span></div>${bars(P.needs)}`;
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  info() {
    return { aboard: this.sim.aboard, you: this.youId, resources: Math.floor(this.sim.s.resources), bought: this.sim.s.bought, recruits: this.sim.s.recruits.length, short: this.sim.shortages().map((s) => `${s.offer} ${Math.round(s.share * 100)}%`) };
  }
}

/** The needs as bars (the card, the HUD). */
export function bars(needs) {
  return `<div class="n-bars">${NEEDS.map((n) => {
    const v = Math.round(needs[n.id]);
    return `<div class="n-bar${v < 25 ? ' low' : v < 50 ? ' mid' : ''}" title="${n.label} ${v}"><span>${n.icon} ${n.label}</span><i style="--v:${v}%"></i></div>`;
  }).join('')}</div>`;
}
