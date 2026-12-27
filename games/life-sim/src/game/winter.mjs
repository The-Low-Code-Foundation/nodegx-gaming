// Christmas mode's winter clothes (christmas.mjs): a padded coat, a knitted hat with a bobble and a scarf for every Sim
// outdoors, and a Santa hat at a Christmas party. None of the twelve people owns a coat, so each piece is made for the
// body it goes on, from that body's own mesh, measured in its bind space (so it fits whatever pose the Sim is in when it
// is made, and moves as the body does):
//   - the coat is a shell grown out from the body's top half (the torso and shoulders, the arms to above the wrist, the
//     hips down to a hem), skinned to the same skeleton with the same weights, so it never passes through the body;
//   - the hat is measured round the head and the hair above a brim line (across the forehead, above the ears, down to
//     the nape) and hung on the head bone: nothing of the head or the hair above the brim is outside it;
//   - the scarf is measured round the base of the neck, resting on the shoulders (and the coat on them), with two ends
//     down the front over the coat, and hung on the upper chest bone.
// `winterWear(body, colours)` → { show(kind), dispose() }: kind 'out' (coat, hat and scarf), 'santa' (a Santa hat),
// 'santaOut' (coat, scarf and a Santa hat), or null (nothing).
import * as THREE from 'three';

const V = () => new THREE.Vector3();
const CHAIN = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'];

// Which slot a bone belongs to: its own (`ls_<slot>`) or the nearest slot above it (a finger is the hand's).
function slotsOf(skel) {
  return skel.bones.map((b) => {
    for (let o = b; o; o = o.parent) if (o.name?.startsWith('ls_')) return o.name === 'ls_root' ? 'hips' : o.name.slice(3);
    return null;
  });
}

// The body's frame in bind space: an origin between the feet, its left, up and forward, and metres per bind unit (the
// spine's length in the world over its length in bind space: bones don't stretch, so any pose gives the same answer).
function frameOf(mesh, outer) {
  const skel = mesh.skeleton;
  outer.updateMatrixWorld(true);
  const index = new Map(skel.bones.map((b, i) => [b.name, i]));
  const has = (n) => index.has(`ls_${n}`) || (n === 'hips' && index.has('ls_root'));
  const i = (n) => index.get(`ls_${n}`) ?? (n === 'hips' ? index.get('ls_root') : undefined);
  const bindAt = (n) => V().setFromMatrixPosition(skel.boneInverses[i(n)].clone().invert());
  const worldAt = (n) => skel.bones[i(n)].getWorldPosition(V());
  let bindLen = 0, worldLen = 0, prev = null;
  for (const n of CHAIN) {
    if (!has(n)) continue;
    if (prev) (bindLen += bindAt(n).distanceTo(bindAt(prev))), (worldLen += worldAt(n).distanceTo(worldAt(prev)));
    prev = n;
  }
  const m = worldLen / bindLen;
  const origin = bindAt('leftFoot').add(bindAt('rightFoot')).multiplyScalar(0.5);
  const up = bindAt('head').sub(origin).normalize();
  const left = bindAt('leftUpperLeg').sub(bindAt('rightUpperLeg'));
  left.addScaledVector(up, -left.dot(up)).normalize();
  const fwd = V().crossVectors(left, up);
  if (has('leftToes') && bindAt('leftToes').sub(bindAt('leftFoot')).dot(fwd) < 0) fwd.negate(), left.negate();
  const toB = (p) => {
    const d = p.clone().sub(origin);
    return V().set(d.dot(left) * m, d.dot(up) * m, d.dot(fwd) * m);
  };
  const fromB = (x, y, z) => origin.clone().addScaledVector(left, x / m).addScaledVector(up, y / m).addScaledVector(fwd, z / m);
  // Any bone by its own name (the face's: Rocketbox's eyes and eyebrows), or null.
  const byName = (name) => (index.has(name) ? toB(V().setFromMatrixPosition(skel.boneInverses[index.get(name)].clone().invert())) : null);
  return { m, up, left, fwd, origin, toB, fromB, has, byName, at: (n) => toB(bindAt(n)), bone: (n) => skel.bones[i(n)], inverse: (n) => skel.boneInverses[i(n)] };
}

// Every vertex in bind space (its morphs as they are now), in the body's frame (metres), and the slot it moves with.
function pointsOf(mesh, frame, slots) {
  const g = mesh.geometry, pos = g.attributes.position, n = pos.count;
  const morphs = g.morphAttributes.position ?? [], inf = mesh.morphTargetInfluences ?? [];
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const bind = new Float32Array(n * 3), local = new Float32Array(n * 3), slot = new Array(n);
  const v = V(), base = V();
  for (let k = 0; k < n; k++) {
    v.fromBufferAttribute(pos, k);
    base.copy(v);
    for (let j = 0; j < morphs.length; j++) {
      if (!inf[j]) continue;
      const d = morphs[j];
      if (g.morphTargetsRelative) v.x += d.getX(k) * inf[j], v.y += d.getY(k) * inf[j], v.z += d.getZ(k) * inf[j];
      else v.x += (d.getX(k) - base.x) * inf[j], v.y += (d.getY(k) - base.y) * inf[j], v.z += (d.getZ(k) - base.z) * inf[j];
    }
    local.set([v.x, v.y, v.z], k * 3);
    v.applyMatrix4(mesh.bindMatrix);
    const b = frame.toB(v);
    bind.set([b.x, b.y, b.z], k * 3);
    let best = 0, w = -1;
    for (let c = 0; c < 4; c++) if (sw.getComponent(k, c) > w) (w = sw.getComponent(k, c)), (best = si.getComponent(k, c));
    slot[k] = slots[best];
  }
  return { bind, local, slot, n };
}
// Round 23: something borrowed (a top, jeans, hair: wardrobe.mjs `graft`) was made on its lender, whose standing pose and
// list of bones are not this person's. For measuring it, and for growing a coat out of it, the same mesh as it stands on
// `own` (one of this person's own meshes): every vertex moved there by the bones it hangs from.
function onOwn(mesh, own) {
  if (!mesh.userData.graft || mesh === own) return mesh;
  const from = mesh.geometry, pos = from.attributes.position, si = from.attributes.skinIndex, sw = from.attributes.skinWeight;
  const to = mesh.skeleton.bones.map((b) => own.skeleton.bones.indexOf(b)), back = own.bindMatrix.clone().invert();
  const per = to.map((t, i) => (t < 0 ? new THREE.Matrix4() : back.clone().multiply(own.skeleton.boneInverses[t].clone().invert()).multiply(mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix)));
  const position = new Float32Array(pos.count * 3), skinIndex = new Uint16Array(pos.count * 4), v = V(), sum = V(), p = V();
  for (let k = 0; k < pos.count; k++) {
    v.fromBufferAttribute(pos, k), sum.set(0, 0, 0);
    let all = 0;
    for (let c = 0; c < 4; c++) {
      const w = sw.getComponent(k, c), b = si.getComponent(k, c);
      skinIndex[k * 4 + c] = Math.max(0, to[b] ?? 0);
      if (w > 0) sum.addScaledVector(p.copy(v).applyMatrix4(per[b]), w), (all += w);
    }
    sum.divideScalar(all || 1).toArray(position, k * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3)), g.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4)), g.setAttribute('skinWeight', sw);
  g.setIndex(from.index);
  return { geometry: g, material: mesh.material, skeleton: own.skeleton, bindMatrix: own.bindMatrix, bindMode: own.bindMode, userData: {} };
}
// The vertices a mesh's own triangles use (the three meshes of a Rocketbox person share one vertex list).
function usedBy(mesh) {
  const idx = mesh.geometry.index, used = new Set();
  if (idx) for (let k = 0; k < idx.count; k++) used.add(idx.getX(k));
  else for (let k = 0; k < mesh.geometry.attributes.position.count; k++) used.add(k);
  return used;
}
const kindOf = (mesh) => {
  const name = [mesh.material].flat()[0]?.name ?? '';
  return /_opacity$/i.test(name) ? 'hair' : /_head$/i.test(name) ? 'head' : /_body$/i.test(name) ? 'body' : null;
};

// ---- knitted and padded looks ----
function canvasTex(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
// Ribs of knitting (light and dark lines down the hat), and a scarf's stripes.
const ribs = () => canvasTex(64, 16, (g, w, h) => {
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 4) (g.fillStyle = 'rgba(0,0,0,0.16)'), g.fillRect(x, 0, 1.5, h), (g.fillStyle = 'rgba(255,255,255,0.5)'), g.fillRect(x + 2, 0, 1, h);
  for (let y = 0; y < h; y += 2) (g.fillStyle = 'rgba(0,0,0,0.05)'), g.fillRect(0, y, w, 1);
});
let RIBS = null;
const knit = (colour, extra = {}) => new THREE.MeshStandardMaterial({ color: colour, map: (RIBS ??= ribs()), roughness: 0.95, side: THREE.DoubleSide, ...extra });
function stripes(a, b) {
  return canvasTex(16, 64, (g, w, h) => {
    for (let y = 0; y < h; y += 16) (g.fillStyle = a), g.fillRect(0, y, w, 10), (g.fillStyle = b), g.fillRect(0, y + 10, w, 6);
    for (let x = 0; x < w; x += 3) (g.fillStyle = 'rgba(0,0,0,0.12)'), g.fillRect(x, 0, 1, h);
  });
}
// The coat: its colour in padded bands (a puffer jacket's quilting) and a zip down the middle of the front, worked out
// from the coat's own bind-space position (so the bands stay level on the body whatever it does).
function coatMaterial(colour, axes) {
  const material = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.62, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { bandUp: { value: axes.up }, bandSide: { value: axes.side }, bandFwd: { value: axes.fwd } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 bandUp, bandSide, bandFwd;\nvarying vec3 vCoat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoat = vec3(dot(position, bandUp.xyz) - bandUp.w, dot(position, bandSide.xyz) - bandSide.w, dot(position, bandFwd.xyz) - bandFwd.w);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCoat;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float q = fract(vCoat.x / 0.085);
        diffuseColor.rgb *= 0.78 + 0.22 * sin(q * 3.14159);
        if (abs(vCoat.y) < 0.006 && vCoat.z > 0.0 && vCoat.x > 0.75) diffuseColor.rgb *= 0.45;`);
  };
  material.customProgramCacheKey = () => 'winter-coat';
  return material;
}
// A metres-along-an-axis reading of a mesh-local position: [axis (scaled), offset] as a vec4.
function axisReader(mesh, frame, dir) {
  const inv = mesh.bindMatrix.clone().invert();
  const p0 = frame.fromB(0, 0, 0).applyMatrix4(inv), p1 = frame.fromB(dir[0], dir[1], dir[2]).applyMatrix4(inv);
  const a = p1.sub(p0);
  a.divideScalar(a.lengthSq());
  return new THREE.Vector4(a.x, a.y, a.z, a.dot(p0));
}

// ---- the coat ----
const COAT = { torso: 0.026, upper: 0.019, lower: 0.016 };
const SLOT_PART = {
  hips: 'torso', spine: 'torso', chest: 'torso', upperChest: 'torso', leftShoulder: 'torso', rightShoulder: 'torso',
  leftUpperLeg: 'torso', rightUpperLeg: 'torso', leftUpperArm: 'upper', rightUpperArm: 'upper', leftLowerArm: 'lower', rightLowerArm: 'lower'
};
const hemOf = (frame) => frame.at('leftUpperLeg').y - 0.05;
// How far a point is past the wrist (metres; less than 0: up the forearm), for a slot of the left or the right arm.
function wristsOf(frame) {
  const arms = ['left', 'right'].map((side) => {
    const hand = frame.at(`${side}Hand`), dir = hand.clone().sub(frame.at(`${side}LowerArm`)).normalize();
    return { side, hand, dir };
  });
  return (at, s) => {
    const a = arms.find((x) => s.startsWith(x.side));
    return at.clone().sub(a.hand).dot(a.dir);
  };
}
// `armsOnly`: a head mesh, which on some people carries the bare arms' skin (the skin texture's), and may carry long
// hair down the back: only its arms go into the coat.
function makeCoat(mesh, frame, pts, colour, armsOnly = false, collar = 0.01) {
  const { bind, local, slot, n } = pts;
  const hem = hemOf(frame);
  // The cuffs (`wristsOf`): a little up the forearm from the wrist, whichever bone the skin there moves with (on some people the
  // forearm's lower half follows the hand).
  const upWrist = wristsOf(frame);
  const neck = frame.at('neck').y;
  const P = (k) => V().set(bind[k * 3], bind[k * 3 + 1], bind[k * 3 + 2]);
  const part = new Array(n).fill(null);
  for (let k = 0; k < n; k++) {
    const s = slot[k];
    let p = (part[k] = SLOT_PART[s] ?? null);
    if (/Hand$/.test(s ?? '') && upWrist(P(k), s) < -0.012) p = part[k] = 'lower';
    if (!p || (armsOnly && p === 'torso')) {
      part[k] = null;
      continue;
    }
    const at = P(k);
    if ((s === 'hips' || /UpperLeg/.test(s)) && at.y < hem) part[k] = null;
    if (/LowerArm/.test(s) && upWrist(at, s) > -0.012) part[k] = null;
    if (p === 'torso' && at.y > neck + collar) part[k] = null;
  }
  // Smooth normals: each face's, area-weighted, summed at every vertex in the same place (the mesh is split at its seams).
  const idx = mesh.geometry.index, key = (k) => `${Math.round(bind[k * 3] * 2000)},${Math.round(bind[k * 3 + 1] * 2000)},${Math.round(bind[k * 3 + 2] * 2000)}`;
  const sums = new Map(), a = V(), b = V(), c = V(), f = V();
  const tris = [];
  for (let t = 0; t < idx.count; t += 3) {
    const i0 = idx.getX(t), i1 = idx.getX(t + 1), i2 = idx.getX(t + 2);
    a.copy(P(i0)), b.copy(P(i1)), c.copy(P(i2));
    f.crossVectors(b.sub(a), c.sub(a));
    for (const k of [i0, i1, i2]) {
      const s = sums.get(key(k)) ?? sums.set(key(k), V()).get(key(k));
      s.add(f);
    }
    if (part[i0] && part[i1] && part[i2]) tris.push(i0, i1, i2);
  }
  // Out along the normal by the padding (in bind space), and back into the mesh's own space.
  const inv = mesh.bindMatrix.clone().invert();
  const position = new Float32Array(local), normal = new Float32Array(n * 3);
  const dir = V(), out = V();
  for (let k = 0; k < n; k++) {
    // (A vertex of the shared list that the body's own triangles don't use: the head's, the hair's.)
    if (!part[k] || !sums.has(key(k))) continue;
    const s = sums.get(key(k)).clone().normalize();
    const pad = COAT[part[k]];
    // The frame's axes back to bind space for the normal; then the point moved out and into mesh space.
    dir.copy(frame.left).multiplyScalar(s.x).addScaledVector(frame.up, s.y).addScaledVector(frame.fwd, s.z).normalize();
    out.fromArray(bind, k * 3);
    const p = frame.fromB(out.x, out.y, out.z).addScaledVector(dir, pad / frame.m).applyMatrix4(inv);
    position.set([p.x, p.y, p.z], k * 3);
    const nl = dir.clone().transformDirection(inv);
    normal.set([nl.x, nl.y, nl.z], k * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('skinIndex', mesh.geometry.attributes.skinIndex);
  g.setAttribute('skinWeight', mesh.geometry.attributes.skinWeight);
  g.setIndex(tris);
  const axes = { up: axisReader(mesh, frame, [0, 1, 0]), side: axisReader(mesh, frame, [1, 0, 0]), fwd: axisReader(mesh, frame, [0, 0, 1]) };
  const coat = new THREE.SkinnedMesh(g, coatMaterial(colour, axes));
  coat.name = 'winter-coat';
  coat.bind(mesh.skeleton, mesh.bindMatrix);
  coat.bindMode = mesh.bindMode;
  coat.frustumCulled = false;
  coat.castShadow = true;
  coat.userData.winter = true;
  return coat;
}

// ---- the hat ----
// The head and hair above the brim, as columns round the head: for each column and height, the furthest any of them
// reaches out at or above that height (and from the columns either side), plus a little room. So the knitted surface
// never cuts through the head or the hair.
const HAT = { cols: 44, rows: 14, room: 0.011, front: 0.032, back: 0.025, cuff: 0.034, cuffOut: 0.008, hair: 0.025 };
function hatShape(heads, hairs, face) {
  if (heads.length < 20 || !face) return null;
  // The skull, from the face's bones: an egg behind the brow (the eyebrows' middle), a head's size. What is inside it
  // (with room for hair lying close: HAT.hair) goes under the hat; anything further out (a ponytail, a bun, a quiff,
  // even when it is part of the head's own mesh) does not shape the hat.
  const { brow, eyes } = face;
  const E = { x: eyes.x, y: brow.y + 0.005, z: brow.z - 0.095, rx: 0.08, ry: 0.115, rz: 0.105 };
  const grow = 1 + HAT.hair / 0.09;
  const near = (p) => ((p.x - E.x) / E.rx) ** 2 + ((p.y - E.y) / E.ry) ** 2 + ((p.z - E.z) / E.rz) ** 2 <= grow * grow;
  // The brim: across the forehead a little above the eyebrows, above the ears, and down to the nape at the back.
  const brimAt = (z) => THREE.MathUtils.lerp(brow.y - HAT.back, brow.y + HAT.front, THREE.MathUtils.clamp((z - (brow.z - 0.2)) / 0.2, 0, 1));
  const cx = E.x, cz = E.z, lowest = brow.y - HAT.back - 0.01;
  let top = -Infinity;
  for (const p of heads) if (near(p)) top = Math.max(top, p.y);
  const inside = [...heads, ...hairs].filter((p) => near(p) && p.y >= brimAt(p.z) - 0.012);
  if (inside.length < 20) return null;
  const high = Math.max(...inside.map((p) => p.y)) + HAT.room;
  const C = HAT.cols, R = HAT.rows;
  // Column by column: the brim's height there (on the head's own outline), then the radius at each row's height.
  const colOf = (p) => ((Math.round((Math.atan2(p.x - cx, p.z - cz) / (Math.PI * 2)) * C) % C) + C) % C;
  const byCol = Array.from({ length: C }, () => []);
  for (const p of inside) byCol[colOf(p)].push([Math.hypot(p.x - cx, p.z - cz), p.y]);
  const rows = [];
  const brims = [];
  for (let c = 0; c < C; c++) {
    const th = (c / C) * Math.PI * 2;
    const reachNear = Math.max(0.06, ...[-1, 0, 1].flatMap((d) => byCol[(c + d + C) % C].filter(([, y]) => y < lowest + 0.06).map(([r]) => r)));
    brims.push(brimAt(cz + Math.cos(th) * reachNear));
  }
  for (let r = 0; r <= R; r++) {
    const ring = [];
    for (let c = 0; c < C; c++) {
      const y = brims[c] + (high - brims[c]) * (r / R) ** 0.85;
      const below = r === 0 ? 0.012 : ((high - brims[c]) / R) * 1.2;
      let reach = 0;
      for (const d of [-1, 0, 1]) for (const [d2, py] of byCol[(c + d + C) % C]) if (py >= y - below && d2 > reach) reach = d2;
      ring.push({ y, r: reach ? reach + HAT.room : 0 });
    }
    rows.push(ring);
  }
  // Smoothed round the head (never smaller than measured), and kept from bulging back out above (a dome).
  for (const ring of rows) {
    const raw = ring.map((s) => s.r);
    ring.forEach((s, c) => (s.r = Math.max(raw[c], (raw[(c + C - 1) % C] + 2 * raw[c] + raw[(c + 1) % C]) / 4)));
  }
  for (let c = 0; c < C; c++) {
    for (let r = R - 1; r >= 0; r--) rows[r][c].r = Math.max(rows[r][c].r, rows[r + 1][c].r);
    // The last rows round the crown, so the top is a dome and not a flat lid.
    rows[R][c].r = Math.min(rows[R][c].r, rows[R - 1][c].r * 0.45);
  }
  return { cx, cz, high, rows, C, R, top, brimAt, near };
}
// The surface: a lip and a folded cuff at the brim, then the rows up to the crown and a point at the top.
function hatGeometry(shape, { cuff = HAT.cuff, cuffOut = HAT.cuffOut, closed = true } = {}) {
  const { cx, cz, rows, C, R, high } = shape;
  const verts = [], uvs = [], index = [];
  const ringAt = (fn, v) => {
    const start = verts.length / 3;
    for (let c = 0; c <= C; c++) {
      const th = ((c % C) / C) * Math.PI * 2, [r, y] = fn(c % C);
      verts.push(cx + Math.sin(th) * r, y, cz + Math.cos(th) * r);
      uvs.push((c / C) * 14, v);
    }
    return start;
  };
  const rAtY = (c, y) => {
    for (let r = 0; r < R; r++) if (rows[r + 1][c].y >= y) return rows[r][c].r;
    return rows[R][c].r;
  };
  const rings = [];
  rings.push(ringAt((c) => [rows[0][c].r - 0.002, rows[0][c].y], 0));
  rings.push(ringAt((c) => [rows[0][c].r + cuffOut, rows[0][c].y], 0.05));
  rings.push(ringAt((c) => [rAtY(c, rows[0][c].y + cuff) + cuffOut, rows[0][c].y + cuff], 0.3));
  rings.push(ringAt((c) => [rAtY(c, rows[0][c].y + cuff), rows[0][c].y + cuff + 0.003], 0.33));
  let v = 0.33;
  for (let r = 0; r <= R; r++) {
    const y0 = rows[0][0].y + cuff;
    if (rows[r][0].y <= y0 + 0.004 && r < R) continue;
    v += 0.12;
    rings.push(ringAt((c) => [rows[r][c].r, rows[r][c].y], v));
  }
  for (let k = 0; k + 1 < rings.length; k++)
    for (let c = 0; c < C; c++) {
      const a = rings[k] + c, b = rings[k + 1] + c;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  if (closed) {
    const tip = verts.length / 3;
    verts.push(cx, high + 0.01, cz);
    uvs.push(0.5, v + 0.1);
    const last = rings[rings.length - 1];
    for (let c = 0; c < C; c++) index.push(last + c, tip, last + c + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
// A pompom: a fluffy ball (an icosahedron, its points pushed in and out a little).
function pompom(r, material) {
  const g = new THREE.SphereGeometry(r, 18, 14), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const s = 1 + Math.sin(p.getX(k) * 517 + p.getY(k) * 331) * Math.cos(p.getZ(k) * 467) * 0.07;
    p.setXYZ(k, p.getX(k) * s, p.getY(k) * s, p.getZ(k) * s);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  return m;
}
// The Santa hat's floppy point: a cone from the crown curving back and to one side, drooping, with a white bobble.
function santaPoint(shape, red, white) {
  const { cx, cz, high, rows, C, R } = shape;
  const base = rows[Math.max(0, R - 4)];
  const r0 = Math.max(0.05, Math.min(...base.map((s) => s.r)) * 0.92), y0 = Math.min(...base.map((s) => s.y));
  const S = 10, M = 16, verts = [], index = [];
  const spine = (s) => [cx + 0.05 * s * s, y0 + 0.17 * s - 0.1 * s * s * s + (high - y0) * 0.3, cz - 0.2 * s * s];
  for (let k = 0; k <= S; k++) {
    const s = k / S, [x, y, z] = spine(s), r = r0 * (1 - s) ** 1.1 + 0.006;
    for (let j = 0; j <= M; j++) {
      const a = (j / M) * Math.PI * 2;
      verts.push(x + Math.sin(a) * r, y + Math.cos(a) * r * 0.25 * s, z + Math.cos(a) * r);
    }
  }
  for (let k = 0; k < S; k++)
    for (let j = 0; j < M; j++) {
      const a = k * (M + 1) + j, b = a + M + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const cone = new THREE.Mesh(g, red);
  cone.castShadow = true;
  const ball = pompom(0.03, white);
  ball.position.set(...spine(1));
  ball.position.y -= 0.01;
  return [cone, ball];
}

// ---- the scarf ----
const SCARF = { cols: 48, w: 0.034, h: 0.05, room: 0.012, gap: 0.006 };
// `pts`: [{ points, used, kind }] for the body and head meshes. The shoulders and chest are the body mesh's own (a
// head mesh can carry long hair down onto the shoulders, which a scarf goes under, not over); the neck is either's,
// close to the neck's line.
function scarfShape(pts, frame, neckY) {
  let ns = [];
  const torso = [], spare = [], axis = frame.at('neck');
  for (const { points: P, used, kind } of pts)
    for (const k of used) {
      const s = P.slot[k];
      if (!s) continue;
      const x = P.bind[k * 3], y = P.bind[k * 3 + 1], z = P.bind[k * 3 + 2];
      const d = Math.hypot(x - axis.x, z - axis.z);
      // (Some people's necks move with the head bone low down, or with the upper chest: those count as a second choice.)
      if (y > neckY - 0.03 && y < neckY + 0.06 && d < 0.09) (s === 'neck' ? ns : (s === 'head' || s === 'upperChest') && y > neckY ? spare : []).push([x, y, z]);
      if (kind === 'body' && SLOT_PART[s] && y > neckY - 0.45 && !(d < 0.09 && y > neckY)) torso.push([x, y, z, SLOT_PART[s]]);
    }
  if (ns.length < 10) ns = ns.concat(spare);
  if (ns.length < 10) return null;
  const cx = ns.reduce((s, p) => s + p[0], 0) / ns.length, cz = ns.reduce((s, p) => s + p[2], 0) / ns.length;
  const C = SCARF.cols, colOf = (x, z) => ((Math.round((Math.atan2(x - cx, z - cz) / (Math.PI * 2)) * C) % C) + C) % C;
  const neckR = new Array(C).fill(0);
  for (const [x, y, z] of ns) {
    const c = colOf(x, z), d = Math.hypot(x - cx, z - cz);
    for (const e of [-1, 0, 1]) neckR[(c + e + C) % C] = Math.max(neckR[(c + e + C) % C], d);
  }
  const fill = Math.max(...neckR) * 0.8;
  const cols = [];
  for (let c = 0; c < C; c++) {
    const rin = Math.max(neckR[c], fill) + SCARF.room;
    // How high the shoulders (and the coat on them) come under this part of the scarf.
    let floor = neckY - 0.06;
    for (const [x, y, z, part] of torso) {
      const d = Math.hypot(x - cx, z - cz);
      if (d < rin - 0.005 || d > rin + SCARF.w + 0.005) continue;
      const cc = colOf(x, z);
      if (Math.min((cc - c + C) % C, (c - cc + C) % C) > 1) continue;
      floor = Math.max(floor, y + COAT[part] + SCARF.gap);
    }
    cols.push({ rin, y: Math.max(neckY + 0.005, floor + SCARF.h / 2) });
  }
  const raw = cols.map((s) => s.y);
  cols.forEach((s, c) => (s.y = Math.max(raw[c], (raw[(c + C - 1) % C] + raw[c] * 2 + raw[(c + 1) % C]) / 4)));
  return { cx, cz, cols, C, torso };
}
function scarfGeometry(shape) {
  const { cx, cz, cols, C } = shape, M = 12, verts = [], uvs = [], index = [];
  for (let c = 0; c <= C; c++) {
    const s = cols[c % C], th = ((c % C) / C) * Math.PI * 2, rc = s.rin + SCARF.w / 2;
    for (let j = 0; j <= M; j++) {
      const a = (j / M) * Math.PI * 2, r = rc + Math.cos(a) * SCARF.w / 2 * (1 + 0.06 * Math.sin(c * 1.7)), y = s.y + Math.sin(a) * SCARF.h / 2;
      verts.push(cx + Math.sin(th) * r, y, cz + Math.cos(th) * r);
      uvs.push(j / M, (c / C) * 6);
    }
  }
  for (let c = 0; c < C; c++)
    for (let j = 0; j < M; j++) {
      const a = c * (M + 1) + j, b = a + M + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
// An end of the scarf hanging down the chest from the knot: a flat strip that keeps just clear of the front of the
// coat all the way down (measured at each height on the body under it).
function scarfEnd(shape, x0, length, lift) {
  const { cx, cz, cols, C, torso } = shape;
  const front = cols[0], startY = front.y - SCARF.h * 0.3;
  const W = 0.066, T = 0.012, steps = 9, verts = [], uvs = [], index = [];
  const zAt = (x, y) => {
    let z = cz + front.rin;
    for (const [px, py, pz, part] of torso) if (Math.abs(px - x) < W / 2 + 0.01 && Math.abs(py - y) < 0.025) z = Math.max(z, pz + COAT[part] + SCARF.gap + lift);
    return z;
  };
  for (let k = 0; k <= steps; k++) {
    const y = startY - (length * k) / steps, x = cx + x0 + 0.004 * k;
    const z = zAt(x, y) + (k === 0 ? SCARF.w * 0.4 : 0);
    for (const [dx, dz] of [[-W / 2, 0], [W / 2, 0], [W / 2, T], [-W / 2, T]]) verts.push(x + dx, y, z + dz), uvs.push(dx > 0 ? 1 : 0, (k / steps) * 3);
  }
  for (let k = 0; k < steps; k++)
    for (let f = 0; f < 4; f++) {
      const a = k * 4 + f, b = k * 4 + ((f + 1) % 4);
      index.push(a, a + 4, b, b, a + 4, b + 4);
    }
  const last = steps * 4;
  index.push(last, last + 2, last + 1, last, last + 3, last + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Geometry made in the body's frame (metres), moved onto a bone: the bone-local points of what was measured, so the
// piece hangs on the bone exactly where it was made, whatever pose the Sim is in.
function onBone(geometry, frame, slot, mesh) {
  const inv = frame.inverse(slot), p = geometry.attributes.position, v = V();
  for (let k = 0; k < p.count; k++) {
    v.copy(frame.fromB(p.getX(k), p.getY(k), p.getZ(k))).applyMatrix4(inv);
    p.setXYZ(k, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}
const hang = (object, frame, slot) => {
  object.traverse((o) => {
    if (!o.isMesh) return;
    // A mesh's own position (a pompom) goes into its geometry, so all of it moves onto the bone the same way.
    o.updateMatrix();
    o.geometry.applyMatrix4(o.matrix);
    o.position.set(0, 0, 0);
    o.rotation.set(0, 0, 0);
    o.scale.set(1, 1, 1);
    onBone(o.geometry, frame, slot);
    o.castShadow = true;
  });
  object.userData.winter = true;
  object.visible = false;
  frame.bone(slot).add(object);
  return object;
};

// Every piece for one body. `colours`: { coat, hat, scarf, scarf2 } as numbers or CSS strings.
export function winterWear(body, colours) {
  const meshes = [];
  body.outer.traverse((o) => o.isSkinnedMesh && o.visible && !o.userData.winter && kindOf(o) && meshes.push(o));
  if (!meshes.length) return null;
  let own = null, ownBody = null;
  body.outer.traverse((o) => {
    if (!o.isSkinnedMesh || o.userData.graft || o.userData.winter) return;
    if (kindOf(o)) own ??= o;
    if (kindOf(o) === 'body') ownBody ??= o;
  });
  const frame = frameOf(own, body.outer), stood = new Map(meshes.map((m) => [m, onOwn(m, own)]));
  if (!['head', 'neck', 'leftFoot', 'rightFoot', 'leftUpperLeg', 'rightUpperLeg', 'leftHand', 'rightHand'].every(frame.has)) return null;
  const slots = slotsOf(own.skeleton);
  const P = new Map(meshes.map((m) => [m, pointsOf(stood.get(m), frame, slots)]));
  const pieces = { coat: [], hat: null, scarf: null, santa: null };
  // The coat, from their own body, whatever they have on (round 23: in someone else's clothes their own body is there,
  // but hidden, and a coat is cut to fit the person, not a shirt's wide shoulders).
  const borrowed = meshes.filter((m) => m.userData.graft && kindOf(m) === 'body'), shapes = [...meshes.filter((m) => !borrowed.includes(m)), ...(borrowed.length && ownBody ? [ownBody] : [])];
  if (borrowed.length && ownBody) P.set(ownBody, pointsOf(ownBody, frame, slots)), stood.set(ownBody, ownBody);
  for (const m of shapes) if (kindOf(m) === 'body' || kindOf(m) === 'head') {
    const coat = makeCoat(stood.get(m), frame, P.get(m), colours.coat, kindOf(m) === 'head', borrowed.length ? 0.05 : 0.01);
    if (!coat.geometry.index.count) {
      coat.geometry.dispose();
      continue;
    }
    coat.visible = false;
    coat.userData.of = m;
    m.parent.add(coat);
    pieces.coat.push(coat);
  }
  // The head and hair that move with the head.
  const heads = [], hairs = [];
  for (const m of meshes) {
    const kind = kindOf(m);
    if (kind !== 'head' && kind !== 'hair') continue;
    const pts = P.get(m);
    for (const k of usedBy(m)) if (pts.slot[k] === 'head' || kind === 'hair') (kind === 'head' ? heads : hairs).push(V().fromArray(pts.bind, k * 3));
  }
  const brow = frame.byName('Bip01_MMiddleEyebrow'), eyeL = frame.byName('Bip01_LEye'), eyeR = frame.byName('Bip01_REye');
  const shape = hatShape(heads, hairs, brow && eyeL && eyeR ? { brow, eyes: eyeL.add(eyeR).multiplyScalar(0.5) } : null);
  if (shape) {
    const hatMat = knit(colours.hat), white = knit(0xfbfbf6, { map: null, roughness: 1 });
    const hat = new THREE.Group();
    hat.add(new THREE.Mesh(hatGeometry(shape), hatMat));
    const bob = pompom(0.042, knit(colours.scarf2 ?? 0xfbfbf6, { map: null, roughness: 1 }));
    bob.position.set(shape.cx, shape.high + 0.03, shape.cz - 0.006);
    hat.add(bob);
    pieces.hat = hang(hat, frame, 'head');
    // The Santa hat: red, a thick white fur cuff, and its floppy point.
    const red = new THREE.MeshStandardMaterial({ color: 0xc8202c, roughness: 0.85, side: THREE.DoubleSide });
    const santa = new THREE.Group();
    santa.add(new THREE.Mesh(hatGeometry(shape, { cuff: 0.05, cuffOut: 0.016 }), red));
    const fur = new THREE.Mesh(hatGeometry({ ...shape, rows: shape.rows.map((ring) => ring.map((s) => ({ ...s, r: s.r + 0.004 }))) }, { cuff: 0.052, cuffOut: 0.02 }), white);
    // Only the cuff of the second surface shows white (its crown is inside the red one): keep just the lip and cuff.
    fur.geometry.setIndex(new THREE.BufferAttribute(fur.geometry.index.array.slice(0, 3 * 2 * shape.C * 3), 1));
    santa.add(fur, ...santaPoint(shape, red, white));
    pieces.santa = hang(santa, frame, 'head');
  }
  // Hair that stands off the head above the brim (a ponytail's root, a bun, a quiff) would come out through the hat:
  // while a hat is on, those triangles are left out of the hair and the head (each its own copy of the triangle list,
  // the vertices shared), and what hangs below the brim stays, as it would from under a real hat.
  const trims = [];
  const trimmed = (m, keep, coat = false) => {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(m.geometry.attributes)) g.setAttribute(name, a);
    g.morphAttributes = m.geometry.morphAttributes;
    g.morphTargetsRelative = m.geometry.morphTargetsRelative;
    g.setIndex(keep);
    g.boundingSphere = m.geometry.boundingSphere;
    g.boundingBox = m.geometry.boundingBox;
    trims.push({ mesh: m, full: m.geometry, trimmed: g, coat });
  };
  // Borrowed clothes under the coat: only what comes out of it is drawn (the hands and cuffs, the legs below the hem).
  const past = wristsOf(frame), hem = hemOf(frame), collar = frame.at('neck');
  // (Where the coat is open, over a low neck of their own, the shirt shows.)
  const lining = [];
  if (borrowed.length && ownBody) {
    const pts = P.get(ownBody), coat = pieces.coat.find((c) => c.geometry.attributes.position.count === pts.n && c.userData.of === ownBody);
    if (coat) for (const k of new Set(coat.geometry.index.array)) lining.push(V().fromArray(pts.bind, k * 3));
  }
  const cloth = (v) => v.y < collar.y - 0.2 || lining.some((c) => c.distanceToSquared(v) < 0.06 * 0.06);
  for (const m of borrowed) {
    const idx = m.geometry.index, pts = P.get(m), v = V(), keep = [];
    const inside = (k) => {
      const s = pts.slot[k] ?? '';
      v.fromArray(pts.bind, k * 3);
      if (/(LowerArm|Hand)$/.test(s)) return past(v, s) < -0.045;
      if (!SLOT_PART[s]) return false;
      // (A top longer than the coat is tucked up in it; a collar close round the neck stays, under the scarf.)
      if (/hips|UpperLeg/.test(s)) return m.userData.piece === 0 || v.y > hem + 0.03;
      return (v.y < collar.y - 0.01 || Math.hypot(v.x - collar.x, v.z - collar.z) > 0.1) && cloth(v);
    };
    for (let t = 0; t < idx.count; t += 3) {
      const tri = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
      if (!tri.every(inside)) keep.push(...tri);
    }
    if (keep.length === idx.count) continue;
    trimmed(m, keep, true);
    // What is left of it round the chest is under the coat: drawn as if a little further off (the clothes shader's
    // `wBack`), so that it shows in the opening and never over the coat's edge.
    const was = m.geometry.attributes.wBack, back = new Float32Array(pts.n);
    for (let k = 0; k < pts.n; k++) back[k] = Math.max(was ? was.getX(k) : 0, SLOT_PART[pts.slot[k]] === 'torso' && !/hips|UpperLeg/.test(pts.slot[k]) ? 0.12 : 0);
    trims.at(-1).trimmed.setAttribute('wBack', new THREE.BufferAttribute(back, 1));
  }
  if (shape)
    for (const m of meshes) {
      const idx = m.geometry.index;
      if ((kindOf(m) !== 'hair' && kindOf(m) !== 'head') || !idx) continue;
      const pts = P.get(m), v = V(), keep = [];
      const above = (k) => (v.fromArray(pts.bind, k * 3), v.y >= shape.brimAt(v.z) - 0.004);
      const off = (k) => (v.fromArray(pts.bind, k * 3), !shape.near(v));
      for (let t = 0; t < idx.count; t += 3) {
        const tri = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
        if (tri.filter(above).length >= 2 && tri.some((k) => above(k) && off(k))) continue;
        keep.push(...tri);
      }
      if (keep.length === idx.count) continue;
      trimmed(m, keep);
    }
  // The scarf, from everything that is not hair.
  const neckY = frame.at('neck').y;
  const sShape = scarfShape([...P].filter(([m]) => shapes.includes(m) && kindOf(m) !== 'hair').map(([m, points]) => ({ points, used: usedBy(m), kind: kindOf(m) })), frame, neckY);
  if (sShape) {
    const tex = stripes(new THREE.Color(colours.scarf).getStyle(), new THREE.Color(colours.scarf2 ?? 0xfbfbf6).getStyle());
    const scarfMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide });
    const scarf = new THREE.Group();
    scarf.add(new THREE.Mesh(scarfGeometry(sShape), scarfMat), new THREE.Mesh(scarfEnd(sShape, 0.03, 0.26, 0), scarfMat), new THREE.Mesh(scarfEnd(sShape, 0.072, 0.2, 0.013), scarfMat));
    pieces.scarf = hang(scarf, frame, frame.has('upperChest') ? 'upperChest' : 'chest');
  }
  let shown = null;
  return {
    pieces,
    get shown() { return shown; },
    show(kind) {
      if (kind === shown) return;
      shown = kind;
      const out = kind === 'out' || kind === 'santaOut';
      for (const c of pieces.coat) c.visible = out;
      if (pieces.scarf) pieces.scarf.visible = out;
      if (pieces.hat) pieces.hat.visible = kind === 'out';
      if (pieces.santa) pieces.santa.visible = kind === 'santa' || kind === 'santaOut';
      for (const t of trims) t.mesh.geometry = (t.coat ? out : kind) ? t.trimmed : t.full;
    },
    dispose() {
      for (const t of trims) (t.mesh.geometry = t.full), t.trimmed.dispose();
      for (const o of [...pieces.coat, pieces.hat, pieces.scarf, pieces.santa]) {
        if (!o) continue;
        o.removeFromParent();
        o.traverse((x) => x.geometry?.dispose());
      }
    }
  };
}
