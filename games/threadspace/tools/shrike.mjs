// Builds the Shrike's layout, the files in ships/shrike/ that its index.json names. The Shrike is a boarding frigate:
// a bluff, armoured 70 m hull with a breaching collar in her nose, a ready room for twelve marines behind it, a brig and
// a sickbay, and tow winches on her back to bring a prize home. She lies at one of the carrier's frigate moorings
// (ships/carrier/mounts.json `moorings`) and is boarded and played like the cutter (carrier.html?ship=shrike).
// Approved from the frigate mock-ups (27 November 2026); class name a working one, as the cutter's.
//
//   node tools/shrike.mjs            # from this folder; writes the layout and prints its checks
//   node tools/shrike.mjs --check    # checks only, writes nothing
//
// Written out like the cutter (tools/cutter.mjs, whose shape this file copies; the shared parts are
// tools/frigate-kit.mjs). The parts that are not about where things are (the weapons' numbers, integrity, the plant,
// damage control) start from the cutter's and are scaled to her, each with a line saying how.
//
// Frame: metres, x starboard, y up, -z the bow. Her axis is x = 0, y = 0; the hull runs from z = -36 (bow) to z = +34.5
// (the drive's bulkhead). Two weightless decks: the upper deck (command, quarters, workshop, engineering control) and the
// lower deck (the collar, the marines, sickbay, galley and mess, her airlock), joined by two ladders off the passages.
//
// Mass: 3,400 t loaded, 900 t of it reaction mass: a 70 m hull of about 7,500 m³, heavier plate than the cutter's (a
// boarding ship goes alongside under fire). Thrust: one 17 MN drive, 5 m/s² loaded (half a g).

import { r1, loadShip, inHull, doorsOnto, envelopeOf, checks, summary, writeShip, indexFor } from './frigate-kit.mjs';

const cutter = await loadShip('cutter');

const MASS = 3.4e6, PROP = 0.9e6;
const Z0 = -36, Z1 = 34.5;
const UP = 1.3, LO = -4.3, ROOM_H = 3; // the decks' floors
const floors = { 1: UP, 2: LO };

// ---- the hull ----
const hull = {
  main: [
    { z: Z0, w: 5, h: 5, y: 0 },
    { z: -33, w: 11, h: 10, y: 0 },
    { z: -24, w: 13, h: 11, y: 0 },
    { z: 24, w: 14, h: 11.5, y: 0 },
    { z: 32, w: 12, h: 10, y: 0 },
    { z: Z1, w: 9, h: 7.5, y: 0 },
  ],
};
const skinY = (z) => { const s = hull.main, i = Math.max(0, s.findIndex((q) => q.z >= z) - 1), a = s[i], b = s[i + 1], t = (z - a.z) / (b.z - a.z); return r1((a.h + (b.h - a.h) * t) / 2); };

// ---- the decks ----
const decks = [{ id: 1, name: 'Upper deck', floor: UP }, { id: 2, name: 'Lower deck', floor: LO }];
const comps = [];
const W = (deck, id, name, system, x, z, more = {}) => comps.push({ id, name, deck, access: 'walk', system, x, z, float: true, ...more });
const X = (id, name, system, x, y, z, more = {}) => comps.push({ id, name, access: 'sealed', system, x, y, z, ...more });

// Upper deck, bow to stern. The bridge forward, its windows in the bow; a passage down the middle; quarters, the prize
// crew's berths, the workshop and the tow winches to port; the captain, damage control, stores to starboard; engineering
// control aft, its window onto the reactor.
W(1, 'bridge', 'Bridge', 'bridge', [-4.8, 4.8], [-27, -15], { windows: [{ side: 'n', from: -3.4, to: 3.4, sill: 1.0, head: 2.4 }] });
W(1, 'passage-up', 'Upper passage', 'corridor', [-1, 1], [-15, 22.4]);
W(1, 'crew-quarters', 'Crew quarters', 'quarters', [-5.4, -1], [-15, -5], { fit: 'cabins' });
W(1, 'prize-berths', 'Prize crew berths', 'quarters', [-5.4, -1], [-5, 3], { fit: 'cabins' });
W(1, 'workshop', 'Workshop and salvage hold', 'repair', [-5.4, -1], [3, 13], { fit: 'workshop' });
W(1, 'winch-room', 'Tow winch room', 'aux', [-5.4, -1], [13, 22.4], { fit: 'machines' });
W(1, 'captain', "Captain's cabin", 'quarters', [1, 5.4], [-15, -9.4], { fit: 'office' });
W(1, 'ops-locker', 'Damage control locker', 'damage', [1, 5.4], [-9.4, -4], { fit: 'lockers' });
X('life-support', 'Life support', 'life-support', [1, 5.4], [UP, UP + ROOM_H], [-4, 3]);
W(1, 'stores', 'Stores', 'stores', [1, 5.4], [3, 13], { fit: 'shelves' });
X('switchgear', 'Switchgear', 'power', [1, 5.4], [UP, UP + ROOM_H], [13, 22.4]);
W(1, 'eng-control', 'Engineering control', 'engineering', [-5, 5], [22.4, 27], { windows: [{ side: 's', from: -3, to: 3, sill: 1.0, head: 2.3 }] });
// Over the upper passage: the turret's barbette and magazine, the point defence magazine, the drones, the heat sinks.
const OVER = [UP + ROOM_H + 0.05, 5.3];
X('pdc-mag', 'Point defence magazine', 'pdc', [-1.4, 1.4], [OVER[0], 5.0], [-13, -9]);
X('barbette', 'Turret barbette', 'turret', [-1.4, 1.4], OVER, [2, 6]);
X('magazine', 'Turret magazine', 'magazine', [-1.4, 1.4], OVER, [6.2, 9.2]);
X('drone-rack', 'Repair drone rack', 'repair', [-1.4, 1.4], OVER, [9.6, 12]);
X('heatsink', 'Heat sinks', 'heat', [-2.4, 2.4], OVER, [13, 22]);

// Lower deck. In the nose, the collar's chamber and the assault lock; the marines' ready room behind them; then the
// passage, with the armoury, sickbay and galley to port and the brig, her airlock and the mess to starboard. Aft of the
// galley and mess, under engineering, the tanks.
W(2, 'collar', 'Breaching collar', 'armoury', [-2, 2], [-32.6, -29.4], { fit: 'machines' });
W(2, 'assault-lock', 'Assault airlock', 'armoury', [-4, 4], [-29.4, -25], { airlock: true });
W(2, 'ready-room', 'Marine ready room', 'armoury', [-5, 5], [-25, -15], { fit: 'briefing' });
W(2, 'passage-low', 'Lower passage', 'corridor', [-1, 1], [-15, 9.4]);
W(2, 'armoury', 'Armoury and suit lockers', 'armoury', [-5.4, -1], [-15, -8], { fit: 'lockers' });
W(2, 'sickbay', 'Sickbay', 'medical', [-5.4, -1], [-8, 0], { fit: 'cabins' });
W(2, 'galley', 'Galley', 'mess', [-5.4, -1], [0, 9.4], { fit: 'shelves' });
W(2, 'brig', 'Brig', 'armoury', [1, 5.4], [-15, -9], { fit: 'cells' });
// Her docking and boarding port (for the carrier and for a cutter alongside): the airlock's outer door to starboard.
W(2, 'airlock', 'Airlock', 'corridor', [1, 5.4], [-9, -5], { airlock: true });
W(2, 'mess', 'Mess', 'mess', [1, 5.4], [-5, 9.4], { fit: 'tables' });
X('tank-port', 'Reaction mass tank, port', 'tanks', [-5.4, -0.2], [LO, LO + ROOM_H], [9.6, 22.2]);
X('tank-stbd', 'Reaction mass tank, starboard', 'tanks', [0.2, 5.4], [LO, LO + ROOM_H], [9.6, 22.2]);
X('tank-aft', 'Reaction mass tank, aft', 'tanks', [-5, 5], [LO, LO + ROOM_H], [22.4, 27]);
// Between the decks (y -1.3 to 1.3): the torpedo tubes in the bow, the keel of cable and pipe runs. Under the lower
// deck: the keel tank. Aft of engineering: the reactor and the drive.
X('tubes', 'Torpedo tubes', 'magazine', [-2.6, 2.6], [-1.2, 1.2], [-32, -27.6]);
X('tank-keel', 'Keel tank', 'tanks', [-3, 3], [-5.2, LO - 0.05], [-14, 9]);
X('reactor', 'Fusion reactor', 'reactor', [-4.4, 4.4], [-4, 4], [27.4, 31.4]);
X('drive', 'Main drive machinery', 'drive', [-3.2, 3.2], [-3, 3], [31.6, 34.2]);

const passages = ['passage-up', 'passage-low'];
const doors = [
  ...doorsOnto(comps, passages),
  { between: ['collar', 'assault-lock'], at: 0, w: 1.4 },
  { between: ['assault-lock', 'ready-room'], at: 0, w: 1.6 },
];
// Two ladders between the passages: forward by the bridge and the ready room, aft by the galley and the stores.
const ladders = [
  { id: 'ladder-fwd', a: { deck: 2, at: [0, -13.4], yaw: 0 }, b: { deck: 1, at: [0, -13.4], yaw: 0 } },
  { id: 'ladder-aft', a: { deck: 2, at: [0, 8.2], yaw: 0 }, b: { deck: 1, at: [0, 8.2], yaw: 0 } },
];
const dock = {
  about: 'Her docking and boarding port: the outer door of `room` (the airlock), in its `side` wall (e: starboard), centred at `at` [x, y, z] in the ship\'s frame (y is the middle of the door), `w` wide and `h` high, facing `out`. The skin there is at x = `skin`.',
  room: 'airlock', side: 'e', at: [5.4, LO + 1.05, -7], w: 1.2, h: 2.1, out: [1, 0, 0], skin: 6.8,
};
// The breaching collar: a tube on her nose, run out `ext` metres to meet a hull, its cutting ring at the end; the
// marines go through the collar chamber. The outside model draws it (run in, it is inside her envelope).
const collar = { about: 'The breaching collar: a tube `r` in radius on her bow at `at` (its root, the ship\'s frame), pointing `dir`, `len` long run in and `ext` further run out; it opens into `room`.', room: 'collar', at: [0, LO + 1.3, -33], dir: [0, 0, -1], r: 2.2, len: 3, ext: 6 };
// The tow winches: two booms on her back that lift to take a prize's lines.
const tow = { about: 'The tow winches (`room`): two booms on her back, hinged at `at` (port one mirrored), `len` long, lying aft when stowed and raised `lift` radians to tow. She tows a prize of up to `mass` kg at up to `accel` m/s².', room: 'winch-room', at: [3.6, 5.75, 17], len: 12, lift: 0.55, mass: 600e3, accel: 3 };

// ---- thrusters ----
const thrusters = {
  main: [{ at: [0, 0, Z1], r: 3.1, force: 17e6 }],
  rcsForce: 600e3,
  rcsScale: 0.8,
  rcs: [[-1, 1], [1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy]) => [{ at: [sx * 5.6, sy * 4.3, -22] }, { at: [sx * 5.8, sy * 4.3, 26] }]),
};

// ---- mounts ----
const mounts = [
  { id: 'turret-dorsal', kind: 'turret', at: [0, skinY(4), 4], up: [0, 1, 0], scale: 0.24 },
  { id: 'pdc-chin', kind: 'pdc', gun: 'close', at: [0, -skinY(-26), -26], up: [0, -1, 0], magazine: 'pdc-mag', scale: 0.3 },
  { id: 'pdc-port', kind: 'pdc', gun: 'close', at: [-6, 4.4, 18], up: [-0.7071, 0.7071, 0], magazine: 'pdc-mag', scale: 0.4 },
  { id: 'pdc-stbd', kind: 'pdc', gun: 'close', at: [6, 4.4, 18], up: [0.7071, 0.7071, 0], magazine: 'pdc-mag', scale: 0.4 },
  { id: 'radiator-port', kind: 'radiator', x: [-12.6, -7.1], y: 0.4, z: [10, 26], fold: true },
  { id: 'radiator-stbd', kind: 'radiator', x: [7.1, 12.6], y: 0.4, z: [10, 26], fold: true },
];

// ---- weapons: the cutter's, scaled up ----
const weapons = structuredClone(cutter.weapons);
weapons.about = 'The Shrike\'s guns, from the cutter\'s `weapons` (ships/cutter/weapons.json) scaled by tools/shrike.mjs: one dorsal twin turret (`turrets`, `gun`), three close-in point defence guns (`pdc`), two forward torpedo tubes (`tubes`, `torpedo`), flares (`flares.ship`), the raider that comes for her (`raider`), the gunnery target (`target`) and brace for impact (`brace`).';
weapons.turrets = [{ mount: 'turret-dorsal', name: 'Dorsal turret', barbette: 'barbette', magazine: 'magazine', from: { deck: 1, at: [0, 4], yaw: 1.5708, label: 'Up into the dorsal turret' } }];
// A heavier twin than the cutter's: a 20 kg round, a bigger rack and magazine.
weapons.gun = { ...weapons.gun, barrels: 2, shellMass: 20, rack: 24, stock: 400, calibreNote: '6 m barrels, a twin mount.' };
weapons.pdc = { ...weapons.pdc, stock: 2400 };
weapons.tubes = { ...weapons.tubes, magazine: 'tubes', stock: 6, salvo: 2, at: [[-1.2, 0, -33.4], [1.2, 0, -33.4]], dir: [0, 0, -1] };
weapons.torpedo = { ...weapons.torpedo, pen: [10, 18] };
weapons.raider = { ...weapons.raider, hull: 260 };
weapons.flares = { ...weapons.flares, ship: { ...weapons.flares.ship, count: 48 } };

// ---- integrity ----
const integrity = structuredClone(cutter.integrity);
// A shell's reach scaled to her 14 m beam (the cutter's to 10 m); a heavier belt than the cutter's.
integrity.shell = { ...integrity.shell, pen: [3, 11] };
integrity.armour = { stop: 0.3, pen: 2.5 };
integrity.drones = { ...integrity.drones, from: 'drone-rack', count: 3 };
// Her sensors are in the mast and the bow's skin, not a compartment of their own: nothing to mend there.
integrity.mend = { ...integrity.mend, order: integrity.mend.order.filter((k) => k !== 'sensors'), at: {} };

// ---- the plant ----
const plant = structuredClone(cutter.plant);
plant.propellant = { ...plant.propellant, mass: PROP, tanks: ['tank-keel', 'tank-port', 'tank-stbd', 'tank-aft'] };
plant.heat = { ...plant.heat, deploy: 9 };

// ---- damage control ----
const damage = structuredClone(cutter.damage);
damage.switchboards = ['eng-control'];
for (const k of ['patch', 'toolkit', 'suit']) damage.kits[k].rooms = ['ops-locker', 'armoury'];
damage.kinds.fire.rooms = ['crew-quarters', 'galley', 'mess', 'eng-control', 'bridge', 'workshop'];
damage.kinds.electrical.rooms = ['eng-control', 'bridge', 'workshop'];
damage.kinds.leak.rooms = ['passage-up', 'passage-low', 'eng-control'];

// ---- crew ----
// The bridge is the carrier's bridge set (sets/bridge.mjs), laid out from the helm: the helm forward under the windows,
// a couch either side, the command dais aft. Eight crew and twelve marines; berths for six prize crew.
const helm = { room: 'bridge', at: [0, -23.5], eye: [0, UP + 1.3, -23.65] };
const couches = { pilot: [0, -23.5], gunner: [4, -21.5], commander: [-4, -21.5] };
const st = (room, at, yaw, pose, dept, post) => ({ room, at, yaw, pose, dept, post, watch: 'on' });
const stations = [
  st('bridge', [0, -17], 0, 'sitChair', 'command', 'Captain'),
  st('bridge', couches.gunner, 0, 'sitChair', 'crew', 'Gunner'),
  st('bridge', couches.commander, 0, 'sitChair', 'command', 'First officer'),
  st('eng-control', [0, 24.6], 3.14159, 'workTable', 'engineering', 'Engineer'),
  st('workshop', [-3.2, 8], 1.5708, 'workTable', 'engineering', 'Bosun'),
  st('sickbay', [-3.2, -4], 1.5708, 'workTable', 'crew', 'Surgeon'),
  st('galley', [-3.2, 4.7], 1.5708, 'workTable', 'crew', 'Cook'),
  st('mess', [3.2, 7.5], -1.5708, 'workTable', 'flight', 'Fighter pilot'),
  st('ready-room', [0, -19], 3.14159, 'sitChair', 'crew', 'Marine sergeant'),
  st('ready-room', [-3, -21], 0, 'sitChair', 'crew', 'Marine'),
  st('ready-room', [3, -21], 0, 'sitChair', 'crew', 'Marine'),
];
const routes = { about: cutter.routes.about, lines: [{ name: 'Bridge', to: 'bridge', color: '#58b0ff' }, { name: 'Engineering', to: 'eng-control', color: '#ff9a30' }, { name: 'Airlock', to: 'airlock', color: '#e8d84a' }, { name: 'Ready room', to: 'ready-room', color: '#ff6a50' }] };

// Her fighter (design/PLAYABLE.md, "The frigates' fighters"): one of the carrier's own fighters, clamped radiators
// spread in a shallow bay under her belly, aft under the lower passage's end, her canopy up in it. `at` is the
// fighter's origin in this ship's frame (her canopy's top `gap` under the bay's roof), `clamps` where the two arms come
// down onto her back, `drop` how far she falls clear on her jets before her drive lights, `hatch` the floor hatch over her canopy (deck, [x, z]) that takes
// her pilot down into her (main.mjs, the frigate's page). Her pilot is the post
// "Fighter pilot", on repairs until she flies.
const BAY = { roof: -4.4, gap: 0.12, z: 8 }, FTOP = 1.48; // the fighter's canopy top over her origin (fighter.glb)
const rider = { kind: 'fighter', number: 14, at: [0, r1(BAY.roof - BAY.gap - FTOP), BAY.z], yaw: 0, roof: BAY.roof, clamps: [BAY.z - 3.2, BAY.z + 2.6], drop: 16, hatch: { deck: 2, at: [0, 6.6] } };

const com = [0, 0, 4];
const L = {
  about: 'The Shrike as data, built by tools/shrike.mjs: a boarding frigate that lies at a carrier\'s frigate mooring. Metres, the ship\'s frame (x starboard, y up, -z the bow). Two weightless decks, no drums, hangar or fighters. `envelope` is her outside with the radiators folded and the collar run in (what has to fit the mooring), `dock` her boarding port, `collar` the breaching collar on her bow, `tow` her tow winches. The entries the carrier\'s layout also has mean what they mean there (CLAUDE.md, "What the layout holds").',
  blurb: "A prototype: the Shrike, a boarding frigate of 70 m that lies at the carrier's port mooring. Two weightless decks: the bridge, quarters and workshops above, the marines' assault lock, armoury, brig and sick bay below, and a breaching collar in her bow to cut into a prize. Tow booms aft to bring one home. Take her helm, man her turret, and open the cutaway to see behind every wall.",
  name: 'Shrike', class: 'frigate', version: 1, length: Z1 - Z0, mass: MASS, com,
  sections: [{ id: 'bow', type: 'bow', z: [Z0, -15], w: 13, h: 11, mass: 900e3 }, { id: 'midships', type: 'midships', z: [-15, 22.4], w: 14, h: 11.5, mass: 1500e3 }, { id: 'stern', type: 'stern', z: [22.4, Z1], w: 14, h: 11.5, mass: 1000e3 }],
  decks, hull, compartments: comps, doors, ladders,
  helm, couches, dock, collar, tow, rider, spawn: { deck: 2, at: [0, -6], yaw: 0 },
  thrusters, mounts,
  stations, routes, damage, weapons, integrity, plant,
};
L.envelope = envelopeOf(L, [[0, collar.at[1], collar.at[2] - collar.len], [-tow.at[0] - 0.6, tow.at[1] + 0.8, tow.at[2] - tow.len]]);

const problems = checks(L, { floors, roomH: ROOM_H });
summary(L, Z0, Z1);
const index = indexFor('Shrike', 'tools/shrike.mjs writes them and this file. She has no career, watch bill or voices of her own (career.json, watches.json, voices.json are optional).', { ship: ['blurb', 'collar', 'tow', 'rider'] });
await writeShip('shrike', L, index, problems);
