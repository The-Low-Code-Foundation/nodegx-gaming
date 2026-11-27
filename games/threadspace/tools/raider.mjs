// Builds the raider's layout, the files in ships/raider/ that its index.json names. The raider is the first ship you
// can take (design/COMMAND.md phase 9, "Boarding and prizes"): a small armed ship of the kind that raids the carrier,
// a crew of six, found disabled after a fight or adrift. Her compartments, air and damage are real because she is a
// layout folder like any ship: boarded, her page runs her as the ship you are aboard (carrier.html?ship=raider).
// Working name; the story will name her class.
//
//   node tools/raider.mjs            # from this folder; writes the layout and prints its checks
//   node tools/raider.mjs --check    # checks only, writes nothing
//
// Written out below like the cutter (tools/cutter.mjs, whose shape this file copies). The parts that are not about
// where things are (the weapons' numbers, integrity, the plant, damage control) start from the cutter's (ships/cutter/,
// read with `loadLayout`) and are changed where she differs, each with a line saying how.
//
// Frame: metres, x starboard, y up, -z the bow, as every ship here. Her axis is x = 0, y = 0; the hull runs from
// z = -15 (bow) to z = +15 (the drive's bulkhead).
//
// She is smaller than the cutter on purpose: her envelope (radiators folded) has to fit a cutter's berth in the
// carrier's hangar, 11 m beam, 8 m high, 38 m long, so a prize of her size goes into a free berth (src/core/prize.mjs
// `placeFor`). The checks below fail if it does not.
//
// Mass: 300 t loaded, 80 t of it reaction mass. A 30 m hull of about 1,000 m³: 75 t structure (lighter plate than the
// cutter's: a raider trades armour for speed), 60 t the reactor and drive, 30 t guns and rounds, 55 t the rest.
// Thrust: one 3.6 MN drive, 12 m/s² loaded (1.2 g, a little more than the cutter's): what a raider is for.
//
// Her docking port is in her PORT side (the cutter's is to starboard), so a cutter lies alongside her, the same way
// up and facing the same way, port to port (src/carrier/docking.mjs `dockPose`).

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { loadLayout, splitLayout } from '../src/core/ship.mjs';
import { check } from './check.mjs';

const here = (p) => new URL('../' + p, import.meta.url);
const CHECK_ONLY = process.argv.includes('--check');
const read = async (p) => JSON.parse(readFileSync(p));
const cutter = await loadLayout(here('ships/cutter').pathname, read);
const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;

const MASS = 300e3; // kg, loaded
const PROP = 80e3; // kg of it reaction mass
const SKIN = 0.3;
const Z0 = -15, Z1 = 15;
const MAST_TOP = 3.9; // m above her axis: the sensor mast

// ---- the hull ----
// One loft of chamfered sections: a sharper, flatter nose than the cutter's, and a narrower body.
const hull = {
  main: [
    { z: Z0, w: 3.2, h: 2.4, y: 0 },
    { z: -11.5, w: 7.6, h: 4.6, y: 0 },
    { z: -8, w: 9, h: 5.4, y: 0 },
    { z: 11, w: 9, h: 5.4, y: 0 },
    { z: Z1, w: 6.6, h: 4.4, y: 0 },
  ],
};

/** The loft's half-sizes and chamfer at `z`, `inset` metres in from the skin. */
function sectionAt(z, inset = SKIN) {
  const S = hull.main;
  if (z < S[0].z || z > S[S.length - 1].z) return null;
  let i = 0;
  while (S[i + 1].z < z) i++;
  const t = (z - S[i].z) / (S[i + 1].z - S[i].z || 1);
  const lerp = (k, d = 0) => (S[i][k] ?? d) + ((S[i + 1][k] ?? d) - (S[i][k] ?? d)) * t;
  const a = lerp('w') / 2 - inset, b = lerp('h') / 2 - inset;
  return { a, b, c: Math.min(a, b) * lerp('c', 0.32) };
}
function inHull(x, y, z, inset) {
  const s = sectionAt(z, inset);
  if (!s) return false;
  const px = Math.abs(x), py = Math.abs(y);
  return px <= s.a && py <= s.b && px + py <= s.a + s.b - s.c;
}

// ---- the deck ----
// One weightless deck, as the cutter's. The room ids the cutter's sets know (sets.mjs `SETS`: `flight-deck`,
// `crew-space`, `mess-nook`, `eng-room`) are used again, so her flight deck, bunks, galley and engineering control are
// dressed by the same sets, laid out from her own boxes. The rest are dressed by what they are for (layout.mjs `fit`):
// the hold's crates and racks are the cover a boarding is fought from.
const FLOOR = -1.5, ROOM_H = 3;
const decks = [{ id: 1, name: 'Main deck', floor: FLOOR }];
const comps = [];
const W = (id, name, system, x, z, more = {}) => comps.push({ id, name, deck: 1, access: 'walk', system, x, z, float: true, ...more });
const X = (id, name, system, x, y, z, more = {}) => comps.push({ id, name, access: 'sealed', system, x, y, z, ...more });

// Bow to stern: the flight deck; a passage with the crew's spaces either side; the hold across her whole beam (where
// the boarding is decided); engineering control; the reactor and drive.
W('flight-deck', 'Flight deck', 'bridge', [-2.2, 2.2], [-11.4, -7.6], {
  windows: [{ side: 'n', from: -1.8, to: 1.8, sill: 0.95, head: 2.3 }],
});
W('passage', 'Passage', 'corridor', [-0.9, 0.9], [-7.2, 3.0]);
// Port of the passage: the crew's bunks, then her airlock (her docking port is in its port wall), then life support.
W('crew-space', 'Crew space', 'quarters', [-4.0, -1.3], [-7.2, -4.0]);
W('airlock', 'Airlock', 'corridor', [-4.0, -1.3], [-3.6, -1.0], { airlock: true });
X('life-support', 'Life support', 'life-support', [-4.0, -1.3], [FLOOR, FLOOR + ROOM_H], [-0.6, 3.0]);
// Starboard: the galley, then the stores and damage control locker (her arms rack), then the switchgear.
W('mess-nook', 'Galley and mess', 'mess', [1.3, 4.0], [-7.2, -4.4]);
W('ops-locker', 'Stores and damage control locker', 'stores', [1.3, 4.0], [-4.0, 0.4]);
X('switchgear', 'Switchgear', 'power', [1.3, 4.0], [FLOOR, FLOOR + ROOM_H], [0.8, 3.0]);
// Aft of the passage: the hold, then engineering control, its window onto the reactor.
W('hold', 'Cargo hold', 'stores', [-3.6, 3.6], [3.4, 8.8]);
W('eng-room', 'Engineering control', 'engineering', [-2.8, 2.8], [9.2, 11.6], {
  windows: [{ side: 's', from: -1.8, to: 1.8, sill: 1.0, head: 2.2 }],
});
X('reactor', 'Fusion reactor', 'reactor', [-2.2, -0.1], [-1.8, 1.8], [12.0, 14.6]);
X('drive', 'Main drive machinery', 'drive', [0.1, 2.2], [-1.8, 1.8], [12.0, 14.6]);
// Under the deck the keel tanks; over it the turret's barbette and magazine, the heat sinks; in the nose the tubes and
// the sensors.
X('tank-keel', 'Keel tank, forward', 'tanks', [-3.0, 3.0], [-2.35, -1.65], [-7.0, 1.6]);
X('tank-keel-aft', 'Keel tank, aft', 'tanks', [-3.0, 3.0], [-2.35, -1.65], [2.0, 10.8]);
X('pdc-mag', 'Point defence magazine', 'pdc', [-1.6, 1.6], [1.65, 2.35], [-7.0, -5.6]);
X('barbette', 'Turret barbette', 'turret', [-1.2, 1.2], [1.65, 2.4], [-5.2, -2.6]);
X('magazine', 'Turret magazine', 'magazine', [-2.4, 2.4], [1.65, 2.35], [-2.2, 1.2]);
X('drone-rack', 'Repair drone rack', 'repair', [-1.4, 1.4], [1.65, 2.35], [1.6, 3.0]);
X('heatsink', 'Heat sinks', 'heat', [-2.8, 2.8], [1.65, 2.35], [3.4, 8.8]);
X('tubes-port', 'Torpedo tube, port', 'magazine', [-3.3, -2.5], [-1.0, 1.0], [-11.0, -7.8]);
X('tubes-stbd', 'Torpedo tube, starboard', 'magazine', [2.5, 3.3], [-1.0, 1.0], [-11.0, -7.8]);
X('sensor-nose', 'Forward sensors', 'sensors', [-1.4, 1.4], [-2.0, -1.65], [-11.2, -7.8]);

// Doors: each side room onto the passage at the middle of the wall they share; the flight deck, the hold and
// engineering control end on, down the middle.
const doors = [];
{
  const p = comps.find((c) => c.id === 'passage');
  for (const r of comps.filter((c) => c.access === 'walk' && c !== p && ['crew-space', 'airlock', 'mess-nook', 'ops-locker', 'flight-deck', 'hold'].includes(c.id))) {
    const side = r.x[0] >= p.x[1] || r.x[1] <= p.x[0];
    doors.push({ between: ['passage', r.id], at: side ? r1((Math.max(r.z[0], p.z[0]) + Math.min(r.z[1], p.z[1])) / 2) : 0, w: 1.2 });
  }
  doors.push({ between: ['hold', 'eng-room'], at: 0, w: 1.2 });
}
// Her docking and boarding port: the airlock's outer door, in its port wall. A cutter docks here (her own port is to
// starboard), and a boarding party comes in through it.
const dock = {
  about: 'Her docking and boarding port: the outer door of `room` (the airlock), in its `side` wall (w: port), centred at `at` [x, y, z] in the ship\'s frame (y is the middle of the door), `w` wide and `h` high, facing `out`. The skin there is at x = `skin`.',
  room: 'airlock', side: 'w', at: [-4.0, FLOOR + 1.05, -2.3], w: 1.2, h: 2.1, out: [-1, 0, 0], skin: -4.5,
};

// ---- thrusters ----
const thrusters = {
  main: [{ at: [0, 0, Z1], r: 1.1, force: 3.6e6 }],
  rcsForce: 110e3,
  rcsScale: 0.26,
  rcs: [[-1, 1], [1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy]) => [{ at: [sx * 4.1, sy * 2.2, -7.5] }, { at: [sx * 4.1, sy * 2.2, 10.5] }]),
};

// ---- mounts ----
// A dorsal twin (the cutter's mount, a little smaller), one close-in gun under her, two folding radiators aft.
const mounts = [
  { id: 'turret-dorsal', kind: 'turret', at: [0, 2.7, -3.9], up: [0, 1, 0], scale: 0.13 },
  { id: 'pdc-ventral', kind: 'pdc', gun: 'close', at: [0, -2.7, 4], up: [0, -1, 0], magazine: 'pdc-mag', scale: 0.26 },
  { id: 'radiator-port', kind: 'radiator', x: [-8.4, -4.5], y: 0.4, z: [5.5, 10.5], fold: true },
  { id: 'radiator-stbd', kind: 'radiator', x: [4.5, 8.4], y: 0.4, z: [5.5, 10.5], fold: true },
];

// ---- weapons: the cutter's, changed ----
const weapons = structuredClone(cutter.weapons);
weapons.about = 'The raider\'s guns, from the cutter\'s (ships/cutter/weapons.json) changed by tools/raider.mjs: one dorsal twin turret, one close-in gun under her, two forward torpedo tubes, flares. Boarded, nothing of hers fires: her crew are fighting you inside her.';
weapons.turrets = [{ mount: 'turret-dorsal', name: 'Dorsal turret', barbette: 'barbette', magazine: 'magazine', from: { deck: 1, at: [0.3, -3.9], yaw: 1.5708, label: 'Up into the dorsal turret' } }];
weapons.gun = { ...weapons.gun, stock: 120 };
weapons.pdc = { ...weapons.pdc, stock: 800 };
weapons.tubes = { ...weapons.tubes, magazine: 'tubes-port', stock: 4, salvo: 2, at: [[-2.9, 0, -11.2], [2.9, 0, -11.2]], dir: [0, 0, -1] };
weapons.flares = { ...weapons.flares, ship: { ...weapons.flares.ship, count: 16 } };

// ---- integrity, plant, damage control: the cutter's, renamed to her rooms ----
const integrity = structuredClone(cutter.integrity);
// A raider's belt is thinner than the cutter's.
integrity.armour = { stop: 0.1, pen: 1.2 };
integrity.drones = { ...integrity.drones, from: 'drone-rack', count: 1 };
integrity.mend = { ...integrity.mend, at: {} };
const plant = structuredClone(cutter.plant);
plant.propellant = { ...plant.propellant, mass: PROP, tanks: ['tank-keel', 'tank-keel-aft'] };
const damage = structuredClone(cutter.damage);
damage.switchboards = ['eng-room'];
for (const k of ['patch', 'toolkit', 'suit']) damage.kits[k].rooms = ['ops-locker'];
damage.kinds.fire.rooms = ['crew-space', 'mess-nook', 'eng-room', 'flight-deck', 'hold'];
damage.kinds.electrical.rooms = ['eng-room', 'flight-deck', 'ops-locker'];
damage.kinds.leak.rooms = ['passage', 'eng-room', 'hold'];

// ---- crew: her defenders ----
// Six at their posts (no `person`: nameless, they are the enemy). A boarding (src/carrier/boarding.mjs) takes them as
// its defenders: each holds on where they are until they see or hear the boarders, then fights from the holds.
const helm = { room: 'flight-deck', at: [0, -9.6], eye: [0, FLOOR + 1.3, -9.75] };
const couches = { pilot: [0, -9.6], gunner: [1.4, -9.2], commander: [-1.3, -8.4] };
const stations = [
  { room: 'flight-deck', at: couches.pilot, yaw: 0, pose: 'sitChair', dept: 'crew', post: 'Raider pilot', watch: 'on', hostile: true },
  { room: 'flight-deck', at: couches.gunner, yaw: 0, pose: 'sitChair', dept: 'crew', post: 'Raider gunner', watch: 'on', hostile: true },
  { room: 'mess-nook', at: [2.7, -5.8], yaw: -1.5708, pose: 'talk', dept: 'crew', post: 'Raider hand', watch: 'on', hostile: true },
  { room: 'hold', at: [-2.0, 6.6], yaw: 1.5708, pose: 'workTable', dept: 'crew', post: 'Raider hand', watch: 'on', hostile: true },
  { room: 'hold', at: [2.0, 5.2], yaw: -1.5708, pose: 'idle', dept: 'crew', post: 'Raider hand', watch: 'on', hostile: true },
  { room: 'eng-room', at: [0, 10.4], yaw: 3.14159, pose: 'workTable', dept: 'engineering', post: 'Raider engineer', watch: 'on', hostile: true },
];
const routes = { about: cutter.routes.about, lines: [{ name: 'Flight deck', to: 'flight-deck', color: '#58b0ff' }, { name: 'Engineering', to: 'eng-room', color: '#ff9a30' }, { name: 'Airlock', to: 'airlock', color: '#e8d84a' }] };
const com = [0, 0, 2];

// ---- as a prize ----
// What taking her means (src/core/prize.mjs): `crew`, the prize crew a claim sends across from the carrier's departments
// to fly her home (by the crew sim's departments: a pilot, an engineer and two marines); `salvage`, the
// resources scuttling her pays (what her crew can strip from her in the time before the charges go).
const prize = {
  about: 'Taking her (src/core/prize.mjs): `crew` is the prize crew a claim sends across from the carrier\'s departments to fly her home, by department; `salvage` the resources scuttling her pays; `seize` the room whose helm is held (E, 2 s) to take her once her crew are down.',
  crew: { flight: 1, engineering: 1, marines: 2 }, salvage: 900, seize: 'flight-deck',
};

const L = {
  about: 'The raider as data, built by tools/raider.mjs: a small armed ship of the kind that raids the carrier, the first ship you can take (design/COMMAND.md phase 9). Metres, the ship\'s frame (x starboard, y up, -z the bow). One weightless deck. `dock` is her boarding port (to port), `prize` what taking her means. The entries the cutter\'s layout also has mean what they mean there.',
  name: 'Raider', class: 'small', version: 2, length: Z1 - Z0, mass: MASS, com,
  sections: [{ id: 'bow', type: 'bow', z: [Z0, -7.4], w: 9, h: 5.4, mass: 70e3 }, { id: 'midships', type: 'midships', z: [-7.4, 9], w: 9, h: 5.4, mass: 110e3 }, { id: 'stern', type: 'stern', z: [9, Z1], w: 9, h: 5.4, mass: 120e3 }],
  decks, hull, compartments: comps, doors, ladders: [],
  helm, couches, dock, spawn: { deck: 1, at: [0, -2.3], yaw: 0 }, prize,
  thrusters, mounts,
  stations, routes, damage, weapons, integrity, plant,
};

// Her outside, radiators folded (as tools/cutter.mjs works it out).
{
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const grow = (p) => p.forEach((v, i) => ((lo[i] = Math.min(lo[i], v)), (hi[i] = Math.max(hi[i], v))));
  for (const s of hull.main) grow([-s.w / 2, -s.h / 2, s.z]), grow([s.w / 2, s.h / 2, s.z]);
  for (const t of thrusters.main) grow([t.at[0], t.at[1], t.at[2] + t.r * 1.8]);
  for (const m of mounts) {
    const k = m.scale ?? 1;
    if (m.kind === 'turret') grow([m.at[0], m.at[1] + m.up[1] * 6.6 * k, m.at[2] - 27.5 * k]), grow([m.at[0] - 4.5 * k, m.at[1], m.at[2] + 5.5 * k]), grow([m.at[0] + 4.5 * k, m.at[1], m.at[2]]);
    if (m.kind === 'pdc') grow(m.at.map((v, i) => v + m.up[i] * 3.9 * k)), grow([m.at[0], m.at[1], m.at[2] - 3.9 * k]);
    if (m.kind === 'radiator') grow([Math.sign(m.x[0]) * (Math.min(...m.x.map(Math.abs)) + 0.25), m.y, m.z[0]]);
  }
  grow([0, MAST_TOP, 6]);
  for (const c of thrusters.rcs) grow(c.at.map((v, i) => v + Math.sign(v - com[i]) * 0.8 * thrusters.rcsScale * (i < 2 ? 1 : 0)));
  L.envelope = { about: 'Her outside with the radiators folded and the guns trained fore and aft, in the ship\'s frame: `min` and `max` corners, and `size` [beam, height, length].', min: lo.map(r1), max: hi.map(r1), size: hi.map((v, i) => r1(v - lo[i])) };
}

// ---- checks ----
const problems = [];
const [beam, height, length] = L.envelope.size;
// A cutter's berth (tools/carrier-v2.mjs cuts the carrier's berths to the cutter's envelope): she must fit one.
const berth = cutter.envelope.size;
if (beam > berth[0] || height > berth[1] || length > berth[2]) problems.push(`envelope ${beam} × ${height} × ${length} m is over a cutter's berth (${berth.join(' × ')})`);
const ids = new Set();
for (const c of comps) { if (ids.has(c.id)) problems.push(`duplicate id ${c.id}`); ids.add(c.id); }
const walkIds = new Set(comps.filter((c) => c.access === 'walk').map((c) => c.id));
const yOf = (c) => c.y ?? [FLOOR, FLOOR + (c.h ?? ROOM_H)];
for (let i = 0; i < comps.length; i++) for (let k = i + 1; k < comps.length; k++) {
  const a = comps[i], b = comps[k], o = (p, q) => Math.min(p[1], q[1]) - Math.max(p[0], q[0]);
  if (o(a.x, b.x) > 0.01 && o(yOf(a), yOf(b)) > 0.01 && o(a.z, b.z) > 0.01) problems.push(`${a.id} overlaps ${b.id}`);
}
for (const c of comps) {
  let out = false;
  for (const x of c.x) for (const y of yOf(c)) for (const z of c.z) if (!out && !inHull(x, y, z)) (out = true), problems.push(`${c.id} pokes through the hull at (${x}, ${y}, ${z})`);
}
for (const d of doors) for (const r of d.between) if (!walkIds.has(r)) problems.push(`door to unknown room ${r}`);
const roomAt = ([x, z]) => comps.find((c) => c.access === 'walk' && x >= c.x[0] && x <= c.x[1] && z >= c.z[0] && z <= c.z[1]);
for (const c of comps.filter((c) => c.access === 'walk')) {
  if (!doors.some((d) => d.between.includes(c.id))) problems.push(`${c.id} has no door`);
  if (!c.float) problems.push(`${c.id} is not weightless`);
}
// Every room reachable from the airlock (the boarders come in there).
{
  const seen = new Set(['airlock']), todo = ['airlock'];
  while (todo.length) {
    const at = todo.pop();
    for (const d of doors.filter((d) => d.between.includes(at))) for (const r of d.between) if (!seen.has(r)) seen.add(r), todo.push(r);
  }
  for (const id of walkIds) if (!seen.has(id)) problems.push(`${id} cannot be reached from the airlock`);
}
for (const t of weapons.turrets) if (!roomAt(t.from.at)) problems.push(`${t.name}'s hatch is not in a room`);
for (const s of stations) if (roomAt(s.at)?.id !== s.room) problems.push(`${s.post}'s post is not in the ${s.room}`);
if (!roomAt(L.spawn.at)) problems.push('spawn is not in a room');
if (roomAt(helm.at)?.id !== helm.room) problems.push('the helm is not on the flight deck');
if (!walkIds.has(prize.seize)) problems.push(`prize.seize "${prize.seize}" is not a room`);
for (const [k, at] of Object.entries(couches)) if (roomAt(at)?.id !== helm.room) problems.push(`the ${k}'s couch is not on the flight deck`);
if (roomAt([dock.at[0] - dock.out[0] * 0.1, dock.at[2]])?.id !== dock.room) problems.push('the dock port is not in the airlock\'s wall');
if (!inHull(dock.skin * 0.98, dock.at[1], dock.at[2], 0) || inHull(dock.skin * 1.04, dock.at[1], dock.at[2], 0)) problems.push('the dock\'s skin is not her skin');
for (const m of mounts) if (m.kind === 'turret' && !(m.up[0] === 0 && m.up[2] === 0 && Math.abs(m.up[1]) === 1)) problems.push(`${m.id}: a turret must stand on top or underneath`);
for (const m of mounts.filter((m) => m.at)) if (!inHull(m.at[0] * 0.97, m.at[1] * 0.97, m.at[2], -0.3) || inHull(m.at[0] * 1.12, m.at[1] * 1.12, m.at[2], 0)) problems.push(`mount ${m.id} is not on the hull's skin`);
for (const c of thrusters.rcs) if (!inHull(c.at[0] * 0.97, c.at[1] * 0.97, c.at[2], -0.3)) problems.push(`manoeuvring cluster at ${c.at} is off the hull`);
{
  const depts = Object.keys(JSON.parse(readFileSync(here('content/crew/index.json'))).departments);
  for (const k of Object.keys(prize.crew)) if (!depts.includes(k)) problems.push(`prize.crew: "${k}" is not one of the crew sim's departments (${depts.join(', ')})`);
}

const Iy = (MASS * (9 ** 2 + (Z1 - Z0) ** 2)) / 12;
const arms = thrusters.rcs.flatMap((c) => [Math.abs(c.at[2] - com[2]), Math.abs(c.at[0])]);
const alpha = (thrusters.rcsForce * arms.reduce((a, r) => a + (r * r) / Math.max(...arms), 0)) / 2 / Iy;
console.log(`${L.name}: ${Z1 - Z0} m hull, envelope ${beam} × ${height} × ${length} m (beam × height × length, radiators folded; a cutter's berth is ${berth.join(' × ')}), ${MASS / 1000} t (${PROP / 1000} t reaction mass), centre of mass z ${com[2]}`);
console.log(`Main drive ${thrusters.main[0].force / 1e6} MN: ${r1(thrusters.main[0].force / MASS)} m/s² loaded; Δv ${Math.round(plant.propellant.isp * 9.81 * Math.log(MASS / (MASS - PROP)) / 1000)} km/s`);
console.log(`Manoeuvring: ${thrusters.rcs.length} clusters of ${thrusters.rcsForce / 1000} kN a nozzle; yaw about ${r3(alpha)} rad/s², a 180° turn in about ${r1(2 * Math.sqrt(Math.PI / alpha))} s`);
console.log(`${comps.filter((c) => c.access === 'walk').length} walkable rooms, ${comps.filter((c) => c.access === 'sealed').length} sealed, ${doors.length} doors; ${stations.length} crew; a prize crew of ${Object.values(prize.crew).reduce((a, b) => a + b, 0)}, ${prize.salvage} resources scuttled`);

const index = {
  about: 'The raider: a small armed ship, the first you can take (design/COMMAND.md phase 9). Her layout is split into the files named in `layout`, joined at load in this order (src/core/ship.mjs `loadLayout`). tools/raider.mjs writes them and this file: do not edit them by hand. She has no career, watch bill or voices of her own.',
  layout: {
    ship: ['about', 'name', 'class', 'version', 'length', 'mass', 'com', 'envelope', 'sections', 'hull', 'helm', 'couches', 'dock', 'spawn', 'prize', 'thrusters'],
    decks: ['decks', 'compartments', 'doors', 'ladders'],
    mounts: ['mounts'],
    stations: ['stations', 'routes'],
    damage: ['damage'],
    weapons: ['weapons'],
    integrity: ['integrity'],
    plant: ['plant'],
  },
};

if (problems.length) { console.log(`\n${problems.length} problem${problems.length > 1 ? 's' : ''}:\n  ${problems.join('\n  ')}`); process.exitCode = 1; }
else console.log('\nChecks: fits a cutter\'s berth, no overlaps, everything inside the hull, every room has a door and is reached from the airlock, every post in its room, every mount on the skin.');
if (!CHECK_ONLY && !problems.length) {
  mkdirSync(here('ships/raider'), { recursive: true });
  const files = splitLayout(L, index);
  writeFileSync(here('ships/raider/index.json'), JSON.stringify(index, null, 1) + '\n');
  for (const [f, part] of Object.entries(files)) writeFileSync(here(`ships/raider/${f}.json`), JSON.stringify(part, null, 1) + '\n');
  console.log(`Wrote ships/raider/: index.json, ${Object.keys(files).map((f) => f + '.json').join(', ')}`);
}
{
  const { problems: content } = await check({ ship: 'raider' });
  if (content.length) {
    console.log(`\ntools/check.mjs: ${content.length} problem${content.length > 1 ? 's' : ''}${CHECK_ONLY ? ' (in the layout on disk; this run wrote nothing)' : ''}:\n  ${content.join('\n  ')}`);
    process.exitCode = 1;
  } else console.log('tools/check.mjs: no problems.');
}
