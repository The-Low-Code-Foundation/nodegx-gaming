// Your own arms in first person (design/ARMS.md): your forearms and hands, from the body and skin you chose on the card
// (you.mjs, `voyage.career.you`), in what you are wearing, doing what you are doing.
//
// Not a model of its own: you, loaded as the crew are (crew.mjs `crewMember(body, dept, { outfit })`), so the sleeves
// are the outfit's own cloth and colour on your body's proportions, then cut down (`cut`) to two meshes: the clothes'
// triangles that hang from a forearm (and the upper arm's last few centimetres), and your own body's hands, your skin
// toned as your face is on the card (`tint`). With your helmet shut the hands are the suit's gloves instead. A ring at
// each cuff (`cuffs`, the duty suit's glove ring with your department's band) covers the seam.
//
// Hung on the camera by your eye (`ARMS.eye` from your shoulders), the torso turned with your yaw but only
// `ARMS.torsoPitch` of your pitch, and posed bone by bone every frame (`frame`): per hand a wrist target and a hand frame
// (fingers, thumb, palm), a two-bone solve (`reach`) with the elbow toward a pole, a share of the hand's roll put into
// the forearm, the fingers curled. Targets are `grip`s (a bar: a point and an axis; the hand's frame follows from it,
// `gripFrame`) or poses in the torso's frame (`POSE`). A hand changing target goes over `ARMS.move` seconds on an arc.
//
// What each hand does comes from `state()` (main.mjs): weightless, the hold you have (`Floater.held`), hand over hand
// along it and onto the next, the free hand floating, the nearer one reaching toward the hold you would take; on a
// guide line (`startLine`) hand over hand, a pull each; at the helm the throttle and the stick (`C.grips.helm`,
// sets/parts.mjs `helmGrips`); in a turret the spade grips (`cab.grips`); walking with weight at your sides, swinging
// with your step (`walker.bob`); at a use or a card lowered. Anywhere else, and whenever neither arm is in front of the
// camera, nothing is drawn.
//
// It reads and never writes anything a system steps on, and draws no random numbers: the scripted checks cannot move.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crewMember, DEPTS } from './crew.mjs';
import { tone, uniformsOf } from './wardrobe.mjs';
import { byKey } from './mocap.mjs';

/** The numbers. Distances in metres in the torso's frame (x your right, y up, -z ahead), times in seconds. */
export const ARMS = {
  /** Your eye from the middle of your shoulders. */
  eye: [0, 0.24, -0.08],
  /** How much of your look up or down the torso follows (0: none, 1: glued to the view). */
  torsoPitch: 0.25,
  /** A hand going from one target to another: how long, and how far off the straight line it lifts. */
  move: 0.22,
  arc: 0.07,
  /** The share of the hand's roll the forearm takes (the rest is the wrist). */
  twist: 0.65,
  /** The palm on a bar: the wrist this far back from the bar along the fingers, and out from it along the palm. */
  palm: [0.1, 0.015],
  /** Finger curl: open, relaxed, round a bar. */
  curl: { free: 0.35, side: 0.25, grip: 0.82 },
  /** Hand over hand: the hand you have on a rail lets go when your grip has moved this far along it, and the one
   *  behind holds on this long after the other has taken the new grip. */
  span: 0.42,
  letGo: 0.22,
  /** Adrift: the hand nearer a hold you would take reaches this share of the way toward it, within `reach` of the
   *  shoulder. */
  anticipate: 0.45,
  reach: 1.3,
  /** Walking: the swing's reach forward and back (at a brisk walk), and how the swing is timed against the step. */
  swing: 0.12,
  /** The guide line: where it runs, below your eye; how far ahead of you a hand takes it; how far behind your eye
   *  a hand has pulled it when it lets go. */
  line: { below: 0.32, ahead: 0.8, letGo: 0.05 },
  /** Gloves: on with your helmet shut (`helmet`), else your own hands. 'always' or 'never' overrides. */
  gloves: 'helmet',
  /** The duty suit's cuff ring: its radius, and how far up the forearm from the wrist. */
  cuff: [0.035, 0.03],
  /** The furthest the torso leans toward a hand that cannot otherwise reach its target. */
  lean: 0.3,
  /** Where the elbows go: out and down, a little back (the left arm's; the right is mirrored). */
  pole: [-0.55, -1, 0.25]
};

/** Poses in the torso's frame, for the left hand (the right is mirrored): the wrist, where the fingers point, where the
 *  palm faces, and the curl. */
const POSE = {
  /** Weight on: at your side, a little forward, the palm in. */
  side: { at: [-0.215, -0.69, -0.05], f: [0, -1, -0.12], n: [1, 0, 0.1], curl: ARMS.curl.side },
  /** Lowered: at your side, still. */
  low: { at: [-0.215, -0.71, 0.0], f: [0, -1, 0], n: [1, 0, 0], curl: ARMS.curl.side },
  /** Weightless and free: the arms floating up in front, elbows bent (the neutral body posture), palms down and in. */
  free: { at: [-0.2, -0.4, -0.33], f: [0.25, -0.35, -1], n: [0.45, -1, 0], curl: ARMS.curl.free }
};

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _x = new THREE.Vector3(1, 0, 0), _z = new THREE.Vector3(0, 0, 1);
const smooth = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

/** The rotation that turns the frame (d, s) into (d2, s2): each a direction and a second direction off it. */
function frameTurn(d, s, d2, s2, out) {
  const basis = (a, b, m) => {
    const x = _v.copy(a).normalize(), y = _w.copy(b).addScaledVector(x, -b.dot(x)).normalize(), z = _u.crossVectors(x, y);
    return m.makeBasis(x, y, z);
  };
  basis(d, s, _m);
  basis(d2, s2, _m2);
  return out.setFromRotationMatrix(_m2.multiply(_m.transpose()));
}

/** The hand's frame on a bar (`p` its middle, `axis` along it, `r` its radius), seen from the shoulder `S`, for side
 *  `sd` (-1 left, 1 right), in a torso whose right is `right` and up `up`: the fingers `f`, the palm `n` (out of the
 *  palm, onto the bar), the thumb `t`; and the wrist `w`. */
export function gripFrame(p, axis, r, S, sd, right, up, out = {}) {
  const a = _v.copy(axis).normalize();
  const inward = _w.copy(right).multiplyScalar(-sd);
  // The thumb along the bar, toward your middle (or up, on an upright bar).
  const t = (out.t ??= new THREE.Vector3()).copy(a);
  if (t.dot(up) + t.dot(inward) < 0) t.negate();
  // The palm onto the bar from your shoulder's side, a little from above, a little from your middle.
  const perp = (x, k) => _u.copy(x).addScaledVector(a, -x.dot(a)).multiplyScalar(k);
  const n = (out.n ??= new THREE.Vector3()).copy(p).sub(S).addScaledVector(a, -_u.copy(p).sub(S).dot(a));
  n.normalize().add(perp(up, -0.5)).add(perp(inward, 0.8)).normalize();
  if (n.lengthSq() < 0.5) n.copy(perp(_u.copy(p).sub(S), 1)).normalize();
  // Fingers from the palm and the thumb (a right hand's thumb is fingers × palm; a left's palm × fingers).
  const f = (out.f ??= new THREE.Vector3());
  if (sd > 0) f.crossVectors(n, t);
  else f.crossVectors(t, n);
  f.normalize();
  if (sd > 0) n.crossVectors(t, f);
  else n.crossVectors(f, t);
  const w = (out.w ??= new THREE.Vector3()).copy(p).addScaledVector(f, -ARMS.palm[0]).addScaledVector(n, -(ARMS.palm[1] + r));
  return out;
}

/** The triangles of `geo` that `keep(t)` keeps, sharing every attribute with it. */
function subset(geo, keep) {
  const idx = geo.index.array, out = [];
  for (let t = 0; t < idx.length / 3; t++) if (keep(t)) out.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
  g.morphAttributes = geo.morphAttributes;
  g.morphTargetsRelative = geo.morphTargetsRelative;
  g.setIndex(out);
  return g;
}

/** Per triangle of a skinned mesh: its strongest bone's Rocketbox name less `Bip01_`, and its vertices' nearest
 *  distance to a joint (`near(name)`), all in its bind pose. */
function bones(mesh) {
  const g = mesh.geometry, idx = g.index.array, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position;
  const names = mesh.skeleton.bones.map((b) => (b.userData.rb ?? b.name).replace(/^Bip01[_ ]/, ''));
  const joint = new Map(mesh.skeleton.bones.map((b, i) => [names[i], new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert())]));
  const top = new Array(idx.length / 3), sum = new Map(), P = new THREE.Vector3();
  for (let t = 0; t < top.length; t++) {
    sum.clear();
    for (let v = 0; v < 3; v++) for (let j = 0; j < 4; j++) {
      const w = sw.getComponent(idx[t * 3 + v], j);
      if (w) sum.set(si.getComponent(idx[t * 3 + v], j), (sum.get(si.getComponent(idx[t * 3 + v], j)) ?? 0) + w);
    }
    let best = -1, bw = 0;
    for (const [b, w] of sum) if (w > bw) (best = b), (bw = w);
    top[t] = names[best] ?? '';
  }
  const near = (t, name) => {
    const J = joint.get(name);
    let d = Infinity;
    for (let v = 0; v < 3; v++) d = Math.min(d, P.fromBufferAttribute(pos, idx[t * 3 + v]).applyMatrix4(mesh.bindMatrix).distanceTo(J));
    return d;
  };
  const len = (a, b) => joint.get(a).distanceTo(joint.get(b));
  return { top, near, len };
}

/** A texture whose every texel is skin (the wardrobe's mask: alpha), for your hands' tone. */
const ALL_SKIN = (() => {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
})();

/** The cuff rings, one mesh per department, coloured by its vertices: a gunmetal ring (where the suit's glove locks
 *  on) with a thin band of the department's colour behind it. Built along +y, its middle at 0. */
const CUFFS = new Map();
const CUFF_MAT = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: 0x333333 });
function cuffGeometry(dept, R) {
  const key = `${dept}|${R.toFixed(3)}`;
  if (CUFFS.has(key)) return CUFFS.get(key);
  const paint = (g, hex) => {
    g = g.index ? g.toNonIndexed() : g;
    const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    return g;
  };
  const g = mergeGeometries([
    paint(new THREE.TorusGeometry(R, R * 0.16, 6, 20).rotateX(Math.PI / 2), '#4c5259'),
    paint(new THREE.CylinderGeometry(R * 1.02, R * 1.02, R * 0.32, 20, 1, true).translate(0, -R * 0.34, 0), DEPTS[dept] ?? DEPTS.crew)
  ]);
  CUFFS.set(key, g);
  return g;
}

/** One hand's state between frames. */
class Hand {
  constructor(sd) {
    this.sd = sd; // -1 left, 1 right
    this.key = null; // what it is doing (a change starts a move)
    this.from = null; // where the move started: { w, q } in the torso's frame
    this.k = 1; // how far through the move
    this.w = new THREE.Vector3(); // the wrist now, in the torso's frame
    this.q = new THREE.Quaternion(); // the hand's frame now (from the rest frame), in the torso's frame
    this.curl = ARMS.curl.side;
    this.anchor = null; // a point on a hold or the line it keeps, in its deck's frame: { p, I, axis, h, t0 }
  }
}

export class Arms {
  /** `scene` to hang in; `state()` what you are doing, each frame (main.mjs). */
  constructor(scene, state) {
    this.scene = scene;
    this.state = state;
    this.group = new THREE.Group();
    this.group.name = 'your-arms';
    this.group.visible = false;
    this.group.userData.live = true;
    scene.add(this.group);
    this.bodies = new Map(); // look key → the cut-down body, or its promise
    this.now = null; // the body drawn
    this.want = null; // the look wanted: { key, body, dept, outfit, gloves, skin }
    this.hands = [new Hand(-1), new Hand(1)];
    this.bobLast = 0;
    this.amp = 0; // the swing, 0 still to 1 a brisk walk
    this.lean = new THREE.Vector3(); // the torso leaning toward a reach, in its own frame
    this.line = null; // the guide line's pulls: { c, k, p: [..] }
    this.shown = false;
    this.why = 'loading';
  }

  /** What you look like: `you` (trade.mjs `youOf`), `dept` your trade's department, `outfit` ('duty' or 'uniform'),
   *  `helmet` shut or not. Loads that look if it is new (in the background; the last one stays until it is ready). */
  wear({ you, dept, outfit, helmet }) {
    const gloves = ARMS.gloves === 'always' || (ARMS.gloves === 'helmet' && helmet);
    const key = `${you.body}|${dept}|${outfit}|${gloves ? 'g' : 'b'}|${you.skin ?? ''}`;
    if (this.want?.key === key) return;
    this.want = { key, body: you.body, dept, outfit, gloves, skin: you.skin };
    if (!this.bodies.has(key)) this.bodies.set(key, this.build(this.want).then((b) => this.bodies.set(key, b), (e) => (console.warn('your arms did not load', e), this.bodies.set(key, null))));
  }

  /** Loads and cuts down one look. */
  async build({ body, dept, outfit, gloves, skin }) {
    const m = await crewMember(body, dept, { outfit, lod: false });
    const nodes = byKey(m.root);
    m.root.updateMatrixWorld(true);
    // Hidden: everything but the clothes and your own body; those two cut down to the forearms and hands.
    let clothes = null, own = null;
    m.root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.isSkinnedMesh && o.userData.part === 'body' && o.userData.graft && !clothes) clothes = o;
      else if (o.isSkinnedMesh && o.userData.part === 'body' && !o.userData.graft) own = o;
      o.visible = false;
    });
    const skinned = [];
    if (clothes) {
      const B = bones(clothes);
      const keep = (t) => {
        const b = B.top[t];
        if (/^[LR]_Forearm$/.test(b)) return true;
        // The whole upper arm (26 November 2026): cut at the elbow, a reaching arm ended in mid-air short of the
        // screen's edge. Its shoulder end is behind and below your eye, so it runs out of the view.
        if (/^[LR]_UpperArm$/.test(b)) return true;
        // And the body they hang from, all of it but the head and neck, so looking down you see yourself, not two
        // arms in the air (the chest alone left the jacket's open hem in view). Out of view at any look short of
        // steeply down: it is all 0.3 m and more under your eye. The legs keep their rest pose.
        if (/^(Spine\d?|[LR]_Clavicle|Pelvis|[LR]_(Thigh|Calf|Foot|Toe\d?))$/.test(b)) return true;
        if (gloves && /^[LR]_(Hand|Finger)/.test(b)) return true;
        return false;
      };
      clothes.geometry = subset(clothes.geometry, keep);
      clothes.visible = true;
      skinned.push(clothes);
    }
    if (own && !gloves) {
      const B = bones(own), fore = (s) => B.len(`${s}_Forearm`, `${s}_Hand`);
      own.geometry = subset(own.geometry, (t) => {
        const b = B.top[t], s = b.slice(0, 1);
        if (/^[LR]_(Hand|Finger)/.test(b)) return true;
        return /^[LR]_Forearm$/.test(b) && B.near(t, `${s}_Hand`) < fore(s) * 0.2; // the wrist, under the cuff
      });
      // Your skin on every texel of your hands, as your face has it on the card (wardrobe.mjs `tone`'s ratio).
      const was = own.material;
      own.material = was.clone();
      own.material.onBeforeCompile = was.onBeforeCompile;
      const u = uniformsOf(own.material);
      u.wMask.value = ALL_SKIN;
      const mine = tone(m.body, skin ?? null), want = skin ? new THREE.Color(skin) : mine;
      u.wSkin.value.setRGB(...['r', 'g', 'b'].map((c) => Math.min(4, Math.max(0.25, want[c] / Math.max(1e-3, mine[c])))));
      own.visible = true;
      skinned.push(own);
    }
    // The rest pose, in the body's frame (`m.rig`, crew.mjs), and the bones by key.
    const R = m.rig, at = (k) => R.get(k).at.clone(), w = (k) => R.get(k).w.clone();
    const side = (s) => {
      const k = (b) => `bip01${s}${b}`;
      const S = at(k('upperarm')), E = at(k('forearm')), W = at(k('hand'));
      const f = at(k('finger2')).sub(W).normalize(), t = at(k('finger1')).sub(at(k('finger4')));
      t.addScaledVector(f, -t.dot(f)).normalize();
      const hinge = _z.clone().applyQuaternion(w(k('forearm'))); // the elbow bends about the forearm's own z
      const fingers = [0, 1, 2, 3, 4].flatMap((n) => [`finger${n}`, `finger${n}1`, `finger${n}2`]).map((b) => nodes.get(k(b))).filter(Boolean);
      return {
        S, E, W, f, t, hinge, a: S.distanceTo(E), b: E.distanceTo(W), dU: E.clone().sub(S).normalize(), dF: W.clone().sub(E).normalize(),
        wU: w(k('upperarm')), wF: w(k('forearm')), wH: w(k('hand')),
        upper: nodes.get(k('upperarm')), fore: nodes.get(k('forearm')), hand: nodes.get(k('hand')), clav: nodes.get(k('clavicle')),
        fingers, rest: fingers.map((o) => o.quaternion.clone())
      };
    };
    const arms = [side('l'), side('r')];
    const mid = arms[0].S.clone().add(arms[1].S).multiplyScalar(0.5);
    const eye = mid.clone().add(new THREE.Vector3(...ARMS.eye));
    // The cuffs: on each forearm at the wrist, across it (the duty suit's ring; none on the uniform's shirt cuff).
    if (outfit === 'duty') {
      for (const a of arms) {
        const r = new THREE.Mesh(cuffGeometry(dept, ARMS.cuff[0]), CUFF_MAT);
        r.frustumCulled = false;
        const p = a.W.clone().addScaledVector(a.dF, -ARMS.cuff[1]);
        a.fore.add(r);
        // In the forearm's frame at rest: its place, and +y along the forearm toward the hand.
        const toBone = a.wF.clone().invert();
        const scale = a.fore.getWorldScale(new THREE.Vector3()).x / m.root.getWorldScale(new THREE.Vector3()).x;
        r.position.copy(p.sub(a.E).applyQuaternion(toBone).divideScalar(scale));
        r.quaternion.copy(toBone).multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.dF));
        r.scale.setScalar(1 / scale);
      }
    }
    for (const o of skinned) o.frustumCulled = false;
    return { key: `${body}|${dept}|${outfit}|${gloves ? 'g' : 'b'}|${skin ?? ''}`, m, arms, eye, gloves };
  }

  /** Each frame, after the camera is placed, before the draw. */
  frame(dt, camera) {
    const ready = this.bodies.get(this.want?.key);
    if (ready && !(ready instanceof Promise) && ready !== this.now) {
      this.now?.m.root.removeFromParent();
      this.now = ready;
      this.group.add(ready.m.root);
    }
    const s = this.state();
    const doing = this.doing(s);
    this.why = doing.why;
    if (!this.now || doing.hide) return void (this.group.visible = this.shown = false);
    const B = this.now, root = B.m.root;
    // The torso: your eye on the camera, turned with it, less most of your pitch.
    const tq = camera.quaternion.clone();
    if (doing.pitch) tq.multiply(_q2.setFromAxisAngle(_x, -doing.pitch * (1 - ARMS.torsoPitch)));
    root.quaternion.copy(tq);
    root.position.copy(B.eye).applyQuaternion(tq).negate().add(camera.position);
    root.updateMatrixWorld(true);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(tq), up = new THREE.Vector3(0, 1, 0).applyQuaternion(tq);
    const toLocal = tq.clone().invert();
    this.time = (this.time ?? 0) + dt;
    // The walk's swing, from the step's bob (seats/walk.mjs: it climbs with every metre, and dies away standing).
    const bob = s.walker?.bob ?? 0, db = bob - this.bobLast;
    this.bobLast = bob;
    this.amp += ((db > 1e-4 && dt > 0 ? Math.min(1, db / dt / 3.2) : 0) - this.amp) * Math.min(1, dt * 4);
    let S = B.arms.map((A) => A.S.clone().applyMatrix4(root.matrixWorld)); // the shoulders, world
    if (doing.kind === 'float') this.regrip(doing.F, s, S, right);
    else for (const H of this.hands) H.anchor = null;
    const T = this.hands.map((H, i) => this.target(doing, H, B.arms[i], S[i], right, up, s, bob));
    // Reaching further than an arm goes (the weightless floater keeps your eye an arm's length from your hand, not
    // your shoulder): the torso leans toward it, up to `ARMS.lean`, in the torso's frame.
    const want = new THREE.Vector3();
    T.forEach((t, i) => {
      const A = B.arms[i], d = t.w.distanceTo(S[i]), over = d - (A.a + A.b) * 0.96;
      if (over > 0) want.add(t.w.clone().sub(S[i]).multiplyScalar(over / d));
    });
    if (want.length() > ARMS.lean) want.setLength(ARMS.lean);
    want.applyQuaternion(toLocal);
    this.lean.lerp(want, Math.min(1, dt * 10));
    if (this.lean.lengthSq() > 1e-8) {
      root.position.add(this.lean.clone().applyQuaternion(tq));
      root.updateMatrixWorld(true);
      S = B.arms.map((A) => A.S.clone().applyMatrix4(root.matrixWorld));
    }
    for (let i = 0; i < 2; i++) {
      const H = this.hands[i], A = B.arms[i], t = T[i];
      // Into the torso's frame, and the move from the last target.
      const wl = t.w.clone().sub(root.position).applyQuaternion(toLocal);
      const ql = frameTurn(A.f, A.t, t.f.clone().applyQuaternion(toLocal), t.t.clone().applyQuaternion(toLocal), new THREE.Quaternion());
      if (t.key !== H.key) {
        H.from = H.key ? { w: H.w.clone(), q: H.q.clone(), curl: H.curl } : null;
        H.k = H.from ? 0 : 1;
        H.key = t.key;
      }
      H.k = Math.min(1, H.k + dt / ARMS.move);
      const e = smooth(H.k);
      if (H.from && H.k < 1) {
        H.w.lerpVectors(H.from.w, wl, e);
        H.w.y += Math.sin(Math.PI * e) * ARMS.arc;
        H.q.slerpQuaternions(H.from.q, ql, e);
        H.curl = H.from.curl + (t.curl - H.from.curl) * e;
      } else H.w.copy(wl), H.q.copy(ql), (H.curl = t.curl);
      // World: the wrist, and the turn from the hand's rest frame (in the body's frame) to the one wanted.
      this.pose(A, S[i], H.w.clone().applyQuaternion(tq).add(root.position), H.q.clone().premultiply(tq), H.sd, H.curl, root);
    }
    // Drawn only while some of either forearm is in front of you.
    this.group.visible = this.shown = this.inView(camera, B);
  }

  /** What you are doing, from `state()`: `hide` (and why), or what the hands are for. */
  doing(s) {
    const no = (why) => ({ hide: true, why });
    if (s.cards?.start) return no('the start screen');
    if (s.fading) return no('a fade');
    if (s.mode === 'helm') return s.outlook === 'bridge' && s.helmGrips ? { kind: 'helm', why: 'at the helm' } : no('the outside view');
    if (s.mode === 'gun') return s.gun?.seated && !s.gun.zoom && s.gun.grips ? { kind: 'gun', why: 'in the turret' } : no(s.gun?.zoom ? 'through the optics' : 'getting into the turret');
    if (s.mode !== 'walk') return no(s.mode);
    const w = s.walk;
    if (w.climb?.kind === 'line') return { kind: 'line', why: 'on the guide line', pitch: s.walker.pitch };
    if (w.climb || w.ride || w.swing || w.hubNow) return no(w.climb ? 'on a ladder' : w.ride ? 'in a lift' : 'at a hub');
    const F = s.walker.float ? s.floater : null;
    if (F?.strapped) return no('strapped in');
    if (F) return { kind: 'float', why: F.held ? 'holding on' : 'adrift', pitch: s.walker.pitch, F };
    if (s.cards?.up) return { kind: 'low', why: 'a card is up', pitch: s.walker.pitch };
    if (s.use) return { kind: 'low', why: 'at a use', pitch: s.walker.pitch };
    return { kind: 'side', why: 'walking', pitch: s.walker.pitch };
  }

  /** One hand's target this frame: `{ key, w, f, t, curl }`, world. */
  target(doing, H, A, S, right, up, s, bob) {
    const sd = H.sd, root = this.now.m.root;
    const pose = (name, extra) => {
      const P = POSE[name], m = (v) => new THREE.Vector3(v[0] * -sd, v[1], v[2]);
      const w = m(P.at), f = m(P.f).normalize(), n = m(P.n); // the wrist from your eye
      if (extra) extra(w, f, n);
      n.addScaledVector(f, -n.dot(f)).normalize();
      const t = sd > 0 ? f.clone().cross(n) : n.clone().cross(f);
      const q = root.quaternion;
      return { key: name, w: w.add(this.now.eye).applyQuaternion(q).add(root.position), f: f.applyQuaternion(q), t: t.applyQuaternion(q), curl: P.curl };
    };
    const onBar = (key, p, axis, r = 0.018, curl = ARMS.curl.grip) => {
      const g = gripFrame(p, axis, r, S, sd, right, up);
      return { key, w: g.w.clone(), f: g.f.clone(), t: g.t.clone(), curl };
    };
    switch (doing.kind) {
      case 'helm': {
        const g = s.helmGrips[sd < 0 ? 'L' : 'R'];
        return onBar(`helm${sd}`, g.p, g.axis, g.r ?? 0.02);
      }
      case 'gun': {
        const g = s.gun.grips[sd < 0 ? 0 : 1];
        return onBar(`gun${sd}`, g.p, g.axis, g.r ?? 0.02);
      }
      case 'side': {
        // Swinging with your step: the arms opposite, forward as the other foot goes.
        const k = this.amp * ARMS.swing * Math.sin(bob) * -sd;
        return pose('side', (w, f) => {
          w.z -= k;
          w.y += Math.abs(k) * 0.35;
          f.z -= k * 1.5;
        });
      }
      case 'low':
        return pose('low');
      case 'float':
        return this.floating(doing.F, H, S, right, up, s, pose, onBar);
      case 'line':
        return this.hauling(s.walk.climb, H, S, s, pose, onBar);
    }
    return pose('low');
  }

  /** Weightless, holding: which hand has the grip. Your grip moves along a hold as you pull (`Floater.held.t`) or jumps to
   *  the next (`reachFor`); when it is more than `ARMS.span` from the hand on it, the other hand takes it and the first
   *  lets go `ARMS.letGo` later. Neither holding (just caught), the hand on its side takes it. */
  regrip(F, s, S, right) {
    const [L, R] = this.hands, H0 = F.held;
    for (const H of this.hands) {
      const a = H.anchor;
      if (a && (!H0 || a.I !== s.walker.interior || (a.leaving != null && this.time - a.leaving > ARMS.letGo))) H.anchor = null;
    }
    if (!H0) return;
    const h = H0.h, I = h.I, g = h.a.clone().lerp(h.b, H0.t);
    const on = (H) => H.anchor && H.anchor.leaving == null && H.anchor.h === h && H.anchor.p.distanceTo(g) < ARMS.span;
    if (on(L) || on(R)) return;
    const holding = this.hands.filter((H) => H.anchor && H.anchor.leaving == null);
    let taker;
    if (holding.length === 1) taker = holding[0] === L ? R : L;
    else {
      const x = _u.copy(g).applyMatrix4(I.group.matrixWorld).sub(S[0].clone().add(S[1]).multiplyScalar(0.5)).dot(right);
      taker = x < 0 ? L : R;
    }
    for (const H of holding) if (H !== taker) H.anchor.leaving = this.time;
    taker.anchor = { id: (this.ids = (this.ids ?? 0) + 1), h, I, p: g, axis: h.b.clone().sub(h.a) };
  }

  /** Weightless: a hand on its grip (`regrip`); free, floating; adrift, the nearer one reaching toward the hold you would
   *  take. */
  floating(F, H, S, right, up, s, pose, onBar) {
    const a = H.anchor;
    if (a) {
      const M = a.I.group.matrixWorld, p = a.p.clone().applyMatrix4(M);
      const axis = a.axis.lengthSq() > 1e-6 ? a.axis.clone().transformDirection(M) : up.clone();
      return onBar(`hold#${a.id}`, p, axis, 0.016);
    }
    const n = !F.held && F.near;
    if (n) {
      const M = s.walker.interior.group.matrixWorld, p = n.p.clone().applyMatrix4(M);
      const sideOf = Math.sign(_u.copy(p).sub(S).dot(right)) || 1;
      if (sideOf === H.sd && p.distanceTo(S) < ARMS.reach) {
        const free = pose('free'), axis = n.h.b.clone().sub(n.h.a);
        const bar = onBar('reach', p, axis.lengthSq() > 1e-6 ? axis.transformDirection(M) : up, 0.016, ARMS.curl.free);
        bar.w.lerpVectors(free.w, bar.w, ARMS.anticipate);
        return bar;
      }
    }
    return pose('free');
  }

  /** On a guide line, hand over hand: a pull each, the hand for the pull taking the line ahead of you as it starts,
   *  the other holding on a moment, then reaching. */
  hauling(c, H, S, s, pose, onBar) {
    const I = s.walker.interior, L = this.line?.c === c ? this.line : (this.line = { c, k: -1, at: [] });
    const below = ARMS.line.below, a = c.from.clone(), b = c.end.clone();
    a.y += 1.6 - below;
    b.y += 1.6 - below;
    const u = Math.min(1, c.t / c.dur), pulls = Math.max(1, Math.round(c.from.distanceTo(c.end) / 1.2)), k = Math.min(pulls - 1, Math.floor(u * pulls));
    const ab = b.clone().sub(a), len = ab.length();
    const eye = s.walker.pos.clone(); // your eye, brought down to the line
    eye.y += 1.6 - below;
    if (k !== L.k) {
      L.k = k;
      // Where your eye is on the line now, and a reach ahead along it.
      const along = Math.min(len, Math.max(0, eye.clone().sub(a).dot(ab) / len + ARMS.line.ahead));
      L.at[k] = a.clone().addScaledVector(ab, along / len);
    }
    const phase = u * pulls - k;
    const mine = (k % 2 === 0) === H.sd < 0 ? k : k - 1; // the left hand takes the even pulls
    const p = L.at[mine];
    // A hand lets go once its grip has come back past your eye (pulled in to the chest), and hangs free for the next.
    const past = p && p.clone().sub(eye).dot(ab) / len < -ARMS.line.letGo;
    if (p && !past && (mine === k || phase < 0.35)) return onBar(`line:${mine}`, p.clone().applyMatrix4(I.group.matrixWorld), ab.clone().transformDirection(I.group.matrixWorld), 0.012);
    return pose('free');
  }

  /** Poses one arm: the wrist to `w` (world) with the hand turned by `q` (world, from its rest frame), the elbow
   *  toward the pole, the fingers curled `curl`. */
  pose(A, S, w, q, sd, curl, root) {
    const rq = root.quaternion;
    // Rest directions, world.
    const dU = A.dU.clone().applyQuaternion(rq), dF = A.dF.clone().applyQuaternion(rq), hinge = A.hinge.clone().applyQuaternion(rq);
    // The two-bone solve: the elbow on the circle the arm's lengths allow, toward the pole.
    const to = w.clone().sub(S);
    let d = to.length();
    const n = to.divideScalar(d || 1);
    d = Math.min(A.a + A.b - 1e-3, Math.max(Math.abs(A.a - A.b) + 1e-3, d));
    const pole = new THREE.Vector3(ARMS.pole[0] * -sd, ARMS.pole[1], ARMS.pole[2]).applyQuaternion(rq);
    const m = pole.addScaledVector(n, -pole.dot(n)).normalize();
    const ca = (A.a * A.a + d * d - A.b * A.b) / (2 * A.a * d), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
    const E = S.clone().addScaledVector(n, A.a * ca).addScaledVector(m, A.a * sa);
    const W = S.clone().addScaledVector(n, d);
    const u2 = E.clone().sub(S).normalize(), f2 = W.clone().sub(E).normalize();
    // The elbow's hinge: the forearm's z, about which a negative bend flexes it (floating.mjs), so f × u.
    const h2 = new THREE.Vector3().crossVectors(f2, u2);
    if (h2.lengthSq() < 1e-8) h2.copy(m).cross(n);
    h2.normalize();
    // The upper arm and the forearm aimed, the hinge kept; the forearm rolled toward the hand's roll.
    const QU = frameTurn(dU, hinge, u2, h2, new THREE.Quaternion());
    const QF0 = frameTurn(dF, hinge, f2, h2, new THREE.Quaternion());
    const tWant = A.t.clone().applyQuaternion(q), fWant = A.f.clone().applyQuaternion(q);
    const tCarried = A.t.clone().applyQuaternion(rq).applyQuaternion(QF0);
    const flat = (v) => v.addScaledVector(f2, -v.dot(f2)).normalize();
    flat(tCarried);
    const tw = flat(tWant.clone());
    let roll = Math.atan2(_v.crossVectors(tCarried, tw).dot(f2), tCarried.dot(tw));
    if (!Number.isFinite(roll)) roll = 0;
    const QF = new THREE.Quaternion().setFromAxisAngle(f2, roll * ARMS.twist).multiply(QF0);
    this.setWorld(A.upper, QU.multiply(rq.clone().multiply(A.wU)));
    A.upper.updateMatrixWorld(true);
    this.setWorld(A.fore, QF.multiply(rq.clone().multiply(A.wF)));
    A.fore.updateMatrixWorld(true);
    // The hand: its rest frame turned to the one wanted.
    const fRest = A.f.clone().applyQuaternion(rq), tRest = A.t.clone().applyQuaternion(rq);
    this.setWorld(A.hand, frameTurn(fRest, tRest, fWant, tWant, new THREE.Quaternion()).multiply(rq.clone().multiply(A.wH)));
    A.hand.updateMatrixWorld(true);
    // The fingers, as floating.mjs keys them: about each bone's own z, the thumb less.
    A.fingers.forEach((o, i) => o.quaternion.copy(A.rest[i]).multiply(_q2.setFromAxisAngle(_z, (i < 3 ? 0.4 : 1) * curl)));
  }

  /** Sets bone `o`'s world rotation to `wq`. */
  setWorld(o, wq) {
    o.parent.getWorldQuaternion(_q2);
    o.quaternion.copy(_q2.invert().multiply(wq));
  }

  /** Whether any of either forearm is in front of the camera. */
  inView(camera, B) {
    const fr = (this.frustum ??= new THREE.Frustum());
    _m.compose(camera.position, camera.quaternion, _v.set(1, 1, 1)).invert();
    fr.setFromProjectionMatrix(_m2.multiplyMatrices(camera.projectionMatrix, _m));
    const sph = (this.sph ??= new THREE.Sphere());
    for (const A of B.arms) {
      const a = A.fore.getWorldPosition(_v), b = A.hand.getWorldPosition(_w);
      sph.center.copy(a).add(b).multiplyScalar(0.5);
      sph.radius = a.distanceTo(b) * 0.5 + 0.12;
      if (fr.intersectsSphere(sph)) return true;
    }
    return false;
  }

  /** For tests and the console: what each hand is doing. */
  info() {
    return { why: this.why, shown: this.shown, body: this.now?.key ?? null, want: this.want?.key ?? null, hands: this.hands.map((H) => ({ key: H.key, k: +H.k.toFixed(2), anchor: !!H.anchor })) };
  }
}
