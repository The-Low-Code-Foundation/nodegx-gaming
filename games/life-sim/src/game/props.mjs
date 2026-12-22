// What is in a Sim's hands, on the table and on the hob (round 10, the playtesters' realism list: "the avatar has nothing in
// her hands", "eating animation is weird"), the eating motion, and the parts of things that move while used (the
// fridge door, the TV picture, the shower water: world.mjs `moving`).
//
// An offer says what shows (actions.mjs): `hand` (in the right hand), `table` (on the table in front of a Sim who sits,
// or on top of the thing they stand at), `steps` (one action in parts: open the fridge, then eat what came out of it).
// Life (life.mjs) says what each Sim is showing now (`showing`); this file draws it.
import * as THREE from 'three';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });
const mesh = (geometry, material, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) => {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  return m;
};
const group = (...children) => {
  const g = new THREE.Group();
  g.add(...children);
  return g;
};
const M = {
  steel: std(0xc8ccd2, { metalness: 0.7, roughness: 0.3 }),
  white: std(0xfbfbf8, { roughness: 0.35 }),
  bread: std(0xe7c27d),
  crust: std(0xc98a3c),
  lettuce: std(0x6cbf4f),
  tomato: std(0xd9433b),
  cheese: std(0xf6d24a),
  juice: std(0xf29a1e, { transparent: true, opacity: 0.85 }),
  glass: std(0xdff2fb, { transparent: true, opacity: 0.35, roughness: 0.1 }),
  cocoa: std(0x6b3f22),
  mug: std(0xd8574a),
  phone: std(0x1c1e22, { roughness: 0.3 }),
  screen: new THREE.MeshBasicMaterial({ color: 0x6fb7ff }),
  cover: std(0x2f6fd0),
  pages: std(0xfff8e8, { roughness: 0.9 }),
  pan: std(0x2a2b2e, { metalness: 0.4, roughness: 0.4 }),
  stew: std(0xc8662e),
  pizza: std(0xf2c14e),
  pepperoni: std(0xb83a2a),
  teat: std(0xe8c48a, { roughness: 0.7 }),
  teatRing: std(0x7fb8e8),
  skin: std(0xf1c6a8, { roughness: 0.6 }),
  cheek: std(0xf2a0a0, { roughness: 0.7 }),
  eye: std(0x2a2020),
  mouth: std(0xd06a72),
  sponge: std(0xe8c48a, { roughness: 0.8 }),
  icing: std(0xf7c6d9, { roughness: 0.4 }),
  candle: std(0x7fb8e8),
  flame: new THREE.MeshBasicMaterial({ color: 0xffc94a }),
  // Round 19.
  guitarWood: std(0xc8843c, { roughness: 0.45 }),
  guitarDark: std(0x3b2a20, { roughness: 0.5 }),
  wafer: std(0xd9a25a, { roughness: 0.8 }),
  scoop: std(0xf3b6c8, { roughness: 0.6 }),
  paper: std(0xffffff, { roughness: 0.95, side: THREE.DoubleSide }),
  soil: std(0x4a3222, { roughness: 1 }),
  pot: std(0xb8643c, { roughness: 0.9, side: THREE.DoubleSide }),
  hole: std(0x2e1f15, { roughness: 1 }),
  sprout: std(0x6fae3c, { roughness: 0.7 }),
  packet: std(0xe7c24a, { roughness: 0.8 }),
  packetBand: std(0x3f8a3a, { roughness: 0.8 }),
  handle: std(0xd23b3b, { roughness: 0.5 })
};

// Each prop in metres, made to sit in a right hand whose palm faces the body's middle: its origin is where the fingers
// close round it. `hold` places it in the hand bone's own frame (tuned by eye on round 10's shots).
const PROPS = {
  // Round 19: a busker's guitar, about a metre long: its body round the origin, the neck along +X, the strings' face +Y.
  guitar: () => {
    const body = (r, x) => mesh(new THREE.CylinderGeometry(r, r, 0.1, 18), M.guitarWood, [x, 0, 0]);
    return group(
      body(0.19, -0.1), body(0.15, 0.13),
      mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 16), M.guitarDark, [0.05, 0.051, 0]),
      mesh(new THREE.BoxGeometry(0.46, 0.035, 0.055), M.guitarDark, [0.48, 0.03, 0]),
      mesh(new THREE.BoxGeometry(0.15, 0.03, 0.08), M.guitarDark, [0.77, 0.03, 0]),
      mesh(new THREE.BoxGeometry(0.04, 0.012, 0.1), M.guitarDark, [-0.17, 0.052, 0]),
      ...[-0.015, -0.005, 0.005, 0.015].map((z) => mesh(new THREE.BoxGeometry(0.88, 0.003, 0.002), M.steel, [0.28, 0.06, z]))
    );
  },
  // Round 19: an ice cream in a cone (held as a glass is: its axis +Y).
  iceCream: () => group(mesh(new THREE.ConeGeometry(0.03, 0.11, 12).rotateX(Math.PI), M.wafer, [0, 0.005, 0]), mesh(new THREE.SphereGeometry(0.036, 14, 10), M.scoop, [0, 0.075, 0])),
  // Round 19: paper snowflakes on the table, and the scissors.
  // The ones done lie on the table; one is being cut, held up in the left hand, the scissors in the right (`WORKED`).
  // Its frame is the Sim's (+X their left, +Z away from them), on the table top.
  snowflakes: () => {
    const done = [[0.16, 0.1, 0.05], [0.2, -0.02, 0.045], [-0.2, 0.08, 0.05], [-0.16, -0.04, 0.04]].map(([x, z, r], i) => mesh(new THREE.CircleGeometry(r, 6), M.paper, [x, 0.003 + i * 0.001, z], [-Math.PI / 2, 0, i * 0.4]));
    const paper = mesh(new THREE.CircleGeometry(0.06, 6), M.paper, [0.03, 0.13, 0.02], [0.64, 0, 0]);
    paper.name = 'paper';
    // Scissors: two halves turning about the pivot, the blades along +X into the paper's edge, opening out of its plane.
    const half = (sign) => {
      const h = group(mesh(new THREE.BoxGeometry(0.065, 0.003, 0.011), M.steel, [0.034, 0, 0]), mesh(new THREE.TorusGeometry(0.012, 0.004, 6, 12), M.handle, [-0.03, sign * 0.012, 0], [Math.PI / 2, 0, 0]));
      h.name = sign > 0 ? 'bladeA' : 'bladeB';
      return h;
    };
    const scissors = group(half(1), half(-1));
    scissors.name = 'scissors';
    scissors.position.set(-0.05, 0.13, 0.02);
    scissors.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0.6, -0.8), new THREE.Vector3(0, 0.8, 0.6)));
    return group(...done, paper, scissors);
  },
  // Round 19: planting seeds: a pot of soil set down at the flower bed (as high as a kneeling Sim's hands work), with
  // holes and two seedlings, and the seed packet (in the left hand: `WORKED`). On the ground, in the Sim's frame.
  seeds: () => {
    const packet = group(mesh(new THREE.BoxGeometry(0.07, 0.1, 0.006), M.packet), mesh(new THREE.BoxGeometry(0.071, 0.03, 0.007), M.packetBand, [0, 0.025, 0]));
    packet.name = 'packet';
    packet.position.set(0.09, 0.5, -0.12);
    packet.rotation.set(-0.5, 0.3, 0.4);
    const top = 0.335;
    return group(
      mesh(new THREE.CylinderGeometry(0.19, 0.14, 0.34, 20, 1, true), M.pot, [0, 0.17, 0]),
      mesh(new THREE.TorusGeometry(0.19, 0.014, 6, 24), M.pot, [0, 0.34, 0], [Math.PI / 2, 0, 0]),
      mesh(new THREE.CircleGeometry(0.185, 20), M.soil, [0, top, 0], [-Math.PI / 2, 0, 0]),
      ...[[-0.08, 0.05], [0.02, 0.09], [0.1, 0.03]].map(([x, z]) => mesh(new THREE.CircleGeometry(0.016, 10), M.hole, [x, top + 0.002, z], [-Math.PI / 2, 0, 0])),
      ...[[0.08, -0.06], [-0.1, -0.04]].map(([x, z]) => group(mesh(new THREE.CylinderGeometry(0.002, 0.003, 0.05, 5), M.sprout, [x, top + 0.025, z]), mesh(new THREE.SphereGeometry(0.012, 6, 4), M.sprout, [x - 0.01, top + 0.05, z], [0, 0, 0.6]), mesh(new THREE.SphereGeometry(0.012, 6, 4), M.sprout, [x + 0.01, top + 0.05, z], [0, 0, -0.6]))),
      packet
    );
  },

  fork: () => group(mesh(new THREE.BoxGeometry(0.016, 0.006, 0.11), M.steel, [0, 0, 0.02]), mesh(new THREE.BoxGeometry(0.03, 0.006, 0.035), M.steel, [0, 0, 0.09]), mesh(new THREE.SphereGeometry(0.024, 10, 8), M.stew, [0, 0.012, 0.1])),
  sandwich: () => group(mesh(new THREE.BoxGeometry(0.1, 0.012, 0.09), M.bread, [0, -0.02, 0.04]), mesh(new THREE.BoxGeometry(0.104, 0.008, 0.094), M.lettuce, [0, -0.01, 0.04]), mesh(new THREE.BoxGeometry(0.1, 0.006, 0.09), M.tomato, [0, -0.003, 0.04]), mesh(new THREE.BoxGeometry(0.1, 0.012, 0.09), M.bread, [0, 0.007, 0.04])),
  glass: () => group(mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.11, 14), M.glass), mesh(new THREE.CylinderGeometry(0.028, 0.025, 0.08, 14), M.juice, [0, -0.012, 0])),
  mug: () => group(mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.09, 14), M.mug), mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.005, 14), M.cocoa, [0, 0.043, 0]), mesh(new THREE.TorusGeometry(0.025, 0.007, 6, 12), M.mug, [0.045, 0, 0], [0, 0, Math.PI / 2])),
  phone: () => group(mesh(new THREE.BoxGeometry(0.07, 0.008, 0.145), M.phone), mesh(new THREE.PlaneGeometry(0.062, 0.13), M.screen, [0, 0.0045, 0], [-Math.PI / 2, 0, 0])),
  // Round 20: a small camera: the lens looks along +Z, away from the face; the back's screen is on -Z.
  camera: () => group(mesh(new THREE.BoxGeometry(0.115, 0.068, 0.03), M.phone), mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.03, 20), M.steel, [-0.012, 0, 0.028], [Math.PI / 2, 0, 0]), mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.004, 20), M.screen, [-0.012, 0, 0.044], [Math.PI / 2, 0, 0]), mesh(new THREE.PlaneGeometry(0.08, 0.05), M.screen, [0, 0, -0.0155], [0, Math.PI, 0])),
  // Open, its spine along Z, the pages up (+Y) in a shallow V.
  book: () => group(
    mesh(new THREE.BoxGeometry(0.12, 0.014, 0.17), M.pages, [-0.062, 0.012, 0], [0, 0, 0.14]), mesh(new THREE.BoxGeometry(0.12, 0.014, 0.17), M.pages, [0.062, 0.012, 0], [0, 0, -0.14]),
    mesh(new THREE.BoxGeometry(0.13, 0.004, 0.18), M.cover, [-0.065, 0.002, 0], [0, 0, 0.14]), mesh(new THREE.BoxGeometry(0.13, 0.004, 0.18), M.cover, [0.065, 0.002, 0], [0, 0, -0.14])
  ),
  // A slice of bread to feed the ducks with (round 11).
  bread: () => group(mesh(new THREE.BoxGeometry(0.1, 0.014, 0.1), M.bread, [0, 0, 0.04]), mesh(new THREE.BoxGeometry(0.104, 0.016, 0.012), M.crust, [0, 0, 0.094]), mesh(new THREE.BoxGeometry(0.012, 0.016, 0.1), M.crust, [0.05, 0, 0.04]), mesh(new THREE.BoxGeometry(0.012, 0.016, 0.1), M.crust, [-0.05, 0, 0.04])),
  pizzaSlice: () => {
    const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-0.06, 0.16), new THREE.Vector2(0.06, 0.16)]);
    const slice = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false }), M.pizza, [0, 0, 0], [Math.PI / 2, 0, 0]);
    return group(slice, mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.004, 10), M.pepperoni, [0, 0.003, 0.08]), mesh(new THREE.BoxGeometry(0.12, 0.02, 0.02), M.crust, [0, -0.004, 0.16]));
  },
  // On a table or a hob.
  plate: () => group(mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.015, 24), M.white), mesh(new THREE.SphereGeometry(0.06, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.stew, [0, 0.008, 0]), mesh(new THREE.SphereGeometry(0.03, 10, 8), M.lettuce, [0.05, 0.015, 0.03])),
  pizzaPlate: () => group(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 24), M.crust), mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.014, 24), M.pizza, [0, 0.004, 0]), ...[[0.05, 0.03], [-0.06, 0.04], [0.02, -0.07], [-0.03, -0.02]].map(([x, z]) => mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.016, 10), M.pepperoni, [x, 0.006, z]))),
  // A birthday cake (round 16, phase 6.2): pink icing, three candles lit.
  cakePlate: () => group(
    mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.015, 24), M.white), mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 24), M.sponge, [0, 0.042, 0]), mesh(new THREE.CylinderGeometry(0.113, 0.113, 0.02, 24), M.icing, [0, 0.085, 0]),
    ...[[0.04, 0], [-0.02, 0.035], [-0.02, -0.035]].flatMap(([x, z]) => [mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 8), M.candle, [x, 0.12, z]), mesh(new THREE.SphereGeometry(0.009, 8, 6), M.flame, [x, 0.152, z])])
  ),
  // A baby's bottle of milk (round 12).
  bottle: () => group(mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.12, 14), M.glass), mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 14), M.white, [0, -0.015, 0]), mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 14), M.teatRing, [0, 0.065, 0]), mesh(new THREE.ConeGeometry(0.014, 0.035, 10), M.teat, [0, 0.09, 0])),
  // A baby (round 12, baby.mjs): wrapped in a blanket of `colour` with a hood, lying on their back, along X with the
  // head at +X and the face up (+Y). `userData.face(state)`: 'awake' | 'asleep' | 'crying'.
  baby: (colour = '#f4b6c8') => {
    const wrap = std(new THREE.Color(colour), { roughness: 0.85 });
    const body = mesh(new THREE.CapsuleGeometry(0.095, 0.22, 6, 14), wrap, [-0.02, 0, 0], [0, 0, Math.PI / 2]);
    const head = mesh(new THREE.SphereGeometry(0.075, 18, 14), M.skin, [0.2, 0.025, 0]);
    // The hood: the lower part of a sphere round the head, so the face looks out of it.
    const hood = mesh(new THREE.SphereGeometry(0.09, 18, 12, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.68), wrap, [0.205, 0.02, 0], [0, 0, -0.5]);
    const eyes = [-1, 1].map((s) => mesh(new THREE.SphereGeometry(0.009, 8, 6), M.eye, [0.222, 0.092, s * 0.026]));
    const shut = [-1, 1].map((s) => mesh(new THREE.BoxGeometry(0.004, 0.003, 0.02), M.eye, [0.222, 0.098, s * 0.026]));
    const cheeks = [-1, 1].map((s) => mesh(new THREE.SphereGeometry(0.014, 8, 6), M.cheek, [0.19, 0.088, s * 0.044]));
    const mouth = mesh(new THREE.SphereGeometry(0.008, 8, 6), M.mouth, [0.168, 0.094, 0]);
    const g = group(body, head, hood, mouth, ...eyes, ...shut, ...cheeks);
    g.userData.face = (state) => {
      for (const e of eyes) e.visible = state === 'awake';
      for (const e of shut) e.visible = state !== 'awake';
      mouth.scale.set(state === 'crying' ? 1.8 : 1, 1, state === 'crying' ? 1.6 : 1);
    };
    g.userData.face('awake');
    return g;
  },
  pan: () => group(mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.06, 20, 1, true), M.pan, [0, 0.03, 0]), mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.008, 20), M.pan, [0, 0.004, 0]), mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.01, 20), M.stew, [0, 0.035, 0]), mesh(new THREE.BoxGeometry(0.22, 0.015, 0.03), M.pan, [0.22, 0.05, 0]))
};
// How each sits in the hand: [x, y, z] metres and [rx, ry, rz] radians in the right hand bone's own frame. Measured on
// a Rocketbox Biped (round 10, tests/r10/probe-axes.json): +X runs along the fingers, +Y comes out of the palm, +Z
// points along the thumb. So a cup's axis (its +Y) turns onto +Z; a phone or a book lies on the palm, screen or pages
// up (+Y), its length along the fingers.
const HOLD = {
  fork: [[0.075, 0.03, -0.02], [0, 0, 0]],
  sandwich: [[0.09, 0.035, -0.04], [0, 0, 0]],
  glass: [[0.075, 0.045, 0], [Math.PI / 2, 0, 0]],
  mug: [[0.075, 0.05, 0], [Math.PI / 2, 0, 0]],
  phone: [[0.075, 0.015, 0], [0, Math.PI / 2, 0]],
  book: [[0.08, 0.03, 0.03], [0, Math.PI / 2, 0]],
  pizzaSlice: [[0.08, 0.03, -0.02], [0, 0, 0]],
  bread: [[0.09, 0.03, -0.04], [0, 0, 0]],
  bottle: [[0.075, 0.045, 0], [Math.PI / 2, 0, 0]],
  baby: [[0.06, 0.1, 0.06], [0, 0, 0]],
  iceCream: [[0.075, 0.045, 0], [Math.PI / 2, 0, 0]]
};
// Round 19: held upright whatever the hand does (an ice cream is licked, not drunk like a glass): each frame the prop is
// turned from where the hand holds it until its +Y is up again, about where the fingers close.
const UPRIGHT = new Set(['iceCream']);
// Round 19: a thing in the right hand brought to the face (sim.mjs `grip`, the hand in a frame on `bone` turned as the
// Sim faces: +X their left, +Z forward). The ice cream: thumb up, fingers round the cone, the scoop raised to the lips
// and lowered again (`move`'s fourth number keeps it a moment at each end).
const BROUGHT = {
  iceCream: { bone: 'ls_head', hands: [{ side: 'right', at: [-0.075, -0.17, 0.21], pole: [-0.6, -1, -0.2], fingers: [1, 0, 0], palm: [0, 0, -1], curl: 50, thumb: 20, move: [[0, 0.957, -0.29], 0.094, 0.2, 1.6] }] }
};
// Round 20: the camera, held by both hands: between their fingertips each frame, looking the way the Sim looks.
const BETWEEN = new Set(['camera']);
function between(object, sim) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Quaternion();
  const tip = (side, v) => sim.body.outer.getObjectByName(`Bip01_${side}_Finger11`)?.getWorldPosition(v);
  return () => {
    if (!tip('L', a) || !tip('R', b)) return;
    object.position.copy(object.parent.worldToLocal(a.add(b).multiplyScalar(0.5)));
    object.quaternion.copy(object.parent.getWorldQuaternion(p).invert().multiply(sim.group.getWorldQuaternion(q)));
  };
}
function upright(object) {
  const base = object.quaternion.clone(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), p = new THREE.Quaternion();
  return () => {
    object.quaternion.copy(base);
    object.getWorldQuaternion(q);
    const turn = new THREE.Quaternion().setFromUnitVectors(up.clone().set(0, 1, 0).applyQuaternion(q), up.set(0, 1, 0));
    object.quaternion.copy(object.parent.getWorldQuaternion(p).invert().multiply(turn.multiply(q)));
  };
}
// Round 19: a thing played in both hands in front of the body. It hangs from `bone` (so it moves with the body), put in
// the Sim's own frame (x: their left, y: up, z: forward): its origin `at` [x, y] (z is fitted: just clear of the belly
// by `gap`, sampled on its back, `back`), its `neck` and `face` directions. The hands (sim.mjs `grip`) are in its own
// frame (+X along the neck, +Y out of the strings, +Z the neck's lower edge): the left wrist under the neck with the
// fingers round it, the right over the sound hole, strumming.
// Round 19: things on the table or the ground that the hands work at (sim.mjs `grip`, the hands in the thing's own
// frame: the Sim's, +X their left, +Z away from them). `ground`: put on the ground that far ahead (else on the table, as
// a plate is), or to a side if the thing they use is there (`radius`: the prop's own). `delay`: seconds before the hands go to it (sitting down first). `lean`: a pose (sim.mjs `hold`) to
// reach it. `tick`: what moves on it meanwhile.
const LEAN_DOWN = [['spine', [1, 0, 0], 6], ['chest', [1, 0, 0], 6], ['upperChest', [1, 0, 0], 6], ['neck', [1, 0, 0], 4]];
const WORKED = {
  snowflakes: {
    delay: 1.6, states: ['sit'],
    hands: [
      { side: 'left', at: [0.17, 0.1, 0.0], pole: [1, -0.6, -0.3], fingers: [-1, 0.35, 0.6], palm: [-0.6, -0.8, 0], curl: 22, thumb: 25 },
      { side: 'right', at: [-0.17, 0.1, 0.0], pole: [-1, -0.6, -0.3], fingers: [1, 0.35, 0.6], palm: [0.6, -0.8, 0], curl: 50, thumb: 30 }
    ],
    // The paper and the scissors go where the fingers are: the paper pinched in the left hand's thumb and index, the
    // scissors' rings in the right's, their blades on the paper's edge, snipping; the paper turns as it is cut.
    tick: (o, t, sim) => {
      const tip = (side) => {
        const a = sim.body.outer.getObjectByName(`Bip01_${side}_Finger02`), b = sim.body.outer.getObjectByName(`Bip01_${side}_Finger12`);
        return a && b ? a.getWorldPosition(new THREE.Vector3()).add(b.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5) : null;
      };
      const L = tip('L'), R = tip('R'), paper = o.getObjectByName('paper'), scissors = o.getObjectByName('scissors');
      if (!L || !R || !sim.gripping) return;
      const u = R.clone().sub(L).normalize(), up = new THREE.Vector3(0, 1, 0);
      const w = up.addScaledVector(u, -up.dot(u)).normalize(), n = u.clone().cross(w);
      const centre = L.clone().addScaledVector(u, 0.05).add(R.clone().addScaledVector(u, -0.125)).multiplyScalar(0.5);
      const inv = o.matrixWorld.clone().invert(), local = new THREE.Quaternion().setFromRotationMatrix(inv);
      const put = (obj, at, x, y, z) => {
        obj.position.copy(at).applyMatrix4(inv);
        obj.quaternion.copy(local).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)));
      };
      put(paper, centre, u, w, n);
      paper.rotateZ(t * 0.5);
      const cut = u.clone().negate();
      put(scissors, R.clone().addScaledVector(cut, 0.03), cut, w.clone().cross(cut), w);
      const snip = 0.18 + 0.16 * Math.sin(t * Math.PI * 2 * 1.6);
      o.getObjectByName('bladeA').rotation.z = snip;
      o.getObjectByName('bladeB').rotation.z = -snip;
    }
  },
  seeds: {
    ground: 0.45, radius: 0.21, lean: LEAN_DOWN, delay: 0.7, states: ['interact'],
    hands: [
      { side: 'left', at: [0.12, 0.44, -0.17], pole: [1, -0.4, -0.6], fingers: [-0.3, 0.7, 0.6], palm: [-1, 0, 0], curl: 30, thumb: 20 },
      { side: 'right', at: [-0.04, 0.45, -0.09], pole: [-1, -0.2, -0.6], fingers: [0.1, -1, 0.4], palm: [0, -0.3, -1], curl: 25, thumb: 15, move: [[0, 1, 0], 0.02, 1.1] }
    ]
  }
};
const PLAYED = {
  guitar: {
    bone: 'ls_spine', at: [-0.06, 0.95], neck: [1, 0.55, 0.22], face: [0, 0.15, 1], gap: 0.02,
    back: [[-0.1, -0.05, 0, 0.19], [0.13, -0.05, 0, 0.15], [0.48, 0.012, 0, 0.03]],
    hands: [
      { side: 'left', at: [0.45, 0.02, 0.085], pole: [0.1, -1, -0.4], fingers: [0, 0.62, -0.78], palm: [0, -0.77, -0.63], curl: 42, thumb: 10 },
      { side: 'right', at: [0.03, 0.125, -0.06], pole: [-1, 0.4, -0.6], fingers: [0, -0.35, 1], palm: [0, -1, -0.2], curl: 35, thumb: 10, move: [[0, 0, 1], 0.035, 2.2] }
    ]
  }
};
export const PROP_NAMES = Object.keys(PROPS);
// `name` may carry one setting after a colon: 'baby:#f4b6c8' is a baby in a pink blanket.
const split = (name) => name.split(':');
export const makeProp = (name) => PROPS[split(name)[0]]?.(split(name)[1]) ?? null;

// The eating motion (Rocketbox has no eating clip among its 471): sitting at a table (mc_sitTable), the right arm taken
// from drinking (mc_drink), which brings the hand up to the mouth and down again. One cycle is the drink's length.
const RIGHT_ARM = /^ls_right(Shoulder|UpperArm|LowerArm|Hand|Middle)\./;
export function ensureEatClip(clips) {
  if (clips.mc_eat || !clips.mc_sitTable || !clips.mc_drink) return !!clips.mc_eat;
  const sit = clips.mc_sitTable, drink = clips.mc_drink;
  const tracks = [...sit.tracks.filter((t) => !RIGHT_ARM.test(t.name)).map((t) => t.clone().trim(0, drink.duration)), ...drink.tracks.filter((t) => RIGHT_ARM.test(t.name)).map((t) => t.clone())];
  clips.mc_eat = new THREE.AnimationClip('mc_eat', drink.duration, tracks);
  return true;
}

// Draws what every Sim is showing, and runs the moving parts of the place in view.
export class Props {
  constructor(scene) {
    this.scene = scene;
    this.held = new Map(); // life → { name, object }
    this.placed = new Map(); // life → { name, object, key }
  }

  update(everyone, view, dt) {
    for (const l of everyone) {
      ensureEatClip(l.sim.body.clips);
      const s = l.present && l.place === view ? l.showing : null;
      this.hold(l, s?.hand ?? null);
      this.put(l, s?.table ? s : null);
    }
    // Round 19: what moves on a thing in use (the scissors snipping), and an ice cream kept upright at the mouth.
    this.clock = (this.clock ?? 0) + dt;
    for (const { object } of [...this.placed.values(), ...this.held.values()]) object.userData.tick?.(this.clock);
    for (const m of view.moving) m.update(dt, everyone.some((l) => l.present && l.place === view && (m.kind === 'door' ? through(l.sim, m) : on(l.showing, m))));
  }

  hold(l, name) {
    const now = this.held.get(l);
    if ((now?.name ?? null) === name) return;
    now?.object.removeFromParent();
    now?.frame?.removeFromParent();
    if (now && (PLAYED[split(now.name)[0]] || now.frame)) l.sim.grip(null);
    this.held.delete(l);
    if (!name) return;
    if (PLAYED[split(name)[0]]) return this.play(l, name);
    const hand = l.sim.body.outer.getObjectByName('ls_rightHand');
    const object = makeProp(name);
    if (!hand || !object) return;
    const [[x, y, z], [rx, ry, rz]] = HOLD[split(name)[0]] ?? [[0.08, 0, 0.04], [0, 0, 0]];
    // The bone is in the model's units (centimetres scaled down): undo its scale so the prop stays in metres.
    l.sim.body.outer.updateMatrixWorld(true);
    const k = 1 / hand.getWorldScale(new THREE.Vector3()).x;
    const holder = new THREE.Group();
    holder.scale.setScalar(k);
    holder.add(object);
    object.position.set(x, y, z);
    object.rotation.set(rx, ry, rz);
    hand.add(holder);
    if (UPRIGHT.has(split(name)[0])) holder.userData.tick = upright(object);
    if (BETWEEN.has(split(name)[0])) holder.userData.tick = between(object, l.sim);
    const brought = BROUGHT[split(name)[0]], bone = brought && l.sim.body.outer.getObjectByName(brought.bone);
    if (bone) {
      const frame = new THREE.Object3D();
      bone.getWorldPosition(frame.position);
      l.sim.group.getWorldQuaternion(frame.quaternion);
      bone.attach(frame);
      l.sim.grip({ object: frame, states: ['interact'], hands: brought.hands });
      this.held.set(l, { name, object: holder, frame });
      return;
    }
    this.held.set(l, { name, object: holder });
  }

  // Round 19: a thing played in both hands (`PLAYED`): put in front of the body just clear of it, hung from its bone,
  // and the hands put on it (sim.mjs `grip`).
  play(l, name) {
    const how = PLAYED[split(name)[0]], sim = l.sim, object = makeProp(name), bone = sim.body.outer.getObjectByName(how.bone);
    if (!object || !bone) return;
    sim.group.updateMatrixWorld(true);
    const neck = new THREE.Vector3(...how.neck).normalize(), face = new THREE.Vector3(...how.face);
    face.addScaledVector(neck, -face.dot(neck)).normalize();
    object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(neck, face, neck.clone().cross(face)));
    object.position.set(how.at[0], how.at[1], 0);
    sim.group.add(object);
    // How far forward: rays from in front back onto the body, through points on the thing's back (only over the
    // body's own width, so arms hanging at the sides don't count), and the thing moved out until all are clear.
    const meshes = [];
    sim.body.outer.traverse((o) => o.isSkinnedMesh && o.visible && meshes.push(o));
    const ray = new THREE.Raycaster(), inv = sim.group.matrixWorld.clone().invert();
    let out = 0;
    object.updateMatrixWorld(true);
    const faceWorld = face.clone().transformDirection(sim.group.matrixWorld);
    for (const [x, y, z, r] of how.back) for (let i = 0; i < 25; i++) {
      const p = new THREE.Vector3(x + r * ((i % 5) / 2 - 1), y, z + r * (Math.floor(i / 5) / 2 - 1)).applyMatrix4(object.matrixWorld);
      if (Math.abs(p.clone().applyMatrix4(inv).x) > 0.17) continue;
      ray.set(p.clone().addScaledVector(faceWorld, 0.6), faceWorld.clone().negate());
      ray.far = 1;
      const hit = ray.intersectObjects(meshes, false)[0];
      if (hit) out = Math.max(out, hit.point.clone().sub(p).dot(faceWorld));
    }
    object.position.addScaledVector(face, out + how.gap);
    object.updateMatrixWorld(true);
    bone.attach(object);
    sim.grip({ object, states: ['interact'], hands: how.hands });
    this.held.set(l, { name, object });
  }

  // On the table in front of a Sim who sits (their plate), or on top of the thing they stand at (the pan on the hob).
  put(l, s) {
    const key = s ? `${s.table}|${s.offer}` : null;
    const now = this.placed.get(l);
    if ((now?.key ?? null) === key) return;
    now?.object.removeFromParent();
    if (now?.worked) (l.sim.grip(null), now.worked.lean && l.sim.hold(null));
    this.placed.delete(l);
    if (!s) return;
    const object = makeProp(s.table);
    if (!object) return;
    const sim = l.sim, item = s.item, worked = WORKED[s.table];
    if (worked) {
      // Worked at: turned to the Sim, on the table in front of them or on the ground ahead; the hands go to it.
      const yaw = sim.group.rotation.y, fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      object.rotation.y = yaw;
      if (worked.ground) {
        // Beside the thing they kneel at, not on it (the flowers): they turn a little until the place ahead clears it.
        const size = item?.footprint.getSize(new THREE.Vector3()), c = item?.footprint.getCenter(new THREE.Vector3());
        const clear = size ? Math.max(size.x, size.z) / 2 + (worked.radius ?? 0) : 0;
        const ahead = (turn) => sim.position.clone().add(new THREE.Vector3(Math.sin(yaw + turn), 0, Math.cos(yaw + turn)).multiplyScalar(worked.ground));
        const turn = [0, 0.4, -0.4, 0.7, -0.7, 1, -1].find((t) => !c || Math.hypot(ahead(t).x - c.x, ahead(t).z - c.z) >= clear) ?? 0;
        sim.group.rotation.y = yaw + turn;
        object.rotation.y = yaw + turn;
        object.position.copy(ahead(turn)).setY(0.002);
      }
      else object.position.copy(sim.position).addScaledVector(fwd, 0.16).setY(0.765);
      this.scene.add(object);
      object.updateMatrixWorld(true);
      if (worked.lean) sim.hold(worked.lean, worked.states);
      sim.grip({ object, states: worked.states, hands: worked.hands, delay: worked.delay });
      if (worked.tick) object.userData.tick = (t) => worked.tick(object, t, sim);
      this.placed.set(l, { key, object, worked });
      return;
    }
    if (s.sits) {
      const fwd = new THREE.Vector3(Math.sin(sim.group.rotation.y), 0, Math.cos(sim.group.rotation.y));
      // Where they stand to sit is already at the table's edge (the chair is behind them): just past it.
      object.position.copy(sim.position).addScaledVector(fwd, 0.16).setY(0.765);
    } else if (item) {
      const c = item.footprint.getCenter(new THREE.Vector3());
      object.position.set(c.x, item.footprint.max.y + 0.002, c.z);
      object.rotation.y = item.obj.rotation.y;
    }
    this.scene.add(object);
    this.placed.set(l, { key, object });
  }
}

// Is this moving part on for what a Sim is showing? The fridge door while they take something out; the TV while they
// watch it (from the couch: any TV in the place); the water while they shower.
function on(s, m) {
  if (!s) return false;
  if (m.kind === 'fridge') return s.item === m.item && s.open;
  if (m.kind === 'tv') return s.offer === 'tv';
  if (m.kind === 'shower') return s.item === m.item && s.offer === 'shower';
  if (m.kind === 'ducks') return s.item === m.item;
  return false;
}

// Round 20: is someone walking through this front door, or about to? They are near it, on the move, and their way (the
// next stretch of their path) crosses the doorway.
function through(sim, m) {
  const { x, z } = m.item.obj.position, p = sim.position;
  if (Math.abs(p.x - x) < 0.95 && Math.abs(p.z - z) < 0.6 && p.x > x - 0.35) return true; // in the doorway, or where it swings
  if (sim.state !== 'walk' || Math.hypot(p.x - x, p.z - z) > 1.7) return false;
  let a = p;
  for (const b of sim.path.slice(0, 3)) {
    if ((a.x - x) * (b.x - x) <= 0 && Math.abs(a.z - z) < 1.2) return true;
    a = b;
  }
  return false;
}

// Wedding clothes (round 12, the brief, 10-31: "a girl character wears a nice white wedding dress and the guy a suit and
// they kiss and then boom they're married and back to original clothes"). None of the twelve people wears a dress, so
// the page recolours their own outfit (white for a bride, a dark suit for a groom: looks.mjs) and this adds what the
// outfit can't be: a long white skirt and sash, a veil and a crown of flowers; a bow tie and a white rose. Worn only
// for the ceremony, standing still: each piece is placed round the body as it stands, then hung on the bone it moves
// with (`attach` keeps where it is). `wear(sim, 'bride' | 'groom')` → a function that takes it all off again.
const W = {
  satin: std(0xfbf8f2, { roughness: 0.42, side: THREE.DoubleSide }),
  sash: std(0xe8d6a8, { roughness: 0.4, metalness: 0.2 }),
  veil: std(0xffffff, { roughness: 0.6, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }),
  shirt: std(0xf7f7f4, { roughness: 0.6, side: THREE.DoubleSide }),
  petal: std(0xffffff, { roughness: 0.7 }),
  pink: std(0xf2a6c0, { roughness: 0.7 }),
  leaf: std(0x6ca05a, { roughness: 0.7 }),
  tie: std(0x15181f, { roughness: 0.5 })
};
const flower = (petal, r = 0.016) => group(mesh(new THREE.SphereGeometry(r, 10, 8), petal), ...[0, 1, 2, 3, 4].map((k) => mesh(new THREE.SphereGeometry(r * 0.7, 8, 6), petal, [Math.cos(k * 1.26) * r * 0.9, -r * 0.2, Math.sin(k * 1.26) * r * 0.9])));
export function wear(sim, kind) {
  const outer = sim.body.outer;
  sim.group.updateMatrixWorld(true);
  const bone = (...names) => names.map((n) => outer.getObjectByName(n)).find(Boolean) ?? outer;
  const at = (b) => b.getWorldPosition(new THREE.Vector3());
  const turn = sim.group.rotation.y, fwd = new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn)), side = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn));
  const head = bone('ls_head'), chest = bone('ls_upperChest', 'ls_chest', 'ls_spine'), hips = bone('ls_hips', 'ls_root');
  const h = at(head), base = sim.position;
  const pieces = [];
  const hang = (object, on, where, rotY = turn) => {
    object.position.copy(where);
    object.rotation.y = rotY;
    object.updateMatrixWorld(true);
    on.attach(object);
    pieces.push(object);
  };
  if (kind === 'bride') {
    // The skirt: from the waist (above the hips) to the floor, close at the top and flaring out below: an A-line, oval
    // (a body is narrower front to back than side to side), so it neither stands off the hips nor runs into the other.
    const top = at(hips).y + 0.2;
    const profile = Array.from({ length: 14 }, (_, k) => {
      const f = k / 13;
      return new THREE.Vector2(0.135 + 0.06 * Math.min(1, f * 4) + 0.24 * f ** 1.8, top - f * (top - 0.02));
    });
    const skirt = group(mesh(new THREE.LatheGeometry(profile, 40), W.satin), mesh(new THREE.TorusGeometry(0.14, 0.018, 8, 32), W.sash, [0, top - 0.01, 0], [Math.PI / 2, 0, 0]));
    skirt.scale.set(1, 1, 0.78);
    hang(skirt, hips, new THREE.Vector3(base.x, 0, base.z));
    // The veil down the back of the head, and the crown of flowers.
    const veil = mesh(new THREE.SphereGeometry(0.13, 24, 12, 0, Math.PI, 0.25, 1.75), W.veil, [0, 0, 0], [0, Math.PI, 0]);
    veil.scale.set(1.15, 2.6, 1.1);
    veil.position.y = -0.12;
    const crown = group(...Array.from({ length: 10 }, (_, k) => {
      const a = (k / 10) * Math.PI * 2, f = flower(k % 3 === 1 ? W.pink : W.petal);
      f.position.set(Math.cos(a) * 0.085, 0, Math.sin(a) * 0.085);
      return f;
    }));
    crown.position.y = 0.06;
    hang(group(veil, crown), head, h.clone().addScaledVector(UP, 0.1).addScaledVector(fwd, -0.01));
  } else {
    // A white shirt front under a bow tie at the collar, a white rose on the lapel.
    const v = new THREE.Shape([new THREE.Vector2(-0.065, 0), new THREE.Vector2(0.065, 0), new THREE.Vector2(0, -0.22)]);
    const front = mesh(new THREE.ShapeGeometry(v), W.shirt, [0, 0, 0], [-0.12, 0, 0]);
    hang(front, chest, h.clone().addScaledVector(UP, -0.16).addScaledVector(fwd, 0.105));
    const tie = group(mesh(new THREE.ConeGeometry(0.025, 0.05, 8), W.tie, [0.024, 0, 0], [0, 0, Math.PI / 2]), mesh(new THREE.ConeGeometry(0.025, 0.05, 8), W.tie, [-0.024, 0, 0], [0, 0, -Math.PI / 2]), mesh(new THREE.SphereGeometry(0.01, 8, 6), W.tie));
    hang(tie, chest, h.clone().addScaledVector(UP, -0.17).addScaledVector(fwd, 0.115));
    const rose = group(flower(W.petal, 0.02), mesh(new THREE.SphereGeometry(0.014, 6, 4), W.leaf, [0.01, -0.02, 0]));
    hang(rose, chest, h.clone().addScaledVector(UP, -0.3).addScaledVector(fwd, 0.11).addScaledVector(side, 0.09));
  }
  return () => pieces.forEach((p) => p.removeFromParent());
}
const UP = new THREE.Vector3(0, 1, 0);
