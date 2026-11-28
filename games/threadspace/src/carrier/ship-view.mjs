// The ship view (design/COMMAND.md phase 3, the Sims view): the cutaway (cutaway.mjs) with every crew member on the
// roster (roster.mjs) drawn where they are as a dot in their department's colour, a list of them by department, and a
// card for the one you pick: name or post, department, job, where they are, what they are doing, their watch. From the
// card: "Go into them" (possess.mjs), "Follow" (the cutaway's camera keeps them in the middle), and for the one you are
// in, "Let go". Dots, list and card are page elements over the view (`#c-dots`, `#c-roster`, `#c-person`), so a click
// on one never reaches the cutaway's orbit.
//
// Keys in the ship view: F follows the one picked, L lets go of the one you are in (Tab and Backspace are main.mjs's).
// It reads the roster twice a second and places the dots every frame; it changes nothing aboard.

import * as THREE from 'three';
import { DEPTS } from './crew.mjs';
import { DEPT_NAME } from './roster.mjs';
import { SYSTEMS } from './layout.mjs';
import { NEEDS } from '../core/crew/needs.mjs';
import { offersOf } from '../core/crew/offers.mjs';
import { USE_COLORS } from './drum.mjs';
import { inDrum, USE_NAME } from './wheel.mjs';

/** A named person shows a bubble over their head for their lowest need under this (Sims style). */
const NEED_LOW = 30;

const ORDER = ['command', 'flight', 'engineering', 'crew'];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const _w = new THREE.Vector3(), _l = new THREE.Vector3(), _q = new THREE.Vector3();

export class ShipView {
  /** `G` the game in hand; `ctx`: `roster`, `possession`, `cut` (the Cutaway), `camera`. */
  constructor(G, { roster, possession, cut, camera }) {
    Object.assign(this, { G, roster, possession, cut, camera });
    this.dotsEl = document.getElementById('c-dots');
    this.listEl = document.getElementById('c-roster');
    this.cardEl = document.getElementById('c-person');
    this.dots = new Map(); // key → element
    this.wheel = null; // the drums held still (wheel.mjs), set by main.mjs
    // A room's card (`showRoom`): next to where it was clicked, in the section or on a drum's plan.
    this.roomEl = document.createElement('div');
    this.roomEl.id = 'c-room';
    this.roomEl.hidden = true;
    this.cardEl.parentElement.appendChild(this.roomEl);
    this.roomId = null;
    this.roomEl.addEventListener('click', (e) => {
      const k = e.target.closest('[data-key]');
      if (k) return this.select(k.dataset.key);
      if (e.target.closest('[data-do="close"]')) this.showRoom(null);
    });
    this.entries = [];
    this.sel = null; // the key picked
    this.followKey = null;
    this.t = 0;
    this.on = false;
    const pick = (e) => {
      const el = e.target.closest('[data-key]');
      if (el) this.select(el.dataset.key);
    };
    this.dotsEl.addEventListener('click', pick);
    this.listEl.addEventListener('click', pick);
    this.cardEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-do]');
      if (!b) return;
      const d = b.dataset.do, en = this.entry(this.sel);
      if (d === 'into') this.possession.into(en);
      else if (d === 'letgo') this.possession.letGo(), this.refresh();
      else if (d === 'follow') this.follow(this.followKey === this.sel ? null : this.sel);
      else if (d === 'close') this.select(null);
    });
  }

  /** The one being followed (possess.mjs: someone let go goes home only out of your sight). */
  get following() {
    return this.followKey ? this.entry(this.followKey)?.m ?? null : null;
  }

  entry(key) {
    return key ? this.entries.find((e) => e.key === key) ?? null : null;
  }

  enter() {
    this.on = true;
    this.dotsEl.hidden = this.listEl.hidden = false;
    this.refresh();
    // In someone: their card, picked.
    if (this.possession.cur) this.select(this.possession.cur.key);
    else this.drawCard();
  }

  exit() {
    this.on = false;
    this.showRoom(null);
    this.dotsEl.hidden = this.listEl.hidden = this.cardEl.hidden = true;
    this.follow(null);
  }

  /** F and L in the ship view. True if the key was the ship view's. */
  key(code) {
    if (code === 'KeyF' && this.sel) return this.follow(this.followKey === this.sel ? null : this.sel), true;
    if (code === 'KeyL' && this.possession.cur) return this.possession.letGo(), this.refresh(), true;
    return false;
  }

  select(key) {
    this.sel = key;
    this.drawCard();
    this.drawList();
  }

  /** The cutaway's camera follows `key` (null: stops), coming in close the first time. */
  follow(key) {
    this.followKey = key;
    const e = this.entry(key);
    if (!e && this.cut.followBy !== 'ship') return this.drawCard(); // the camera is following something else: leave it
    this.cut.follow = e ? () => this.possession.worldOf(this.entry(this.followKey) ?? e, new THREE.Vector3()) : null;
    this.cut.followBy = e ? 'ship' : null;
    this.cut.glide = null;
    if (e) {
      this.cut.closeIn?.();
      // Their deck's level, so the deck above is cut away and you see them (a drum's people: the level as it is).
      const deck = this.possession.cur?.key === e.key ? this.G.walk.placeNow() : e.m?.deck;
      const i = this.cut.levels.findIndex((l) => l.deck !== undefined && l.deck === deck);
      if (i >= 0) this.cut.setLevel(i);
    }
    this.drawCard();
  }

  /** The roster read again: the list, the dots and the card. */
  refresh() {
    this.entries = this.roster.list();
    for (const e of this.entries) e.need = this.lowNeed(e);
    if (this.sel && !this.entry(this.sel)) this.sel = null;
    if (this.followKey && !this.entry(this.followKey)) this.follow(null);
    this.drawList();
    this.drawCard();
    const keys = new Set();
    for (const e of this.entries) {
      if (e.ship) continue;
      keys.add(e.key);
      let el = this.dots.get(e.key);
      if (!el) {
        el = document.createElement('div');
        el.className = 'c-dot';
        el.dataset.key = e.key;
        el.style.setProperty('--c', DEPTS[e.dept] ?? DEPTS.crew);
        this.dotsEl.appendChild(el);
        this.dots.set(e.key, el);
      }
      el.title = `${e.name ?? e.job}${e.name ? ` · ${e.job}` : ''}${e.need ? ` · short of ${e.need.label.toLowerCase()}` : ''}`;
      // Short of something: a bubble over them with what (Sims style).
      const icon = e.need?.icon ?? '';
      if (el.dataset.need !== icon) (el.dataset.need = icon), (el.innerHTML = icon ? `<i class="c-need">${icon}</i>` : '');
    }
    if (this.roomId) this.drawRoom();
    for (const [k, el] of this.dots) if (!keys.has(k)) el.remove(), this.dots.delete(k);
  }

  drawList() {
    if (!this.on) return;
    const you = this.possession.cur?.key;
    const groups = new Map(ORDER.map((d) => [d, []]));
    const far = new Map();
    for (const e of this.entries) {
      if (e.ship) (far.get(e.ship) ?? far.set(e.ship, []).get(e.ship)).push(e);
      else (groups.get(e.dept) ?? groups.set(e.dept, []).get(e.dept)).push(e);
    }
    const row = (e) => `<div class="r-row${e.key === this.sel ? ' sel' : ''}${e.key === you ? ' you' : ''}" data-key="${esc(e.key)}" style="--c:${DEPTS[e.dept] ?? DEPTS.crew}"><b>${esc(e.name ?? e.job)}</b>${e.name ? `<span>${esc(e.job)}</span>` : ''}</div>`;
    let html = `<div class="r-head">Crew <span>${this.entries.filter((e) => !e.ship).length} aboard · click one</span></div>`;
    for (const [d, list] of groups) if (list.length) html += `<div class="r-dept" style="--c:${DEPTS[d] ?? DEPTS.crew}">${esc(DEPT_NAME[d] ?? d)}</div>` + list.map(row).join('');
    for (const [ship, list] of far) html += `<div class="r-dept far">Aboard the ${esc(ship)}</div>` + list.map(row).join('');
    if (this.listEl.innerHTML !== html) this.listEl.innerHTML = html;
  }

  drawCard() {
    const e = this.entry(this.sel);
    this.cardEl.hidden = !this.on || !e;
    if (!e || !this.on) return;
    const R = this.roster, you = this.possession.cur?.key === e.key;
    const mode = you ? this.possession.cur.mode : null;
    const doing = you ? `You have control: ${{ helm: 'at the helm', gun: 'in the turret', fighter: this.G.fighter?.flying ? 'flying her fighter' : 'in her fighter, on the pad', walk: this.G.walker.float ? 'floating, holding on' : 'on their feet' }[mode] ?? mode}` : R.doingOf(e, this.G.mode());
    const rows = [
      ['Department', DEPT_NAME[e.dept] ?? e.dept],
      ['Job', e.job],
      ['Where', R.whereOf(e)],
      ['Doing', doing],
      ...(e.watch ? [['Watch', e.watch]] : [])
    ];
    const html = `<div class="p-head" style="--c:${DEPTS[e.dept] ?? DEPTS.crew}"><b>${esc(e.name ?? e.job)}</b><button data-do="close" title="Close">×</button></div>
      <div class="p-grid">${rows.map(([k, v]) => `<span>${k}</span><i>${esc(v)}</i>`).join('')}</div>
      ${this.extra?.(e) ?? ''}
      <div class="p-do">${you ? '<button data-do="letgo">Hand back <kbd>L</kbd></button>' : e.bodiless ? '' : `<button class="primary" data-do="into">${e.ship ? `Go across to the ${esc(e.ship)}` : 'Take control'}</button>`}${e.ship || e.bodiless ? '' : `<button data-do="follow">${this.followKey === e.key ? 'Stop following' : 'Follow'} <kbd>F</kbd></button>`}</div>`;
    if (this.cardEl.innerHTML !== html) this.cardEl.innerHTML = html;
  }

  /** Named entry `e`'s lowest need, if it is under NEED_LOW: the NEEDS entry ({ id, label, icon }), else null. */
  lowNeed(e) {
    const sim = this.G.crew?.sim;
    if (!e.named || !sim) return null;
    const st = sim.s.people[e.named];
    if (!st?.needs) return null;
    let low = null;
    for (const n of NEEDS) if (st.needs[n.id] < NEED_LOW && (!low || st.needs[n.id] < st.needs[low.id])) low = n;
    return low;
  }

  /** What wheel.mjs reads for a figure's bubble. */
  needOf(e) {
    return e.need ?? null;
  }

  get roomOpen() {
    return !this.roomEl.hidden;
  }

  /** Room `id`'s card next to screen point (x, y) (null: shut it): what it is, what it gives the crew, who is in it,
   *  and what is short (its air, its health, holes to space, or what the crew queue for). */
  showRoom(id, x = 0, y = 0) {
    this.roomId = id;
    this.roomEl.hidden = !id || !this.on;
    if (!id) this.cut.pick?.(null);
    if (!id) return;
    this.roomAt = { x, y };
    this.drawRoom();
  }

  /** Which room a ship-frame point is in now: a drum place (drum.mjs `drumPlaceAt`), or a compartment of the fixed
   *  hull whose box holds it. */
  roomAtLocal(p) {
    const { C } = this.G;
    const d = C.drumAt?.(p);
    if (d) return d;
    for (const l of C.labels) {
      const c = l.c;
      if (!c.drum && c.x && p.x >= c.x[0] && p.x <= c.x[1] && p.z >= c.z[0] && p.z <= c.z[1] && p.y >= l.y0 - 0.2 && p.y <= l.y1) return c.id;
    }
    return null;
  }

  drawRoom() {
    const { G } = this, C = G.C, id = this.roomId, r = C.rooms.get(id);
    if (!r) return this.showRoom(null);
    const sim = G.crew?.sim, ship = G.ship;
    // Who is in it: the bodies standing in it, and the named crew the sim has there with no body drawn.
    const here = [];
    for (const e of this.entries) {
      if (e.ship || e.craft) continue;
      if (e.bodiless) {
        if (e.room === id) here.push(e);
        continue;
      }
      const p = this.possession.worldOf(e, _q);
      if (!p) continue;
      C.frame.worldToLocal(p).y -= 0.5; // (a metre up: possess.mjs `worldOf`)
      if (this.roomAtLocal(p) === id) here.push(e);
    }
    const kind = sim?.kindOf?.(id) ?? null;
    const offers = offersOf(r, kind).map((o) => `${o.offer.label} (${o.cap} at once)`);
    const use = r.drum ? USE_NAME[r.use] ?? r.use : SYSTEMS[r.system]?.[1] ?? r.system;
    const colour = r.drum ? USE_COLORS[r.use] ?? '#888' : SYSTEMS[r.system]?.[0] ?? '#fff';
    const short = [];
    const n = ship?.node(id), A = ship?.N?.air;
    if (n && A) {
      if (n.holes.some((h) => !h.sealed)) short.push('<b class="bad">Holed: venting to space</b>');
      else if (n.air < A.unsafe) short.push(`<b class="bad">Thin air: ${Math.round(n.air)} kPa</b>`);
      if (n.health < 60) short.push(`<b class="warn">Damaged: ${Math.round(n.health)}%</b>`);
    }
    if (sim) {
      const mine = new Set(offersOf(r, kind).map((o) => o.offer.id));
      for (const s of sim.shortages?.() ?? []) if (mine.has(s.offer)) short.push(`Crowded: ${Math.round(s.share * 100)}% of those who want to ${esc((s.label ?? s.offer).toLowerCase())} can`);
    }
    // The counted crew in it (sim.mjs `placed`): how many, asleep, waiting for room.
    const cp = G.crew?.placed?.().get(id), cn = Math.round(cp?.n ?? 0);
    const counted = cn ? `${cn} of the crew${[Math.round(cp.asleep) && `${Math.round(cp.asleep)} asleep`, Math.round(cp.waiting) && `${Math.round(cp.waiting)} waiting for room`].filter(Boolean).map((x) => `, ${x}`).join('')}` : '';
    const where = r.drum ? C.deckName(r.deck) : C.L.decks.find((d) => d.id === r.deck)?.name ?? '';
    const row = (k, v) => (v ? `<span>${k}</span><i>${v}</i>` : '');
    const html = `<div class="p-head" style="--c:${colour}"><b>${esc(r.name)}</b><button data-do="close" title="Close (Esc)">×</button></div>
      <div class="rc-sub">${esc([use, where].filter(Boolean).join(' · '))}</div>
      <div class="p-grid">${row('Gives', esc(offers.join(', ')))}${row('Short', short.join('<br>'))}${row('In it', here.length ? here.slice(0, 12).map((e) => `<a data-key="${esc(e.key)}" style="--c:${DEPTS[e.dept] ?? DEPTS.crew}">${esc(e.name ?? e.job)}</a>`).join(', ') + (here.length > 12 ? ` and ${here.length - 12} more` : '') : counted ? '' : 'nobody')}${row(here.length ? 'And' : 'In it', counted)}</div>`;
    if (this.roomEl.innerHTML !== html) this.roomEl.innerHTML = html;
    // Beside the click, kept on the screen.
    const W = innerWidth, H = innerHeight, w = this.roomEl.offsetWidth || 280, h = this.roomEl.offsetHeight || 140;
    const { x, y } = this.roomAt;
    this.roomEl.style.left = `${Math.max(8, Math.min(W - w - 8, x + 16))}px`;
    this.roomEl.style.top = `${Math.max(48, Math.min(H - h - 8, y - h / 2))}px`;
  }

  /** Each frame in the ship view: the roster twice a second, and every dot where its person is now. In the drums'
   *  plans the people are the plan's figures (wheel.mjs), not dots; elsewhere a drum's people get no dot, since they
   *  would whizz round with her. Side on, only those beyond the cut, in the half shown. */
  frame(dt) {
    if (!this.on) return;
    if ((this.t -= dt) <= 0) (this.t = 0.5), this.refresh();
    // The camera taken elsewhere (panned, or something double-clicked: cutaway.mjs): no longer following them.
    if (this.followKey && this.cut.followBy !== 'ship') (this.followKey = null), this.drawCard();
    const { C } = this.G, cut = this.cut, lv = cut.levels[cut.level];
    this.wheel?.frame(dt);
    this.dotsEl.hidden = !!lv.drum;
    if (lv.drum) return;
    const w = this.dotsEl.clientWidth, h = this.dotsEl.clientHeight;
    const you = this.possession.cur?.key;
    this.camera.updateMatrixWorld();
    for (const e of this.entries) {
      const el = this.dots.get(e.key);
      if (!el) continue;
      let p = this.possession.worldOf(e, _w);
      let show = !!p && (e.key === you || (!!e.m?.root.visible && !!e.m.root.parent));
      // The named crew with no body (crew-life.mjs): in the room the sim has them in, if it is in the fixed hull.
      if (!p && e.bodiless && e.room) p = this.roomPoint(e, _w), (show = !!p);
      if (p) C.frame.worldToLocal(_l.copy(p));
      if (show && inDrum(C, _l)) show = false;
      // Side on, only those in the half kept (cutaway.mjs `side`, `cutX`), not those in the rooms cut away in front.
      if (show && lv.section) show = cut.side * (_l.x - cut.cutX) <= 0.3;
      if (show && lv.cut !== undefined) {
        // A deck's level: the people on that deck (between its floor and the cut).
        const d = C.L.decks.find((x) => x.id === lv.deck);
        show = _l.y <= lv.cut + 0.5 && _l.y >= (d?.floor ?? lv.cut - 3) - 0.5;
      }
      if (show) {
        p.project(this.camera);
        show = p.z < 1 && Math.abs(p.x) < 1.02 && Math.abs(p.y) < 1.02;
        if (show) el.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px)`;
      }
      el.hidden = !show;
      el.classList.toggle('sel', e.key === this.sel);
      el.classList.toggle('you', e.key === you);
    }
  }

  /** A world point for bodiless entry `e` in a fixed-hull room: its middle, a little apart from the others there. */
  roomPoint(e, out) {
    const { C } = this.G;
    this.labelAt ??= new Map(C.labels.map((l) => [l.c.id, l]));
    const l = this.labelAt.get(e.room);
    if (!l || l.c.drum) return null;
    let n = 7;
    for (let i = 0; i < e.key.length; i++) n = (n * 31 + e.key.charCodeAt(i)) >>> 0;
    const c = l.c, dx = ((n % 89) / 89 - 0.5) * Math.max(0, c.x[1] - c.x[0] - 2), dz = (((n >> 8) % 83) / 83 - 0.5) * Math.max(0, c.z[1] - c.z[0] - 2);
    return C.frame.localToWorld(out.set((c.x[0] + c.x[1]) / 2 + dx, l.y0 + 1, (c.z[0] + c.z[1]) / 2 + dz));
  }
}
