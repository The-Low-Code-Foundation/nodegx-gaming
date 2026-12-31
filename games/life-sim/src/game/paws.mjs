// How dogs and cats get about (round 26): round things and round people, never through them. page.mjs moves the
// household's own with it (at home and out on a walk), outside.mjs a neighbour's dog.
//   `trot`  one frame's worth of the way to a point: straight there when that is clear, else by the walk map; people in
//           the way are gone round
//   `makeWay` a step away from somebody who comes too close
//   `heelOf` where a dog walks beside someone: whichever side has room, behind them where neither has
import * as THREE from 'three';

const ROOM = 0.19, APART = 0.42; // from its middle: to things, and to the middle of a person (metres)
const STEP = 0.05, TURNS = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.75, -1.75, 2.2, -2.2];
const PATIENCE = 2.5; // seconds without getting nearer before it squeezes past somebody
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Is there room all along the line from `a` to `b`? (Where it stands may be tight: from there, any way out will do.)
function clear(grid, a, b, room = ROOM) {
  const d = flat(a, b), n = Math.ceil(d / 0.08) || 1;
  for (let i = 1; i <= n; i++) {
    if ((d * i) / n < 0.12) continue;
    if (grid.roomAt({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n }) < room) return false;
  }
  return true;
}

// What each one has in mind: { way, goal, side (the turn it chose), best (the nearest it has been), held (seconds held up), push (seconds left of squeezing past), beside (the side it walks on) }.
const minds = new WeakMap();
const mindOf = (mesh) => minds.get(mesh) ?? minds.set(mesh, { way: [], goal: null, side: 0, best: Infinity, held: 0, push: 0, beside: 1 }).get(mesh);
export const forget = (mesh) => minds.delete(mesh);

// Moves `mesh` towards `goal` for `dt` seconds at `v` metres a second. `people`: the middles of those to go round.
// Gives { moved (metres), left (metres still to go), x, z (the way it went) }.
export function trot(mesh, goal, grid, dt, v, people = []) {
  const m = mindOf(mesh), p = mesh.position, from = { x: p.x, z: p.z };
  if (!m.goal || flat(m.goal, goal) > 0.6) Object.assign(m, { best: Infinity, held: 0 });
  if (!m.goal || flat(m.goal, goal) > 0.12 || !m.way.length) {
    m.goal = new THREE.Vector3(goal.x, 0, goal.z);
    m.way = clear(grid, p, goal) ? [m.goal] : grid.path(new THREE.Vector3(p.x, 0, p.z), m.goal);
  }
  m.push = Math.max(0, m.push - dt);
  let left = v * dt;
  for (let k = 0; left > 1e-5 && m.way.length && k < 60; k++) {
    const next = m.way[0], d = flat(p, next);
    if (d < 0.02) { m.way.shift(); continue; }
    const step = Math.min(STEP, left, d), dir = Math.atan2(next.x - p.x, next.z - p.z);
    left -= step;
    const near = m.push > 0 ? [] : people.filter((q) => flat(q, p) < 1.1);
    let turn = 0;
    if (near.length) {
      let least = Infinity;
      turn = null;
      for (const a of TURNS) {
        // A little way on, and the step itself: not nearer to anybody it is close to already.
        let cost = Math.abs(a) + (a * m.side < 0 ? 0.8 : 0);
        for (const f of [step, 0.18, 0.36]) {
          if (f > d && f > step) continue;
          const c = { x: p.x + Math.sin(dir + a) * f, z: p.z + Math.cos(dir + a) * f };
          for (const q of near) { const to = flat(q, c); if (to < Math.min(APART, flat(q, p) - 0.001)) cost += f === step ? 100 : 6; }
          if (a && grid.roomAt(c) < Math.min(ROOM, grid.roomAt(p))) cost += 100;
        }
        if (cost < least) (least = cost), (turn = a);
      }
      if (least >= 100) turn = null;
    }
    if (turn === null) break; // nowhere to go but into somebody: it waits
    m.side = turn;
    (p.x += Math.sin(dir + turn) * step), (p.z += Math.cos(dir + turn) * step);
    if (turn) m.off = true;
    else if (m.off) (m.off = false), (m.way = clear(grid, p, m.goal) ? [m.goal] : grid.path(new THREE.Vector3(p.x, 0, p.z), m.goal));
  }
  const rest = flat(p, m.goal), moved = flat(p, from);
  // (Held up is standing still or going to and fro; beside someone who walks, the point it is off to moves on with them.)
  if (rest < m.best - 0.1 || moved > v * dt * 0.3) (m.best = Math.min(m.best, rest)), (m.held = 0);
  else if (rest > 0.15 && people.some((q) => flat(q, p) < 0.8)) m.held += dt;
  if (m.held > PATIENCE) Object.assign(m, { held: 0, best: Infinity, push: 0.9 });
  return { moved, left: rest, x: p.x - from.x, z: p.z - from.z };
}

// Out from under somebody's feet: a step away from anyone who has come too close (their owner turning round). True if it moved.
export function makeWay(mesh, grid, dt, people) {
  const p = mesh.position, q = people.filter((c) => flat(c, p) < APART - 0.02).sort((a, b) => flat(a, p) - flat(b, p))[0];
  if (!q) return false;
  const dir = Math.atan2(p.x - q.x, p.z - q.z), step = Math.min(1.8 * dt, APART - flat(q, p)), here = grid.roomAt(p);
  for (const a of TURNS) {
    if (Math.abs(a) > 1.5) break;
    const c = { x: p.x + Math.sin(dir + a) * step, z: p.z + Math.cos(dir + a) * step }, on = { x: p.x + Math.sin(dir + a) * 0.15, z: p.z + Math.cos(dir + a) * 0.15 };
    if (grid.roomAt(on) < Math.min(ROOM, here) || people.some((o) => o !== q && flat(o, c) < Math.min(APART, flat(o, p)))) continue;
    (p.x = c.x), (p.z = c.z);
    return true;
  }
  return false;
}

// Beside `sim` as it walks: [ahead, to its left], the first with room, starting with the side it is on already.
export function heelOf(mesh, sim, grid, people = [], ahead = 0.3) {
  const m = mindOf(mesh), r = sim.group.rotation.y, at = (f, s) => new THREE.Vector3(sim.position.x + Math.sin(r) * f + Math.cos(r) * s, 0, sim.position.z + Math.cos(r) * f - Math.sin(r) * s);
  const b = m.beside;
  for (const [f, s] of [[ahead, 0.55 * b], [ahead - 0.45, 0.5 * b], [ahead, -0.55 * b], [ahead - 0.45, -0.5 * b], [-0.65, 0.2 * b], [-0.65, -0.2 * b], [-0.9, 0]]) {
    const c = at(f, s);
    if (grid.roomAt(c) < ROOM || people.some((q) => q !== sim.position && flat(q, c) < APART)) continue;
    if (Math.abs(s) > 0.4) m.beside = Math.sign(s);
    return c;
  }
  return new THREE.Vector3(mesh.position.x, 0, mesh.position.z); // no room by them: where it is, till there is some
}
