// The space map (design/COMMAND.md phase 4, the Homeworld view): the patch of space round the carrier, from above and
// at an angle, on a plane through her. Lifted from the first game's command map (src/command.mjs: the orbit and pan,
// the stalks down to the plane, a card that asks what a ship will do, "now" or "then, after that", a weapons state per
// ship) and its orders (src/orders.mjs: a plan of steps, done in turn), onto this engine's ships (fleet.mjs).
//
// What it shows: the carrier, her fighters as flights, her cutters, the raider and its bandits, torpedoes and missiles
// in flight; range rings round her, her weapons range, her bow; the raid's track (where it has been, the line it is
// flying to its first pass point, and the CIC's time to weapons range); and every plan as it will really be flown,
// worked out by the same sums the craft fly by (flightplan.mjs): the turn, the burn, the coast, the flip and the brake,
// each change of phase marked, the arrival time at the end. An order being given shows its plan under the cursor
// before you click.
//
// Time on the map: it opens paused (P runs it; the map pauses or slows while you plan). Running, `,` and `.` step it
// through ×¼, ×½, ×1 and then the CIC's time compression (contacts.mjs `WARP`, held at ×1 while anything is in reach).
// Choosing an order that wants a target (move, attack, escort) pauses it until you click, then runs on as it was.
//
// The mouse: left click picks a ship (or, with an order chosen, its target); right click gives the ship picked the
// obvious order (a foe: attack it; one of ours: escort her; the plane: move there); Shift with either adds it after
// the rest of her plan. Drag to turn the view round, right-drag to pan, wheel to zoom. Keys: 1 to 9 pick the carrier,
// the flights and the cutters; M move, K attack, J escort, L launch, R recover, H hold; F keeps the picked one in the
// middle, C the carrier; Esc drops the order; W A S D pan. Tab goes on to the person you are in (main.mjs).
//
// Possession from the map: a flight's card lists her pilots and a cutter's her crew, each with "Go into them" (a
// fighter's pilot: into her cockpit here, possess.mjs; a cutter's crew: across to her page, fleet.mjs `crossTo`).
//
// It is a canvas and two cards over the view (`#c-map`, `#c-mapbar`, `#c-mapcard`); main.mjs stops drawing the 3D view
// while it is up. It changes nothing but through fleet.mjs's verbs.

import * as THREE from 'three';
import { clockOf, legsOf } from './flightplan.mjs';
import { WEAPONS, WEAPONS_WHY } from './fleet.mjs';
import { WARP } from './contacts.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const km = (d) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(d < 10000 ? 1 : 0)} km`);
const nice = (x) => {
  const p = 10 ** Math.floor(Math.log10(x)), k = x / p;
  return (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10) * p;
};
const COL = { ours: '#7dffb0', carrier: '#cfe8ff', foe: '#ff6a5a', unk: '#ffc24a', plan: '#7dd8ff', arm: '#ffd36a', grid: 'rgba(80, 140, 190, 0.28)', gridText: 'rgba(150, 190, 220, 0.55)', text: '#cfe8ff', muted: '#7d93a8' };
const PACES = [0.25, 0.5, 1];
const MARK = { turn: 'T', burn: 'B', coast: 'C', flip: 'F', brake: '▼', jets: 'J', there: '●' };
const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _ndc = new THREE.Vector3();

export class SpaceMap {
  /** `G` the game in hand; `ctx`: `fleet`, `contacts`, `possession`, `roster`, `input`. */
  constructor(G, { fleet, contacts, possession, roster, input }) {
    Object.assign(this, { G, fleet, contacts, possession, roster, input });
    this.canvas = document.getElementById('c-map');
    this.g = this.canvas.getContext('2d');
    this.bar = document.getElementById('c-mapbar');
    this.card = document.getElementById('c-mapcard');
    this.cam = new THREE.PerspectiveCamera(45, 1, 1, 1e8);
    this.ray = new THREE.Raycaster();
    this.yaw = 0.6;
    this.pitch = 0.9;
    this.dist = 12000;
    this.center = new THREE.Vector3();
    this.follow = 'carrier'; // a unit id or foe id kept in the middle (null once you pan)
    this.on = false;
    this.pace = 0; // 0 paused; ¼, ½, 1 (and the CIC's compression above that)
    this.paceRun = 1; // what P runs it at
    this.sel = null; // { kind: 'unit' | 'foe', id }
    this.arm = null; // { verb, id }: an order waiting for its target
    this.armPace = null; // the pace before an order paused it
    this.mouse = { x: 0, y: 0, in: false };
    this.items = []; // what was drawn where, for picking
    this.plans = new Map(); // unit id → { P, t }: plans worked out, kept half a second
    this.cardT = 0;
    this.cardHtml = '';
    this.drag = null;
    this.hooks();
  }

  // --- in and out ----------------------------------------------------------------------------------------------------

  enter() {
    this.on = true;
    this.canvas.hidden = this.bar.hidden = this.card.hidden = false;
    this.pace = 0; // the map opens paused: plan first
    this.follow ??= 'carrier';
    if (this.follow) this.center.copy(this.where(this.follow) ?? this.G.C.obj.position);
    this.cardHtml = '';
    this.resize();
    this.draw(0);
  }

  exit() {
    this.on = false;
    this.arm = null;
    this.canvas.hidden = this.bar.hidden = this.card.hidden = true;
  }

  /** The steps of simulation for `real` seconds of wall clock (main.mjs `frame`): none while paused, fewer slowed. */
  steps(real) {
    if (!this.on) return this.contacts.steps(real);
    if (this.pace <= 0) return [];
    if (this.pace < 1) return [real * this.pace];
    return this.contacts.steps(real);
  }

  /** The time line on the bar. */
  paceText() {
    if (this.pace <= 0) return '<b class="bad">PAUSED</b> <kbd>P</kbd> run';
    const w = this.pace < 1 ? `×${this.pace === 0.25 ? '¼' : '½'}` : `×${this.contacts.warp}`;
    const why = this.contacts.why || (this.pace >= 1 && this.contacts.warp <= 1 ? this.contacts.hold() : null);
    return `<b>${w}</b> <kbd>,</kbd> <kbd>.</kbd> · <kbd>P</kbd> pause${why ? ` · <i>held at ×1: ${esc(why)}</i>` : ''}`;
  }

  // --- keys and the mouse --------------------------------------------------------------------------------------------

  /** A key from main.mjs's `onAction` (true if it was the map's). The rest come through `hooks`' own listener. */
  key(code) {
    const digit = /^Digit([1-9])$/.exec(code);
    if (digit) {
      const u = this.fleet.units()[+digit[1] - 1];
      if (u) this.select({ kind: 'unit', id: u.id }, true);
      return true;
    }
    if (code === 'Period' || code === 'Comma') return this.paceKey(code), true;
    if (code === 'KeyF' && this.sel) return (this.follow = this.sel.id), true;
    if (code === 'KeyM') return this.armVerb('move'), true;
    if (code === 'KeyK') return this.armVerb('attack'), true;
    if (code === 'KeyJ') return this.armVerb('escort'), true;
    if (code === 'KeyL') return this.now('launch'), true;
    if (code === 'KeyH') return this.now('hold'), true;
    return false;
  }

  paceKey(code) {
    if (code === 'Period') {
      if (this.pace <= 0) this.pace = PACES[0];
      else if (this.pace < 1) this.pace = PACES[PACES.indexOf(this.pace) + 1] ?? 1;
      else this.contacts.key('Period');
    } else if (this.pace >= 1 && this.contacts.warp > 1) this.contacts.key('Comma');
    else if (this.pace >= 1) this.pace = 0.5;
    else if (this.pace > 0.25) this.pace = 0.25;
    if (this.pace > 0) this.paceRun = this.pace;
    this.armPace = null;
    this.cardHtml = '';
  }

  togglePause() {
    if (this.pace > 0) (this.paceRun = this.pace), (this.pace = 0);
    else this.pace = this.paceRun || 1;
    this.armPace = null;
  }

  hooks() {
    const c = this.canvas;
    addEventListener('keydown', (e) => {
      if (!this.on || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.code === 'KeyP') this.togglePause();
      else if (e.code === 'Escape') this.arm ? this.disarm() : this.select(null);
      else if (e.code === 'KeyR') this.now('recover');
      else if (e.code === 'KeyC') (this.follow = 'carrier');
      else if (e.code === 'Delete' && this.sel?.kind === 'unit') this.fleet.drop(this.sel.id, 0);
      else return;
      e.preventDefault();
      this.cardHtml = '';
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture?.(e.pointerId);
      this.drag = { x: e.clientX, y: e.clientY, b: e.button, moved: 0, shift: e.shiftKey };
    });
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect();
      this.mouse = { x: e.clientX - r.left, y: e.clientY - r.top, in: true };
      const d = this.drag;
      if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      d.moved += Math.abs(dx) + Math.abs(dy);
      d.x = e.clientX;
      d.y = e.clientY;
      if (d.moved < 5) return;
      if (d.b === 0) {
        this.yaw -= dx * 0.006;
        this.pitch = Math.max(0.12, Math.min(1.5, this.pitch + dy * 0.005));
      } else this.panBy(-dx, -dy);
    });
    c.addEventListener('pointerleave', () => (this.mouse.in = false));
    c.addEventListener('pointerup', (e) => {
      const d = this.drag;
      this.drag = null;
      if (!d || d.moved >= 5) return;
      const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (d.b === 0) this.click(x, y, e.shiftKey);
      else if (d.b === 2) this.rightClick(x, y, e.shiftKey);
    });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.dist = Math.max(200, Math.min(2.5e6, this.dist * 1.15 ** Math.sign(e.deltaY)));
    }, { passive: false });
    // The card: its buttons act on pointer down (it is redrawn four times a second; a click could fall between).
    this.card.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-do]');
      if (!b) return;
      e.preventDefault();
      this.act(b.dataset.do, b.dataset);
    });
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const c = this.canvas, dpr = Math.min(2, devicePixelRatio || 1);
    const w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight;
    if (c.width !== Math.round(w * dpr)) c.width = Math.round(w * dpr);
    if (c.height !== Math.round(h * dpr)) c.height = Math.round(h * dpr);
    this.W = w;
    this.H = h;
    this.dpr = dpr;
    this.cam.aspect = w / Math.max(1, h);
    this.cam.updateProjectionMatrix();
  }

  /** Pans the view by screen pixels, across the plane. */
  panBy(dx, dy) {
    this.follow = null;
    const s = (this.dist * 1.6) / Math.max(1, this.H);
    this.center.x += (Math.cos(this.yaw) * dx + Math.sin(this.yaw) * dy) * s;
    this.center.z += (-Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dy) * s;
  }

  // --- picking and giving orders -------------------------------------------------------------------------------------

  pick(x, y, { kinds = null, not = null } = {}) {
    let best = null, bd = 18;
    for (const it of this.items) {
      if (kinds && !kinds.includes(it.kind)) continue;
      if (not && it.id === not) continue;
      if (it.kind === 'mark') continue; // drawn only (a claimed prize at her mooring)
      const d = Math.hypot(it.x - x, it.y - y);
      if (d < bd) (bd = d), (best = it);
    }
    return best;
  }

  /** Where the plane through the carrier is under screen point (x, y), or null. */
  planeAt(x, y, out = new THREE.Vector3()) {
    _ndc.set((x / this.W) * 2 - 1, -(y / this.H) * 2 + 1, 0.5);
    this.ray.setFromCamera(_ndc, this.cam);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.G.C.obj.position.y);
    return this.ray.ray.intersectPlane(pl, out);
  }

  click(x, y, shift) {
    if (this.arm) return this.give(x, y, shift);
    const it = this.pick(x, y);
    this.select(it ? { kind: it.kind === 'foe' ? 'foe' : it.kind === 'thing' ? 'thing' : 'unit', id: it.id } : null);
  }

  /** Right click: the obvious order for the one picked, at what is under the cursor. */
  rightClick(x, y, shift) {
    const u = this.sel?.kind === 'unit' ? this.fleet.unit(this.sel.id) : null;
    if (!u) return;
    const it = this.pick(x, y, { not: u.id });
    // A mission's thing (missions.mjs): salvage it, survey it, escort it, or go near it.
    if (it?.kind === 'thing') {
      const step = this.G.missions?.orderFor(u, it.id.slice(2));
      if (step) this.send(u, step, shift);
      return;
    }
    if (it?.kind === 'foe' && u.kind !== 'carrier') return this.send(u, { move: 'attack', foe: it.id }, shift);
    if (it && it.kind !== 'foe' && u.kind !== 'carrier') return this.send(u, { move: 'escort', of: it.id }, shift);
    const at = this.planeAt(x, y);
    if (at) this.send(u, { move: 'move', at }, shift);
  }

  select(s, centre = false) {
    this.sel = s;
    this.arm = null;
    if (centre && s) this.follow = s.id;
    this.cardHtml = '';
  }

  /** An order that wants a target: wait for the click, paused. */
  armVerb(verb) {
    const u = this.sel?.kind === 'unit' ? this.fleet.unit(this.sel.id) : null;
    if (!u) return this.say('Pick one of ours first: click her, or 1 to 9.');
    if (u.kind === 'carrier' && verb !== 'move') return this.say('The carrier moves and holds: her fighters and cutters attack and escort.');
    this.arm = { verb, id: u.id };
    if (this.pace > 0) (this.armPace = this.pace), (this.pace = 0);
    this.cardHtml = '';
  }

  disarm() {
    this.arm = null;
    if (this.armPace) (this.pace = this.armPace), (this.armPace = null);
    this.cardHtml = '';
  }

  give(x, y, shift) {
    const a = this.arm, u = this.fleet.unit(a.id);
    if (!u) return this.disarm();
    if (a.verb === 'move') {
      const at = this.planeAt(x, y);
      if (!at) return;
      this.send(u, { move: 'move', at }, shift);
    } else if (a.verb === 'attack') {
      const it = this.pick(x, y, { kinds: ['foe'] });
      if (!it) return this.say('Click a contact to attack.');
      this.send(u, { move: 'attack', foe: it.id }, shift);
    } else if (a.verb === 'escort') {
      const it = this.pick(x, y, { kinds: ['carrier', 'flight', 'cutter'], not: u.id });
      if (!it) return this.say('Click one of ours to escort.');
      this.send(u, { move: 'escort', of: it.id }, shift);
    }
    if (!shift) this.disarm();
  }

  /** An order with no target, now (launch, recover, hold), for the one picked. */
  now(move) {
    const u = this.sel?.kind === 'unit' ? this.fleet.unit(this.sel.id) : null;
    if (!u) return this.say('Pick one of ours first: click her, or 1 to 9.');
    if (u.kind === 'carrier' && move !== 'hold') return this.say('Launch and recover are her fighters’ and cutters’ orders: pick a flight or a cutter.');
    this.send(u, { move });
  }

  send(u, step, then = false) {
    this.fleet.order(u.id, step, { then });
    this.plans.delete(u.id);
    this.cardHtml = '';
    this.say(`${u.name}: ${then ? 'then ' : ''}${this.fleet.label(step, u)}.`);
  }

  say(t) {
    this.G.say?.(t);
  }

  /** A button on the card. */
  act(what, d) {
    const F = this.fleet, u = this.sel?.kind === 'unit' ? F.unit(this.sel.id) : null;
    if (what === 'arm') return this.armVerb(d.verb);
    if (what === 'now') return this.now(d.move);
    if (what === 'weapons' && u) return F.setWeapons(u.id, d.state), (this.cardHtml = '');
    if (what === 'drop' && u) return F.drop(u.id, +d.i), (this.cardHtml = '');
    if (what === 'pick') return this.select({ kind: d.kind, id: d.id }, true);
    if (what === 'into') {
      const e = this.roster.find(d.key);
      if (e) this.possession.into(e);
      else this.say('They are not aboard.');
      return;
    }
    if (what === 'cross') {
      const g = F.unit(d.id);
      if (g) F.crossTo(g, d.key);
      return;
    }
    if (what === 'attackWith') {
      const g = F.unit(d.id);
      if (g && this.sel?.kind === 'foe') this.send(g, { move: 'attack', foe: this.sel.id });
      return;
    }
    if (what === 'thingWith') {
      const g = F.unit(d.id), step = g && this.sel?.kind === 'thing' ? this.G.missions?.orderFor(g, this.sel.id.slice(2)) : null;
      if (step) this.send(g, step);
      return;
    }
    // A prize (missions.mjs, design/COMMAND.md phase 9): claim or scuttle her, or go into the fight aboard her.
    if ((what === 'prize' || what === 'boardGo') && this.sel?.kind === 'thing') {
      const M = this.G.missions, id = this.sel.id.slice(2);
      if (what === 'prize') M?.decidePrize(id, d.how);
      else M?.goFight(id);
      this.cardHtml = '';
      return;
    }
    if (what === 'pause') return this.togglePause(), (this.cardHtml = '');
    if (what === 'close') return this.select(null);
  }

  // --- where things are ----------------------------------------------------------------------------------------------

  where(id, out = new THREE.Vector3()) {
    if (!id) return null;
    if (id.startsWith('m:')) return this.G.missions?.posOfThing(id.slice(2), out) ?? null;
    const u = this.fleet.unit(id);
    if (u) return this.fleet.posOfUnit(id, out);
    const f = this.fleet.foe(id);
    return f ? out.copy(f.p) : null;
  }

  /** World point `p` on the screen: { x, y, ok } (ok false behind the camera). */
  scr(p, o = {}) {
    _ndc.copy(p).project(this.cam);
    o.ok = _ndc.z < 1 && _ndc.z > -1;
    o.x = ((_ndc.x + 1) / 2) * this.W;
    o.y = ((1 - _ndc.y) / 2) * this.H;
    return o;
  }

  /** The plan unit `u` is flying (or would fly to `to`), worked out at most twice a second. */
  planOf(u, to = null) {
    const F = this.fleet;
    if (u.kind === 'carrier') {
      const P = this.G.pilot, L = P?.busy && P.leg?.do === 'goto' ? P.leg : null;
      const at = to ?? (L ? new THREE.Vector3(...L.at) : null);
      if (!at) return null;
      const key = to ? 'arm' : 'carrier';
      const k = this.plans.get(key);
      if (k && performance.now() - k.t < 500 && (!to || k.at.distanceTo(to) < this.dist * 0.004)) return k.P;
      const M = F.carrierMover(), cs = F.carrierState();
      const s = { p: cs.p.clone(), v: cs.v.clone(), nose: cs.nose.clone(), w: 0, ph: 'plan', t: 0 };
      const P2 = M.predict(s, at, _v.set(0, 0, 0), { dt: 1, max: 7200, every: 2 });
      this.plans.set(key, { P: P2, t: performance.now(), at: at.clone() });
      return P2;
    }
    const lead = u.lead;
    const step = to ? { move: 'move', at: to } : u.step;
    if (!step || !['move', 'attack', 'escort', 'recover', 'salvage'].includes(step.move)) return null;
    let T = null, vT = new THREE.Vector3();
    if (step.move === 'move') T = step.at.clone();
    else if (step.move === 'attack') {
      const f = F.foe(step.foe);
      if (!f) return null;
      T = f.p.clone();
      vT.copy(f.v);
    } else if (step.move === 'escort') {
      T = F.posOfUnit(step.of);
      if (!T) return null;
      T.add(step.off ?? _v.set(0, 0, 0));
      F.velOfUnit(step.of, vT);
    } else if (step.move === 'salvage') {
      T = this.G.missions?.posOfThing(step.thing);
      if (!T) return null;
      if (step.off) T.add(step.off);
      this.G.missions.velOfThing(step.thing, vT);
    } else if (step.move === 'recover') {
      const c = u.crafts.find((x) => x.out && !x.real);
      if (!c) return null;
      T = F.gateOf(c);
      vT.copy(this.G.body.vel);
    }
    const key = to ? 'arm' : u.id;
    const k = this.plans.get(key);
    if (k && performance.now() - k.t < 500 && (!to || k.at.distanceTo(to) < this.dist * 0.004)) return k.P;
    // From where the lead is (or, still aboard, from her bay door at the carrier's speed).
    const from = lead?.s ? { ...lead.s, p: lead.s.p.clone(), v: lead.s.v.clone(), nose: lead.s.nose.clone(), ph: lead.s.ph === 'there' ? 'plan' : lead.s.ph } : null;
    const s = from ?? { p: F.posOfUnit(u.id) ?? this.G.C.obj.position.clone(), v: this.G.body.vel.clone(), nose: new THREE.Vector3(u.crafts[0]?.outward ?? -1, 0, 0).applyQuaternion(this.G.C.obj.quaternion), w: 0, ph: 'plan', t: 0 };
    const P = u.mover.predict(s, T, vT, { dt: u.kind === 'cutter' ? 1 : 0.5, max: 3600, every: u.kind === 'cutter' ? 2 : 4 });
    this.plans.set(key, { P, t: performance.now(), at: (to ?? T).clone() });
    return P;
  }

  // --- drawing -------------------------------------------------------------------------------------------------------

  /** Each animation frame (main.mjs), whether or not time runs: the view, the map and, now and then, the card. */
  draw(real) {
    if (!this.on) return;
    const { G } = this, g = this.g;
    this.resize();
    // W A S D pan, at the zoom's pace.
    const k = this.input.keys, px = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), pz = (k.has('KeyS') ? 1 : 0) - (k.has('KeyW') ? 1 : 0);
    if (px || pz) this.panBy(px * real * this.H * 0.9, pz * real * this.H * 0.9);
    if (this.follow) {
      const p = this.where(this.follow, _w);
      if (p) this.center.lerp(p, real > 0 ? 1 - Math.exp(-real * 8) : 1);
      else this.follow = null;
    }
    const C0 = G.C.obj.position, planeY = C0.y;
    this.cam.near = this.dist / 500;
    this.cam.far = this.dist * 400;
    this.cam.updateProjectionMatrix();
    this.cam.position.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)).multiplyScalar(this.dist).add(this.center);
    this.cam.lookAt(this.center);
    this.cam.updateMatrixWorld();

    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = '#04070b';
    g.fillRect(0, 0, this.W, this.H);
    g.font = '11px ui-monospace, Menlo, monospace';
    this.items = [];
    this.grid(C0, planeY);

    const F = this.fleet, foes = F.foes();
    // The raid's track: where it has been, the line it is flying in on, its time to weapons range.
    this.raid(foes, planeY);
    // Plans, under the ships.
    for (const u of F.units()) {
      const P = this.planOf(u);
      if (P) this.path(P, this.sel?.id === u.id ? COL.plan : 'rgba(125, 216, 255, 0.45)', u);
    }
    // An order waiting for its target: the plan under the cursor.
    if (this.arm && this.mouse.in) this.armPreview();
    // Where a frigate would lie alongside her (the layout's `moorings`), when near enough to read.
    this.moorings();
    // The mission's things (missions.mjs): the rocks, wrecks, crates and ships of this patch of space.
    G.missions?.mapDraw(this, planeY);
    // Ours.
    const cs = F.carrierState();
    this.blip(cs.p, planeY, { kind: 'carrier', id: 'carrier', col: COL.carrier, size: 9, shape: 'carrier', label: F.carrier.name.toUpperCase(), sub: `${Math.round(cs.v.length())} m/s`, nose: cs.nose });
    for (const u of F.groups) {
      const out = u.crafts.filter((c) => c.out || c.state === 'launch' || c.state === 'landing');
      if (!out.length) continue;
      const lead = u.lead ?? out[0];
      const p = lead.pos(_p).clone();
      for (const c of out) if (c !== lead) this.dot(c.pos(_f), u.colour, 2.2);
      const hull = out.reduce((a, c) => a + c.hull / c.hullMax, 0) / out.length;
      const rel = _v.copy(lead.real ? G.fighter.body.vel : lead.s?.v ?? cs.v).sub(cs.v);
      this.blip(p, planeY, { kind: u.kind, id: u.id, col: u.colour, size: u.kind === 'cutter' ? 6 : 5, shape: u.kind === 'cutter' ? 'diamond' : 'tri', label: `${u.short}${u.kind === 'flight' ? ` ×${out.length}` : ''}`, sub: `${km(p.distanceTo(cs.p))} · ${Math.round(rel.length())} m/s${hull < 0.98 ? ` · hull ${Math.round(hull * 100)}%` : ''}`, vel: rel, nose: lead.s?.nose });
    }
    // Theirs.
    for (const f of foes) {
      if (f.kind === 'torpedo' || f.kind === 'missile') {
        this.dot(f.p, COL.foe, 2);
        continue;
      }
      const rel = _v.copy(f.v).sub(cs.v);
      const closing = -rel.dot(_f.copy(f.p).sub(cs.p).normalize());
      const known = f.kind === 'bandit' || this.contacts.track?.known !== false;
      this.blip(f.p, planeY, { kind: 'foe', id: f.id, col: known ? COL.foe : COL.unk, size: f.kind === 'raider' ? 7 : 4, shape: 'foe', label: known ? f.name.toUpperCase() : 'UNK DRIVE', sub: `${km(f.p.distanceTo(cs.p))} · ${closing >= 0 ? 'closing' : 'opening'} ${Math.round(Math.abs(closing))} m/s`, vel: rel });
    }
    this.selection();
    this.drawBar();
    if ((this.cardT -= real || 0.016) <= 0) (this.cardT = 0.25), this.drawCard();
  }

  /** The layout's `moorings` (design/COMMAND.md phase 5): each box a ship may lie in alongside her, dashed on her own
   *  plane and named, drawn only while the view is close enough for it to read (nothing flies to it yet). */
  moorings() {
    const { G } = this, g = this.g, M = G.L.moorings;
    if (!M?.length || this.dist > 4000) return;
    const m = G.C.obj.matrixWorld;
    for (const mo of M) {
      const B = mo.box, pts = [[B.x[0], B.z[0]], [B.x[1], B.z[0]], [B.x[1], B.z[1]], [B.x[0], B.z[1]]].map(([x, z]) => this.scr(_p.set(x, 0, z).applyMatrix4(m), {}));
      if (pts.some((q) => !q.ok)) continue;
      g.strokeStyle = 'rgba(159, 224, 176, 0.55)';
      g.setLineDash([4, 4]);
      g.beginPath();
      pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
      g.closePath();
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = 'rgba(159, 224, 176, 0.7)';
      g.fillText(`${(mo.for ?? 'ship').toUpperCase()} BERTH`, (pts[0].x + pts[2].x) / 2 + 4, (pts[0].y + pts[2].y) / 2);
    }
  }

  /** Range rings round the carrier, bearing lines, her bow, and her weapons range. */
  grid(C0, y) {
    const g = this.g, step = nice(this.dist / 3.5), n = 6;
    const ring = (r, style, dash = null, label = null) => {
      g.beginPath();
      g.setLineDash(dash ?? []);
      g.strokeStyle = style;
      let first = true;
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2, s = this.scr(_p.set(C0.x + Math.cos(a) * r, y, C0.z + Math.sin(a) * r));
        if (!s.ok) {
          first = true;
          continue;
        }
        first ? g.moveTo(s.x, s.y) : g.lineTo(s.x, s.y);
        first = false;
      }
      g.stroke();
      g.setLineDash([]);
      if (label) {
        const s = this.scr(_p.set(C0.x + r * 0.7071, y, C0.z + r * 0.7071));
        if (s.ok) (g.fillStyle = COL.gridText), g.fillText(label, s.x + 3, s.y - 3);
      }
    };
    for (let i = 1; i <= n; i++) ring(step * i, COL.grid, null, km(step * i));
    g.strokeStyle = COL.grid;
    g.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, s0 = this.scr(_p.set(C0.x + Math.cos(a) * step * 0.5, y, C0.z + Math.sin(a) * step * 0.5)), s1 = this.scr(_f.set(C0.x + Math.cos(a) * step * n, y, C0.z + Math.sin(a) * step * n));
      if (s0.ok && s1.ok) g.moveTo(s0.x, s0.y), g.lineTo(s1.x, s1.y);
    }
    g.stroke();
    // Her weapons range (the CIC's: the longest reach either side has).
    const reach = this.G.guns.W.raider?.approach?.weapons;
    if (reach) ring(reach, 'rgba(255, 106, 90, 0.5)', [6, 6], `weapons ${km(reach)}`);
  }

  /** A stalk from the plane to `p`, a foot on the plane, and an icon; recorded for picking. */
  blip(p, y, o) {
    const g = this.g, s = this.scr(p, {}), foot = this.scr(_f.set(p.x, y, p.z), {});
    if (!s.ok) return;
    if (foot.ok && Math.abs(p.y - y) > 1) {
      g.strokeStyle = o.col;
      g.globalAlpha = 0.45;
      g.beginPath();
      g.moveTo(foot.x, foot.y);
      g.lineTo(s.x, s.y);
      g.stroke();
      g.beginPath();
      g.ellipse(foot.x, foot.y, 4, 2, 0, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }
    // Her velocity against the carrier: where she will be in a minute.
    if (o.vel && o.vel.lengthSq() > 4) {
      const e = this.scr(_w.copy(p).addScaledVector(o.vel, 60), {});
      if (e.ok) {
        g.strokeStyle = o.col;
        g.globalAlpha = 0.6;
        g.setLineDash([2, 3]);
        g.beginPath();
        g.moveTo(s.x, s.y);
        g.lineTo(e.x, e.y);
        g.stroke();
        g.setLineDash([]);
        g.globalAlpha = 1;
      }
    }
    const z = o.size;
    g.fillStyle = o.col;
    g.strokeStyle = o.col;
    g.beginPath();
    if (o.shape === 'carrier') {
      // A long hull along her nose, as she lies on the screen.
      let ang = 0;
      if (o.nose) {
        const e = this.scr(_w.copy(p).addScaledVector(o.nose, this.dist * 0.05), {});
        ang = Math.atan2(e.y - s.y, e.x - s.x);
      }
      g.save();
      g.translate(s.x, s.y);
      g.rotate(ang);
      g.moveTo(z * 1.8, 0);
      g.lineTo(-z * 1.4, -z * 0.7);
      g.lineTo(-z * 1.4, z * 0.7);
      g.closePath();
      g.restore();
      g.fill();
    } else if (o.shape === 'diamond') {
      g.moveTo(s.x, s.y - z), g.lineTo(s.x + z, s.y), g.lineTo(s.x, s.y + z), g.lineTo(s.x - z, s.y), g.closePath(), g.fill();
    } else if (o.shape === 'ring') {
      g.lineWidth = 1.6;
      g.arc(s.x, s.y, z, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(s.x, s.y, 1.6, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 1;
    } else if (o.shape === 'tri') {
      g.moveTo(s.x, s.y - z), g.lineTo(s.x + z, s.y + z * 0.8), g.lineTo(s.x - z, s.y + z * 0.8), g.closePath(), g.fill();
    } else {
      // A foe: an open diamond with a cross.
      g.lineWidth = 1.6;
      g.moveTo(s.x, s.y - z), g.lineTo(s.x + z, s.y), g.lineTo(s.x, s.y + z), g.lineTo(s.x - z, s.y), g.closePath(), g.stroke();
      g.beginPath();
      g.moveTo(s.x - z * 0.5, s.y), g.lineTo(s.x + z * 0.5, s.y), g.stroke();
      g.lineWidth = 1;
    }
    g.fillStyle = o.col;
    g.fillText(o.label, s.x + z + 5, s.y - 2);
    if (o.sub) (g.fillStyle = COL.muted), g.fillText(o.sub, s.x + z + 5, s.y + 10);
    this.items.push({ x: s.x, y: s.y, kind: o.kind, id: o.id });
  }

  dot(p, col, r) {
    const s = this.scr(p, {});
    if (!s.ok) return;
    this.g.fillStyle = col;
    this.g.beginPath();
    this.g.arc(s.x, s.y, r, 0, Math.PI * 2);
    this.g.fill();
  }

  /** A plan: its path, a mark at each change of phase, and where and when she arrives. */
  path(P, col, u = null, words = true) {
    const g = this.g;
    g.strokeStyle = col;
    g.lineWidth = 1.4;
    g.beginPath();
    let first = true;
    for (const p of P.pts) {
      const s = this.scr(p, {});
      if (!s.ok) {
        first = true;
        continue;
      }
      first ? g.moveTo(s.x, s.y) : g.lineTo(s.x, s.y);
      first = false;
    }
    g.stroke();
    g.lineWidth = 1;
    g.fillStyle = col;
    // A mark's words only where they read: not on the ship's own label at the start, nor on the mark before.
    const s0 = this.scr(P.pts[0], {}), said = s0.ok ? [{ x: s0.x, y: s0.y, r: 44 }] : [];
    for (const m of P.marks) {
      if (m.ph === 'there' || m.ph === 'jets' || m.ph === 'turn') continue;
      const s = this.scr(m.p, {});
      if (!s.ok) continue;
      g.fillRect(s.x - 2, s.y - 2, 4, 4);
      if (said.some((o) => Math.hypot(o.x - s.x, o.y - s.y) < o.r)) continue;
      g.fillText(`${MARK[m.ph] ?? ''} ${clockOf(m.t)}`, s.x + 5, s.y + 4);
      said.push({ x: s.x, y: s.y, r: 26 });
    }
    const e = this.scr(P.end, {});
    if (e.ok) {
      g.beginPath();
      g.arc(e.x, e.y, 5, 0, Math.PI * 2);
      g.stroke();
      if (words) g.fillText(P.eta != null ? `there in ${clockOf(P.eta)}` : 'not inside an hour', e.x + 8, e.y - 6);
    }
  }

  armPreview() {
    const a = this.arm, u = this.fleet.unit(a.id), g = this.g;
    if (!u) return;
    g.fillStyle = COL.arm;
    if (a.verb === 'move') {
      const at = this.planeAt(this.mouse.x, this.mouse.y);
      if (!at) return;
      const P = this.planOf(u, at);
      if (P) {
        this.path(P, COL.arm, u, false);
        g.fillStyle = COL.arm;
        g.fillText(`${P.eta != null ? `there in ${clockOf(P.eta)}` : 'over an hour'}  ·  ${legsOf(P)}`, this.mouse.x + 14, this.mouse.y + 18);
        g.fillText(`${km(at.distanceTo(this.G.C.obj.position))} from the carrier · click: go · Shift: then`, this.mouse.x + 14, this.mouse.y + 32);
      }
    } else g.fillText(a.verb === 'attack' ? 'click a contact to attack' : 'click one of ours to escort', this.mouse.x + 14, this.mouse.y + 18);
  }

  raid(foes, y) {
    const T = this.contacts.track, g = this.g, G = this.G;
    if (!T) return;
    const R = T.R, q = G.C.obj.quaternion, c = G.C.obj.position;
    const known = T.known;
    // Where it has been (the CIC's trail, kept in her frame).
    g.fillStyle = known ? 'rgba(255, 106, 90, 0.6)' : 'rgba(255, 194, 74, 0.6)';
    for (const l of T.trail) {
      const s = this.scr(_p.copy(l).applyQuaternion(q).add(c), {});
      if (s.ok) g.fillRect(s.x - 1, s.y - 1, 2, 2);
    }
    // The line it is flying in on: to its first pass point.
    if (R.approach && R.wps?.[0]) {
      const P = G.guns.wpWorld(R, R.wps[0].p, new THREE.Vector3());
      const a = this.scr(R.obj.position, {}), b = this.scr(P, {});
      if (a.ok && b.ok) {
        g.strokeStyle = known ? COL.foe : COL.unk;
        g.setLineDash([8, 6]);
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
        g.setLineDash([]);
        const eta = R.approach ? G.guns.approachEta(R, T.R.K.approach?.weapons ?? 9000) : null;
        g.fillStyle = known ? COL.foe : COL.unk;
        g.fillText(`${T.eta != null ? `weapons range in ${clockOf(T.eta)}` : T.range <= (this.contacts.K?.weapons ?? 9000) ? 'IN WEAPONS RANGE' : ''}${eta?.arrive != null ? ` · at its pass point in ${clockOf(eta.arrive)}` : ''} · ${T.doing}`, (a.x + b.x) / 2 + 6, (a.y + b.y) / 2 - 6);
      }
    }
  }

  selection() {
    if (!this.sel) return;
    const p = this.where(this.sel.id, _p);
    if (!p) return;
    const s = this.scr(p, {});
    if (!s.ok) return;
    const g = this.g;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.2;
    const r = 14;
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      g.beginPath();
      g.moveTo(s.x + dx * r, s.y + dy * (r - 5));
      g.lineTo(s.x + dx * r, s.y + dy * r);
      g.lineTo(s.x + dx * (r - 5), s.y + dy * r);
      g.stroke();
    }
    g.lineWidth = 1;
  }

  drawBar() {
    const html = `<b>SPACE</b> · the patch round the carrier${this.G.missions?.barText() ?? ''} · ${this.paceText()}${this.arm ? ` · <b class="arm">${esc(this.arm.verb.toUpperCase())}: ${this.arm.verb === 'move' ? 'click the plane' : this.arm.verb === 'attack' ? 'click a contact' : 'click one of ours'}</b> <kbd>Esc</kbd>` : ''}`;
    if (this.bar.innerHTML !== html) this.bar.innerHTML = html;
  }

  // --- the card ------------------------------------------------------------------------------------------------------

  drawCard() {
    const html = this.cardFor();
    if (html === this.cardHtml) return;
    this.cardHtml = html;
    this.card.innerHTML = html;
  }

  cardFor() {
    const F = this.fleet, s = this.sel;
    if (s?.kind === 'unit') {
      const u = F.unit(s.id);
      if (u) return u.kind === 'carrier' ? this.carrierCard(u) : this.groupCard(u);
    }
    if (s?.kind === 'foe') {
      const f = F.foe(s.id);
      if (f) return this.foeCard(f);
    }
    if (s?.kind === 'thing') {
      const h = this.G.missions?.thingCard(s.id.slice(2), this);
      if (h) return h;
    }
    return this.listCard();
  }

  head(name, sub, col) {
    return `<div class="m-head" style="--c:${col}"><div><b>${esc(name)}</b><div class="m-sub">${sub}</div></div><button data-do="close" title="Close (Esc)">×</button></div>`;
  }

  weaponsRow(u, states) {
    const now = this.fleet.weaponsOf(u);
    return `<div class="m-row"><span class="m-lbl">Weapons</span>${states.map((k) => `<button class="small${now === k ? ' primary' : ''}" data-do="weapons" data-state="${k}" title="${esc(WEAPONS_WHY[k])}">${WEAPONS[k]}</button>`).join('')}</div>`;
  }

  planRows(u) {
    const F = this.fleet;
    const P = this.planOf(u);
    const eta = P?.eta != null ? ` · there in ${clockOf(P.eta)}` : '';
    const legs = P ? `<div class="m-legs">${esc(legsOf(P))}</div>` : '';
    if (!u.plan.length) return `<div class="m-plan"><div class="m-lbl">Plan</div><div class="m-step">${esc(F.label(null, u))}</div></div>`;
    return `<div class="m-plan"><div class="m-lbl">Plan${eta}</div>${u.plan.map((st, i) => `<div class="m-step${i === 0 ? ' on' : ''}"><span>${i + 1}. ${esc(F.label(st, u))}</span><button class="small" data-do="drop" data-i="${i}" title="Drop this step${i === 0 ? ' (Delete)' : ''}">✕</button></div>`).join('')}${legs}</div>`;
  }

  carrierCard(u) {
    const F = this.fleet, cs = F.carrierState(), R = this.roster;
    const helm = R.list().find((e) => e.seat === 'helm');
    const you = this.possession.cur?.key;
    return `${this.head(u.name, `${Math.round(cs.v.length())} m/s · ${esc(F.status(u))}`, COL.carrier)}
      <div class="m-row"><button class="primary" data-do="arm" data-verb="move">Move <kbd>M</kbd></button><button data-do="now" data-move="hold">Hold here <kbd>H</kbd></button></div>
      ${this.weaponsRow(u, ['auto', 'hold', 'tight', 'free'])}
      ${this.planRows(u)}
      <div class="m-note">She moves only by a plan her helm flies: the helmsman turns her, burns, turns her over and brakes. Speeds are against where she started.</div>
      ${helm ? `<div class="m-crew"><div class="m-lbl">Her helm</div><div class="m-person"><span>${esc(helm.name ?? helm.job)}</span>${helm.key === you ? '<i>you</i>' : `<button class="small" data-do="into" data-key="${esc(helm.key)}">Go into them</button>`}</div></div>` : ''}`;
  }

  groupCard(u) {
    const F = this.fleet, you = this.possession.cur?.key;
    const canLaunch = u.crafts.some((c) => c.state === 'parked' && !c.real);
    const anyOut = u.crafts.some((c) => c.out);
    const rows = u.crafts.map((c) => {
      const stat = `${esc(F.whereOf(c))} · hull ${Math.round((c.hull / c.hullMax) * 100)}% · ${c.kind === 'fighter' ? `${c.ammo} rounds` : `${c.ammo} shells`} · fuel ${Math.round(c.prop * 100)}%`;
      if (u.kind === 'flight') {
        const key = `pilot:${c.id}`;
        return `<div class="m-person"><span><b>${esc(c.name)}</b> ${stat}</span>${key === you ? '<i>you</i>' : c.state === 'lost' ? '' : `<button class="small" data-do="into" data-key="${esc(key)}">Go into her pilot</button>`}</div>`;
      }
      return `<div class="m-person"><span>${stat}</span></div>`;
    }).join('');
    const crew = u.kind === 'cutter' ? F.crewOf(u).map((e) => `<div class="m-person"><span><b>${esc(e.name)}</b> ${esc(e.job)}</span><button class="small" data-do="cross" data-id="${esc(u.id)}" data-key="${esc(e.key)}" title="Her page loads: the airlock card">Go into them</button></div>`).join('') : '';
    return `${this.head(u.name, esc(F.status(u)), u.colour)}
      <div class="m-row">
        ${canLaunch ? '<button data-do="now" data-move="launch">Launch <kbd>L</kbd></button>' : ''}
        <button class="primary" data-do="arm" data-verb="move">Move <kbd>M</kbd></button>
        <button data-do="arm" data-verb="attack">Attack <kbd>K</kbd></button>
        <button data-do="arm" data-verb="escort">Escort <kbd>J</kbd></button>
        ${anyOut ? '<button data-do="now" data-move="recover">Recover <kbd>R</kbd></button>' : ''}
        <button data-do="now" data-move="hold">Hold <kbd>H</kbd></button>
      </div>
      ${this.weaponsRow(u, ['hold', 'tight', 'free'])}
      ${this.planRows(u)}
      <div class="m-crew"><div class="m-lbl">${u.kind === 'flight' ? 'Her fighters' : 'Her state'}</div>${rows}</div>
      ${crew ? `<div class="m-crew"><div class="m-lbl">Her crew${u.crafts[0].state === 'out' ? ' (her page starts her out here)' : ''}</div>${crew}</div>` : ''}
      <div class="m-note">Right click: move there, attack a contact, escort one of ours, or work a mission’s thing (salvage, survey, escort) · Shift: after the rest of her plan.</div>`;
  }

  foeCard(f) {
    const F = this.fleet, cs = F.carrierState(), T = this.contacts.track;
    const rel = _v.copy(f.v).sub(cs.v), closing = -rel.dot(_f.copy(f.p).sub(cs.p).normalize());
    const lines = [`${km(f.p.distanceTo(cs.p))} from the carrier`, `${closing >= 0 ? 'closing' : 'opening'} ${Math.round(Math.abs(closing))} m/s`, f.hull != null ? `hull ${Math.round(f.hull * 100)}%` : null];
    if (f.kind === 'raider' && T) lines.push(T.eta != null ? `weapons range in ${clockOf(T.eta)}` : T.inRange ? 'in weapons range' : null, T.doing);
    if (f.kind === 'bandit' && f.state) lines.push(f.state === 'escort' ? 'riding with the raider' : f.state);
    const groups = F.groups.filter((g) => g.crafts.some((c) => c.state !== 'lost'));
    return `${this.head(f.kind === 'raider' && T && !T.known ? 'UNK DRIVE' : f.name, esc(lines.filter(Boolean).join(' · ')), COL.foe)}
      <div class="m-row"><span class="m-lbl">Attack with</span>${groups.map((g) => `<button class="small" data-do="attackWith" data-id="${esc(g.id)}">${esc(g.short)}</button>`).join('')}</div>`;
  }

  listCard() {
    const F = this.fleet, rows = F.units().map((u, i) => `<div class="m-person" data-do="pick" data-kind="unit" data-id="${esc(u.id)}"><span><kbd>${i + 1}</kbd> <b>${esc(u.name)}</b> ${esc(F.status(u))}</span></div>`).join('');
    const foes = F.foes().filter((f) => f.id).map((f) => `<div class="m-person" data-do="pick" data-kind="foe" data-id="${esc(f.id)}"><span><b class="bad">${esc(f.kind === 'raider' && this.contacts.track && !this.contacts.track.known ? 'UNK DRIVE' : f.name)}</b> ${km(f.p.distanceTo(this.G.C.obj.position))}</span></div>`).join('');
    return `<div class="m-head" style="--c:${COL.carrier}"><div><b>Command</b><div class="m-sub">Pick a ship: click her, or 1 to ${F.units().length}</div></div></div>
      <div class="m-crew"><div class="m-lbl">Ours</div>${rows}</div>
      ${foes ? `<div class="m-crew"><div class="m-lbl">Contacts</div>${foes}</div>` : ''}
      ${this.G.missions?.listHtml() ?? ''}
      <div class="m-note">Drag: turn the view · right-drag or W A S D: pan · wheel: zoom · C: the carrier in the middle. The map opens paused: P runs it.</div>`;
  }
}

export { WARP };
