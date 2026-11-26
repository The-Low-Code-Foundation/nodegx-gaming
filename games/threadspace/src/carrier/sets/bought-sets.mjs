// The furniture of the rooms you buy (design/COMMAND.md phase 6, content/rooms/bought/): a drum's spare room fitted out
// as a gym, a meditation room, a training room, a bar, a hydroponics bay, a library or a chapel.
//
// `furnish(C, I, r, open)` is drum.mjs's `C.furnish` for a room whose `bought` is set: called while its segment is
// built (baked with the rest), or by crew-life.mjs straight after you buy it when the segment is up already (`live`:
// then the props stay separate meshes, the room's spots are added to the segment's, and its standing room is worked
// out again). Laid out in drum terms from the back wall (sets/drum-sets.mjs `drumFrame`: `Z(v)`, `R(ry)`), the door
// at v = 9 in the middle, kept clear 2.4 m in front of it. Boxes and cylinders on the ship's palette; no lights (the
// room's lamps are its own), a few glowing parts.

import { box, cyl, at, mat, glow } from '../../util.mjs';
import { P, G, desk, messTable, place } from './parts.mjs';
import { fit, SYSTEMS } from '../layout.mjs';
import { drumFrame } from './drum-sets.mjs';
import { poster } from './paper.mjs';
import { collectSpots, freeSpots } from '../drum.mjs';

const WOOD = mat('#6b4a32'), WOOD_DK = mat('#4a3424'), MAT_BLUE = mat('#2f4a66'), MAT_SAGE = mat('#56705a'), CUSHION = mat('#8a6a8a');
const BOOKS = ['#7a2e2a', '#2e4a7a', '#3e6a3a', '#8a6a2a', '#4a3a6a', '#6a6a6a'].map((c) => mat(c));
const LEAF = mat('#3f8a3a'), LEAF_LT = mat('#6ab04a'), POT = mat('#8a5a3a');

/** A bench seat (a chapel's pew, a gym's): `len` long, its front toward +z, sitting spots along it. */
function bench(len, n, back = true) {
  const g = G(at(box(len, 0.08, 0.45, WOOD), 0, 0.45, 0), at(box(len - 0.2, 0.45, 0.06, WOOD_DK), 0, 0.22, -0.18));
  if (back) g.add(at(box(len, 0.5, 0.06, WOOD), 0, 0.75, -0.22));
  g.userData.spots = Array.from({ length: n }, (_, i) => ({ x: -len / 2 + (len * (i + 0.5)) / n, z: 0.15, yaw: Math.PI, pose: 'sitChair' }));
  return g;
}

/** A plant in a pot, `h` tall. */
const plant = (h = 0.9, k = 0) => G(at(cyl(0.22, 0.17, 0.36, POT, 10), 0, 0.18, 0), at(cyl(0.05, 0.05, h * 0.5, P.brown, 6), 0, 0.36 + h * 0.25, 0), at(box(0.55, h * 0.55, 0.5, k % 2 ? LEAF_LT : LEAF), 0, 0.36 + h * 0.6, 0));

/** A bookcase, 2 m long, full. */
function bookcase(seed = 0) {
  const g = G(at(box(2.0, 2.1, 0.4, WOOD_DK), 0, 1.05, -0.02));
  for (let s = 0; s < 5; s++) for (let i = 0; i < 9; i++) {
    const w = 0.13 + ((seed + i * 7 + s * 3) % 5) * 0.02, hh = 0.26 + ((seed + i * 3 + s) % 4) * 0.03;
    g.add(at(box(w, hh, 0.28, BOOKS[(seed + i + s * 2) % BOOKS.length]), -0.88 + i * 0.2, 0.16 + s * 0.4 + hh / 2, 0.06));
  }
  return g;
}

/** A grow rack: three lit trays of greens, its front toward +z. */
function growRack(k = 0) {
  const g = G(at(box(1.8, 2.0, 0.08, P.steel), 0, 1.0, -0.3));
  for (const [i, y] of [0.35, 0.95, 1.55].entries()) {
    g.add(at(box(1.8, 0.06, 0.6, P.stainlessDk), 0, y, 0), at(box(1.7, 0.03, 0.06, glow('#e6a8ff', 0.9)), 0, y + 0.52, -0.12));
    for (let j = 0; j < 6; j++) g.add(at(box(0.22, 0.14 + ((j + i + k) % 3) * 0.05, 0.4, (j + i) % 2 ? LEAF : LEAF_LT), -0.75 + j * 0.3, y + 0.1, 0.02));
  }
  return g;
}

/** A simulator pod: a couch in a hood of screens, its front toward +z (you sit facing -z, into the screens). */
function simPod() {
  const g = G(at(box(1.3, 1.9, 0.12, P.dark), 0, 0.95, -0.7), at(box(0.12, 1.9, 1.3, P.dark), -0.65, 0.95, -0.1), at(box(0.12, 1.9, 1.3, P.dark), 0.65, 0.95, -0.1));
  g.add(at(box(1.1, 0.7, 0.02, glow('#2a7ad0', 0.9)), 0, 1.3, -0.63), at(box(0.5, 0.06, 0.4, P.black), 0, 0.85, -0.35));
  g.add(at(box(0.6, 0.5, 0.6, P.pad), 0, 0.25, 0.1), at(box(0.6, 0.7, 0.1, P.pad), 0, 0.75, 0.42));
  g.userData.spots = [{ x: 0, z: 0.1, yaw: 0, pose: 'sitChair' }];
  return g;
}

const SETS = {
  gym(C, I, r, o, F) {
    fit(I, { ...r, fit: 'gym' }, o, SYSTEMS.welfare?.[0] ?? '#6fe0a2');
    // Rowers down the starboard side and a rack of kettlebells by the back wall.
    for (const v of [2.0, 3.6]) place(I, G(at(box(0.5, 0.25, 2.0, P.dark), 0, 0.15, 0), at(box(0.45, 0.6, 0.2, P.steel), 0, 0.45, -0.85), at(box(0.4, 0.1, 0.4, P.pad), 0, 0.35, 0.2)), 2.9, F.Z(v), { ry: F.R(Math.PI / 2) });
    poster(C, I, 'board', 1.4, 0.9, 0, 1.7, F.Z(0.12), F.R(0), 3);
  },

  meditation(C, I, r, o, F) {
    for (const x of [-2.2, 0, 2.2]) for (const v of [3.0, 5.0]) {
      const m = G(at(box(1.1, 0.04, 1.6, (x + v) % 2 ? MAT_SAGE : MAT_BLUE), 0, 0.02, 0), at(cyl(0.22, 0.24, 0.14, CUSHION, 12), 0, 0.09, -0.3));
      m.userData.spots = [{ x: 0, z: -0.3, yaw: 0, pose: 'sitChair' }];
      place(I, m, x, F.Z(v), { ry: F.R(0), collide: false });
    }
    for (const [x, v, h] of [[-3.9, 0.6, 1.4], [3.9, 0.6, 1.2], [-3.9, 6.6, 0.9], [3.9, 6.6, 1.0]]) place(I, plant(h, x > 0 ? 1 : 0), x, F.Z(v));
    // A low table of candles at the front, a long screen of stars on the back wall.
    place(I, G(at(box(1.4, 0.35, 0.5, WOOD), 0, 0.17, 0), ...[-0.4, 0, 0.4].map((x) => at(cyl(0.04, 0.04, 0.12, glow('#ffd08a', 0.9), 8), x, 0.41, 0))), 0, F.Z(0.6));
    I.screen('stars', 0, 1.9, F.Z(0.13), F.R(0), '#9ab0ff', 3.6, 1.1);
  },

  training(C, I, r, o, F) {
    for (const x of [-2.8, 0, 2.8]) place(I, simPod(), x, F.Z(1.0), { ry: F.R(0) });
    // Two rows of desks with screens, facing the instructor's board between the pods and the door.
    for (const x of [-2.4, 2.4]) {
      const d = desk(2.0, '#58b0ff', ['radar', 'status']);
      d.userData.spots = [{ x: 0, z: 0.8, yaw: 0, pose: 'workTable' }];
      place(I, d, x, F.Z(4.2), { ry: F.R(0) });
    }
    I.screen('map', 3.0, 1.9, F.Z(7.3), F.R(Math.PI), '#ffb347', 1.6, 0.9);
    poster(C, I, 'triage', 0.8, 1.0, r.x[0] + 0.12, 1.7, F.Z(5.6), F.R(Math.PI / 2));
  },

  bar(C, I, r, o, F) {
    // The bar along the back wall, the bottles behind it, stools in front; high tables down the room.
    const W = 6.2;
    const ctr = G(at(box(W, 1.05, 0.6, WOOD_DK), 0, 0.52, 0), at(box(W + 0.1, 0.06, 0.7, WOOD), 0, 1.08, 0));
    ctr.userData.spots = [-2, -0.7, 0.7, 2].map((x) => ({ x, z: 0.75, yaw: 0, pose: 'idle' }));
    place(I, ctr, 0, F.Z(1.5), { ry: F.R(0) });
    const shelf = G(at(box(W, 0.04, 0.3, WOOD), 0, 1.3, 0), at(box(W, 0.04, 0.3, WOOD), 0, 1.75, 0));
    for (let i = 0; i < 24; i++) shelf.add(at(cyl(0.04, 0.045, 0.28, glow(['#c87a2a', '#3a8a5a', '#d8d0a0', '#7a2a3a'][i % 4], 0.5), 6), -W / 2 + 0.2 + i * 0.25, 1.48 + (i % 2) * 0.45, 0));
    place(I, shelf, 0, F.Z(0.2), { ry: F.R(0), collide: false });
    for (const x of [-2.2, 2.2]) for (const v of [4.4, 6.4]) place(I, messTable(1.6, 2, { stoolMat: P.red, top: WOOD }), x, F.Z(v), { ry: F.R(0) });
    poster(C, I, 'crest', 1.0, 1.0, r.x[1] - 0.12, 1.8, F.Z(4.8), F.R(-Math.PI / 2));
  },

  hydroponics(C, I, r, o, F) {
    // Grow racks along both side walls and the back, a potting bench, a bench to sit among it all.
    for (const v of [2.2, 4.4]) for (const [x, ry] of [[r.x[0] + 0.45, Math.PI / 2], [r.x[1] - 0.45, -Math.PI / 2]]) place(I, growRack(v), x, F.Z(v), { ry: F.R(ry) });
    for (const x of [-1.0, 1.0]) place(I, growRack(x), x, F.Z(0.45), { ry: F.R(0) });
    const pb = G(at(box(1.6, 0.9, 0.6, P.stainlessDk), 0, 0.45, 0), at(box(1.6, 0.05, 0.65, P.stainless), 0, 0.92, 0), ...[0, 1, 2].map((i) => at(cyl(0.12, 0.1, 0.18, POT, 8), -0.5 + i * 0.5, 1.03, 0)));
    pb.userData.spots = [{ x: 0, z: 0.75, yaw: 0, pose: 'workTable' }];
    place(I, pb, -2.2, F.Z(1.6), { ry: F.R(0) });
    place(I, bench(1.8, 2, false), 0, F.Z(5.6), { ry: F.R(Math.PI) });
  },

  library(C, I, r, o, F) {
    for (const [i, x] of [-2.6, 0, 2.6].entries()) place(I, bookcase(i * 5), x, F.Z(0.25), { ry: F.R(0) });
    for (const v of [2.6, 4.8]) place(I, bookcase(Math.round(v)), r.x[0] + 0.25, F.Z(v), { ry: F.R(Math.PI / 2) });
    place(I, messTable(2.4, 2, { top: WOOD, stoolMat: P.pad }), -0.6, F.Z(4.4), { ry: F.R(Math.PI / 2) });
    // Two armchairs by the starboard wall, and the writer's desk by the door.
    for (const v of [2.4, 4.2]) {
      const a = G(at(box(0.8, 0.45, 0.8, CUSHION), 0, 0.23, 0), at(box(0.8, 0.6, 0.15, CUSHION), 0, 0.7, -0.34), at(box(0.12, 0.25, 0.7, CUSHION), -0.36, 0.55, 0), at(box(0.12, 0.25, 0.7, CUSHION), 0.36, 0.55, 0));
      a.userData.spots = [{ x: 0, z: 0, yaw: Math.PI, pose: 'sitChair' }];
      place(I, a, 3.4, F.Z(v), { ry: F.R(-Math.PI / 2) });
    }
    const d = desk(1.4, '#e9c98a', ['text']);
    place(I, d, 3.0, F.Z(6.0), { ry: F.R(Math.PI) });
  },

  chapel(C, I, r, o, F) {
    // The altar and a lectern at the back wall, pews either side of the aisle, the candles, the names on a side wall.
    place(I, G(at(box(2.2, 0.95, 0.7, WOOD), 0, 0.47, 0), at(box(2.3, 0.04, 0.75, mat('#e8e0c8')), 0, 0.97, 0), ...[-0.8, 0.8].map((x) => at(cyl(0.05, 0.05, 0.3, glow('#ffd08a', 0.9), 8), x, 1.14, 0))), 0, F.Z(0.5), { ry: F.R(0) });
    place(I, G(at(cyl(0.06, 0.1, 1.1, WOOD_DK, 8), 0, 0.55, 0), at(box(0.5, 0.05, 0.4, WOOD), 0, 1.15, 0, -0.3, 0, 0)), -1.6, F.Z(1.5), { ry: F.R(Math.PI) });
    for (const v of [3.0, 4.4, 5.8]) for (const x of [-2.3, 2.3]) place(I, bench(2.8, 3), x, F.Z(v), { ry: F.R(Math.PI) });
    I.group.add(at(box(0.02, 1.2, 2.4, mat('#c9b88a')), r.x[0] + 0.03, I.floorY + 1.7, F.Z(3.6)));
    for (let i = 0; i < 8; i++) I.group.add(at(box(0.01, 0.05, 1.6, P.dark), r.x[0] + 0.05, I.floorY + 2.1 - i * 0.12, F.Z(3.6)));
    I.screen('stars', 0, 2.1, F.Z(0.13), F.R(0), '#ffe0a0', 1.6, 0.6);
  }
};

/** Fits drum room `r` (its `bought` the kind) out in segment Interior `I`; `open` its doorway (drum.mjs). `live`: the
 *  segment was built already. Returns false for a kind it has no furniture for. */
export function furnish(C, I, r, open, { live = false } = {}) {
  const set = SETS[r.bought];
  if (!set) return false;
  const n0 = I.group.children.length;
  set(C, I, r, open, drumFrame(r));
  if (live) {
    // What baking would have done: the new props' spots where people sit and work, and the room's standing room again.
    const added = new Set(I.group.children.slice(n0));
    const spots = collectSpots({ group: { updateWorldMatrix: (...a) => I.group.updateWorldMatrix(...a), matrixWorld: I.group.matrixWorld, traverse: (f) => { for (const o of added) o.traverse(f); } } }, [r]);
    I.spots = [...(I.spots ?? []).filter((s) => s.room !== r.id), ...spots];
    I.free?.delete(r.id);
    freeSpots(I, r);
  }
  return true;
}

/** The kinds it has furniture for. */
export const FURNISHED = Object.keys(SETS);
