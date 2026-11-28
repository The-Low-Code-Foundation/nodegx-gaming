// The Skua, the carrier's two-seat torpedo bomber, as data (design/PLAYABLE.md, "The Skua"; the 28 November 2026 design
// review, D4 and D5). tools/carrier-v2.mjs calls `skuaSpec` and writes what it returns as the layout's `skua` entry
// (ships/carrier/skua.json), beside the fighter's; tools/blender/skua_build.py builds her model from it.
//
// She is the fighter's bigger sister: the same flight model (src/carrier/flight.mjs), the same hangar, the same lane
// home, so this starts from the fighter's entry and changes what differs. 15 m long, 4.4 m wide with her radiators
// folded, 20 t empty and 26 t with four 1.5 t Mattock torpedoes on rails under her belly, two a side. A 480 kN drive
// (1.9 g loaded, 2.5 g empty), a half turn about 1.8 times the fighter's (8.3 s against 4.7 s, flown on the aim), 3,600 kg of jet gas. Two seats: the pilot forward under the
// canopy (the fighter's own cockpit, moved forward), the gunner aft in a ball turret with twin light cannon over the rear
// half of the sky. No forward guns.
//
// Frame: her own, as the fighter's: metres, x starboard, y up, -z the nose; the origin is her middle.

const r2 = (x) => Math.round(x * 100) / 100;

/** The Skua's layout entry, from the fighter's (`fighter`, the layout's entry, already fitted to the hangar). */
export function skuaSpec(fighter) {
  const MASS = 26000, EMPTY = 20000, MATTOCK = 1500;
  // Her cockpit is the fighter's, 4 m further forward: the eye, the screens and the canopy all move with it.
  const COCKPIT_DZ = -4.0;
  // Jet blocks: bow and stern at the height of her centre of mass (pure slides and yaws), and roll jets at the tips of
  // her radiators (as the fighter's), which spread 4 m out to either side.
  const blocks = [
    { name: 'bow', at: [0, 0.1, -5.9], pan: 0 },
    { name: 'stern', at: [0, 0.1, 5.4], pan: 0 },
    { name: 'port radiator', at: [-3.9, 1.12, 0.9], pan: -0.85 },
    { name: 'starboard radiator', at: [3.9, 1.12, 0.9], pan: 0.85 }
  ];
  const nozzles = [
    ['B_up', 0, [0, 1, 0], 'rcs', 0.55], ['B_dn', 0, [0, -1, 0], 'rcs', 0.55], ['B_l', 0, [-1, 0, 0], 'rcs', 1.0], ['B_r', 0, [1, 0, 0], 'rcs', 1.0],
    ['B_fwd', 0, [0, 0, -1], 'rcs', 1.5],
    ['S_up', 1, [0, 1, 0], 'rcs', 1.0], ['S_dn', 1, [0, -1, 0], 'rcs', 1.0], ['S_l', 1, [-1, 0, 0], 'rcs', 1.3], ['S_r', 1, [1, 0, 0], 'rcs', 1.3],
    ['L_up', 2, [0, 1, 0], 'tip', 0.3], ['L_dn', 2, [0, -1, 0], 'tip', 0.3], ['R_up', 3, [0, 1, 0], 'tip', 0.3], ['R_dn', 3, [0, -1, 0], 'tip', 0.3]
  ];
  // The model's thruster quads, where the bow and stern blocks' nozzles come out (the Blender script puts one at each).
  const rcs = [];
  for (const z of [-5.9, 5.4]) for (const y of [0.6, -0.6]) for (const x of [-1.75, 1.75]) rcs.push({ at: [x, y, z] });
  // The four Mattocks: an inner and an outer rail a side under her belly, each a 5.4 m torpedo hung from a pylon.
  // Fired in this order (outer first: the inner ones are tucked up out of the way of the outer's drop).
  const rails = [[-1.55, -1.38, 1.3], [1.55, -1.38, 1.3], [-0.62, -1.56, 0.8], [0.62, -1.56, 0.8]];
  const S = {
    about: 'The Skua, the carrier\'s two-seat torpedo bomber (src/carrier/fighter.mjs flies her when her pad\'s `craft` is `skua`; tools/skua.mjs writes this entry; tools/blender/skua_build.py her model, assets/carrier/skua.glb). The fighter\'s entry with what differs: `mass` loaded (`empty` with no torpedoes: she gets lighter, so quicker, with each one she fires), `size`, `ride` (her pad height off the floor, on her longer gear), `thrusters`, `flight` (the same flight model; `tank` 5 t of drive propellant and 3.6 t of jet gas), `collide`, `damage`, `repair`, and her own: `turret` (the gunner\'s ball: where, how far it trains, its guns), `mattock` (the torpedoes: rails, lock, motor, what they do), `rearm` (seconds on the pad: tanks, then a rail at a time) and `eye` (the pilot\'s, as the model\'s).',
    kind: 'skua',
    name: 'Skua',
    mass: MASS,
    empty: EMPTY,
    size: [4.4, 2.3, 15],
    ride: 1.95,
    g: { ...fighter.g, tolerate: 4.0 },
    com: [0, 0, 0],
    cockpitDz: COCKPIT_DZ,
    thrusters: { main: [{ at: [0, 0, 6.6], r: 0.95, force: 480000 }], rcsForce: 34000, rcs },
    flight: {
      ...structuredClone(fighter.flight),
      about: 'How she flies (src/carrier/flight.mjs): the fighter\'s flight model and attitude hold with her own mass, inertia, jets and tanks. 26 t loaded: 1.9 g on the drive; a half turn flown on the aim takes about 8.3 s (the fighter, measured the same way: 4.7 s; the design review asked 4.5 s against the fighter\'s 2 s, which this flight model\'s attitude hold does not give either of them), slower to roll. Each Mattock fired takes 1.5 t off and the jets and drive push her harder for it.',
      hold: { ...fighter.flight.hold, wmax: [0.95, 0.85, 1.3], keyRate: 0.55, rollRate: 0.8 },
      inertia: [430000, 470000, 72000],
      com: [0, 0.05, 0],
      nozzle: [0, 0, 7.5],
      tank: { main: 5000, rcs: 3600 },
      force: { rcs: 34000, tip: 16000 },
      blocks,
      nozzles,
      alloc: structuredClone(fighter.flight.alloc),
      opposed: structuredClone(fighter.flight.opposed)
    },
    launch: { ...fighter.launch, accel: 6 },
    landing: { ...structuredClone(fighter.landing), speed: 25 },
    eye: [0, 1.02, r2(-0.32 + COCKPIT_DZ)],
    chase: [0, 5.5, 30], // the view from behind her (fighter.mjs `placeCamera`): she is half again a fighter's length
    collide: {
      ...structuredClone(fighter.collide),
      spheres: [[0, 0, -6.3, 1.2], [0, 0.3, -3.9, 1.6], [0, 0.1, -0.6, 1.9], [0, 0.1, 2.6, 1.9], [0, 0, 5.8, 1.4], [0, 1.5, 4.3, 0.95], [0, -1.4, 1.0, 1.4]]
    },
    turret: {
      about: 'The gunner\'s ball turret on her back, aft (src/carrier/skua-crew.mjs): `at` its centre in her frame, `r` the ball\'s radius, `rest` where it lies trained with nothing to shoot (radians of train from dead aft), `train` how far either side of dead aft it turns (radians: the rear half of the sky and a little more) and `elev` [down, up] radians it elevates (her own back is under it), `slew` rad/s. `eye` the gunner\'s eye in the ball\'s frame (looking down the guns), `muzzles` in the guns\' frame. `gun`: twin light cannon, rounds at `shell` m/s on top of her velocity, one every `every` s from each barrel, `spread` radians, gone after `range` m, doing `damage` a hit (to a fighter or a ship alike, as the fighter\'s cannon); `rounds` in the drums, refilled on the pad. `ai`: the AI gunner (when you fly her): it engages only what is behind her beam (`rear`: cos of the angle off dead aft) inside `reach` m, picks by how soon each comes within `close` m (missiles homing on her first, then a foe lined up on her at `lined` times its worth), sticks to its target unless another is `switch` times as urgent, and fires `burst` s bursts with `pause` s between, once laid within `laid` radians.',
      at: [0, 1.5, 4.3], r: 0.72, rest: 0, train: 1.75, elev: [-0.18, 1.45], slew: 2.2,
      eye: [0, 0.12, 0.18], muzzles: [[-0.22, 0, -1.95], [0.22, 0, -1.95]],
      gun: { shell: 1050, every: 0.09, spread: 0.0035, range: 1800, damage: 2.2, rounds: 900 },
      ai: { reach: 1800, rear: -0.15, close: 400, lined: 0.45, switch: 1.6, burst: 1.4, pause: 0.5, laid: 0.03, react: 0.6 }
    },
    mattock: {
      about: 'The Mattock torpedo (src/carrier/weapons/mattocks.mjs; design D5: it locks a part and guides itself). `count` on `rails` (her frame, fired in that order), `mass` kg each. Hold the nose within `cone` radians of a ship inside `range` m for `lock` s and it locks the aim point under the pip (the ship\'s layout `aims`: src/core/aims.mjs), the one nearest the nose within `pip` radians of it (or the nearest at all). Fired, it drops `push` m/s off the rail and lights after `drop` s, burns at `accel` m/s² for `burn` s by proportional navigation to the locked point (as weapons/torpedoes.mjs: weaving across its line inside `terminal` m, steadying inside `settle` m), goes off within `fuse` m of the point or on meeting the ship, and is gone after `life` s. Point defence sees it only inside `pdRange` m, and a round must pass `pdHit` times as near it as a torpedo to take it (it must strike its body, 0.25 m round). Shot inside `carry` m of its point it still lands: its pieces carry on into the part. A hit puts one hit on the part it was locked on (src/core/aims.mjs) and `hull` on the ship\'s hull. On the pad the deck crew hang a new one on a rail every `reload` s (`rearm`).',
      count: 4, mass: MATTOCK, rails,
      length: 5.4, radius: 0.25,
      lock: 3, range: 6000, cone: 0.07, pip: 0.05,
      push: 3, drop: 1.2, accel: 45, burn: 30, life: 55, terminal: 1300, settle: 350, jink: 30, fuse: 4, pdRange: 1000, pdHit: 0.06, carry: 150, hull: 45, reload: 12
    },
    rearm: { tanks: 6, mattock: 12, cheap: 70 }
  };
  // Her parts and what a hit does (src/carrier/fighter-damage.mjs, as the fighter's): 2.2 times the fighter's hull, an
  // armoured cockpit and turret, and the torpedo rails a weak spot while they are loaded (`armourLoaded`: a hit on them
  // with Mattocks hung there does that much more, and under `rails.cook` of their health the release gear is wrecked:
  // nothing leaves them until the deck crew have mended them, weapons/mattocks.mjs `fireMattock`).
  S.damage = {
    ...structuredClone(fighter.damage),
    hull: 2.2,
    rails: { cook: 0.5 },
    decals: 40,
    parts: [
      { id: 'cockpit', name: 'Cockpit and canopy', short: 'CKPT', does: 'cockpit', hp: 34, armour: 0.45, shapes: [{ box: [0, 0.4, -4.4, 1.05, 1.0, 2.6] }] },
      { id: 'turret', name: 'Ball turret', short: 'TURRET', does: 'guns', hp: 18, armour: 0.45, shapes: [{ ball: [0, 1.5, 4.3, 0.8] }] },
      { id: 'drive', name: 'Main drive', short: 'DRIVE', does: 'drive', hp: 26, shapes: [{ box: [0, 0, 6.2, 0.95, 0.95, 1.3] }] },
      { id: 'tank-main', name: 'Propellant tank (port)', short: 'FUEL', does: 'tank', tank: 'main', hp: 16, shapes: [{ cyl: [-1.5, -0.3, -1.6, 3.6, 0.5] }] },
      { id: 'tank-rcs', name: 'Jet gas tank (starboard)', short: 'GAS', does: 'tank', tank: 'rcs', hp: 14, shapes: [{ cyl: [1.5, -0.3, -1.6, 3.6, 0.5] }] },
      { id: 'jets-bow', name: 'Bow jets', short: 'J-BOW', does: 'jets', block: 0, hp: 5, shapes: [{ box: [-1.75, 0, -5.9, 0.3, 0.9, 0.35] }, { box: [1.75, 0, -5.9, 0.3, 0.9, 0.35] }] },
      { id: 'jets-stern', name: 'Stern jets', short: 'J-AFT', does: 'jets', block: 1, hp: 5, shapes: [{ box: [-1.75, 0, 5.4, 0.3, 0.9, 0.35] }, { box: [1.75, 0, 5.4, 0.3, 0.9, 0.35] }] },
      { id: 'jets-port', name: 'Port roll jets', short: 'J-L', does: 'jets', block: 2, hp: 4, shapes: [{ box: [-3.9, 1.12, 0.9, 0.35, 0.4, 2.1] }] },
      { id: 'jets-stbd', name: 'Starboard roll jets', short: 'J-R', does: 'jets', block: 3, hp: 4, shapes: [{ box: [3.9, 1.12, 0.9, 0.35, 0.4, 2.1] }] },
      { id: 'rad-port', name: 'Port radiator', short: 'RAD-L', does: 'radiator', hp: 6, shapes: [{ box: [-2.45, 1.12, 0.9, 1.5, 0.12, 2.1] }] },
      { id: 'rad-stbd', name: 'Starboard radiator', short: 'RAD-R', does: 'radiator', hp: 6, shapes: [{ box: [2.45, 1.12, 0.9, 1.5, 0.12, 2.1] }] },
      { id: 'rails', name: 'Torpedo rails', short: 'RAILS', does: 'rails', hp: 20, armourLoaded: 1.6, shapes: [{ box: [0, -1.45, 1.0, 1.85, 0.35, 2.9] }] }
    ]
  };
  // Mending her on her pad (src/carrier/fighter-repair.mjs): the fighter's crews and drones, and the turret and the rails.
  S.repair = { ...structuredClone(fighter.repair), per: { ...fighter.repair.per, guns: 50, rails: 45, cockpit: 75, drive: 85 }, inside: ['cockpit', 'guns', 'drive'], order: ['tank', 'cockpit', 'drive', 'rails', 'jets', 'guns', 'radiator'] };
  return S;
}

/** The raider's aim points (weapons/raid.mjs, a Rook corvette: ships.mjs `corvette()`, nose -z, 87 m from z -50 to 37).
 *  The format is src/core/aims.mjs's: any ship's layout can declare the same. One hit on her drive leaves her dead in
 *  space; two parts out and she is disabled (she strikes); three on her keel break her up. */
export function raiderAims() {
  return {
    about: 'Where a Mattock can be locked on her and what hits do (src/core/aims.mjs; any ship\'s layout can declare its own `aims`). `points`: each `id`, `name`, `short`, `does` (what it is: `drive`, `turret` with `index` the turret, `tubes`, `bridge`, `pdc`, `racks`, or `hull`, her keel or spine), `at` in her frame, `r` metres (the pip finds it within that of the line; a hit within twice that is on it) and `hits` to put it out. `disable`: with that many parts out (the keel not counted) she is disabled, a prize; a `sinks` part put out breaks her up.',
    disable: 2,
    points: [
      { id: 'drive', name: 'Drive', short: 'DRIVE', does: 'drive', at: [0, 1.5, 36], r: 6, hits: 1 },
      { id: 'turret-fore', name: 'Forward turret', short: 'TUR-F', does: 'turret', index: 0, at: [0, 7.7, -22], r: 3.5, hits: 1 },
      { id: 'turret-aft', name: 'After turret', short: 'TUR-A', does: 'turret', index: 1, at: [0, 7.7, 24], r: 3.5, hits: 1 },
      { id: 'bridge', name: 'Bridge tower', short: 'BRIDGE', does: 'bridge', at: [0, 9, 8], r: 4.5, hits: 1 },
      { id: 'tubes', name: 'Torpedo room', short: 'TUBES', does: 'tubes', at: [0, -1.5, -36], r: 5, hits: 1 },
      { id: 'keel', name: 'Keel', short: 'KEEL', does: 'hull', sinks: true, at: [0, 0, 2], r: 9, hits: 3 }
    ]
  };
}
