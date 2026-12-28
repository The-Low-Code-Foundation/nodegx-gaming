// What the street's events look like (round 21; game/scenes.mjs runs them): the shopping street's cars, smoke and a burst
// pipe's water, the fire engine, a car with a flat tyre, a dropped bag of shopping, a small bird, the cat's place in a
// tree. All made in code. Each maker returns `{ group, … }` to add to the scene and take out again (`group.removeFromParent()`).
import * as THREE from 'three';
import { carFleet, carGeometry, carMaterial, CAR_COLOURS } from './cars.mjs';
import { pile, paint, ROAD_AT, CROSSING, SHOPS_SIZE } from './shops.mjs';
import { rand } from './dressing.mjs';

const Q = Math.PI / 2;

// ---- the shopping street's cars ----
// Four, going round and round (out of sight past either end); they stop for anyone on the road, and for each other.
export const LANES = [ROAD_AT + 1.5, ROAD_AT + 4.5], END = SHOPS_SIZE.w / 2 + 45, CRUISE = 7.5;
export function shopsCars() {
  const kinds = ['hatch', 'estate', 'hatch', 'camper'], r = rand(12), fleet = carFleet(4, [...new Set(kinds)]), colours = Object.values(CAR_COLOURS);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
  const cars = kinds.map((kind, n) => ({ kind, i: fleet.add(kind), colour: colours[Math.floor(r() * colours.length)], lane: n % 2, x: -END + n * (END / 2) + r() * 9, v: CRUISE }));
  const put = (c, colour) => {
    q.setFromAxisAngle(up, c.lane ? -Q : Q);
    fleet.put(c.kind, c.i, m.compose(at.set(c.x, c.away ? -500 : 0, LANES[c.lane]), q, one), colour, 1);
  };
  for (const c of cars) put(c, c.colour);
  const way = (c) => (c.lane ? -1 : 1);
  return {
    group: fleet.group, cars,
    // `closed`: the road is closed (the fire engine): whoever reaches the end stays away until it opens.
    closed: false,
    // The nearest car coming towards `x` in either lane, in metres (Infinity: none).
    coming(x, side = 0) {
      let near = Infinity;
      for (const c of cars) {
        const d = (x - c.x) * way(c);
        if (!c.away && d > -6 && (!side || Math.sign(c.x - x) === side)) near = Math.min(near, d);
      }
      return near;
    },
    tick(dt, people, night) {
      fleet.material.userData.night.value = night;
      for (const c of cars) {
        if (c.away) {
          if (this.closed) continue;
          c.away = false;
        }
        const dir = way(c), z = LANES[c.lane];
        let near = Infinity;
        for (const p of people) if (Math.abs(p.z - z) < (p.wait ? 1.25 : 1.9)) {
          const a = (p.x - c.x) * dir;
          if (a > 0) near = Math.min(near, a);
        }
        for (const o of cars) if (o !== c && !o.away && o.lane === c.lane) {
          const a = (o.x - c.x) * dir;
          if (a > 0) near = Math.min(near, a - 3);
        }
        const want = near < 7 ? 0 : near < 15 ? CRUISE * 0.35 : CRUISE;
        c.v += Math.sign(want - c.v) * Math.min(Math.abs(want - c.v), dt * (want < c.v ? 10 : 3));
        c.x += dir * c.v * dt;
        if (c.x * dir > END) (c.lane = 1 - c.lane), (c.x = dir * END), (c.away = this.closed);
        put(c, null);
      }
    }
  };
}
export { CROSSING };

// ---- puffs: smoke that rises and spreads, or water that shoots up and falls ----
// Points moved in the vertex shader. `amount` 0…1 fades the whole thing in and out.
function puffs({ n, size, colour, life, move, alpha }) {
  const geo = new THREE.BufferGeometry(), r = rand(n * 7 + 3);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('dice', new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, r), 4));
  const uniforms = { uTime: { value: 0 }, uAmount: { value: 0 }, uColour: { value: new THREE.Color(colour) }, uScale: { value: 600 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 dice; uniform float uTime, uAmount, uScale; varying float vA;
      void main() {
        float k = fract(uTime / ${life.toFixed(2)} + dice.x), s = 1.0;
        vec3 p = vec3(0.0);
        ${move}
        vA = (${alpha}) * step(dice.y, uAmount);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = ${size.toFixed(3)} * s * uScale / -mv.z;
      }`,
    fragmentShader: `uniform vec3 uColour; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(uColour, vA * smoothstep(1.0, 0.15, d));
        #include <colorspace_fragment>
      }`
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  return { group: points, uniforms, tick: (dt) => (uniforms.uTime.value += dt) };
}
// Smoke: up out of the shop's door and window tops, drifting along the street.
export const smoke = () => puffs({
  n: 190, size: 0.8, colour: 0x4a4c50, life: 6.5,
  // Out from under the awning, then up past it and away along the street.
  move: `float out_ = smoothstep(0.0, 0.22, k); p = vec3((dice.y - 0.5) * 5.6 + k * k * 3.0, max(0.0, k - 0.1) * 7.2 + dice.w * 0.4, 0.15 + out_ * 1.35 + dice.z * 0.5); p.x += sin(k * 7.0 + dice.w * 6.3) * 0.3; s = 0.55 + k * 2.3;`,
  alpha: '0.5 * smoothstep(0.0, 0.1, k) * (1.0 - smoothstep(0.4, 1.0, k))'
});
// A burst pipe: a jet as high as a child, falling back in a ring.
export const jet = () => puffs({
  n: 900, size: 0.034, colour: 0xd3e9f5, life: 0.98,
  move: `float a = dice.z * 6.2832, v = 0.08 + dice.w * dice.w * 0.62, u = k * 0.98, up = 4.75 - dice.w * 1.5; p = vec3(cos(a) * v * u, up * u - 4.9 * u * u, sin(a) * v * u); s = 0.6 + dice.w * 1.1 + 1.2 * (1.0 - smoothstep(0.0, 0.18, k));`,
  alpha: 'step(0.0, p.y) * (0.62 - 0.25 * dice.w)'
});
// The wet ground round it: a puddle with soft, uneven edges.
export function wetPatch(r = 1.2) {
  const c = document.createElement('canvas'), n = 128, dice = rand(5);
  c.width = c.height = n;
  const x = c.getContext('2d'), blobs = Array.from({ length: 11 }, (_, k) => [n / 2 + Math.cos(k * 2.4) * n * 0.17 * (k ? 1 : 0), n / 2 + Math.sin(k * 2.4) * n * 0.17 * (k ? 1 : 0), n * (k ? 0.13 + dice() * 0.12 : 0.3)]);
  x.fillStyle = '#000', x.fillRect(0, 0, n, n), (x.globalCompositeOperation = 'lighten');
  for (const [bx, by, br] of blobs) {
    const g = x.createRadialGradient(bx, by, br * 0.72, bx, by, br);
    g.addColorStop(0, '#fff'), g.addColorStop(1, '#000');
    x.fillStyle = g, x.fillRect(0, 0, n, n);
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.4, r * 2.4).rotateX(-Q), new THREE.MeshStandardMaterial({ color: 0x4f5b62, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.5, alphaMap: new THREE.CanvasTexture(c), depthWrite: false }));
  return { group: mesh };
}

// ---- the fire engine ----
export const ENGINE = { speed: 9, from: -END, lane: 0 };
export function fireEngine() {
  const group = new THREE.Group(), body = new THREE.Mesh(carGeometry('fire'), carMaterial());
  body.castShadow = body.receiveShadow = true;
  body.rotation.y = Q;
  const blue = [-0.55, 0.55].map((s) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.32), new THREE.MeshStandardMaterial({ color: 0x2f6fe0, emissive: 0x2f7bff, emissiveIntensity: 0 }));
    m.position.set(s, 2.88, 3.2);
    body.add(m);
    return m;
  });
  group.add(body);
  let time = 0;
  return {
    group, blue: true,
    tick(dt) {
      time += dt;
      blue.forEach((b, k) => (b.material.emissiveIntensity = this.blue && Math.floor(time * 5) % 2 === k ? 3 : 0));
    }
  };
}

// ---- a car with a flat tyre ----
// The near back wheel's corner sits a little lower; `mend()` levels it.
export function flatCar(colour = CAR_COLOURS.yellow) {
  const group = new THREE.Group(), geo = carGeometry('hatch').clone(), c = new THREE.Color(colour), col = geo.attributes.color, painted = geo.attributes.paint;
  for (let i = 0; i < col.count; i++) if (painted.getX(i) > 0.5) col.setXYZ(i, c.r, c.g, c.b);
  const body = new THREE.Mesh(geo, carMaterial());
  body.castShadow = body.receiveShadow = true;
  body.rotation.set(-0.014, 0, 0.022);
  body.position.y = -0.028;
  group.add(body);
  return { group, mend: () => (body.rotation.set(0, 0, 0), (body.position.y = 0)) };
}

// ---- a dropped bag of shopping ----
// `items[k]` is the k-th thing (minigames.mjs FOOD's order), `bag` the full bag that stands there at the end.
export function shopping() {
  const group = new THREE.Group(), items = [];
  const thing = (x, z, turn, draw) => {
    const p = pile(), g = new THREE.Group();
    draw(p), p.into(g), g.position.set(x, 0, z), (g.rotation.y = turn), group.add(g), items.push(g);
  };
  thing(0.35, 0.2, 0.5, (p) => p.add(new THREE.CapsuleGeometry(0.035, 0.46, 6, 14), paint(0xd59a4e, 0.8), 0, 0.036, 0, 0, 0, Q));
  thing(-0.3, 0.3, 0, (p) => (p.ball(0.042, 0, 0.042, 0, paint(0xc8344a, 0.35), 18), p.cyl(0.004, 0.004, 0.03, 0, 0.09, 0, paint(0x5a4030), 6)));
  thing(-0.05, 0.42, 1.1, (p) => (p.add(new THREE.ConeGeometry(0.024, 0.2, 12), paint(0xe8812f, 0.6), 0, 0.025, 0, 0, 0, Q), p.add(new THREE.ConeGeometry(0.03, 0.09, 7), paint(0x4f9a3c, 0.8), 0.13, 0.03, 0, 0, 0, Q)));
  thing(0.12, -0.32, 0.4, (p) => p.add(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 20, 1, false, 0, 1.3), paint(0xf0c74a, 0.6), 0, 0.03, 0));
  thing(-0.42, -0.1, -0.4, (p) => (p.box(0.075, 0.075, 0.18, 0, 0.038, 0, paint(0xf4f6f8, 0.5)), p.box(0.077, 0.077, 0.05, 0, 0.038, 0.03, paint(0x3f78c8, 0.5))));
  thing(0.45, -0.18, 0, (p) => (p.ball(0.04, 0, 0.04, 0, paint(0xb9c64a, 0.5), 16), p.ball(0.027, 0.028, 0.045, 0, paint(0xb9c64a, 0.5), 12)));
  // The torn paper bag, flat; and the good one the neighbour had folded in a pocket, full.
  const torn = pile(), full = pile(), brown = paint(0xb98d5c, 0.95), bagG = new THREE.Group(), tornG = new THREE.Group();
  torn.box(0.34, 0.012, 0.26, 0, 0.007, 0, brown, 0, 0.3), torn.box(0.2, 0.05, 0.02, 0.1, 0.03, 0.08, brown, 0, 0.8);
  torn.into(tornG), group.add(tornG);
  full.box(0.3, 0.34, 0.18, 0, 0.17, 0, paint(0x3f8f6a, 0.9));
  for (const s of [-1, 1]) full.add(new THREE.TorusGeometry(0.08, 0.009, 6, 18, Math.PI), paint(0x2f6b4f, 0.9), 0, 0.34, s * 0.07);
  full.add(new THREE.CapsuleGeometry(0.035, 0.36, 6, 14), paint(0xd59a4e, 0.8), 0.08, 0.32, 0, 0, 0, -0.25);
  full.into(bagG), (bagG.visible = false), group.add(bagG);
  return { group, items, packed: () => ((tornG.visible = false), (bagG.visible = true), items.forEach((i) => (i.visible = false))) };
}

// ---- a small bird with a sore wing, and the box it rests in ----
export function bird({ boxed = false } = {}) {
  const group = new THREE.Group(), p = pile(), back = paint(0x8a5a3a, 0.9), red = paint(0xd9652e, 0.9), pale = paint(0xefe6d8, 0.9), dark = paint(0x2b2624, 0.4);
  const h = boxed ? 0.05 : 0;
  // Sitting on the ground: a round body, the red breast in front, the head up, one wing held out and low.
  p.add(new THREE.SphereGeometry(0.055, 18, 12).scale(0.85, 0.82, 1.15), back, 0, h + 0.05, 0), p.add(new THREE.SphereGeometry(0.046, 16, 10).scale(0.85, 0.9, 0.9), red, 0, h + 0.05, 0.026);
  p.add(new THREE.SphereGeometry(0.036, 16, 10).scale(0.9, 0.7, 0.9), pale, 0, h + 0.03, 0.012), p.ball(0.034, 0, h + 0.105, 0.038, back, 16), p.add(new THREE.SphereGeometry(0.027, 14, 10), red, 0, h + 0.1, 0.05);
  p.add(new THREE.ConeGeometry(0.007, 0.022, 8), dark, 0, h + 0.106, 0.084, Q), p.add(new THREE.BoxGeometry(0.035, 0.008, 0.08), back, 0, h + 0.052, -0.085, 0.25);
  for (const s of [-1, 1]) p.ball(0.0055, s * 0.021, h + 0.114, 0.062, dark, 8);
  p.add(new THREE.SphereGeometry(0.04, 12, 8).scale(0.35, 0.75, 1.3), paint(0x6f452c, 0.9), 0.046, h + 0.055, -0.01);
  p.add(new THREE.SphereGeometry(0.04, 12, 8).scale(0.35, 0.75, 1.4), paint(0x6f452c, 0.9), -0.062, h + 0.035, -0.012, 0.15, -0.5, 0.75);
  if (boxed) {
    const card = paint(0xc49a6a, 0.95), towel = paint(0xdfe8ee, 1);
    p.box(0.36, 0.012, 0.28, 0, 0.006, 0, card), p.add(new THREE.SphereGeometry(0.12, 16, 8).scale(1.2, 0.28, 0.95), towel, 0, 0.025, 0);
    for (const [w, d, x, z] of [[0.36, 0.01, 0, 0.14], [0.36, 0.01, 0, -0.14], [0.01, 0.28, 0.18, 0], [0.01, 0.28, -0.18, 0]]) p.box(w, 0.16, d, x, 0.08, z, card);
  }
  p.into(group);
  return { group };
}

// ---- a ladder leaning on a trunk ----
// From the ground at `out` metres from the trunk up to height `high` on it.
export function ladder(long) {
  const p = pile(), wood = paint(0xc8a05a, 0.8), group = new THREE.Group();
  for (const s of [-1, 1]) p.box(0.045, long, 0.07, s * 0.19, long / 2, 0, wood);
  for (let y = 0.28; y < long - 0.1; y += 0.28) p.add(new THREE.CylinderGeometry(0.016, 0.016, 0.38, 10), wood, 0, y, 0, 0, 0, Q);
  p.into(group);
  return { group };
}

// ---- where a cat can sit in a tree ----
// Rays straight down through a tree's wood (never its leaves), round the trunk: the flattest place between 3.1 and 3.75 m.
// `tree`: an item of a place. Returns { at, out } (the point, and which way is out from the trunk), or null.
// `eye` (from the trunk to the camera): of the good branches, the one with the fewest leaves in front of it.
export function perch(tree, { low = 3.1, high = 3.75, eye = new THREE.Vector3(1.4, 3.9, 9.4) } = {}) {
  const all = [...new Set((tree.instances ?? []).map(([m]) => m))], wood = all.filter((m) => !/leaf|leaves|flower/i.test(`${m.material.name} ${m.name}`)), leaves = all.filter((m) => !wood.includes(m));
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), c = tree.obj.position, n = new THREE.Vector3(), slots = new Map(tree.instances.map(([m, i]) => [m, i]));
  const found = [];
  for (let r = 0.05; r < 1.1; r += 0.05) for (let a = 0; a < 24; a++) {
    const x = c.x + Math.cos((a * Math.PI) / 12) * r, z = c.z + Math.sin((a * Math.PI) / 12) * r;
    ray.set(new THREE.Vector3(x, high, z), down);
    ray.far = high - low;
    const hit = ray.intersectObjects(wood, false).find((h) => slots.get(h.object) === h.instanceId);
    if (!hit) continue;
    const mat = new THREE.Matrix4();
    hit.object.getMatrixAt(hit.instanceId, mat);
    n.copy(hit.face.normal).transformDirection(mat);
    const score = n.y - Math.abs(hit.point.y - 3.4) * 0.6;
    if (n.y > 0.6) found.push({ score, at: hit.point.clone(), out: new THREE.Vector3(x - c.x, 0, z - c.z).normalize(), up: n.y });
  }
  const from = c.clone().add(eye).setY(eye.y);
  for (const f of found.sort((a, b) => b.score - a.score).slice(0, 24)) {
    const to = f.at.clone().setY(f.at.y + 0.18), way = from.clone().sub(to);
    ray.set(to, way.clone().normalize()), (ray.far = way.length());
    f.hidden = ray.intersectObjects([...leaves, ...wood], false).filter((h) => slots.get(h.object) === h.instanceId).length;
    f.score -= f.hidden * 0.12;
  }
  return found.slice(0, 24).sort((a, b) => b.score - a.score)[0] ?? null;
}
