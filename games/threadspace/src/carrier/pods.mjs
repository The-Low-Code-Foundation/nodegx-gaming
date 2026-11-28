// Inside a frigate's crew pods (the Heron's `L.pods`, tools/heron.mjs): each pod a room you can walk in, turning with
// the pod (fittings.mjs) at the end of its arm, with weight from the spin. The drums' kind of work (drum.mjs), small:
// one room per pod, no ring to walk round, so no segments and no crease.
//
// Each pod's room is an `Interior` in a group of its own in the ship's frame (`C.podRooms`, outside `C.exterior`, so it
// is drawn while the hull is not), its matrix copied every frame from the pod as fittings.mjs has turned it. In the
// pod's frame +y is toward her axis (up, to anyone standing in it) and the floor is its outer face; x is across (round
// the spin: the walls with windows face along it), z along her. The lift comes down the arm into a trunk in the middle
// of the room (where the arm meets the roof); its door faces +z.
//
// The way in: a lift where each collar meets the spine passage (`pods.lifts`), one use for each of its two pods; it
// runs only while the pods are out and turning (`fittings.podsOut()`). The way out: E at the trunk's door. The ride is
// a fade for now. seats/walk.mjs keeps `podNow` (the pod you stand in) as it keeps `drumNow`.
//
// Built only on her own page (main.mjs), after `C.exterior` is gathered; looks and colliders only, no random numbers
// but the racks' own seeded ones.

import * as THREE from 'three';
import { Interior } from '../interiors.mjs';
import { room } from './layout.mjs';
import { roomSurfaces, roomLights } from './sets.mjs';
import { P, G, rack, locker, messTable, place } from './sets/parts.mjs';
import { box, cyl, at, mat, glow } from '../util.mjs';
import { drawSign } from '../decor.mjs';

const SYSTEM = { berths: 'quarters', mess: 'mess', medical: 'medical' };
const TRUNK = 0.75; // the lift trunk's half width
const _m = new THREE.Matrix4();

export class Pods {
  /** `G`: the game in hand (main.mjs), with `C.fittings` built. */
  constructor(G) {
    this.G = G;
    const { C, L } = G, PD = L.pods, F = C.fittings;
    const { w, h, len } = PD.pod;
    this.group = C.podRooms = new THREE.Group();
    this.group.name = 'pod-rooms';
    C.frame.add(this.group);
    this.list = [];
    const X = w / 2 - 0.25, Z = len / 2 - 0.3, H = h - 0.4, floorY = -h / 2 + 0.12;
    for (const r of PD.rooms) {
      const ci = PD.collars.findIndex((c) => c.id === r.collar), col = F?.collars[ci], arm = col?.arms[r.k];
      if (!arm) continue;
      const g = new THREE.Group();
      g.name = `pod-${r.id}`;
      g.matrixAutoUpdate = false;
      this.group.add(g);
      const I = new Interior(g, floorY);
      I.deck = { id: `pod-${r.id}`, name: r.name };
      I.ceiling = H;
      const c = { id: r.id, name: r.name, system: SYSTEM[r.use] ?? 'quarters', use: r.use, x: [-X, X], z: [-Z, Z], h: H, access: 'walk', pod: true, deck: I.deck.id };
      // Windows in both walls that face along the spin: the stars wheel past them.
      const win = { a: -1.3, b: 1.3, kind: 'window', sill: 1.0, head: 2.1 };
      const open = { n: [], s: [], w: [{ ...win }], e: [{ ...win }] };
      I.s = roomSurfaces(c);
      room(I, c, open);
      roomLights(I, c);
      const seed = [...r.id].reduce((a, ch) => a + ch.charCodeAt(0), 0);
      trunk(C, I, H);
      (SETS[r.use] ?? SETS.berths)(I, c, seed);
      const p = { r, c, I, g, col, arm, collar: PD.collars[ci], k: r.k };
      I.use('pod-lift', 'Lift up the arm to the spine', 0, TRUNK + 0.5, () => this.up(p), { r: 1.3 });
      I.finish();
      this.list.push(p);
    }
    // The lifts in the spine passage, where each collar's arms come down: one use for each of its pods.
    const spine = C.decks.get(L.decks[0].id);
    for (const lf of PD.lifts ?? []) {
      const pods = this.list.filter((p) => p.r.collar === lf.collar);
      pods.forEach((p, j) => {
        const u = spine.use('pod-lift', '', lf.at[0] + (j ? 0.5 : -0.5), lf.at[1], () => this.down(p, lf), { r: 1.0 });
        Object.defineProperty(u, 'label', { get: () => this.label(p) });
      });
      lifts(C, spine, lf);
    }
    this.sync();
  }

  /** The spine lift's words for pod `p`. */
  label(p) {
    const F = this.G.C.fittings;
    if (F.podsOut()) return `Lift out along the arm to the ${p.r.name.toLowerCase()}`;
    return `Lift to the ${p.r.name.toLowerCase()}: ${F.podsIn() ? 'the pods are stowed' : F.goal.pods ? 'the pods are going out' : 'the pods are coming in'}`;
  }

  /** Down the arm into pod `p` (from the spine, at lift `lf`). */
  down(p) {
    const { G } = this, F = G.C.fittings;
    if (!F.podsOut()) return G.dc?.say(null, `The lift won't run: ${F.podsIn() ? 'the pods are stowed against her neck' : 'the pods are not out and turning yet'}.`, 0, 4);
    G.sfx?.cue?.('clunk', { vol: 0.3 });
    G.fadeThen(() => G.walk.enterPod(p, 0, TRUNK + 0.7, Math.PI)); // out of the trunk's door, facing into the room
  }

  /** Up the arm from pod `p` to the spine passage, where its collar's lift is. */
  up(p) {
    const { G } = this, lf = G.L.pods.lifts?.find((x) => x.collar === p.r.collar);
    if (!lf) return;
    G.sfx?.cue?.('clunk', { vol: 0.3 });
    G.fadeThen(() => {
      G.walk.goDeck(G.L.decks[0].id, lf.at[0], lf.at[1] + (lf.at[1] < 0 ? 1.2 : -1.2), lf.at[1] < 0 ? Math.PI : 0);
      G.walker.floater?.reset?.();
    });
  }

  /** The pod you are in now, or null. */
  get now() {
    return this.G.walk?.podNow ?? null;
  }

  /** Weight in pod `p` now, in g: the spin's, as far as it has spun up. */
  g(p = this.now) {
    const PD = this.G.L.pods, F = this.G.C.fittings, w = ((PD.rpm * 2 * Math.PI) / 60) * F.spin;
    return (w * w * PD.floorR) / 9.81;
  }

  /** Each room's matrix from its pod as the collar has turned it: the chain of local matrices up to `C.frame`. */
  sync() {
    const frame = this.G.C.frame;
    for (const p of this.list) {
      _m.identity();
      for (let o = p.arm.pod; o && o !== frame; o = o.parent) {
        o.updateMatrix();
        _m.premultiply(o.matrix);
      }
      p.g.matrix.copy(_m);
      p.g.matrixWorldNeedsUpdate = true;
    }
  }

  /** Each frame, after fittings.mjs: the rooms follow their pods; only the one you are in is drawn, and its own shell
   *  is hidden (its lit windows stood outside the room's). */
  frame(walking) {
    this.sync();
    const now = walking ? this.now : null;
    // Called in while you are in one: the lift takes you up to the spine before the arm reels in.
    if (now && !this.G.C.fittings.goal.pods && !this.leaving) {
      this.leaving = true;
      this.G.dc?.say(null, 'The pods are coming in: everyone up the arms to the spine.', 0, 4);
      this.up(now);
    }
    if (!now) this.leaving = false;
    for (const p of this.list) {
      p.g.visible = p === now;
      p.arm.pod.visible = p !== now;
    }
  }
}

/** The lift trunk in the middle of a pod, from deck to deckhead, its door on +z. */
function trunk(C, I, H) {
  const t = TRUNK, y = I.floorY, wall = mat('#6f7781'), dark = mat('#2a2f36');
  for (const [x, z, w, d] of [[-t, 0, 0.12, 2 * t], [t, 0, 0.12, 2 * t], [0, -t, 2 * t, 0.12]]) I.prop(box(w, H, d, wall), x, z, { y: H / 2 });
  // The door: a frame, a glazed door, the lamp over it and a sign.
  I.prop(box(2 * t, H - 2.2, 0.12, wall), 0, t, { y: 2.2 + (H - 2.2) / 2 });
  for (const s of [-1, 1]) I.prop(box(0.25, 2.2, 0.14, dark), s * (t - 0.125), t, { y: 1.1 });
  I.prop(box(2 * t - 0.5, 2.15, 0.04, new THREE.MeshBasicMaterial({ color: '#9fc4e8', transparent: true, opacity: 0.18, depthWrite: false })), 0, t, { y: 1.08 });
  I.group.add(at(box(0.6, 0.05, 0.08, glow('#ffd9a0')), 0, y + 2.3, t + 0.08));
  const sign = C.atlas.plane(1.2, 0.24, (cg, pw, ph) => drawSign(cg, pw, ph, 'LIFT · SPINE', '#d99a2b'), 180);
  I.group.add(at(sign, 0, y + 2.55, t + 0.08));
}

/** The lifts' doors in the spine passage's deckhead, where the arms come down: a hatch ring and a lit sign. */
function lifts(C, I, lf) {
  const y = I.floorY, [x, z] = lf.at;
  I.group.add(at(cyl(0.7, 0.7, 0.08, mat('#3a4049'), 20), x, y + 2.9, z));
  I.group.add(at(cyl(0.55, 0.55, 0.09, glow('#d99a2b', 0.6), 20), x, y + 2.9, z));
  const sign = C.atlas.plane(1.4, 0.24, (cg, pw, ph) => drawSign(cg, pw, ph, 'LIFTS · CREW PODS', '#d99a2b'), 180);
  I.group.add(at(sign, x, y + 2.45, z + (z < 0 ? 0.9 : -0.9), 0, z < 0 ? 0 : Math.PI, 0));
}

// The pods' sets: small rooms round a lift trunk. x across (±3.25), z along (±2.4), the trunk in the middle, its door
// on +z.
const SETS = {
  /** Six berths in two racks on the -z wall, lockers on the +z wall either side of the way to the trunk. */
  berths(I, c, seed) {
    const z0 = c.z[0], z1 = c.z[1];
    place(I, rack(seed, { lived: true }), -2.05, z0 + 0.45);
    place(I, rack(seed + 7, { lived: true }), 2.05, z0 + 0.45);
    for (const x of [-2.75, -2.15, 2.15, 2.75]) place(I, locker(0.6), x, z1 - 0.3, Math.PI);
  },
  /** A servery on the -z wall, two tables off the trunk's door. */
  mess(I, c) {
    const z0 = c.z[0], z1 = c.z[1];
    const W = 2.4;
    const ctr = G(at(box(W, 0.9, 0.62, P.stainlessDk), 0, 0.45, 0), at(box(W + 0.1, 0.05, 0.68, P.stainless), 0, 0.925, 0), at(box(W, 0.04, 0.3, P.stainless), 0, 1.45, -0.16));
    for (let i = 0; i < 3; i++) ctr.add(at(box(0.5, 0.06, 0.4, P.chrome), -W / 2 + 0.6 + i * 0.6, 0.97, 0));
    ctr.userData.spots = [{ x: 0, z: 0.7, yaw: 0, pose: 'workTable' }];
    place(I, ctr, 1.75, z0 + 0.32);
    for (const x of [-1.95, 1.95]) place(I, messTable(2.1, 2), x, z1 - 0.95);
  },
  /** Two bunks and a medicine cabinet on the -z wall; a bike and a weights rack on the +z side. */
  medical(I, c) {
    const z0 = c.z[0], z1 = c.z[1];
    const bed = () => G(at(box(0.95, 0.5, 2.0, P.steel), 0, 0.3, 0), at(box(0.9, 0.14, 1.95, P.white), 0, 0.62, 0), at(box(0.92, 0.05, 1.3, mat('#9ac0d0')), 0, 0.71, 0.3), at(box(0.6, 0.1, 0.4, P.pillow), 0, 0.73, -0.75));
    place(I, bed(), -2.0, z0 + 0.6, Math.PI / 2);
    place(I, G(at(box(1.0, 2.0, 0.45, P.white), 0, 1.0, 0), at(box(0.9, 0.9, 0.01, mat('#bfd8e0')), 0, 1.5, 0.23)), 2.2, z0 + 0.25);
    place(I, G(at(box(0.6, 1.0, 0.5, P.red), 0, 0.55, 0), at(box(0.4, 0.25, 0.3, P.dark), 0, 1.18, 0)), 1.0, z0 + 0.3);
    // The gym: a bike and a rack of weights (in a third of a g they weigh a third).
    place(I, G(at(box(0.3, 0.5, 1.2, P.dark), 0, 0.25, 0), at(cyl(0.3, 0.3, 0.08, P.steel, 16), 0, 0.5, 0.4).rotateZ(Math.PI / 2), at(box(0.3, 0.06, 0.25, P.pad), 0, 0.95, -0.35), at(box(0.5, 0.04, 0.04, P.chrome), 0, 1.15, 0.35)), -2.2, z1 - 1.0);
    place(I, G(at(box(1.2, 1.2, 0.4, P.steel), 0, 0.6, 0), ...[0.3, 0.7, 1.1].map((y) => at(cyl(0.12, 0.12, 1.0, P.dark, 10), 0, y, 0.05).rotateZ(Math.PI / 2))), 2.2, z1 - 0.25, Math.PI);
  }
};
