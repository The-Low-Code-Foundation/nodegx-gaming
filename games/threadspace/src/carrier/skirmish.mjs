// The cheap fight seen (design/PLAYABLE.md): what the ships the player is not in look like when they fight. fleet.mjs
// `fight()` and kiln.mjs `shoot()`, `pdc()`, `spinal()` roll the hits; this draws them, and nothing here ever changes
// what happens.
//
//   shot(...)    a burst fired now: rounds that fly at their real speed (led for the target's motion, carried along with
//                the shooter), the hits a spark and a flash on the target as they arrive, the misses flying on past a
//                little off the line. A turret's rounds leave from the guns' muzzles of the ship's own model (the
//                `turret-dorsal` / `turret-ventral` nodes and their `-guns`, as weapons/turrets.mjs trains them), with a
//                muzzle blast (puff.mjs) and the guns slamming back.
//   aim(...)     each frame, a cheap ship's turrets trained toward a point (or back to rest) at the gun's own rates.
//   boom(...)    something destroyed, as an explosion in vacuum looks: a flash, a fireball that swells and cools in a
//                second or two (no smoke, nothing rises: no air, no weight), sparks and debris flung out on her own
//                velocity, a shell of hot gas, an ember glow fading; a ship also throws tumbling dark pieces and goes
//                off again in places as she breaks up.
//   hit(...)     one impact on its own.
//   overlay()    the fight as plain data for the map's 2D canvas (space-map.mjs), so it still reads zoomed out.
//
// Cheap by design: the rounds are a CPU list drawn into one instanced streak pool (weapons/tracers.mjs `Streaks`, never
// thinner than a point of light), every flash, fireball, ring and spark is one GPU particle pool written once at birth
// and moved in the vertex shader (as puff.mjs), and the tumbling pieces one instanced mesh. No lights, no colliders.
// Looks only: Math.random, never a seeded generator (the scripted checks hash seeded runs), and its own scratch
// vectors. The shader keeps gas.mjs's rule: no NaN can come out of it (every pow's base clamped, no normalize of a
// vector that can be zero), because one NaN pixel under the bloom blacks out the frame. Nothing runs until something
// calls it.

import * as THREE from 'three';
import { Streaks } from './weapons/tracers.mjs';

/** Each kind of gun: muzzle speed (m/s), seconds between rounds of a burst, the tracer's width and length (metres,
 *  before `scale`), how much of its speed is smeared into its length, the size of a hit, of the muzzle flash. */
export const GUN = {
  cannon: { speed: 1250, gap: 0.06, w: 0.3, max: 36, smear: 0.03, hit: 0.45, flash: 2.5, k: 1.3 },
  turret: { speed: 1400, gap: 0.22, w: 0.7, max: 70, smear: 0.035, hit: 1.2, flash: 9, k: 1.6 },
  pdc: { speed: 1100, gap: 0.03, w: 0.3, max: 26, smear: 0.025, hit: 0.3, flash: 2, k: 1.1 },
  flak: { speed: 900, gap: 0.25, w: 0.6, max: 30, smear: 0.03, hit: 0.9, flash: 4, k: 1.3 }
};
/** The tracers' tints: ours warm white and orange, theirs a reddish violet. */
export const TINT = {
  ours: { cannon: '#ffc060', turret: '#ff9a3a', pdc: '#ffe8a0', flak: '#ff9a40', overlay: '#ffc070' },
  theirs: { cannon: '#ff5a8a', turret: '#ff3a78', pdc: '#ff8ac0', flak: '#d860ff', overlay: '#ff5a9a' }
};
/** An explosion by kind: the fireball's size (× `size`), how long it lasts, how many sparks, pieces and later blasts. */
export const BOOM = {
  craft: { ball: 1, life: 1.1, sparks: 40, chunks: 0, after: 0, glow: 2.2, minA: 0.004 },
  ship: { ball: 1, life: 1.8, sparks: 90, chunks: 9, after: 4, glow: 3.5, minA: 0.006 },
  big: { ball: 1, life: 2.6, sparks: 160, chunks: 18, after: 9, glow: 5, minA: 0.009 }
};
/** A turret's training (weapons.json `gun`): degrees a second, and the elevation's limits in degrees. */
export const TRAIN = { train: 28, elevate: 20, elevation: [-6, 82] };
const MUZZLE = [[-1.7, 0, -21.3], [1.7, 0, -21.3]]; // in the guns' own frame (weapons/turrets.mjs `muzzle`)
const MAX_ROUNDS = 1400, MAX_QUEUE = 600, MAX_BURSTS = 240, MAX_BOOMS = 40, CHUNKS = 96;
const FAR = [5000, 14000]; // metres from the eye over which the tracers thin out and fade (`view`)
const LEN_PX = 0.0055; // radians: a tracer is never drawn shorter than this from the eye (about 6 px), so it reads moving
const DEG = Math.PI / 180;

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
const _x = new THREE.Vector3(), _r = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s3 = new THREE.Vector3();
const _col = new THREE.Color(), _col2 = new THREE.Color(), ZERO = new THREE.Vector3();
const rnd = Math.random;
const rr = (a, b) => a + (b - a) * rnd();

/** Time for a round at `speed` to meet a target `r` away moving at `v` (both relative to the gun), or null. */
function intercept(r, v, speed) {
  const a = v.dot(v) - speed * speed, b = 2 * r.dot(v), c = r.dot(r);
  if (Math.abs(a) < 1e-6) return b < 0 ? -c / b : null;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc), t1 = (-b - s) / (2 * a), t2 = (-b + s) / (2 * a);
  const t = Math.min(t1, t2) > 0 ? Math.min(t1, t2) : Math.max(t1, t2);
  return t > 0 ? t : null;
}

/** A unit vector at random. */
function randDir(out) {
  for (let i = 0; i < 8; i++) {
    out.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
    const l = out.lengthSq();
    if (l > 0.01 && l <= 1) return out.multiplyScalar(1 / Math.sqrt(l));
  }
  return out.set(0, 1, 0);
}

/** A unit vector square to `d` (unit), at random round it. */
function across(d, out) {
  out.set(1, 0, 0);
  if (Math.abs(d.x) > 0.8) out.set(0, 1, 0);
  out.addScaledVector(d, -out.dot(d)).normalize();
  const a = rnd() * Math.PI * 2;
  _x.crossVectors(d, out);
  return out.multiplyScalar(Math.cos(a)).addScaledVector(_x, Math.sin(a));
}

// --- the particles: one GPU pool -----------------------------------------------------------------------------------

const STRIDE = 24;
const STREAK = 0, GLOW = 1, STAR = 2, RING = 3, BALL = 4;

const VERT = /* glsl */ `
  attribute vec4 aP; // where it was born (world), and when
  attribute vec4 aV; // its own velocity (world), how long it lives
  attribute vec4 aU; // what it is carried along with (world, not eased), its kind + a seed in the fraction
  attribute vec4 aS; // width at birth and at the end, a streak's length, the least angle it is drawn across (radians)
  attribute vec4 aC; // hot colour (linear), brightness
  attribute vec4 aD; // cool colour (linear), how much its own velocity eases off (0 none, 1 to rest at the end)
  uniform float uT;
  varying vec2 vUv;
  varying vec3 vCol;
  varying vec4 vM; // kind, seed, age 0..1, brightness
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    float age = uT - aP.w;
    float life = max(aV.w, 1e-4);
    float u = age / life;
    float kind = floor(aU.w + 0.001);
    vUv = vec2(position.x * 2., position.y);
    vM = vec4(kind, fract(aU.w), clamp(u, 0., 1.), aC.a);
    vCol = mix(aC.rgb, aD.rgb, pow(clamp(u, 0., 1.), 0.6));
    if (u < 0. || u >= 1. || aC.a <= 0.) {
      gl_Position = vec4(2., 2., 2., 1.);
    } else {
      float uc = clamp(u, 0., 1.);
      float eased = life * (1. - (1. - uc) * (1. - uc)) * 0.5; // starts at its speed, at rest at the end
      vec3 c = aP.xyz + aU.xyz * age + aV.xyz * mix(age, eased, clamp(aD.a, 0., 1.));
      float grow = 1. - (1. - uc) * (1. - uc);
      float w0 = max(mix(aS.x, aS.y, grow), 1e-3);
      vec3 toCam = cameraPosition - c;
      float dist = max(length(toCam), 1e-3);
      float w = max(w0, dist * aS.w);
      vM.w *= clamp(sqrt(w0 / w), 0.35, 1.); // what it gains in size far off it loses some light
      vM.w *= smoothstep(0.3, 2., dist); // nothing in your face
      vec3 world;
      if (kind < 0.5) {
        vec3 vel = aU.xyz + aV.xyz * mix(1., 2. * (1. - uc), clamp(aD.a, 0., 1.));
        float vl = length(vel);
        vec3 ax = vl > 1e-4 ? vel / vl : vec3(0., 0., 1.);
        vec3 side = cross(ax, toCam);
        float sl = length(side);
        side = sl > 1e-5 ? side / sl : vec3(1., 0., 0.);
        float len = max(aS.z * (1. - 0.5 * uc), w * 3.);
        world = c - ax * len * (1. - position.y) + side * w * position.x;
      } else {
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vUv.y = position.y * 2. - 1.;
        world = c + (right * position.x + up * (position.y - .5)) * w;
      }
      gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      #include <logdepthbuf_vertex>
    }
  }`;

const FRAG = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vCol;
  varying vec4 vM;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }
  void main() {
    #include <logdepthbuf_fragment>
    float kind = vM.x, seed = vM.y, u = vM.z;
    float w1 = clamp(1. - u, 0., 1.);
    float a = 0.;
    float hot = 0.;
    if (kind < .5) {
      float x = vUv.x;
      a = exp(-x * x * 7.) * smoothstep(0., .6, vUv.y) * (0.4 + 0.6 * vUv.y);
      a *= w1;
      hot = exp(-x * x * 30.) * vUv.y * vUv.y;
    } else {
      float r = length(vUv);
      if (kind < 1.5) { // a soft glow
        a = exp(-r * r * 4.5) * (1. - smoothstep(.8, 1., r));
        a *= w1 * sqrt(w1);
        hot = exp(-r * r * 20.) * w1;
      } else if (kind < 2.5) { // a flash: a hard core and spikes, gone in a few frames
        float an = seed * 6.2831;
        vec2 q = mat2(cos(an), -sin(an), sin(an), cos(an)) * vUv;
        float s = exp(-q.y * q.y * 900.) + exp(-q.x * q.x * 900.);
        a = (exp(-r * r * 6.) + .9 * exp(-r * r * 60.) + .6 * s * (1. - smoothstep(.1, 1., r))) * (1. - smoothstep(.85, 1., r));
        a *= w1 * w1;
        hot = exp(-r * r * 30.);
      } else if (kind < 3.5) { // a shell of hot gas, seen edge on all round
        float d = (r - .82) / .09;
        a = exp(-d * d) * (1. - smoothstep(.95, 1., r));
        float ang = r > .05 ? atan(vUv.y, vUv.x) : 0.;
        a *= (.6 + .4 * vn(vec2(ang * 4. + seed * 50., seed * 9.)));
        a *= w1 * sqrt(w1);
      } else { // a lump of fireball: lumpy, brightest in the middle, cooling from the edge in
        float n = vn(vUv * 2.6 + vec2(seed * 31., seed * 17.)) * .6 + vn(vUv * 6. + seed * 7.) * .4;
        float edge = .62 + .32 * n;
        a = (1. - smoothstep(edge * .5, edge, r)) * (.55 + .45 * n);
        a *= w1 * sqrt(w1);
        hot = (1. - smoothstep(0., edge * .6, r)) * w1 * w1;
      }
    }
    a = clamp(a * vM.w, 0., 4.);
    vec3 col = mix(vCol, vec3(1., .96, .88), clamp(hot, 0., 1.) * (1. - .7 * u));
    gl_FragColor = vec4(col * a, min(a, 1.));
    #include <colorspace_fragment>
  }`;

class Sparks {
  constructor(scene, n = 16384) {
    this.n = n;
    this.i = 0;
    this.time = 0;
    this.until = 0;
    this.lo = n;
    this.hi = -1;
    this.wrapped = false;
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    this.data = new Float32Array(n * STRIDE);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    ['aP', 'aV', 'aU', 'aS', 'aC', 'aD'].forEach((name, k) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buf, 4, k * 4)));
    g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, toneMapped: false, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 } }, vertexShader: VERT, fragmentShader: FRAG
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.name = 'skirmish-sparks';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** One particle, born `at` seconds from now. `p` where, `v` its own velocity, `u` what carries it (or null), `ease`
   *  how much its own velocity dies away over its life; `w0`→`w1` its width, `len` a streak's length, `minA` the least
   *  angle it is drawn across; `hot` and `cool` its colours (THREE.Color, linear), `k` its brightness. */
  add(kind, p, v, u, at, life, w0, w1, len, minA, hot, cool, k, ease = 0) {
    const i = this.i, o = i * STRIDE, D = this.data, t0 = this.time + at;
    this.i = i + 1;
    if (this.i >= this.n) (this.i = 0), (this.wrapped = true);
    if (i < this.lo) this.lo = i;
    if (i > this.hi) this.hi = i;
    u = u ?? ZERO;
    D[o] = p.x; D[o + 1] = p.y; D[o + 2] = p.z; D[o + 3] = t0;
    D[o + 4] = v.x; D[o + 5] = v.y; D[o + 6] = v.z; D[o + 7] = life;
    D[o + 8] = u.x; D[o + 9] = u.y; D[o + 10] = u.z; D[o + 11] = kind + 0.02 + 0.96 * rnd();
    D[o + 12] = w0; D[o + 13] = w1; D[o + 14] = len; D[o + 15] = minA;
    D[o + 16] = hot.r; D[o + 17] = hot.g; D[o + 18] = hot.b; D[o + 19] = k;
    D[o + 20] = cool.r; D[o + 21] = cool.g; D[o + 22] = cool.b; D[o + 23] = ease;
    if (t0 + life > this.until) this.until = t0 + life;
  }

  frame(dt) {
    this.time += dt;
  }

  flush() {
    this.mat.uniforms.uT.value = this.time;
    this.mesh.visible = this.time < this.until;
    if (this.hi < 0) return;
    this.buf.clearUpdateRanges();
    if (!this.wrapped) this.buf.addUpdateRange(this.lo * STRIDE, (this.hi - this.lo + 1) * STRIDE);
    this.buf.needsUpdate = true;
    this.lo = this.n;
    this.hi = -1;
    this.wrapped = false;
  }

  get live() {
    return this.time < this.until;
  }
}

// Colours, in linear light.
const C = (hex) => new THREE.Color(hex);
const WHITE = C('#fff6e8'), YELLOW = C('#ffd27a'), ORANGE = C('#ff8a2a'), RED = C('#c2300c'), EMBER = C('#5a1004'), DARK = C('#140400');
const SPARK = C('#ffc070'), GAS = C('#ffb070'), GAS_COOL = C('#6a2a10');

// --- the fight seen ------------------------------------------------------------------------------------------------

export class Skirmish {
  /** `G` the game in hand; `scene` the world group (main.mjs `world`); `puffs` the muzzle blasts' pool (puff.mjs). */
  constructor(G, { scene, puffs = null } = {}) {
    this.G = G;
    this.scene = scene;
    this.puffs = puffs;
    this.time = 0;
    this.queue = []; // rounds of a burst still to be fired: { at, burst, i, hit, ... }
    this.rounds = []; // rounds in flight
    this.bursts = []; // each burst, for the map's overlay
    this.booms = []; // each explosion, for the overlay
    this.aimed = new Set(); // turret records being trained or running out after a shot
    this.streaks = new Streaks(scene, 1600);
    this.streaks.mesh.name = 'skirmish-tracers';
    this.sparks = new Sparks(scene);
    // The tumbling pieces of a ship: one instanced mesh, lit by the sun (no lamps of their own).
    const geo = new THREE.IcosahedronGeometry(1, 0);
    geo.scale(1, 0.45, 0.8);
    this.chunkMesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), CHUNKS);
    this.chunkMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CHUNKS * 3), 3);
    this.chunkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.chunkMesh.frustumCulled = false;
    this.chunkMesh.count = 0;
    this.chunkMesh.name = 'skirmish-debris';
    scene.add(this.chunkMesh);
    this.chunks = [];
    this.stats = { shots: 0, rounds: 0, booms: 0, ms: 0 };
  }

  // --- the API -------------------------------------------------------------------------------------------------------

  /** A burst fired now (see the header). `from`, `to` world points (copied), `vFrom`, `vTo` world velocities or null,
   *  `kind` 'cannon' | 'turret' | 'pdc' | 'flak', `n` rounds of which `hit` hit, `side` 'ours' | 'theirs', `mesh` the
   *  firing ship's model if known (a turret's rounds leave its muzzles), `scale` bigger ships' guns look bigger. */
  shot({ from, to, vFrom = null, vTo = null, kind = 'cannon', n = 1, hit = 0, side = 'ours', mesh = null, scale = 1 } = {}) {
    if (!from || !to) return;
    const K = GUN[kind] ?? GUN.cannon;
    n = Math.max(1, Math.min(Math.round(n) || 1, kind === 'pdc' ? 40 : 24));
    hit = Math.max(0, Math.min(Math.round(hit) || 0, n));
    if (this.queue.length > MAX_QUEUE) return;
    const tint = (TINT[side] ?? TINT.ours)[kind] ?? TINT.ours.cannon;
    const burst = {
      kind, side, scale, mesh, K, a: from.clone(), b: to.clone(), vFrom: vFrom ? vFrom.clone() : new THREE.Vector3(), vTo: vTo ? vTo.clone() : new THREE.Vector3(),
      t0: this.time, dur: 0, col: TINT[side]?.overlay ?? TINT.ours.overlay, tint: new THREE.Color(tint), hit, n,
      turrets: mesh && kind === 'turret' ? this.bearing(mesh, to) : null
    };
    burst.dur = from.distanceTo(to) / K.speed + n * K.gap + 0.3;
    // Which rounds hit: `hit` of them, at random through the burst.
    const hits = new Array(n).fill(false);
    for (let k = 0; k < hit; k++) {
      let j = Math.floor(rnd() * n);
      while (hits[j]) j = (j + 1) % n;
      hits[j] = true;
    }
    for (let i = 0; i < n; i++) this.queue.push({ at: this.time + i * K.gap * rr(0.8, 1.2), burst, i, hit: hits[i] });
    if (this.bursts.length >= MAX_BURSTS) this.bursts.shift();
    this.bursts.push(burst);
    this.stats.shots++;
  }

  /** A cheap ship's turrets trained toward world point `target` (null: back to rest), at the gun's rates. */
  aim(mesh, target, dt) {
    const T = this.turretsOf(mesh);
    if (!T.length) return;
    for (const t of T) {
      if (target) this.want(t, target);
      else (t.wantTrain = t.rest), (t.wantElev = 0);
      this.slew(t, dt);
      this.aimed.add(t);
    }
  }

  /** Something destroyed at `p` (world): `size` metres (the fireball's reach), `v` its velocity, `kind` 'craft' |
   *  'ship' | 'big'. */
  boom(p, { size = 20, v = null, kind = 'craft' } = {}) {
    if (!p) return;
    const B = BOOM[kind] ?? BOOM.craft, S = this.sparks, u = v ? _c.copy(v) : _c.set(0, 0, 0);
    const R = size * B.ball, L = B.life;
    const P = _b.copy(p);
    // The flash: the hard white star, gone in a fifth of a second, and a wide glow round it.
    S.add(STAR, P, ZERO, u, 0, 0.18 + 0.05 * L, R * 1.6, R * 3, 0, B.minA * 1.6, WHITE, YELLOW, 3);
    S.add(GLOW, P, ZERO, u, 0, 0.45 * L, R * 2, R * 4.5, 0, B.minA * 1.3, WHITE, ORANGE, 1.6);
    // The fireball: lumps flung out that swell and slow as they go, white to orange to a dull red, then nothing.
    const lumps = kind === 'big' ? 22 : kind === 'ship' ? 14 : 8;
    for (let i = 0; i < lumps; i++) {
      randDir(_d).multiplyScalar(R * rr(0.6, 1.8) / (0.5 * L));
      S.add(BALL, P, _d, u, rr(0, 0.06), L * rr(0.7, 1.1), R * rr(0.35, 0.65), R * rr(1.1, 1.9), 0, B.minA * 0.7, YELLOW, RED, rr(1, 1.6), 1);
    }
    S.add(BALL, P, ZERO, u, 0, L * 0.7, R * 0.6, R * 1.5, 0, B.minA, WHITE, RED, 1.8, 1);
    // The shell of hot gas, out fast and thinning.
    S.add(RING, P, ZERO, u, 0.02, 0.5 + 0.25 * L, R * 0.8, R * 7, 0, B.minA * 1.5, GAS, GAS_COOL, 1.1);
    if (kind !== 'craft') S.add(RING, P, ZERO, u, 0.08, 0.9 + 0.3 * L, R, R * 11, 0, B.minA * 2, ORANGE, GAS_COOL, 0.6);
    // Sparks and splinters: fast, long, yellow cooling to red, flying on with her velocity.
    for (let i = 0; i < B.sparks; i++) {
      randDir(_d).multiplyScalar(R * rr(6, 22));
      const life = rr(0.8, 2.2) * (0.6 + 0.4 * L);
      S.add(STREAK, P, _d, u, rr(0, 0.05), life, R * 0.02 + 0.15, R * 0.02 + 0.1, _d.length() * 0.06, 0.0016, YELLOW, RED, rr(1.2, 2.2), 0.4);
    }
    // The glow that is left: dim, red, fading over a few seconds.
    S.add(GLOW, P, ZERO, u, 0.2, B.glow, R * 1.2, R * 2.6, 0, B.minA * 0.9, ORANGE, EMBER, 0.5);
    // A ship breaks up: pieces tumbling out, and blasts again in places as her tanks and magazines go.
    for (let i = 0; i < B.chunks; i++) this.chunk(P, u, R);
    for (let i = 0; i < B.after; i++) {
      randDir(_d).multiplyScalar(R * rr(0.4, 1.4));
      _e.copy(P).add(_d);
      const at = rr(0.15, 0.6 * L + 0.5), r = R * rr(0.25, 0.55);
      // Where she is by then: carried along with her.
      _e.addScaledVector(u, at);
      S.add(STAR, _e, ZERO, u, at, 0.15, r * 1.4, r * 2.6, 0, B.minA, WHITE, YELLOW, 2.4);
      S.add(BALL, _e, ZERO, u, at, L * rr(0.35, 0.6), r * 0.5, r * 1.6, 0, B.minA * 0.6, YELLOW, RED, 1.4, 1);
      for (let k = 0; k < 10; k++) {
        randDir(_a).multiplyScalar(r * rr(6, 18));
        S.add(STREAK, _e, _a, u, at, rr(0.5, 1.4), 0.15, 0.1, _a.length() * 0.06, 0.0016, YELLOW, RED, 1.5, 0.4);
      }
    }
    if (this.booms.length >= MAX_BOOMS) this.booms.shift();
    this.booms.push({ p: P.clone(), v: u.clone(), size: R, t0: this.time, life: Math.max(1.6, B.glow), kind });
    this.stats.booms++;
  }

  /** One impact at `p` (world): a flash and spatter, `size` 1 a heavy round's. */
  hit(p, { size = 1, v = null } = {}) {
    if (!p) return;
    this.spark(p, v, null, size, TINT.ours.turret);
  }

  // --- each frame ----------------------------------------------------------------------------------------------------

  /** The rounds fired and flown, the hits on arrival, the turrets running out, the pieces tumbling. Call it in `tick`
   *  after the fleet and the Kiln have stepped. `camera` is kept for `view`. */
  frame(dt, camera = null) {
    if (camera) this.camera = camera;
    if (!this.busy()) return;
    const t0 = performance.now();
    this.time += dt;
    this.sparks.frame(dt);
    // Rounds whose time has come leave the gun.
    if (this.queue.length) {
      let k = 0;
      for (const q of this.queue) {
        if (q.at <= this.time) this.fire(q);
        else this.queue[k++] = q;
      }
      this.queue.length = k;
    }
    // Rounds in flight.
    let k = 0;
    for (const r of this.rounds) {
      r.t += dt;
      r.p.addScaledVector(r.v, dt);
      if (r.hit && r.t >= r.tHit) {
        this.arrive(r);
        continue;
      }
      if (r.t >= r.life) {
        if (r.burst.kind === 'flak' && !r.hit) this.flakBurst(r.p, r.v, r.burst, 0.7);
        continue;
      }
      this.rounds[k++] = r;
    }
    this.rounds.length = k;
    // Turrets: the guns running out after a shot, and the ones nobody is training going quiet.
    for (const t of this.aimed) {
      const rt = (t.recoilT += dt);
      if (rt < 1.6) {
        const run = rt < 0.05 ? rt / 0.05 : Math.exp(-(rt - 0.05) * 3.2) * (1 + (rt - 0.05) * 3.2);
        _a.set(0, -t.s * Math.sin(t.elev), Math.cos(t.elev)).multiplyScalar(t.recoil * run);
        t.guns.position.copy(t.home).add(_a);
        t.house.rotation.z = 0.012 * Math.exp(-rt * 4) * Math.sin(rt * 38);
      } else if (!t.rested) {
        t.guns.position.copy(t.home);
        t.house.rotation.z = 0;
        t.rested = true;
      }
    }
    // The pieces of a ship, tumbling out and cooling.
    if (this.chunks.length) {
      let j = 0;
      for (const c of this.chunks) {
        c.t += dt;
        if (c.t >= c.life) continue;
        c.p.addScaledVector(c.v, dt);
        c.q.multiply(_q.setFromAxisAngle(c.ax, c.w * dt));
        if (c.t < c.hot && rnd() < dt * 14) this.sparks.add(GLOW, c.p, ZERO, null, 0, rr(0.4, 0.9), c.s * 0.5, c.s * 1.6, 0, 0.0012, ORANGE, EMBER, 0.6 * (1 - c.t / c.hot));
        this.chunks[j++] = c;
      }
      this.chunks.length = j;
      const M = this.chunkMesh;
      for (let i = 0; i < this.chunks.length; i++) {
        const c = this.chunks[i];
        M.setMatrixAt(i, _m4.compose(c.p, c.q, _s3.setScalar(c.s)));
        const h = Math.max(0, 1 - c.t / c.hot);
        _col.set('#2a2622').lerp(_col2.set('#ff7a2a'), h * h);
        M.setColorAt(i, _col);
      }
      M.count = this.chunks.length;
      M.instanceMatrix.needsUpdate = true;
      M.instanceColor.needsUpdate = true;
    } else this.chunkMesh.count = 0;
    // What the overlay no longer needs.
    if (this.bursts.length && this.time - this.bursts[0].t0 > 12) this.bursts = this.bursts.filter((b) => this.time - b.t0 < b.dur + 0.6);
    if (this.booms.length && this.time - this.booms[0].t0 > 12) this.booms = this.booms.filter((b) => this.time - b.t0 < b.life);
    this.stats.ms = this.stats.ms * 0.95 + (performance.now() - t0) * 0.05;
  }

  /** Just before a render, from the camera it is drawn from: the tracers laid out facing it, the particles sent. Main
   *  calls it on every draw (the map draws paused, from its own camera). */
  view(camera) {
    const S = this.streaks;
    if (!this.rounds.length && !S.n) return void ((this.sparks.live || this.sparks.mesh.visible) && this.sparks.flush());
    const t0 = performance.now();
    const eye = camera.position;
    S.begin();
    for (const r of this.rounds) {
      const K = r.burst.K;
      // Along the line of fire: the round's way against the ship that fired it (as her gunner sees it leave the
      // barrel), not against the carrier or the camera. Against the carrier, a round from a ship doing hundreds of m/s
      // across the view streaked off at an angle to the guns (the play-test of 30 November 2026).
      _a.subVectors(r.v, r.burst.vFrom);
      const sp = _a.length();
      if (sp > 1e-3) _a.multiplyScalar(1 / sp);
      else _a.set(0, 0, -1);
      const d = eye.distanceTo(r.p);
      // Far off, a hose of small rounds drawn a point of light wide is a smear: one in three of them, fainter, and the
      // map's overlay (space-map.mjs `drawFight`) draws the line of fire instead.
      const far = Math.max(0, Math.min(1, (d - FAR[0]) / (FAR[1] - FAR[0])));
      if (far > 0 && r.i % 3 && K !== GUN.turret) continue;
      // Long enough to read as moving from far off, never longer than the way it has come.
      let len = Math.min(sp * K.smear, K.max * Math.sqrt(r.burst.scale));
      len = Math.max(len, d * LEN_PX);
      len = Math.min(len, sp * r.t + 1);
      const fade = r.t < 0.05 ? 0.6 + r.t * 8 : r.hit ? 1 : Math.max(0, Math.min(1, (r.life - r.t) / 0.4));
      S.add(r.p, _a, len, K.w * Math.sqrt(r.burst.scale) * r.w, r.burst.tint, K.k * r.k * fade * (1 - 0.7 * far), eye);
    }
    S.end();
    this.sparks.flush();
    this.stats.ms += (performance.now() - t0) * 0.05;
  }

  /** Is there anything to step? */
  busy() {
    return this.queue.length || this.rounds.length || this.chunks.length || this.aimed.size || this.sparks.live || this.streaks.n;
  }

  /** The fight for the map's 2D canvas: each burst a line from shooter to target (`a`, `b`, `k` 0..1 of its way and
   *  its tail, `col`, `hit`), each explosion a point and its size (`p`, `k` 0..1, `size`), world coordinates. */
  overlay() {
    const shots = [], booms = [];
    for (const b of this.bursts) {
      const k = (this.time - b.t0) / b.dur;
      if (k >= 0 && k < 1) shots.push({ a: b.a, b: b.b, k, col: b.col, hit: b.hit, kind: b.kind, side: b.side });
    }
    for (const b of this.booms) {
      const k = (this.time - b.t0) / b.life;
      if (k >= 0 && k < 1) booms.push({ p: _r.copy(b.p).addScaledVector(b.v, this.time - b.t0).clone(), k, size: b.size, kind: b.kind });
    }
    return { shots, booms };
  }

  info() {
    return { queue: this.queue.length, rounds: this.rounds.length, bursts: this.bursts.length, booms: this.booms.length, chunks: this.chunks.length, aimed: this.aimed.size, ms: +this.stats.ms.toFixed(3), shots: this.stats.shots, total: this.stats.rounds };
  }

  // --- inside --------------------------------------------------------------------------------------------------------

  /** One round of a burst leaves the gun: from a muzzle (a turret's) or the shooter's place, led for the target. */
  fire(q) {
    const b = q.burst, K = b.K, el = this.time - b.t0;
    if (this.rounds.length >= MAX_ROUNDS) return;
    // Where the shooter and the target are by now.
    const from = _a.copy(b.a).addScaledVector(b.vFrom, el), to = _b.copy(b.b).addScaledVector(b.vTo, el);
    let t = null;
    if (b.turrets?.length) {
      t = b.turrets[q.i % b.turrets.length];
      t.barrel = (t.barrel + 1) % t.muzzles.length;
      t.house.updateMatrixWorld(true);
      t.guns.localToWorld(from.fromArray(t.muzzles[t.barrel]));
    }
    // Led: the target's motion against the gun's.
    _r.subVectors(to, from);
    _d.subVectors(b.vTo, b.vFrom);
    let tt = intercept(_r, _d, K.speed);
    if (tt == null || tt > 8) tt = _r.length() / K.speed;
    const dir = _c.copy(_r).addScaledVector(_d, tt);
    const dist = dir.length();
    if (dist < 1e-3) return;
    dir.multiplyScalar(1 / dist);
    // A miss: off the line by a few metres to tens, by the gun.
    if (!q.hit) {
      const off = (b.kind === 'pdc' ? rr(3, 18) : b.kind === 'cannon' ? rr(4, 22) : rr(8, 45)) * Math.max(1, b.scale);
      across(dir, _e).multiplyScalar(off / dist);
      dir.add(_e).normalize();
    } else if (b.kind !== 'flak') {
      // A hit still lands somewhere on her, not dead centre.
      across(dir, _e).multiplyScalar(rr(0, 4) / dist);
      dir.add(_e).normalize();
    }
    const v = dir.clone().multiplyScalar(K.speed).add(b.vFrom);
    const life = q.hit ? tt : b.kind === 'flak' ? tt * rr(0.9, 1.05) : tt + rr(0.8, 1.8);
    this.rounds.push({ p: from.clone(), v, t: 0, life, tHit: tt, hit: q.hit, burst: b, i: q.i, w: rr(0.85, 1.15), k: b.kind === 'cannon' && q.i % 3 ? 0.55 : 1 });
    this.stats.rounds++;
    // The muzzle: a flash that reads from far off, and the gas thrown out (puff.mjs) for the bigger guns.
    const s = b.scale;
    if (b.kind === 'turret') {
      // Sized by the gun: a turret of the model's by its barrels' length (puff.mjs's size 1 is a 21 m barrel), else by
      // `scale`.
      const g = t ? t.g : 0.32 * s, star = t ? Math.max(2, 30 * t.g) : K.flash * s;
      this.puffs?.muzzle(from, dir, g, { color: '#ffb060', v0: b.vFrom });
      this.sparks.add(STAR, from, ZERO, b.vFrom, 0, 0.12, star * 0.5, star, 0, 0.0028, WHITE, YELLOW, 2);
      if (t) (t.recoilT = 0), (t.rested = false), this.aimed.add(t);
    } else if (b.kind === 'flak') {
      this.puffs?.muzzle(from, dir, 0.18 * s, { color: '#ffb060', v0: b.vFrom, lite: true });
      this.sparks.add(STAR, from, ZERO, b.vFrom, 0, 0.08, K.flash * s * 0.5, K.flash * s, 0, 0.002, WHITE, YELLOW, 1.6);
    } else if (q.i % (b.kind === 'pdc' ? 4 : 2) === 0) {
      this.sparks.add(STAR, from, ZERO, b.vFrom, 0, 0.05, K.flash * s * 0.5, K.flash * s, 0, 0.0016, WHITE, YELLOW, 1.4);
    }
  }

  /** A round that hit arrives: sparks off her, a flash; flak goes off in a burst. */
  arrive(r) {
    const b = r.burst;
    if (b.kind === 'flak') return this.flakBurst(r.p, b.vTo, b, 1);
    this.spark(r.p, b.vTo, r.v, b.K.hit * b.scale, (TINT[b.side] ?? TINT.ours)[b.kind]);
  }

  /** A flash and spatter at `p`: `vT` what it is on (carried along), `vIn` the round's way in (spatter thrown back). */
  spark(p, vT, vIn, size, tint) {
    const S = this.sparks;
    _col2.set(tint);
    S.add(STAR, p, ZERO, vT, 0, 0.1 + 0.05 * size, 2.5 * size, 5 * size, 0, 0.0024, WHITE, _col2, 2);
    S.add(GLOW, p, ZERO, vT, 0, 0.3 + 0.2 * size, 2 * size, 6 * size, 0, 0.0018, YELLOW, RED, 0.9);
    if (vIn) _d.copy(vIn).normalize().negate();
    const n = Math.round(6 + 10 * Math.min(size, 2));
    for (let i = 0; i < n; i++) {
      randDir(_a);
      if (vIn) _a.multiplyScalar(1.1).add(_d).normalize();
      _a.multiplyScalar(rr(30, 110) * Math.sqrt(size));
      S.add(STREAK, p, _a, vT, 0, rr(0.25, 0.7), 0.12 * size + 0.05, 0.06, _a.length() * 0.05, 0.0012, YELLOW, RED, 1.6, 0.5);
    }
  }

  /** A flak shell's fuse: a hot flash, splinters every way, a puff of hot gas. */
  flakBurst(p, v, b, k) {
    const S = this.sparks, s = b.scale, tint = (TINT[b.side] ?? TINT.ours).flak;
    _col2.set(tint);
    S.add(STAR, p, ZERO, v, 0, 0.12, 5 * s, 10 * s, 0, 0.0028, WHITE, _col2, 2.2 * k);
    S.add(BALL, p, ZERO, v, 0, 0.5, 3 * s, 9 * s, 0, 0.002, YELLOW, _col2, 1.1 * k, 1);
    for (let i = 0; i < 14; i++) {
      randDir(_a).multiplyScalar(rr(60, 160) * Math.sqrt(s));
      S.add(STREAK, p, _a, v, 0, rr(0.3, 0.7), 0.15, 0.08, _a.length() * 0.05, 0.0012, YELLOW, _col2, 1.3 * k, 0.3);
    }
  }

  /** A tumbling piece of a ship, flung out from `p` on `u`. */
  chunk(p, u, R) {
    if (this.chunks.length >= CHUNKS) this.chunks.shift();
    randDir(_a);
    this.chunks.push({
      p: _e.copy(p).addScaledVector(_a, R * 0.3).clone(), v: _a.clone().multiplyScalar(R * rr(1.5, 5)).add(u), q: new THREE.Quaternion().setFromAxisAngle(randDir(_d).clone(), rnd() * 6.28),
      ax: randDir(_d).clone(), w: rr(0.6, 4), s: R * rr(0.05, 0.16), t: 0, life: rr(8, 14), hot: rr(1.5, 3)
    });
  }

  // --- turrets -------------------------------------------------------------------------------------------------------

  /** A model's turrets (named `turret-dorsal`, `turret-ventral`, …, each with its `-guns`), found once and kept on it.
   *  Never one the ship's own weapons train (the ship you are aboard). */
  turretsOf(mesh) {
    const U = mesh.userData;
    if (U.skirmishTurrets) return U.skirmishTurrets;
    const own = new Set((this.G.guns?.turrets ?? []).map((t) => t.house));
    // By name, the one drawn: a ship whose hull.glb loaded keeps her code-built fittings too, hidden (layout.mjs
    // `loadHull`), and both carry the same names.
    const byName = new Map();
    mesh.traverse((o) => {
      if (!/^turret-(dorsal|ventral)(-\w+)?$/.test(o.name) || o.name.endsWith('-guns') || own.has(o)) return;
      const had = byName.get(o.name);
      if (!had || (!shown(had, mesh) && shown(o, mesh))) byName.set(o.name, o);
    });
    const T = [];
    for (const house of byName.values()) {
      let guns = null;
      house.traverse((o) => !guns && o.name === `${house.name}-guns` && (guns = o));
      // Not under it: the one beside it in the same model (the hull.glb's, or the code's).
      if (!guns) house.parent?.traverse((o) => !guns && o.name === `${house.name}-guns` && (guns = o));
      if (!guns) mesh.traverse((o) => !guns && o.name === `${house.name}-guns` && shown(o, mesh) && (guns = o));
      if (!guns) continue;
      if (!isUnder(guns, house)) house.attach(guns); // the guns train with the gunhouse (as weapons.mjs `makeTurret`)
      const s = /ventral/.test(house.name) ? -1 : 1;
      // How big the gun is: its barrels' length in the world over the carrier turret's 21.3 m.
      house.updateMatrixWorld(true);
      const mz = guns.userData.muzzles ?? MUZZLE, g = guns.localToWorld(_a.fromArray(mz[0])).distanceTo(guns.localToWorld(_b.set(mz[0][0], mz[0][1], 0))) / 21.3;
      T.push({
        house, guns, s, g: Math.max(0.05, Math.min(2, g)), rest: house.rotation.y, home: guns.position.clone(), train: house.rotation.y, elev: 0, wantTrain: house.rotation.y, wantElev: 0,
        muzzles: guns.userData.muzzles ?? MUZZLE, recoil: house.userData.recoil ?? 1.6, barrel: 0, recoilT: 9, rested: true, rate: house.userData.rate ?? 1
      });
    }
    return (U.skirmishTurrets = T);
  }

  /** Where a turret would have to train and elevate to point at `target` (world), into `wantTrain`, `wantElev`; its
   *  error (radians) from where it points now. */
  want(t, target) {
    const P = t.house.parent;
    _a.copy(target);
    P.worldToLocal(_a).sub(t.house.position);
    const l = _a.length();
    if (l < 1e-3) return 0;
    _a.multiplyScalar(1 / l);
    t.wantTrain = Math.atan2(-_a.x, -_a.z);
    const E = TRAIN.elevation;
    const elev = Math.asin(Math.max(-1, Math.min(1, t.s * _a.y)));
    t.bears = elev >= E[0] * DEG && elev <= E[1] * DEG;
    t.wantElev = Math.max(E[0] * DEG, Math.min(E[1] * DEG, elev));
    return Math.abs(turn(t.train, t.wantTrain)) + Math.abs(t.elev - elev);
  }

  slew(t, dt) {
    const mT = TRAIN.train * DEG * t.rate * dt, mE = TRAIN.elevate * DEG * t.rate * dt;
    const dT = turn(t.train, t.wantTrain), dE = t.wantElev - t.elev;
    t.train += Math.max(-mT, Math.min(mT, dT));
    t.train = Math.atan2(Math.sin(t.train), Math.cos(t.train));
    t.elev += Math.max(-mE, Math.min(mE, dE));
    t.house.rotation.y = t.train;
    t.guns.rotation.x = t.s * t.elev;
  }

  /** The turrets of `mesh` that bear on `to` (world), best first; at least the best one. */
  bearing(mesh, to) {
    const T = this.turretsOf(mesh);
    if (!T.length) return null;
    const keep = [];
    let best = null, be = Infinity;
    for (const t of T) {
      const wT = t.wantTrain, wE = t.wantElev; // `want` writes these: what `aim` asked stays
      const e = this.want(t, to);
      const ok = t.bears;
      t.wantTrain = wT;
      t.wantElev = wE;
      if (e < be) (be = e), (best = t);
      if (ok && e < 0.7) keep.push(t);
    }
    return keep.length ? keep : [best];
  }
}

const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** Is `o` drawn, as far up as `root`? */
function shown(o, root) {
  for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false;
  return true;
}
function isUnder(o, root) {
  for (let p = o.parent; p; p = p.parent) if (p === root) return true;
  return false;
}
