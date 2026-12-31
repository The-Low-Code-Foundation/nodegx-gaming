// Where a Sim may walk (round 24): a fine map of a place, made from the real shape of everything that stands in it, and
// the way from one point of it to another.
//
// Before this, each thing blocked the box round it (a tree its whole crown), and someone who started or ended inside such
// a box (getting up from a chair, standing at the sink) was given a straight line through whatever was between. Now every
// cell knows how far it is from the nearest thing, a step costs more the closer it is, and through a thing costs so much
// that any way round is taken first. There is always a way, and it is never a straight line for want of a better one.
//
// Two kinds of thing: one drawn by `furnish` (it has `instances`) blocks by its own triangles, from the ankles to the top
// of the head; anything else (a wall, a car, a building) by its `footprint` box.
import * as THREE from 'three';

const REACH = 0.36, FINE = 0.04; // how far round a thing the map looks; the grain a thing's shape is read at (metres)
const LOW = 0.05, HIGH = 1.65; // the heights that count
const FREE = 0.22, TIGHT = 0.15; // room for a body with its arms; for a body sideways on (from its middle)
const BIG = 6; // a thing longer than this (a building) blocks by its box
const TREE = /Tree|Willow|Pine/, LEAF = /leaf|leaves/i;

// What does not stand in anyone's way: rugs, puddles, grass. A shower or a bath does, though it is used from inside.
const passes = (it) => it.gone || it.side || (it.use?.walkable && !it.use.solid && !it.use.inside);
// A thing with no shape of its own to read: a wall, a car, a building.
const boxed = (it) => !it.instances?.length || Math.max(it.footprint.max.x - it.footprint.min.x, it.footprint.max.z - it.footprint.min.z) > BIG;

// The cells of a fine map a thing really covers, seen from above between LOW and HIGH; what it closes in counts too.
const _m = new THREE.Matrix4(), _t = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], _b = new THREE.Box3();
function shapeOf(it) {
  const parts = it.instances.filter(([mesh]) => !(TREE.test(it.name) && LEAF.test(`${mesh.material.name} ${mesh.name}`))), all = new THREE.Box3();
  for (const [mesh, i] of parts) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    mesh.getMatrixAt(i, _m);
    all.union(_b.copy(mesh.geometry.boundingBox).applyMatrix4(_m));
  }
  if (all.isEmpty()) return null;
  const x0 = all.min.x - 2 * FINE, z0 = all.min.z - 2 * FINE, C = Math.ceil((all.max.x - x0) / FINE) + 2, R = Math.ceil((all.max.z - z0) / FINE) + 2, on = new Uint8Array(C * R);
  const put = (x, z) => (on[Math.floor((z - z0) / FINE) * C + Math.floor((x - x0) / FINE)] = 1);
  for (const [mesh, i] of parts) {
    mesh.getMatrixAt(i, _m);
    const pos = mesh.geometry.attributes.position, ix = mesh.geometry.index, n = ix ? ix.count : pos.count;
    for (let k = 0; k < n; k += 3) {
      for (let j = 0; j < 3; j++) _t[j].fromBufferAttribute(pos, ix ? ix.getX(k + j) : k + j).applyMatrix4(_m);
      if (Math.max(_t[0].y, _t[1].y, _t[2].y) < LOW || Math.min(_t[0].y, _t[1].y, _t[2].y) > HIGH) continue;
      // The part of the triangle between the two heights.
      let poly = _t.map((v) => [v.x, v.y, v.z]);
      for (const [s, y] of [[1, LOW], [-1, HIGH]]) {
        const cut = [];
        poly.forEach((a, j) => {
          const b = poly[(j + 1) % poly.length], da = s * (a[1] - y), db = s * (b[1] - y);
          if (da >= 0) cut.push(a);
          if (da >= 0 !== db >= 0) cut.push(a.map((v, q) => v + ((b[q] - v) * da) / (da - db)));
        });
        poly = cut;
      }
      if (!poly.length) continue;
      // Its edges, then what is between them, a row at a time.
      let lo = Infinity, hi = -Infinity;
      for (let j = 0; j < poly.length; j++) {
        const a = poly[j], b = poly[(j + 1) % poly.length], steps = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / (FINE / 2)) || 1;
        for (let q = 0; q <= steps; q++) put(a[0] + ((b[0] - a[0]) * q) / steps, a[2] + ((b[2] - a[2]) * q) / steps);
        (lo = Math.min(lo, a[2])), (hi = Math.max(hi, a[2]));
      }
      for (let r = Math.floor((lo - z0) / FINE); r <= Math.floor((hi - z0) / FINE); r++) {
        const z = z0 + (r + 0.5) * FINE;
        let from = Infinity, to = -Infinity;
        for (let j = 0; j < poly.length; j++) {
          const a = poly[j], b = poly[(j + 1) % poly.length];
          if (a[2] > z === b[2] > z) continue;
          const x = a[0] + ((b[0] - a[0]) * (z - a[2])) / (b[2] - a[2]);
          (from = Math.min(from, x)), (to = Math.max(to, x));
        }
        for (let x = from; x <= to; x += FINE) put(x, z);
      }
    }
  }
  // Closed in (the middle of a table's legs is not somewhere to stand): whatever the outside can't reach.
  const out = new Uint8Array(C * R), stack = [0];
  out[0] = 1;
  while (stack.length) {
    const i = stack.pop(), c = i % C, r = (i - c) / C;
    for (const [nc, nr] of [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]]) {
      const n = nr * C + nc;
      if (nc >= 0 && nr >= 0 && nc < C && nr < R && !out[n] && !on[n]) (out[n] = 1), stack.push(n);
    }
  }
  return { x0, z0, C, R, out };
}

// `area`: { x0, z0, x1, z1 }, the edges of the place; `cell`: its grain; `fixed`: boxes that never go (walls, hedges);
// `footing(x, z)`: what a step there costs (the town: more on the road, but for a crossing).
export function walkMap({ x0: X0, z0: Z0, x1, z1, cell: CELL, fixed = [], footing = null }, items) {
  const cols = Math.ceil((x1 - X0) / CELL - 1e-6), rows = Math.ceil((z1 - Z0) / CELL - 1e-6), N = cols * rows;
  const clear = new Float32Array(N), wall = new Uint8Array(N), cost = new Float32Array(N), room = new Uint8Array(N);
  const foot = footing ? Float32Array.from({ length: N }, (_, i) => footing(X0 + ((i % cols) + 0.5) * CELL, Z0 + (Math.floor(i / cols) + 0.5) * CELL)) : null;
  const colOf = (x) => Math.min(cols - 1, Math.max(0, Math.floor((x - X0) / CELL))), rowOf = (z) => Math.min(rows - 1, Math.max(0, Math.floor((z - Z0) / CELL)));
  const cellAt = (x, z) => rowOf(z) * cols + colOf(x);

  // How far each cell near a thing is from it: { cells (in order), dist, wall }, read once a thing.
  const stamps = new WeakMap();
  function stampOf(it) {
    let s = stamps.get(it);
    if (s) return s;
    const near = new Map(), shape = boxed(it) ? null : shapeOf(it);
    if (shape) {
      const { x0, z0, C, R, out } = shape, solid = (c, r) => c >= 0 && r >= 0 && c < C && r < R && !out[r * C + c];
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        if (!solid(c, r)) continue;
        const x = x0 + (c + 0.5) * FINE, z = z0 + (r + 0.5) * FINE, edge = !(solid(c - 1, r) && solid(c + 1, r) && solid(c, r - 1) && solid(c, r + 1)), far = edge ? REACH : 0;
        if (x + far < X0 || x - far > x1 || z + far < Z0 || z - far > z1) continue;
        for (let q = rowOf(z - far); q <= rowOf(z + far); q++) for (let k = colOf(x - far); k <= colOf(x + far); k++) {
          const d = edge ? Math.max(0, Math.hypot(X0 + (k + 0.5) * CELL - x, Z0 + (q + 0.5) * CELL - z) - FINE / 2) : 0, i = q * cols + k;
          if (edge && d >= REACH) continue;
          if (!edge && Math.hypot(X0 + (k + 0.5) * CELL - x, Z0 + (q + 0.5) * CELL - z) > FINE) continue;
          if (d < (near.get(i) ?? Infinity)) near.set(i, d);
        }
      }
    } else {
      const b = it.footprint;
      if (b.max.x + REACH > X0 && b.min.x - REACH < x1 && b.max.z + REACH > Z0 && b.min.z - REACH < z1)
        for (let q = rowOf(b.min.z - REACH); q <= rowOf(b.max.z + REACH); q++) for (let k = colOf(b.min.x - REACH); k <= colOf(b.max.x + REACH); k++) {
          const x = X0 + (k + 0.5) * CELL, z = Z0 + (q + 0.5) * CELL, d = Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z));
          if (d < REACH) near.set(q * cols + k, d);
        }
    }
    const cells = Int32Array.from(near.keys()).sort();
    stamps.set(it, (s = { cells, dist: Float32Array.from(cells, (i) => near.get(i)), wall: !shape }));
    return s;
  }
  const priced = (c) => (c < TIGHT ? 400 : c < FREE ? 4 : c < 0.3 ? 1.3 : 1);
  const costOf = (i) => (wall[i] ? 100000 : priced(clear[i])) * (foot ? foot[i] : 1);
  // The room at a point between the cells' middles.
  function clearAt(x, z) {
    const u = Math.max(0, Math.min(cols - 1.001, (x - X0) / CELL - 0.5)), v = Math.max(0, Math.min(rows - 1.001, (z - Z0) / CELL - 0.5)), c = Math.floor(u), r = Math.floor(v), a = u - c, b = v - r, i = r * cols + c;
    return (clear[i] * (1 - a) + clear[i + 1] * a) * (1 - b) + (clear[i + cols] * (1 - a) + clear[i + cols + 1] * a) * b;
  }
  // What stands there now, but for the fixed boxes; and by name, what comes and goes (`stand`: a parked car).
  let list = [], rooms = false;
  const extra = new Map();
  function lay(it) {
    const s = stampOf(it);
    for (let k = 0; k < s.cells.length; k++) {
      const i = s.cells[k], d = s.dist[k];
      if (d < clear[i]) clear[i] = d;
      if (s.wall && d < 0.08) wall[i] = 1;
      cost[i] = costOf(i);
    }
    rooms = false;
  }
  function rebuild(now) {
    wall.fill(0);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) clear[r * cols + c] = Math.min(REACH, (Math.min(c, r, cols - 1 - c, rows - 1 - r) + 0.5) * CELL);
    for (let i = 0; i < N; i++) cost[i] = costOf(i);
    list = now.filter((it) => it.footprint && !passes(it));
    for (const it of [...fixed, ...extra.values(), ...list]) lay(it);
  }
  rebuild(items);

  // The places wide enough to stand about in (three square metres or more): a gap behind a sofa is not one.
  function findRooms() {
    room.fill(0);
    const seen = new Uint8Array(N), least = 3 / (CELL * CELL);
    for (let i = 0; i < N; i++) {
      if (seen[i] || clear[i] < TIGHT) continue;
      const all = [i];
      seen[i] = 1;
      for (let k = 0; k < all.length; k++) {
        const c = all[k] % cols, r = (all[k] - c) / cols;
        for (const [nc, nr] of [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]]) {
          const n = nr * cols + nc;
          if (nc >= 0 && nr >= 0 && nc < cols && nr < rows && !seen[n] && clear[n] >= TIGHT) (seen[n] = 1), all.push(n);
        }
      }
      if (all.length >= least) for (const n of all) room[n] = 1;
    }
    rooms = true;
  }

  // ---- the way ----
  const g = new Float32Array(N), came = new Int32Array(N), closed = new Uint8Array(N);
  let heapF = new Float32Array(4096), heapI = new Int32Array(4096), size = 0;
  function push(f, i) {
    if (size === heapF.length) {
      const F = new Float32Array(size * 2), I = new Int32Array(size * 2);
      F.set(heapF), I.set(heapI), (heapF = F), (heapI = I);
    }
    let k = size++;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heapF[p] <= f) break;
      (heapF[k] = heapF[p]), (heapI[k] = heapI[p]), (k = p);
    }
    (heapF[k] = f), (heapI[k] = i);
  }
  function pop() {
    const top = heapI[0], f = heapF[--size], i = heapI[size];
    let k = 0;
    for (;;) {
      let c = 2 * k + 1;
      if (c >= size) break;
      if (c + 1 < size && heapF[c + 1] < heapF[c]) c++;
      if (heapF[c] >= f) break;
      (heapF[k] = heapF[c]), (heapI[k] = heapI[c]), (k = c);
    }
    (heapF[k] = f), (heapI[k] = i);
    return top;
  }
  // What a straight line costs, in cells (Infinity: along a road, which is only crossed the way the search chose to).
  function line(ax, az, bx, bz, most) {
    const long = Math.hypot(bx - ax, bz - az), n = Math.ceil(long / (CELL / 2)), each = long / n / CELL;
    let sum = 0;
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * (k + 0.5)) / n, z = az + ((bz - az) * (k + 0.5)) / n, i = cellAt(x, z);
      if ((foot && foot[i] > 1.5) || (sum += (wall[i] ? 100000 : priced(clearAt(x, z)) * (foot ? foot[i] : 1)) * each) > most) return Infinity;
    }
    return sum;
  }
  function path(from, to) {
    // Nowhere (a thing with no size has no spot): stay put rather than look for ever.
    if (!Number.isFinite(from.x + from.z + to.x + to.z)) return [from.clone()];
    const start = cellAt(from.x, from.z), goal = cellAt(to.x, to.z), gc = goal % cols, gr = (goal - gc) / cols;
    if (start === goal) return [to.clone()];
    g.fill(Infinity), closed.fill(0);
    (g[start] = 0), (came[start] = -1), (size = 0);
    const h = (c, r) => { const a = Math.abs(c - gc), b = Math.abs(r - gr); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    push(0, start);
    while (size) {
      const cur = pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === goal) break;
      const cc = cur % cols, cr = (cur - cc) / cols;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const nc = cc + dc, nr = cr + dr, n = nr * cols + nc;
        if ((!dr && !dc) || nc < 0 || nr < 0 || nc >= cols || nr >= rows || closed[n]) continue;
        // Not cutting the corner of a thing: a slanting step costs what its two neighbours do.
        const step = dr && dc ? 1.414 * Math.max(cost[n], Math.min(cost[cr * cols + nc], 400), Math.min(cost[nr * cols + cc], 400)) : cost[n];
        const s = g[cur] + step;
        if (s < g[n]) (g[n] = s), (came[n] = cur), push(s + h(nc, nr), n);
      }
    }
    const cells = [];
    for (let i = goal; i !== -1; i = came[i]) cells.push(i);
    cells.reverse();
    // Straight where a straight line is as good as the way found.
    const X = (k) => (k === 0 ? from.x : k === cells.length - 1 ? to.x : X0 + ((cells[k] % cols) + 0.5) * CELL), Z = (k) => (k === 0 ? from.z : k === cells.length - 1 ? to.z : Z0 + (Math.floor(cells[k] / cols) + 0.5) * CELL);
    const out = [];
    for (let a = 0; a < cells.length - 1; ) {
      let b = a + 1;
      while (b + 1 < cells.length) {
        const most = (g[cells[b + 1]] - g[cells[a]]) * 1.02 + 0.8;
        if (line(X(a), Z(a), X(b + 1), Z(b + 1), most) > most) break;
        b++;
      }
      out.push(b === cells.length - 1 ? to.clone() : new THREE.Vector3(X(b), 0, Z(b)));
      a = b;
    }
    return out;
  }

  // How much room there is at a point (metres to the nearest thing or edge, up to REACH), leaving some things out.
  function roomAt(p, except = []) {
    const i = cellAt(p.x, p.z);
    let d = Math.min(REACH, p.x - X0, x1 - p.x, p.z - Z0, z1 - p.z);
    for (const it of [...fixed, ...extra.values(), ...list]) {
      if (it.gone || except.includes(it)) continue;
      const s = stampOf(it), b = it.footprint;
      if (s.wall) { d = Math.min(d, Math.hypot(Math.max(b.min.x - p.x, 0, p.x - b.max.x), Math.max(b.min.z - p.z, 0, p.z - b.max.z))); continue; }
      let lo = 0, hi = s.cells.length - 1;
      while (lo <= hi) {
        const m = (lo + hi) >> 1;
        if (s.cells[m] === i) { d = Math.min(d, s.dist[m]); break; }
        s.cells[m] < i ? (lo = m + 1) : (hi = m - 1);
      }
    }
    return d;
  }
  // Where to stand to use a thing: its own spot, or, when something else stands there, the nearest place by it with room
  // and no wall between. { spot, facing }.
  function standFor(it) {
    const own = { spot: it.spot, facing: it.facing }, act = it.use?.act;
    // Round 26: a sofa, a bench, a loo: its spot is where the clip sits down from, the legs in the cushion. They stand a
    // step before it, the first place with room, and slide back onto it as they sit down (sim.mjs `sitOn`).
    if (act === 'sit') {
      const at = (f) => new THREE.Vector3(it.spot.x + Math.sin(it.facing) * f, 0, it.spot.z + Math.cos(it.facing) * f);
      let far = 0, most = roomAt(it.spot);
      for (let f = 0.02; f <= 0.32 && most < 0.2; f += 0.02) { const room = roomAt(at(f)); if (room > most) (most = room), (far = f); }
      return far ? { spot: at(far), facing: it.facing } : own;
    }
    if (it.use?.inside || (it.use?.walkable && act !== 'dance') || !it.footprint || ['hop', 'splash', 'door'].includes(act) || clear[cellAt(it.spot.x, it.spot.z)] >= TIGHT + 0.02) return own;
    const b = it.footprint;
    let best = null, least = 1.9;
    for (let z = it.spot.z - 1.8; z <= it.spot.z + 1.8; z += CELL) for (let x = it.spot.x - 1.8; x <= it.spot.x + 1.8; x += CELL) {
      const p = { x, z }, i = cellAt(x, z), nx = Math.max(b.min.x, Math.min(b.max.x, x)), nz = Math.max(b.min.z, Math.min(b.max.z, z)), off = Math.hypot(x - nx, z - nz);
      if (x < X0 || x > x1 || z < Z0 || z > z1 || clear[i] < FREE || off > 0.75) continue;
      const far = Math.hypot(x - it.spot.x, z - it.spot.z) + off * 0.5;
      if (far >= least || !sameSide(p, { x: nx, z: nz }, off)) continue;
      (least = far), (best = { spot: new THREE.Vector3(x, 0, z), facing: off ? Math.atan2(nx - x, nz - z) : it.facing });
    }
    return best ?? own;
  }
  // No wall between a point and the thing it is by (up to where the thing itself begins).
  function sameSide(p, q, off) {
    for (let k = 0.05; k < off - 0.12; k += 0.05) if (wall[cellAt(p.x + ((q.x - p.x) * k) / off, p.z + ((q.z - p.z) * k) / off)]) return false;
    return true;
  }
  // A chair tucked in under a table: its spot is inside the table, so it is pulled out to sit down (sim.mjs `approach`).
  // `d`: how far, to sit down on it; `back`: a little further, to step in front of it; `stand`: where that is; `side`:
  // the place beside it they come from; `pull`: beside its back, where they take hold of it, on side `hand` (1 or -1) of
  // it (null with no room there). Null for a chair with room in front.
  function seatOf(it) {
    const fwd = new THREE.Vector3(Math.sin(it.facing), 0, Math.cos(it.facing)), right = new THREE.Vector3(fwd.z, 0, -fwd.x), mine = [it];
    const at = (f, r) => it.spot.clone().addScaledVector(fwd, f).addScaledVector(right, r);
    if (roomAt(it.spot, mine) >= 0.2) return null;
    // How far back it can go before its back meets something.
    let most = 0;
    const deep = it.half.z * 2 + 0.05;
    while (most < 0.75 && [-0.8, 0, 0.8].every((r) => roomAt(at(-deep - most - 0.05, r * it.half.x), mine) > 0.04)) most += 0.05;
    let d = 0.05;
    while (d < most && roomAt(at(-d, 0), mine) < 0.2) d += 0.05;
    if (d > most || d < 0.05) return null;
    // (Beside the middle of the back's way out, the shoulder nearer the back level with it.)
    const back = Math.min(most, d + 0.25), hold = -it.half.z * 2 - 0.02 - back / 2 + 0.17, stand = at(-d, 0);
    const [best] = [1, -1].map((s) => {
      const side = at(-d, s * (it.half.x + 0.3)), pull = at(hold, s * (it.half.x + 0.24));
      return { s, side, pull, room: Math.min(roomAt(side), roomAt(pull, mine)) };
    }).sort((a, b) => b.room - a.room);
    return { d, back, fwd, stand, side: best.side, pull: best.room >= 0.18 ? best.pull : null, hand: best.s };
  }

  return {
    path, rebuild,
    // One more thing standing there.
    block(it) {
      if (!it.footprint || passes(it)) return;
      list.push(it), lay(it);
    },
    // Something that comes and goes, by name (a car at the kerb): its box, or null when it has gone.
    stand(name, box) {
      const had = extra.delete(name);
      if (box) extra.set(name, { footprint: box });
      if (had) rebuild(list);
      else if (box) lay(extra.get(name));
    },
    // Somewhere to stand: room for a body, and not shut in.
    free(p) {
      if (p.x < X0 || p.x > x1 || p.z < Z0 || p.z > z1) return false;
      if (!rooms) findRooms();
      const i = cellAt(p.x, p.z);
      return clear[i] >= FREE && clearAt(p.x, p.z) >= FREE - 0.02 && !!room[i];
    },
    roomAt,
    costAt: (p) => cost[cellAt(p.x, p.z)],
    standFor, seatOf
  };
}
