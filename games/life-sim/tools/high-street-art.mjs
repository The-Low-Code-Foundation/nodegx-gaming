// The picture of the shops for round 20 (tasks/art/): a trial of the look, not the game. Nothing in the game loads it.
// In the console of a test URL: `await (await import('/tools/high-street-art.mjs')).show(window.__life)`.
import * as THREE from 'three';
import { ground, streetLabel } from '../src/dressing.mjs';
import { measure, buildPlace, MADE } from '../src/world.mjs';
import { carFleet, CAR_COLOURS } from '../src/cars.mjs';

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
const box = (g, w, h, d, x, y, z, m) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  b.castShadow = b.receiveShadow = true;
  g.add(b);
  return b;
};
const F = (n) => `/assets/furniture/${n}.glb`, S = (n) => `/assets/scenery/${n}.glb`, N = (n) => `/assets/nature/${n}.gltf`;
async function put(g, src, x, z, turn = 0, fit = null, y = 0) {
  const it = await measure(src, x, z, turn, fit);
  for (const p of it.model.parts) {
    const m = new THREE.Mesh(p.geometry, p.material);
    m.matrixAutoUpdate = false;
    m.matrix.copy(it.obj.matrix).multiply(p.matrix);
    m.matrix.elements[13] += y;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
}
function words(text, W, H, bg, fg, font = '700 74px Georgia, serif') {
  const c = document.createElement('canvas');
  c.width = W, c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = bg, g.fillRect(0, 0, W, H);
  g.fillStyle = fg, g.font = font, g.textAlign = 'center', g.textBaseline = 'middle';
  g.fillText(text, W / 2, H / 2 + 4, W - 40);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace, t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
}
const glass = new THREE.MeshStandardMaterial({ color: 0xcfe4ee, roughness: 0.05, transparent: true, opacity: 0.13, depthWrite: false });
const cream = mat(0xf4f1ea), stone = mat(0xd6cfc2), dark = mat(0x2b2f33), pane = mat(0x7fa8c4, { roughness: 0.1, metalness: 0.2 });

// One shop: { x, w, name, paint, wall, awning, floor, storeys, inside(g, L, R, B, Fr) }. Its front is at z.
async function shop(g, z, s) {
  const { x, w } = s, L = x - w / 2, R = x + w / 2, D = 3.6, h = 3.1;
  const wall = mat(s.wall), paint = mat(s.paint, { roughness: 0.45 }), inner = mat(s.inner ?? 0xf1ebdf);
  // The room behind the glass.
  g.add(ground('wood', w - 0.3, D, x, z - D / 2, 0.02));
  box(g, w, h, 0.15, x, h / 2, z - D, inner), box(g, 0.15, h, D, L + 0.08, h / 2, z - D / 2, inner), box(g, 0.15, h, D, R - 0.08, h / 2, z - D / 2, inner);
  const lamp = new THREE.PointLight(0xffe2b8, 14, 9, 1.6);
  lamp.position.set(x, 2.7, z - 1.4), g.add(lamp);
  // The front: a low painted sill, two panes, the door between them.
  const door = 1.05, side = (w - door) / 2;
  for (const k of [-1, 1]) {
    const cx = x + k * (door + side) / 2;
    box(g, side, 0.5, 0.16, cx, 0.25, z, paint);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(side - 0.2, 2.0), glass);
    p.position.set(cx, 1.5, z + 0.02), g.add(p);
    box(g, side, 0.1, 0.18, cx, 2.55, z, paint);
    for (const e of [-1, 0, 1]) box(g, e ? 0.12 : 0.05, 2.1, 0.16, cx + (e * (side - 0.12)) / 2, 1.55, z, paint);
    box(g, 0.2, 3.1, 0.22, x + (k * (w - 0.2)) / 2, 1.55, z + 0.03, paint);
  }
  // The door stands open.
  const hinge = new THREE.Group();
  hinge.position.set(x - door / 2 + 0.05, 0, z), hinge.rotation.y = 1.25;
  for (const [bw, bh, bx, by] of [[0.95, 0.4, 0.48, 0.2], [0.95, 0.12, 0.48, 2.34], [0.1, 2.4, 0.05, 1.2], [0.1, 2.4, 0.9, 1.2]]) box(hinge, bw, bh, 0.06, bx, by, 0, paint);
  g.add(hinge);
  box(g, door + 0.1, 0.1, 0.5, x, 0.02, z + 0.2, stone);
  box(g, w, 0.55, 0.3, x, 2.9, z + 0.04, paint);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.7, 0.46), words(s.name, Math.round((w - 0.7) * 220), 101, '#' + new THREE.Color(s.paint).getHexString(), '#fff8e8'));
  sign.position.set(x, 2.9, z + 0.2), g.add(sign);
  // The awning, striped.
  const n = Math.round((w - 0.4) / 0.45), sw = (w - 0.4) / n;
  for (let k = 0; k < n; k++) {
    const b = box(g, sw, 0.04, 1.25, L + 0.2 + sw * (k + 0.5), 2.42, z + 0.72, k % 2 ? cream : mat(s.awning));
    b.rotation.x = 0.3;
    box(g, sw, 0.2, 0.03, L + 0.2 + sw * (k + 0.5), 2.14, z + 1.32, k % 2 ? cream : mat(s.awning));
  }
  // Upstairs.
  const top = 3.2 + 2.6 * s.storeys;
  box(g, w, top - 3.15, D, x, (top + 3.15) / 2, z - D / 2, wall);
  box(g, w + 0.1, 0.22, 0.4, x, top, z - 0.02, stone);
  for (let k = 0; k < s.storeys; k++) for (let c = 0, m = Math.max(2, Math.round(w / 2.4)); c < m; c++) {
    const wx = L + (w * (c + 0.5)) / m, wy = 4.5 + k * 2.6;
    box(g, 1.12, 1.52, 0.1, wx, wy, z + 0.02, cream), box(g, 0.96, 1.36, 0.1, wx, wy, z + 0.035, pane);
    box(g, 0.05, 1.36, 0.1, wx, wy, z + 0.05, cream), box(g, 0.96, 0.05, 0.1, wx, wy, z + 0.05, cream), box(g, 1.3, 0.1, 0.26, wx, wy - 0.8, z + 0.06, stone);
  }
  await s.inside(g, L, R, z - D, z);
}
// A dressmaker's dummy in a plain shape: clothes on a stand.
function dummy(g, x, z, colour, skirt) {
  const m = mat(colour, { roughness: 0.9 });
  const pts = (skirt ? [[0.3, 0.55], [0.16, 1.05], [0.19, 1.3], [0.17, 1.45], [0.05, 1.52]] : [[0.17, 0.85], [0.16, 1.05], [0.2, 1.3], [0.18, 1.45], [0.05, 1.52]]).map(([r, y]) => new THREE.Vector2(r, y));
  const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), m);
  b.position.set(x, 0, z), b.scale.z = 0.7, b.castShadow = true, g.add(b);
  box(g, 0.03, 0.9, 0.03, x, 0.45, z, dark), box(g, 0.3, 0.03, 0.3, x, 0.05, z, dark);
}
function rail(g, x, z, w, colours) {
  box(g, w, 0.03, 0.03, x, 1.5, z, dark), box(g, 0.03, 1.5, 0.03, x - w / 2, 0.75, z, dark), box(g, 0.03, 1.5, 0.03, x + w / 2, 0.75, z, dark);
  for (let k = 0, n = Math.floor(w / 0.12); k < n; k++) box(g, 0.05, 0.75 + (k % 3) * 0.08, 0.36, x - w / 2 + 0.1 + k * 0.12, 1.08 - (k % 3) * 0.04, z, mat(colours[k % colours.length], { roughness: 0.95 }));
}
function fountain(g, x, z) {
  const st = mat(0xcfc8ba, { roughness: 0.85 }), water = mat(0x6fb4d0, { roughness: 0.08, metalness: 0.1 });
  const cyl = (r1, r2, h, y, m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 40), m); c.position.set(x, y, z), (c.castShadow = c.receiveShadow = true), g.add(c); };
  cyl(1.6, 1.7, 0.5, 0.25, st), cyl(1.42, 1.42, 0.02, 0.51, water), cyl(0.16, 0.24, 1.1, 0.9, st), cyl(0.7, 0.25, 0.22, 1.45, st), cyl(0.62, 0.62, 0.02, 1.57, water);
  const drops = [];
  for (let k = 0; k < 420; k++) { const a = (k * 2.4), t = (k % 21) / 21; drops.push(x + Math.cos(a) * (0.62 + t * 0.35), 1.56 - t * t * 1.05, z + Math.sin(a) * (0.62 + t * 0.35)); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(drops, 3));
  g.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xe6f6ff, size: 0.05 })));
}
function fireEngine(g, x, z) {
  const e = new THREE.Group(), red = mat(0xc62a22, { roughness: 0.35 }), chrome = mat(0xc9ced3, { metalness: 0.7, roughness: 0.3 }), black = mat(0x1b1d20), win = mat(0x20303c, { roughness: 0.1 });
  box(e, 4.6, 1.5, 2.2, -0.9, 1.45, 0, red), box(e, 1.9, 1.95, 2.2, 2.4, 1.65, 0, red), box(e, 6.6, 0.3, 2.1, 0.05, 0.55, 0, black);
  box(e, 0.05, 0.85, 1.9, 3.35, 2.05, 0, win), box(e, 1.2, 0.8, 2.24, 2.5, 2.05, 0, win), box(e, 6.5, 0.18, 2.23, 0.1, 1.05, 0, mat(0xf4f1ea));
  for (const k of [-2.3, -1.05, 0.2]) box(e, 1.1, 0.8, 2.24, k, 1.65, 0, chrome);
  for (const k of [-0.35, 0.35]) box(e, 5.6, 0.08, 0.08, -0.5, 2.5, k, chrome);
  for (let k = 0; k < 14; k++) box(e, 0.05, 0.05, 0.7, -3.1 + k * 0.4, 2.5, 0, chrome);
  box(e, 0.35, 0.2, 1.5, 2.7, 2.74, 0, mat(0x2f6fe0, { emissive: 0x2f6fe0, emissiveIntensity: 0.9 }));
  for (const wx of [-2.2, 2.3]) for (const wz of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 24).rotateX(Math.PI / 2), black); w.position.set(wx, 0.5, wz), (w.castShadow = true), e.add(w); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 16).rotateX(Math.PI / 2), chrome); c.position.copy(w.position), e.add(c); }
  e.position.set(x, 0, z), g.add(e);
}
export async function show(life, { engine = false } = {}) {
  const street = life.places.street;
  life.setView(street);
  for (const c of street.group.children) c.visible = false;
  const g = new THREE.Group();
  street.group.add(g);
  const z0 = -7, front = z0 + 0.2;
  g.add(ground('grass', 200, 140, 0, 0, -0.03), ground('paving', 140, 5.2, 0, z0 + 2.6, -0.018), ground('asphalt', 200, 6, 0, z0 + 8.2, -0.022), ground('paving', 140, 7, 0, z0 + 14.7, -0.018));
  for (const z of [z0 + 5.2, z0 + 11.2]) box(g, 140, 0.1, 0.16, 0, 0, z, mat(0xb8b2a6));
  for (let k = -9; k < 9; k++) if (Math.abs(k * 3 - 1.5) > 2.5) g.add(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.14).rotateX(-Math.PI / 2).translate(k * 3 - 1.5, -0.012, z0 + 8.2), mat(0xf2f0e6)));
  for (let k = 0; k < 6; k++) g.add(new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.5).rotateX(-Math.PI / 2).translate(0, -0.012, z0 + 5.7 + k), mat(0xf6f5ef)));
  await shop(g, front, { x: -13.2, w: 7, name: 'Animal Rescue', paint: 0x2f7d7a, wall: 0xe8dcc6, awning: 0x2f9d98, storeys: 1, inside: async (o, L, R, B, Fr) => {
    await put(o, MADE.PET_BED, L + 1.4, Fr - 0.9, 0, 0.3), await put(o, MADE.PET_BED, L + 2.5, Fr - 1.0, 0.4, 0.3), await put(o, '/assets/animals/pet-cat.glb', R - 1.3, Fr - 0.8, 0.3, 0.32), await put(o, '/assets/animals/pet-dog.glb', L + 1.4, Fr - 0.75, -0.2, 0.42), await put(o, F('Shelf_Large'), R - 1.5, B + 0.35, 0, 2.0), await put(o, F('Houseplant_2'), R - 0.6, B + 0.5, 0, 1.1); } });
  await shop(g, front, { x: -6.0, w: 7, name: 'Clothes', paint: 0x8b3f6b, wall: 0xb5583f, awning: 0xc2588f, storeys: 2, inside: async (o, L, R, B, Fr) => {
    dummy(o, L + 0.8, Fr - 0.75, 0xc8344a, true), dummy(o, L + 1.7, Fr - 0.85, 0x2f6fd0, false), dummy(o, L + 2.5, Fr - 0.75, 0xf2c94c, true);
    rail(o, R - 1.5, B + 1.3, 2, [0x3f9b5a, 0xe889b5, 0x202124, 0xe8873a, 0xf4f1ea, 0x7a4fd1]), dummy(o, R - 0.9, Fr - 0.8, 0x2a9d9a, true); } });
  await shop(g, front, { x: 3.2, w: 11.2, name: 'The Home Store', paint: 0x24508a, wall: 0xf0ebe0, awning: 0x2f6bb5, storeys: 1, inside: async (o, L, R, B, Fr) => {
    await put(o, F('Couch_Medium1'), L + 1.8, Fr - 1.0, 0, 0.75), await put(o, F('Light_Floor1'), L + 3.4, Fr - 1.2, 0, 1.6), await put(o, F('Houseplant_4'), L + 4.2, Fr - 0.8, 0, 1.0), await put(o, F('Table_RoundLarge'), R - 3.4, Fr - 1.4, 0, 0.75), await put(o, F('Bookshelf'), R - 1.0, B + 0.4, 0, 1.9), await put(o, F('Bed_King'), R - 1.6, Fr - 1.9, 0, 1.0), await put(o, F('Fireplace'), L + 1.8, B + 0.4, 0, 1.3); } });
  await shop(g, front, { x: 12.2, w: 6.6, name: 'Belle Croûte', paint: 0x7a4a24, wall: 0xd9c49a, awning: 0xb8763a, storeys: 2, inside: async (o, L, R, B, Fr) => {
    await put(o, F('Shelf_Large'), L + 1.3, B + 0.35, 0, 2.0), await put(o, F('Table_RoundSmall'), R - 1.2, Fr - 1.0, 0, 0.7), await put(o, F('Stool'), R - 1.9, Fr - 1.0, 0, 0.45);
    box(o, 2.2, 0.95, 0.6, L + 1.5, 0.5, Fr - 1.3, mat(0xd8b98c)); for (let k = 0; k < 14; k++) { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.4, 4, 8).rotateZ(1.57), mat(0xd9984a)); b.position.set(L + 0.75 + (k % 7) * 0.25, 1.03 + (k > 6) * 0.08, Fr - 1.3 + (k % 2) * 0.12), b.rotation.y = 1.4, o.add(b); } } });
  await shop(g, front, { x: 18.9, w: 6.6, name: 'Plants & Garden', paint: 0x3d6b36, wall: 0xc9d4c0, awning: 0x5a9a4a, storeys: 1, inside: async (o, L, R, B, Fr) => {
    for (let k = 0; k < 6; k++) await put(o, F(`Houseplant_${k + 1}`), L + 0.7 + k * 1.05, Fr - 0.7 - (k % 2) * 0.7, k, 0.9 + (k % 3) * 0.3); } });
  for (const [k, x] of [16.4, 17.2, 20.7, 21.5].entries()) await put(g, MADE.FLOWER_POT, x, front + 0.75, k, 0.6);
  // What is on the pavement: a fountain, benches, lamps, trees.
  fountain(g, 7.2, z0 + 15);
  for (const x of [-9.6, 9.0, -20, 23]) await put(g, S('Streetlight_Single'), x, z0 + 4.7, 0, 3.8);
  for (const x of [-9, 14]) await put(g, N('CommonTree_4'), x, z0 + 15.6, x, 4.6);
  for (let x = -26; x <= 28; x += 5.5) await put(g, N(x % 2 ? 'CommonTree_2' : 'CommonTree_3'), x, z0 - 9, x, 8.5);
  for (const [x, w] of [[-20.4, 7.2], [26.4, 8]]) { box(g, w, 7, 4, x, 3.5, front - 2, mat(x < 0 ? 0xa8563c : 0xd8c8b0)); for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) box(g, 1, 1.4, 0.1, x - w / 2 + 1.3 + c * 2.2, 1.7 + r * 2.8, front + 0.02, pane); }
  const cars = carFleet(6), m4 = new THREE.Matrix4();
  const car = (kind, x, z, turn, c) => cars.put(kind, cars.add(kind), m4.makeRotationY(turn).setPosition(x, 0, z), CAR_COLOURS[c]);
  const kinds = Object.keys(cars.meshes);
  car(kinds[0], -8.2, z0 + 6.7, Math.PI / 2, 'mint'), car(kinds[1], 14.5, z0 + 9.7, -Math.PI / 2, 'yellow');
  g.add(cars.group);
  if (engine) fireEngine(g, 5.4, z0 + 6.7);
  for (const x of [-9.6, 5, 9.6]) await put(g, F('Houseplant_4'), x, front + 0.8, x, 0.9);
  street.group.updateMatrixWorld(true);
  return { g, z0, put, THREE };
}

// People, each where the picture wants them: [x, z, turn, clip, seconds into it].
export async function people(life, spots) {
  const street = life.places.street;
  for (const l of life.everyone) l.present = false;
  for (const [i, [x, z, turn, clip, at]] of spots.entries()) {
    const l = life.everyone[i];
    l.place = street, l.present = true, l.sim.home = street, l.sim.state = 'acting';
    l.sim.position.set(x, 0, z), l.sim.group.rotation.y = turn;
    l.sim.play(l.sim.body.clips[clip] ? clip : 'Idle_Loop', { fade: 0 }), l.sim.mixer.update(at ?? 0);
  }
}
