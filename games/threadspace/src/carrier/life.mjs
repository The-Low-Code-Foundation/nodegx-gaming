// The rooms brought to life (design/ROOMS.md): each room in content/rooms/ runs its day by the ship's clock. Every half
// second, for each room, the period in force (src/core/life.mjs `periodAt`), or the one an event puts it in (general
// quarters, a fire, a hull breach, the stand-down after general quarters, most pressing first: `EVENTS`):
//
// - the props it shows (sets/life-props.mjs: the hobs lit, steam, food in the wells, the menu board), built over the
//   baked set the first time the room's segment is (drum segments are built as you come near them);
// - its keeper (a named person, `keeper`), at the period's spot, a "Talk to" use with something to say; a keeper
//   changes spot or leaves only out of your sight, or walks there while you watch, and is not drawn while the
//   routine's muster is in that room (it draws the leading hand then);
// - the hands hands.mjs draws there (`handsOf`: the period's `hands`, in place of the routine's `drum` rows), kept off
//   the spots a task of yours or the keeper stands at (`kept`), and got up and out by an event that `clear`s it;
// - its tasks: uses that show in the periods that list them, for the trade that does them (or `all`), held for `secs`
//   while you stay at them. A task that `needs` a thing wants it on you (src/core/things.mjs). What you have done is
//   kept in the voyage (`rooms.done`), so a task done is done for that period of that day.
//
// It reads the clock, the ship and the bus; it writes only its own props, its keeper and its uses, and draws no random
// number, so the scripted checks (tools/carrier-check.mjs) do not move. `__carrier.life` (`info()`, `period(id)`).

import * as THREE from 'three';
import { crewMember, removeCrew, outfitFor } from './crew.mjs';
import { lifeProps } from './sets/life-props.mjs';
import { periodAt, periodOf, dayOf, menuOf, fill, EVENTS } from '../core/life.mjs';
import { loadVoyage, saveVoyage } from '../core/voyage.mjs';

const MEALS = ['breakfast', 'dinner', 'supper'];
const KEEP = 0.9; // metres a drawn hand keeps from a task's spot or the keeper's
/** Where a thing you lack is, for a task's `lacks` ({where}). */
const WHERE = { locker: 'your locker', shelf: 'the shelf at your rack', cutter: 'your stowage aboard the cutter' };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** A way across room `r` (Interior `I`) from `from` ({ x, z }) to `to` ([x, z]) round its furniture: the corners of a
 *  path on a 0.3 m grid, the furniture grown by a body's half width, cut to the turns you cannot see past. Only when a
 *  keeper walks in your sight; a few hundred cells, so cheap. Straight there when no way is found. */
const CELL = 0.3, BODY = 0.35;
function pathIn(I, r, from, to) {
  const x0 = r.x[0], z0 = r.z[0], nx = Math.ceil((r.x[1] - x0) / CELL), nz = Math.ceil((r.z[1] - z0) / CELL);
  const y0 = I.floorY + 0.2, y1 = I.floorY + 1.6;
  const boxes = I.colliders.filter((c) => c.max.y > y0 && c.min.y < y1 && c.max.x > r.x[0] && c.min.x < r.x[1] && c.max.z > r.z[0] && c.min.z < r.z[1]);
  const free = (x, z) => x > r.x[0] + BODY && x < r.x[1] - BODY && z > r.z[0] + BODY && z < r.z[1] - BODY && !boxes.some((c) => x > c.min.x - BODY && x < c.max.x + BODY && z > c.min.z - BODY && z < c.max.z + BODY);
  const clearLine = (a, b) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
    for (let i = 1; i < n; i++) if (!free(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false;
    return true;
  };
  const A = [from.x, from.z], B = [to[0], to[1]];
  if (clearLine(A, B)) return [B];
  const cell = ([x, z]) => [Math.max(0, Math.min(nx - 1, Math.floor((x - x0) / CELL))), Math.max(0, Math.min(nz - 1, Math.floor((z - z0) / CELL)))];
  const mid = (i, j) => [x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL];
  const [si, sj] = cell(A), [ti, tj] = cell(B), key = (i, j) => j * nx + i;
  const prev = new Map([[key(si, sj), -1]]), queue = [[si, sj]];
  for (let q = 0; q < queue.length; q++) {
    const [i, j] = queue[q];
    if (i === ti && j === tj) break;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= nz || prev.has(key(a, b))) continue;
      if (!(a === ti && b === tj) && !free(...mid(a, b))) continue;
      prev.set(key(a, b), key(i, j));
      queue.push([a, b]);
    }
  }
  if (!prev.has(key(ti, tj))) return [B];
  const cells = [];
  for (let k = key(ti, tj); k !== -1; k = prev.get(k)) cells.unshift(mid(k % nx, Math.floor(k / nx)));
  cells[cells.length - 1] = B;
  const out = [];
  let at = A;
  for (let i = 0; i < cells.length; i++) {
    if (i === cells.length - 1 || !clearLine(at, cells[i + 1])) {
      out.push(cells[i]);
      at = cells[i];
    }
  }
  return out;
}

export class RoomLife {
  /** `rooms` (src/core/life.mjs `loadRooms`). `ctx`: `routine` (the clock, its muster and `note`), `ship` (integrity:
   *  general quarters), `dc` (its fire job), `things` (what you carry), `hands`, `announcer` (the keeper's lines),
   *  `crew` (false: no keeper drawn, as `?crew=0`), `trade()` (your trade), `nameOf(id)` (a person's name). */
  constructor(C, rooms, { routine, ship, dc = null, things = null, hands = null, announcer = null, crew = true, trade = () => null, nameOf = (id) => id }) {
    Object.assign(this, { C, rooms, routine, ship, dc, things, hands, announcer, crewOn: crew, trade, nameOf });
    this.st = new Map();
    for (const [id, R] of rooms) {
      const room = C.rooms.get(id);
      if (!room) {
        console.warn(`content/rooms/${id}.json: no room "${id}" aboard`);
        continue;
      }
      this.st.set(id, { R, room, I: null, props: null, period: null, pkey: null, ev: null, keeper: null, sayI: 0, board: null });
    }
    this.crew = []; // the keepers drawn, for tickCrew
    this.work = null; // the task in hand: { s, id, t }
    this.breaches = []; // { room, t (ship time) }
    this.was = false; // general quarters, last frame
    this.stoodAt = null; // ship time general quarters was secured
    this.check = 0;
    this.done = new Set(loadVoyage().rooms?.done ?? []);
    C.bus?.on('breach', ({ room }) => this.breaches.push({ room, t: this.routine.t }));
  }

  /** A room brought to life after the page began: a room you bought (crew-life.mjs, content/rooms/bought/), its file
   *  made for that room (src/core/crew/bought.mjs `instantiate`). Dressed when its segment is next found built. */
  add(R) {
    const room = this.C.rooms.get(R.id);
    if (!room || this.st.has(R.id)) return false;
    this.rooms.set(R.id, R);
    this.st.set(R.id, { R, room, I: null, props: null, period: null, pkey: null, ev: null, keeper: null, sayI: 0, board: null });
    return true;
  }

  // --- each frame ---

  /** `you`: { mode, drum, room, x, z } (main.mjs). */
  frame(dt, you) {
    this.you = you;
    const gq = !!this.ship?.stations;
    if (this.was && !gq) this.stoodAt = this.routine.t;
    if (gq) this.stoodAt = null;
    this.was = gq;
    this.breaches = this.breaches.filter((b) => this.routine.t - b.t < 3600);
    this.workFrame(dt);
    for (const s of this.st.values()) if (s.props && you.drum && s.I.group.parent?.visible) s.props.frame(dt);
    if ((this.check -= dt) > 0) return;
    this.check = 0.5;
    for (const s of this.st.values()) this.update(s);
  }

  /** One room, every half second: dressed once built, its period, its keeper. */
  update(s) {
    const { R, room } = s;
    const I = room.drum ? this.C.drums?.built.get(`${room.half}|${room.ring}|${room.seg}`)?.I : this.C.interiorOf(room);
    if (I && I !== s.I) this.dress(s, I);
    const ev = this.eventOf(s);
    const P = ev ? periodOf(R, R.events[ev].period) : periodAt(R, this.routine.t);
    const pkey = `${ev ?? 'day'}|${P?.id ?? 'none'}`;
    if (pkey !== s.pkey) {
      const first = s.pkey === null;
      s.pkey = pkey;
      s.period = P;
      if (ev && ev !== s.ev) {
        const E = R.events[ev];
        if (E.clear) this.hands?.clearRoom?.(R.id);
        if (E.say && !first && this.you?.room === R.id) this.say(s, E.say);
      }
      s.ev = ev;
      s.sayI = 0;
      if (this.work?.s === s && !this.open(s, this.work.id)) this.stop('It will have to wait.');
      this.show(s);
    }
    this.board(s);
    if (s.I) this.keeperFrame(s);
  }

  /** Builds the room's props and uses in Interior `I` (the room's segment, the first time it is built). */
  dress(s, I) {
    const { R, room } = s;
    s.I = I;
    s.props = R.kind ? lifeProps(R.kind, this.C, I, room) : null;
    s.board = null;
    for (const [id, T] of Object.entries(R.tasks ?? {})) {
      const u = I.use(`life-${R.id}-${id}`, T.label, T.at[0], T.at[1], () => this.press(s, id), { r: T.r ?? 1.4, y: I.floorY + 1.0 });
      u.hidden = () => !this.open(s, id);
      Object.defineProperty(u, 'label', { get: () => (this.work?.s === s && this.work.id === id ? `${T.doing}… ${Math.max(1, Math.ceil(T.secs - this.work.t))} s (E to stop)` : T.label) });
    }
    if (R.keeper) {
      const K = R.keeper, u = I.use(`life-${R.id}-keeper`, `Talk to ${this.nameOf(K.who)}`, 0, 0, () => this.talk(s), { r: 2.2, y: I.floorY + 1.5 });
      u.hidden = () => !this.here(s) || !!s.keeper?.m?.possessed; // not to yourself, when you are in them
      s.talkUse = u;
    }
    this.show(s);
  }

  show(s) {
    s.props?.show(s.period?.show, s.period?.menu);
  }

  /** The event room `s` is in now, or null: the first of `EVENTS` that is on and that the room has an entry for. */
  eventOf(s) {
    const { R, room } = s, E = R.events ?? {}, t = this.routine.t;
    const job = this.dc?.job, fire = job?.kind === 'fire' ? job.room : null;
    const inDrum = (id) => {
      const b = this.C.rooms.get(id);
      return !!b && (b.id === room.id || (!!room.drum && !!b.drum && b.half === room.half));
    };
    const breach = (k, here) => !!E[k] && this.breaches.some((b) => inDrum(b.room) === here && t - b.t < (E[k].mins ?? 10) * 60);
    const on = {
      stations: !!this.ship?.stations,
      'fire-here': fire?.id === room.id,
      'breach-here': breach('breach-here', true),
      fire: !!fire && fire.id !== room.id,
      breach: breach('breach', false),
      'stand-down': this.stoodAt != null && !!E['stand-down'] && t - this.stoodAt < (E['stand-down'].mins ?? 60) * 60
    };
    return EVENTS.find((k) => on[k] && E[k]) ?? null;
  }

  // --- what is said ---

  /** The words a line in room `s` may have: the period's menu. */
  words(s) {
    const P = s.period, t = this.routine.t;
    return { menu: P?.menu ? menuOf(this.rooms, s.R, P.menu, dayOf(P, t)) : '' };
  }

  /** Whether room `s`'s keeper is there now (drawn, at a spot, not on the way out). */
  here(s) {
    const k = s.keeper;
    return !!(k?.m?.root.parent && k.spot && !k.out);
  }

  /** `text` said in room `s`: by its keeper if they are there, else by its hands (`voice`), as a subtitle. */
  say(s, text, delay = 0) {
    const K = s.R.keeper, by = K && this.here(s);
    this.announcer?.line(by ? K.who : `room-${s.R.id}`, fill(text, this.words(s)), { label: by ? this.nameOf(K.who) : s.R.voice ?? 'Hand', by: 'room', delay });
  }

  /** You, told `text` about room `s`: the keeper says it if they are there, otherwise it is a note. */
  tell(s, text) {
    if (this.here(s)) this.say(s, text);
    else this.routine.note?.(fill(text, this.words(s)), 6);
  }

  /** Talking to the keeper: to the room's own hand, the task still to do; else what is going on, in turn. */
  talk(s) {
    const P = s.period, R = s.R, mine = this.trade()?.id;
    if (mine && mine === R.trade) {
      const id = (P?.tasks ?? []).find((k) => R.tasks[k]?.ask && this.open(s, k));
      if (id) return this.say(s, R.tasks[id].ask);
    }
    const lines = P?.say ?? [];
    if (!lines.length) return this.say(s, 'Carry on.');
    this.say(s, lines[s.sayI++ % lines.length]);
  }

  /** The mess's menu board: the day's meals, the one being served picked out. */
  board(s) {
    if (!s.props?.boardCv) return;
    const P = s.period, t = this.routine.t, day = dayOf(P, t);
    const key = `${day}|${P?.menu ?? ''}`;
    if (s.board === key) return;
    s.board = key;
    const m = (k) => menuOf(this.rooms, s.R, k, day);
    if (P?.menu === 'action') return s.props.board('ACTION MESSING', [['Now', m('action'), true]]);
    const lines = MEALS.map((k) => [k, m(k), P?.menu === k]);
    if (P?.menu === 'soup') lines.push(['Soup', m('soup'), true]);
    s.props.board(`DAY ${day + 1}`, lines);
  }

  // --- the keeper ---

  /** The keeper of room `s` at the period's spot: loaded the first time they are wanted; moved or taken off out of
   *  your sight, or walking there while you watch. */
  keeperFrame(s) {
    const K = s.R.keeper;
    if (!K || !this.crewOn) return;
    const R = this.routine, mustering = !!R.muster && R.you?.muster === s.R.id;
    const name = mustering ? null : s.period?.keeper ?? null;
    const k = (s.keeper ??= { m: null, loading: false, spot: null, out: false, walking: false });
    if (name && !k.m && !k.loading) {
      k.loading = true;
      crewMember(K.body ?? 0, K.dept ?? 'crew', { outfit: outfitFor(s.room) }).then((m) => {
        k.m = m;
        k.loading = false;
        m.deck = s.I.deck.id;
        if (this.C.clipPlanes) m.root.traverse((o) => o.material && [o.material].flat().forEach((x) => (x.clippingPlanes = this.C.clipPlanes)));
      }, (e) => console.warn(`${K.who} could not come aboard`, e));
    }
    const m = k.m;
    if (!m || m.possessed) return; // (possessed: you are in them, possess.mjs; their room waits until you let go)
    const seen = this.hands ? this.hands.roomSeen(s.I, s.R.id) : this.you?.room === s.R.id;
    // On the way out: gone once out of sight.
    if (k.out) {
      if (!seen && (m.arrived || !name)) this.unplace(k);
      if (!name) return;
    }
    if (k.walking && m.arrived) {
      k.walking = false;
      const sp = K.spots[k.spot];
      m.root.rotation.y = sp.yaw ?? 0;
      m.play(roundOf(sp.pose));
    }
    if (name === k.spot && !k.out) return this.talkAt(s);
    if (!name) {
      if (!m.root.parent) return void (k.spot = null);
      if (seen) this.walkOut(s, k);
      else this.unplace(k);
      k.spot = null;
      return;
    }
    const sp = K.spots[name], y = s.I.floorY;
    if (!m.root.parent || !seen) {
      // Out of sight: simply there.
      s.I.group.add(m.root);
      m.root.position.set(sp.at[0], y, sp.at[1]);
      m.root.rotation.y = sp.yaw ?? 0;
      Object.assign(m, { route: null, arrived: false, once: false });
      m.play(roundOf(sp.pose));
      if (!this.crew.includes(m)) this.crew.push(m);
      Object.assign(k, { spot: name, out: false, walking: false });
    } else {
      // In sight: walks over, round the furniture.
      m.route = [m.root.position.clone(), ...pathIn(s.I, s.room, m.root.position, sp.at).map(([x, z]) => new THREE.Vector3(x, y, z))];
      Object.assign(m, { leg: 1, once: true, arrived: false });
      m.play('walk');
      Object.assign(k, { spot: name, out: false, walking: true });
    }
    this.talkAt(s);
  }

  /** The "Talk to" use, where the keeper is. */
  talkAt(s) {
    const m = s.keeper?.m;
    if (s.talkUse && m) s.talkUse.pos.set(m.root.position.x, s.I.floorY + 1.5, m.root.position.z);
  }

  /** The keeper gets up and leaves by the door, into the corridor. */
  walkOut(s, k) {
    const m = k.m, r = s.room, y = s.I.floorY, cx = (r.x[0] + r.x[1]) / 2, fore = r.row !== 'aft', dz = fore ? r.z[1] : r.z[0];
    const door = [cx, dz + (fore ? -0.8 : 0.8)];
    m.route = [m.root.position.clone(), ...[...pathIn(s.I, r, m.root.position, door), [cx, dz + (fore ? 0.6 : -0.6)], [cx + 3, dz + (fore ? 2 : -2)]].map(([x, z]) => new THREE.Vector3(x, y, z))];
    Object.assign(m, { leg: 1, once: true, arrived: false, hurry: 1.4 });
    m.play('walk');
    Object.assign(k, { out: true, walking: false });
  }

  unplace(k) {
    k.m.root.removeFromParent();
    Object.assign(k.m, { route: null, arrived: false, hurry: 1 });
    const i = this.crew.indexOf(k.m);
    if (i >= 0) this.crew.splice(i, 1);
    Object.assign(k, { out: false, walking: false, spot: null });
  }

  // --- for hands.mjs ---

  /** The hands room `id` wants now: undefined (not a room brought to life: the routine's rows), or { key, row } (`row`
   *  null for nobody). */
  handsOf(id) {
    const s = this.st.get(id);
    if (!s) return undefined;
    if (s.pkey === null) this.update(s);
    return { key: s.pkey, row: s.period?.hands ?? null };
  }

  /** The spots in room `id` a drawn hand keeps off: each task of yours that is open, and the keeper's. */
  kept(id) {
    const s = this.st.get(id);
    if (!s) return [];
    const out = Object.entries(s.R.tasks ?? {}).filter(([k]) => this.open(s, k)).map(([, T]) => T.at);
    const sp = s.period?.keeper && s.R.keeper?.spots[s.period.keeper];
    if (sp) out.push(sp.at);
    return out;
  }

  /** Whether a hand at (x, z) in room `id` would be in the way. */
  inWay(id, x, z) {
    return this.kept(id).some(([a, b]) => Math.hypot(a - x, b - z) < KEEP);
  }

  // --- tasks ---

  /** The key a task done is kept under: the room, the period's day (or the stand-down's time), the period, the task. */
  doneKey(s, id) {
    const when = s.ev ? `ev${Math.floor(this.stoodAt ?? 0)}` : dayOf(s.period, this.routine.t);
    return `${s.R.id}|${when}|${s.period?.id}|${id}`;
  }

  /** Whether task `id` of room `s` is open to you now. */
  open(s, id) {
    const T = s.R.tasks?.[id], P = s.period;
    if (!T || !P?.tasks?.includes(id)) return false;
    if (T.trade !== 'all' && T.trade !== this.trade()?.id) return false;
    return !this.done.has(this.doneKey(s, id));
  }

  /** E at a task: starts it (if you have what it needs), or stops the one in hand. */
  press(s, id) {
    const T = s.R.tasks[id];
    if (this.work?.s === s && this.work.id === id) return this.stop('You leave it for now.');
    if (T.needs && this.things?.where(T.needs) !== 'on') {
      const th = this.things?.thing(T.needs), at = WHERE[this.things?.where(T.needs)] ?? 'somewhere else';
      return this.tell(s, fill(T.lacks ?? `You need ${th?.name.toLowerCase() ?? T.needs}. It is in {where}.`, { where: at }));
    }
    this.work = { s, id, t: 0 };
  }

  stop(why) {
    this.work = null;
    if (why) this.routine.note?.(why, 3);
  }

  /** The task in hand: done after `secs` at it; walk off and it stops. */
  workFrame(dt) {
    const w = this.work;
    if (!w) return;
    const { s, id } = w, T = s.R.tasks[id], you = this.you;
    const d = you?.mode === 'walk' && you.room === s.R.id ? Math.hypot(you.x - T.at[0], you.z - T.at[1]) : Infinity;
    if (d > (T.r ?? 1.4) + 0.8) return this.stop(`${cap(T.label.toLowerCase())}: left half done.`);
    if ((w.t += dt) < T.secs) return;
    this.work = null;
    this.done.add(this.doneKey(s, id));
    this.save();
    this.routine.note?.(fill(T.done, this.words(s)), 7);
    if (T.says && this.here(s)) this.say(s, T.says, 1.5);
    this.C.bus?.emit('task', { room: s.R.id, id, T });
  }

  save() {
    const v = loadVoyage();
    v.rooms = { done: [...this.done].slice(-80) };
    saveVoyage(v);
  }

  // --- for the console ---

  /** Room `id`'s period now (or every room's): { period, event, doing, keeper, show, tasks open to you }. */
  period(id) {
    const one = (s) => ({ period: s.period?.id ?? null, event: s.ev, doing: s.period?.doing ?? 'quiet', keeper: s.keeper?.spot ?? null, show: s.period?.show ?? [], tasks: (s.period?.tasks ?? []).filter((k) => this.open(s, k)), menu: this.words(s).menu });
    if (id) return this.st.has(id) ? one(this.st.get(id)) : null;
    return Object.fromEntries([...this.st].map(([k, s]) => [k, one(s)]));
  }

  info() {
    return { rooms: this.period(), work: this.work && { room: this.work.s.R.id, id: this.work.id, t: +this.work.t.toFixed(1) }, done: [...this.done].slice(-8), keepers: this.crew.length };
  }
}

/** A keeper's spot pose as a round of clips (crew.mjs `ACTS`): at a bench or a counter they work, look round, check a
 *  pad; standing they shift about; talking, a conversation's ups and downs (COMMAND.md phase 2). */
const ROUND = { workTable: 'bench', idle: 'loaf', talk: 'chat' };
const roundOf = (pose = 'idle') => ROUND[pose] ?? pose;
