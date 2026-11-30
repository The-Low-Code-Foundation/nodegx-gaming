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
// Time on the map (design/PLAYABLE.md step 2): it runs when you open it, as Homeworld's does. Space (or P) is the
// tactical pause, shown by a band across the top (screen.mjs). Running, `,` and `.` step it through ×¼, ×½, ×1 and
// then the CIC's time compression (contacts.mjs `WARP`, held at ×1 while anything is in reach). Every order answers at
// once, paused or not: a ring where it was given, its plan drawn, the pilot's reply (screen.mjs `radio`), and QUEUED
// on the card while time is stopped.
//
// One camera, one world (design/PLAYABLE.md step 3, Homeworld): the map is the 3D scene itself, rendered from this
// map's camera (main.mjs `drawSpace`), with what Homeworld draws over it on a clear canvas: a ship close enough to see
// is her model and her name under it; further out (under `MODEL_PX` on screen) her icon and her name; her numbers when
// she is picked or under the mouse; a short trail behind each ship, a glow at a cheap ship's tail while her drive
// burns, brackets round the one picked, the scale bottom right. Range rings and bearings show only while an order is
// being given; the weapons range while a raid is about.
//
// The mouse: left click picks a ship (or, with an order chosen, its target); double-click (or F) eases the camera over
// to her and follows her; right click gives the ship picked the obvious order (a foe: attack it; one of ours: escort
// her; space: move there, at her own height); Ctrl (or ⌘) with either adds it after the rest of her plan. M is
// Homeworld's move disc: a ring round her at her level out to the cursor; hold Shift and move the mouse to lift the
// point above her or sink it below, let go and it stays. Drag to turn the view round (over or under her), right-drag
// to pan, the wheel to zoom from 30 m to 400 km, eased. Keys: 1 to 9 pick the carrier, the flights and the cutters;
// M move, K attack, J escort, L launch, R recover, H hold; F follows the picked one, C the carrier; Esc drops the
// order; W A S D pan. Tab goes on to the person you are in (main.mjs).
//
// Formations (design/PLAYABLE.md, "Formations"): a move given to two or more of ours picked together (not the carrier)
// forms them up, Homeworld style (fleet.mjs `formUp`): each to her slot round the point, facing the way they go, then
// as one at the slowest one's pace, and stopped there together. V picks the shape (a wedge, line abreast, a column);
// with the ships of one formation picked, it changes that formation's shape there and then. While a move is armed the
// slots are drawn at the point (`drawSlots`); while one of a formation is picked, its slots at its point. Ordered
// alone, a ship leaves her formation.
//
// Possession from the map: a flight's card lists her pilots and a cutter's her crew, each with "Go into them" (a
// fighter's pilot: into her cockpit here, possess.mjs; a cutter's crew: across to her page, fleet.mjs `crossTo`).
//
// It is a clear canvas and three cards over the view (`#c-map`, `#c-mapbar`, `#c-mapcard`, `#c-mapnow` the orders).
// It changes nothing but through fleet.mjs's verbs.

import * as THREE from 'three';
import { clockOf, legsOf } from './flightplan.mjs';
import { WEAPONS, WEAPONS_WHY, FORM_SHAPES, FORM_NAME, GUNS } from './fleet.mjs';
import { WARP } from './contacts.mjs';
import { KILN } from './kiln.mjs';
import { GAS } from './tankers.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const km = (d) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(d < 10000 ? 1 : 0)} km`);
const nice = (x) => {
  const p = 10 ** Math.floor(Math.log10(x)), k = x / p;
  return (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10) * p;
};
/** The keys that pick ours, in the order of `fleet.units()`: the carrier, the flights, the cutters, the frigates. */
const UNIT_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus'];
const UNIT_KEY_LABEL = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-'];
const COL = { ours: '#7dffb0', carrier: '#cfe8ff', foe: '#ff6a5a', unk: '#ffc24a', plan: '#7dd8ff', arm: '#ffd36a', grid: 'rgba(80, 140, 190, 0.28)', gridText: 'rgba(150, 190, 220, 0.55)', text: '#cfe8ff', muted: '#7d93a8' };
const PACES = [0.25, 0.5, 1];
const ZOOM = { min: 30, max: 4e5 }; // metres from the focus: a fighter's tail to the whole raid
const RADIUS = { raider: 45, bandit: 8, torpedo: 3, missile: 2, crucible: 93, cleaver: 30, spark: 4, clinker: 7 }; // their half lengths, metres (the last four the Kiln's, kiln.mjs)
const MODEL_PX = 9; // bigger than this on screen, a ship is her model; smaller, her icon and name
const TRAIL = { every: 0.5, n: 24 }; // a point of a ship's trail each half second of wall clock, two dozen kept
const MARK = { turn: 'T', burn: 'B', coast: 'C', flip: 'F', brake: '▼', jets: 'J', there: '●' };
const SPREAD = 400; // metres between the ships picked together, sent to one point (`spread`)
const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _ndc = new THREE.Vector3(), _v2 = new THREE.Vector3();

export class SpaceMap {
  /** `G` the game in hand; `ctx`: `fleet`, `contacts`, `possession`, `roster`, `input`. */
  constructor(G, { fleet, contacts, possession, roster, input }) {
    Object.assign(this, { G, fleet, contacts, possession, roster, input });
    this.canvas = document.getElementById('c-map');
    this.g = this.canvas.getContext('2d');
    this.bar = document.getElementById('c-mapbar');
    this.card = document.getElementById('c-mapcard');
    // The orders in force (top right, always on while the map is): each ship, what she's doing, what she's been told.
    this.orders = document.createElement('div');
    this.orders.id = 'c-mapnow';
    this.orders.hidden = true;
    this.card.parentNode.appendChild(this.orders);
    this.orders.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-do]');
      if (!b) return;
      e.preventDefault();
      this.act(b.dataset.do, b.dataset);
    });
    // The menu at the mouse (play-test, 30 November 2026: a right click on an enemy wants its choices where you
    // clicked, not on the card across the screen): what the ships picked can do to her, and how it would go.
    this.pop = document.createElement('div');
    this.pop.id = 'c-mappop';
    this.pop.hidden = true;
    this.card.parentNode.appendChild(this.pop);
    this.pop.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const b = e.target.closest('[data-do]');
      if (!b) return;
      e.preventDefault();
      this.act(b.dataset.do, b.dataset);
    });
    this.cam = new THREE.PerspectiveCamera(45, 1, 1, 1e8);
    this.ray = new THREE.Raycaster();
    this.yaw = 0.6;
    this.pitch = 0.9;
    this.dist = 12000;
    this.distGoal = this.dist; // the wheel sets this; the camera eases to it (Homeworld's smooth zoom)
    this.glide = 0; // seconds left of a focus's ease to a new ship
    this.center = new THREE.Vector3();
    this.trails = new Map(); // id → [points]: where each ship has been, a short line behind her
    this.trailT = 0;
    this.lift = { h: 0, on: false, y0: 0, h0: 0, foot: null }; // the move disc's height (Shift and the mouse)
    this.armAt = null; // where the armed move's click would send her (the disc's point, height and all)
    this.hover = null;
    this.follow = 'carrier'; // a unit id or foe id kept in the middle (null once you pan)
    this.on = false;
    this.pace = 1; // 0 paused; ¼, ½, 1 (and the CIC's compression above that)
    this.paceRun = 1; // what P runs it at
    this.sel = null; // { kind: 'unit' | 'foe', id }
    this.many = []; // more of ours picked with her (Shift and a box, or Shift-click): their unit ids; orders go to all
    this.shape = 'wedge'; // what a move of several forms them up in (V: `cycleShape`)
    this.box = null; // { x0, y0, x1, y1 }: the box being dragged out (screen pixels)
    this.backs = []; // where the view was before each focus, for B (`focusBack`)
    this.arm = null; // { verb, id }: an order waiting for its target
    this.pings = []; // { p, col, t0 }: a ring where each order was given (wall clock)
    this.mouse = { x: 0, y: 0, in: false };
    this.items = []; // what was drawn where, for picking
    this.plans = new Map(); // unit id → { P, t }: plans worked out, kept half a second
    this.cardT = 0;
    this.cardHtml = '';
    this.drag = null;
    this.hooks();
  }

  // --- in and out ----------------------------------------------------------------------------------------------------

  /** Opens the map. `pose` { pos, target } (world): the cutaway's camera as you zoomed out of her (main.mjs
   *  `outside`), so the view goes on from there, easing back onto her. */
  enter(pose = null) {
    this.on = true;
    this.cutOut();
    this.canvas.hidden = this.bar.hidden = this.card.hidden = this.orders.hidden = false;
    this.ordersHtml = '';
    // The map runs as you open it (it was paused, and orders seemed not to take): Space pauses.
    this.follow ??= 'carrier';
    if (pose) {
      const off = _v.copy(pose.pos).sub(pose.target), d = Math.max(1, off.length());
      this.center.copy(pose.target);
      this.dist = this.distGoal = d;
      this.pitch = Math.max(-1.45, Math.min(1.5, Math.asin(off.y / d)));
      this.yaw = Math.atan2(off.x, off.z);
      this.follow = 'carrier';
      this.glide = 0.8;
    } else if (this.follow) this.center.copy(this.where(this.follow) ?? this.G.C.obj.position);
    this.cardHtml = '';
    this.resize();
    this.draw(0);
  }

  exit() {
    this.on = false;
    this.arm = null;
    this.popClose();
    this.canvas.hidden = this.bar.hidden = this.card.hidden = this.orders.hidden = true;
  }

  /** Whether you are outside: on the map, or zoomed in on her with her cut open (the ship view). Outside, the map's
   *  pace holds, paused or slowed (design/COMMAND.md step 10: one outside view). */
  outside() {
    return this.on || this.G.mode?.() === 'cutaway';
  }

  /** The steps of simulation for `real` seconds of wall clock (main.mjs `frame`): none while paused, fewer slowed. */
  steps(real) {
    if (!this.outside()) return this.contacts.steps(real);
    if (this.pace <= 0) return [];
    if (this.pace < 1) return [real * this.pace];
    return this.contacts.steps(real);
  }

  /** The time line on the bar. */
  paceText() {
    if (this.pace <= 0) return '<b class="bad">PAUSED</b> <kbd>Space</kbd> run';
    const w = this.pace < 1 ? `×${this.pace === 0.25 ? '¼' : '½'}` : `×${this.contacts.warp}`;
    const why = this.contacts.why || (this.pace >= 1 && this.contacts.warp <= 1 ? this.contacts.hold() : null);
    return `<b>${w}</b> <kbd>,</kbd> <kbd>.</kbd> · <kbd>Space</kbd> pause${why ? ` · <i>held at ×1: ${esc(why)}</i>` : ''}`;
  }

  // --- keys and the mouse --------------------------------------------------------------------------------------------

  /** A key from main.mjs's `onAction` (true if it was the map's). The rest come through `hooks`' own listener. */
  key(code) {
    const k = UNIT_KEYS.indexOf(code);
    if (k >= 0 && this.arm?.verb === 'strikePart') return this.strikePart(k), true; // a strike's part, by its number
    if (k >= 0) {
      const u = this.fleet.units()[k];
      // A frigate's key again picks her fighter (rider.mjs), and again her: the fighter's key is hers with a dot.
      const r = u?.carries && this.sel?.kind === 'unit' && this.sel.id === u.id ? u.carries : u;
      if (r) this.select({ kind: 'unit', id: r.id }, true);
      return true;
    }
    if (code === 'Period' || code === 'Comma') return this.paceKey(code), true;
    if (code === 'KeyF' && this.sel) return this.focusOn(this.sel.id), true;
    if (code === 'KeyB') return this.focusBack(), true;
    if (code === 'KeyV') return this.cycleShape(), true;
    if (code === 'KeyM') return this.armVerb('move'), true;
    if (code === 'KeyK') return this.armVerb('attack'), true;
    if (code === 'KeyJ') return this.armVerb('escort'), true;
    if (code === 'KeyT') return this.armVerb('strike'), true;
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
    this.cardHtml = '';
  }

  togglePause() {
    if (this.pace > 0) (this.paceRun = this.pace), (this.pace = 0);
    else this.pace = this.paceRun || 1;
    this.cardHtml = '';
  }

  hooks() {
    const c = this.canvas;
    addEventListener('keydown', (e) => {
      if (!this.outside() || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.target?.closest?.('input, select, textarea')) return;
      // Zoomed in on her, cut open: only the pause is the map's (her other keys are the ship view's).
      if (!this.on && e.code !== 'KeyP' && e.code !== 'Space') return;
      if (e.code === 'KeyP' || e.code === 'Space') this.togglePause();
      else if (e.code === 'Escape') this.arm ? this.disarm() : this.select(null);
      else if (e.code === 'KeyR') this.now('recover');
      else if (e.code === 'KeyC') this.focusOn('carrier');
      else if (e.code === 'Delete' && this.sel?.kind === 'unit') for (const u of this.picked()) this.fleet.drop(u.id, 0);
      else return;
      e.preventDefault();
      this.cardHtml = '';
    });
    // The move disc's height (Homeworld): hold Shift and move the mouse up or down; let go and it stays.
    addEventListener('keydown', (e) => {
      if (!this.on || e.key !== 'Shift' || e.repeat || this.arm?.verb !== 'move' || !this.lift.foot) return;
      Object.assign(this.lift, { on: true, y0: this.mouse.y, h0: this.lift.h });
    });
    addEventListener('keyup', (e) => {
      if (e.key === 'Shift') this.lift.on = false;
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    // Double-click a ship, a contact or a thing: the camera eases over to her and keeps her in the middle.
    c.addEventListener('dblclick', (e) => {
      const r = c.getBoundingClientRect(), it = this.pick(e.clientX - r.left, e.clientY - r.top);
      if (it) this.focusOn(it.id);
    });
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture?.(e.pointerId);
      // Shift and a left drag, with no order waiting for its target: a box round the ships to pick (Homeworld's band
      // box; a plain left drag still turns the view, and Shift with a move armed is still the disc's height).
      const r = c.getBoundingClientRect();
      const box = e.button === 0 && e.shiftKey && !this.arm ? { x0: e.clientX - r.left, y0: e.clientY - r.top } : null;
      this.drag = { x: e.clientX, y: e.clientY, b: e.button, moved: 0, shift: e.shiftKey, box };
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
      if (d.box) return void (this.box = { x0: d.box.x0, y0: d.box.y0, x1: this.mouse.x, y1: this.mouse.y });
      if (d.b === 0) {
        this.yaw -= dx * 0.006;
        this.pitch = Math.max(-1.45, Math.min(1.5, this.pitch + dy * 0.005)); // under her as well as over (it's space)
      } else this.panBy(-dx, -dy);
    });
    c.addEventListener('pointerleave', () => (this.mouse.in = false));
    c.addEventListener('pointerup', (e) => {
      const d = this.drag;
      this.drag = null;
      const B = this.box;
      this.box = null;
      if (d?.box && B) return this.boxPick(B);
      if (!d || d.moved >= 5) return;
      const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      // "Then, after that": Ctrl (or ⌘) with any order; Shift too, but for a move, whose Shift is the disc's height.
      const then = e.ctrlKey || e.metaKey || (e.shiftKey && this.arm?.verb !== 'move');
      if (d.b === 0) this.click(x, y, then);
      else if (d.b === 2) this.rightClick(x, y, then);
    });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      // From a fighter's tail (30 m) to the whole raid (400 km), in steps that feel the same at every range.
      this.distGoal = Math.max(ZOOM.min, Math.min(ZOOM.max, this.distGoal * 1.2 ** Math.sign(e.deltaY)));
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

  /** The camera eases over to `id` (a unit, a foe, `m:` a mission's thing) and keeps her in the middle; close in to
   *  see her if the view is far out, as Homeworld's focus does. */
  focusOn(id, { remember = true } = {}) {
    const p = this.where(id);
    if (!p) return;
    if (remember) this.remember(id);
    this.follow = id;
    this.glide = 0.8;
    const r = this.radiusOf(id);
    this.distGoal = Math.max(ZOOM.min, Math.min(this.distGoal, r * 9), r * 4);
  }

  /** Notes where the view is before it goes to `id`: who it followed (or, panned free, its middle) and how far out. */
  remember(id) {
    if (id && id === this.follow) return;
    this.backs.push({ follow: this.follow, center: this.center.clone(), dist: this.distGoal });
    if (this.backs.length > 12) this.backs.shift();
  }

  /** B: back to where the view was before the last focus (design/PLAYABLE.md step 3), and again for the one before.
   *  A ship lost since is passed over for the place the view was. */
  focusBack() {
    const b = this.backs.pop();
    if (!b) return this.say('No focus to go back to.');
    this.glide = 0.8;
    this.distGoal = b.dist;
    if (b.follow && this.where(b.follow)) return void (this.follow = b.follow);
    this.follow = null;
    this.center.copy(b.center);
  }

  /** How big `id` is (metres, about her half length): for the focus, and whether she shows as her model or an icon. */
  radiusOf(id) {
    if (!id) return 20;
    if (id === 'carrier') return (this.G.C.L.length ?? 380) / 2;
    if (id.startsWith('m:')) return this.G.missions?.m?.thing?.(id.slice(2))?.radius ?? 25;
    const u = this.fleet.unit(id);
    if (u) return u.kind === 'frigate' ? 40 : u.kind === 'cutter' ? 22 : 9;
    const f = this.fleet.foe(id);
    return f ? RADIUS[f.kind] ?? 10 : 20;
  }

  /** The screen radius of a thing `r` metres across at `p`, in pixels. */
  px(p, r) {
    const d = Math.max(1, this.cam.position.distanceTo(p));
    return (r * this.H) / (2 * Math.tan(THREE.MathUtils.degToRad(this.cam.fov) / 2) * d);
  }

  /** The game's camera put where the map's is (main.mjs `drawSpace`): the 3D view is the map. */
  place(camera) {
    camera.position.copy(this.cam.position);
    camera.quaternion.copy(this.cam.quaternion);
    camera.up.set(0, 1, 0);
    if (camera.fov !== this.cam.fov || camera.near !== this.cam.near || camera.far !== this.cam.far) {
      camera.fov = this.cam.fov;
      camera.near = this.cam.near;
      camera.far = this.cam.far;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }

  // --- zoomed in on her, cut open (the ship view) -------------------------------------------------------------------

  /** Wheeled in close on a frigate (design/COMMAND.md step 10): as the carrier opens, she opens on her crew. Her decks
   *  are on her own page (fleet.mjs `crossToFrigate`), so it is her card that opens: picked, her crew unfolded, each
   *  with "Take control". Wheeled out, it is left as it is. */
  closeFrigate() {
    const u = this.follow ? this.fleet.unit(this.follow) : null;
    const close = u?.kind === 'frigate' && this.dist < this.radiusOf(u.id) * 2 * 1.15 ? u.id : null;
    if (close === this.closeOn) return;
    this.closeOn = close;
    if (!close) return;
    (this.folds ??= new Set()).add('Her crew');
    this.select({ kind: 'unit', id: close });
  }

  /** Each animation frame while she is cut open (main.mjs, design/COMMAND.md step 10): the map's camera kept on the
   *  game's, so a right click finds the plane under it; on the clear canvas (which lets the mouse through to the
   *  cutaway) only her plan and the rings where orders were given; the orders in force, top right, as on the map. */
  cutDraw(real, camera) {
    this.resize();
    if (!this.cutOn) {
      this.cutOn = true;
      this.canvas.hidden = this.orders.hidden = false;
      this.canvas.classList.add('thru');
      this.ordersHtml = '';
    }
    this.cam.position.copy(camera.position);
    this.cam.quaternion.copy(camera.quaternion);
    this.cam.fov = camera.fov;
    this.cam.near = camera.near;
    this.cam.far = camera.far;
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    this.dist = camera.position.distanceTo(this.G.C.obj.position);
    const g = this.g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.W, this.H);
    g.font = '11px ui-monospace, Menlo, monospace';
    g.textBaseline = 'alphabetic';
    this.items = [];
    this.said = [];
    const u = this.fleet.carrier, P = u && this.planOf(u);
    if (P) this.path(P, COL.plan, u, true);
    this.drawPings(this.G.C.obj.position.y);
    if ((this.cardT -= real || 0.016) <= 0) (this.cardT = 0.25), this.drawOrders();
  }

  /** Out of the cut-open view: the canvas and the orders put away (the map's `enter` shows them again). */
  cutOut() {
    if (!this.cutOn) return;
    this.cutOn = false;
    this.canvas.classList.remove('thru');
    if (!this.on) this.canvas.hidden = this.orders.hidden = true;
  }

  /** A right click at screen point (x, y) while she is cut open: she moves there, at her own height ("then" after the
   *  rest of her plan), as a right click on the map with her picked. */
  cutOrder(x, y, then) {
    const u = this.fleet.carrier;
    if (!u) return;
    const at = this.planeAt(x, y, new THREE.Vector3(), this.G.C.obj.position.y);
    if (at) this.send(u, { move: 'move', at }, then);
  }

  /** The time line for the cut-open view's own line at the top (cutaway seat): the pace, and the key. */
  paceShort() {
    if (this.pace <= 0) return 'PAUSED · Space run';
    return `${this.pace < 1 ? `×${this.pace === 0.25 ? '¼' : '½'}` : `×${this.contacts.warp}`} · Space pause · right-click to move her`;
  }

  // --- picking and giving orders -------------------------------------------------------------------------------------

  pick(x, y, { kinds = null, not = null, only = null } = {}) {
    // The nearest, by how far inside its own size on screen the point is (a big model is picked anywhere on her).
    // `only(it)`: a test it must pass (a strike's click takes only a ship with aim points, never the craft on her racks).
    let best = null, bd = 1;
    for (const it of this.items) {
      if (kinds && !kinds.includes(it.kind)) continue;
      if (not && it.id === not) continue;
      if (only && !only(it)) continue;
      if (it.kind === 'mark') continue; // drawn only (a claimed prize at her mooring)
      const d = Math.hypot(it.x - x, it.y - y) / Math.max(16, it.r ?? 0);
      if (d < bd) (bd = d), (best = it);
    }
    return best;
  }

  /** Where the plane through the carrier is under screen point (x, y), or null. */
  planeAt(x, y, out = new THREE.Vector3(), level = this.G.C.obj.position.y) {
    _ndc.set((x / this.W) * 2 - 1, -(y / this.H) * 2 + 1, 0.5);
    this.ray.setFromCamera(_ndc, this.cam);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -level);
    return this.ray.ray.intersectPlane(pl, out);
  }

  click(x, y, shift) {
    if (this.arm) return this.give(x, y, shift);
    const it = this.pick(x, y);
    const kind = it ? (it.kind === 'foe' ? 'foe' : it.kind === 'thing' ? 'thing' : 'unit') : null;
    // Shift (or Ctrl) and a click on one of ours: she joins the ships picked, or leaves them (Homeworld).
    if (shift && kind === 'unit') return this.toggle(it.id);
    this.select(it ? { kind, id: it.id } : null);
  }

  /** The ships picked, ours: the one whose card shows first, then the rest picked with her (`many`). */
  picked() {
    if (this.sel?.kind !== 'unit') return [];
    return [this.sel.id, ...this.many].map((id) => this.fleet.unit(id)).filter(Boolean);
  }

  /** One of ours into the ships picked, or out of them (Shift-click). */
  toggle(id) {
    if (this.sel?.kind !== 'unit') return this.select({ kind: 'unit', id });
    if (id === this.sel.id) {
      const [next, ...rest] = this.many;
      this.select(next ? { kind: 'unit', id: next } : null);
      this.many = rest;
    } else if (this.many.includes(id)) this.many = this.many.filter((x) => x !== id);
    else this.many.push(id);
    this.arm = null;
    this.cardHtml = '';
  }

  /** The box let go (Shift and a left drag): every ship of ours drawn inside it is picked, in the fleet's order. The
   *  carrier only if nothing else is in it, so a box round the fleet beside her does not send her with them. */
  boxPick({ x0, y0, x1, y1 }) {
    const [l, r, t, b] = [Math.min(x0, x1), Math.max(x0, x1), Math.min(y0, y1), Math.max(y0, y1)];
    const inside = new Set(this.items.filter((it) => it.kind !== 'foe' && it.kind !== 'thing' && it.kind !== 'mark' && it.x >= l && it.x <= r && it.y >= t && it.y <= b).map((it) => it.id));
    let ids = this.fleet.units().map((u) => u.id).filter((id) => inside.has(id));
    if (ids.length > 1) ids = ids.filter((id) => id !== 'carrier');
    this.select(ids.length ? { kind: 'unit', id: ids[0] } : null);
    this.many = ids.slice(1);
    if (ids.length > 1) this.say(`${ids.length} picked: their orders go to all of them.`);
  }

  /** Each ship picked given `stepFor(u, i, n)` (null: not hers to do), the reply said once for all of them. */
  orderAll(stepFor, then = false) {
    const us = this.picked(), done = [];
    us.forEach((u, i) => {
      const step = stepFor(u, i, us.length);
      if (step) done.push([u, step]);
    });
    done.forEach(([u, step], i) => this.send(u, step, then, i ? false : done.slice(1).map(([o]) => o)));
    return done.length;
  }

  /** Where ship `i` of `n` given a move to `at` goes: abreast across the screen, so they do not all make for one point
   *  (`SPREAD` metres apart, the line's middle on the point). */
  spread(at, i, n) {
    if (n < 2) return at.clone();
    return at.clone().add(_f.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar((i - (n - 1) / 2) * SPREAD));
  }

  /** A move for the ships picked. Two or more of ours but the carrier form up and go as one (fleet.mjs `formUp`), in
   *  the shape V picks; the carrier picked with them makes for the point herself, and they stop astern of her. One
   *  ship, or one with the carrier: each to her own point (`spread`). */
  moveAll(at, then = false) {
    const us = this.picked(), ships = us.filter((u) => u.kind !== 'carrier');
    const F = ships.length > 1 ? this.fleet.formUp(ships.map((u) => u.id), at, { shape: this.shapeFor(ships), dir: this.camFwd(), astern: ships.length < us.length }) : null;
    this.plans.delete('armform');
    if (!F) return this.orderAll((g, i, n) => ({ move: 'move', at: this.spread(at, i, n) }), then);
    return this.orderAll((g) => (g.kind === 'carrier' ? { move: 'move', at: at.clone() } : F.steps.get(g.id) ?? null), then);
  }

  /** The shape ships `us` would form up in: their formation's, if they are all of one, else V's. */
  shapeFor(us) {
    const f = this.fleet.formOf(us[0]);
    return f && us.every((u) => u.form === f.id) ? f.shape : this.shape;
  }

  /** The way the camera looks, level: a formation's facing when the way to its point is too short to tell. */
  camFwd() {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  /** V: the next shape for the ships picked. All of one formation: it changes shape now (fleet.mjs `reshape`);
   *  otherwise their next move together forms them up in it. */
  cycleShape() {
    const F = this.fleet, us = this.picked().filter((u) => u.kind !== 'carrier');
    const f = us.length > 1 ? F.formOf(us[0]) : null, one = !!f && us.every((u) => u.form === f.id);
    this.shape = FORM_SHAPES[(FORM_SHAPES.indexOf(one ? f.shape : this.shape) + 1) % FORM_SHAPES.length];
    this.cardHtml = '';
    this.plans.delete('armform');
    if (!one) return this.say(us.length > 1 ? `Moved together, they form up in ${FORM_NAME[this.shape]}.` : `Formation: ${FORM_NAME[this.shape]}. Pick two or more and move them.`);
    F.reshape(f.id, this.shape);
    for (const u of us) this.plans.delete(u.id);
    const lead = F.formMembers(f)[0] ?? us[0];
    const who = lead.kind === 'flight' && !lead.rider ? `${lead.short ?? lead.name} lead` : lead.name;
    if (this.G.screen) this.G.screen.radio(who, `Copy, re-forming in ${FORM_NAME[this.shape]}.`, lead.colour ?? COL.carrier);
    else this.say(`${lead.name}: re-forming in ${FORM_NAME[this.shape]}.`);
  }

  /** Right click: the obvious order for the ships picked, at what is under the cursor. */
  rightClick(x, y, shift) {
    const u = this.sel?.kind === 'unit' ? this.fleet.unit(this.sel.id) : null;
    if (!u) return;
    // An enemy under the mouse wins over the mission's ring drawn on her (the Ember Wife is both), so her menu opens.
    const it = this.pick(x, y, { kinds: ['foe'] }) ?? this.pick(x, y, { not: u.id });
    // A mission's thing (missions.mjs): salvage it, survey it, escort it, or go near it.
    if (it?.kind === 'thing') return this.orderAll((g) => this.G.missions?.orderFor(g, it.id.slice(2)) ?? null, shift);
    // An enemy, with bombers or a ship that can board picked: the menu at the mouse (`foeMenu`): strike which part,
    // attack, breach. Fighters alone attack at once, as before.
    if (it?.kind === 'foe' && this.foeMenu(x, y, it.id, shift)) return;
    // A Kiln ship adrift that a mission wants (missions.mjs `foeOrder`): the Shrike breaches her, a cutter docks.
    if (it?.kind === 'foe') return this.orderAll((g) => this.G.missions?.foeOrder?.(g, it.id) ?? (g.kind !== 'carrier' ? { move: 'attack', foe: it.id } : null), shift);
    if (it) return this.orderAll((g) => (g.kind !== 'carrier' && g.id !== it.id ? { move: 'escort', of: it.id } : null), shift);
    const at = this.planeAt(x, y, new THREE.Vector3(), this.where(u.id)?.y);
    if (at) this.moveAll(at, shift);
  }

  select(s, centre = false) {
    this.sel = s;
    this.many = [];
    this.arm = null;
    this.popClose();
    if (centre && s) this.remember(s.id), (this.follow = s.id);
    this.cardHtml = '';
  }

  /** An order that wants a target: wait for the click, paused. */
  armVerb(verb) {
    const u = this.sel?.kind === 'unit' ? this.fleet.unit(this.sel.id) : null;
    if (!u) return this.say('Pick one of ours first: click her, or 1 to 9.');
    if (u.kind === 'carrier' && verb !== 'move' && !this.many.length) return this.say('The carrier moves and holds: her fighters and cutters attack and escort.');
    if (verb === 'strike' && !this.picked().some((g) => g.bombers)) return this.say('A strike is for bombers: pick Gold, the Skuas.');
    this.arm = { verb, id: u.id }; // time runs on while you pick the target (Space pauses it)
    Object.assign(this.lift, { h: 0, on: false, foot: null });
    this.armAt = null;
    this.cardHtml = '';
  }

  disarm() {
    this.arm = null;
    this.cardHtml = '';
    this.popClose();
  }

  give(x, y, shift) {
    const a = this.arm, u = this.fleet.unit(a.id);
    if (!u) return this.disarm();
    if (a.verb === 'move') {
      const at = this.armAt?.clone() ?? this.planeAt(x, y);
      if (!at) return;
      this.moveAll(at, shift);
    } else if (a.verb === 'attack') {
      const it = this.pick(x, y, { kinds: ['foe'] });
      if (!it) return this.say('Click a contact to attack.');
      this.orderAll((g) => (g.kind !== 'carrier' ? { move: 'attack', foe: it.id } : null), shift);
    } else if (a.verb === 'strike') {
      // The ship first, then which part of her (her card lists them, or 1 to n): `strikePart`.
      // Only a ship with aim points: a click on her when her racked craft or her escorts sit over her takes her.
      const it = this.pick(x, y, { kinds: ['foe'], only: (o) => !!this.partsOf(o.id) });
      if (!it) return this.say(this.pick(x, y, { kinds: ['foe'] }) ? 'No aim points on that one: a Mattock needs a ship (the Ember Wife, a Cleaver).' : 'Click the ship to strike.');
      this.foeMenu(x, y, it.id, shift, { strike: true });
      return;
    } else if (a.verb === 'strikePart') {
      // Another ship clicked: her parts instead. Anywhere else: the strike is called off.
      const it = this.pick(x, y, { kinds: ['foe'], only: (o) => !!this.partsOf(o.id) });
      if (it) return void this.foeMenu(x, y, it.id, a.shift, { strike: true });
      return this.disarm();
    }
    else if (a.verb === 'escort') {
      const it = this.pick(x, y, { kinds: ['carrier', 'flight', 'cutter', 'frigate'], not: u.id });
      if (!it) return this.say('Click one of ours to escort.');
      this.orderAll((g) => (g.kind !== 'carrier' && g.id !== it.id ? { move: 'escort', of: it.id } : null), shift);
    }
    if (!shift) this.disarm();
  }

  /** The aim points on foe `id` (src/core/aims.mjs), or null. */
  partsOf(id) {
    return this.G.guns?.aimFoes?.().find((x) => x.key === id)?.aims.points ?? null;
  }

  /** The strike's part (`i` its number from 0, or its id): the order to the bombers picked. */
  strikePart(i) {
    const a = this.arm, parts = a && this.partsOf(a.foe);
    const p = parts && (typeof i === 'number' ? parts[i] : parts.find((x) => x.id === i));
    if (!p) return;
    if (p.out) return this.say(`Her ${p.name.toLowerCase()} is out already.`);
    this.orderAll((g) => (g.bombers ? { move: 'strike', foe: a.foe, part: p.id } : null), a.shift);
    this.disarm();
  }

  // --- the menu at the mouse -----------------------------------------------------------------------------------------

  /** The menu for enemy `foeId`, at screen point (x, y): with bombers picked, her parts to strike (a strike armed, so
   *  1 to n pick one too); with the Shrike or a cutter picked and her a mission's Kiln ship, the breach (or why not
   *  yet); and Attack. Over it, how it would go (`assess`). With `strike` (a strike armed and her clicked), the parts
   *  even if nothing else would show. False (and nothing shown) when the ships picked have only Attack. */
  foeMenu(x, y, foeId, shift = false, { strike = false } = {}) {
    const F = this.fleet, f = F.foes().find((o) => o.id === foeId);
    const us = this.picked().filter((g) => g.kind !== 'carrier');
    if (!f || !us.length) return false;
    const bombers = us.filter((g) => g.bombers), parts = bombers.length ? this.partsOf(f.id) : null;
    const M = this.G.missions, T = f.kiln ? M?.thingOfUnit?.(f.id) : null;
    const boarders = T ? us.filter((g) => g.kind === 'frigate' || g.kind === 'cutter') : [];
    if (!strike && !parts && !boarders.length) return false;
    this.popShift = shift;
    this.popFoe = f.id;
    const rows = [`<div class="p-head" style="--c:${COL.foe}"><b>${esc(f.name)}</b><span>${esc(typeof f.state === 'string' ? f.state : f.kind)}</span><button data-do="popClose" title="Close (Esc)">×</button></div>`];
    rows.push(this.assessHtml(us, { foe: f.id }));
    if (parts) {
      this.arm = { verb: 'strikePart', id: bombers[0].id, foe: f.id, shift };
      this.cardHtml = '';
      const need = (p) => `${p.hits ?? 1} Mattock${(p.hits ?? 1) > 1 ? 's' : ''}`;
      rows.push(`<div class="p-lbl">Strike her with ${esc(bombers.map((g) => g.short).join(', '))}: which part?</div><div class="p-row">${parts.map((p, i) => `<button class="small"${p.out ? ' disabled' : ''} data-do="strikePart" data-part="${esc(p.id)}" title="${esc(`${p.name}: ${need(p)} to put it out${p.out ? ' (out)' : p.got ? `, ${p.got} on it` : ''}`)}">${esc(p.name)} <kbd>${UNIT_KEY_LABEL[i] ?? ''}</kbd></button>`).join('')}</div>`);
      const drive = parts.find((p) => p.does === 'drive');
      if (drive && !drive.out) rows.push(`<div class="p-note">Her drive out, she is adrift: a prize to board.</div>`);
    }
    if (boarders.length) {
      const st = M.m?.s.things[T.id], adrift = f.ref?.state === 'adrift' || st?.ks === 'adrift';
      for (const g of boarders) {
        const breach = g.kind === 'frigate' && !!g.berth?.P?.L?.collar && M.m?.s.collar !== 'wrecked';
        if (g.kind === 'frigate' && !breach) continue;
        const how = breach ? 'Breach her' : 'Board her';
        if (adrift) rows.push(`<div class="p-row"><button class="small primary" data-do="popBoard" data-id="${esc(g.id)}" title="${breach ? 'Her collar to the hull under 4 m/s: twelve marines go in' : 'Docked alongside: her crew of three go across'}">${how} with the ${esc(g.short ?? g.name)}</button></div>`);
        else rows.push(`<div class="p-row"><button class="small" data-do="popBoard" data-id="${esc(g.id)}" title="She keeps on her aft quarter, guns as her weapons state says, and goes in the moment her drive is out">${esc(g.short ?? g.name)}: stay on her, ${breach ? 'breach' : 'board'} once she is adrift</button></div><div class="p-note">${f.ref?.state === 'moored' ? 'She is moored, her drive whole' : 'Her drive is whole'}: ${breach ? 'a breach' : 'boarding'} wants her adrift.${bombers.length ? ' Strike her drive (above).' : ' Gold\'s Mattocks on her drive (Strike) stop her.'}</div>`);
      }
    }
    rows.push(`<div class="p-row"><button class="small" data-do="popAttack" title="Guns on her, as the weapons state allows">Attack with ${us.length > 1 ? `all ${us.length}` : `the ${esc(us[0].short ?? us[0].name)}`}</button></div>`);
    this.popAt(x, y, rows.join(''));
    return true;
  }

  /** Shows the menu beside screen point (x, y), on whichever side has room. */
  popAt(x, y, html) {
    const P = this.pop;
    P.innerHTML = html;
    P.hidden = false;
    const w = P.offsetWidth, h = P.offsetHeight;
    P.style.left = `${Math.max(8, x + 16 + w > this.W - 8 ? x - 16 - w : x + 16)}px`;
    P.style.top = `${Math.max(8, Math.min(this.H - h - 8, y - 20))}px`;
  }

  popClose() {
    if (!this.pop || this.pop.hidden) return;
    this.pop.hidden = true;
    this.pop.innerHTML = '';
    this.popFoe = null;
  }

  // --- how an order would go -----------------------------------------------------------------------------------------

  /** How sending `us` (our groups) to `to` ({ foe } an enemy's id, or { at } a world point) would go: how far from
   *  home, when they get there, how long the fighters' gas lasts there and whether a tanker is with them, and the odds
   *  against what is there (play-test, 30 November 2026: plan like a space RTS, not blind). A list of { t, tone }:
   *  tone 'good', 'warn', 'bad' or null. Rough by design: a planning aid, not the fight's own sums. */
  assess(us, { foe = null, at = null } = {}) {
    const F = this.fleet, G = this.G, out = [];
    const f = foe ? F.foes().find((o) => o.id === foe) : null;
    const P = f ? f.p : at;
    if (!P || !us.length) return out;
    const home = G.C.obj.position, far = P.distanceTo(home);
    // When they get there: the slowest of them.
    let eta = 0;
    for (const u of us) {
      const pl = this.planOf(u, P);
      if (pl?.eta != null) eta = Math.max(eta, pl.eta);
    }
    out.push({ t: `${km(far)} from the carrier${eta ? ` · there in ${clockOf(eta)}` : ''}`, tone: null });
    // The fighters' gas: the drive's propellant moves them, the jets' gas fights (tankers.mjs `GAS`).
    const FL = G.L.fighter?.flight, tank = FL?.tank?.rcs ?? 3600, bingo = FL?.bingo ?? 0.33;
    const flights = us.filter((u) => u.kind === 'flight');
    if (flights.length) {
      const leg = (eta || far / 400) * GAS.cruise + 40 * GAS.turn; // one way: coasting, and the turn and the flip
      let worst = Infinity, who = null;
      for (const u of flights) {
        const cs = u.crafts.filter((c) => c.state !== 'lost');
        if (!cs.length) continue;
        const gas = Math.min(...cs.map((c) => c.gas ?? 1)) * tank;
        const fight = (gas - bingo * tank - leg) / GAS.fight;
        if (fight < worst) (worst = fight), (who = u);
      }
      const tk = F.groups.filter((t) => t.kind === 'tanker' && t.crafts.some((c) => c.state !== 'lost'));
      const withThem = tk.find((t) => t.plan.some((s) => s.move === 'escort' && us.some((u) => u.id === s.of)));
      const nearBy = !withThem && tk.find((t) => t.crafts.some((c) => c.out && c.pos(_v2).distanceTo(P) < (G.L.fighter?.rescue?.map?.reach ?? 15000)));
      if (who && worst < Infinity) {
        const mins = Math.max(0, worst / 60);
        const tone = mins < 2 ? 'bad' : mins < 5 && !withThem ? 'warn' : 'good';
        out.push({ t: `${who.short}: gas for ${mins < 1 ? 'under a minute' : `about ${Math.round(mins)} min`} of fighting there before bingo`, tone });
      }
      if (withThem) out.push({ t: `${withThem.short ?? withThem.name} is with them: at bingo they refuel out there`, tone: 'good' });
      else if (nearBy) out.push({ t: `${nearBy.short ?? nearBy.name} is out within reach: at bingo they go to her hose`, tone: 'good' });
      else out.push({ t: `No tanker with them: at bingo they turn for home, ${km(far)}. Pick a tanker and Escort (J) them`, tone: 'warn' });
    }
    // The odds: their guns and hulls against what is about her (or the point), Lanchester's way (fighting strength as
    // the sum of hulls times the sum of guns), the craft on a Kiln carrier's racks counted in: they launch.
    const ours = { hull: 0, dps: 0 }, theirs = { hull: 0, dps: 0 }, names = new Map();
    for (const u of us) for (const c of u.crafts) {
      if (c.state === 'lost') continue;
      const gun = GUNS[c.bomber ? 'skua' : c.kind] ?? (c.kind === 'tanker' ? null : GUNS.cutter);
      ours.hull += c.hull ?? c.hullMax ?? 0;
      if (gun) ours.dps += gun.rate * gun.dmg * gun.base * (c.kind === 'frigate' ? c.turrets ?? 1 : 1);
    }
    const R = 8000;
    let racked = 0;
    for (const o of F.foes()) {
      if (!o.id || !F.hostile(o) || o.p.distanceTo(P) > R) continue;
      const s = this.foeStrength(o);
      theirs.hull += s.hull;
      theirs.dps += s.dps;
      const k = o.kind === 'crucible' ? 'carrier' : o.kind;
      names.set(k, (names.get(k) ?? 0) + 1);
      if (o.kind === 'crucible') for (const r of o.ref.racks ?? []) if (r.craft && r.kind) {
        const K = KILN[r.kind];
        theirs.hull += K?.hull ?? 0;
        theirs.dps += r.kind === 'spark' ? K.gun.rate * K.gun.dmg * K.gun.base : 8;
        racked++;
      }
    }
    if (theirs.hull > 0) {
      const odds = (ours.hull * ours.dps) / Math.max(1, theirs.hull * theirs.dps);
      const what = [...names].map(([k, n]) => `${n} ${k}${n > 1 ? 's' : ''}`).join(', ') + (racked ? `, ${racked} more on her racks` : '');
      const word = odds >= 2 ? 'in our favour' : odds >= 0.7 ? 'about even' : `against us, about 1 to ${Math.round(1 / odds)}`;
      out.push({ t: `Within ${km(R)} of ${f ? 'her' : 'there'}: ${what}. Odds ${word}`, tone: odds >= 2 ? 'good' : odds >= 0.7 ? 'warn' : 'bad' });
      if (us.some((u) => u.bombers) && f && this.partsOf(f.id)) out.push({ t: `Mattocks on the rails: ${us.filter((u) => u.bombers).reduce((a, u) => a + u.crafts.reduce((b, c) => b + F.railsLeft(c), 0), 0)} · her point defence takes some: send them together`, tone: null });
    } else if (f || at) out.push({ t: `Nothing hostile within ${km(R)} of ${f ? 'her' : 'there'} now`, tone: 'good' });
    return out;
  }

  /** A foe's hull and guns (damage a second, roughly), for `assess`. */
  foeStrength(o) {
    const u = o.ref;
    if (o.kiln) {
      const K = KILN[o.kind], g = K?.gun, pd = K?.pdc;
      let dps = 0;
      if (g) dps += g.every > 2 ? (g.dmg * g.base) / g.every : (g.rate ?? 1) * g.dmg * g.base;
      if (pd) dps += pd.rate * pd.dmg * pd.base;
      if (o.kind === 'clinker') dps += 8; // her torpedoes, spread over a sortie
      return { hull: u.hull ?? K?.hull ?? 0, dps };
    }
    const gun = GUNS[o.kind];
    return { hull: u?.hull ?? 0, dps: gun ? gun.rate * gun.dmg * gun.base : 0 };
  }

  /** `assess` as rows for a menu or card. */
  assessHtml(us, to) {
    const L = this.assess(us, to);
    return L.length ? `<div class="p-assess">${L.map((l) => `<div class="${l.tone ?? ''}">${esc(l.t)}</div>`).join('')}</div>` : '';
  }

  /** The part chooser on a bomber's card while a strike waits for its part. */
  strikeRow(u) {
    const a = this.arm;
    if (a?.verb !== 'strikePart' || a.id !== u.id) return '';
    const parts = this.partsOf(a.foe) ?? [];
    return `<div class="m-row"><span class="m-lbl">Strike her</span>${parts.map((p, i) => `<button class="small"${p.out ? ' disabled' : ''} data-do="strikePart" data-part="${esc(p.id)}" title="${esc(`${p.name}: ${p.hits ?? 1} hit${(p.hits ?? 1) > 1 ? 's' : ''} to put it out${p.out ? ' (out)' : p.got ? `, ${p.got} on it` : ''}`)}">${esc(p.name)} <kbd>${UNIT_KEY_LABEL[i] ?? ''}</kbd></button>`).join('')}</div>`;
  }

  /** An order with no target, now (launch, recover, hold), for the ships picked. */
  now(move) {
    const u = this.sel?.kind === 'unit' ? this.fleet.unit(this.sel.id) : null;
    if (!u) return this.say('Pick one of ours first: click her, or 1 to 9.');
    const n = this.orderAll((g) => (g.kind !== 'carrier' || move === 'hold' ? { move } : null));
    if (!n) this.say('Launch and recover are her fighters’ and cutters’ orders: pick a flight or a cutter.');
  }

  /** One ship's order. `others`: the rest given it with her (`orderAll`), named in her reply, which is the only one;
   *  false for one of those rest (her ring is drawn, her reply is the first's). */
  send(u, step, then = false, others = null) {
    this.fleet.order(u.id, step, { then });
    this.plans.delete(u.id);
    this.cardHtml = '';
    // The answer, at once and whether or not time runs: a ring where the order points, and the reply.
    const at = step.at ?? (step.foe ? this.where(step.foe) : step.of ? this.where(step.of) : step.thing ? this.where(`m:${step.thing}`) : null) ?? this.where(u.id);
    if (at) this.pings.push({ p: at.clone(), col: u.colour ?? COL.carrier, t0: performance.now() });
    const P = then ? null : this.planOf(u);
    const f = step.form ? this.fleet.forms.get(step.form) : null, slow = f ? this.fleet.unit(f.pace) : null;
    const eta = P?.eta != null ? `, there in ${clockOf(P.eta)}${f && f.phase === 'form' ? ' once formed up' : ''}` : '';
    const pace = slow && slow !== u ? `, at ${slow.kind === 'frigate' ? `the ${slow.name}` : slow.short ?? slow.name}'s pace` : '';
    const who = u.kind === 'carrier' ? 'Helm' : u.kind === 'flight' && !u.rider ? `${u.short ?? u.name} lead` : u.name;
    if (others === false) return; // given with the first, who answers for them all
    const along = others?.length ? ` With ${others.map((o) => (o.kind === 'carrier' ? 'the carrier' : o.short ?? o.name)).join(', ')}.` : '';
    const words = `${then ? 'After that, ' : 'Copy, '}${this.fleet.label(step, u)}${eta}${pace}.${along}${this.pace <= 0 ? ' Queued: we go when you run time.' : ''}`;
    if (this.G.screen) this.G.screen.radio(who, words, u.colour ?? COL.carrier);
    else this.say(`${u.name}: ${words}`);
  }

  say(t) {
    this.G.say?.(t);
  }

  /** A button on the card. */
  act(what, d) {
    const F = this.fleet, u = this.sel?.kind === 'unit' ? F.unit(this.sel.id) : null;
    if (what === 'arm') return this.armVerb(d.verb);
    if (what === 'now') return this.now(d.move);
    if (what === 'weapons' && u) return this.picked().forEach((g) => F.setWeapons(g.id, d.state)), (this.cardHtml = '');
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
    if (what === 'rider') {
      // A frigate's fighter (rider.mjs): launched from her card, then picked, so the next order is hers.
      const r = F.unit(d.id);
      if (r) this.select({ kind: 'unit', id: r.id }, true), this.send(r, { move: 'launch' });
      return;
    }
    if (what === 'strikePart') return this.strikePart(d.part);
    if (what === 'popClose') return this.disarm();
    if (what === 'popAttack' && this.popFoe) {
      const foe = this.popFoe;
      this.orderAll((g) => (g.kind !== 'carrier' ? { move: 'attack', foe } : null), this.popShift);
      return this.disarm();
    }
    if (what === 'popBoard' && this.popFoe) {
      const g = F.unit(d.id), step = g ? this.G.missions?.foeOrder?.(g, this.popFoe) : null;
      if (step) this.send(g, step);
      return this.disarm();
    }
    if (what === 'strikeWith') {
      const g = F.unit(d.id), foe = this.sel?.kind === 'foe' ? this.sel.id : null;
      if (g && foe) this.select({ kind: 'unit', id: g.id }, true), (this.arm = { verb: 'strikePart', id: g.id, foe }), (this.cardHtml = '');
      return;
    }
    if (what === 'attackWith') {
      const g = F.unit(d.id);
      if (g && this.sel?.kind === 'foe') this.send(g, { move: 'attack', foe: this.sel.id });
      return;
    }
    // A Kiln ship (missions.mjs `kilnRows`): board her with the Shrike or a cutter; once taken, claim or scuttle her.
    if (what === 'boardWith') {
      const g = F.unit(d.id), T = this.sel?.kind === 'foe' ? this.G.missions?.thingOfUnit(this.sel.id) : null;
      const step = g && T ? this.G.missions.kilnOrder(g, T.id) : null;
      if (step) this.send(g, step);
      return;
    }
    if (what === 'kilnPrize' || what === 'kilnDebrief' || what === 'kilnFight') {
      const M = this.G.missions, T = this.sel?.kind === 'foe' ? M?.thingOfUnit(this.sel.id) : null;
      if (!T) return;
      if (what === 'kilnFight') return M.kilnFight(T.id);
      if (what === 'kilnPrize') M.decidePrize(T.id, d.how);
      else M.debriefCard(M.m.s.things[T.id].debrief);
      this.cardHtml = '';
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
    if (u && u.kind !== 'carrier') {
      const c = u.lead ?? u.crafts.find((x) => x.state !== 'lost');
      return c ? c.mid(out) : null;
    }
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
    // In formation under way: the formation's path, out at her slot.
    const fm = !to && u.step?.form && u.form === u.step.form ? F.forms.get(u.step.form) : null;
    if (fm && fm.phase !== 'there') return this.formPlanOf(u, fm);
    const lead = u.lead;
    const step = to ? { move: 'move', at: to } : u.step;
    if (!step || !['move', 'attack', 'escort', 'recover', 'salvage', 'refuel', 'strike'].includes(step.move)) return null;
    let T = null, vT = new THREE.Vector3();
    if (step.move === 'move') T = step.at.clone();
    else if (step.move === 'attack' || step.move === 'strike') {
      const f = F.foe(step.foe);
      if (!f) return null;
      // An attack is a chase, flown afresh every step against where she is now (tactics.mjs `chase`, `dogfight`), not
      // a move to where she was: no flip and stop to draw, only the line to her as it stands.
      if (!to) {
        const p0 = lead?.s?.p ?? F.posOfUnit(u.id);
        if (!p0) return null;
        const d = p0.distanceTo(f.p), rel = lead?.s ? _v.copy(lead.s.v).sub(f.v).dot(_v2.copy(f.p).sub(p0).normalize()) : 0;
        return { pts: [p0.clone(), f.p.clone()], marks: [], legs: {}, eta: rel > 1 ? d / rel : null, end: f.p.clone(), T: f.p.clone(), chase: true };
      }
      T = f.p.clone();
      vT.copy(f.v);
    } else if (step.move === 'escort' || step.move === 'refuel') {
      T = F.posOfUnit(step.of);
      if (!T) return null;
      if (step.move === 'escort') T.add(step.off ?? _v.set(0, 0, 0));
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
    const from = lead?.s ? { ...lead.s, p: lead.s.p.clone(), v: lead.s.v.clone(), nose: lead.s.nose.clone(), ph: lead.s.ph === 'there' || u.wp ? 'plan' : lead.s.ph } : null; // (going round the carrier: from a fresh start)
    const s = from ?? { p: F.posOfUnit(u.id) ?? this.G.C.obj.position.clone(), v: this.G.body.vel.clone(), nose: new THREE.Vector3(u.crafts[0]?.outward ?? -1, 0, 0).applyQuaternion(this.G.C.obj.quaternion), w: 0, ph: 'plan', t: 0 };
    const P = u.mover.predict(s, T, vT, { dt: u.kind === 'flight' ? 0.5 : 1, max: 3600, every: u.kind === 'flight' ? 4 : 2 });
    this.plans.set(key, { P, t: performance.now(), at: (to ?? T).clone() });
    return P;
  }

  /** A ship's plan in formation: the formation's path (its guide's, worked out once for all of them, fleet.mjs
   *  `formPlan`), moved out to her slot. */
  formPlanOf(u, f) {
    const now = performance.now(), k = this.plans.get(u.id);
    if (k?.form === f.id && now - k.t < 500) return k.P;
    let g = this.plans.get(`form:${f.id}`);
    if (!g || now - g.t >= 500) this.plans.set(`form:${f.id}`, (g = { P: this.fleet.formPlan(f), t: now }));
    const off = this.fleet.slotOff(f, u.id, new THREE.Vector3()), P0 = g.P;
    const P = { ...P0, pts: P0.pts.map((p) => p.clone().add(off)), marks: P0.marks.map((m) => ({ ...m, p: m.p.clone().add(off) })), end: P0.end.clone().add(off) };
    this.plans.set(u.id, { P, t: now, form: f.id, at: P.end });
    return P;
  }

  /** The formation a move to `at` would make of the ships picked (two or more of ours but the carrier), not yet in
   *  force, and its path: worked out again when the point moves on screen or the shape changes. */
  formPreview(at) {
    const all = this.picked(), ships = all.filter((u) => u.kind !== 'carrier');
    if (ships.length < 2) return null;
    const k = this.plans.get('armform');
    const shape = this.shapeFor(ships);
    if (k && k.shape === shape && k.n === ships.length && performance.now() - k.t < 500 && k.at.distanceTo(at) < this.dist * 0.004) return k.fp;
    const f = this.fleet.makeForm(ships.map((u) => u.id), at, { shape, dir: this.camFwd(), astern: ships.length < all.length });
    const fp = f && { f, P: this.fleet.formPlan(f) };
    this.plans.set('armform', { fp, t: performance.now(), at: at.clone(), shape, n: ships.length });
    return fp;
  }

  // --- drawing -------------------------------------------------------------------------------------------------------

  /** Each animation frame (main.mjs), whether or not time runs: the camera, the overlay over the 3D view (main.mjs
   *  `drawSpace` renders the world from this camera) and, now and then, the card. */
  draw(real) {
    if (!this.on) return;
    const { G } = this, g = this.g;
    this.resize();
    // W A S D pan, at the zoom's pace.
    const k = this.input.keys, px = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), pz = (k.has('KeyS') ? 1 : 0) - (k.has('KeyW') ? 1 : 0);
    if (px || pz) this.panBy(px * real * this.H * 0.9, pz * real * this.H * 0.9);
    // The zoom eases to where the wheel set it, and a new focus glides over before it locks on.
    const ease = real > 0 ? 1 - Math.exp(-real * 7) : 1;
    this.dist *= (this.distGoal / this.dist) ** ease;
    if (this.follow) {
      const p = this.where(this.follow, _w);
      if (p) this.center.lerp(p, this.glide > 0 ? 1 - Math.exp(-real * 5) : 1);
      else this.follow = null;
      this.glide = Math.max(0, this.glide - real);
    }
    this.closeFrigate();
    const C0 = G.C.obj.position, planeY = C0.y;
    this.cam.fov = 50;
    this.cam.near = Math.max(0.2, this.dist / 2000);
    this.cam.far = Math.max(2e5, this.dist * 400);
    this.cam.updateProjectionMatrix();
    this.cam.position.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)).multiplyScalar(this.dist).add(this.center);
    this.cam.lookAt(this.center);
    this.cam.updateMatrixWorld();

    // The overlay: clear, so the world shows through.
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.W, this.H);
    g.font = '11px ui-monospace, Menlo, monospace';
    g.textBaseline = 'alphabetic';
    this.items = [];
    this.said = []; // the names drawn this frame, so the next one does not land on them
    // Range rings and bearings only while an order is being given (Homeworld's grid shows when you move a ship).
    if (this.arm) this.grid(C0, planeY);
    else this.weaponsRing(C0, planeY);

    const F = this.fleet, foes = F.foes(), running = this.pace > 0;
    this.sampleTrails(real, running, foes);
    this.drawTrails();
    this.drawFight(); // the cheap fight (skirmish.mjs): where its tracers and blasts are too small to see from here
    // The raid's track: where it has been, the line it is flying in on, its time to weapons range.
    this.raid(foes, planeY);
    // Plans, under the ships: the one picked bright, the rest faint.
    for (const u of F.units()) {
      const P = this.planOf(u);
      const on = this.sel?.id === u.id || this.many.includes(u.id);
      const fm = F.formOf(u), words = on && (!fm || fm.phase === 'there' || F.formMembers(fm)[0] === u); // a formation's times once
      if (P) this.path(P, on ? COL.plan : 'rgba(125, 216, 255, 0.28)', u, words);
    }
    // A formation under way with one of hers picked: its slots at its point.
    for (const f of F.forms.values()) if (f.phase !== 'there' && f.members.some((id) => id === this.sel?.id || this.many.includes(id))) this.drawSlots(f, 0.55);
    // An order waiting for its target: the move disc, or the words under the cursor.
    this.armAt = null;
    if (this.arm && this.mouse.in) this.armPreview();
    // Where a frigate would lie alongside her (the layout's `moorings`), when near enough to read.
    this.moorings();
    // The mission's things (missions.mjs): the rocks, wrecks, crates and ships of this patch of space.
    G.missions?.mapDraw(this, planeY);
    // Ours.
    const cs = F.carrierState();
    this.blip(cs.p, planeY, { kind: 'carrier', id: 'carrier', col: COL.carrier, size: 9, shape: 'carrier', label: F.carrier.name.toUpperCase(), sub: `${Math.round(cs.v.length())} m/s`, nose: cs.nose, r: this.radiusOf('carrier') });
    for (const u of F.groups) {
      const out = u.crafts.filter((c) => c.out || c.state === 'launch' || c.state === 'landing');
      if (!out.length) continue;
      const lead = u.lead ?? out[0];
      const p = lead.mid(_p).clone();
      const r = u.kind === 'frigate' ? 40 : u.kind === 'cutter' ? 22 : 9;
      for (const c of out) {
        if (c !== lead && this.px(c.pos(_f), r) < MODEL_PX) this.dot(c.pos(_f), u.colour, 2.2);
        this.glow(c, u.colour, r);
      }
      const hull = out.reduce((a, c) => a + c.hull / c.hullMax, 0) / out.length;
      const rel = _v.copy(lead.real ? G.fighter.body.vel : lead.s?.v ?? cs.v).sub(cs.v);
      this.blip(p, planeY, { kind: u.kind, id: u.id, col: u.bingo ? COL.arm : u.colour, size: u.kind === 'frigate' ? 8 : u.kind === 'cutter' ? 6 : 5, shape: u.kind === 'flight' ? 'tri' : 'diamond', label: `${u.short}${u.kind === 'flight' && !u.rider ? ` ×${out.length}` : ''}${u.bombers ? ` · ${out.reduce((a, c) => a + this.fleet.railsLeft(c), 0)} MT` : ''}${u.bingo ? ' BINGO' : ''}`, sub: `${km(p.distanceTo(cs.p))} · ${Math.round(rel.length())} m/s${hull < 0.98 ? ` · hull ${Math.round(hull * 100)}%` : ''}`, vel: rel, nose: lead.s?.nose, r });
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
      this.blip(f.p, planeY, { kind: 'foe', id: f.id, col: known ? COL.foe : COL.unk, size: f.kind === 'crucible' ? 9 : f.kind === 'raider' || f.kind === 'cleaver' ? 7 : 4, shape: 'foe', label: known ? f.name.toUpperCase() : 'UNK DRIVE', sub: `${km(f.p.distanceTo(cs.p))} · ${closing >= 0 ? 'closing' : 'opening'} ${Math.round(Math.abs(closing))} m/s`, vel: rel, r: RADIUS[f.kind] ?? 10 });
    }
    this.drawPings(planeY);
    this.hover = this.mouse.in && !this.drag ? this.pick(this.mouse.x, this.mouse.y) : null;
    this.selection();
    this.scale();
    this.drawBar();
    if ((this.cardT -= real || 0.016) <= 0) (this.cardT = 0.25), this.drawCard(), this.drawOrders();
  }

  /** The fight drawn over the world where the world's own looks (skirmish.mjs) are too small to read from this far
   *  out: each burst a short bright dash running from the shooter to the target over a faint line, a flash where its
   *  hits land, and each blast a flash and a ring swelling out. Near enough that a cutter is more than a few pixels
   *  (a third of `MODEL_PX`), the 3D tracers and fireballs speak for themselves and nothing is drawn. */
  drawFight() {
    const S = this.G.skirmish;
    if (!S?.bursts.length && !S?.booms.length) return;
    const g = this.g, { shots, booms } = S.overlay(), A = {}, B = {};
    g.lineCap = 'round';
    for (const s of shots) {
      _f.addVectors(s.a, s.b).multiplyScalar(0.5);
      if (this.px(_f, 30) >= MODEL_PX / 3) continue; // a cutter is a few pixels there: the 3D tracers read by themselves
      const a = this.scr(s.a, A), b = this.scr(s.b, B);
      if (!a.ok || !b.ok) continue;
      const fly = Math.min(1, s.k * 1.25); // the rounds' way, the last of it the hits landing
      g.globalAlpha = 0.08 * (1 - s.k);
      g.strokeStyle = s.col;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      const h = fly, t = Math.max(0, fly - 0.3);
      g.globalAlpha = 0.9 * (1 - 0.5 * s.k);
      g.lineWidth = s.kind === 'turret' ? 2.2 : 1.5;
      g.beginPath();
      g.moveTo(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
      g.lineTo(a.x + (b.x - a.x) * h, a.y + (b.y - a.y) * h);
      g.stroke();
      if (s.hit && fly >= 1) {
        const f = (s.k - 0.8) / 0.2;
        g.globalAlpha = Math.max(0, 1 - f);
        g.fillStyle = '#fff2d0';
        g.beginPath();
        g.arc(b.x, b.y, 1.5 + 2.5 * (1 - f) * Math.min(3, s.hit), 0, Math.PI * 2);
        g.fill();
      }
    }
    for (const k of booms) {
      if (this.px(k.p, k.size * 2) >= 6) continue; // the fireball itself is big enough to see
      const s = this.scr(k.p, A);
      if (!s.ok) continue;
      const big = k.kind === 'big' ? 2 : k.kind === 'ship' ? 1.4 : 1;
      if (k.k < 0.25) {
        g.globalAlpha = 1 - k.k / 0.25;
        g.fillStyle = '#fff4dc';
        g.beginPath();
        g.arc(s.x, s.y, (3 + 5 * big) * (1 - k.k * 2), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = (1 - k.k) * 0.85;
      g.strokeStyle = '#ffb060';
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(s.x, s.y, (4 + 22 * Math.sqrt(k.k)) * big, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = (1 - k.k) * 0.5;
      g.fillStyle = '#ff7a30';
      g.beginPath();
      g.arc(s.x, s.y, 2 + 2 * big, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    g.lineWidth = 1;
    g.lineCap = 'butt';
  }

  /** A point of each ship's trail now and then, while time runs: ours out and theirs. */
  sampleTrails(real, running, foes) {
    if (!running || (this.trailT -= real) > 0) return;
    this.trailT = TRAIL.every;
    const add = (id, p) => {
      let t = this.trails.get(id);
      if (!t) this.trails.set(id, (t = []));
      if (!t.length || t[t.length - 1].distanceToSquared(p) > 1) t.push(p.clone());
      if (t.length > TRAIL.n) t.shift();
    };
    const live = new Set();
    for (const u of this.fleet.groups) {
      const lead = u.lead;
      if (!lead || !lead.out) continue;
      add(u.id, lead.pos(_p));
      live.add(u.id);
    }
    for (const f of foes) if (f.id && f.kind !== 'torpedo' && f.kind !== 'missile') add(f.id, f.p), live.add(f.id);
    for (const id of this.trails.keys()) if (!live.has(id)) this.trails.delete(id);
  }

  /** Each trail, fading toward its tail. Against the carrier, as the ships move against her. */
  drawTrails() {
    const g = this.g;
    g.lineWidth = 1.5;
    for (const [id, t] of this.trails) {
      if (t.length < 2) continue;
      const u = this.fleet.unit(id), col = u?.colour ?? COL.foe;
      g.strokeStyle = col;
      let a = null;
      t.forEach((p, i) => {
        const s = this.scr(p, {});
        if (a && a.ok && s.ok) {
          g.globalAlpha = 0.5 * (i / t.length);
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(s.x, s.y);
          g.stroke();
        }
        a = { ...s };
      });
    }
    g.globalAlpha = 1;
    g.lineWidth = 1;
  }

  /** A cheap ship's drive alight (burning or braking): a glow at her tail, as Homeworld's engine trails. */
  glow(c, col, r) {
    const ph = c.s?.ph;
    if (c.real || c.thr || !c.s || (ph !== 'burn' && ph !== 'brake')) return; // (a cutter's own drive burns in the 3D view)
    const tail = _f.copy(c.pos(_p)).addScaledVector(c.s.nose, -r * 1.1), s = this.scr(tail, {});
    if (!s.ok) return;
    const g = this.g, R = Math.max(3, Math.min(40, this.px(tail, r) * 0.9));
    const grad = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, R);
    grad.addColorStop(0, 'rgba(255, 245, 220, 0.95)');
    grad.addColorStop(0.35, 'rgba(140, 200, 255, 0.55)');
    grad.addColorStop(1, 'rgba(80, 140, 255, 0)');
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = grad;
    g.beginPath();
    g.arc(s.x, s.y, R, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'source-over';
  }

  /** The scale bar, bottom right: how far the view is out. */
  scale() {
    const g = this.g, m = nice(this.dist / 4), w = this.px(this.center, m);
    if (!(w > 20 && w < this.W / 2)) return;
    const x = this.W - 24 - w, y = this.H - 58; // above the fleet strip
    g.strokeStyle = COL.gridText;
    g.beginPath();
    g.moveTo(x, y - 4), g.lineTo(x, y), g.lineTo(x + w, y), g.lineTo(x + w, y - 4);
    g.stroke();
    g.fillStyle = COL.gridText;
    g.fillText(km(m), x + w / 2 - 12, y - 6);
  }

  /** The layout's `moorings` (design/COMMAND.md phase 5): each box a ship may lie in alongside her, dashed on her own
   *  plane and named, drawn only while the view is close enough for it to read (nothing flies to it yet). */
  moorings() {
    const { G } = this, g = this.g, M = G.L.moorings;
    if (!M?.length || this.dist > 4000) return;
    const m = G.C.frame.matrixWorld; // the layout's frame (C.obj is her centre of mass)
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
      const who = mo.ship && G.moorings?.at(mo.id)?.P.L.name;
      g.fillText(who ? `${who.toUpperCase()}'S MOORING` : `${(mo.for ?? 'ship').toUpperCase()} MOORING`, (pts[0].x + pts[2].x) / 2 + 4, (pts[0].y + pts[2].y) / 2);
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
    this.weaponsRing(C0, y);
  }

  /** Her weapons range (the CIC's: the longest reach either side has), dashed round her: shown while a raid is about,
   *  or an order is being given. */
  weaponsRing(C0, y) {
    const reach = this.G.guns.W.raider?.approach?.weapons;
    if (!reach || (!this.arm && !this.contacts.track)) return;
    const g = this.g;
    g.beginPath();
    g.setLineDash([6, 6]);
    g.strokeStyle = 'rgba(255, 106, 90, 0.45)';
    let first = true;
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2, s = this.scr(_p.set(C0.x + Math.cos(a) * reach, y, C0.z + Math.sin(a) * reach));
      if (!s.ok) {
        first = true;
        continue;
      }
      first ? g.moveTo(s.x, s.y) : g.lineTo(s.x, s.y);
      first = false;
    }
    g.stroke();
    g.setLineDash([]);
    const s = this.scr(_p.set(C0.x + reach * 0.7071, y, C0.z + reach * 0.7071));
    if (s.ok) (g.fillStyle = 'rgba(255, 106, 90, 0.7)'), g.fillText(`weapons ${km(reach)}`, s.x + 3, s.y - 3);
  }

  /** A stalk from the plane to `p`, a foot on the plane, and an icon; recorded for picking. */
  blip(p, y, o) {
    const g = this.g, s = this.scr(p, {}), foot = this.scr(_f.set(p.x, y, p.z), {});
    if (!s.ok) return;
    // Near enough, she is her model in the 3D view and gets only her name (her icon would sit on her); further out,
    // her icon and her name, as Homeworld's tactical overlay. Picked or under the mouse: her numbers too.
    const big = this.px(p, o.r ?? 20), model = big > MODEL_PX;
    const hot = this.sel?.id === o.id || this.hover?.id === o.id;
    // The stalk to the plane: while an order is being given, or for the one picked (her height against the carrier).
    if ((this.arm || this.sel?.id === o.id) && foot.ok && Math.abs(p.y - y) > 1) {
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
    // Her velocity against the carrier: where she will be in a minute (the one picked, and theirs).
    if (o.vel && o.vel.lengthSq() > 4 && (hot || o.kind === 'foe')) {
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
    if (model) {
      // Her name under her model, faint unless picked or hovered.
      g.globalAlpha = hot ? 1 : 0.7;
      g.fillText(o.label, s.x - g.measureText(o.label).width / 2, s.y + Math.min(big, this.H / 3) + 14);
      if (hot && o.sub) (g.fillStyle = COL.muted), g.fillText(o.sub, s.x - g.measureText(o.sub).width / 2, s.y + Math.min(big, this.H / 3) + 27);
      g.globalAlpha = 1;
      this.items.push({ x: s.x, y: s.y, kind: o.kind, id: o.id, r: big });
      return;
    }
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
    this.items.push({ x: s.x, y: s.y, kind: o.kind, id: o.id, r: z + 6 });
    // Her name, and her numbers when they matter; not on top of a name already there (hover her to read it).
    const sub = o.sub && (hot || o.kind === 'foe' || o.kind === 'thing') ? o.sub : '';
    const box = { x: s.x + z + 5, y: s.y - 12, w: Math.max(g.measureText(o.label).width, sub ? g.measureText(sub).width : 0), h: sub ? 26 : 14 };
    if (!hot && this.said.some((b) => box.x < b.x + b.w && b.x < box.x + box.w && box.y < b.y + b.h && b.y < box.y + box.h)) return;
    this.said.push(box);
    g.fillStyle = o.col;
    g.fillText(o.label, box.x, s.y - 2);
    if (sub) (g.fillStyle = COL.muted), g.fillText(sub, box.x, s.y + 10);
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
    if (P.chase) g.setLineDash([7, 6]); // a chase: the line to her as she is now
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
    g.setLineDash([]);
    g.lineWidth = 1;
    g.fillStyle = col;
    // A mark's words only where they read: not on the ship's own label at the start, nor on the mark before.
    const s0 = this.scr(P.pts[0], {}), said = s0.ok ? [{ x: s0.x, y: s0.y, r: 44 }] : [];
    for (const m of P.marks) {
      if (m.ph === 'there' || m.ph === 'jets' || m.ph === 'turn') continue;
      const s = this.scr(m.p, {});
      if (!s.ok) continue;
      g.fillRect(s.x - 2, s.y - 2, 4, 4);
      if (!words) continue;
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

  /** An order waiting for its target. A move: Homeworld's disc, flat round her at her own height, out to the cursor,
   *  with the line to the point; hold Shift and move the mouse up or down to lift the point above it or sink it below
   *  (the stalk shows how far), let go and it stays there. Its plan is drawn as she would fly it. */
  armPreview() {
    const a = this.arm, u = this.fleet.unit(a.id), g = this.g;
    if (!u) return;
    g.fillStyle = COL.arm;
    if (a.verb !== 'move') {
      g.fillText(a.verb === 'attack' ? 'click a contact to attack' : a.verb === 'strike' ? 'click the ship to strike' : a.verb === 'strikePart' ? 'pick the part: in the menu, or its number' : 'click one of ours to escort', this.mouse.x + 14, this.mouse.y + 18);
      // Over an enemy: how it would go (`assess`), under the words.
      if ((a.verb === 'attack' || a.verb === 'strike') && this.mouse.in) {
        const it = this.pick(this.mouse.x, this.mouse.y, { kinds: ['foe'] });
        if (it) this.assessLines(this.assess(this.picked().filter((u) => u.kind !== 'carrier'), { foe: it.id }), this.mouse.x + 14, this.mouse.y + 32);
      }
      return;
    }
    const base = this.where(u.id, new THREE.Vector3());
    if (!base) return;
    const L = this.lift, level = base.y;
    if (L.on && L.foot) {
      // Shift held: the point goes up and down over its foot, a metre on screen a metre there.
      const m = (2 * Math.tan(THREE.MathUtils.degToRad(this.cam.fov) / 2) * this.cam.position.distanceTo(L.foot)) / this.H;
      L.h = L.h0 + (L.y0 - this.mouse.y) * m;
    } else {
      const f = this.planeAt(this.mouse.x, this.mouse.y, new THREE.Vector3(), level + L.h);
      if (!f) return;
      L.foot = f.setY(level);
    }
    const at = (this.armAt = L.foot.clone().setY(level + L.h));
    // The disc: a ring at her level through the point, faint rings inside it, and the spoke out to the foot.
    const R = Math.hypot(L.foot.x - base.x, L.foot.z - base.z);
    const ring = (r, alpha, dash = []) => {
      g.beginPath();
      g.setLineDash(dash);
      g.strokeStyle = `rgba(255, 211, 106, ${alpha})`;
      let first = true;
      for (let i = 0; i <= 72; i++) {
        const t = (i / 72) * Math.PI * 2, q = this.scr(_p.set(base.x + Math.cos(t) * r, level, base.z + Math.sin(t) * r), {});
        if (!q.ok) {
          first = true;
          continue;
        }
        first ? g.moveTo(q.x, q.y) : g.lineTo(q.x, q.y);
        first = false;
      }
      g.stroke();
      g.setLineDash([]);
    };
    ring(R, 0.75);
    const step = nice(Math.max(R, 1) / 3);
    for (let r = step; r < R * 0.98; r += step) ring(r, 0.18, [3, 5]);
    const b = this.scr(base, {}), f = this.scr(L.foot, {}), t = this.scr(at, {});
    g.strokeStyle = 'rgba(255, 211, 106, 0.8)';
    if (b.ok && f.ok) (g.beginPath(), g.moveTo(b.x, b.y), g.lineTo(f.x, f.y), g.stroke());
    if (f.ok && t.ok && Math.abs(L.h) > 0.5) {
      g.lineWidth = 2;
      g.beginPath(), g.moveTo(f.x, f.y), g.lineTo(t.x, t.y), g.stroke();
      g.lineWidth = 1;
      g.beginPath(), g.ellipse(f.x, f.y, 6, 3, 0, 0, Math.PI * 2), g.stroke();
    }
    if (!t.ok) return;
    g.beginPath();
    g.arc(t.x, t.y, 6, 0, Math.PI * 2);
    g.stroke();
    // Several picked: the formation they would make, its slots at the point and its path at the slowest one's pace.
    const fp = this.formPreview(at);
    const P = fp?.P ?? this.planOf(u, at);
    if (P) this.path(P, COL.arm, u, false);
    if (fp) this.drawSlots(fp.f, 0.9, true);
    const hText = Math.abs(L.h) > 0.5 ? ` · ${L.h > 0 ? 'above' : 'below'} her ${km(Math.abs(L.h))}` : '';
    const slow = fp ? this.fleet.unit(fp.f.pace) : null;
    const l1 = `${km(at.distanceTo(base))} out${hText} · ${P?.eta != null ? `there in ${clockOf(P.eta)}` : 'over an hour'}`;
    const l3 = fp ? `in ${FORM_NAME[fp.f.shape]}, at ${slow?.kind === 'frigate' ? `the ${slow.name}` : slow?.short ?? slow?.name ?? 'the slowest'}'s pace · V: another shape` : '';
    const l2 = `click: go · Shift + mouse: height · Ctrl: after the rest${P ? `  ·  ${legsOf(P)}` : ''}`;
    // Beside the point, on whichever side has room.
    const wide = Math.max(g.measureText(l1).width, g.measureText(l2).width, g.measureText(l3).width), x = Math.max(8, t.x + 14 + wide > this.W - 8 ? t.x - 14 - wide : t.x + 14);
    g.fillStyle = COL.arm;
    g.fillText(l1, x, t.y - 4);
    if (l3) g.fillText(l3, x, t.y + 10);
    g.fillStyle = COL.muted;
    g.fillText(l2, x, t.y + (l3 ? 24 : 10));
    // How it would go: gas, a tanker, what is about the point (`assess`), worked out a few times a second.
    const now = performance.now();
    if (!this.armSays || now - this.armSays.t > 250 || this.armSays.p.distanceToSquared(at) > 1) this.armSays = { t: now, p: at.clone(), L: this.assess(this.picked().filter((o) => o.kind !== 'carrier'), { at }).slice(1) };
    this.assessLines(this.armSays.L, x, t.y + (l3 ? 38 : 24));
  }

  /** `assess`'s lines drawn on the map's canvas from (x, y) down, each in its tone's colour. */
  assessLines(L, x, y) {
    const g = this.g, tone = { good: COL.ours, warn: COL.unk, bad: COL.foe };
    x = Math.min(x, this.W - 8 - Math.max(0, ...L.map((l) => g.measureText(l.t).width)));
    L.forEach((l, i) => {
      g.fillStyle = tone[l.tone] ?? COL.text;
      g.fillText(l.t, Math.max(8, x), y + i * 14);
    });
  }

  /** A formation's slots at its point: a dashed ring for each ship, the room she takes, in her colour (her name with
   *  `words`), and an arrow from its middle the way it faces. */
  drawSlots(f, alpha = 1, words = false) {
    const g = this.g, F = this.fleet;
    g.globalAlpha = alpha;
    g.setLineDash([3, 3]);
    for (const id of f.members) {
      const u = F.unit(id), p = F.slotAt(f, id, new THREE.Vector3()), s = this.scr(p, {});
      if (!s.ok) continue;
      const r = Math.max(5, this.px(p, u?.kind === 'flight' && !u.rider ? 90 : this.radiusOf(id)));
      g.strokeStyle = g.fillStyle = u?.colour ?? COL.arm;
      g.beginPath();
      g.arc(s.x, s.y, r, 0, Math.PI * 2);
      g.stroke();
      if (words) g.fillText(u?.short ?? id, s.x + r + 3, s.y + 4);
    }
    g.setLineDash([]);
    const a = this.scr(f.at, {}), b = this.scr(_p.copy(f.dir).multiplyScalar(Math.max(f.extent, 200)).add(f.at), {});
    if (a.ok && b.ok && Math.hypot(b.x - a.x, b.y - a.y) > 6) {
      const t = Math.atan2(b.y - a.y, b.x - a.x);
      g.strokeStyle = COL.arm;
      g.beginPath();
      g.moveTo(a.x, a.y), g.lineTo(b.x, b.y);
      g.moveTo(b.x, b.y), g.lineTo(b.x - 8 * Math.cos(t - 0.45), b.y - 8 * Math.sin(t - 0.45));
      g.moveTo(b.x, b.y), g.lineTo(b.x - 8 * Math.cos(t + 0.45), b.y - 8 * Math.sin(t + 0.45));
      g.stroke();
    }
    g.globalAlpha = 1;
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
    // Homeworld's brackets: white round the one picked, faint round the one under the mouse; her size on screen.
    if (this.hover && this.hover.id !== this.sel?.id && !this.many.includes(this.hover.id)) this.brackets(this.hover.id, 'rgba(255, 255, 255, 0.4)');
    if (this.sel) this.brackets(this.sel.id, '#ffffff');
    for (const id of this.many) this.brackets(id, 'rgba(255, 255, 255, 0.8)');
    // The box being dragged out (Shift and a left drag).
    const B = this.box;
    if (B) {
      const g = this.g;
      g.setLineDash([4, 3]);
      g.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      g.fillStyle = 'rgba(125, 216, 255, 0.06)';
      g.fillRect(Math.min(B.x0, B.x1), Math.min(B.y0, B.y1), Math.abs(B.x1 - B.x0), Math.abs(B.y1 - B.y0));
      g.strokeRect(Math.min(B.x0, B.x1), Math.min(B.y0, B.y1), Math.abs(B.x1 - B.x0), Math.abs(B.y1 - B.y0));
      g.setLineDash([]);
    }
  }

  brackets(id, col) {
    const p = this.where(id, _p);
    if (!p) return;
    const s = this.scr(p, {});
    if (!s.ok) return;
    const g = this.g;
    g.strokeStyle = col;
    g.lineWidth = 1.2;
    const r = Math.max(14, Math.min(this.H / 3, this.px(p, this.radiusOf(id)) * 1.15));
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      g.beginPath();
      const k = Math.max(5, r * 0.25);
      g.moveTo(s.x + dx * r, s.y + dy * (r - k));
      g.lineTo(s.x + dx * r, s.y + dy * r);
      g.lineTo(s.x + dx * (r - k), s.y + dy * r);
      g.stroke();
    }
    g.lineWidth = 1;
  }

  /** A ring where each order was given, opening and fading over a second and a half of wall clock (paused too). */
  drawPings() {
    const g = this.g, now = performance.now();
    this.pings = this.pings.filter((k) => now - k.t0 < 1500);
    for (const k of this.pings) {
      const s = this.scr(k.p, {});
      if (!s.ok) continue;
      const f = (now - k.t0) / 1500;
      g.globalAlpha = 1 - f;
      g.strokeStyle = k.col;
      g.lineWidth = 2;
      for (const r of [8 + 30 * f, 4 + 14 * f]) {
        g.beginPath();
        g.arc(s.x, s.y, r, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    g.lineWidth = 1;
  }

  drawBar() {
    const html = `<b>SPACE</b> · the patch round the carrier${this.G.missions?.barText() ?? ''} · ${this.paceText()}${this.arm ? ` · <b class="arm">${esc((this.arm.verb === 'strikePart' ? 'strike' : this.arm.verb).toUpperCase())}: ${this.arm.verb === 'move' ? 'click to place · Shift: height' : this.arm.verb === 'attack' ? 'click a contact' : this.arm.verb === 'strike' ? 'click the ship' : this.arm.verb === 'strikePart' ? 'pick the part' : 'click one of ours'}</b> <kbd>Esc</kbd>` : ''}`;
    if (this.bar.innerHTML !== html) this.bar.innerHTML = html;
  }

  // --- the card ------------------------------------------------------------------------------------------------------

  drawCard() {
    const html = this.cardFor();
    if (html === this.cardHtml) return;
    this.cardHtml = html;
    this.card.innerHTML = html;
    // The card is drawn afresh whenever a number on it changes: a folded list you opened stays open (by its summary).
    this.folds ??= new Set();
    for (const d of this.card.querySelectorAll('details')) {
      const k = d.querySelector('summary')?.textContent;
      if (this.folds.has(k)) d.open = true;
      d.addEventListener('toggle', () => (d.open ? this.folds.add(k) : this.folds.delete(k)));
    }
    this.card.classList.toggle('strip', html.startsWith('<div class="f-chip'));
  }

  /** The orders pane: one line a ship, her state now (launching, out, aboard) and the order she is on, so an order
   *  shows as taken the moment it is given, even while she is still on the cradle or time is stopped. */
  drawOrders() {
    const F = this.fleet, paused = this.pace <= 0, picked = this.sel?.kind === 'unit' ? this.sel.id : null;
    const idle = [];
    const rows = F.units().map((u) => {
      const now = u.kind === 'carrier' ? (this.G.pilot?.busy ? `helm: ${this.G.pilot.phase || 'flying'}` : '') : this.stateOf(u);
      if (!u.plan.length && u.kind !== 'carrier' && now === 'aboard') return idle.push(u), '';
      // A launch is the way to the order, not the order: "launch, then salvage the pod".
      const [a, b] = u.plan, step = a?.move === 'launch' && b ? b : a, rest = u.plan.length - 1 - (step === b ? 1 : 0);
      const words = step ? `${step === b ? 'launch, then ' : ''}${F.label(step, u)}` : '';
      const order = step ? `${esc(words)}${rest > 0 ? ` <i>+${rest} more</i>` : ''}${paused ? ' <em>QUEUED</em>' : ''}` : '<span class="o-none">no orders</span>';
      return `<div class="o-row${picked === u.id || this.many.includes(u.id) ? ' sel' : ''}" style="--c:${u.colour ?? COL.carrier}" data-do="pick" data-kind="unit" data-id="${esc(u.id)}"><b>${esc(u.short ?? u.name)}</b>${now ? `<span class="o-now">${esc(now)}</span>` : ''}<div class="o-order">${order}</div></div>`;
    }).join('');
    const rest = idle.length ? `<div class="o-idle">Aboard, no orders: ${idle.map((u) => `<span data-do="pick" data-kind="unit" data-id="${esc(u.id)}">${esc(u.short ?? u.name)}</span>`).join(', ')}</div>` : '';
    const html = `<div class="o-head">Orders</div>${rows}${rest}`;
    if (html !== this.ordersHtml) (this.ordersHtml = html), (this.orders.innerHTML = html);
  }

  /** A flight or cutter's state in a word or two: what she is doing with her order. */
  stateOf(u) {
    const by = (st) => u.crafts.filter((c) => c.state === st).length, all = u.crafts.length;
    if (by('lost') === all) return 'lost';
    if (by('launch')) return 'launching';
    if (by('landing')) return 'coming aboard';
    if (by('out')) return by('out') === all - by('lost') ? 'out' : `${by('out')} out`;
    return u.plan.length ? 'getting ready' : 'aboard';
  }

  cardFor() {
    const F = this.fleet, s = this.sel;
    if (s?.kind === 'unit') {
      const u = F.unit(s.id);
      // Several picked: her card, under a line naming the rest (each a click to pick her alone).
      const more = this.many.map((id) => F.unit(id)).filter(Boolean);
      const ships = [u, ...more].filter((o) => o && o.kind !== 'carrier'), fm = ships.length > 1 ? F.formOf(ships[0]) : null;
      const forms = ships.length > 1 && !(fm && ships.every((o) => o.form === fm.id)) ? ` · a move forms them up in ${FORM_NAME[this.shape]} (<kbd>V</kbd>)` : '';
      const also = more.length ? `<div class="m-many">With her: ${more.map((o) => `<span data-do="pick" data-kind="unit" data-id="${esc(o.id)}" style="--c:${o.colour ?? COL.carrier}">${esc(o.kind === 'carrier' ? 'the carrier' : o.short ?? o.name)}</span>`).join(', ')} · orders go to all ${more.length + 1}${forms} · Shift-click one to drop her</div>` : '';
      if (u) return also + (u.kind === 'carrier' ? this.carrierCard(u) : this.groupCard(u));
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
    const queued = this.pace <= 0 ? '<span class="m-queued">QUEUED</span>' : '';
    return `<div class="m-plan"><div class="m-lbl">Plan${eta}${queued}</div>${u.plan.map((st, i) => `<div class="m-step${i === 0 ? ' on' : ''}"><span>${i + 1}. ${esc(F.label(st, u))}</span><button class="small" data-do="drop" data-i="${i}" title="Drop this step${i === 0 ? ' (Delete)' : ''}">✕</button></div>`).join('')}${legs}</div>`;
  }

  carrierCard(u) {
    const F = this.fleet, cs = F.carrierState(), R = this.roster;
    const helm = R.list().find((e) => e.seat === 'helm');
    const you = this.possession.cur?.key;
    return `${this.head(u.name, `${Math.round(cs.v.length())} m/s · ${esc(F.status(u))}`, COL.carrier)}
      <div class="m-row"><button class="primary" data-do="arm" data-verb="move">Move <kbd>M</kbd></button><button data-do="now" data-move="hold">Hold here <kbd>H</kbd></button></div>
      ${this.weaponsRow(u, ['auto', 'hold', 'tight', 'free'])}
      ${this.planRows(u)}
      ${helm ? `<details class="m-crew"><summary>Her helm</summary><div class="m-person"><span>${esc(helm.name ?? helm.job)}</span>${helm.key === you ? '<i>you</i>' : `<button class="small" data-do="into" data-key="${esc(helm.key)}">Take control</button>`}</div></details>` : ''}`;
  }

  groupCard(u) {
    const F = this.fleet, you = this.possession.cur?.key;
    const canLaunch = u.crafts.some((c) => c.state === 'parked' && !c.real);
    const anyOut = u.crafts.some((c) => c.out);
    const rows = u.crafts.map((c) => {
      // A fighter's two tanks: her drive's propellant and her jets' gas (amber at bingo, CROSSFEED once it is gone:
      // tankers.mjs); a tanker's, what she has left to give.
      const gas = c.kind === 'fighter' ? ` · gas <b class="${c.gas <= 0 ? 'm-xfeed' : u.bingo || c.gas <= (this.G.L.fighter?.flight?.bingo ?? 0.333) ? 'm-bingo' : ''}">${c.gas <= 0 ? 'CROSSFEED' : `${Math.round(c.gas * 100)}%`}</b>` : '';
      const stat = c.kind === 'tanker' ? esc(F.tankers.stat(c)) : `${esc(F.whereOf(c))} · hull ${Math.round((c.hull / c.hullMax) * 100)}% · ${c.kind === 'fighter' ? `${c.ammo} rounds` : `${c.ammo} shells`}${c.bay ? ` · ${c.missiles} missiles` : ''}${c.bomber ? ` · ${F.railsLeft(c)} Mattocks` : ''} · fuel ${Math.round(c.prop * 100)}%${gas}`;
      if (u.rider) {
        const key = `pilot:${c.id}`, M = esc(u.mother?.name ?? 'frigate');
        const btn = key === you ? '<i>you</i>' : c.state === 'lost' ? '' : `<button class="small" data-do="into" data-key="${esc(key)}">Fly her</button>`;
        return `<div class="m-person"><span>${stat}</span>${btn}</div><div class="m-note">Her pilot is the ${M}'s fighter pilot, on repairs aboard her until she flies. Fly her: into her cockpit in the bay (W drops her clear) or where she flies; E under the ${M}, matched with her, hands her to the bay crew. Aboard the ${M}, the hatch over her canopy takes you down into her. In the bay the frigate refuels her and reloads her guns; missiles and repairs wait for the carrier's deck crew at the mooring.</div>`;
      }
      if (u.kind === 'flight') {
        const key = `pilot:${c.id}`;
        return `<div class="m-person"><span><b>${esc(c.name)}</b> ${stat}</span>${key === you ? '<i>you</i>' : c.state === 'lost' ? '' : `<button class="small" data-do="into" data-key="${esc(key)}">Fly her</button>`}</div>`;
      }
      const F2 = c.kind === 'frigate' ? c.berth?.P?.fittings : null; // the Heron's pods (fittings.mjs)
      const pods = F2?.collars.length ? ` · pods ${F2.podsOut() ? 'out, turning' : F2.podsIn() ? 'stowed' : F2.goal.pods ? 'going out' : 'coming in'}` : '';
      return `<div class="m-person"><span>${stat}${pods}</span></div>`;
    }).join('');
    const crew = u.kind === 'cutter' || u.kind === 'frigate' ? F.crewOf(u).map((e) => `<div class="m-person"><span><b>${esc(e.name)}</b> ${esc(e.job)}</span><button class="small" data-do="cross" data-id="${esc(u.id)}" data-key="${esc(e.key)}" title="Her page loads: the airlock card">Take control</button></div>`).join('') : '';
    // A frigate's fighter (rider.mjs): launched from here, then a unit of her own on the frigate's key with a dot.
    const R = u.carries, rc = R?.crafts[0];
    const rider = rc ? `<div class="m-row"><span class="m-lbl">Her fighter</span>${rc.state === 'parked' && !u.crafts.every((c) => c.state === 'lost') ? (rc.ready ? `<button class="small" data-do="rider" data-id="${esc(R.id)}">Launch fighter</button>` : `<span>${esc(F.whereOf(rc))}</span>`) : `<span>${esc(F.whereOf(rc))}</span>`}${rc.state !== 'parked' || R.plan.length ? `<button class="small" data-do="pick" data-kind="unit" data-id="${esc(R.id)}">Her card</button>` : ''}</div>` : '';
    const tk = u.kind === 'tanker'; // unarmed: escort, move, hold, recover (tankers.mjs)
    return `${this.head(u.name, esc(F.status(u)), u.bingo ? COL.arm : u.colour)}
      ${u.bingo ? `<div class="m-note m-bingo">Bingo gas: ${u.step?.move === 'refuel' ? `going to ${esc(F.unit(u.step.of)?.name ?? 'a tanker')} for gas, then back to her orders` : u.step?.move === 'recover' ? 'coming home' : 'time for a tanker or home'}.</div>` : ''}
      ${this.formRow(u)}
      <div class="m-row">
        ${canLaunch ? `<button data-do="now" data-move="launch">${u.kind === 'frigate' ? 'Cast off' : u.rider ? 'Drop' : 'Launch'} <kbd>L</kbd></button>` : ''}
        <button class="primary" data-do="arm" data-verb="move">Move <kbd>M</kbd></button>
        ${tk ? '' : '<button data-do="arm" data-verb="attack">Attack <kbd>K</kbd></button>'}
        <button data-do="arm" data-verb="escort">Escort <kbd>J</kbd></button>
        ${u.bombers ? '<button data-do="arm" data-verb="strike" title="Mattocks at one part of a ship: her drive, a turret, her bridge…">Strike <kbd>T</kbd></button>' : ''}
        ${anyOut ? `<button data-do="now" data-move="recover">${u.kind === 'frigate' ? 'Moor' : u.rider ? 'Back to her bay' : 'Recover'} <kbd>R</kbd></button>` : ''}
        <button data-do="now" data-move="hold">Hold <kbd>H</kbd></button>
      </div>
      ${tk ? `<div class="m-note">Unarmed. Escorting, she hangs ${((this.G.L.fighter?.rescue?.map?.behind ?? 2000) / 1000).toFixed(0)} km behind; a bingo fighter within ${((this.G.L.fighter?.rescue?.map?.reach ?? 15000) / 1000).toFixed(0)} km comes to her hose. From a cockpit, 1 calls her to you.</div>` : `${this.strikeRow(u)}
        ${this.weaponsRow(u, ['hold', 'tight', 'free'])}`}
      ${this.planRows(u)}
      ${rider}
      <details class="m-crew"${u.rider ? ' open' : ''}><summary>${u.kind === 'flight' && !u.rider ? 'Her fighters and pilots' : 'Her state'}</summary>${rows}</details>
      ${crew ? `<details class="m-crew"><summary>Her crew</summary>${this.closeOn === u.id ? `<div class="m-note">Her decks are on her own page: take control of one of her crew and you go aboard.</div>` : ''}${crew}</details>` : ''}`;
  }

  /** Her formation, if she is in one: its shape, who with (each a click to pick her), how it is going, V for the next. */
  formRow(u) {
    const F = this.fleet, f = F.formOf(u);
    if (!f) return '';
    const on = F.formMembers(f), slow = F.unit(f.pace), inSlot = on.filter((g) => g.locked === f.id).length;
    const nm = (g) => (g.kind === 'frigate' ? `the ${g.name}` : g.short ?? g.name);
    const st = f.phase === 'there' ? 'formed up at the point' : !f.guide ? 'getting out to form up' : f.phase === 'form' ? `forming up: ${inSlot} of ${on.length} in their slots` : `under way as one, at ${slow === u ? 'her' : slow ? nm(slow) + "'s" : 'the slowest'} pace`;
    const next = FORM_SHAPES[(FORM_SHAPES.indexOf(f.shape) + 1) % FORM_SHAPES.length];
    return `<div class="m-many">In formation (${esc(FORM_NAME[f.shape])}) with ${on.filter((g) => g !== u).map((g) => `<span data-do="pick" data-kind="unit" data-id="${esc(g.id)}" style="--c:${g.colour ?? COL.carrier}">${esc(nm(g))}</span>`).join(', ')} · ${esc(st)} · <kbd>V</kbd> ${esc(FORM_NAME[next])} · ordered alone, she leaves it</div>`;
  }

  foeCard(f) {
    const F = this.fleet, cs = F.carrierState(), T = this.contacts.track;
    const rel = _v.copy(f.v).sub(cs.v), closing = -rel.dot(_f.copy(f.p).sub(cs.p).normalize());
    const lines = [`${km(f.p.distanceTo(cs.p))} from the carrier`, `${closing >= 0 ? 'closing' : 'opening'} ${Math.round(Math.abs(closing))} m/s`, f.hull != null ? `hull ${Math.round(f.hull * 100)}%` : null];
    if (f.kind === 'raider' && T) lines.push(T.eta != null ? `weapons range in ${clockOf(T.eta)}` : T.inRange ? 'in weapons range' : null, T.doing);
    if (f.kind === 'bandit' && f.state) lines.push(f.state === 'escort' ? 'riding with the raider' : f.state);
    if (f.kiln) {
      const u = f.ref, down = Object.entries(u.parts).filter(([, p]) => p.hp <= 0).map(([k]) => k.replace('-', ' '));
      lines.push(f.state, down.length ? `out: ${down.join(', ')}` : null, u.kind === 'crucible' || u.kind === 'cleaver' ? `crew ${u.crew.wardens + u.crew.hands} aboard` : null);
    }
    const groups = F.groups.filter((g) => g.crafts.some((c) => c.state !== 'lost'));
    return `${this.head(f.kind === 'raider' && T && !T.known ? 'UNK DRIVE' : f.name, esc(lines.filter(Boolean).join(' · ')), COL.foe)}
      <div class="m-row"><span class="m-lbl">Attack with</span>${groups.map((g) => `<button class="small" data-do="attackWith" data-id="${esc(g.id)}">${esc(g.short)}</button>`).join('')}</div>
      ${f.kiln ? this.G.missions?.kilnRows?.(f) ?? '' : ''}
      ${this.partsOf(f.id) && groups.some((g) => g.bombers) ? `<div class="m-row"><span class="m-lbl">Strike with</span>${groups.filter((g) => g.bombers).map((g) => `<button class="small" data-do="strikeWith" data-id="${esc(g.id)}" title="Pick the part next">${esc(g.short)}</button>`).join('')}</div>` : ''}`;
  }

  /** The key that picks unit `u`: its place in the list, or a frigate's fighter's frigate's key with a dot. */
  keyLabel(u) {
    const i = this.fleet.units().indexOf(u.mother ?? u);
    return `${UNIT_KEY_LABEL[i] ?? ''}${u.mother ? '·' : ''}`;
  }

  /** Nothing picked: the fleet and the contacts as one strip of chips along the bottom (1 to 9 pick them too). */
  listCard() {
    const F = this.fleet, known = !(this.contacts.track && !this.contacts.track.known);
    const ours = F.units().map((u) => `<div class="f-chip" style="--c:${u.colour ?? COL.carrier}" data-do="pick" data-kind="unit" data-id="${esc(u.id)}" title="${esc(F.status(u))}"><kbd>${this.keyLabel(u)}</kbd><b>${esc(u.short ?? u.name)}</b></div>`).join('');
    const foes = F.foes().filter((f) => f.id).map((f) => `<div class="f-chip foe" style="--c:${COL.foe}" data-do="pick" data-kind="foe" data-id="${esc(f.id)}"><b>${esc(f.kind === 'raider' && !known ? 'UNK DRIVE' : f.name)}</b><span>${km(f.p.distanceTo(this.G.C.obj.position))}</span></div>`).join('');
    return ours + foes;
  }

}

export { WARP };
