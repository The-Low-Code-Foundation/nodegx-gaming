// The drums held still (design/PLAYABLE.md step 4): one drum half as a floor plan, drawn de-spun, so the wheel stands
// still on the screen however fast she turns. Richard (27 November 2026): a camera riding a spinning ring makes you
// sick, and dots whizzing past are no use; so nothing you look at closely ever turns. Behind the plan, through a dark
// scrim, the real drum turns at her real rate, seen end on (cutaway.mjs `endOn`), so you still know she spins.
//
// The plan is an SVG over the view (`#c-wheel`), two wheels side by side: the fore row of rooms (toward the bow) and
// the aft row, each cut across that row. Round each wheel, from the rim in: the belt of water tanks and stores, the
// outer deck, the inner deck, then the spokes (two lift tubes and a ladder each) up to the hub ring round the spine.
// Each room is a cell tinted by what it is for (USE_COLORS, the ship designer's), outlined; its kind's mark in it.
// Radially the plan is stretched (the decks are 3 m deep on a 65 m wheel): 20 px a metre on the decks, so a person is
// a figure you can see and pick, standing on the deck with their feet to the rim (`planR`).
//
// People: everyone on the roster (ship-view.mjs `entries`) whose body is in this half, put into the half's own turning
// frame (`node.worldToLocal`, so de-spun) and drawn where they stand, as a small figure in their department's colour;
// the named crew with no body drawn (crew-life.mjs `decorate`, `bodiless`) stand in the room the sim has them in. A
// named person short of something has a bubble over their head (ship-view.mjs `needOf`). Click one: their card. Click a
// room: its card (ship-view.mjs `showRoom`). Damage is drawn as FTL does: a room venting to space flashes red, one with
// thin air is blue, a hurt one orange; an open hole is a red burst on the rim where it is.
//
// It reads only: nothing aboard changes, no random numbers, so the scripted checks cannot move.

import * as THREE from 'three';
import { USE_COLORS } from './drum.mjs';
import { DEPTS } from './crew.mjs';

const NS = 'http://www.w3.org/2000/svg';
const VB = { w: 1600, h: 900 };
/** The plan's radii, px: the rim, the belt's inside (the outer deck's floor), the inner wall, the hub ring, the spine. */
const R = { rim: 336, belt: 318, inner: 198, hub: 54, spine: 26 };
/** The two wheels' middles. */
const AT = { fore: { x: 420, y: 478 }, aft: { x: 1180, y: 478 } };
/** A use's mark in its cell (one or two letters, so the plan reads without hovering). */
const MARK = { medical: '+', flight: 'FL', ops: 'OP', mess: 'ME', wardroom: 'WR', officers: 'OF', berths: 'B', marines: 'M', gym: 'G', stores: 'S', workshop: 'W', hydro: 'H', spare: '' };
const USE_NAME = { medical: 'Sick bay', flight: 'Flight', ops: 'Operations', mess: 'Mess', wardroom: 'Wardroom', officers: 'Officers', berths: 'Berths', marines: 'Marines', gym: 'Gym', stores: 'Stores', workshop: 'Workshop', hydro: 'Hydroponics', spare: 'Spare' };
const _w = new THREE.Vector3(), _l = new THREE.Vector3();

const el = (tag, attrs = {}, parent = null) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
};
const f1 = (v) => Math.round(v * 10) / 10;

export class Wheel {
  /** `G` the game in hand; `shipView` (its entries, cards and need bubbles). */
  constructor(G, shipView) {
    this.G = G;
    this.sv = shipView;
    this.D = G.C.L.drum;
    this.hid = null;
    this.figs = new Map(); // key → { g, bubble }
    this.t = 0;
    const host = document.getElementById('c-dots');
    this.root = document.createElement('div');
    this.root.id = 'c-wheel';
    this.root.hidden = true;
    host.parentElement.insertBefore(this.root, host);
    this.svg = el('svg', { viewBox: `0 0 ${VB.w} ${VB.h}`, preserveAspectRatio: 'xMidYMid meet' }, this.root);
    this.root.addEventListener('click', (e) => {
      const p = e.target.closest('[data-key]');
      if (p) return this.sv.select(p.dataset.key);
      const r = e.target.closest('[data-room]');
      if (r) return this.sv.showRoom(r.dataset.room, e.clientX, e.clientY);
      this.sv.showRoom(null);
    });
  }

  get on() {
    return this.hid != null;
  }

  /** Shows half `hid` ('a', 'b'), or nothing (null). */
  show(hid) {
    if (hid === this.hid) return;
    this.hid = hid;
    this.root.hidden = hid == null;
    this.sv.showRoom(null);
    if (hid != null) this.build();
  }

  half() {
    return this.G.C.drums?.halves.find((h) => h.id === this.hid) ?? null;
  }

  /** A radius in metres from the axis, as the plan's radius in px. */
  planR(r) {
    const D = this.D;
    if (r >= D.belt.from) return R.belt + ((r - D.belt.from) / (D.belt.to - D.belt.from)) * (R.rim - R.belt);
    if (r >= D.innerR) return R.inner + ((r - D.innerR) / (D.belt.from - D.innerR)) * (R.belt - R.inner);
    return R.hub + (Math.max(0, r - D.hub.r) / (D.innerR - D.hub.r)) * (R.inner - R.hub);
  }

  /** The plan point (px) of the angle `a` (radians, 0 straight down, as segment k is turned k steps from straight
   *  down) at plan radius `pr`, on wheel `row`. Seen from the bow: the segment numbers run clockwise. */
  pt(row, a, pr) {
    const c = AT[row];
    return [c.x - pr * Math.sin(a), c.y + pr * Math.cos(a)];
  }

  /** The polygon (an SVG points string) of segment `k` between plan radii `r0` and `r1`: the drum's flats, so the
   *  cells meet at the corners as the rooms do. */
  cell(row, k, r0, r1, inset = 0) {
    const step = (2 * Math.PI) / this.D.sides, a = k * step, h = step / 2 - inset, s = 1 / Math.cos(step / 2);
    return [[a - h, r1], [a + h, r1], [a + h, r0], [a - h, r0]].map(([q, r]) => this.pt(row, q, r * s).map(f1).join(',')).join(' ');
  }

  /** Builds the still parts of the plan for the half shown: the belt, the cells, the spokes, the hub, the titles. */
  build() {
    const { D } = this, h = this.half(), spec = h.spec, svg = this.svg;
    svg.replaceChildren();
    this.figs.clear();
    this.cells = new Map(); // room id → polygon
    this.cellAt = new Map(); // room id → { row, k, r0, r1 } (its place on the plan)
    this.crowds = new Map(); // room id → { g, sig } (its counted crew)
    this.rings = new Map(); // ring corridor id → [polygon per row]
    const S = D.sides;
    const decks = [...D.decks].sort((a, b) => b.floorR - a.floorR);
    const defs = el('defs', {}, svg);
    const grad = el('radialGradient', { id: 'w-glow' }, defs);
    el('stop', { offset: '0%', 'stop-color': '#1b2633', 'stop-opacity': 0.9 }, grad);
    el('stop', { offset: '100%', 'stop-color': '#0b0f14', 'stop-opacity': 0 }, grad);
    // The counted crew's figures (`crowd`): one standing, one asleep in a bunk; coloured by `color` where used.
    const stand = el('g', { id: 'w-p' }, defs);
    el('path', { d: 'M-3.4,0 L-2.6,-10 L-3.8,-10 L-4.1,-19.5 Q0,-22.5 4.1,-19.5 L3.8,-10 L2.6,-10 L3.4,0 Z' }, stand);
    el('circle', { cx: 0, cy: -23.5, r: 3.5 }, stand);
    const lie = el('g', { id: 'w-z' }, defs);
    el('rect', { x: -12, y: -0.6, width: 23, height: 2.2, fill: '#7d8b99', stroke: 'none' }, lie); // the bunk
    el('rect', { x: -12, y: -7, width: 1.6, height: 8, fill: '#7d8b99', stroke: 'none' }, lie);
    el('rect', { x: -5, y: -4.6, width: 13, height: 4, rx: 2 }, lie);
    el('circle', { cx: -8.2, cy: -2.8, r: 2.9 }, lie);
    const omega = (spec.rpm * 2 * Math.PI) / 60, g = (omega ** 2 * decks[0].floorR) / 9.81;
    el('text', { x: VB.w / 2, y: 64, class: 'w-title' }, svg).textContent = `${spec.name}, held still`;
    el('text', { x: VB.w / 2, y: 92, class: 'w-sub' }, svg).textContent = `She turns ${spec.rpm} times a minute, ${spec.dir > 0 ? 'clockwise' : 'anticlockwise'} seen from the bow: ${g.toFixed(2)} g on the outer deck. The plan stands still for you; behind it she turns.`;
    for (const row of ['fore', 'aft']) {
      const c = AT[row], G = el('g', { class: `w-wheel w-${row}` }, svg);
      el('circle', { cx: c.x, cy: c.y, r: R.rim + 30, fill: 'url(#w-glow)' }, G);
      el('text', { x: c.x, y: c.y - R.rim - 22, class: 'w-row' }, G).textContent = row === 'fore' ? 'Fore rooms · nearer the bow' : 'Aft rooms · nearer the stern';
      el('text', { x: c.x, y: c.y + R.rim + 24, class: 'w-deck' }, G).textContent = 'rim: water tanks and stores · outer ring: outer deck · inner ring: inner deck';
      // The belt: water tanks and stores, all round.
      for (let k = 0; k < S; k++) el('polygon', { points: this.cell(row, k, R.belt, R.rim), class: 'w-belt' }, G);
      // The rooms, deck by deck: each cell, its mark, and its doorway onto the ring corridor (a notch on the deck).
      decks.forEach((dk, di) => {
        const r1 = this.planR(dk.floorR), r0 = this.planR(dk.floorR - dk.h);
        for (let k = 0; k < S; k++) {
          const room = D.rooms.find((q) => q.half === spec.id && q.deck === dk.id && q.seg === k && (q.row ?? 'fore') === row);
          const ring = `ring-${spec.id}-${dk.id}`;
          const id = room?.id ?? ring;
          const live = this.G.C.rooms.get(id);
          const use = live?.use ?? room?.use ?? 'spare';
          const poly = el('polygon', { points: this.cell(row, k, r0, r1, 0.004), class: 'w-cell', 'data-room': id, style: `--c:${USE_COLORS[use] ?? '#888'}` }, G);
          const t = el('title', {}, poly);
          t.textContent = live?.name ?? room?.name ?? id;
          if (room) this.cells.set(room.id, poly), this.cellAt.set(room.id, { row, k, r0, r1 });
          else (this.rings.get(ring) ?? this.rings.set(ring, []).get(ring)).push(poly);
          const m = MARK[use];
          if (m) {
            const [x, y] = this.pt(row, k * ((2 * Math.PI) / S), (r0 + r1) / 2);
            el('text', { x: f1(x), y: f1(y), class: 'w-mark', 'pointer-events': 'none' }, G).textContent = m;
          }
        }
      });
      // The inner wall, then the spokes to the hub ring and the spine.
      el('circle', { cx: c.x, cy: c.y, r: R.inner, class: 'w-wall' }, G);
      for (const k of D.spokes.segments) {
        const a = k * ((2 * Math.PI) / S);
        const [x0, y0] = this.pt(row, a, R.hub), [x1, y1] = this.pt(row, a, R.inner);
        const deg = (a * 180) / Math.PI;
        el('line', { x1: f1(x0), y1: f1(y0), x2: f1(x1), y2: f1(y1), class: 'w-spoke' }, G);
        // Its two lift cars, at the spoke's foot (they do not ride yet: PLAYABLE.md step 5), and the ladder between.
        const [cx, cy] = this.pt(row, a, R.inner - 22);
        const car = el('g', { transform: `translate(${f1(cx)},${f1(cy)}) rotate(${f1(deg)})`, class: 'w-car' }, G);
        el('rect', { x: -15, y: -10, width: 11, height: 18, rx: 2 }, car);
        el('rect', { x: 4, y: -10, width: 11, height: 18, rx: 2 }, car);
      }
      el('circle', { cx: c.x, cy: c.y, r: R.hub, class: 'w-hub' }, G);
      el('circle', { cx: c.x, cy: c.y, r: R.spine, class: 'w-spine' }, G);
      el('text', { x: c.x, y: c.y + 5, class: 'w-spinelabel' }, G).textContent = 'spine';
      // Which way she turns, as arrows round the rim.
      for (const q of [0.15, 0.4, 0.65, 0.9]) {
        const a0 = q * 2 * Math.PI, a1 = a0 + 0.22 * spec.dir * -1; // clockwise on screen is decreasing a here
        const [ax, ay] = this.pt(row, a0, R.rim + 14), [bx, by] = this.pt(row, a1, R.rim + 14);
        el('path', { d: `M${f1(ax)},${f1(ay)} A${R.rim + 14},${R.rim + 14} 0 0 ${spec.dir > 0 ? 1 : 0} ${f1(bx)},${f1(by)}`, class: 'w-spin', 'marker-end': 'url(#w-arrow)' }, G);
      }
    }
    const mk = el('marker', { id: 'w-arrow', viewBox: '0 0 10 10', refX: 5, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse' }, defs);
    el('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#7d8b99' }, mk);
    this.crowd = el('g', { class: 'w-crowd', 'pointer-events': 'none' }, svg);
    this.people = el('g', { class: 'w-people' }, svg);
    this.crowdT = 0;
    this.holes = el('g', { class: 'w-holes', 'pointer-events': 'none' }, svg);
    this.t = 0;
  }

  /** Where entry `e` stands on the plan, or null if not in this half: { row, a, pr }. */
  placeOf(e, h) {
    const { D, G } = this, C = G.C, spec = h.spec;
    let local = null;
    const yours = this.sv.possession.cur?.key === e.key;
    if (e.m?.root.parent || yours) {
      // A body's root is at its feet; the one you are in is where you are, a metre off the floor (possess.mjs `worldOf`).
      const p = yours ? this.sv.possession.worldOf(e, _w) : e.m.root.getWorldPosition(_w);
      if (!p) return null;
      local = h.node.worldToLocal(_l.copy(p)); // into the half's own turning frame: de-spun
      if (yours) {
        const r = Math.hypot(local.x, local.y);
        if (r > 1) local.x *= (r + 1) / r, local.y *= (r + 1) / r; // down to the floor (the rim is down)
      }
    } else if (e.bodiless && e.room) {
      const r = C.rooms.get(e.room);
      if (!r?.drum || r.half !== spec.id || r.seg == null) return null;
      // In the room the sim has them in, side by side along its floor.
      const step = (2 * Math.PI) / D.sides, dk = D.decks.find((d) => d.id === r.ring);
      const n = hash(e.key), x = r.x[0] + 1 + ((n % 97) / 97) * (r.x[1] - r.x[0] - 2);
      const y = -dk.floorR, a = r.seg * step;
      local = _l.set(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), (r.z[0] + r.z[1]) / 2);
    } else return null;
    const r = Math.hypot(local.x, local.y);
    if (local.z < spec.z[0] - 0.5 || local.z > spec.z[1] + 0.5 || r > D.belt.to || r < D.hub.r - 1) return null;
    const mid = (spec.corridor[0] + spec.corridor[1]) / 2;
    return { row: local.z < mid ? 'fore' : 'aft', a: Math.atan2(local.x, -local.y), pr: this.planR(r) };
  }

  /** Each frame while shown: the people where they are, their bubbles; four times a second the damage. */
  frame(dt) {
    if (!this.on) return;
    const h = this.half();
    if (!h) return;
    const you = this.sv.possession.cur?.key, sel = this.sv.sel;
    const seen = new Set();
    for (const e of this.sv.entries) {
      if (e.ship || e.craft) continue;
      const at = this.placeOf(e, h);
      if (!at) continue;
      seen.add(e.key);
      let f = this.figs.get(e.key);
      if (!f) f = this.figure(e);
      const [x, y] = this.pt(at.row, at.a, at.pr);
      f.g.setAttribute('transform', `translate(${f1(x)},${f1(y)}) rotate(${f1((at.a * 180) / Math.PI)})`);
      f.g.classList.toggle('sel', e.key === sel);
      f.g.classList.toggle('you', e.key === you);
      const need = this.sv.needOf(e);
      const txt = need ? need.icon : '';
      if (f.need !== txt) {
        f.need = txt;
        f.bubble.style.display = txt ? '' : 'none';
        f.bubbleText.textContent = txt;
        f.bubbleTitle.textContent = need ? `${e.name ?? e.job}: short of ${need.label.toLowerCase()}` : '';
      }
    }
    for (const [k, f] of this.figs) if (!seen.has(k)) f.g.remove(), this.figs.delete(k);
    if ((this.t -= dt) <= 0) (this.t = 0.25), this.damage(h);
    if ((this.crowdT -= dt) <= 0) (this.crowdT = 1), this.crowdFrame();
  }

  /** The counted crew (crew-life.mjs `placed`, sim.mjs `placed`), once a second: in each room of this half, so many
   *  small figures in their departments' colours, dimmer than the named; those asleep lying in its bunks, tier on tier;
   *  the rest standing on its floor. More than the cell can show: a "+N" in it. Those waiting for room are among them
   *  (the room's card says how many). They are not people you can pick: click the room. */
  crowdFrame() {
    const P = this.G.crew?.placed?.();
    if (!P) return;
    for (const [id, c] of this.cellAt) {
      const o = P.get(id);
      const n = Math.round(o?.n ?? 0), z = Math.min(n, Math.round(o?.asleep ?? 0));
      const cols = n ? colours(o.dept, n, this.G.crew.D.departments) : [];
      const sig = `${n}|${z}|${cols.join()}`;
      const cur = this.crowds.get(id);
      if (cur?.sig === sig) continue;
      cur?.g.remove();
      if (!n) {
        this.crowds.delete(id);
        continue;
      }
      this.crowds.set(id, { g: this.crowdRoom(c, cols, z), sig });
    }
  }

  /** One room's counted crew: `cols` a colour each (the sleepers first), `z` of them asleep. */
  crowdRoom({ row, k, r0, r1 }, cols, z) {
    const g = el('g', {}, this.crowd);
    const step = (2 * Math.PI) / this.D.sides, a = k * step;
    const width = step * r1 * 0.86; // the floor's width in px, a little in from the walls
    const place = (u, v, href, col, cls) => {
      const q = a + u / r1, [x, y] = this.pt(row, q, r1 - v);
      el('use', { href, transform: `translate(${f1(x)},${f1(y)}) rotate(${f1((q * 180) / Math.PI)})`, class: cls, style: `color:${col}` }, g);
    };
    let shown = 0;
    // Asleep: in bunks two abreast (or as many as fit), from the floor up, four tiers to a deck.
    const abreast = Math.max(1, Math.floor(width / 19)), tiers = Math.max(1, Math.floor((r1 - r0 - 8) / 13));
    for (let i = 0; i < z && i < abreast * tiers; i++, shown++) {
      const col = i % abreast, tier = Math.floor(i / abreast);
      place((col - (abreast - 1) / 2) * 19, 3 + tier * 13, '#w-z', cols[i], 'w-z');
    }
    // Awake: standing on the floor side by side, in front of the bunks.
    const slots = Math.max(1, Math.floor(width / 9)), up = cols.length - z;
    for (let i = 0; i < up && i < slots; i++, shown++) place((i - (Math.min(up, slots) - 1) / 2) * 9, 0, '#w-p', cols[z + i], 'w-p');
    const more = cols.length - shown;
    if (more > 0) {
      const [x, y] = this.pt(row, a, r0 + 9);
      el('text', { x: f1(x), y: f1(y), class: 'w-more' }, g).textContent = `+${more}`;
    }
    return g;
  }

  /** A person's figure: a head and body in their department's colour, feet at the origin, standing up the plan (-y),
   *  turned by the caller so their feet are to the rim. */
  figure(e) {
    const g = el('g', { class: 'w-fig', 'data-key': e.key, style: `--c:${DEPTS[e.dept] ?? DEPTS.crew}` }, this.people);
    el('title', {}, g).textContent = `${e.name ?? e.job}${e.name ? ` · ${e.job}` : ''}`;
    el('rect', { x: -7, y: -40, width: 14, height: 42, class: 'w-hit' }, g); // an easier target than the figure itself
    el('ellipse', { cx: 0, cy: -1, rx: 6, ry: 2, class: 'w-shadow' }, g);
    el('path', { d: 'M-4.5,0 L-3.5,-13 L-5,-13 L-5.5,-26 Q0,-30 5.5,-26 L5,-13 L3.5,-13 L4.5,0 Z', class: 'w-body' }, g);
    el('circle', { cx: 0, cy: -31, r: 4.6, class: 'w-head' }, g);
    const bubble = el('g', { class: 'w-bubble', transform: 'translate(0,-50)' }, g);
    el('rect', { x: -11, y: -10, width: 22, height: 19, rx: 9 }, bubble);
    el('path', { d: 'M-3,9 L0,14 L3,9 Z' }, bubble);
    const bubbleTitle = el('title', {}, bubble);
    const bubbleText = el('text', { x: 0, y: 4 }, bubble);
    bubble.style.display = 'none';
    const f = { g, bubble, bubbleText, bubbleTitle, need: '' };
    this.figs.set(e.key, f);
    return f;
  }

  /** The rooms' damage, as integrity.mjs keeps it (`nodes` by room id), and the open holes (`h.drum`). */
  damage(h) {
    const ship = this.G.ship, A = ship?.N?.air;
    if (!ship || !A) return;
    const look = (poly, n) => {
      const vent = n.holes.some((x) => !x.sealed);
      poly.classList.toggle('vent', vent);
      poly.classList.toggle('thin', !vent && n.air < A.unsafe);
      poly.classList.toggle('hurt', !vent && n.air >= A.unsafe && n.health < 60);
    };
    // Damage control's job (a fire, a fault, a leak: damage.mjs) flickers in its room; the room whose card is open is
    // outlined.
    const job = this.G.dc?.job, jobRoom = job?.room?.id ?? null, picked = this.sv.roomOpen ? this.sv.roomId : null;
    for (const [id, poly] of this.cells) {
      const n = ship.node(id);
      if (n) look(poly, n);
      poly.classList.toggle('fire', id === jobRoom);
      poly.classList.toggle('picked', id === picked);
    }
    for (const [id, polys] of this.rings) {
      const n = ship.node(id);
      if (n) for (const p of polys) look(p, n);
    }
    const open = (ship.holes ?? []).filter((x) => x.drum && x.drum.hid === h.spec.id && !x.sealed);
    const key = open.map((x) => x.drum.key + x.drum.at?.x).join('|');
    if (key === this.holeKey) return;
    this.holeKey = key;
    this.holes.replaceChildren();
    const step = (2 * Math.PI) / this.D.sides, mid = (h.spec.corridor[0] + h.spec.corridor[1]) / 2;
    for (const x of open) {
      const at = x.drum.at;
      if (!at) continue;
      // The hole's point in its segment's frame (floor at y = -floorR), turned to its segment.
      const a = x.drum.seg * step + Math.atan2(at.x, -at.y), r = Math.hypot(at.x, at.y);
      const z = x.drum.b?.z ? (x.drum.b.z[0] + x.drum.b.z[1]) / 2 : mid;
      const [px, py] = this.pt(z < mid ? 'fore' : 'aft', a, this.planR(Math.min(r, this.D.belt.to)));
      const g = el('g', { class: 'w-hole', transform: `translate(${f1(px)},${f1(py)}) rotate(${f1((a * 180) / Math.PI)})` }, this.holes);
      el('path', { d: 'M0,-14 L4,-4 L14,-6 L6,2 L10,12 L0,6 L-10,12 L-6,2 L-14,-6 L-4,-4 Z' }, g);
    }
  }
}

/** `n` colours for a room's counted crew, from its share by department (`dept`: id → people, fractions): each
 *  department (its collar's colour, crew.mjs DEPTS) its whole share and the remainders largest first, in the departments' order, so a room's figures
 *  change only when its numbers do. */
function colours(dept, n, depts) {
  const tot = Object.values(dept).reduce((a, x) => a + x, 0) || 1;
  const ids = Object.keys(dept).sort();
  const whole = ids.map((d) => Math.floor((dept[d] / tot) * n));
  let left = n - whole.reduce((a, x) => a + x, 0);
  ids.map((d, i) => [i, (dept[d] / tot) * n - whole[i]]).sort((x, y) => y[1] - x[1]).forEach(([i]) => left-- > 0 && whole[i]++);
  return ids.flatMap((d, i) => Array(whole[i]).fill(DEPTS[depts[d]?.collar] ?? DEPTS.crew));
}

/** A small, steady number from a string (where in a room a bodiless person stands). */
function hash(s) {
  let n = 7;
  for (let i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) >>> 0;
  return n;
}

/** Whether ship-frame point `p` is in a drum (a half's z, out from the hub): the ship view leaves those people to the
 *  wheel, so no dot whizzes round. */
export function inDrum(C, p) {
  const D = C.L.drum;
  if (!D) return false;
  const r = Math.hypot(p.x, p.y);
  return r > D.hub.r + 0.5 && r < D.belt.to + 1 && D.halves.some((h) => p.z >= h.z[0] - 0.5 && p.z <= h.z[1] + 0.5);
}

export { USE_NAME };
