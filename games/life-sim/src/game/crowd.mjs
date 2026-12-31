// People walking round each other (round 25). The walk map (ground.mjs) knows things; this knows who else is about.
// `mindPeople` moves everyone who is walking, once a frame: it looks a little ahead at where the others will be, and picks
// a heading and a pace that keep them apart, close to the way they were going. Who stands in the way is walked round; when
// there is no room for that, one of two who walk steps out of the other's way and waits, and someone standing is asked to
// move over (`l.inWay`, page.mjs `makeRoom`). As a last resort, after a few seconds, the two squeeze past each other, so
// that nobody ever stands there for good.
//   what it leaves alone: two who are doing something together (they mean to be close), someone waiting for a car
//   (`sim.wait`), someone lying down, and the few steps in and out between a chair and its table
import * as THREE from 'three';

const NEAR = 3; // how far off someone starts to matter (metres)
const AHEAD = 2.2; // and how far ahead they look (seconds)
const APART = 0.58, SEATED = 0.45; // the room kept between the middles of two bodies; from one who is sitting
const PET = 0.42; // from a dog or a cat
const STEP = 0.07; // the longest step of time worked out in one go
const TURNS = [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.15, -1.15, 1.6, -1.6];
const PACES = [1, 0.55];
const WAITS = 25; // how long somebody busy at the thing they want is waited for (seconds)
const PATIENCE = 1.2, ENOUGH = 4.5; // seconds held up before another way is looked for, and before squeezing past
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// What each walker has in mind: { vx, vz (how they last moved), side (the turn they chose), off (they have left their way),
// held (seconds without getting nearer), rest (the shortest the way has been), goal, squeeze (seconds left of it), rounds (how often another way was looked for),
// yields, to (seconds left of letting `to` by), again (seconds to the next look for a place to do that),
// waits (seconds waited for somebody busy where they are going) }.
const minds = new WeakMap();
export const mindOf = (l) => minds.get(l) ?? minds.set(l, { vx: 0, vz: 0, side: 0, off: false, held: 0, rest: Infinity, goal: null, squeeze: 0, rounds: 0, yields: 0, again: 0, waits: 0, to: null }).get(l);

const lengthOf = (s) => s.path.reduce((sum, q, i) => sum + flat(q, i ? s.path[i - 1] : s.position), 0);
// How far `p` is from the line from `a` to `b`.
function away(a, b, p) {
  const x = b.x - a.x, z = b.z - a.z, k = THREE.MathUtils.clamp(((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1), 0, 1);
  return Math.hypot(a.x + x * k - p.x, a.z + z * k - p.z);
}
const partnerOf = (l) => l.doing?.other ?? null;
const lying = (l) => l.sim.state === 'sleep' || l.sim.state === 'splash';
const idle = (l) => !l.doing && (l.sim.state === 'idle' || l.sim.state === 'fidget');
// Who stands (not sits) where the thing `s` is off to is used from.
function standingAt(s, others) {
  const seat = s.chair?.item === s.using ? s.chair.seat : null, spots = [s.path.at(-1), s.using.spot, seat?.stand].filter(Boolean);
  return others.find((e) => !e.walks && !e.pet && !['walk', 'sit', 'standing-up'].includes(e.o.sim.state) && spots.some((q) => flat(q, e.o.sim.position) < 0.42));
}
// Between a chair and its table there is one way only.
const atChair = (s) => !!s.chair && Math.hypot(s.position.x - s.chair.seat.stand.x, s.position.z - s.chair.seat.stand.z) < 0.75;

// `people`: everyone about, [life], each with its `place`; `dt` in seconds of the game. `paws` (round 26): the pets on
// the floor, [{ at, place, owner, bed }]: gone round as someone standing is, but by who walks them or is seeing to them.
export function mindPeople(dt, people, paws = []) {
  if (!(dt > 0)) return;
  const there = new Map();
  for (const l of people) (there.get(l.place) ?? there.set(l.place, []).get(l.place)).push(l);
  const n = Math.min(12, Math.ceil(dt / STEP)), h = dt / n;
  for (const [place, all] of there) for (let k = 0; k < n; k++) for (const l of all) if (l.sim.state === 'walk') stepOf(l, all, place.grid, h, paws.filter((w) => w.place === place && w.owner !== l && (!l.doing?.item || l.doing.item !== w.bed)));
  for (const l of people) l.sim.stepped = true;
}

function stepOf(l, all, grid, h, paws) {
  const s = l.sim, m = mindOf(l), p = s.position, target = s.path[0], goal = s.path.at(-1);
  if (!target || s.wait || atChair(s)) {
    Object.assign(m, { vx: 0, vz: 0, side: 0, held: 0 });
    return s.walkOn(h);
  }
  // Off somewhere else now.
  if (!m.goal || flat(m.goal, goal) > 0.05) Object.assign(m, { goal: goal.clone(), side: 0, off: false, held: 0, rest: Infinity, squeeze: 0, rounds: 0, yields: 0, waits: 0 }), (l.inWay = null);
  const with_ = partnerOf(l), others = [];
  for (const o of all) {
    if (o === l || o === with_ || partnerOf(o) === l || lying(o)) continue;
    const d = flat(o.sim.position, p);
    if (d < NEAR) others.push({ o, d, x: o.sim.position.x - p.x, z: o.sim.position.z - p.z, walks: o.sim.state === 'walk' && !o.sim.wait, m: minds.get(o), apart: o.sim.state === 'sit' ? SEATED : APART });
  }
  for (const w of paws) {
    const d = flat(w.at, p);
    if (d < NEAR) others.push({ o: { sim: { position: w.at, state: 'pet', path: [] } }, d, x: w.at.x - p.x, z: w.at.z - p.z, walks: false, m: null, apart: PET, pet: true });
  }
  m.squeeze = Math.max(0, m.squeeze - h);
  if (!others.length || m.squeeze > 0) {
    if (m.off) back(s, m, grid);
    return go(l, m, h, null, 1);
  }
  // Off to use a thing, with somebody standing just where it is used from: idle, they are asked to move over; busy (a chat),
  // they are waited for, a little way off.
  const on = s.using && standingAt(s, others);
  if (on && idle(on.o) && on.d < 2.5) l.inWay = on.o;
  if (on && on.d < 1.15 && (m.waits += h) < WAITS && !m.yields) return Object.assign(m, { vx: 0, vz: 0, side: 0, held: 0 }), s.walkOn(h, null, 0);
  if (!on) m.waits = 0;
  // Letting somebody by: to the place they chose for it (the way there is before the rest of theirs), and wait.
  if (m.yields > 0) {
    m.yields = Math.max(0, m.yields - h);
    const q = m.to.sim, gone = m.to.place !== l.place || q.state !== 'walk' || q.path.every((c, i) => away(i ? q.path[i - 1] : q.position, c, p) > 0.62);
    if (gone && flat(q.position, p) > 0.62) m.yields = 0;
    if (!m.yields) m.rest = Infinity, m.held = 0, back(s, m, grid);
    else if (s.path.length === 1) return Object.assign(m, { vx: 0, vz: 0, side: 0, held: 0 }), s.walkOn(h, null, 0);
  }
  // Someone is standing just where they were going, with nothing there to use: near enough.
  const last = flat(goal, p), taken = others.find((e) => !e.walks && !e.pet && flat(e.o.sim.position, goal) < e.apart - 0.05);
  if (taken && last < 0.75 && !s.using) {
    s.path = [];
    return s.walkOn(h);
  }
  const dir = Math.atan2(target.x - p.x, target.z - p.z), to = flat(target, p), here = grid.roomAt(p);
  let best = null, least = Infinity;
  look: for (const pace of PACES) for (const turn of TURNS) {
    const v = s.walkSpeed * pace, a = dir + turn, vx = Math.sin(a) * v, vz = Math.cos(a) * v;
    let cost = Math.abs(turn) * 0.55 + (1 - pace) * 0.9 + Math.abs(turn - m.side) * (turn * m.side < 0 ? 0.3 : 0.12);
    for (const e of others) {
      // (Let by: as close as a body allows.)
      const first = e.m?.yields > 0 && e.m.to === l, apart = first ? 0.42 : e.apart;
      const wx = vx - (e.walks && e.m ? e.m.vx : 0), wz = vz - (e.walks && e.m ? e.m.vz : 0), w2 = wx * wx + wz * wz;
      // When they are nearest, and how near.
      const until = Math.min(AHEAD, s.path.length === 1 ? to / v : AHEAD), t = w2 < 1e-6 ? 0 : THREE.MathUtils.clamp((e.x * wx + e.z * wz) / w2, 0, first ? 0.35 : until);
      const near = Math.hypot(e.x - wx * t, e.z - wz * t);
      // (Closer already: only what brings them nearer still counts, or neither could ever step away.)
      if (near < Math.min(apart, e.d - 0.004)) cost += ((apart - near) / apart) * (4.5 / (0.5 + t));
      // Meeting head on, both keep to the right.
      if (e.walks && turn < 0 && near < e.apart + 0.15 && e.m && e.m.vx * vx + e.m.vz * vz < 0) cost += 0.12;
    }
    // Not into things: what a step that way leaves of the room there is here (straight on, the way has seen to that).
    // (Nor past the end of the way: what stands behind it is no matter.)
    if (turn || m.off) for (const f of s.path.length === 1 && !turn ? [0.25, 0.5].filter((f) => f < to) : [0.25, 0.5]) {
      const room = grid.roomAt({ x: p.x + Math.sin(a) * f, z: p.z + Math.cos(a) * f }), want = Math.min(0.2, f < to ? 0.2 : here);
      if (room < want) cost += (want - room) * 22 * (f < 0.3 ? 1.5 : 1);
    }
    if (cost < least) (least = cost), (best = { turn, pace, vx, vz });
    if (cost === 0) break look; // straight on, and nobody in the way
  }
  // Held up: every way on is into somebody. They stand, and then think again.
  const blocked = least > 2.6, rest = lengthOf(s);
  if (blocked) Object.assign(m, { vx: 0, vz: 0 });
  if (rest < m.rest - 0.2) (m.rest = rest), (m.held = 0);
  else m.held += h;
  const inFront = others.filter((e) => e.d < 1.1 && Math.cos(Math.atan2(e.x, e.z) - dir) > 0.3).sort((a, b) => a.d - b.d)[0];
  if (!on) l.inWay = m.held > PATIENCE && inFront && !inFront.walks && !inFront.pet ? inFront.o : null;
  if (m.held > PATIENCE * (1 + m.rounds) && m.rounds < 2 && !m.yields) {
    m.rounds++;
    // (They have come some way off theirs: from here, first.)
    if (m.off) back(s, m, grid);
    round(s, m, others, grid);
  }
  // Two who walk: whoever has somewhere near to stand out of the other's way goes there. (Not the one being let by.)
  if (m.held > 0.7 && !m.yields && inFront?.walks && inFront.m && !inFront.m.yields && !others.some((e) => e.m?.yields > 0 && e.m.to === l) && (m.again -= h) <= 0) {
    m.again = 0.5;
    const mine = pocket(l, inFront.o, others, grid), theirs = pocket(inFront.o, l, [], grid);
    if (mine && !(theirs && theirs.far < mine.far)) (s.path = [...mine.way, goal]), Object.assign(m, { yields: 7, to: inFront.o, off: true });
  }
  // (Of two who hold each other up, one goes first.)
  if (m.held > ENOUGH + (s.id % 3) * 0.7) Object.assign(m, { held: 0, rest: Infinity, rounds: 0, yields: 0, squeeze: 1.6 }), (l.inWay = null);
  if (blocked) return s.walkOn(h, null, 0);
  if (best.turn) m.off = true;
  m.side = best.turn;
  // Past a turn of the way while going round: on to the next.
  if (best.turn && to < 0.4 && s.path.length > (m.yields ? 2 : 1)) s.path.shift();
  go(l, m, h, best.turn ? dir + best.turn : null, best.pace);
}

// One step, `heading` (null: straight at the next turn of the way) at `pace`.
function go(l, m, h, heading, pace) {
  const s = l.sim, x = s.position.x, z = s.position.z;
  s.walkOn(h, heading, pace);
  if (s.state !== 'walk') return void Object.assign(m, { vx: 0, vz: 0, side: 0, goal: null }), (l.inWay = null);
  if (heading === null) m.side = 0;
  (m.vx = (s.position.x - x) / h), (m.vz = (s.position.z - z) / h);
}

// Somewhere near for `l` to stand while `o` goes by: off `o`'s way, and not got to through `o` or anybody else. The nearest:
// { way, far (metres to it) }, or null.
function pocket(l, o, others, grid) {
  const p = l.sim.position, q = o.sim, line = [q.position, ...q.path];
  let best = null;
  for (const r of [0.5, 0.9, 1.4, 2, 2.8]) {
    for (let k = 0; k < 16; k++) {
      const c = new THREE.Vector3(p.x + Math.sin(k * 0.3927) * r, 0, p.z + Math.cos(k * 0.3927) * r);
      if (!grid.free(c) || line.some((b, i) => i && away(line[i - 1], b, c) < 0.66) || others.some((e) => flat(e.o.sim.position, c) < 0.6)) continue;
      const way = grid.path(p, c);
      let far = 0, ok = true;
      way.forEach((b, i) => {
        const a = i ? way[i - 1] : p;
        far += flat(a, b);
        // (Nearer to them than now: it goes past them.)
        if (away(a, b, q.position) < Math.min(0.5, flat(p, q.position) - 0.05)) ok = false;
      });
      if (ok && far < r * 1.8 && (!best || far < best.far)) best = { way, far };
    }
    if (best) return best;
  }
  return null;
}

// Clear of them: on from here by the way there is now (the old one may be on the other side of a thing).
function back(s, m, grid) {
  m.off = false;
  s.path = grid.path(s.position, s.path.at(-1));
}

// Another way, with those who stand about here in it. (Kept only if it really goes round them.)
function round(s, m, others, grid) {
  const still = others.filter((e) => !e.walks), goal = s.path.at(-1);
  if (!still.length) return;
  const at = still.map((e) => e.o.sim.position), r = 0.2;
  at.forEach((q, k) => grid.stand(`person${k}`, new THREE.Box3(new THREE.Vector3(q.x - r, 0, q.z - r), new THREE.Vector3(q.x + r, 1.6, q.z + r))));
  const way = grid.path(s.position, goal);
  at.forEach((q, k) => grid.stand(`person${k}`, null));
  let from = s.position, clear = true;
  for (const q of way) {
    const n = Math.ceil(flat(from, q) / 0.1) || 1;
    for (let i = 1; i <= n && clear; i++) {
      const c = { x: from.x + ((q.x - from.x) * i) / n, z: from.z + ((q.z - from.z) * i) / n };
      if (grid.roomAt(c) < 0.02 || at.some((o) => flat(o, c) < 0.3)) clear = flat(c, goal) < 0.35;
    }
    from = q;
  }
  if (clear) (s.path = way), (m.off = false), (m.rest = lengthOf(s));
}
