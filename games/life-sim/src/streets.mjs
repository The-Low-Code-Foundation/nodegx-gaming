// The town's streets (round 23): one place (world.mjs PLACES `lifeTown`) that joins the others up. High Street runs from
// the end of your own street, on the left, to the shops, on the right; the park, the café, the bakery, the vet's and the
// office each have their gate or door on it or a street away. The map is game/roads.mjs; this draws it.
//   BUILDINGS   along each road's far side, facing the camera: [model in assets/city/, x, road, what it is]
//   ENTRANCES   the ways into the other places: where someone stands, and the kerb a car waits at
// To add a building: an entry in BUILDINGS where there is room (each road's row of fronts is `FRONT` metres behind it).
import * as THREE from 'three';
import { ground, hedgeStrips, lampGlow, streetLabel, rand } from './dressing.mjs';
import { pile, paint, words } from './shops.mjs';
import { COLS, ROWS, MAIN, ROAD, FRONT, EDGE, TOWN_SIZE, CROSSINGS, NODES, along, kerbSpot, footing, onRoad } from './game/roads.mjs';
import { carFleet, CAR_COLOURS } from './cars.mjs';
import { t } from './game/strings.mjs';

const Q = Math.PI / 2, DOM = typeof document !== 'undefined';
const [N, M, S] = ROWS, H = ROAD.half;
// The models' own widths (metres).
const WIDE = { Block_1: 13.1, Block_2: 12.1, Block_3: 12.2, Block_4: 8, Block_5: 13.1, Block_6: 8.1, House_1: 8.1, House_2: 9.1 };
const BUILDINGS = [
  ['House_1', -40.4, N], ['Block_4', -31.5, N], ['House_2', -21.5, N, 'vet'], ['Block_6', -11.5, N], ['Block_3', 0, N, 'office'], ['House_2', 12.2, N], ['Block_2', 24, N], ['House_1', 35.2, N],
  ['House_2', -50, M], ['Block_5', -24.4, M, 'cafe'], ['House_1', -12.4, M, 'bakery'], ['Block_1', 14, M], ['Block_6', 25.8, M], ['Block_2', 51.6, M],
  ['House_1', -26, S], ['House_2', -12.6, S], ['Block_4', 12, S], ['House_1', 24.4, S]
];
// `to`: the place it leads to (page.mjs `places`); `at`: the middle of its door or gate; `kerb`: the leg of road a car
// stops on, and how far along.
export const ENTRANCES = {
  home: { x: -51.6, z: M - 6.2 },
  shops: { x: 51.6, z: M - 6.2 },
  park: { x: -19, z: M + FRONT + 0.55, kerb: ['11', '01', 25.5] },
  cafe: { kerb: ['01', '11', 13] },
  bakery: { kerb: ['01', '11', 25.4] },
  vet: { kerb: ['00', '10', 16.5] },
  office: { kerb: ['10', '20', 12] }
};
const SIGNS = { cafe: [0x2f6b4f, 0x3f9b6a], bakery: [0x7a4a24, 0xb8763a], vet: [0x2f7d7a, 0x2f9d98], office: [0x24508a, 0x2f6bb5] };
export const townKerb = (id, taken) => {
  const k = ENTRANCES[id]?.kerb;
  return k ? kerbSpot(along(k[0], k[1]), k[2], taken) : null;
};
export const townName = (kind, i) => t(`town.${kind}.${i}`);

// A signpost to somewhere else, its finger pointing the way (made for furnish).
function fingerpost(kit, colour) {
  const p = pile(), dark = paint(0x2b2f33, 0.5);
  p.cyl(0.045, 0.055, 2.5, 0, 1.25, 0, dark, 12), p.box(1.15, 0.3, 0.05, 0.5, 2.25, 0, paint(colour, 0.5)), p.box(1.0, 0.04, 0.056, 0.5, 2.16, 0, paint(0xf4f1ea)), p.ball(0.07, 0, 2.53, 0, dark);
  return p.model(kit.madeModel, 2.6);
}
// The park's gate: two brick posts, an arch over them, the two leaves standing open.
function parkGate(kit) {
  const p = pile(), brick = paint(0x9a5a48, 0.95), iron = paint(0x23402f, 0.5), stone = paint(0xd6cfc2);
  for (const s of [-1, 1]) {
    p.box(0.5, 2.1, 0.5, s * 1.6, 1.05, 0, brick), p.box(0.62, 0.12, 0.62, s * 1.6, 2.16, 0, stone), p.ball(0.17, s * 1.6, 2.36, 0, stone);
    for (let k = 0; k < 8; k++) p.box(0.03, 1.45, 0.03, s * 1.3, 0.85, 0.2 + k * 0.16, iron);
    for (const y of [0.25, 1.4]) p.box(0.04, 0.05, 1.25, s * 1.3, y, 0.8, iron);
  }
  p.add(new THREE.TorusGeometry(1.6, 0.045, 8, 28, Math.PI), iron, 0, 2.2, 0), p.box(3.2, 0.05, 0.05, 0, 2.55, 0, iron);
  return p.model(kit.madeModel, 3.85);
}

export async function lifeTown(group, options, kit) {
  const { furnish, S: src } = kit, { w, d } = TOWN_SIZE, r = rand(230), P = [], solid = [];
  const block = (x0, z0, x1, z1) => solid.push({ name: 'solid', footprint: new THREE.Box3(new THREE.Vector3(Math.min(x0, x1), 0, Math.min(z0, z1)), new THREE.Vector3(Math.max(x0, x1), 2, Math.max(z0, z1))) });
  const far = EDGE + 40, L = COLS[0], R = COLS.at(-1), PV = ROAD.pavement;

  // ---- the ground: grass, the pavements, the roads over them (a hair's breadth apart, so none flickers) ----
  group.add(ground('grass', far * 2 + 40, 190, 0, 0, -0.045));
  const road = (kind, extra, y) => {
    for (const [i, z] of ROWS.entries()) group.add(ground(kind, i === MAIN ? far * 2 : R - L + (H + extra) * 2, (H + extra) * 2, 0, z, y));
    for (const x of COLS) group.add(ground(kind, (H + extra) * 2, S - N + (H + extra) * 2, x, 0, y - 0.003));
  };
  road('paving', PV, -0.034);
  road('asphalt', 0, -0.024);
  // Kerbs, between the mouths of the side roads; the line down the middle; the zebra crossings.
  const marks = pile(), kerb = paint(0xb8b2a6, 0.9), white = paint(0xf2f0e6, 0.8);
  const kerbX = (x0, x1, z) => marks.box(x1 - x0, 0.08, 0.16, (x0 + x1) / 2, 0, z, kerb), kerbZ = (z0, z1, x) => marks.box(0.16, 0.08, z1 - z0, x, 0, (z0 + z1) / 2, kerb);
  for (const [i, z] of ROWS.entries()) for (const s of [-1, 1]) {
    if ((i === 0 && s < 0) || (i === ROWS.length - 1 && s > 0)) kerbX(L - H, R + H, z + s * H);
    else for (let c = 1; c < COLS.length; c++) kerbX(COLS[c - 1] + H, COLS[c] - H, z + s * H);
    if (i === MAIN) kerbX(-far, L - H, z + s * H), kerbX(R + H, far, z + s * H);
  }
  for (const [i, x] of COLS.entries()) for (const s of [-1, 1]) for (let k = 1; k < ROWS.length; k++) {
    const edge = (i === 0 && s < 0) || (i === COLS.length - 1 && s > 0);
    kerbZ(ROWS[k - 1] + (edge && k === 1 ? -H : H), ROWS[k] + (edge && k === ROWS.length - 1 ? H : -H), x + s * H);
  }
  const clear = (x, z) => !CROSSINGS.some((c) => Math.abs(x - c.x) < c.w / 2 + 1 && Math.abs(z - c.z) < c.d / 2 + 1);
  for (const [i, z] of ROWS.entries()) for (let x = i === MAIN ? -far : L + 9; x <= (i === MAIN ? far : R - 9); x += 3) if (clear(x, z) && COLS.every((c) => Math.abs(x - c) > 8)) marks.box(1.5, 0.004, 0.13, x, -0.014, z, white);
  for (const x of COLS) for (let z = N + 9; z <= S - 9; z += 3) if (Math.abs(z - M) > 8) marks.box(0.13, 0.004, 1.5, x, -0.014, z, white);
  for (const c of CROSSINGS) for (let k = -4; k <= 4; k++) c.across === 'z' ? marks.box(c.w, 0.004, 0.48, c.x, -0.013, c.z + k * 0.94, white) : marks.box(0.48, 0.004, c.d, c.x + k * 0.94, -0.013, c.z, white);
  marks.into(group, false);

  // ---- the buildings ----
  const front = (z) => z - FRONT, shown = [];
  for (const [model, x, z, id] of BUILDINGS) {
    P.push([src(`city/${model}`), x, front(z) - 3.8, 0, null, id ? { act: 'door', label: t(`place.${id}`), offers: `town_${id}`, to: id, gap: 0.4 } : null]);
    if (id) Object.assign(ENTRANCES[id], { x, z: front(z) });
  }
  // The backs: gardens nobody walks through, from one side road to the other. The green, right of the middle, is open.
  const inner = [[COLS[0] + FRONT, COLS[1] - FRONT], [COLS[1] + FRONT, COLS[2] - FRONT]];
  for (const [x0, x1] of inner) block(x0, N + FRONT + 0.1, x1, front(M) + 0.05), block(x0, S - FRONT - 9.4, x1, front(S) + 0.05);
  block(-w / 2, -d / 2, w / 2, front(N) + 0.05), block(-w / 2, S + FRONT + 0.45, w / 2, d / 2);
  for (const s of [-1, 1]) {
    const x = s * (R + FRONT + 0.1);
    block(x, front(N), s * w, front(M) + 0.05), block(x, M + FRONT + 0.1, s * w, S + FRONT + 1);
    block(x, front(N) - 2, s * w, front(N) + 14);
  }
  // Past the shops' and your own street's signposts nobody walks: the way on is through them.
  for (const s of [-1, 1]) block(s * 53, front(M), s * w, M + FRONT + 1);

  // ---- hedges, trees, lamps, benches ----
  const hedges = [], hedge = (x0, z0, x1, z1) => hedges.push([x0, z0, x1, z1]);
  const tree = (x, z, tall = 6, pine = false) => P.push([src(pine ? 'PineTree_1' : ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4'][Math.floor(r() * 4)]), x, z, r() * 6, tall + r()]);
  const inset = 0.7;
  for (const [x0, x1] of inner) {
    hedge(x0 + inset, N + FRONT + inset, x1 - inset, N + FRONT + inset);
    for (const x of [x0 + inset, x1 - inset]) hedge(x, N + FRONT + 2, x, front(M) - 1);
    for (const x of [x0 + inset, x1 - inset]) hedge(x, S - FRONT - 8.6, x, front(S) - 0.8);
    hedge(x0 + 2, S - FRONT - 8.7, x1 - 2, S - FRONT - 8.7);
    for (let k = 0; k < 4; k++) tree(x0 + 4 + k * 5.4 + r() * 2, N + FRONT + 4.5 + r() * 3.5, 5);
  }
  for (const s of [-1, 1]) {
    const x = s * (R + FRONT + inset);
    hedge(x, front(N) + 1.5, x, front(M) - 1), hedge(x, M + FRONT + inset, x, S + FRONT);
    hedge(x, M + FRONT + inset, s * 60, M + FRONT + inset);
    for (let z = N + 3; z < S + 6; z += 7.5) if (z < front(M) - 9 || z > M + FRONT + 4) tree(x + s * (3.5 + r() * 3), z + r() * 2, 6);
    for (let k = 0; k < 4; k++) tree(s * (58 + k * 8), M + FRONT + 5 + r() * 3, 7);
  }
  for (let x = -50; x <= 52; x += 10) tree(x + r() * 2, S + FRONT + 6 + r() * 3, 7, r() < 0.25), tree(x + r() * 2, front(N) - 13 - r() * 3, 9, r() < 0.4);
  hedge(L - FRONT, S + FRONT + 0.9, R + FRONT, S + FRONT + 0.9);
  // More houses on along High Street, both ways, into the distance (only looked at).
  for (const [model, x] of [['Block_4', -61], ['House_1', -71], ['Block_6', -81], ['Block_5', 65.5], ['House_1', 78], ['Block_4', 88]]) P.push([src(`city/${model}`), x, front(M) - 3.8, 0, null]);
  // Gaps between the houses: a tree in each.
  for (const [x, z] of [[-19.4, S], [-5.6, N], [18.3, S]]) tree(x, front(z) - 3, 5);

  const lamps = [];
  for (const [i, z] of ROWS.entries()) for (const x of i === MAIN ? [-46, -29, -9.5, 9.5, 20, 29.5, 46] : [-28, -10, 10, 28]) lamps.push([x, z + (x % 2 ? -1 : 1) * (H + 0.45), x % 2 ? 0 : Math.PI]);
  for (const x of COLS) for (const z of [-24, -12, 12, 24]) lamps.push([x + (z % 24 ? H + 0.45 : -H - 0.45), z, z % 24 ? -Q : Q]);
  for (const [x, z, turn] of lamps) P.push([src('Streetlight_Single'), x, z, turn, 3.8, { trim: 0.2 }]);
  lampGlow(group, lamps.map(([x, z, turn]) => [x + Math.sin(turn) * 0.5, 3.45, z + Math.cos(turn) * 0.5]));

  // The green: benches round a big tree, a path across it.
  const [g0, g1] = inner[1], gz = M + FRONT + 6.5, gx = (g0 + g1) / 2;
  group.add(ground('gravel', g1 - g0, 1.8, gx, gz, -0.03));
  group.add(ground('gravel', 1.8, 13, gx, M + FRONT + 6.5, -0.032));
  tree(gx - 4.5, gz + 3.4, 6.5), tree(gx + 8, gz - 3.4, 5.5), tree(gx + 9.5, gz + 4, 6), tree(gx - 9.5, gz - 3, 5.5);
  for (const [x, z, turn] of [[gx - 6.5, gz - 1.5, 0], [gx + 5, gz - 1.5, 0], [gx + 4, gz + 1.5, 2 * Q]]) P.push([kit.BENCH, x, z, turn, 0.88, { act: 'sit', label: 'Sit on the bench', offers: 'bench' }]);
  for (const [x, z] of [[-33, M + H + 0.9], [9, N + H + 0.9], [-9, S - H - 0.9]]) P.push([kit.BENCH, x, z, z > 0 && z < 10 ? 2 * Q : z < 0 ? 2 * Q : 0, 0.88, { act: 'sit', label: 'Sit on the bench', offers: 'bench' }]);
  for (const x of [-30.4, -18.4, -15.9, -8.9]) P.push([kit.MADE.FLOWER_POT, x, front(M) + 0.35, x, 0.6]);
  for (const [k, [x, z]] of [[-34.5, -5.6], [21, -5.6], [-5.5, 14], [30, 30.3], [-14, -41.8]].entries()) P.push([kit.PUDDLE, x, z, k * 1.3, { width: 1.3 + (k % 3) * 0.2 }, kit.PUDDLE_USE, -0.004]);

  // ---- the ways in ----
  P.push([fingerpost(kit, 0x2f6b4f), ENTRANCES.home.x, ENTRANCES.home.z, Math.PI, 2.6, { act: 'door', label: 'Home', offers: 'town_home', to: 'home', gap: -1.0 }]);
  P.push([fingerpost(kit, 0x24508a), ENTRANCES.shops.x, ENTRANCES.shops.z, 0, 2.6, { act: 'door', label: 'Shops', offers: 'town_shops', to: 'shops', gap: 0.6 }]);
  P.push([parkGate(kit), ENTRANCES.park.x, ENTRANCES.park.z + 0.56, 0, 3.85, { act: 'door', label: 'Park', offers: 'town_park', to: 'park', walkable: true }]);
  // The park's railings, and what shows over them.
  const [p0, p1] = inner[0], rail = pile(), iron = paint(0x23402f, 0.5), pz = ENTRANCES.park.z;
  const fence = (x0, x1) => {
    for (let x = x0; x <= x1 + 0.01; x += 0.2) rail.box(0.025, 1.25, 0.025, x, 0.68, pz, iron);
    for (const y of [0.2, 1.2]) rail.box(x1 - x0, 0.05, 0.05, (x0 + x1) / 2, y, pz, iron);
  };
  fence(p0, ENTRANCES.park.x - 1.9), fence(ENTRANCES.park.x + 1.9, p1);
  rail.into(group);
  block(p0, pz - 0.1, ENTRANCES.park.x - 1.3, front(S)), block(ENTRANCES.park.x + 1.3, pz - 0.1, p1, front(S)), block(p0, pz + 1.9, p1, front(S));
  group.add(ground('gravel', 2.4, 13, ENTRANCES.park.x, pz + 5.6, -0.03));
  for (const [x, z, h] of [[-28.5, 3, 5.5], [-24.5, 7.5, 6], [-14, 3.4, 5.5], [-9.6, 7, 6.5], [-29, 10.5, 6], [-13, 10.8, 5]]) tree(x, pz + z, h);
  for (const x of [-22.5, -15.6]) hedge(x, pz + 1.4, x, pz + 10);
  for (const x of [p0 + inset, p1 - inset]) hedge(x, pz + 1.2, x, S - FRONT - 9);

  // ---- parked cars, and room left for the household's ----
  const fleet = carFleet(20), parked = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const kept = Object.values(ENTRANCES).filter((e) => e.kerb).map((e) => kerbSpot(along(e.kerb[0], e.kerb[1]), e.kerb[2]));
  const kinds = ['hatch', 'estate', 'hatch', 'camper', 'estate'], colours = Object.values(CAR_COLOURS);
  for (const [a, b, at] of [['11', '21', 14], ['11', '21', 25], ['21', '11', 13], ['00', '10', 27], ['20', '10', 14], ['10', '00', 20], ['02', '12', 15], ['12', '22', 22], ['22', '12', 14], ['12', '02', 24], ['00', '01', 18], ['21', '20', 16], ['11', '12', 20], ['22', '21', 17], ['10', '11', 14]]) {
    const s = kerbSpot(along(a, b), at, [...kept, ...parked]);
    if (!s) continue;
    const kind = kinds[parked.length % kinds.length], i = fleet.add(kind);
    fleet.put(kind, i, m.compose(new THREE.Vector3(s.x, 0, s.z), q.setFromAxisAngle(UP, s.turn), one), colours[Math.floor(r() * colours.length)], 0);
    parked.push({ x: s.x, z: s.z, turn: s.turn, kind });
    const lx = Math.abs(Math.sin(s.turn)) > 0.5;
    block(s.x - (lx ? 2.5 : 1), s.z - (lx ? 1 : 2.5), s.x + (lx ? 2.5 : 1), s.z + (lx ? 1 : 2.5));
  }
  group.add(fleet.group);

  group.add(hedgeStrips(hedges));
  const items = await furnish(group, P);
  items.push(...solid);
  // The buildings' flat roofs lie on their slates: drawn a little nearer, so the two don't flicker.
  group.traverse((o) => { if (o.isInstancedMesh && o.material.name === 'Roof') Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }); });
  // Awnings and name boards on the fronts you can go in at, the name boards over the ways in (a click on one is a click
  // on its door), and the streets' names on the corners. A building taken out of the camera's way takes its own with it.
  const hits = [], dressed = [];
  const doors = Object.fromEntries(items.filter((i) => i.use?.to).map((i) => [i.use.to, i]));
  if (DOM) for (const [id, it] of Object.entries(doors)) {
    const e = ENTRANCES[id], own = new THREE.Group(), c = SIGNS[id];
    if (c) {
      const p = pile(), wide = it.half.x * 2 - 0.9, z = e.z + 0.32;
      if (id !== 'office' && id !== 'vet') {
        const n = Math.round(wide / 0.45), sw = wide / n;
        for (let k = 0; k < n; k++) {
          const mm = k % 2 ? paint(0xf4f1ea) : paint(c[1]), x = e.x - wide / 2 + sw * (k + 0.5);
          p.box(sw, 0.04, 1.2, x, 2.62, z + 0.5, mm, 0.3), p.box(sw, 0.2, 0.03, x, 2.34, z + 1.07, mm);
        }
      }
      const name = words(t(`place.${id}`), Math.min(wide, 4.6), 0.55, `#${new THREE.Color(c[0]).getHexString()}`);
      name.position.set(e.x, 3.12, z + 0.05), p.box(Math.min(wide, 4.6) + 0.1, 0.65, 0.06, e.x, 3.12, z, paint(0xf4f1ea));
      own.add(name), p.into(own);
      group.add(own), dressed.push([it, own]);
    }
    const label = streetLabel();
    label.sprite.position.set(e.x, c ? 4.6 : id === 'park' ? 4.6 : 3.4, e.z + (c ? 1.4 : 0));
    label.sprite.scale.multiplyScalar(0.9);
    label.sprite.userData.item = it;
    group.add(label.sprite), hits.push(label.sprite);
    it.label = label;
  }
  if (DOM) {
    const plate = (text, x, z, turn) => {
      const s = words(text, 1.7, 0.34, '#f4f1ea', '#22303a'), p = pile();
      p.box(1.78, 0.42, 0.04, 0, 0.95, -0.03, paint(0x22303a, 0.6)), p.box(0.07, 0.95, 0.07, -0.7, 0.47, -0.04, paint(0x22303a)), p.box(0.07, 0.95, 0.07, 0.7, 0.47, -0.04, paint(0x22303a));
      const g = new THREE.Group();
      s.position.y = 0.95, g.add(s), p.into(g), g.position.set(x, 0, z), (g.rotation.y = turn), group.add(g);
      // (Round 24: walked round.)
      const lx = Math.abs(Math.cos(turn)) > 0.5, hx = lx ? 0.9 : 0.06, hz = lx ? 0.06 : 0.9;
      items.push({ name: 'solid', footprint: new THREE.Box3(new THREE.Vector3(x - hx, 0, z - hz), new THREE.Vector3(x + hx, 1.2, z + hz)) });
    };
    for (const [i, z] of ROWS.entries()) plate(townName('row', i), COLS[0] + FRONT + 3.3, z - H - PV + 0.15, 0), plate(townName('row', i), COLS[1] + FRONT + 1.2, z - H - PV + 0.15, 0);
    for (const [i, x] of COLS.entries()) plate(townName('col', i), x + (i === 2 ? -1 : 1) * (H + PV - 0.1), N + FRONT + 4, i === 2 ? -Q : Q), plate(townName('col', i), x + (i === 2 ? -1 : 1) * (H + PV - 0.1), M + FRONT + 4, i === 2 ? -Q : Q);
  }
  const buildings = items.filter((i) => /^(Block|House)_/.test(i.name ?? '') && i.instances);
  for (const b of buildings) b.block = true;
  // Someone stands in front of the door, on the pavement (a building's own middle is not its door: that is 1.2 m to one side).
  for (const [id, it] of Object.entries(doors)) if (SIGNS[id]) it.spot.set(ENTRANCES[id].x + (id === 'bakery' ? -1.2 : 1.2), 0, ENTRANCES[id].z + 1.15);
  if (doors.park) doors.park.spot.set(ENTRANCES.park.x, 0, ENTRANCES.park.z - 1.0), (doors.park.facing = 0);
  return {
    w, d, walls: [], items, cell: 0.5, starts: [], shadow: 16, strolls: true, footing,
    fade: [...items.filter((i) => /Tree|Pine/.test(i.name ?? '') && i.instances), ...buildings],
    town: { doors, hits, parked, solid, tick: () => dressed.forEach(([it, g]) => (g.visible = !it.faded)) },
    view: { target: [0, 1, 0], camera: [4.5, 15, 17.5], max: 46, fog: [60, 150] }
  };
}
// (For the checks: that nothing stands in the road.)
export const inRoad = (items) => items.filter((i) => i.footprint && i.name !== 'solid' && !i.use?.walkable && onRoad((i.footprint.min.x + i.footprint.max.x) / 2, (i.footprint.min.z + i.footprint.max.z) / 2, -0.2));
export { NODES, WIDE };
