// Out in the town (round 23): the traffic, the household's own car to drive about in, and the townspeople out for a walk.
// The map is roads.mjs, the scenery streets.mjs, and page.mjs says who is where (`car`: at home, away, and with whom).
//   steering   the arrow keys (or W A S D, or the buttons on a touch screen), or a click: on a road, to go and park
//              there; on a door, a gate or a signpost, to go there and in
//   nobody is ever hit: every car, yours too, brakes for anyone on the road and for the car in front; someone on foot
//              waits for a car that is in their way. Kerbs, parked cars and buildings stop yours.
import * as THREE from 'three';
import { carFleet, CAR_KINDS, CAR_COLOURS, longOf } from '../cars.mjs';
import { townKerb } from '../streets.mjs';
import { NODES, ROAD, ROAD_RECTS, EDGE, along, piece, pointOn, route, legAt, kerbSpot, onRoad, onPavement } from './roads.mjs';

export const TOWN_OFFERS = (() => {
  const look = { id: 'lookIn', act: 'interact', clip: 'mc_breathe', minutes: 6, gives: { fun: 35 }, free: false, icon: '👀' };
  const go = (id, travel, icon) => ({ id, act: 'travel', travel, minutes: 1, gives: {}, free: false, icon });
  return {
    town_home: [go('goHome', 'home', '🏠'), go('goStreet', 'street', '🏘️')],
    town_shops: [go('goShops', 'shops', '🛍️')],
    town_park: [go('goPark', 'park', '🌳')],
    town_cafe: [{ id: 'buyCocoa', act: 'interact', clip: 'mc_drink', hand: 'mug', minutes: 12, gives: { hunger: 20, fun: 25, energy: 8 }, cost: 3, free: false, icon: '☕' }, look],
    town_bakery: [{ ...look, id: 'smellBread', minutes: 6, gives: { fun: 45 }, icon: '👃' }, look],
    town_vet: [look],
    town_office: [look],
    townCar: [{ id: 'getInCar', act: 'interact', clip: 'mc_breathe', minutes: 0.4, gives: {}, free: false, icon: '🚗' }],
    // The ways out of the other places, into the town.
    toShops: [go('goTown', 'town', '🗺️')], wayHome: [go('goTown', 'town', '🗺️')], Door_1: [go('goTown', 'town', '🗺️')], busStop: [go('goTown', 'town', '🗺️')]
  };
})();
export const GO_TOWN = { id: 'goTown', act: 'travel', travel: 'town', minutes: 1, gives: {}, icon: '🗺️', free: false };
export const TOWN_ICONS = { home: '🏘️', shops: '🛍️', park: '🌳', office: '🏢', vet: '🐾', cafe: '☕', bakery: '🥐' };
const DRIVING = { id: 'driving', act: 'drive', minutes: 60, gives: { fun: 20 }, icon: '🚗', free: false };
const TRAFFIC = 6, WALKERS = 5;
const KEYS = { ArrowUp: 'go', w: 'go', W: 'go', ArrowDown: 'back', s: 'back', S: 'back', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
const LONG = Object.fromEntries(CAR_KINDS.map((k) => [k, longOf(k)])); // half a car's length
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Anyone about to step into a car waits for it to go by. `people`: those on foot in one street; `cars`: what moves there,
// { x, z, turn, v, long }; `grid`: the street's, so that nobody goes round a car into a lamp. (Round 24: every street's: the town's, the home street's and the shops'.)
const waited = new WeakMap(); // seconds they have stood there
export function mindCars(dt, people, cars, grid) {
  for (const l of people) {
    const p = l.sim.position, next = l.sim.state === 'walk' ? l.sim.path[0] : null;
    let wait = false, by = null;
    if (next) {
      // Where they will be `f` metres further on, round the bends of their way.
      const further = (f) => {
        let at = p;
        for (const q of l.sim.path) {
          const d = Math.hypot(q.x - at.x, q.z - at.z);
          if (d >= f) return { x: at.x + ((q.x - at.x) * f) / d, z: at.z + ((q.z - at.z) * f) / d };
          (f -= d), (at = q);
        }
        return at;
      }, places = [p, further(0.5), further(1)];
      for (const c of cars) {
        // How far a point is from the car, or from where it is about to be (metres; below 0: in it).
        const sin = Math.sin(c.turn), cos = Math.cos(c.turn), side = (q) => Math.abs((q.x - c.x) * cos - (q.z - c.z) * sin), fwd = (q) => (q.x - c.x) * sin + (q.z - c.z) * cos;
        const gap = (q) => Math.max(side(q) - 0.95, fwd(q) > 0 ? fwd(q) - c.long - Math.abs(c.v) * 1.1 : -fwd(q) - c.long);
        // (Someone in front of a car that is coming walks on: it is the car that stops.)
        if (Math.abs(c.v) > 0.05 && side(p) < 1.35 && fwd(p) > c.long - 0.2) continue;
        const near = Math.min(gap(places[1]), gap(places[2]));
        if (near < 0.4 && near < gap(p) - 0.02) (wait = true), (by = c);
      }
    }
    l.sim.wait = wait;
    waited.set(l, wait ? (waited.get(l) ?? 0) + dt : 0);
    // A car that has stopped for good in their way (it has them right in front of it): a new way, with it standing there,
    // and any other that has stopped near by.
    if (wait && waited.get(l) > 5 && Math.abs(by.v) < 0.05) {
      const boxes = cars.filter((c) => c === by || (Math.abs(c.v) < 0.05 && Math.hypot(c.x - p.x, c.z - p.z) < 14)).map((c) => {
        const sin = Math.abs(Math.sin(c.turn)), cos = Math.abs(Math.cos(c.turn)), hx = sin * (c.long + 0.3) + cos * 1.2, hz = cos * (c.long + 0.3) + sin * 1.2;
        return new THREE.Box3(new THREE.Vector3(c.x - hx, -1, c.z - hz), new THREE.Vector3(c.x + hx, 1.5, c.z + hz));
      });
      // (Where they were going is under one: here will do.)
      const goal = l.sim.path.at(-1);
      if (boxes.some((b) => b.containsPoint(goal))) l.sim.path = [];
      else {
        boxes.forEach((b, k) => grid.stand(`stopped${k}`, b));
        l.sim.path = grid.path(p, goal);
        boxes.forEach((b, k) => grid.stand(`stopped${k}`, null));
      }
      waited.set(l, 0);
    }
  }
}

export function makeDriving(g) {
  const { $, t, household, car, lives, everyone, npcs, toast } = g;
  let town = null, clock = 0;
  const fleet = carFleet(TRAFFIC + 2), m = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(), at = new THREE.Vector3();
  const put = (kind, i, p, colour, lit, s = 1) => fleet.put(kind, i, m.compose(at.set(p.x, s < 1 ? -50 : 0, p.z), q.setFromAxisAngle(UP, p.turn), size.setScalar(s)), colour, lit);
  // The household's: a slot of each kind (hidden but for the one they have), and a box round it to click on.
  const slots = Object.fromEntries(CAR_KINDS.map((k) => [k, fleet.add(k)]));
  const own = { state: 'away', x: 0, z: 0, turn: 0, v: 0, steer: 0, kind: null, item: null };
  const box = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.9, 5).translate(0, 0.95, 0), new THREE.MeshBasicMaterial({ visible: false }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2f9e5b, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.visible = false;
  let driver = null; // { l, d (what their to-do list says), auto: { path, s, goal, then } | null, wait }
  const held = new Set(); // the keys (and touch buttons) held down
  const showOwn = () => {
    const kind = household.car?.kind;
    for (const k of CAR_KINDS) put(k, slots[k], own, k === kind ? CAR_COLOURS[household.car.colour] ?? 0xffffff : null, k === kind && own.state === 'driving' ? 1 : 0, k === kind && (own.state === 'parked' || own.state === 'driving') ? 1 : 0.0001);
    own.kind = kind;
    box.visible = own.state === 'parked';
    box.position.set(own.x, 0, own.z), (box.rotation.y = own.turn);
  };
  const at2 = (f, s) => ({ x: own.x + Math.sin(own.turn) * f + Math.cos(own.turn) * s, z: own.z + Math.cos(own.turn) * f - Math.sin(own.turn) * s }); // f forward, s to the left

  // ---- the traffic ----
  let cars = [];
  const locks = new Map(); // a junction: the car crossing it
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const ways = (a, b) => NODES.get(b).next.filter((id) => id !== a && !NODES.get(id).end);
  function startTraffic() {
    const legs = [];
    for (const n of NODES.values()) if (!n.end) for (const id of n.next) if (!NODES.get(id).end) legs.push([n.id, id]);
    const colours = Object.values(CAR_COLOURS), kinds = ['hatch', 'estate', 'hatch', 'camper', 'estate', 'hatch'];
    for (let k = 0; k < TRAFFIC; k++) {
      const [a, b] = legs.splice(Math.floor(Math.random() * legs.length), 1)[0], kind = kinds[k % kinds.length];
      const c = { kind, i: fleet.add(kind), a, b, c: pick(ways(a, b)), s: 6 + Math.random() * 8, v: 0, long: LONG[kind], still: 0 };
      cars.push(c), Object.assign(c, piece(c.a, c.b, c.c).at(c.s)), put(kind, c.i, c, pick(colours), 1);
    }
  }
  // The nearest thing in a car's way (metres from its bumper), or Infinity: people on the road, and other cars, looked
  // for along the way it is going to go (`way(k)`: where its middle will be in k metres), round the bends too.
  const dots = (p, long) => [-1, 0, 1].map((k) => ({ x: p.x + Math.sin(p.turn) * k * (long - 0.95), z: p.z + Math.cos(p.turn) * k * (long - 0.95) }));
  function ahead(c, way, reach = 13) {
    const near = (o) => Math.hypot(o.x - c.x, o.z - c.z) < reach + 6, long = c.long;
    const others = [...cars, ...(own.state === 'driving' && !own.kerb ? [own] : [])].filter((o) => o !== c && near(o)).flatMap((o) => dots(o, o.long));
    // (Someone who has stopped to let it by is only in its way once they are right in front: it can pass them with room
    // to spare. Were it to stop for them too, they would wait for each other for ever.)
    const people = walkers.filter((p) => near(p) && (!p.wait || Math.hypot(p.x - c.x, p.z - c.z) < long + 1));
    if (!others.length && !people.length) return Infinity;
    for (let k = long; k < reach + long; k += 0.6) {
      const q = way(k);
      if (others.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < (c.still > 6 ? 1.6 : 1.8))) return k - long - 0.95;
      if (people.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < (o.wait ? 1.3 : c === own ? 1.5 : 1.9))) return k - long - 0.6;
    }
    return Infinity;
  }
  // The traffic's way: along its piece, then straight on. Yours: along the route, or as the wheels are turned.
  const wayOf = (c) => {
    const p = piece(c.a, c.b, c.c);
    return (k) => {
      const over = c.s + k - p.length, e = p.at(c.s + k);
      return over > 0 ? { x: e.x + Math.sin(e.turn) * over, z: e.z + Math.cos(e.turn) * over } : e;
    };
  };
  const wayOfOwn = (back) => {
    const a = driver.auto;
    if (a) return (k) => a.path.at(a.s + k);
    const bend = Math.tan(own.steer) / 2.6, dir = back ? -1 : 1;
    return (k) => {
      let x = own.x, z = own.z, h = own.turn;
      for (let i = 0; i < 8; i++) (h += (bend * dir * k) / 8), (x += (Math.sin(h) * dir * k) / 8), (z += (Math.cos(h) * dir * k) / 8);
      return { x, z };
    };
  };
  // Who is on the road (someone on the pavement stops nobody).
  let walkers = [];
  function look() {
    walkers = everyone.filter((l) => l.present && l.place === town && !l.inCar).map((l) => ({ l, x: l.sim.position.x, z: l.sim.position.z, wait: l.sim.wait })).filter((p) => onRoad(p.x, p.z, 0.15));
  }
  const speedFor = (gap, most) => (gap < 1.4 ? 0 : Math.min(most, Math.sqrt(2 * 5 * (gap - 1.2))));
  function drive(c, dt) {
    const p = piece(c.a, c.b, c.c), straight = along(c.a, c.b).L - 2 * ROAD.curve, line = straight - 5.4;
    let want = c.s > straight - 9 ? 4.2 : 6.5;
    const gap = ahead(c, wayOf(c));
    // One car at a time over a junction: wait at the line for it (and in the queue to the line).
    const mine = locks.get(c.b) === c;
    if (!mine && c.s < line + 0.5 && c.s > line - 8) {
      const yours = own.state === 'driving' && Math.hypot(own.x - NODES.get(c.b).x, own.z - NODES.get(c.b).z) < 8;
      if (!locks.has(c.b) && !yours && gap > line - c.s) locks.set(c.b, c);
      else want = Math.min(want, speedFor(line - c.s + 1.2, want));
    }
    want = Math.min(want, speedFor(gap, want));
    c.v += Math.sign(want - c.v) * Math.min(Math.abs(want - c.v), dt * (want < c.v ? 10 : 3));
    if (want === 0 && c.v < 0.3) c.v = 0;
    // (Two side by side, each waiting for the other: after a while the one in the lane goes by, a little closer.)
    c.still = c.v < 0.05 ? c.still + dt : 0;
    c.s += c.v * dt;
    if (c.s >= p.length) {
      c.s -= p.length, (c.a = c.b), (c.b = c.c), (c.c = pick(ways(c.a, c.b)));
      c.from = c.a;
    }
    if (c.from && c.s > 5 + c.long && locks.get(c.from) === c) locks.delete(c.from), (c.from = null);
    Object.assign(c, piece(c.a, c.b, c.c).at(c.s));
    put(c.kind, c.i, c, null, 1);
  }

  // ---- their own car ----
  const corners = (p) => [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1]].map(([f, s]) => ({ x: p.x + Math.sin(p.turn) * f * (own.long - 0.1) + Math.cos(p.turn) * s * 0.9, z: p.z + Math.cos(p.turn) * f * (own.long - 0.1) - Math.sin(p.turn) * s * 0.9 }));
  // Into the kerb: pushed back onto the road by as much as it went over it.
  function keepOn(p) {
    let hit = 0;
    for (let k = 0; k < 3; k++) for (const c of corners(p)) {
      if (onRoad(c.x, c.z)) continue;
      let best = null, least = Infinity;
      for (const r of ROAD_RECTS) {
        const x = Math.max(r.x0, Math.min(r.x1, c.x)), z = Math.max(r.z0, Math.min(r.z1, c.z)), d = Math.hypot(x - c.x, z - c.z);
        if (d < least) (least = d), (best = { x: x - c.x, z: z - c.z });
      }
      (p.x += best.x), (p.z += best.z), (hit = Math.max(hit, least));
    }
    return hit;
  }
  // How far into another car this one would be (0: clear of them all): each car as three circles along it.
  function into(p) {
    let deep = 0;
    const mine = dots(p, own.long);
    for (const o of [...town.town.parked, ...cars]) if (Math.hypot(o.x - p.x, o.z - p.z) < 7) for (const a of dots(o, LONG[o.kind])) for (const b of mine) deep = Math.max(deep, 1.85 - Math.hypot(a.x - b.x, a.z - b.z));
    return deep;
  }
  const overSomeone = (p) => walkers.some((w) => {
    const dx = w.x - p.x, dz = w.z - p.z;
    return Math.abs(dx * Math.sin(p.turn) + dz * Math.cos(p.turn)) < own.long + 0.35 && Math.abs(dx * Math.cos(p.turn) - dz * Math.sin(p.turn)) < 1.3;
  });
  function driveOwn(dt) {
    if (driver.leaving) return;
    // The last of the parking: eased in against the kerb.
    if (driver.ease) {
      const e = driver.ease, k = (e.k = Math.min(1, e.k + dt / 0.7)), f = k * k * (3 - 2 * k);
      Object.assign(own, { x: e.x + (e.goal.x - e.x) * f, z: e.z + (e.goal.z - e.z) * f, turn: e.turn + wrap(e.goal.turn - e.turn) * f, v: 0, steer: 0 });
      if (k === 1) (driver.ease = null), e.then();
      return;
    }
    const a = driver.auto;
    let want = 0, turn = 0, brake = 9;
    if (a) a.s = a.path.nearest(own.x, own.z, Math.max(0, a.s - 0.5), 8);
    const gap = ahead(own, wayOfOwn(held.has('back') || own.v < -0.05));
    if (a) {
      // By itself, to where they clicked: along the way by road, steering for a point a little further on.
      const left = a.path.length - a.s, look = a.s + 2.4 + own.v * 0.35, end = a.path.at(look), past = Math.max(0, look - a.path.length), aim = { x: end.x + Math.sin(end.turn) * past, z: end.z + Math.cos(end.turn) * past };
      const off = wrap(Math.atan2(aim.x - own.x, aim.z - own.z) - own.turn), further = a.path.at(a.s + 7);
      turn = Math.max(-0.62, Math.min(0.62, Math.atan2(2 * 2.6 * Math.sin(off), Math.max(1.6, Math.hypot(aim.x - own.x, aim.z - own.z)))));
      want = Math.abs(wrap(further.turn - own.turn)) > 0.35 ? 4 : 8;
      if (!a.goal.end) want = Math.min(want, Math.sqrt(2 * 2.6 * Math.max(0, left - 0.1)));
      // Out of the kerb once nobody is coming along the lane.
      const here = legAt(own.x, own.z, own.turn);
      // (In at the kerb means wholly in: with its nose out, whoever is coming must stop for it.)
      own.kerb = own.v < 0.1 && here.side > 3.2;
      if (own.kerb && left > 4 && cars.some((c) => {
        const f = (c.x - own.x) * here.leg.ux + (c.z - own.z) * here.leg.uz, side = (c.x - here.leg.x) * here.leg.lx + (c.z - here.leg.z) * here.leg.lz;
        return side > 0 && side < 2.6 && f < 9 && f > (c.v < 0.1 ? -7 : -26);
      })) want = 0;
      // Its turn at the junction, as everyone's.
      const next = junction(own);
      // (Not while something is in its way before the line: whoever is beside it in the lane goes first.)
      if (next && next.left > 0 && next.left < 9) {
        const clear = want > 0 && gap > next.left;
        if (locks.get(next.id) === own && !own.v && !clear) locks.delete(next.id);
        if (!locks.has(next.id) && clear) locks.set(next.id, own);
        if (locks.get(next.id) !== own) want = Math.min(want, speedFor(next.left + 1.2, want));
      }
      if (left < 0.35 || (left < 1.2 && own.v < 0.15 && gap > 3)) return arrivedAt();
    } else {
      const go = (held.has('go') ? 1 : 0) - (held.has('back') ? 1 : 0), side = (held.has('left') ? 1 : 0) - (held.has('right') ? 1 : 0);
      want = go > 0 ? 9.5 : go < 0 ? (own.v > 0.2 ? 0 : -2.6) : 0;
      if (!go) brake = 2.2;
      turn = side * (0.6 - Math.min(0.34, Math.abs(own.v) * 0.036));
    }
    const room = speedFor(gap, Math.abs(want));
    if (room < Math.abs(want)) (want = Math.sign(want) * room), (brake = 11);
    own.v += Math.sign(want - own.v) * Math.min(Math.abs(want - own.v), dt * (Math.abs(want) < Math.abs(own.v) ? brake : 3.6));
    if (!want && Math.abs(own.v) < 0.08) own.v = 0;
    own.steer += Math.max(-dt * 2.6, Math.min(dt * 2.6, turn - own.steer));
    const p = { x: own.x, z: own.z, turn: own.turn + ((own.v * Math.tan(own.steer)) / 2.6) * dt };
    (p.x += Math.sin(p.turn) * own.v * dt), (p.z += Math.cos(p.turn) * own.v * dt);
    const kerb = keepOn(p);
    if (kerb > 0.002) own.v *= Math.max(0, 1 - dt * 5);
    const deep = into(p);
    // (Driving itself, it knows its way is clear: after a few seconds against a parked car's corner it goes on by.)
    driver.stuck = a && deep > 0 && gap > 4 ? (driver.stuck ?? 0) + dt : 0;
    if ((deep > 0 && driver.stuck < 3 && deep > into(own) - 1e-4) || (overSomeone(p) && own.v)) return void (own.v = 0);
    Object.assign(own, p);
    if (own.v > 0.1) own.kerb = false;
    if (locks.size) for (const [id, c] of locks) if (c === own) { const n = NODES.get(id); if (passed(n)) locks.delete(id); }
    // Off the end of High Street: home on the left, the shops on the right.
    if (!a && Math.abs(own.x) > EDGE - 4) (driver.auto = { goal: { end: own.x < 0 ? 'west' : 'east' }, to: own.x < 0 ? 'home' : 'shops' }), arrivedAt();
  }
  const junction = (p) => {
    const { leg, t: s } = legAt(p.x, p.z, p.turn), n = NODES.get(leg.b);
    return n.end ? null : { id: n.id, left: leg.L - ROAD.stop - s };
  };
  const passed = (n) => (n.x - own.x) * Math.sin(own.turn) + (n.z - own.z) * Math.cos(own.turn) < -(own.long + 3) || Math.hypot(n.x - own.x, n.z - own.z) > 16;
  const dropLocks = () => { for (const [id, c] of locks) if (c === own) locks.delete(id); };

  // Off to somewhere: `to` one of the town's ways in, or `spot` on a road. `entry`: what they are going there for.
  function driveTo(to, { spot = null, entry = null, out = !!to } = {}) {
    if (!driver) return false;
    if (driver.leaving) return true; // out of the town already
    driver.ease = null;
    if (to === 'shops') g.shopsPlace(); // (built while they drive there)
    const taken = [...town.town.parked], goal = to === 'home' ? { end: 'west' } : to === 'shops' ? { end: 'east' } : to ? townKerb(to, taken) : spot;
    const way = goal && route(own, goal);
    if (!way) return false;
    dropLocks();
    driver.auto = { path: way.path, s: 0, goal, to, entry, out };
    ring.visible = !goal.end;
    if (!goal.end) ring.position.set(goal.x, 0.02, goal.z);
    return true;
  }
  // To the kerb, and out.
  function pullOver(entry = null) {
    if (driver.leaving) return true;
    const here = legAt(own.x, own.z, own.turn, false);
    for (const [leg, s] of [[here.leg, here.t + 9], [here.leg, here.t + 2]]) {
      const spot = kerbSpot(leg, s, town.town.parked);
      if (spot && (spot.t > here.t + 3 || Math.hypot(spot.x - own.x, spot.z - own.z) < 0.6)) return Math.hypot(spot.x - own.x, spot.z - own.z) < 0.6 ? getOut(entry) : driveTo(null, { spot, entry, out: true });
    }
    // No room before the junction: the next street that has some.
    for (const id of NODES.get(here.leg.b).next) if (id !== here.leg.a && !NODES.get(id).end) {
      const spot = kerbSpot(along(here.leg.b, id), 14, town.town.parked);
      if (spot && driveTo(null, { spot, entry, out: true })) return true;
    }
    return false;
  }
  function arrivedAt() {
    const a = driver.auto, l = driver.l;
    driver.auto = null;
    ring.visible = false;
    if (a.goal.end) {
      // Out of the town by road: home (it parks outside their door), or to the shops.
      const to = a.goal.end === 'east' ? 'shops' : a.entry?.offer.travel ?? 'home';
      driver.leaving = true;
      own.v = 0;
      return Promise.resolve(to === 'shops' ? g.shopsPlace() : null).then(() => driver?.l === l && leaveTown(l, to, a.entry));
    }
    // Neatly against the kerb.
    driver.ease = { x: own.x, z: own.z, turn: own.turn, goal: a.goal, k: 0, then: () => a.out && getOut(a.entry ?? (a.to === 'park' ? { offer: TOWN_OFFERS.town_park[0], by: 'you' } : null)) };
  }
  function stopDriving() {
    const l = driver.l;
    driver = null;
    held.clear();
    dropLocks();
    ring.visible = false;
    l.inCar = false;
    l.doing = null;
    bar();
    return l;
  }
  function leaveTown(l, to, entry) {
    stopDriving();
    own.state = to === 'shops' ? 'shops' : 'away';
    showOwn();
    l.byCar = true;
    l.doing = { minutes: 0, waiting: 0, before: { ...l.needs }, ...(entry ?? { offer: { ...GO_TOWN, id: to === 'shops' ? 'goShops' : 'goHome', travel: to, icon: to === 'shops' ? '🛍️' : '🏠' }, by: 'you' }), started: false };
    l.travel(to);
    if (to === 'shops') l.byCar = false;
  }
  // Parked: a thing on the pavement's side to walk round, click on and get into.
  function park() {
    own.state = 'parked';
    own.v = own.steer = 0;
    const out = at2(0, 1.62), obj = new THREE.Object3D(), lx = Math.abs(Math.sin(own.turn)) > 0.5;
    obj.position.set(own.x, 0, own.z), (obj.rotation.y = own.turn);
    const hx = lx ? own.long : 0.95, hz = lx ? 0.95 : own.long;
    own.item = {
      name: 'TownCar', obj, use: { act: 'interact', label: t('town.car'), offers: 'townCar' }, half: new THREE.Vector3(0.95, 0.75, own.long),
      footprint: new THREE.Box3(new THREE.Vector3(own.x - hx, 0, own.z - hz), new THREE.Vector3(own.x + hx, 1.5, own.z + hz)),
      spot: new THREE.Vector3(out.x, 0, out.z), facing: Math.atan2(own.x - out.x, own.z - out.z)
    };
    box.userData.item = own.item;
    town.items.push(own.item);
    town.grid.block(own.item);
    showOwn();
  }
  function unpark() {
    const i = town.items.indexOf(own.item);
    if (i >= 0) town.items.splice(i, 1);
    if (own.item) town.grid.rebuild([...town.items, ...town.town.solid]);
    own.item = null;
  }
  function getOut(entry = null) {
    const l = stopDriving();
    park();
    // Beside the car, on the pavement, clear of anyone standing there.
    const p = own.item.spot.clone(), others = everyone.filter((o) => o !== l && o.present && o.place === town && !o.inCar);
    for (const k of [0, 0.7, -0.7, 1.4, -1.4]) {
      const s = at2(k, 1.62), free = !others.some((o) => Math.hypot(o.sim.position.x - s.x, o.sim.position.z - s.z) < 0.55);
      if (free) { p.set(s.x, 0, s.z); break; }
    }
    l.sim.position.copy(p);
    l.sim.group.rotation.y = own.item.facing + Math.PI;
    l.sim.finish();
    if (entry) l.queue.unshift({ offer: entry.offer, item: entry.item, by: entry.by, endsAt: entry.endsAt, why: entry.why });
    return true;
  }
  // Behind the wheel: `pose` where the car is.
  function getIn(l, pose = own) {
    if (driver || !household.car) return false;
    unpark();
    Object.assign(own, { x: pose.x, z: pose.z, turn: pose.turn, v: pose.v ?? 0, steer: 0, kerb: !pose.v, state: 'driving', long: LONG[household.car.kind] });
    Object.assign(car, { where: 'away', with: l });
    l.byCar = false;
    l.inCar = true;
    l.sim.finish();
    l.queue = l.queue.filter((e) => e.by === 'job');
    l.doing = { offer: DRIVING, by: 'you', started: true, minutes: 0, waiting: 0, length: Infinity, before: { ...l.needs } };
    driver = { l, d: l.doing, auto: null };
    held.clear();
    if (lives.includes(l)) l.count('driveTown');
    showOwn();
    bar();
    return true;
  }

  // ---- the bar while they drive: where to, the kerb, and the steering on a touch screen ----
  let barFor = null;
  function bar() {
    const on = !!driver && driver.l === g.sel, el = $('drive-bar'), key = on ? `${driver.l.name}` : null;
    if (key === barFor) return;
    barFor = key;
    el.hidden = !on;
    document.body.classList.toggle('at-the-wheel', on);
    if (!on) return void (el.innerHTML = '');
    const to = (id) => `<button data-to="${id}">${TOWN_ICONS[id]} ${t(`town.to.${id}`)}</button>`;
    el.innerHTML = `<b>🚗 ${t('town.driving', { name: driver.l.name })}</b><small>${t(g.touch() ? 'town.how.touch' : 'town.how')}</small>
      <div class="where">${to('home')}${to('shops')}${to('park')}<button class="go" id="drive-out">🅿️ ${t('town.getOut')}</button></div>
      <div class="pad" aria-hidden="true">${[['left', '◀'], ['back', '▼'], ['go', '▲'], ['right', '▶']].map(([k, c]) => `<button data-hold="${k}">${c}</button>`).join('')}</div>`;
    for (const b of el.querySelectorAll('[data-to]')) b.onclick = () => (b.blur(), driveTo(b.dataset.to) || toast(t('town.noWay')));
    $('drive-out').onclick = () => pullOver() || toast(t('town.noRoom'));
    for (const b of el.querySelectorAll('[data-hold]')) {
      b.onpointerdown = (e) => (e.preventDefault(), b.setPointerCapture?.(e.pointerId), steer(b.dataset.hold));
      b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => held.delete(b.dataset.hold);
      b.oncontextmenu = (e) => e.preventDefault();
    }
  }
  function steer(k) {
    if (!driver || driver.leaving || driver.l !== g.sel) return;
    if (driver.auto?.entry?.by === 'job') return;
    if (driver.auto) (driver.auto = null), dropLocks(), (ring.visible = false);
    held.add(k);
  }
  const key = (e, down) => {
    const k = KEYS[e.key];
    if (!k) return false;
    if (!down) return held.delete(k), false;
    if (!driver || driver.l !== g.sel) return false;
    e.preventDefault();
    if (!e.repeat || !held.has(k)) steer(k);
    return true;
  };
  addEventListener('blur', () => held.clear());
  // A click while they drive: a door, a gate, a sign: there and in; anywhere else: the nearest kerb to it.
  function click(ray) {
    if (!driver || driver.l !== g.sel) return false;
    for (const h of ray.intersectObjects([...town.town.hits, ...town.clickable, town.floor], false)) {
      const item = h.object.userData.item ?? h.object.userData.items?.[h.instanceId] ?? null;
      if (item?.use?.to) return driveTo(item.use.to) || toast(t('town.noWay')), true;
      if (h.object !== town.floor) continue;
      const near = legAt(h.point.x, h.point.z, null, false), spot = near && kerbSpot(near.leg, near.t, town.town.parked);
      if (!spot || !driveTo(null, { spot })) toast(t('town.noWay'));
      return true;
    }
    return true;
  }

  // ---- people out for a walk (the neighbours and colleagues who are free), while someone from the household is here ----
  let strollers = [], strollDay = -1;
  const PLACES_TO_GO = [[-30, -5.6], [-8, -5.8], [9, -5.6], [30, -5.6], [46, -5.6], [-46, -5.6], [-31, 5.6], [8, 5.7], [30, 5.6], [-43.6, -20], [-5.6, -18], [5.6, -20], [43.6, -20], [-24, -41.6], [16, -41.6], [32, -41.6], [-5.6, 20], [5.6, 22], [43.6, 20], [-43.6, 18], [-20, 30.4], [18, 30.4], [-20, 41.6], [22, 41.6], [19, 13], [12, 13]];
  function strollTick() {
    if (!town) return;
    const here = lives.some((l) => l.present && l.place === town), mins = g.minutes % 1440, open = mins >= 7.5 * 60 && mins < 21.5 * 60, day = Math.floor(g.minutes / 1440);
    const free = (o) => !lives.includes(o) && !o.carer && !o.shift && !g.workDayNow(o) && !g.isGuest(o) && !g.busy(o) && (!o.present || o.place === town);
    if (here && strollDay !== day) strollDay = day;
    const want = here && open ? npcs().filter(free).sort((a, b) => ((a.who * 7 + strollDay) % 13) - ((b.who * 7 + strollDay) % 13)).slice(0, WALKERS) : [];
    for (const o of npcs()) if (!want.includes(o) && o.present && o.place === town && !o.doing?.other && !g.busy(o)) g.vanish(o);
    const somewhere = () => {
      for (let k = 0; k < 12; k++) {
        const [x, z] = pick(PLACES_TO_GO), v = new THREE.Vector3(x, 0, z);
        if (town.grid.free(v) && !everyone.some((o) => o.present && o.place === town && o.sim.position.distanceTo(v) < 1)) return v;
      }
      return null;
    };
    for (const o of want) {
      if (!(o.present && o.place === town)) {
        g.appear(o, town, false);
        const v = somewhere();
        if (v) o.sim.position.copy(v);
      }
      if (!o.doing && !o.queue.length) {
        const point = somewhere();
        if (point) o.queue.push({ offer: { id: 'goHere', act: 'walk', minutes: 1, gives: {}, icon: '🚶' }, point, by: 'self' });
      }
    }
    strollers = want;
  }
  // Anyone about to step into a car waits for it to go by.
  function mind(dt) {
    mindCars(dt, everyone.filter((l) => l.present && l.place === town && !l.inCar), [...cars, ...(own.state === 'driving' ? [own] : [])], town.grid);
    for (const l of everyone) if (l.inCar && l.sim.wait) l.sim.wait = false;
  }

  return {
    own, cars, locks, get driver() { return driver; }, get town() { return town; }, get strollers() { return strollers; }, getIn, getOut, pullOver, driveTo, click, key, steer, held, into: () => into(own), dots, LONG, overSomeone: () => overSomeone(own),
    at: (l) => driver?.l === l,
    ready(p) {
      town = p;
      p.group.add(fleet.group, box, ring);
      startTraffic();
      const { doors } = p.town, way = (id) => (!id ? doors.home : doors[id] ?? doors.home);
      p.doorTo = (to) => way(to);
      p.doorFor = (from) => way(g.nameOf(from));
      box.userData.item = null;
      p.town.hits.push(box);
      for (const [id, it] of Object.entries(doors)) it.label?.set(`${TOWN_ICONS[id]} ${id === 'home' ? g.streetName() : t(`place.${id}`)}`, { home: '#2f6b4f', shops: '#24508a', park: '#3d7a3a' }[id] ?? '#56636e');
      showOwn();
    },
    // Someone came into the town: driving in from home or the shops, or on foot, with the car where they left it.
    came(l, from, drove) {
      if (drove || (own.state === 'shops' && car.with === l && from === g.places.shops)) {
        const west = from !== g.places.shops;
        getIn(l, { x: west ? -EDGE + 5 : EDGE - 5, z: west ? -ROAD.lane : ROAD.lane, turn: west ? Math.PI / 2 : -Math.PI / 2, v: 5 });
        // On into the town, to the first free kerb.
        const spot = kerbSpot(along(west ? '01' : '21', '11'), 14, town.town.parked);
        if (spot) driveTo(null, { spot });
        return;
      }
      if (own.state === 'away' && household.car && car.where === 'away' && car.with === l) {
        const spot = townKerb(g.nameOf(from), town.town.parked);
        if (spot) Object.assign(own, { x: spot.x, z: spot.z, turn: spot.turn, long: LONG[household.car.kind] }), park();
      }
    },
    // The car is not in the town any more (it went home, or was sold).
    gone() {
      if (driver) stopDriving();
      if (town) unpark();
      own.state = 'away';
      if (town) showOwn();
    },
    // Has the car been left at the shops by `l`, or does it wait in the town?
    left: () => own.state,
    done(l, offer) {
      if (offer.id === 'getInCar' && own.state === 'parked' && lives.includes(l)) driver ?? (own.next = l);
    },
    tick() {
      strollTick();
      bar();
      town?.town.tick();
    },
    frame(dt) {
      if (!town) return;
      if (own.next) { const l = own.next; own.next = null; if (l.place === town && own.state === 'parked') getIn(l); }
      if (driver) {
        const { l, d } = driver;
        // Something else on their list: a trip (work, home for a need that can't wait) is driven; anything else is got out for.
        if (driver.leaving);
        else if (l.doing !== d || l.queue.length) {
          const entry = l.doing !== d && l.doing ? l.doing : l.queue.length ? l.queue.shift() : null, to = entry?.offer.act === 'travel' ? entry.offer.travel : null;
          l.sim.finish();
          l.doing = d;
          // On the way to work already: nothing else comes first (they see to it there).
          const working = driver.auto?.entry?.by === 'job';
          if (!working) d.by = entry?.by === 'job' ? 'job' : 'you';
          const place = to && (town.town.doors[to] ? to : to === 'away' || to === 'town' ? null : 'home');
          if (!working && !(place && driveTo(place, { entry }))) pullOver(to === 'town' ? null : entry) || getOut(entry);
        } else if (l !== g.sel && !driver.auto) pullOver() || getOut();
      }
      if (g.view !== town && !driver) return;
      fleet.material.userData.night.value = g.night();
      // In small steps, so that nothing jumps at ⏭.
      for (let left = dt; left > 1e-4; left -= 0.05) {
        const step = Math.min(left, 0.05);
        clock += step;
        look();
        for (const c of cars) drive(c, step);
        if (driver) driveOwn(step);
      }
      mind(dt);
      if (driver) {
        driver.l.sim.position.set(own.x, 0, own.z), (driver.l.sim.group.rotation.y = own.turn);
        showOwn();
      }
      if (ring.visible) ring.scale.setScalar(1 + Math.sin(clock * 5) * 0.08);
    }
  };
}
