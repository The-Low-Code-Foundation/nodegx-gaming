// Clothes in pieces (round 23): a top from one person, the jeans of a second and the shoes of a third, on this person's
// body. Rocketbox models a person's clothes as ONE skin with the body, painted from one photo, so nothing is a garment
// until it is cut out:
//   `cutsOf`   reads a lender once: which texel of their photo belongs to the top, the bottoms or the shoes (`map`, a
//              texture the dress shader drops the other pieces by), and which triangles each piece needs.
//   `assemble` puts three lenders' pieces together for one wearer, in the wearer's own standing pose: what is worn
//              outside (a hem over a waistband, a trouser leg over a shoe) is let out until it clears what is under it;
//              what is under it runs on a little way inside, so nobody sees a gap; and a hem moves with the hips it
//              hangs on (it takes their skin weights), so nothing pokes through on a walk or in a chair.
// wardrobe.mjs `dress` draws them. The numbers below are metres on a person HEIGHT tall.
import * as THREE from 'three';

const bare = (rb = '') => rb.replace(/^Bip01[_ ]/, '');
const ARM = /^([LR]_)?(Clavicle|UpperArm|Forearm|Hand|Finger|UpArm|ForeArm|Fore)/i;
const LEG = /^([LR]_)?(Thigh|Calf|Foot|Toe)/i;
const FOOT = /^([LR]_)?(Foot|Toe)/i;
export const TOP = 1, BOTTOMS = 2, SHOES = 3;

const V = () => new THREE.Vector3();
const smooth = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);

// ---- one lender ----
// Their photo, texel by texel: what it hangs from (`hangs`: 1 trunk, 2 arm, 3 foot, 4 leg; 0 nothing) and where that is:
// `high`, over the pelvis (1 is the head bone); for a foot, `sole` (metres over the ground) and `ahead` (metres in front
// of the ankle).
const LAYOUTS = new WeakMap();
function layoutOf(mesh, S) {
  const geo = mesh.geometry;
  if (LAYOUTS.has(geo)) return LAYOUTS.get(geo);
  const idx = geo.index.array, tris = idx.length / 3, uv = geo.attributes.uv, pos = geo.attributes.position;
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, bones = mesh.skeleton.bones.map((b) => bare(b.userData.rb));
  const at = (name) => V().setFromMatrixPosition(mesh.skeleton.boneInverses[bones.indexOf(name)].clone().invert());
  const pelvis = at('Pelvis'), up = at('Head').sub(pelvis), size = up.length(), metre = size / 0.66;
  up.normalize();
  const left = at('L_UpperArm').sub(at('R_UpperArm'));
  left.sub(up.clone().multiplyScalar(left.dot(up))).normalize();
  const ahead = V().crossVectors(left, up), ankle = at('L_Foot').add(at('R_Foot')).multiplyScalar(0.5).sub(pelvis).dot(ahead);
  const P = V(), H = new Float32Array(pos.count), F = new Float32Array(pos.count);
  let ground = Infinity;
  for (let v = 0; v < pos.count; v++) {
    P.fromBufferAttribute(pos, v).applyMatrix4(mesh.bindMatrix).sub(pelvis);
    (H[v] = P.dot(up)), (F[v] = (P.dot(ahead) - ankle) / metre);
  }
  for (const v of idx) ground = Math.min(ground, H[v]);
  const kind = new Uint8Array(tris), sum = [0, 0, 0, 0];
  for (let t = 0; t < tris; t++) {
    sum.fill(0);
    for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) {
      const w = sw.getComponent(idx[t * 3 + k], j), b = bones[si.getComponent(idx[t * 3 + k], j)];
      if (w) sum[ARM.test(b) ? 1 : FOOT.test(b) ? 2 : LEG.test(b) ? 3 : 0] += w;
    }
    kind[t] = sum.indexOf(Math.max(...sum));
  }
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true }), byte = (x, lo, hi) => Math.round(THREE.MathUtils.clamp((x - lo) / (hi - lo), 0, 1) * 255);
  (g.lineWidth = 2), (g.lineJoin = 'round');
  for (let t = 0; t < tris; t++) {
    const i = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]], h = (H[i[0]] + H[i[1]] + H[i[2]]) / 3, f = (F[i[0]] + F[i[1]] + F[i[2]]) / 3;
    g.fillStyle = g.strokeStyle = `rgb(${(kind[t] + 1) * 50},${kind[t] >= 2 ? byte((h - ground) / metre, 0, 0.5) : byte(h / size, -2, 1.2)},${kind[t] === 2 ? byte(f, -0.15, 0.25) : byte(h / size, -2, 1.2)})`;
    g.beginPath(), i.forEach((v, k) => g[k ? 'lineTo' : 'moveTo'](uv.getX(v) * S, uv.getY(v) * S)), g.closePath();
    g.stroke(), g.fill();
  }
  const px = g.getImageData(0, 0, S, S).data;
  const out = {
    kind, hangs: (i) => (px[i * 4 + 3] > 160 ? Math.round(px[i * 4] / 50) : 0),
    high: (i) => (px[i * 4 + 2] / 255) * 3.2 - 2, sole: (i) => (px[i * 4 + 1] / 255) * 0.5, ahead: (i) => (px[i * 4 + 2] / 255) * 0.4 - 0.15
  };
  LAYOUTS.set(geo, out);
  return out;
}

// Which piece every texel belongs to. Called by wardrobe.mjs analyseBody with what it has read of the photo: `labels`
// (0 skin, 1 top, 2 bottoms, 4 something else, 255 nothing), the colour clusters it uses (`kmeans`, `near(i, centres)`:
// the distance from a texel to the nearest of them) and the main colour of the top and the bottoms (`centres`).
// The trunk and legs go by their label, and what has none (a belt, a print) by its colour, then its height. The feet are
// read afresh: what the toes and the sole look like is shoe, what the calf looks like is trouser leg, and in between, the
// higher up the likelier it is the trouser leg.
export function pieceMap(mesh, S, { labels, kmeans, near, centres }) {
  const n = S * S, L = layoutOf(mesh, S), { hangs, high, sole, ahead } = L, piece = new Uint8Array(n);
  const above = [], below = [], toes = [], calf = [];
  let low = 0, bareLow = 0;
  for (let i = 0; i < n; i++) {
    const k = hangs(i), l = labels[i];
    if (!k || l === 255) continue;
    if (k === 1) (l === 1 ? above : l === 2 ? below : []).push(high(i));
    if (k === 3 && l && (sole(i) < 0.03 || ahead(i) > 0.09)) toes.push(i);
    if (k === 4 && sole(i) < 0.3) (low++, l === 0 ? bareLow++ : calf.push(i));
  }
  const shorts = bareLow > low * 0.4;
  let hem = 0, best = Infinity;
  for (let h = -0.3; h < 0.3; h += 0.02) {
    const wrong = above.filter((x) => x < h).length + below.filter((x) => x > h).length;
    if (wrong < best) (best = wrong), (hem = h);
  }
  const shoe = kmeans(toes, 4).filter((c) => c.texels.length > toes.length * 0.05).map((c) => c.centre), leg = shorts ? [] : kmeans(calf, 2).map((c) => c.centre);
  let foot = 0, skinFoot = 0;
  for (let i = 0; i < n; i++) {
    const k = hangs(i), l = labels[i];
    if (!k || l === 255) continue;
    if (k === 2) piece[i] = TOP;
    else if (k === 3) {
      foot++, l === 0 && skinFoot++;
      const h = sole(i);
      if (shorts || l === 0 || h < 0.022) piece[i] = SHOES;
      else piece[i] = (near(i, leg) - near(i, shoe)) / 20 - (h - 0.065) / 0.02 < 0 ? BOTTOMS : SHOES;
    } else if (k === 4 && !(l === 1 || (l === 4 && sole(i) > 0.45))) piece[i] = BOTTOMS;
    else {
      const by = l === 1 ? TOP : l === 2 ? BOTTOMS : 0, h = k === 4 ? hem - 0.2 : high(i), d = centres[0] && centres[1] ? near(i, [centres[0]]) - near(i, [centres[1]]) : 0;
      if (l === 0) piece[i] = h > hem ? TOP : BOTTOMS;
      else if (h < hem - 0.12) piece[i] = BOTTOMS; // a dark crease between the legs is no top
      else if (by && Math.abs(h - hem) < 0.3) piece[i] = by;
      else if (Math.abs(h - hem) < 0.2 && Math.abs(d) > 8) piece[i] = d < 0 ? TOP : BOTTOMS;
      else piece[i] = h > hem ? TOP : BOTTOMS;
    }
  }
  // Specks: every texel goes with most of its neighbours.
  for (let pass = 0; pass < 3; pass++) {
    const was = piece.slice(), votes = [0, 0, 0, 0], R = 3;
    for (let y = R; y < S - R; y++) for (let x = R; x < S - R; x++) {
      const i = y * S + x;
      if (!was[i]) continue;
      votes.fill(0);
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) votes[was[i + dy * S + dx]]++;
      votes[0] = 0;
      piece[i] = votes.indexOf(Math.max(...votes));
    }
  }
  // Islands: a small patch of one piece with another all round it (a dark fold in a cardigan, near its hem) is that other
  // one: left as it was, it would be a hole with the jeans showing through.
  const seen = new Uint8Array(n), most = n * 0.004;
  for (let i = 0; i < n; i++) {
    if (seen[i] || !piece[i]) continue;
    const mine = piece[i], patch = [i], round = [0, 0, 0, 0];
    seen[i] = 1;
    for (let k = 0; k < patch.length; k++) {
      const c = patch[k], x = c % S;
      for (const o of [x ? c - 1 : -1, x < S - 1 ? c + 1 : -1, c - S, c + S]) {
        if (o < 0 || o >= n) continue;
        if (piece[o] !== mine) round[piece[o]]++;
        else if (!seen[o]) (seen[o] = 1), patch.push(o);
      }
    }
    const other = round.indexOf(Math.max(...round));
    const all = round[0] + round[1] + round[2] + round[3];
    let same = other && round[other] > (mine === BOTTOMS && other === TOP ? 0.95 : 0.8) * all;
    // At the edge of the photo's own pieces only some of what is round it is the other one: then it goes there when it has
    // very nearly that one's colour (and not when it only looks a little more like it: a lining, a shadow).
    const next = mine === BOTTOMS ? TOP : mine === TOP ? BOTTOMS : 0;
    let to = other;
    if (!same && next && round[next] > 0.25 * all && centres[0] && centres[1]) {
      let own = 0, its = 0;
      for (const c of patch) (own += near(c, [centres[mine - 1]])), (its += near(c, [centres[next - 1]]));
      if ((same = its < own && its < 8 * patch.length)) to = next;
    }
    if (patch.length < most && same) for (const c of patch) piece[c] = to;
  }
  // `skirt`: a long top modelled over the hips of its trousers, in the top's colour (drawn as trousers under another top).
  const skirt = new Uint8Array(n);
  if (!shorts && centres[0] && centres[1]) for (let i = 0; i < n; i++) if (piece[i] === BOTTOMS && hangs(i) !== 3 && (hangs(i) === 1 || sole(i) > 0.48)) {
    skirt[i] = labels[i] && near(i, [centres[0]]) < near(i, [centres[1]]) ? 1 : 0;
  }
  return { piece, skirt, hem, shorts, pump: !shorts && skinFoot > foot * 0.1, kind: L.kind };
}

const CUTS = new WeakMap();
// `info`: wardrobe.mjs analyseBody (`labels`, and `cut`: the map above).
export function cutsOf(mesh, info) {
  const geo = mesh.geometry;
  if (CUTS.has(geo)) return CUTS.get(geo);
  const S = info.size, n = S * S, idx = geo.index.array, tris = idx.length / 3, uv = geo.attributes.uv, pos = geo.attributes.position;
  const { piece, skirt, kind, hem, shorts, pump } = info.cut;
  const data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) if (piece[i]) (data[i * 4 + piece[i] - 1] = 255), (data[i * 4 + 3] = skirt[i] * 255);
  const map = new THREE.DataTexture(data, S, S);
  Object.assign(map, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
  const texel = (u, v) => piece[Math.min(S - 1, Math.max(0, Math.floor(v * S))) * S + Math.min(S - 1, Math.max(0, Math.floor(u * S)))];
  const label = (u, v) => info.labels[Math.min(S - 1, Math.max(0, Math.floor(v * S))) * S + Math.min(S - 1, Math.max(0, Math.floor(u * S)))];
  // Per triangle: which pieces show on it (a hem runs through the middle of a triangle: it is in two).
  const shows = new Uint8Array(tris);
  for (let t = 0; t < tris; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], d = idx[t * 3 + 2];
    for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.34, 0.33, 0.33], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]]) {
      const p = texel(uv.getX(a) * x + uv.getX(b) * y + uv.getX(d) * z, uv.getY(a) * x + uv.getY(b) * y + uv.getY(d) * z);
      if (p) shows[t] |= 1 << p;
    }
  }
  const vertex = new Uint8Array(pos.count), skin = new Uint8Array(pos.count);
  for (let v = 0; v < pos.count; v++) (vertex[v] = texel(uv.getX(v), uv.getY(v))), (skin[v] = label(uv.getX(v), uv.getY(v)) === 0 ? 1 : 0);
  const cuts = { map, piece, at: texel, kind, shows, vertex, skin, hem, shorts, pump };
  CUTS.set(geo, cuts);
  return cuts;
}

// ---- three lenders on one wearer ----
// Every vertex of a lender's mesh as it stands on the wearer: Σ weight · wearer's bone · lender's inverse. `matrix(v)`
// is that sum, to put a moved vertex back where the lender's own skinning will find it.
function standing(mesh, wearer) {
  const geo = mesh.geometry, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const mine = new Map(wearer.skeleton.bones.map((b, i) => [b.userData.rb, wearer.skeleton.boneInverses[i]]));
  const per = mesh.skeleton.bones.map((b, i) => {
    const inv = mine.get(b.userData.rb) ?? mesh.skeleton.boneInverses[i];
    return inv.clone().invert().multiply(mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix);
  });
  const index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4), P = new Float32Array(pos.count * 3), p = V(), m = new THREE.Matrix4();
  for (let v = 0; v < pos.count; v++) for (let j = 0; j < 4; j++) (index[v * 4 + j] = si.getComponent(v, j)), (weight[v * 4 + j] = sw.getComponent(v, j));
  const matrix = (v) => {
    m.elements.fill(0);
    let total = 0;
    for (let j = 0; j < 4; j++) {
      const w = weight[v * 4 + j];
      if (!w) continue;
      total += w;
      const e = per[index[v * 4 + j]].elements;
      for (let k = 0; k < 16; k++) m.elements[k] += w * e[k];
    }
    if (total && Math.abs(total - 1) > 1e-4) for (let k = 0; k < 16; k++) m.elements[k] /= total;
    return m;
  };
  for (let v = 0; v < pos.count; v++) p.fromBufferAttribute(pos, v).applyMatrix4(matrix(v)).toArray(P, v * 3);
  return { mesh, geo, P, index, weight, matrix, names: mesh.skeleton.bones.map((b) => b.userData.rb), moved: new Set() };
}

// A piece of someone seen as a drum round an axis: how far out it reaches, by direction and height.
const AROUND = 28;
function drum(axis, unit) {
  const dir = (p) => {
    const x = p.x - axis.at.x, y = p.y - axis.at.y, z = p.z - axis.at.z;
    const h = x * axis.up.x + y * axis.up.y + z * axis.up.z;
    const a = x * axis.e1.x + y * axis.e1.y + z * axis.e1.z, b = x * axis.e2.x + y * axis.e2.y + z * axis.e2.z;
    return { h: h / unit, r: Math.hypot(a, b) / unit, a: (Math.atan2(b, a) / (2 * Math.PI) + 1) % 1 };
  };
  const STEP = 0.02, LOW = -0.3, ROWS = 40;
  return {
    dir,
    // The reach of the triangles given, sampled densely enough that no cell is missed; `pick` max (default) or min.
    reach(P, idx, tris, pick = Math.max) {
      const out = new Float32Array(AROUND * ROWS).fill(NaN), p = V();
      for (const t of tris) {
        const [a, b, c] = [idx[t * 3] * 3, idx[t * 3 + 1] * 3, idx[t * 3 + 2] * 3];
        for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4 - i; j++) {
          const u = i / 4, v = j / 4, w = 1 - u - v;
          p.set(P[a] * w + P[b] * u + P[c] * v, P[a + 1] * w + P[b + 1] * u + P[c + 1] * v, P[a + 2] * w + P[b + 2] * u + P[c + 2] * v);
          const d = dir(p), row = Math.floor((d.h - LOW) / STEP);
          if (row < 0 || row >= ROWS) continue;
          const k = row * AROUND + Math.min(AROUND - 1, Math.floor(d.a * AROUND));
          out[k] = Number.isNaN(out[k]) ? d.r : pick(out[k], d.r);
        }
      }
      return out;
    },
    // Read between the cells (the empty ones left out); NaN where there is nothing near.
    read(field, h, a) {
      const y = (h - LOW) / STEP - 0.5, x = a * AROUND - 0.5, y0 = Math.floor(y), x0 = Math.floor(x);
      let sum = 0, w = 0;
      for (const dy of [0, 1]) for (const dx of [0, 1]) {
        const r = y0 + dy, c = (x0 + dx + AROUND) % AROUND;
        if (r < 0 || r >= ROWS) continue;
        const f = field[r * AROUND + c];
        if (Number.isNaN(f)) continue;
        const k = (dy ? y - y0 : 1 - y + y0) * (dx ? x - x0 : 1 - x + x0) + 1e-4;
        (sum += f * k), (w += k);
      }
      return w ? sum / w : NaN;
    }
  };
}
// A height by direction (a hem, a waistband): the lowest or highest vertex of a piece, smoothed round the body.
function edge(points, pick, blur = 1) {
  const out = new Float32Array(AROUND).fill(NaN);
  for (const d of points) {
    const k = Math.min(AROUND - 1, Math.floor(d.a * AROUND));
    out[k] = Number.isNaN(out[k]) ? d.h : pick(out[k], d.h);
  }
  const full = out.map((x, k) => {
    for (let s = 0; Number.isNaN(x) && s < AROUND / 2; s++) x = [out[(k + s) % AROUND], out[(k - s + AROUND) % AROUND]].find((y) => !Number.isNaN(y)) ?? NaN;
    return x;
  });
  let sm = full;
  for (let n = 0; n < blur; n++) sm = sm.map((x, k, l) => (l[(k + AROUND - 1) % AROUND] + 2 * x + l[(k + 1) % AROUND]) / 4);
  return (a) => {
    const x = a * AROUND - 0.5, x0 = Math.floor(x), f = x - x0;
    return sm[(x0 + AROUND) % AROUND] * (1 - f) + sm[(x0 + 1) % AROUND] * f;
  };
}

// Points all over the triangles given, wherever the photo there is `piece`, as a drum sees them.
function shown(s, tris, cuts, piece, d) {
  const idx = s.geo.index.array, uv = s.geo.attributes.uv, list = [], p = V(), P = s.P, N = 6;
  for (const t of tris) {
    const [a, b, c] = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N - i; j++) {
      const u = i / N, v = j / N, w = 1 - u - v;
      if (cuts.at(uv.getX(a) * w + uv.getX(b) * u + uv.getX(c) * v, uv.getY(a) * w + uv.getY(b) * u + uv.getY(c) * v) !== piece) continue;
      list.push(d.dir(p.set(P[a * 3] * w + P[b * 3] * u + P[c * 3] * v, P[a * 3 + 1] * w + P[b * 3 + 1] * u + P[c * 3 + 1] * v, P[a * 3 + 2] * w + P[b * 3 + 2] * u + P[c * 3 + 2] * v)));
    }
  }
  return list;
}

const CLEAR = 0.006; // between two layers
// Moves vertex `v` straight out from the axis, to `r`.
function out(d, axis, unit, s, v, q, r) {
  const i = v * 3, x = s.P[i] - axis.at.x, y = s.P[i + 1] - axis.at.y, z = s.P[i + 2] - axis.at.z, h = q.h * unit, { up } = axis;
  const o = V().set(x - up.x * h, y - up.y * h, z - up.z * h), k = (r - q.r) * unit;
  if (o.lengthSq() < 1e-12) return;
  o.normalize();
  (s.P[i] += o.x * k), (s.P[i + 1] += o.y * k), (s.P[i + 2] += o.z * k);
  s.moved.add(v);
}
// The outer piece clears the inner one, where one hangs over the other. `hem(a)`: where the outer one ends (heights in
// metres from the axis' foot, outer above). Moves both, in the wearer's standing pose.
function hang(d, axis, unit, { outer, outerTris, outerVerts, inner, innerTris, innerReal, innerVerts, hem, up = 0.1, down = 0.04 }) {
  const under = d.reach(inner.P, inner.geo.index.array, innerReal);
  const move = (s, v, q, r) => out(d, axis, unit, s, v, q, r);
  const p = V();
  // Let out: at the hem all the way, less and less above it.
  for (const v of outerVerts) {
    const q = d.dir(p.fromArray(outer.P, v * 3)), over = q.h - hem(q.a);
    if (over > up || over < -down * 2) continue;
    // What it must clear: the widest of what is under it here and just below and beside.
    let r = NaN;
    for (const dh of [-0.02, 0, 0.02]) for (const da of [-0.03, 0, 0.03]) {
      const f = d.read(under, q.h + dh, (q.a + da + 1) % 1);
      if (!Number.isNaN(f)) r = Number.isNaN(r) ? f : Math.max(r, f);
    }
    if (Number.isNaN(r)) continue;
    const want = r + CLEAR, k = 1 - smooth(over, up * 0.55, up);
    if (want > q.r) move(outer, v, q, q.r + (want - q.r) * k);
  }
  // Tucked in: whatever of the inner piece still stands out above the hem goes inside.
  const shell = d.reach(outer.P, outer.geo.index.array, outerTris, Math.min);
  for (const v of innerVerts) {
    const q = d.dir(p.fromArray(inner.P, v * 3)), over = q.h - hem(q.a);
    if (over < 0.004) continue;
    let r = Infinity;
    for (const dh of [-0.015, 0, 0.015]) {
      const f = d.read(shell, q.h + dh, q.a);
      if (!Number.isNaN(f)) r = Math.min(r, f);
    }
    if (r === Infinity) continue;
    const want = Math.max(0.02, r - CLEAR - 0.012 * smooth(over, 0.02, 0.1));
    if (q.r > want) move(inner, v, q, want);
  }
}
// The outer piece's vertices near its hem move as what is under them does: they take the skin weights of the nearest
// vertices of the inner piece, all of them at the hem and none of them `up` above it.
function follow(d, outer, verts, inner, innerVerts, hem, up) {
  const names = new Map(outer.names.map((n, i) => [n, i])), p = V(), list = [...innerVerts];
  for (const v of verts) {
    const q = d.dir(p.fromArray(outer.P, v * 3)), k = 1 - smooth(q.h - hem(q.a), up * 0.35, up);
    if (k <= 0) continue;
    let best = -1, bd = Infinity;
    for (const w of list) {
      const x = inner.P[w * 3] - p.x, y = inner.P[w * 3 + 1] - p.y, z = inner.P[w * 3 + 2] - p.z, dd = x * x + y * y + z * z;
      if (dd < bd) (bd = dd), (best = w);
    }
    if (best < 0) continue;
    const sum = new Map(), add = (b, w) => w && b != null && sum.set(b, (sum.get(b) ?? 0) + w);
    for (let j = 0; j < 4; j++) add(outer.index[v * 4 + j], outer.weight[v * 4 + j] * (1 - k)), add(names.get(inner.names[inner.index[best * 4 + j]]), inner.weight[best * 4 + j] * k);
    const four = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), total = four.reduce((s, [, w]) => s + w, 0);
    for (let j = 0; j < 4; j++) (outer.index[v * 4 + j] = four[j]?.[0] ?? 0), (outer.weight[v * 4 + j] = four[j] ? four[j][1] / total : 0);
    outer.moved.add(v);
  }
}

// Slides a piece along its axis so that its edge gets to where the next piece begins: `by(a)` metres at the edge, none
// at `still` (a height).
function stretch(d, axis, unit, s, verts, edgeAt, by, still) {
  const p = V();
  for (const v of verts) {
    const q = d.dir(p.fromArray(s.P, v * 3)), need = by(q.a);
    if (Math.abs(need) < 1e-4) continue;
    const k = need * unit * THREE.MathUtils.clamp((q.h - still) / (edgeAt(q.a) - still), 0, 1);
    if (!k) continue;
    (s.P[v * 3] += axis.up.x * k), (s.P[v * 3 + 1] += axis.up.y * k), (s.P[v * 3 + 2] += axis.up.z * k);
    s.moved.add(v);
  }
}

const vertsOf = (geo, tris) => {
  const s = new Set(), idx = geo.index.array;
  for (const t of tris) s.add(idx[t * 3]), s.add(idx[t * 3 + 1]), s.add(idx[t * 3 + 2]);
  return s;
};
// The piece's own geometry: the lender's, with the moved vertices back in the lender's frame and only its triangles.
function built(s, tris, tag) {
  const { geo } = s, out = new THREE.BufferGeometry(), idx = geo.index.array, index = new Uint32Array(tris.length * 3);
  tris.forEach((t, k) => index.set(idx.subarray(t * 3, t * 3 + 3), k * 3));
  for (const [k, a] of Object.entries(geo.attributes)) if (!/^(position|skinIndex|skinWeight)$/.test(k)) out.setAttribute(k, a);
  const pos = new Float32Array(geo.attributes.position.count * 3), p = V(), back = new THREE.Matrix4();
  for (let v = 0; v < pos.length / 3; v++) {
    if (s.moved.has(v)) p.fromArray(s.P, v * 3).applyMatrix4(back.copy(s.matrix(v)).invert());
    else p.fromBufferAttribute(geo.attributes.position, v);
    p.toArray(pos, v * 3);
  }
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('skinIndex', new THREE.BufferAttribute(s.index, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(s.weight, 4));
  if (s.trim) out.setAttribute('wTrim', new THREE.BufferAttribute(s.trim, 1));
  for (const [k, a] of [['wBack', s.back], ['wRim', s.rim]]) if (a) out.setAttribute(k, new THREE.BufferAttribute(a, 1));
  out.morphAttributes = geo.morphAttributes;
  out.morphTargetsRelative = geo.morphTargetsRelative;
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.name = tag;
  return out;
}

// `wearer`: the wearer's own body mesh; `list`: { top, bottoms, shoes }, each { mesh, cuts } (a lender's body mesh and its
// `cutsOf`). Returns the three geometries, and what the under-pieces run on as (`sock`: 'skin' | 'white' | 'dark').
const MADE = new Map(), KEEP = 60;
export function assemble(wearer, list) {
  const key = [wearer, list.top.mesh, list.bottoms.mesh, list.shoes.mesh].map((m) => m.geometry.uuid).join('|');
  if (MADE.has(key)) return MADE.get(key);
  const bone = (name) => {
    const i = wearer.skeleton.bones.findIndex((b) => bare(b.userData.rb) === name);
    return V().setFromMatrixPosition(wearer.skeleton.boneInverses[i].clone().invert());
  };
  const pelvis = bone('Pelvis'), head = bone('Head'), up = head.clone().sub(pelvis).normalize();
  // Metres: the pelvis to the head bone is 0.66 m on everyone, near enough.
  const unit = head.distanceTo(pelvis) / 0.66;
  const left = bone('L_Thigh').sub(bone('R_Thigh'));
  const e1 = left.sub(up.clone().multiplyScalar(left.dot(up))).normalize(), e2 = V().crossVectors(up, e1);
  const top = standing(list.top.mesh, wearer), bottoms = standing(list.bottoms.mesh, wearer), shoes = standing(list.shoes.mesh, wearer);
  const all = (s) => [...Array(s.geo.index.count / 3).keys()];
  const T = list.top.cuts, B = list.bottoms.cuts, S = list.shoes.cuts, has = (c, t, p) => (c.shows[t] >> p) & 1;

  // The waist: the top's hem over the bottoms.
  const waist = { at: pelvis, up, e1, e2 }, dw = drum(waist, unit), q = V();
  const topTris = all(top).filter((t) => has(T, t, TOP)), hemTris = topTris.filter((t) => T.kind[t] !== 1);
  const hemVerts = vertsOf(top.geo, hemTris);
  const hem = edge(shown(top, hemTris, T, TOP, dw).filter((d) => d.h < 0.25), Math.min);
  const bIdx = bottoms.geo.index.array;
  // (Their own top comes too, painted as trousers: it carries them on up inside this one. The shader ends it, `wTrim`.)
  // The shoes of someone in long trousers come as well: the trouser leg's front is modelled onto them.
  let bottomTris = all(bottoms).filter((t) => B.kind[t] !== 1 && (has(B, t, BOTTOMS) || (B.kind[t] >= 2 && !B.shorts) || dw.dir(q.fromArray(bottoms.P, bIdx[t * 3] * 3)).h < 0.3));
  const waistTris = bottomTris.filter((t) => B.kind[t] !== 2 && dw.dir(q.fromArray(bottoms.P, bIdx[t * 3] * 3)).h > -0.32), waistVerts = vertsOf(bottoms.geo, waistTris);
  // A jacket shorter than these trousers' waistband is low: the waistband comes up to it.
  const band = edge(shown(bottoms, waistTris, B, BOTTOMS, dw), Math.max);
  stretch(dw, waist, unit, bottoms, waistVerts, band, (a) => THREE.MathUtils.clamp(hem(a) + 0.03 - band(a), 0, 0.16), -0.1);
  hang(dw, waist, unit, { outer: top, outerTris: hemTris, outerVerts: hemVerts, inner: bottoms, innerReal: waistTris.filter((t) => has(B, t, BOTTOMS)), innerVerts: waistVerts, hem });
  follow(dw, top, hemVerts, bottoms, waistVerts, hem, 0.12);
  // Whatever is under something else is drawn as if it were this many metres further off (`wBack`), so that a fold of
  // the inner layer never comes through the outer one while they move.
  const lower = (bottoms.back = new Float32Array(bottoms.geo.attributes.position.count)), inShoe = (shoes.back = new Float32Array(shoes.geo.attributes.position.count));
  const cut = (bottoms.trim = new Float32Array(lower.length).fill(-1)), sockTop = (shoes.trim = new Float32Array(inShoe.length).fill(-1)), rimAt = (shoes.rim = new Float32Array(inShoe.length).fill(-1)), overCuff = (bottoms.rim = new Float32Array(lower.length).fill(1));
  for (const v of waistVerts) {
    const d = dw.dir(q.fromArray(bottoms.P, v * 3)), over = d.h - hem(d.a);
    (lower[v] = 0.12 * smooth(over, -0.06, -0.005)), (cut[v] = over - 0.09);
  }
  bottomTris = bottomTris.filter((t) => cut[bIdx[t * 3]] < 0 || cut[bIdx[t * 3 + 1]] < 0 || cut[bIdx[t * 3 + 2]] < 0);

  // The ankles, one leg at a time: the trouser leg over the shoe; or, over bare legs, the shoe (and a sock) over the ankle.
  const shoeTris = [], sIdx = shoes.geo.index.array;
  for (const side of ['L', 'R']) {
    const foot = bone(`${side}_Foot`), calf = bone(`${side}_Calf`);
    const ankle = { at: foot, up, e1, e2 }, da = drum(ankle, unit), mid = bone('L_Foot').add(bone('R_Foot')).multiplyScalar(0.5);
    const mine = (s, t, idx) => (s.P[idx[t * 3] * 3] - mid.x) * e1.x + (s.P[idx[t * 3] * 3 + 1] - mid.y) * e1.y + (s.P[idx[t * 3] * 3 + 2] - mid.z) * e1.z > 0 === (foot.clone().sub(mid).dot(e1) > 0);
    const at = (s, v) => da.dir(q.fromArray(s.P, v * 3));
    const legTris = bottomTris.filter((t) => B.kind[t] >= 2 && mine(bottoms, t, bIdx) && at(bottoms, bIdx[t * 3]).h < 0.3), legVerts = vertsOf(bottoms.geo, legTris);
    const real = all(shoes).filter((t) => S.kind[t] >= 2 && has(S, t, SHOES) && mine(shoes, t, sIdx)), realVerts = vertsOf(shoes.geo, real);
    const front = (a) => Math.max(0, -Math.sin(2 * Math.PI * a));
    let ground = Infinity;
    for (const v of realVerts) ground = Math.min(ground, at(shoes, v).h);
    // Where the shoe ends (nobody's is over their ankle), and where a long trouser leg does: a level line just over the
    // heel, a little higher in front, where it lies on the shoe.
    const seen = edge(shown(shoes, real, S, SHOES, da).filter((d) => d.r < 0.085), Math.max, 3);
    // (Under long trousers the photo shows only part of the shoe: the rest is taken to go up to where a shoe does.)
    const rim = (a) => (S.shorts || S.pump ? seen(a) : Math.max(seen(a), ground + 0.072 + 0.012 * front(a)));
    const cuff = (a) => ground + 0.045 + 0.03 * front(a);
    const past = all(shoes).filter((t) => S.kind[t] >= 2 && !has(S, t, SHOES) && mine(shoes, t, sIdx)).filter((t) => {
      const d = at(shoes, sIdx[t * 3]);
      return d.h < (B.shorts ? rim(d.a) : Math.max(rim(d.a), cuff(d.a))) + 0.1;
    });
    const tris = [...real, ...past], verts = vertsOf(shoes.geo, tris);
    shoeTris.push(...tris);
    for (const v of verts) {
      const d = at(shoes, v);
      rimAt[v] = d.h - rim(d.a);
    }
    if (!B.shorts) {
      // A tube from the shin down: as wide as the leg is there and a little more, wide enough for the shoe's ankle.
      const cloth = da.reach(bottoms.P, bIdx, legTris.filter((t) => has(B, t, BOTTOMS))), shoe = da.reach(shoes.P, sIdx, tris), shin = ground + 0.18, p = V();
      for (const v of legVerts) {
        const d = da.dir(p.fromArray(bottoms.P, v * 3)), k = 1 - smooth(d.h, ground + 0.06, shin);
        (overCuff[v] = d.h - cuff(d.a)), (cut[v] = -overCuff[v]);
        if (k <= 0) continue;
        const wide = da.read(cloth, shin, d.a) + (0.022 + 0.03 * front(d.a)) * k;
        let need = 0;
        for (const dh of [0, 0.02, 0.04]) {
          const r = da.read(shoe, Math.max(d.h, cuff(d.a)) + dh, d.a);
          if (r > need) need = r;
        }
        const r = Math.min(Math.max(d.r, k > 0.2 ? need + CLEAR : 0), Number.isNaN(wide) ? Infinity : wide);
        if (Math.abs(r - d.r) > 1e-4) out(da, ankle, unit, bottoms, v, d, r);
      }
      for (const v of verts) {
        const d = at(shoes, v), over = d.h - cuff(d.a);
        (inShoe[v] = 0.07 * smooth(over, -0.012, 0.002)), (sockTop[v] = over - 0.06);
      }
    }
    else {
      // The sock lies on the leg, closer the further up it is; the leg inside the shoe keeps out of the way.
      const leg = da.reach(bottoms.P, bIdx, legTris), p = V();
      const set = (s, v, d, r) => {
        const k = ((r - d.r) * unit) / Math.max(1e-6, d.r * unit), i = v * 3, h = d.h * unit;
        for (const [j, ax] of [[0, 'x'], [1, 'y'], [2, 'z']]) s.P[i + j] += (s.P[i + j] - ankle.at[ax] - ankle.up[ax] * h) * k;
        s.moved.add(v);
      };
      for (const v of verts) {
        const d = da.dir(p.fromArray(shoes.P, v * 3)), k = smooth(d.h - rim(d.a), -0.015, 0.02);
        // Low down these legs are inside their own shoe: on down from the ankle instead, sloping out over the foot.
        const low = Math.max(0, ground + 0.145 - d.h), r = da.read(leg, d.h + low, d.a) + low * (0.05 + 0.75 * front(d.a) ** 2);
        if (Number.isNaN(r)) continue;
        if (k > 0) set(shoes, v, d, d.r + ((low ? Math.min(d.r, r + 0.003) : r + 0.003) - d.r) * k);
        else if (d.h > 0.02 && r + 0.004 > d.r) set(shoes, v, d, r + 0.004);
      }
      const shell = da.reach(shoes.P, sIdx, tris, Math.min);
      for (const v of legVerts) {
        const d = da.dir(p.fromArray(bottoms.P, v * 3)), r = da.read(shell, d.h, d.a);
        if (d.h < Math.max(rim(d.a) + 0.03, ground + 0.1) && !Number.isNaN(r) && d.r > r - 0.004) set(bottoms, v, d, Math.max(0.01, r - 0.006));
      }
      // The sock ends level (the shader cuts it there).
      for (const v of verts) sockTop[v] = rimAt[v] - 0.035;
    }
  }
  const made = {
    top: built(top, topTris, 'top'), bottoms: built(bottoms, bottomTris, 'bottoms'), shoes: built(shoes, shoeTris, 'shoes'),
    sock: S.pump ? 'skin' : B.shorts ? 'white' : 'dark', long: !B.shorts
  };
  if (MADE.size >= KEEP) MADE.delete(MADE.keys().next().value);
  MADE.set(key, made);
  return made;
}
