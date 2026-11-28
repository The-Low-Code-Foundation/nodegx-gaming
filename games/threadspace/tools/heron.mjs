// Builds the Heron's layout, the files in ships/heron/ that its index.json names. The Heron is an escort frigate: a
// slim armoured spine with two pairs of crew pods on telescoping arms round its middle. The pairs spin opposite ways
// (one spinning thing is a gyroscope that fights every turn: design/SHIP-DESIGN.md), so her crew sleep, eat and see the
// doctor at about a third of a g while she keeps station for weeks. To moor (ships/carrier/mounts.json `moorings`) the
// arms run in and the pods stop, lying flat either side of her neck. Approved from the frigate mock-ups (27 November
// 2026); class name a working one, as the cutter's.
//
//   node tools/heron.mjs            # from this folder; writes the layout and prints its checks
//   node tools/heron.mjs --check    # checks only, writes nothing
//
// Written out like the cutter and the Shrike (tools/cutter.mjs, tools/shrike.mjs; shared parts in
// tools/frigate-kit.mjs). Frame: metres, x starboard, y up, -z the bow. Her axis is x = 0, y = 0; the hull runs from
// z = -38 (bow) to z = +37 (the drive's bulkhead). One weightless deck (floor y = -1.5) the length of her: the forward
// block (bridge, captain, airlock), the neck under the spinning collars (the pod lifts), the after block (workshop,
// wardroom, engineering). The pods are `pods` (below), not compartments: their rooms turn with their collar, and
// each is a room you walk in (src/carrier/pods.mjs), down a lift from the spine passage while they are out and turning.
//
// Mass: 3,100 t loaded, 850 t of it reaction mass. Thrust: one 15 MN drive, 4.8 m/s² loaded.

import { r1, loadShip, doorsOnto, envelopeOf, checks, summary, writeShip, indexFor } from './frigate-kit.mjs';

const cutter = await loadShip('cutter');

const MASS = 3.1e6, PROP = 0.85e6;
const Z0 = -38, Z1 = 37;
const FLOOR = -1.5, ROOM_H = 3;
const floors = { 1: FLOOR };

// ---- the hull ----
// The forward block, the neck the collars turn round, the after block, the drive.
const hull = {
  main: [
    { z: Z0, w: 3.5, h: 3, y: 0 },
    { z: -34.5, w: 8, h: 6.5, y: 0 },
    { z: -30, w: 11, h: 9, y: 0 },
    { z: -12, w: 11, h: 9, y: 0 },
    { z: -9, w: 5.6, h: 5.6, y: 0 },
    { z: 9, w: 5.6, h: 5.6, y: 0 },
    { z: 12, w: 12, h: 10, y: 0 },
    { z: 31, w: 12.5, h: 10.5, y: 0 },
    { z: 35.5, w: 9, h: 8, y: 0 },
    { z: Z1, w: 7, h: 6, y: 0 },
  ],
};
const skinY = (z) => { const s = hull.main, i = Math.max(0, s.findIndex((q) => q.z >= z) - 1), a = s[i], b = s[i + 1], t = (z - a.z) / (b.z - a.z); return r1((a.h + (b.h - a.h) * t) / 2); };

// ---- the deck ----
const decks = [{ id: 1, name: 'Main deck', floor: FLOOR }];
const comps = [];
const W = (id, name, system, x, z, more = {}) => comps.push({ id, name, deck: 1, access: 'walk', system, x, z, float: true, ...more });
const X = (id, name, system, x, y, z, more = {}) => comps.push({ id, name, access: 'sealed', system, x, y, z, ...more });

// Forward block: the bridge in the bow (the carrier's bridge set, sets/bridge.mjs, laid out from the helm), then the
// captain's cabin to port and her airlock and damage control locker to starboard.
W('bridge', 'Bridge', 'bridge', [-4.8, 4.8], [-30, -19], { windows: [{ side: 'n', from: -3.4, to: 3.4, sill: 1.0, head: 2.4 }] });
// Under each collar the passage opens out (`gaps` in both walls, `ceilGaps` in its deckhead) into the collar's well:
// the floor runs on through as a catwalk, and round it the collar's inner race turns, with the pods' lift hatches in it
// (`pods.well`, src/carrier/pods.mjs). Richard (28 November 2026): see the turning part, catch a handhold as it comes
// round, and ride it to a lift; no hatch in the deckhead.
const WELLS = [[-7.2, -1.8], [1.8, 7.2]];
W('passage', 'Spine passage', 'corridor', [-1, 1], [-19, 25], { gaps: WELLS.flatMap(([a, b]) => [{ side: 'w', from: a, to: b }, { side: 'e', from: a, to: b }]), ceilGaps: WELLS });
W('captain', "Captain's cabin", 'quarters', [-5.2, -1], [-19, -12], { fit: 'office' });
W('airlock', 'Airlock', 'corridor', [1, 5.2], [-19, -15.4], { airlock: true });
W('ops-locker', 'Damage control locker', 'damage', [1, 5.2], [-15.4, -12], { fit: 'lockers' });
X('tubes', 'Torpedo tubes', 'magazine', [-2, 2], [-1.2, 1.2], [-33.6, -30.2]);
X('sensor-nose', 'Forward sensors', 'sensors', [-1.2, 1.2], [-1, 1], [-37, -34]);
X('magazine-fwd', 'Torpedo and point defence stores', 'magazine', [-3.4, 3.4], [-4.1, FLOOR - 0.1], [-29, -13]);
X('pdc-mag', 'Point defence magazine', 'pdc', [-3.4, 3.4], [FLOOR + ROOM_H + 0.1, 4.1], [-18, -13]);
X('sensor-room', 'Sensor processing', 'sensors', [-3.4, 3.4], [FLOOR + ROOM_H + 0.1, 4.1], [-29, -18.2]);
// The neck: the passage runs on under the collars; over it the spin bearings and the pods' lift machinery.
X('bearings', 'Spin bearings and pod lifts', 'aux', [-1.6, 1.6], [FLOOR + ROOM_H + 0.1, 2.3], [-8, 8]);
// After block: the workshop and stores to port, the wardroom (where the watch on duty eats) to starboard; over and
// under the passage the turrets' barbettes and magazines, the life support and the tanks; engineering control aft,
// its window onto the reactor.
W('workshop', 'Workshop', 'repair', [-5.4, -1], [12, 19], { fit: 'workshop' });
W('stores', 'Stores', 'stores', [-5.4, -1], [19, 25], { fit: 'shelves' });
W('wardroom', 'Wardroom', 'mess', [1, 5.4], [12, 19], { fit: 'tables' });
X('switchgear', 'Switchgear', 'power', [1, 5.4], [FLOOR, FLOOR + ROOM_H], [19, 25]);
const UPPER = [FLOOR + ROOM_H + 0.1, 4.4], LOWER = [-4.4, FLOOR - 0.1];
X('life-support', 'Life support', 'life-support', [-3, 3], UPPER, [12.4, 16.8]);
X('tank-keel', 'Keel tank', 'tanks', [-3.5, 3.5], LOWER, [12.4, 16.8]);
X('heatsink', 'Heat sinks', 'heat', [3.1, 4.6], [UPPER[0], 3.6], [12.4, 16.8]);
X('barbette-dorsal', 'Dorsal turret barbette', 'turret', [-1.6, 1.6], [UPPER[0], 4.6], [17, 23]);
X('barbette-ventral', 'Ventral turret barbette', 'turret', [-1.6, 1.6], [-4.6, LOWER[1]], [17, 23]);
X('magazine-dorsal', 'Dorsal turret magazine', 'magazine', [-1.6, 1.6], UPPER, [23.2, 26]);
X('magazine-ventral', 'Ventral turret magazine', 'magazine', [-1.6, 1.6], LOWER, [23.2, 26]);
X('tank-upper-port', 'Reaction mass tank, upper port', 'tanks', [-4, -1.8], [UPPER[0], 3.8], [17, 26]);
X('tank-upper-stbd', 'Reaction mass tank, upper starboard', 'tanks', [1.8, 4], [UPPER[0], 3.8], [17, 26]);
X('tank-lower-port', 'Reaction mass tank, lower port', 'tanks', [-4, -1.8], [-3.8, LOWER[1]], [17, 26]);
X('tank-lower-stbd', 'Reaction mass tank, lower starboard', 'tanks', [1.8, 4], [-3.8, LOWER[1]], [17, 26]);
X('drone-rack', 'Repair drone rack', 'repair', [-1.6, 1.6], [-4.4, LOWER[1]], [26.2, 28.8]);
W('eng-control', 'Engineering control', 'engineering', [-5, 5], [25, 29], { windows: [{ side: 's', from: -3, to: 3, sill: 1.0, head: 2.3 }] });
X('reactor', 'Fusion reactor', 'reactor', [-4, 4], [-3.8, 3.8], [29.2, 33]);
X('drive', 'Main drive machinery', 'drive', [-2.6, 2.6], [-2.4, 2.4], [33.2, 36.6]);

const doors = doorsOnto(comps, ['passage']);
const dock = {
  about: 'Her docking and boarding port: the outer door of `room` (the airlock), in its `side` wall (e: starboard), centred at `at` [x, y, z] in the ship\'s frame (y is the middle of the door), `w` wide and `h` high, facing `out`. The skin there is at x = `skin`.',
  room: 'airlock', side: 'e', at: [5.2, FLOOR + 1.05, -17.2], w: 1.2, h: 2.1, out: [1, 0, 0], skin: 5.5,
};

// ---- the pods ----
// Two collars round the neck, turning opposite ways at `rpm`; each carries a balanced pair of pods (k = 0 below her, as a
// drum's segment 0 is, k = 1 above) on telescoping arms. Out, a pod's floor is `floorR` from her axis: 0.35 g at 4 rpm.
// In (moored, or stopped to turn hard), the arms run in to `stowedR` and the pods lie flat either side of the neck.
const rpm = 4, omega = (rpm * 2 * Math.PI) / 60;
const POD = { w: 7, h: 3.4, len: 5.4 }; // across (round the spin), floor to roof (along the arm), along her
const pods = {
  about: 'Her crew pods (tools/heron.mjs). Each collar (`collars`: its `z` range round the neck, `dir` the way it turns about +z) carries a balanced pair of pods on telescoping arms, k = 0 and k = 1 half a turn apart (k = 0 straight down at rest). `pod` is a pod\'s size: `w` across (round the spin), `h` floor to roof (along the arm), `len` along her. Out, a pod\'s middle is `deployedR` from her axis and its floor `floorR` (g there `g` m/s² at `rpm`); in, its middle is `stowedR` and it lies along x (the collar stopped at 0 or half a turn). `rooms` are what is in each pod (`collar`, `k`): each a room you walk in, turning with its pod (src/carrier/pods.mjs). `lifts` are where the pods\' lifts meet the spine passage. `well`: under each collar the passage opens into its well (z ranges `z`, one per collar), where the collar\'s inner race turns round the catwalk at radius `r`, `rungs` handholds a row round it and each pod\'s lift hatch (`hatch`: across, along) where its arm leaves.',
  collarR: 4.2,
  collars: [{ id: 'fore', z: [-7.5, -1.5], dir: 1 }, { id: 'aft', z: [1.5, 7.5], dir: -1 }],
  pod: POD,
  deployedR: 18, stowedR: r1(4.4 + POD.h / 2), floorR: r1(18 + POD.h / 2), rpm, g: r1(omega * omega * (18 + POD.h / 2)),
  rooms: [
    { id: 'pod-quarters-port', name: 'Quarters, port watch', collar: 'fore', k: 0, use: 'berths', bunks: 6 },
    { id: 'pod-mess', name: 'Galley and mess', collar: 'fore', k: 1, use: 'mess' },
    { id: 'pod-quarters-stbd', name: 'Quarters, starboard watch', collar: 'aft', k: 0, use: 'berths', bunks: 6 },
    { id: 'pod-sickbay', name: 'Sickbay and gym', collar: 'aft', k: 1, use: 'medical' },
  ],
  lifts: [{ collar: 'fore', at: [0, -4.5] }, { collar: 'aft', at: [0, 4.5] }],
  well: { r: 2.6, z: WELLS, hatch: [1.3, 1.5], rungs: 24 },
};

// ---- thrusters ----
const thrusters = {
  main: [{ at: [0, 0, Z1], r: 2.7, force: 15e6 }],
  rcsForce: 550e3,
  rcsScale: 0.8,
  rcs: [[-1, 1], [1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy]) => [{ at: [sx * 5.0, sy * 3.2, -22] }, { at: [sx * 5.6, sy * 3.8, 28] }]),
};

// ---- mounts ----
const mounts = [
  { id: 'turret-dorsal', kind: 'turret', at: [0, skinY(20), 20], up: [0, 1, 0], scale: 0.24 },
  { id: 'turret-ventral', kind: 'turret', at: [0, -skinY(20), 20], up: [0, -1, 0], scale: 0.24 },
  { id: 'pdc-chin', kind: 'pdc', gun: 'close', at: [0, -skinY(-31), -31], up: [0, -1, 0], magazine: 'pdc-mag', scale: 0.3 },
  { id: 'pdc-aft', kind: 'pdc', gun: 'close', at: [0, skinY(32.5), 32.5], up: [0, 1, 0], magazine: 'pdc-mag', scale: 0.3 },
  { id: 'radiator-port', kind: 'radiator', x: [-12.9, -6.4], y: 0.4, z: [13, 27], fold: true },
  { id: 'radiator-stbd', kind: 'radiator', x: [6.4, 12.9], y: 0.4, z: [13, 27], fold: true },
];

// ---- weapons: the cutter's, scaled up ----
const weapons = structuredClone(cutter.weapons);
weapons.about = 'The Heron\'s guns, from the cutter\'s `weapons` (ships/cutter/weapons.json) scaled by tools/heron.mjs: two twin turrets, dorsal and ventral (`turrets`, `gun`), two close-in point defence guns (`pdc`), two forward torpedo tubes (`tubes`, `torpedo`), flares (`flares.ship`), the raider that comes for her (`raider`), the gunnery target (`target`) and brace for impact (`brace`).';
weapons.turrets = [
  { mount: 'turret-dorsal', name: 'Dorsal turret', barbette: 'barbette-dorsal', magazine: 'magazine-dorsal', from: { deck: 1, at: [0, 20], yaw: 1.5708, label: 'Up into the dorsal turret' } },
  { mount: 'turret-ventral', name: 'Ventral turret', barbette: 'barbette-ventral', magazine: 'magazine-ventral', from: { deck: 1, at: [0, 21.6], yaw: 1.5708, label: 'Down into the ventral turret' } },
];
weapons.gun = { ...weapons.gun, barrels: 2, shellMass: 20, rack: 24, stock: 360, calibreNote: '6 m barrels, a twin mount.' };
weapons.pdc = { ...weapons.pdc, stock: 2400 };
weapons.tubes = { ...weapons.tubes, magazine: 'tubes', stock: 6, salvo: 2, at: [[-1, 0, -34.4], [1, 0, -34.4]], dir: [0, 0, -1] };
weapons.torpedo = { ...weapons.torpedo, pen: [10, 18] };
weapons.raider = { ...weapons.raider, hull: 240 };
weapons.flares = { ...weapons.flares, ship: { ...weapons.flares.ship, count: 48 } };

// ---- integrity ----
const integrity = structuredClone(cutter.integrity);
integrity.shell = { ...integrity.shell, pen: [3, 11] };
integrity.armour = { stop: 0.25, pen: 2.2 };
integrity.drones = { ...integrity.drones, from: 'drone-rack', count: 3 };
integrity.mend = { ...integrity.mend, at: {} };

// ---- the plant ----
const plant = structuredClone(cutter.plant);
plant.propellant = { ...plant.propellant, mass: PROP, tanks: ['tank-keel', 'tank-upper-port', 'tank-upper-stbd', 'tank-lower-port', 'tank-lower-stbd'] };
plant.heat = { ...plant.heat, deploy: 9 };

// ---- damage control ----
const damage = structuredClone(cutter.damage);
damage.switchboards = ['eng-control'];
for (const k of ['patch', 'toolkit', 'suit']) damage.kits[k].rooms = ['ops-locker'];
damage.kinds.fire.rooms = ['wardroom', 'workshop', 'eng-control', 'bridge', 'captain'];
damage.kinds.electrical.rooms = ['eng-control', 'bridge', 'workshop'];
damage.kinds.leak.rooms = ['passage', 'eng-control'];

// ---- crew ----
// Fourteen: on watch in the spine (below), the rest in the pods.
const helm = { room: 'bridge', at: [0, -27.3], eye: [0, FLOOR + 1.3, -27.45] };
const couches = { pilot: [0, -27.3], gunner: [4, -25.3], commander: [-4, -25.3] };
const st = (room, at, yaw, pose, dept, post) => ({ room, at, yaw, pose, dept, post, watch: 'on' });
const stations = [
  st('bridge', [0, -21], 0, 'sitChair', 'command', 'Captain'),
  st('bridge', couches.gunner, 0, 'sitChair', 'crew', 'Gunner'),
  st('bridge', couches.commander, 0, 'sitChair', 'command', 'Navigator'),
  st('eng-control', [0, 27.1], 3.14159, 'workTable', 'engineering', 'Engineer'),
  st('workshop', [-3.2, 15.5], 1.5708, 'workTable', 'engineering', 'Bosun'),
  st('wardroom', [3.2, 15.5], -1.5708, 'workTable', 'crew', 'Steward'),
  st('ops-locker', [3.1, -13.6], -1.5708, 'workTable', 'flight', 'Fighter pilot'),
];
const routes = { about: cutter.routes.about, lines: [{ name: 'Bridge', to: 'bridge', color: '#58b0ff' }, { name: 'Engineering', to: 'eng-control', color: '#ff9a30' }, { name: 'Airlock', to: 'airlock', color: '#e8d84a' }] };

// Her fighter (design/PLAYABLE.md, "The frigates' fighters"): one of the carrier's own fighters, clamped radiators
// spread in a shallow bay under her belly, her canopy up in it. `at` is the fighter's origin in this ship's frame (her
// canopy's top `gap` under the bay's roof), `clamps` where the two arms come down onto her back, `drop` how far she
// falls clear on her jets before her drive lights, `hatch` the floor hatch over her canopy (deck, [x, z]) that takes
// her pilot down into her (main.mjs, the frigate's page). Her pilot is the post "Fighter pilot", on repairs until she flies.
const BAY = { roof: -3.9, gap: 0.15, z: -18 }, FTOP = 1.48; // the fighter's canopy top over her origin (fighter.glb)
const rider = { kind: 'fighter', number: 13, at: [0, r1(BAY.roof - BAY.gap - FTOP), BAY.z], yaw: 0, roof: BAY.roof, clamps: [BAY.z - 3.2, BAY.z + 2.6], drop: 16, hatch: { deck: 1, at: [0, -18.6] } };

const com = [0, 0, 6];
const L = {
  about: 'The Heron as data, built by tools/heron.mjs: an escort frigate that lies at a carrier\'s frigate mooring. Metres, the ship\'s frame (x starboard, y up, -z the bow). One weightless deck the length of her spine; her crew live in `pods`, spinning on arms round her neck. `envelope` is her outside with the radiators folded and the pods run in (what has to fit the mooring), `dock` her boarding port. The entries the carrier\'s layout also has mean what they mean there (CLAUDE.md, "What the layout holds").',
  blurb: "A prototype: the Heron, an escort frigate of 75 m that lies at the carrier's starboard mooring. One weightless deck down her spine, from the bridge to engineering, and her crew's quarters, mess and sick bay in four pods that run out on arms and spin round her neck for their weight. Two turrets, close-in guns and torpedo tubes. Take her helm, man a turret, and open the cutaway to see behind every wall.",
  name: 'Heron', class: 'frigate', version: 1, length: Z1 - Z0, mass: MASS, com,
  sections: [{ id: 'bow', type: 'bow', z: [Z0, -12], w: 11, h: 9, mass: 800e3 }, { id: 'neck', type: 'midships', z: [-12, 12], w: 5.6, h: 5.6, mass: 700e3 }, { id: 'stern', type: 'stern', z: [12, Z1], w: 12.5, h: 10.5, mass: 1600e3 }],
  decks, hull, compartments: comps, doors, ladders: [],
  helm, couches, dock, pods, rider, spawn: { deck: 1, at: [0, -10], yaw: 0 },
  thrusters, mounts,
  stations, routes, damage, weapons, integrity, plant,
};
// Run in: each pod lies along x, its outer face at stowedR + h/2, w/2 above and below the axis.
const out = pods.stowedR + POD.h / 2;
L.envelope = envelopeOf(L, [[-out, -POD.w / 2, -7.5], [out, POD.w / 2, 7.5]]);

const problems = checks(L, { floors, roomH: ROOM_H });
summary(L, Z0, Z1);
console.log(`Pods: two collars, a pair each, ${rpm} rpm opposite ways; floor ${pods.floorR} m out, ${pods.g} m/s² (${r1(pods.g / 9.81 * 100) / 100} g); run in to ${pods.stowedR} m`);
const index = indexFor('Heron', 'tools/heron.mjs writes them and this file. She has no career, watch bill or voices of her own (career.json, watches.json, voices.json are optional).', { ship: ['blurb', 'pods', 'rider'] });
await writeShip('heron', L, index, problems);
