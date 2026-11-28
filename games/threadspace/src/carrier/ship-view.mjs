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

const ORDER = ['command', 'flight', 'engineering', 'crew'];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const _w = new THREE.Vector3(), _l = new THREE.Vector3();

export class ShipView {
  /** `G` the game in hand; `ctx`: `roster`, `possession`, `cut` (the Cutaway), `camera`. */
  constructor(G, { roster, possession, cut, camera }) {
    Object.assign(this, { G, roster, possession, cut, camera });
    this.dotsEl = document.getElementById('c-dots');
    this.listEl = document.getElementById('c-roster');
    this.cardEl = document.getElementById('c-person');
    this.dots = new Map(); // key → element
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
      el.title = `${e.name ?? e.job}${e.name ? ` · ${e.job}` : ''}`;
    }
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

  /** Each frame in the ship view: the roster twice a second, and every dot where its person is now. */
  frame(dt) {
    if (!this.on) return;
    if ((this.t -= dt) <= 0) (this.t = 0.5), this.refresh();
    // The camera taken elsewhere (panned, or something double-clicked: cutaway.mjs): no longer following them.
    if (this.followKey && this.cut.followBy !== 'ship') (this.followKey = null), this.drawCard();
    const { C } = this.G, cut = this.cut, lv = cut.levels[cut.level];
    const w = this.dotsEl.clientWidth, h = this.dotsEl.clientHeight;
    const you = this.possession.cur?.key;
    this.camera.updateMatrixWorld();
    for (const e of this.entries) {
      const el = this.dots.get(e.key);
      if (!el) continue;
      const p = this.possession.worldOf(e, _w);
      let show = !!p && (e.key === you || (!!e.m?.root.visible && !!e.m.root.parent));
      if (show && lv.cut !== undefined) {
        // A deck's level: the people on that deck (between its floor and the cut).
        C.frame.worldToLocal(_l.copy(p));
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
}
