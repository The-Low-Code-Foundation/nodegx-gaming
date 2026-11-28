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
// The way in: the collar's well (`pods.well`). Under each collar the spine passage opens out (its walls and deckhead
// left out there: the layout's `gaps` and `ceilGaps`) and its floor runs on as a catwalk through the well, with a rail
// each side. Round it turns the collar's inner race, in step with the collar outside (fittings.mjs): plated, lit, with
// a row of handholds round it either side of its middle and, where each arm leaves, that pod's lift hatch, a lit sign
// by it. From the catwalk you see the hatches come round over you, past you and under you. You wait for the one you
// want: when it comes by in front of you, within reach and not under the catwalk (`inFront`), E jumps you up and in
// (seats/walk.mjs `leap`: the camera goes straight to its mouth, easing into the race's turn, then its lift takes you
// out along the arm; it runs only while the pods are out and turning: `fittings.podsOut()`). Coming back, you come
// out of the hatch and down onto the catwalk the same way. (Richard, 28 November 2026: it was a hatch in the deckhead,
// and the spin was a fade. Then a ride round on the race's handholds, which swung you through the catwalk and spun
// the view; now you never turn with it.) The way out of a pod: E at the trunk's door. seats/walk.mjs keeps `podNow`
// (the pod you stand in) as it keeps `drumNow`.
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
import { hold } from './weightless.mjs';

const SYSTEM = { berths: 'quarters', mess: 'mess', medical: 'medical' };
const TRUNK = 0.55; // the lift trunk's half width: a car for one (0.75 left no way round it in the mess, Richard, 28 November 2026)
const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
/** A hatch you can jump for (`inFront`): within this of where you look (radians), its mouth this near your eye (m). */
const JUMP = { look: 0.7, reach: 3.6 }; // (a door is in front of you for 2 to 3 s of the 7.5 between doors)
/** Turn `a` to (-π, π]. */
const norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));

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
    // The collars' wells in the spine passage, where each collar's arms come down to its race.
    const spine = (this.spine = C.decks.get(L.decks[0].id));
    this.wells = [];
    if (PD.well) PD.collars.forEach((cd, ci) => {
      const col = F?.collars[ci]?.col, z = PD.well.z[ci];
      if (!col || !z) return;
      this.wells.push(well(C, spine, cd, col, z, PD.well, this.list.filter((p) => p.r.collar === cd.id)));
    });
    this.sync();
  }

  /** The spine lift's words for pod `p`. */
  label(p) {
    const F = this.G.C.fittings;
    if (F.podsOut()) return `Lift out along the arm to the ${p.r.name.toLowerCase()}`;
    return `Lift to the ${p.r.name.toLowerCase()}: ${F.podsIn() ? 'the pods are stowed' : F.goal.pods ? 'the pods are going out' : 'the pods are coming in'}`;
  }

  // --- the wells: the collars' races, and jumping into a hatch as it comes by ---

  /** The lift hatch on a race in front of you, if one is: within `JUMP.look` of where you look (`look`, a unit
   *  direction) from your eye (`eye`), its mouth within `JUMP.reach`, and not under the catwalk (the way to it would go
   *  through the floor). { w, h, off } (`off` the angle off your look), or null. All in the deck's frame. */
  inFront(eye, look) {
    let best = null;
    for (const w of this.wells) {
      if (eye.z < w.z[0] || eye.z > w.z[1]) continue;
      for (const h of w.hatches) {
        const t = w.race.rotation.z + h.a, r = w.R - 0.3;
        _v.set(r * Math.sin(t), -r * Math.cos(t), w.zc);
        if (_v.y < w.I.floorY + 0.2) continue;
        _v.sub(eye);
        const d = _v.length();
        if (d > JUMP.reach) continue;
        const off = Math.acos(Math.max(-1, Math.min(1, _v.dot(look) / d)));
        if (off < JUMP.look && (!best || off < best.off)) best = { w, h, off };
      }
    }
    return best;
  }

  /** The frame on well `w`'s race at its angle `a`: you stand in it at (0, -R, z), +x round the race (as hub.mjs's). */
  place(w, a) {
    w.you.rotation.z = a;
    w.you.updateWorldMatrix(true, false);
    return w.you;
  }

  /** The words for E at hatch `h`. */
  hatchLabel(h) {
    return this.label(h.p);
  }

  /** Down the arm into pod `p` (from its hatch on the race). */
  down(p) {
    const { G } = this, F = G.C.fittings;
    if (!F.podsOut()) return G.dc?.say(null, `The lift won't run: ${F.podsIn() ? 'the pods are stowed against her neck' : 'the pods are not out and turning yet'}.`, 0, 4);
    G.sfx?.cue?.('clunk', { vol: 0.3 });
    G.fadeThen(() => G.walk.enterPod(p, 0, TRUNK + 0.7, Math.PI)); // out of the trunk's door, facing into the room
  }

  /** Up the arm from pod `p`: out of its hatch and down onto the catwalk (seats/walk.mjs `leapOut`). */
  up(p) {
    const { G } = this, w = this.wells.find((x) => x.hatches.some((h) => h.p === p)), h = w?.hatches.find((x) => x.p === p);
    G.sfx?.cue?.('clunk', { vol: 0.3 });
    G.fadeThen(() => {
      G.walker.floater?.reset?.();
      if (w) return G.walk.leapOut(w, h);
      // (No well: out into the spine passage where the collar is.)
      const lf = G.L.pods.lifts?.find((x) => x.collar === p.r.collar);
      if (lf) G.walk.goDeck(G.L.decks[0].id, lf.at[0], lf.at[1] + (lf.at[1] < 0 ? 1.2 : -1.2), lf.at[1] < 0 ? Math.PI : 0);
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
    for (const w of this.wells) w.race.rotation.z = w.col.rotation.z; // the race turns with its collar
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

/** Collar `cd`'s well in the spine deck `I` (in the ship's frame, as the deck is), between `z`: the fixed end walls
 *  with the passage's mouth through them, the bearing seams, the catwalk's rails, and the race that turns with the
 *  collar `col` (`race`, its rotation copied from the collar each frame): plated so you see it go round, lit, with its
 *  handholds (`holds`: { a, z } in its own angles) and a lift hatch where each arm leaves (`hatches`: { p, a, k }).
 *  (The passage's own dressing keeps out of the open stretch: its plates and plans keep off any gap in a wall, its
 *  rails and lamps too, and its deckhead handles off an open deckhead.) Built after the deck is baked, so its own. */
function well(C, I, cd, col, z, spec, pods) {
  const R = spec.r, [z0, z1] = z, zc = (z0 + z1) / 2, len = z1 - z0, y = I.floorY, H = 3;
  const g = new THREE.Group();
  g.name = `well-${cd.id}`;
  // The end walls: fixed, the passage's mouth through each.
  const wallMat = new THREE.MeshStandardMaterial({ color: '#5a626c', roughness: 0.8, metalness: 0.3, side: THREE.DoubleSide });
  const end = new THREE.Shape();
  end.absarc(0, 0, R + 0.05, 0, Math.PI * 2, false);
  const mouth = new THREE.Path();
  mouth.moveTo(-1, y - 0.1), mouth.lineTo(1, y - 0.1), mouth.lineTo(1, y + H + 0.1), mouth.lineTo(-1, y + H + 0.1), mouth.lineTo(-1, y - 0.1);
  end.holes.push(mouth);
  const endGeo = new THREE.ShapeGeometry(end, 48);
  for (const zz of [z0, z1]) g.add(at(new THREE.Mesh(endGeo, wallMat), 0, 0, zz));
  // The bearing seams where the race meets the fixed walls: a lit line round each end, and a lip.
  const seam = glow('#ffb347', 0.85), lip = mat('#3a4048');
  for (const zz of [z0 + 0.14, z1 - 0.14]) {
    g.add(at(new THREE.Mesh(new THREE.TorusGeometry(R - 0.02, 0.025, 6, 96), seam), 0, 0, zz));
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(R + 0.02, R + 0.02, 0.22, 64, 1, true), lip), 0, 0, zz).rotateX(Math.PI / 2));
  }
  // The catwalk: the passage's floor runs on through; kick plates along its edges, and a rail each side at hand height
  // on stanchions, which you can hold (weightless.mjs `hold`) and push off from.
  const passage = C.rooms.get('passage') ?? { id: 'passage' }, steel = mat('#4a525c');
  for (const s of [-1, 1]) {
    g.add(at(box(0.04, 0.16, len, mat('#d8a530')), s * 0.98, y + 0.08, zc));
    for (let zz = z0 + 0.4; zz <= z1 - 0.3; zz += 1.15) g.add(at(box(0.04, 1.0, 0.04, steel), s * 0.97, y + 0.5, zz));
    hold(I, passage, new THREE.Vector3(s * 0.97, y + 1.0, z0 + 0.3), new THREE.Vector3(s * 0.97, y + 1.0, z1 - 0.3), new THREE.Vector3(-s, 0, 0), 'rail');
  }
  // Lamps on the fixed walls, high and low, so the race is lit all round (the light pool's anchors: no fittings).
  for (const [zz, yy, col, k] of [[z0 + 0.5, y + H + 0.7, '#fff1d6', 9], [z1 - 0.5, y + H + 0.7, '#fff1d6', 9], [zc, y - 0.7, '#d8e6ff', 6]]) {
    const anchor = new THREE.Object3D();
    anchor.position.set(0, yy, zz);
    g.add(anchor);
    I.lights.push({ anchor, color: new THREE.Color(col), intensity: k * (I.lightLevel ?? 1), distance: 7, decay: 1.6, room: 'passage' });
  }
  for (const zz of [z0 + 0.02, z1 - 0.02]) for (const yy of [y + H + 0.7, y - 0.7]) g.add(at(box(1.2, 0.08, 0.04, glow('#fff1d6', 0.9)), 0, yy, zz));
  // The race: turning with the collar.
  const race = new THREE.Group();
  race.name = `race-${cd.id}`;
  g.add(race);
  const plates = raceTexture(), band = len - 0.3;
  plates.repeat.set(Math.round((2 * Math.PI * R) / 1.6), 1);
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(R, R, band, 96, 1, true), new THREE.MeshStandardMaterial({ map: plates, color: '#9aa2ac', roughness: 0.75, metalness: 0.35, side: THREE.BackSide }));
  shell.rotation.x = Math.PI / 2;
  shell.position.z = zc;
  race.add(shell);
  // Lit strips along it, every eighth of the way round: you see it go by even where it is dim.
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2, q = new THREE.Group();
    q.rotation.z = a;
    q.add(at(box(0.08, 0.03, band - 0.6, glow('#cfe2ff', 0.8)), 0, -R + 0.03, zc));
    race.add(q);
  }
  // Handholds: a row round the race either side of its middle, and one down its middle except by the hatches, each a
  // bar along her on posts.
  const holds = [], row = Math.min(1.45, band / 2 - 0.45), rail = mat('#d8a530'), n = spec.rungs ?? 24;
  const byHatch = (a) => pods.some((p) => Math.abs(norm(a - p.k * Math.PI)) * R < (spec.hatch?.[0] ?? 1.3) / 2 + 0.6);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2, q = new THREE.Group();
    q.rotation.z = a;
    for (const s of byHatch(a) ? [-1, 1] : [-1, 0, 1]) {
      const zz = zc + s * row;
      q.add(at(box(0.04, 0.04, 0.5, rail), 0, -R + 0.12, zz));
      for (const e of [-0.2, 0.2]) q.add(at(box(0.03, 0.12, 0.03, steel), 0, -R + 0.06, zz + e));
      holds.push({ a, z: zz });
    }
    race.add(q);
  }
  // The hatches: where each arm leaves the collar (k = 0 straight down at rest, k = 1 half a turn on: fittings.mjs),
  // a lit frame round the lift's mouth, hazard-striped, the shaft's light coming up through it, and a sign by it.
  const [hw, hd] = spec.hatch ?? [1.3, 1.5], hatches = [];
  for (const p of pods) {
    const a = p.k * Math.PI, q = new THREE.Group();
    q.rotation.z = a;
    const fr = mat('#2a2f36');
    for (const [w, d, ox, oz] of [[hw + 0.3, 0.15, 0, -hd / 2 - 0.07], [hw + 0.3, 0.15, 0, hd / 2 + 0.07], [0.15, hd, -hw / 2 - 0.07, 0], [0.15, hd, hw / 2 + 0.07, 0]]) q.add(at(box(w, 0.1, d, fr), ox, -R + 0.05, zc + oz));
    q.add(at(box(hw, 0.02, hd, new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0.55 })), 0, -R - 0.02, zc));
    q.add(at(box(hw + 0.5, 0.012, 0.1, glow('#d99a2b', 0.9)), 0, -R + 0.11, zc - hd / 2 - 0.2));
    q.add(at(box(hw + 0.5, 0.012, 0.1, glow('#d99a2b', 0.9)), 0, -R + 0.11, zc + hd / 2 + 0.2));
    // Grab bars either side of the mouth, across the race, to swing yourself in by.
    for (const s of [-1, 1]) q.add(at(box(0.04, 0.04, hd * 0.8, rail), s * (hw / 2 + 0.3), -R + 0.12, zc));
    const t = `LIFT · ${p.r.name.toUpperCase()}`;
    const sign = C.atlas.plane(Math.min(2.4, 0.11 * t.length), 0.24, (cg, pw, ph) => drawSign(cg, pw, ph, t, '#d99a2b'), 180);
    q.add(at(sign, 0, -R + 0.02, zc - hd / 2 - 0.5, -Math.PI / 2, 0, 0));
    race.add(q);
    hatches.push({ p, a, k: p.k });
  }
  const you = new THREE.Object3D();
  race.add(you);
  I.group.add(g);
  return { cd, col, race, R, z: [z0, z1], zc, row, holds, hatches, you, g, I };
}

/** The race's plating: one 1.6 m plate per repeat round it, seams and rivets, a worn yellow band down its middle. */
function raceTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#8b9199';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 220; i++) {
    g.fillStyle = `rgba(${(i * 37) % 2 ? '255,255,255' : '0,0,0'},0.05)`;
    g.fillRect((i * 53) % 128, (i * 29) % 128, 2 + (i % 5), 1 + (i % 3));
  }
  g.strokeStyle = '#3e434a';
  g.lineWidth = 3;
  g.strokeRect(1, 1, 126, 126);
  g.fillStyle = '#3e434a';
  for (const x of [8, 120]) for (let y = 10; y < 128; y += 18) g.fillRect(x - 1, y - 1, 3, 3);
  g.fillStyle = 'rgba(216,165,48,0.4)';
  g.fillRect(0, 58, 128, 12);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
  /** A servery on the -z wall; two tables along the window walls, so you can eat looking out at the stars going by,
   *  with a clear way round the trunk either side (they stood off its door and boxed it in). */
  mess(I, c) {
    const z0 = c.z[0];
    const W = 2.4;
    const ctr = G(at(box(W, 0.9, 0.62, P.stainlessDk), 0, 0.45, 0), at(box(W + 0.1, 0.05, 0.68, P.stainless), 0, 0.925, 0), at(box(W, 0.04, 0.3, P.stainless), 0, 1.45, -0.16));
    for (let i = 0; i < 3; i++) ctr.add(at(box(0.5, 0.06, 0.4, P.chrome), -W / 2 + 0.6 + i * 0.6, 0.97, 0));
    ctr.userData.spots = [{ x: 0, z: 0.7, yaw: 0, pose: 'workTable' }];
    place(I, ctr, 1.75, z0 + 0.32);
    for (const x of [-2.3, 2.3]) place(I, messTable(1.8, 2), x, 0.3, Math.PI / 2);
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
