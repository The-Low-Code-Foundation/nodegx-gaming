// The town's streets as a map (round 23): where the roads run, which side to drive on, how to get from one place to
// another, and where a car may park. Sums only: streets.mjs draws it, driving.mjs drives on it, and `node` can check it.
//
//   Three roads run left to right (`ROWS`, by z) and three up and down (`COLS`, by x). High Street, in the middle, runs
//   on past both ends: to your own street on the left, and to the shops on the right.
//   To add a road: a number in ROWS or COLS, its name in strings.mjs (`town.row.N`, `town.col.N`), and what stands along
//   it in streets.mjs BUILDINGS.
//
// Everyone drives on the left, as on Sunny Lane. A heading is an angle `turn` with (sin turn, cos turn) the way it points.
export const COLS = [-38, 0, 38];
export const ROWS = [-36, 0, 36];
export const MAIN = 1; // the row that runs on to the edges of the town
export const ROAD = { half: 4.4, pavement: 2.4, lane: 1.3, park: 3.45, curve: 5, stop: 10.4 };
export const TOWN_SIZE = { w: 108, d: 88 };
export const EDGE = 62; // where High Street leaves the picture
export const FRONT = ROAD.half + ROAD.pavement; // from the middle of a road to the line of the fronts

// The junctions, and the two ends of High Street.
export const NODES = new Map();
for (const [r, z] of ROWS.entries()) for (const [c, x] of COLS.entries()) NODES.set(`${c}${r}`, { id: `${c}${r}`, x, z, next: [] });
NODES.set('west', { id: 'west', x: -EDGE, z: ROWS[MAIN], next: [], end: true });
NODES.set('east', { id: 'east', x: EDGE, z: ROWS[MAIN], next: [], end: true });
const link = (a, b) => (NODES.get(a).next.push(b), NODES.get(b).next.push(a));
for (const r of ROWS.keys()) for (const c of COLS.keys()) {
  if (c + 1 < COLS.length) link(`${c}${r}`, `${c + 1}${r}`);
  if (r + 1 < ROWS.length) link(`${c}${r}`, `${c}${r + 1}`);
}
link('west', `0${MAIN}`);
link(`${COLS.length - 1}${MAIN}`, 'east');

const H = ROAD.half;
// The roads as rectangles, for "is this on the road".
export const ROAD_RECTS = [
  ...ROWS.map((z, r) => ({ x0: r === MAIN ? -EDGE - 30 : COLS[0] - H, x1: r === MAIN ? EDGE + 30 : COLS.at(-1) + H, z0: z - H, z1: z + H })),
  ...COLS.map((x) => ({ x0: x - H, x1: x + H, z0: ROWS[0] - H, z1: ROWS.at(-1) + H }))
];
export const onRoad = (x, z, pad = 0) => ROAD_RECTS.some((r) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad);
export const onPavement = (x, z) => !onRoad(x, z) && onRoad(x, z, ROAD.pavement);

// The zebra crossings: one over each arm of every junction, in line with the pavements, and one in the middle of High
// Street between the café and the park gate. { x, z, w, d, across: 'x' | 'z' (the way people walk over it) }
export const CROSSINGS = [];
const beyond = H + ROAD.pavement / 2;
for (const n of NODES.values()) for (const id of n.end ? [] : n.next) {
  const to = NODES.get(id), dx = Math.sign(to.x - n.x), dz = Math.sign(to.z - n.z);
  CROSSINGS.push({ x: n.x + dx * beyond, z: n.z + dz * beyond, w: dx ? ROAD.pavement : H * 2, d: dx ? H * 2 : ROAD.pavement, across: dx ? 'z' : 'x' });
}
CROSSINGS.push({ x: -19, z: ROWS[MAIN], w: 2.8, d: H * 2, across: 'z' });
const onCrossing = (x, z) => CROSSINGS.some((c) => Math.abs(x - c.x) < c.w / 2 && Math.abs(z - c.z) < c.d / 2);
// What a step costs someone on foot: the road is for crossing, at a crossing when there is one near.
export const footing = (x, z) => (onRoad(x, z) ? (onCrossing(x, z) ? 1 : 5) : onPavement(x, z) ? 1 : 1.4);

// ---- driving along it ----
export const along = (a, b) => {
  const A = NODES.get(a), B = NODES.get(b), L = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / L, uz = (B.z - A.z) / L;
  return { a, b, x: A.x, z: A.z, L, ux, uz, lx: uz, lz: -ux, turn: Math.atan2(ux, uz) };
};
// A point `t` metres along a leg, `side` metres to the left of its middle.
export const pointOn = (leg, t, side = ROAD.lane) => ({ x: leg.x + leg.ux * t + leg.lx * side, z: leg.z + leg.uz * t + leg.lz * side, turn: leg.turn });
// The bend at a junction, from one leg into the next (a curve, or straight over).
function bend(one, two, steps = 10) {
  const T = ROAD.curve, P = pointOn(one, one.L - T), Q = pointOn(two, T);
  if (one.ux === two.ux && one.uz === two.uz) return [P, Q];
  const n = NODES.get(one.b), C = { x: n.x + (one.lx + two.lx) * ROAD.lane, z: n.z + (one.lz + two.lz) * ROAD.lane };
  return Array.from({ length: steps + 1 }, (_, i) => {
    const k = i / steps, a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k;
    return { x: P.x * a + C.x * b + Q.x * c, z: P.z * a + C.z * b + Q.z * c };
  });
}
// A line of points as a path to drive: `at(s)`, s metres along it.
export function pathOf(points) {
  const pts = points.filter((p, i) => !i || Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) > 1e-4), sum = [0];
  for (let i = 1; i < pts.length; i++) sum.push(sum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  return {
    pts, length: sum.at(-1),
    at(s) {
      s = Math.max(0, Math.min(s, sum.at(-1)));
      let i = 1;
      while (i < pts.length - 1 && sum[i] < s) i++;
      const p = pts[i - 1], q = pts[i], k = (s - sum[i - 1]) / (sum[i] - sum[i - 1] || 1);
      return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, turn: Math.atan2(q.x - p.x, q.z - p.z) };
    },
    // How far along it the point nearest (x, z) is, looking on from `from`.
    nearest(x, z, from = 0, reach = Infinity) {
      let best = from, least = Infinity;
      for (let i = 1; i < pts.length; i++) {
        if (sum[i] < from || sum[i - 1] > from + reach) continue;
        const p = pts[i - 1], q = pts[i], len = sum[i] - sum[i - 1], k = Math.max(0, Math.min(1, ((x - p.x) * (q.x - p.x) + (z - p.z) * (q.z - p.z)) / (len * len))), s = sum[i - 1] + len * k;
        const d = Math.hypot(p.x + (q.x - p.x) * k - x, p.z + (q.z - p.z) * k - z);
        if (d < least && s >= from) (least = d), (best = s);
      }
      return best;
    }
  };
}
// One piece of the traffic's way: along a leg from its bend, and round the bend into the next.
const pieces = new Map();
export function piece(a, b, c) {
  const key = `${a}>${b}>${c}`;
  if (!pieces.has(key)) pieces.set(key, pathOf([pointOn(along(a, b), ROAD.curve), ...bend(along(a, b), along(b, c))]));
  return pieces.get(key);
}

// The leg someone at (x, z) heading `turn` is on: the nearest road, the way they are pointing.
export function legAt(x, z, turn = null, ends = true) {
  let best = null, least = Infinity;
  for (const n of NODES.values()) for (const id of n.next) {
    if (!ends && (n.end || NODES.get(id).end)) continue;
    const leg = along(n.id, id), t = (x - leg.x) * leg.ux + (z - leg.z) * leg.uz, side = (x - leg.x) * leg.lx + (z - leg.z) * leg.lz;
    const out = Math.max(0, -t, t - leg.L), facing = turn == null ? (side > 0 ? 1 : -1) : Math.cos(turn - leg.turn);
    const d = Math.abs(side) + out * 2 + (1 - facing) * (turn == null ? 0.5 : 6);
    if (d < least) (least = d), (best = { leg, t: Math.max(0, Math.min(leg.L, t)), side });
  }
  return best;
}
// Where a car may stand at the kerb near `t` on a leg: clear of the junctions, the crossings and `taken` cars ([{x, z}]),
// with room to pull in and out again (`gap` metres from middle to middle).
export function kerbSpot(leg, t, taken = [], gap = 10.5) {
  const ok = (s) => {
    if (s < ROAD.stop + 1 || s > leg.L - ROAD.stop - 1) return false;
    const p = pointOn(leg, s, ROAD.park);
    return !CROSSINGS.some((c) => Math.abs(p.x - c.x) < c.w / 2 + (leg.ux ? 3 : 1) && Math.abs(p.z - c.z) < c.d / 2 + (leg.uz ? 3 : 1)) && !taken.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < (Math.abs((o.x - p.x) * leg.lx + (o.z - p.z) * leg.lz) < 1 ? gap : 1));
  };
  for (let k = 0; k < leg.L; k += 0.5) for (const s of [t + k, t - k]) if (ok(s)) return { leg, t: s, ...pointOn(leg, s, ROAD.park) };
  return null;
}
// The way by road from a pose to `goal` ({ leg, t } at a kerb, or { end: 'west' | 'east' }), never turning round in the
// road: { path, nodes } or null.
export function route(from, goal) {
  const here = legAt(from.x, from.z, from.turn), last = goal.leg ?? along(goal.end === 'west' ? `0${MAIN}` : `${COLS.length - 1}${MAIN}`, goal.end);
  const same = here.leg.a === last.a && here.leg.b === last.b, stopAt = goal.leg ? goal.t : last.L;
  let nodes = null;
  if (same && stopAt > here.t + 7) nodes = [here.leg.a, here.leg.b];
  else {
    // Shortest first, by (came from, at).
    const open = [{ list: [here.leg.a, here.leg.b], d: here.leg.L - here.t }], seen = new Set();
    while (open.length && !nodes) {
      open.sort((p, q) => p.d - q.d);
      const { list, d } = open.shift(), at = list.at(-1), was = list.at(-2);
      if (was === last.a && at === last.b && list.length > 2) nodes = list;
      else if (!seen.has(`${was}>${at}`)) {
        seen.add(`${was}>${at}`);
        for (const id of NODES.get(at).next) if (id !== was && (!NODES.get(id).end || (id === last.b))) open.push({ list: [...list, id], d: d + along(at, id).L });
      }
    }
  }
  if (!nodes) return null;
  const legs = nodes.slice(1).map((b, i) => along(nodes[i], b)), pts = [], ease = (k) => k * k * (3 - 2 * k);
  // Out of the kerb (or wherever the car is) into the lane over the first few metres.
  const t0 = here.t, one = legs.length === 1, into = one ? Math.min(8, (stopAt - t0) / 2) : Math.min(8, stopAt - ROAD.curve - 0.3);
  const out = one ? Math.min(8, stopAt - t0 - (goal.leg ? into : 0)) : Math.min(8, Math.max(1.5, legs[0].L - ROAD.curve - t0));
  for (let i = 0; i <= 8; i++) pts.push(pointOn(legs[0], t0 + (out * i) / 8, here.side + (ROAD.lane - here.side) * ease(i / 8)));
  for (let i = 1; i < legs.length; i++) pts.push(...bend(legs[i - 1], legs[i]));
  const end = legs.at(-1);
  if (goal.leg) for (let i = 0; i <= 10; i++) pts.push(pointOn(end, stopAt - into + (into * i) / 10, ROAD.lane + (ROAD.park - ROAD.lane) * ease(Math.min(1, i / 8))));
  else pts.push(pointOn(end, stopAt));
  // Points that would go back on themselves (a start past the bend) are left out.
  const fwd = [pts[0]];
  for (const p of pts.slice(1)) if (Math.hypot(p.x - fwd.at(-1).x, p.z - fwd.at(-1).z) > 0.05) fwd.push(p);
  return { path: pathOf(fwd), nodes };
}
