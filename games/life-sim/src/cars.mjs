// Cars (round 18, task 06): four models made in code, low-poly with real-world shapes but no maker's badge or face: a
// small hatchback, an estate, a camper van and a convertible. Each is one geometry with vertex colours; its paint is
// the instance's colour (an attribute `paint` says which faces take it), and its lights glow at night where `glow` is
// set, on an instance whose `lit` is 1 (one driving, not one parked). So every car of a kind, parked or driving, is one
// InstancedMesh: one draw call a model. Sizes in metres, the front facing +Z, the wheels on y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const GLASS = 0x2a3440, DARK = 0x2b2b2e, TYRE = 0x1e1e20, HUB = 0xb8bcc2, HEAD = 0xfff4d8, TAIL = 0xd02a2a, SEAT = 0xd8c8a8, AMBER = 0xf0a030;
// One part: a geometry, its colour, painted (takes the instance colour) or not, and whether it glows at night.
function part(geometry, colour, { paint = false, glow = 0 } = {}) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const n = g.attributes.position.count, c = new THREE.Color(paint ? 0xffffff : colour);
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  g.setAttribute('paint', new THREE.Float32BufferAttribute(new Array(n).fill(paint ? 1 : 0), 1));
  g.setAttribute('glow', new THREE.Float32BufferAttribute(new Array(n).fill(glow), 1));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'paint', 'glow'].includes(k)) g.deleteAttribute(k);
  return g;
}
// A side profile (points [along, up], the front at +along) pushed out to `width`, centred: low-poly, flat-shaded.
function side(points, width, z = 0) {
  const shape = new THREE.Shape(points.map(([a, u]) => new THREE.Vector2(a, u)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  g.translate(0, 0, -width / 2 + z);
  g.rotateY(-Math.PI / 2);
  return g.toNonIndexed();
}
const box = (w, h, l, x, y, z) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
function wheels(base, track, r = 0.32) {
  const out = [];
  for (const z of base) for (const x of [-track / 2, track / 2]) {
    out.push(part(new THREE.CylinderGeometry(r, r, 0.24, 10).rotateZ(Math.PI / 2).translate(x, r, z), TYRE));
    out.push(part(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.25, 8).rotateZ(Math.PI / 2).translate(x * 1.01, r, z), HUB));
  }
  return out;
}
// Lights and bumpers at both ends: `front`, `back` (along), the width, the lights' height.
function ends(front, back, width, y, { bumper = 0.36 } = {}) {
  const lx = width / 2 - 0.22;
  return [
    part(box(width + 0.04, 0.16, 0.12, 0, bumper, front - 0.02), DARK), part(box(width + 0.04, 0.16, 0.12, 0, bumper, back + 0.02), DARK),
    part(box(width * 0.4, 0.12, 0.04, 0, y - 0.04, front + 0.005), DARK),
    ...[-lx, lx].flatMap((x) => [
      part(box(0.26, 0.1, 0.05, x, y, front), HEAD, { glow: 1 }), part(box(0.22, 0.12, 0.05, x, y + 0.02, back), TAIL, { glow: 0.8 }),
      part(box(0.06, 0.05, 0.05, x + Math.sign(x) * 0.17, y, front - 0.01), AMBER)
    ])
  ];
}
const MODELS = {
  // A small hatchback: short bonnet, tall cabin, a steep back.
  hatch: () => {
    const W = 1.68;
    return [
      part(side([[1.85, 0.28], [1.95, 0.55], [1.85, 0.78], [0.95, 0.9], [-1.78, 0.94], [-1.9, 0.6], [-1.85, 0.28]], W), 0, { paint: true }),
      part(side([[0.9, 0.9], [0.15, 1.36], [-1.55, 1.4], [-1.8, 0.94]], W - 0.14), GLASS),
      part(side([[0.2, 1.34], [-1.55, 1.38], [-1.58, 1.45], [0.12, 1.42]], W - 0.1), 0, { paint: true }),
      part(box(W - 0.1, 0.5, 0.1, 0, 1.12, -0.45), 0, { paint: true }),
      part(box(0.12, 0.08, 0.18, -W / 2 - 0.02, 0.96, 0.7), DARK), part(box(0.12, 0.08, 0.18, W / 2 + 0.02, 0.96, 0.7), DARK),
      ...ends(1.92, -1.88, W, 0.68),
      ...wheels([1.2, -1.25], W - 0.08)
    ];
  },
  // An estate: a longer, lower car with the roof running to the back, and roof rails.
  estate: () => {
    const W = 1.78;
    return [
      part(side([[2.25, 0.3], [2.32, 0.56], [2.2, 0.76], [1.1, 0.86], [-2.18, 0.9], [-2.28, 0.6], [-2.22, 0.3]], W), 0, { paint: true }),
      part(side([[1.05, 0.86], [0.3, 1.3], [-2.0, 1.33], [-2.2, 0.9]], W - 0.14), GLASS),
      part(side([[0.35, 1.28], [-2.02, 1.31], [-2.04, 1.38], [0.28, 1.36]], W - 0.1), 0, { paint: true }),
      part(box(W - 0.1, 0.44, 0.1, 0, 1.08, -0.35), 0, { paint: true }), part(box(W - 0.1, 0.42, 0.1, 0, 1.08, -1.3), 0, { paint: true }),
      ...[-0.62, 0.62].map((x) => part(box(0.05, 0.05, 2.1, x, 1.42, -0.85), DARK)),
      part(box(0.12, 0.08, 0.18, -W / 2 - 0.02, 0.92, 0.85), DARK), part(box(0.12, 0.08, 0.18, W / 2 + 0.02, 0.92, 0.85), DARK),
      ...ends(2.3, -2.26, W, 0.66),
      ...wheels([1.45, -1.5], W - 0.08, 0.33)
    ];
  },
  // A camper van: a van's cab, a tall box behind it with a bed over the cab, windows and a door down the side.
  camper: () => {
    const W = 2.0;
    return [
      part(side([[2.6, 0.34], [2.68, 0.7], [2.55, 0.98], [1.85, 1.1], [1.2, 1.9], [1.2, 0.34]], W - 0.1), 0, { paint: true }),
      part(side([[2.5, 1.05], [1.95, 1.12], [1.35, 1.82], [1.32, 1.05]], W - 0.24), GLASS),
      part(side([[1.85, 2.0], [1.55, 2.6], [-2.7, 2.62], [-2.7, 0.34], [1.25, 0.34], [1.25, 2.0]], W), 0, { paint: true }),
      part(box(W - 0.4, 0.12, 0.9, 0, 2.7, -0.6), 0xf2f2ee),
      ...[[-0.2, 1.55], [-1.9, 1.55]].flatMap(([z, y]) => [part(box(W + 0.02, 0.42, 0.75, 0, y, z), GLASS)]),
      part(box(0.04, 1.4, 0.6, W / 2 + 0.005, 1.05, -1.05), DARK),
      part(box(W - 0.3, 0.32, 0.04, 0, 0.62, 2.67), DARK),
      ...ends(2.66, -2.72, W - 0.1, 0.78, { bumper: 0.4 }),
      ...wheels([1.75, -1.8], W - 0.16, 0.36)
    ];
  },
  // A convertible: a long low body, the windscreen, the hood folded behind the seats.
  convertible: () => {
    const W = 1.76;
    return [
      part(side([[2.05, 0.28], [2.14, 0.52], [2.0, 0.72], [0.55, 0.8], [-1.6, 0.82], [-2.05, 0.76], [-2.12, 0.5], [-2.05, 0.28]], W), 0, { paint: true }),
      part(box(W - 0.24, 0.06, 2.0, 0, 0.8, -0.45), 0x3a3634),
      part(box(W - 0.14, 0.5, 0.06, 0, 1.02, 0.6).rotateX(0), GLASS),
      ...[-0.38, 0.38].flatMap((x) => [part(box(0.5, 0.36, 0.5, x, 0.98, -0.25), SEAT), part(box(0.5, 0.42, 0.12, x, 1.14, -0.52), SEAT)]),
      part(box(W - 0.3, 0.22, 0.5, 0, 0.92, -1.25), DARK),
      part(new THREE.TorusGeometry(0.17, 0.025, 5, 12).translate(-0.38, 1.05, 0.32), DARK),
      ...ends(2.12, -2.1, W, 0.62),
      ...wheels([1.35, -1.4], W - 0.08)
    ];
  }
};
export const CAR_KINDS = Object.keys(MODELS);
// Colours, by name: for the shop's choice and the town's cars.
export const CAR_COLOURS = { red: 0xc8463c, blue: 0x3f78c8, mint: 0x8fd0b0, yellow: 0xe8c448, white: 0xeeeeea, black: 0x2c2d30, silver: 0xa8adb2, green: 0x4f8a5a };

const geometries = new Map();
export function carGeometry(kind) {
  if (!geometries.has(kind)) {
    const g = mergeGeometries(MODELS[kind]());
    g.computeBoundingBox();
    g.computeBoundingSphere();
    geometries.set(kind, g);
  }
  return geometries.get(kind);
}
// The material: vertex colours, the instance's colour on the painted faces only, lights glowing at night on a lit
// instance (`night` 0…1, set by the page).
export function carMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, flatShading: true });
  const night = { value: 0 };
  m.userData.night = night;
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = night;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float paint;\nattribute float glow;\nattribute float lit;\nvarying float vGlow;')
      .replace('#include <color_vertex>', `vColor = vec4(color, 1.0);
#ifdef USE_INSTANCING_COLOR
  vColor = vec4(mix(color, instanceColor, paint), 1.0);
#endif
vGlow = glow * lit;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vGlow * uNight * 1.6;');
  };
  m.customProgramCacheKey = () => 'car';
  return m;
}
// A fleet: one InstancedMesh a kind, room for `most` of each. `put(kind, i, matrix, colour, lit)` sets one; `hide`.
export function carFleet(most = 16) {
  const group = new THREE.Group(), material = carMaterial(), meshes = {};
  for (const kind of CAR_KINDS) {
    const mesh = new THREE.InstancedMesh(carGeometry(kind), material, most);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color());
    mesh.geometry = mesh.geometry.clone();
    mesh.geometry.setAttribute('lit', new THREE.InstancedBufferAttribute(new Float32Array(most), 1));
    mesh.count = 0;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    meshes[kind] = mesh;
    group.add(mesh);
  }
  const used = Object.fromEntries(CAR_KINDS.map((k) => [k, 0]));
  return {
    group, material, meshes,
    // A new slot of this kind: its index.
    add(kind) {
      const mesh = meshes[kind];
      const i = used[kind]++;
      mesh.count = used[kind];
      return i;
    },
    put(kind, i, matrix, colour, lit = 0) {
      const mesh = meshes[kind];
      mesh.setMatrixAt(i, matrix);
      if (colour != null) mesh.setColorAt(i, new THREE.Color(colour));
      mesh.geometry.attributes.lit.array[i] = lit;
      mesh.instanceMatrix.needsUpdate = true;
      if (colour != null) mesh.instanceColor.needsUpdate = true;
      mesh.geometry.attributes.lit.needsUpdate = true;
    }
  };
}
