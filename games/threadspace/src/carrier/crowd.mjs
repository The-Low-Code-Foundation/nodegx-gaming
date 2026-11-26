// The crowd: the cheap look of a crew member further off (COMMAND.md phase 2, "A crew that lives").
//
// A full crew member (crew.mjs) is a Rocketbox person in borrowed clothes: four or five skinned meshes, each with its
// own 1024 px texture, a normal map and the wardrobe's recolouring shader, and in the heavy suit six more meshes for the
// helmet, visor, ring, lamp, pack and band. That is right near you and too dear for a crowd. So every crew member also
// has a second look on the same skeleton: ONE skinned mesh, ONE shared material (Lambert, colour per vertex), its bones
// the person's own. It plays the same clips on the same mixer, so swapping looks is seamless: nothing to sync.
//
// The crowd look is baked once per person, outfit and department (`bake`): from a fully dressed crew member at rest,
// every visible piece (their skin and head, the borrowed clothes and neck, the suit's hard parts hung on bones) is put
// into one geometry in the person's own frame, its weights moved onto one list of bones, and each vertex given the
// colour its texel would have had: the wardrobe's recolouring (wardrobe.mjs `dressShader`) worked out on the CPU from
// the same masks and uniforms. Hair cards and lashes keep only their opaque triangles.
//
// `LOD` decides who is drawn how: every half second the crew members in the scene and visible are ranked by distance
// from the camera, and the nearest `FULL.max` within `FULL.near` metres get the full look (dressed the first time they
// need it), the rest the crowd look. A crowd figure past `FULL.slow` metres steps its clips at `FULL.hz`.
//
// The crowd look is also the model the Life Sim game could take for a street or a party: see design/COMMAND.md.

import * as THREE from 'three';
import { uniformsOf } from './wardrobe.mjs';

/** Who gets the full look: the nearest `max`, within `near` m (kept until `far` m, so nobody flickers at the edge).
 *  Past `slow` m a crowd figure's clips step at `hz`. */
export const FULL = { max: 12, near: 13, far: 16, slow: 18, hz: 15, every: 0.5 };

/** The crowd's one material: colour per vertex, lit (cheaper per pixel than the full look's Phong and normal maps). */
export const CROWD_MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
CROWD_MAT.name = 'crowd';

const bakes = new Map(); // key → { geometry, names, inverses }
const pixels = new Map(); // texture uuid → { w, h, data } (sRGB bytes)
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _nm = new THREE.Matrix3(), _c = new THREE.Color();

export const crowdKey = (m) => `${m.name}|${m.outfit}|${m.dept}`;
export const baked = (key) => bakes.get(key) ?? null;

/** A texture's texels (at most 256 px a side), read once. */
function texels(tex) {
  if (!tex) return null;
  if (pixels.has(tex.uuid)) return pixels.get(tex.uuid);
  let out = null;
  const img = tex.image;
  if (img?.data && img.width) out = { w: img.width, h: img.height, data: img.data, flip: false, srgb: false }; // a DataTexture (a mask)
  else if (img?.width) {
    const k = Math.min(1, 256 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, h);
    out = { w, h, data: g.getImageData(0, 0, w, h).data, flip: tex.flipY, srgb: tex.colorSpace === THREE.SRGBColorSpace };
  }
  pixels.set(tex.uuid, out);
  return out;
}

/** The texel of `T` at (u, v), as [r, g, b, a] bytes. Row 0 of the image is v = 0 unless the texture is flipped. */
function sample(T, u, v, out) {
  u -= Math.floor(u);
  v -= Math.floor(v);
  const x = Math.min(T.w - 1, Math.floor(u * T.w)), y = Math.min(T.h - 1, Math.floor((T.flip ? 1 - v : v) * T.h));
  const i = (y * T.w + x) * 4, d = T.data;
  out[0] = d[i];
  out[1] = d[i + 1];
  out[2] = d[i + 2];
  out[3] = d[i + 3];
  return out;
}

const lin = (b) => {
  const c = b / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** The colour a mesh's material gives at a vertex: its map (and the wardrobe's recolouring, if it has one) times its
 *  colour and vertex colour. Returns [colour, alpha]. */
function colourAt(mesh, i, uvs, mat, W, map, mask, out) {
  out.copy(mat.color ?? _c.set(1, 1, 1));
  if (mesh.geometry.attributes.color && mat.vertexColors) {
    const a = mesh.geometry.attributes.color;
    out.r *= a.getX(i), (out.g *= a.getY(i)), (out.b *= a.getZ(i));
  }
  let alpha = 1;
  if (!map || !uvs) return [out, alpha];
  let u = uvs.getX(i), v = uvs.getY(i);
  if (mat.map.matrixAutoUpdate) mat.map.updateMatrix();
  _v.set(u, v, 1).applyMatrix3(mat.map.matrix);
  (u = _v.x), (v = _v.y);
  const t = sample(map, u, v, [0, 0, 0, 0]);
  const c = new THREE.Color(map.srgb ? lin(t[0]) : t[0] / 255, map.srgb ? lin(t[1]) : t[1] / 255, map.srgb ? lin(t[2]) : t[2] / 255);
  alpha = t[3] / 255;
  if (W) {
    // wardrobe.mjs `dressShader`, the fragment half, on the CPU.
    const wm = mask ? sample(mask, u, v, [0, 0, 0, 0]).map((x) => x / 255) : [0, 0, 0, 0];
    wm[0] = Math.max(wm[0], W.wAll.value);
    const l = lum(c);
    if (mat.defines && 'W_FILL' in mat.defines) {
      c.multiply(W.wSkin.value);
      const fa = mesh.geometry.attributes.wFill;
      if (fa) {
        const f = [fa.getX(i), fa.getY(i), fa.getZ(i), fa.getW(i)], s = Math.max(1e-3, f[0] + f[1] + f[2] + f[3]);
        const fill = new THREE.Color(0, 0, 0);
        [W.wFillSkin.value, W.wCol0.value, W.wCol1.value, W.wCol2.value].forEach((col, k) => fill.add(col.clone().multiplyScalar(f[k])));
        fill.multiplyScalar(1 / s);
        c.lerp(fill, wm[0]);
      }
    } else {
      c.lerp(c.clone().multiply(W.wSkin.value), wm[3]);
      const flat = W.wFlat.value, L = W.wLum.value, on = W.wOn.value;
      const cols = [W.wCol0.value, W.wCol1.value, W.wCol2.value], Ls = [L.x, L.y, L.z], ons = [on.x, on.y, on.z];
      for (let k = 0; k < 3; k++) {
        if (!(wm[k] * ons[k] > 0)) continue;
        const f = Math.pow(clamp((l + (Ls[k] - l) * flat) / Ls[k], 0, 3), 0.8);
        c.lerp(cols[k].clone().multiplyScalar(f), wm[k] * ons[k]);
      }
    }
  }
  out.multiply(c);
  return [out, alpha];
}

const visibleIn = (o, top) => {
  for (let p = o; p && p !== top; p = p.parent) if (!p.visible) return false;
  return true;
};

/** Bakes the crowd look of `m` (a dressed crew member at rest, crew.mjs) under `key`. Synchronous. */
export function bake(m, key = crowdKey(m)) {
  if (bakes.has(key)) return bakes.get(key);
  const outer = m.body.outer;
  m.root.updateMatrixWorld(true);
  const toF = outer.matrixWorld.clone().invert(); // world → the person's own frame
  const names = [], index = new Map(), inverses = [];
  const boneIx = (b) => {
    if (index.has(b.name)) return index.get(b.name);
    index.set(b.name, names.length);
    names.push(b.name);
    inverses.push(new THREE.Matrix4().multiplyMatrices(toF, b.matrixWorld).invert());
    return names.length - 1;
  };
  const P = [], N = [], Cl = [], SI = [], SW = [], I = [];
  const cv = new THREE.Color();
  outer.traverse((o) => {
    if (!o.isMesh || o.userData.crowd || !visibleIn(o, outer)) return;
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, uvs = g.attributes.uv;
    if (!pos) return;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    const W = mat.onBeforeCompile ? uniformsOf(mat) : null;
    const map = texels(mat.map), mask = W ? texels(W.wMask.value) : null;
    const cut = mat.alphaTest > 0 || mat.transparent;
    // A rigid piece (the suit's hard parts) hangs on the nearest bone above it.
    let bone = null;
    if (!o.isSkinnedMesh) for (let p = o.parent; p && !bone; p = p.parent) if (p.isBone) bone = p;
    if (!o.isSkinnedMesh && !bone) return;
    const bi = bone ? boneIx(bone) : 0;
    const remap = o.isSkinnedMesh ? o.skeleton.bones.map((b) => boneIx(b)) : null;
    const toFm = new THREE.Matrix4().multiplyMatrices(toF, o.matrixWorld);
    _nm.getNormalMatrix(toFm);
    const base = P.length / 3, alphas = [];
    for (let i = 0; i < pos.count; i++) {
      if (o.isSkinnedMesh) o.getVertexPosition(i, _v);
      else _v.fromBufferAttribute(pos, i);
      _v.applyMatrix4(toFm);
      P.push(_v.x, _v.y, _v.z);
      if (nor) _n.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize();
      else _n.set(0, 1, 0);
      N.push(_n.x, _n.y, _n.z);
      const [c, a] = colourAt(o, i, uvs, mat, W, map, mask, cv);
      Cl.push(c.r, c.g, c.b);
      alphas.push(a);
      if (remap) {
        const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
        SI.push(remap[si.getX(i)], remap[si.getY(i)], remap[si.getZ(i)], remap[si.getW(i)]);
        SW.push(sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i));
      } else SI.push(bi, 0, 0, 0), SW.push(1, 0, 0, 0);
    }
    const idx = g.index ? g.index.array : Array.from({ length: pos.count }, (_, k) => k);
    const start = g.drawRange?.start ?? 0, end = Math.min(idx.length, start + (Number.isFinite(g.drawRange?.count) ? g.drawRange.count : idx.length));
    for (let t = start; t + 2 < end; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      if (cut && (alphas[a] + alphas[b] + alphas[c]) / 3 < 0.5) continue; // a hair card's or a lash's clear part
      I.push(base + a, base + b, base + c);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Cl, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  geo.setIndex(I);
  const out = { geometry: geo, names, inverses, tris: I.length / 3 };
  bakes.set(key, out);
  return out;
}

/** The crowd look's mesh for crew member `m`, on its own bones, from bake `B`. Added under the person's `outer`. */
export function crowdMesh(m, B) {
  const outer = m.body.outer, byName = new Map();
  outer.traverse((o) => o.isBone && !byName.has(o.name) && byName.set(o.name, o));
  const bones = B.names.map((n) => byName.get(n) ?? new THREE.Bone());
  const mesh = new THREE.SkinnedMesh(B.geometry, CROWD_MAT);
  mesh.userData.crowd = true;
  mesh.name = 'crowd';
  outer.add(mesh);
  mesh.bind(new THREE.Skeleton(bones, B.inverses), new THREE.Matrix4());
  // Culled by a fixed sphere round the body in its own frame (a person in any pose, arms up, is inside it), so a crowd
  // figure behind you costs nothing.
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6);
  mesh.frustumCulled = true;
  return mesh;
}

// --- who is drawn how ----------------------------------------------------------------------------------------------

const LIVE = new Set();
const _eye = new THREE.Vector3(), _p = new THREE.Vector3();

/** Crew member `m` is in the scene from now on (crew.mjs, on the root's `added`), or no longer (`removed`). */
export function live(m, on) {
  if (on) LIVE.add(m);
  else LIVE.delete(m);
}

function shown(o) {
  for (let q = o; q; q = q.parent) {
    if (!q.visible) return false;
    if (q.isScene) return true;
  }
  return false;
}

let wait = 0;
/** Every frame (main.mjs, before the crew's clips are stepped): every `FULL.every` s, who is near enough for the full
 *  look. `camera` is where you see from. */
export function lodFrame(camera, dt) {
  if ((wait -= dt) > 0) return;
  wait = FULL.every;
  camera.getWorldPosition(_eye);
  const list = [];
  for (const m of LIVE) {
    if (!m.lod) continue;
    if (!shown(m.root)) {
      m.dist = Infinity;
      if (m.look === 'full' && !m.pinned) m.want(false);
      continue;
    }
    m.dist = m.root.getWorldPosition(_p).distanceTo(_eye);
    list.push(m);
  }
  list.sort((a, b) => a.dist - b.dist);
  let n = 0;
  for (const m of list) {
    const near = m.pinned || m.dist < (m.look === 'full' ? FULL.far : FULL.near);
    const full = near && (m.pinned || n < FULL.max);
    if (full) n++;
    m.want(full);
  }
}

/** For the console (`__carrier.crowdInfo()`): how many of each look are in the scene, and the bakes. */
export function lodInfo() {
  const by = { full: 0, crowd: 0, hidden: 0, loading: 0 };
  for (const m of LIVE) {
    if (!shown(m.root)) by.hidden++;
    else by[m.look ?? 'full']++;
    if (m.dressing) by.loading++;
  }
  return { ...by, live: LIVE.size, bakes: bakes.size, tris: [...bakes.values()].reduce((s, b) => s + b.tris, 0) / Math.max(1, bakes.size) | 0, FULL };
}
