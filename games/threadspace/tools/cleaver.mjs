// Builds the Cleaver's layout, the files in ships/cleaver/ that its index.json names. The Cleaver is the Kiln Compact's
// frigate (design/HOT-WORK.md): a 60 m salvage-guild hull built round one spinal mass driver that she aims by turning
// the whole ship. She is a prize (src/core/prize.mjs): boarded through her port lock, her six Wardens fight, her sixteen
// hands give up, and the boarders hold E at her wheelhouse helm to take her. Boarded, her page runs her as the ship you
// are aboard (carrier.html?ship=cleaver).
//
//   node tools/cleaver.mjs            # from this folder; writes the layout and prints its checks
//   node tools/cleaver.mjs --check    # checks only, writes nothing
//
// Written out like the raider (tools/raider.mjs) and the frigates (tools/shrike.mjs, with the shared parts in
// tools/frigate-kit.mjs). The parts that are not about where things are (the weapons' numbers, integrity, the plant,
// damage control) start from the cutter's and are changed where she differs, each with a line saying how.
//
// Frame: metres, x starboard, y up, -z the bow, as every ship here, and the same frame as her outside on the map
// (src/carrier/kiln-ships.mjs `cleaver()`): the keel loft from z -18 to +25 (13 m beam and 8.5 m high at its widest, z 0),
// the armour slabs over the bow (z -18 to -25), her bridge a box on her back (5 × 2.6 × 6 m at y 5.4, z -2), a close-in
// gun either side aft, the radiators folded on her flanks aft, the drive at z +25, and the mass driver along her axis,
// its muzzle out at z -38.8. Here the keel loft runs on forward under the armour (z -25.2) so her bow is closed, and its
// corners are chamfered less than the map's (`c` 0.2, the map's 0.32) so the deck's rooms reach her sides.
//
// One weightless deck (the boarding fight, src/carrier/boarding.mjs, is fought on one deck), floor at y 0.9, above the
// mass driver's bore. Under it, all sealed: the bore and its capacitor banks between y -1 and 0.8, the breech and the
// slug store aft of them, and below those the tanks, life support, water and the drone rack. The wheelhouse is the one
// tall room: it rises from the deck up into the bridge box (y 0.9 to 6.35), so her conn is on the same deck as her
// lock, a float up from the passage through it.
//
// Mass: 2,000 t loaded, 450 t of it reaction mass. Thrust: one 4.8 MN drive, 2.4 m/s² loaded (KILN.cleaver.accel).

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { splitLayout } from '../src/core/ship.mjs';
import { check } from './check.mjs';
import { r1, loadShip, inHull, doorsOnto, envelopeOf, checks, summary, indexFor, MOORING, here, CHECK_ONLY } from './frigate-kit.mjs';

const cutter = await loadShip('cutter');

const MASS = 2.0e6, PROP = 0.45e6;
const Z0 = -25.2, Z1 = 25;
const FLOOR = 0.9, ROOM_H = 2.7; // the deck: floor and the usual room height (aft, where she narrows, rooms are lower)
const floors = { 1: FLOOR };

// ---- the hull ----
// The keel loft as the map draws it (kiln-ships.mjs), carried on forward under the armour slabs. `island` is the bridge
// box on her back, lofted from inside the keel up to the box's top (y 6.7), so the code-lofted hull draws it too.
const C2 = 0.2;
const hull = {
  main: [
    { z: Z0, w: 8, h: 5, y: 0, c: C2 },
    { z: -22.7, w: 11, h: 7.5, y: 0, c: C2 },
    { z: -18, w: 12, h: 8, y: 0, c: C2 },
    { z: 0, w: 13, h: 8.5, y: 0, c: C2 },
    { z: 18, w: 10, h: 7, y: 0, c: C2 },
    { z: Z1, w: 8, h: 6, y: 0, c: C2 },
  ],
  // Its floor (y 3.35) is above the lock's deckhead, which it overlaps by 0.3 m aft: from inside the lock (which
  // draws her outside, being a lock) it is not seen.
  island: [
    { z: -5, w: 5, h: 3.35, y: 5.025, c: 0.05 },
    { z: 1, w: 5, h: 3.35, y: 5.025, c: 0.05 },
  ],
};

// ---- the deck ----
const decks = [{ id: 1, name: 'Main deck', floor: FLOOR }];
const comps = [];
const W = (id, name, system, x, z, more = {}) => comps.push({ id, name, deck: 1, access: 'walk', system, x, z, float: true, ...more });
const X = (id, name, system, x, y, z, more = {}) => comps.push({ id, name, access: 'sealed', system, x, y, z, ...more });

// Bow to stern. Forward, under the armour, the Wardens' post across her beam. Then a passage down the middle to the
// wheelhouse amidships, and on from it aft to engine control. Port: the hands' berths, the guild master's cabin (off the
// wheelhouse), the lock (her breach point and docking port) and the messdeck. Starboard: the Wardens' berths, the
// cookhouse, the signals room (off the wheelhouse), the cutting shop and the cutting store.
W('wardens-post', "Wardens' post", 'armoury', [-5, 5], [-16.4, -12], { fit: 'lockers' });
W('fore-passage', 'Forward passage', 'corridor', [-1, 1], [-12, -4.7]);
W('hands-berths', "Hands' berths", 'quarters', [-5.2, -1], [-12, -4.7], { fit: 'cabins' });
W('wardens-berths', "Wardens' berths", 'quarters', [1, 5.2], [-12, -8], { fit: 'cabins' });
W('cookhouse', 'Cookhouse', 'mess', [1, 5.2], [-8, -4.7], { fit: 'shelves' });
// The wheelhouse: her conn, up in the bridge box. Doors fore and aft onto the passages and to either side. No windows yet:
// a room with windows draws her outside (seats/walk.mjs `seesOut`), and the code-lofted hull's keel and island are
// closed lofts that would cut across this room (the keel's top at y 4.25, the island's floor), so they wait for a
// hull.glb with an open bridge box. Then: `windows` in the box's front (either side of the forward door's lintel, sill
// 4.0, head 5.1) and in its flanks (z -2.6 to 0.3, sill 3.5, head 5.0), as the map's model has them.
const WH = { x: [-2, 2], z: [-4.7, 0.7], h: 5.45 };
W('wheelhouse', 'Wheelhouse', 'bridge', WH.x, WH.z, { h: WH.h });
W('masters-cabin', "Guild master's cabin", 'quarters', [-5.5, -2], WH.z, { fit: 'office' });
W('signals', 'Signals room', 'sensors', [2, 5.5], WH.z, { fit: 'office' });
W('aft-passage', 'Aft passage', 'corridor', [-1, 1], [0.7, 9.6], { h: 2.6 });
// The lock: her breach point and docking port, the outer door in its port wall amidships. Lower than the rooms round it:
// her side curves in over it.
W('lock', 'Lock', 'corridor', [-5.5, -1], [0.7, 4.2], { airlock: true, h: 2.4 });
W('messdeck', 'Messdeck', 'mess', [-4.6, -1], [4.2, 9.6], { fit: 'tables', h: 2.6 });
W('workshop', 'Cutting shop', 'repair', [1, 5.1], [0.7, 5.4], { fit: 'workshop' });
W('cutting-store', 'Cutting store', 'stores', [1, 4.6], [5.4, 9.6], { fit: 'shelves', h: 2.6 });
W('engine-control', 'Engine control', 'engineering', [-4.4, 4.4], [9.6, 13], {
  h: 2.4, fit: 'machines',
  windows: [{ side: 's', from: -2.4, to: 2.4, sill: 0.9, head: 2.0 }],
});

// Under the deck. Between y -1 and 0.8: the mass driver's bore down her axis from the bow, its capacitor banks either side,
// and aft of them its breech and loader, the slug store and the switchgear. Below y -1.1: the tanks fore and aft, the
// drone rack, the point defence magazine, life support and water. Aft of engine control: the reactor (its heat sinks over
// it) and the drive.
const MID = [-1.0, 0.8], LOW = [-3.5, -1.1];
X('driver-bore', 'Mass driver bore', 'turret', [-0.9, 0.9], MID, [-24.5, 6.0]);
X('caps-port', 'Driver capacitor bank, port', 'power', [-5.2, -1.0], MID, [-16, 6.0]);
X('caps-stbd', 'Driver capacitor bank, starboard', 'power', [1.0, 5.2], MID, [-16, 6.0]);
X('breech', 'Mass driver breech and loader', 'turret', [-2.4, 2.4], MID, [6.2, 13]);
X('slug-store', 'Slug store', 'magazine', [-4.6, -2.6], MID, [6.2, 13]);
X('switchgear', 'Switchgear', 'power', [2.6, 4.6], MID, [6.2, 13]);
X('tank-fore', 'Reaction mass tank, forward', 'tanks', [-4.8, 4.8], LOW, [-16.4, -6.0]);
X('drone-rack', 'Salvage drone rack', 'repair', [-4.8, -0.2], LOW, [-5.8, -2.6]);
X('pdc-mag', 'Point defence magazine', 'pdc', [0.2, 4.8], LOW, [-5.8, -2.6]);
X('life-support', 'Life support', 'life-support', [-4.8, -0.2], LOW, [-2.4, 2.0]);
X('water', 'Water recovery', 'water', [0.2, 4.8], LOW, [-2.4, 2.0]);
X('tank-aft', 'Reaction mass tank, aft', 'tanks', [-4.4, 4.4], [-3.2, -1.1], [2.2, 13]);
X('reactor', 'Fusion reactor', 'reactor', [-3.8, 3.8], [-2.6, 2.6], [13.2, 19.2]);
X('heatsink', 'Heat sinks', 'heat', [-3.5, 3.5], [2.7, 3.05], [13.2, 19.2]);
X('drive', 'Main drive machinery', 'drive', [-2.8, 2.8], [-2, 2], [19.4, 24.6]);

const passages = ['fore-passage', 'aft-passage'];
const doors = [
  ...doorsOnto(comps, passages), // every side room onto its passage, and the wheelhouse, the post and engine control end on
  { between: ['wheelhouse', 'masters-cabin'], at: -3.7, w: 1.2 },
  { between: ['wheelhouse', 'signals'], at: -3.7, w: 1.2 },
];
const dock = {
  about: 'Her docking and boarding port (her breach point): the outer door of `room` (the lock), in its `side` wall (w: port), centred at `at` [x, y, z] in the ship\'s frame (y is the middle of the door), `w` wide and `h` high, facing `out`. The skin there is at x = `skin`.',
  room: 'lock', side: 'w', at: [-5.5, r1(FLOOR + 1.05), 2.45], w: 1.2, h: 2.1, out: [-1, 0, 0], skin: -6.3,
};

// ---- thrusters ----
const thrusters = {
  main: [{ at: [0, 0, Z1], r: 2.6, force: 4.8e6 }],
  rcsForce: 260e3,
  rcsScale: 0.6,
  rcs: [[-1, 1], [1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy]) => [{ at: [sx * 5.7, sy * 3.6, -14] }, { at: [sx * 4.8, sy * 3.2, 16] }]),
};

// ---- mounts ----
// No turret: her gun is the mass driver (`weapons.railgun`, along her keel). A close-in gun either side aft (the map's,
// brought in onto her skin), the radiators folded flat along her flanks aft.
const mounts = [
  { id: 'pdc-port', kind: 'pdc', gun: 'close', at: [-6.1, 2.6, 6], up: [-0.7071, 0.7071, 0], magazine: 'pdc-mag', scale: 0.35 },
  { id: 'pdc-stbd', kind: 'pdc', gun: 'close', at: [6.1, 2.6, 6], up: [0.7071, 0.7071, 0], magazine: 'pdc-mag', scale: 0.35 },
  { id: 'radiator-port', kind: 'radiator', x: [-10.8, -5.85], y: 0, z: [8.5, 19.5], fold: true },
  { id: 'radiator-stbd', kind: 'radiator', x: [5.85, 10.8], y: 0, z: [8.5, 19.5], fold: true },
];

// ---- weapons: the cutter's, changed ----
const weapons = structuredClone(cutter.weapons);
weapons.about = 'The Cleaver\'s guns, from the cutter\'s (ships/cutter/weapons.json) changed by tools/cleaver.mjs: no turret; her mass driver along her keel (`railgun`, fired from the helm: she aims it by turning the whole ship, as the archived first carrier\'s), two close-in guns aft, flares. No torpedo tubes (`tubes.stock` 0). Boarded, nothing of hers fires: her Wardens are fighting you inside her.';
weapons.turrets = [];
// The mass driver: KILN.cleaver.gun's numbers (src/carrier/kiln.mjs), as a keel railgun (weapons/railgun.mjs).
weapons.railgun = { speed: 3000, spread: 0.0006, charge: 9, heat: 0.06, damage: [200, 320], range: 7000, stock: 30, slug: 40, window: 1.2, muzzle: [0, 0, -38.8] };
weapons.pdc = { ...weapons.pdc, stock: 1600 };
weapons.tubes = { ...weapons.tubes, magazine: 'slug-store', stock: 0, salvo: 0, at: [[0, 0, -25]], dir: [0, 0, -1] };
weapons.flares = { ...weapons.flares, ship: { ...weapons.flares.ship, count: 24 } };

// ---- integrity, plant, damage control: the cutter's, renamed to her rooms ----
const integrity = structuredClone(cutter.integrity);
// A shell's reach scaled to her 13 m beam; her belt is the armour over her bow, thin elsewhere.
integrity.shell = { ...integrity.shell, pen: [3, 10] };
integrity.armour = { stop: 0.2, pen: 2 };
integrity.drones = { ...integrity.drones, from: 'drone-rack', count: 2 };
integrity.mend = { ...integrity.mend, at: {} };
const plant = structuredClone(cutter.plant);
plant.propellant = { ...plant.propellant, mass: PROP, tanks: ['tank-fore', 'tank-aft'] };
plant.heat = { ...plant.heat, deploy: 8 };
const damage = structuredClone(cutter.damage);
damage.switchboards = ['engine-control'];
for (const k of ['patch', 'toolkit', 'suit']) damage.kits[k].rooms = ['cutting-store', 'wardens-post'];
damage.kinds.fire.rooms = ['hands-berths', 'wardens-berths', 'cookhouse', 'messdeck', 'workshop', 'engine-control', 'wheelhouse'];
damage.kinds.electrical.rooms = ['engine-control', 'wheelhouse', 'signals', 'workshop'];
damage.kinds.leak.rooms = ['fore-passage', 'aft-passage', 'engine-control'];

// ---- crew: 6 Wardens and 16 hands ----
// No `person`: nameless, they are the Kiln. A boarding (src/carrier/boarding.mjs) takes the `hostile` ones as its
// defenders; the hands (`surrender: true`, not hostile) are what she was doing when she was taken (salvage), and give
// up. Nobody sits: her rooms are weightless and have no chairs.
const helm = { room: 'wheelhouse', at: [0, -3.9], eye: [0, FLOOR + 1.3, -4.05] };
const couches = { pilot: [0, -3.9], gunner: [1.2, -2.6], commander: [-1.2, -2.6] };
const warden = (room, at, yaw, pose, post = 'Warden') => ({ room, at, yaw, pose, dept: 'crew', post, watch: 'on', hostile: true });
const hand = (room, at, yaw, pose, dept, post) => ({ room, at, yaw, pose, dept, post, watch: 'on', surrender: true });
const E = Math.PI / 2;
const stations = [
  // The Wardens: the wheelhouse, their post forward, their berths, the passage by the lock, the messdeck, engine control.
  warden('wheelhouse', [-1.1, -1.2], 0, 'lookAround', 'Warden captain'),
  warden('wardens-post', [0, -13.4], Math.PI, 'idle'),
  warden('wardens-berths', [1.8, -10], -E, 'talk'),
  warden('aft-passage', [0, 5.2], Math.PI, 'lookAround'),
  warden('messdeck', [-1.9, 7.8], E, 'idle'),
  warden('engine-control', [-2.6, 10.6], Math.PI, 'lookAround'),
  // The hands.
  hand('wheelhouse', helm.at, 0, 'workTable', 'flight', 'Helmsman'),
  hand('wheelhouse', [1.2, -2.6], 0, 'workTable', 'command', 'Plotter'),
  hand('signals', [3.8, -1.2], E, 'workTable', 'command', 'Signals hand'),
  hand('masters-cabin', [-3.8, -1.2], -E, 'workTable', 'command', 'Guild master'),
  hand('hands-berths', [-1.8, -6.2], E, 'idle', 'crew', 'Hand, off watch'),
  hand('cookhouse', [1.9, -6.4], -E, 'workTable', 'crew', 'Cook'),
  hand('cookhouse', [1.9, -7.4], -E, 'talk', 'crew', "Cook's mate"),
  hand('messdeck', [-2.0, 5.4], E, 'talk', 'crew', 'Rigger, off watch'),
  hand('messdeck', [-2.0, 6.4], E, 'idle', 'crew', 'Cutter, off watch'),
  hand('workshop', [1.9, 1.6], -E, 'workTable', 'engineering', 'Cutter'),
  hand('workshop', [1.9, 4.4], -E, 'workTable', 'engineering', 'Cutter'),
  hand('workshop', [3.0, 3.0], Math.PI, 'talk', 'engineering', 'Lead cutter'),
  hand('cutting-store', [1.8, 6.4], -E, 'workTable', 'crew', 'Storeman'),
  hand('cutting-store', [1.8, 8.6], -E, 'idle', 'crew', 'Rigger'),
  hand('engine-control', [0.9, 12.0], 0, 'workTable', 'engineering', 'Engineer'),
  hand('engine-control', [2.6, 12.0], 0, 'workTable', 'engineering', 'Engineer'),
];
const routes = { about: cutter.routes.about, lines: [{ name: 'Wheelhouse', to: 'wheelhouse', color: '#58b0ff' }, { name: 'Engine control', to: 'engine-control', color: '#ff9a30' }, { name: 'Lock', to: 'lock', color: '#e8d84a' }] };
const com = [0, 0, 0];

// ---- as a prize ----
const prize = {
  about: 'Taking her (src/core/prize.mjs): `crew` is the prize crew a claim sends across from the carrier\'s departments to fly her home, by department; `salvage` the resources scuttling her pays; `seize` the room whose helm is held (E, 2 s) to take her once her Wardens are down. Her stations with `hostile` are her Wardens (the defenders); those with `surrender` her hands, who give up.',
  crew: { flight: 1, engineering: 2, marines: 2 }, salvage: 1400, seize: 'wheelhouse',
};

const L = {
  about: 'The Cleaver as data, built by tools/cleaver.mjs: the Kiln Compact\'s frigate (design/HOT-WORK.md), a salvage-guild hull round one spinal mass driver. Metres, the ship\'s frame (x starboard, y up, -z the bow), the same frame as her outside on the map (src/carrier/kiln-ships.mjs `cleaver()`). One weightless deck over the mass driver; the wheelhouse rises from it into the bridge box (`hull.island`). `dock` is her breach point and docking port (to port), `prize` what taking her means. The entries the cutter\'s layout also has mean what they mean there.',
  blurb: "A prize: the Kiln Compact's Cleaver, a 60 m salvage frigate built round one mass driver she aims by turning the whole ship. One weightless deck over the driver: the Wardens' post forward, the hands' berths and cookhouse, a wheelhouse rising into the bridge box amidships, her lock to port, the messdeck, the cutting shop and store, engine control aft. Six Wardens fight; sixteen hands give up.",
  name: 'Cleaver', class: 'frigate', version: 1, length: Z1 - Z0, mass: MASS, com,
  sections: [{ id: 'bow', type: 'bow', z: [Z0, -12], w: 12, h: 8, mass: 700e3 }, { id: 'midships', type: 'midships', z: [-12, 9.6], w: 13, h: 8.5, mass: 750e3 }, { id: 'stern', type: 'stern', z: [9.6, Z1], w: 11, h: 7.5, mass: 550e3 }],
  decks, hull, compartments: comps, doors, ladders: [],
  helm, couches, dock, spawn: { deck: 1, at: [0, 3.2], yaw: 0 }, prize,
  thrusters, mounts,
  stations, routes, damage, weapons, integrity, plant,
};
// Her outside: the keel, the island, the mounts (envelopeOf), and what only the map's model has: the armour slabs over
// her bow (the side slabs splayed 0.08 rad), the mass driver's muzzle, the close-in guns' sponsons.
{
  const slabX = 7.2 + 0.8 * Math.cos(0.08) + 7 * Math.sin(0.08);
  const slabY = 4.8 + 0.8 * Math.cos(0.06) + 6 * Math.sin(0.06);
  const extra = [];
  for (const s of [-1, 1]) extra.push([s * slabX, s * 4.75, -19], [s * 6, s * slabY, -18], [s * 7, s * 5, -19.75], [s * 7.7, 3.6, 6]);
  extra.push([0, 0, -38.8], [2.5, 6.7, -5], [-2.5, 6.7, 1]);
  L.envelope = envelopeOf(L, extra);
}

// ---- checks ----
// The frigates' checks (tools/frigate-kit.mjs), the wheelhouse left to its own (it is in the island, not the keel), and
// the mooring's size noted rather than failed (a prize too big for a mooring lies alongside: prize.mjs `placeFor`).
const all = checks(L, { floors, roomH: ROOM_H, skip: (c) => c.id === 'wheelhouse' });
const tooBig = all.filter((p) => p.includes("over the mooring's"));
const problems = all.filter((p) => !tooBig.includes(p));
const yOf = (c) => c.y ?? [floors[c.deck], floors[c.deck] + (c.h ?? ROOM_H)];
const islandHull = { main: hull.island };
{
  const w = comps.find((c) => c.id === 'wheelhouse');
  for (const c of comps) {
    if (c === w) continue;
    const o = (p, q) => Math.min(p[1], q[1]) - Math.max(p[0], q[0]);
    if (o(w.x, c.x) > 0.01 && o(yOf(w), yOf(c)) > 0.01 && o(w.z, c.z) > 0.01) problems.push(`wheelhouse overlaps ${c.id}`);
  }
  for (const x of w.x) for (const y of yOf(w)) for (const z of w.z) if (!inHull(hull, x, y, z) && !inHull(islandHull, x, y, z)) problems.push(`the wheelhouse pokes out at (${x}, ${r1(y)}, ${z})`);
}
const walk = comps.filter((c) => c.access === 'walk');
const walkIds = new Set(walk.map((c) => c.id));
// Every room reachable from the lock (the boarders come in there).
{
  const seen = new Set([dock.room]), todo = [dock.room];
  while (todo.length) {
    const r = todo.pop();
    for (const d of doors.filter((d) => d.between.includes(r))) for (const n of d.between) if (!seen.has(n)) seen.add(n), todo.push(n);
  }
  for (const id of walkIds) if (!seen.has(id)) problems.push(`${id} cannot be reached from the lock`);
}
// The dock's skin is her skin; the helm, the seize room and the prize crew's departments resolve.
if (!inHull(hull, dock.skin * 0.98, dock.at[1], dock.at[2], 0) || inHull(hull, dock.skin * 1.04, dock.at[1], dock.at[2], 0)) problems.push('the dock\'s skin is not her skin');
if (!inHull(hull, dock.at[0] - 0.1, dock.at[1] + dock.h / 2, dock.at[2], 0)) problems.push('the dock\'s door runs out through her skin');
if (!walkIds.has(prize.seize)) problems.push(`prize.seize "${prize.seize}" is not a room`);
if (prize.seize !== helm.room) problems.push(`prize.seize "${prize.seize}" is not the helm's room (${helm.room})`);
{
  const depts = Object.keys(JSON.parse(readFileSync(here('content/crew/index.json'))).departments);
  for (const k of Object.keys(prize.crew)) if (!depts.includes(k)) problems.push(`prize.crew: "${k}" is not one of the crew sim's departments (${depts.join(', ')})`);
}
// Her crew: 6 Wardens and 16 hands, nobody both; no two within a metre of each other in a room.
{
  const h = stations.filter((s) => s.hostile).length, s = stations.filter((s) => s.surrender).length;
  if (h !== 6 || s !== 16 || stations.some((x) => x.hostile && x.surrender)) problems.push(`crew: ${h} Wardens and ${s} hands (want 6 and 16, none both)`);
  for (let i = 0; i < stations.length; i++) for (let k = i + 1; k < stations.length; k++) {
    const a = stations[i], b = stations[k];
    if (a.room === b.room && Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) < 1) problems.push(`${a.post} and ${b.post} stand on top of each other in ${a.room}`);
  }
}
// Room ids are global set keys (sets.mjs `SETS`): none of the carrier's or the cutter's.
for (const id of ['bridge', 'mess', 'galley', 'cic', 'medbay', 'eng-control', 'quarters-a', 'quarters-b', 'quarters-c', 'flight-deck', 'crew-space', 'mess-nook', 'eng-room']) if (walkIds.has(id) || comps.some((c) => c.id === id)) problems.push(`room id ${id} is another ship's set`);

summary(L, Z0, Z1);
console.log(`Crew: ${stations.filter((s) => s.hostile).length} Wardens, ${stations.filter((s) => s.surrender).length} hands; a prize crew of ${Object.values(prize.crew).reduce((a, b) => a + b, 0)}, ${prize.salvage} resources scuttled`);
console.log(tooBig.length ? `Note: ${tooBig[0].replace('envelope', 'her envelope')} (her armour slabs): a claimed prize too big for a mooring lies alongside.` : `Fits a frigate mooring (${MOORING.beam} × ${MOORING.h} × ${MOORING.L}).`);
const index = indexFor('Cleaver', 'tools/cleaver.mjs writes them and this file. She has no career, watch bill or voices of her own (career.json, watches.json, voices.json are optional).', { ship: ['blurb', 'prize'] });
index.about = index.about.replace('a frigate', 'the Kiln Compact\'s frigate (design/HOT-WORK.md), a prize');
// Written as tools/frigate-kit.mjs `writeShip` does, with her own line for what passed (the kit's says "inside the mooring").
if (problems.length) { console.log(`\n${problems.length} problem${problems.length > 1 ? 's' : ''}:\n  ${problems.join('\n  ')}`); process.exitCode = 1; }
else console.log('\nChecks: no overlaps, everything inside the hull (the wheelhouse up inside the bridge box), every room has a door and is reached from the lock, the dock on her skin, every post in its room, every mount on the skin, every name resolves, 6 Wardens and 16 hands, no other ship\'s set ids.');
if (!CHECK_ONLY && !problems.length) {
  mkdirSync(here('ships/cleaver'), { recursive: true });
  const files = splitLayout(L, index);
  writeFileSync(here('ships/cleaver/index.json'), JSON.stringify(index, null, 1) + '\n');
  for (const [f, part] of Object.entries(files)) writeFileSync(here(`ships/cleaver/${f}.json`), JSON.stringify(part, null, 1) + '\n');
  console.log(`Wrote ships/cleaver/: index.json, ${Object.keys(files).map((f) => f + '.json').join(', ')}`);
}
{
  const { problems: content } = await check({ ship: 'cleaver' });
  if (content.length) {
    console.log(`\ntools/check.mjs: ${content.length} problem${content.length > 1 ? 's' : ''}${CHECK_ONLY ? ' (in the layout on disk; this run wrote nothing)' : ''}:\n  ${content.join('\n  ')}`);
    process.exitCode = 1;
  } else console.log('tools/check.mjs: no problems.');
}
