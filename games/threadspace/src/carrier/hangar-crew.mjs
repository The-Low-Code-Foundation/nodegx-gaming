// The hangar's crews at work (COMMAND.md phase 2, "A crew that lives"): suited, weightless, and busy. Nobody stands on
// a spur doing nothing.
//
// The airless hangar (sets/hangar.mjs) is crossed by its gangway, a lattice down the middle with a spur out to each
// fighter, and its crews get about the way people do weightless (floating.mjs: push off, glide, catch, turn to the
// work). Four kinds of job, each a loop of ways built from the layout, so they follow the ship when she is regenerated:
//
// - `tow`: a crate on a short line, towed along the gangway from the stores at its forward end out along a spur to a
//   fighter, unloaded there, and back. The crate lags on its line and swings round behind when they turn.
// - `check`: out along a fighter's spur, a look along her flank, round to her nose, and back; then the next fighter on
//   that side. A pad whose fighter is out, or that the repair crew are working on (fighter-repair.mjs), is passed over.
// - `hose`: a hose from a reel by the gangway, hauled out along a spur to the fighter's flank and held there (topping
//   her up), then hauled back in and the reel's next customer.
// - `drift`: between handholds in the open forward bay (the forward bulkhead, the netted crates, the drone racks),
//   pushing off and gliding the whole way on a lanyard paid out from where they left, then a job at the next hold.
//
// The hangar's posts in the layout (`stations`: "Deck crew", "launch lanes"; the routine's people, watch.mjs) are
// taken into these jobs when they come aboard (`adopt`, from crew.mjs `placeCrew`); the rest are this module's own
// (`own`), from the cast. Every crew member here draws on their own numbers (`m.rand`), never `Math.random`, and none of
// it adds a collider, a hold or a use. `?crew=0` makes none of it.

import * as THREE from 'three';
import { crewMember, removeCrew } from './crew.mjs';
import { floatIn } from './floating.mjs';
import { berthSpurs } from './sets/hangar.mjs';
import { padGeom } from './craft.mjs';

/** The numbers: who does what (`own`: [kind, side] for this module's own people), how high a crate rides, the line's
 *  length, how long each job's work takes (s, [least, most]). */
export const WORK = {
  // The last three came with the twelve-fighter hangar (COMMAND.md phase 5): appended, so the first eight keep their
  // people and their roster keys (`hangar:<k>`).
  own: [['tow', -1], ['tow', 1], ['check', 1], ['check', -1], ['hose', 1], ['drift', -1], ['drift', 1], ['drift', -1], ['check', 1], ['check', -1], ['hose', -1]],
  line: 1.7, crate: [0.75, 0.55, 0.6],
  secs: { hitch: [6, 9], unload: [9, 14], look: [4, 7], nose: [8, 14], tail: [7, 11], connect: [18, 32], stow: [6, 9], anchor: [6, 14] },
  drift: { y: [1.4, 4.2], hurry: 0.75 }
};

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** The yaw that faces from `a` toward `b` (0 faces -z). */
const yawTo = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));
const between = (r, [a, b]) => a + r() * (b - a);

const MAT = {
  crate: new THREE.MeshLambertMaterial({ color: '#5f6a52' }),
  crate2: new THREE.MeshLambertMaterial({ color: '#6c6450' }),
  strap: new THREE.MeshLambertMaterial({ color: '#c8a030' }),
  line: new THREE.MeshBasicMaterial({ color: '#ff7a30' }),
  hose: new THREE.MeshLambertMaterial({ color: '#23262a' }),
  band: new THREE.MeshLambertMaterial({ color: '#d8a530' }),
  reel: new THREE.MeshLambertMaterial({ color: '#7a2a20' }),
  steel: new THREE.MeshLambertMaterial({ color: '#59606a' })
};

export class HangarCrew {
  /** `C` the ship; `parked(i)`: is pad `i`'s fighter on her pad; `mending(i)`: are the repair crew at her. */
  constructor(C, { parked = () => true, mending = () => false, crew = true } = {}) {
    this.C = C;
    this.parked = parked;
    this.mending = mending;
    const room = (this.room = C.L.fighters?.length ? [...C.rooms.values()].find((r) => r.vacuum && r.float && r.bay) ?? [...C.rooms.values()].find((r) => r.vacuum && r.float) ?? null : null);
    this.crew = []; // for tickCrew (main.mjs)
    this.workers = [];
    if (!room || !crew) return;
    C.hangarCrew = this; // crew.mjs `placeCrew` hands it the hangar's posts (`adopt`)
    this.I = C.interiorOf(room);
    this.y0 = this.I.floorY;
    this.lay();
    this.props();
    WORK.own.forEach(([kind, side], k) => this.own(kind, side, k));
  }

  /** The gangway and the places the jobs go, from the layout (as sets/hangar.mjs and fighter-repair.mjs lay them). */
  lay() {
    const C = this.C, c = this.room, y = this.y0;
    const lock = C.L.doors.find((d) => d.between.includes(c.id) && d.between.some((id) => C.rooms.get(id)?.airlock));
    const gx = (this.gx = lock?.at ?? 0), HW = 0.8;
    this.gy = y + 0.35;
    this.za = c.z[0] + 0.15;
    this.pads = C.L.fighters.map((f, i) => {
      const s = Math.sign(f.at[0] - gx) || 1, b = C.boardAt ?? 4.6;
      return { i, s, fx: f.at[0], fz: f.at[1], sz: f.at[1] - b, x0: gx + s * HW, x1: padGeom(C.L, f).frameX + s * 0.7 };
    });
    // The forward bay, clear of everything: from the forward bulkhead to the first spur, less the netted crates.
    const firstSpur = Math.min(...this.pads.map((p) => p.sz));
    this.bay = { z: [c.z[0] + 0.6, firstSpur - 4], x: [c.x[0] + 1.2, c.x[1] - 1.2] };
    const z1 = c.z[0];
    this.anchors = { '-1': [], 1: [] };
    for (const s of [-1, 1]) {
      const A = this.anchors[s];
      // The forward bulkhead's handholds (hand height and higher up), facing forward.
      for (const x of [5.5, 9.5, 14]) A.push({ at: V(s * x, y + between(rng(x * 7 + s), [1.1, 3.2]), z1 + 0.75), face: 0, pose: 'workTable', what: 'bulkhead' });
      // The netted crates (sets/hangar.mjs `netted`, at ±12.5, six metres aft of the bulkhead): their faces and top.
      A.push({ at: V(s * 12.5, y + 1.6, z1 + 6 + 1.75), face: 0, pose: 'workTable', what: 'crates' });
      A.push({ at: V(s * (12.5 - 3.0), y + 2.0, z1 + 6), face: s > 0 ? -Math.PI / 2 : Math.PI / 2, pose: 'lookAround', what: 'crates' });
      A.push({ at: V(s * 12.5, y + 3.9, z1 + 6), face: 0, pose: 'crouchIdle', what: 'net' });
    }
    // The drone racks (fighter-repair.mjs `racks`), forward of the pads, if they are forward of the bay's end.
    for (const r of C.L.fighter?.repair?.drones?.racks ?? []) {
      const s = Math.sign(r.at[0]) || 1;
      if (r.at[2] > this.bay.z[1] + 3) continue;
      this.anchors[s].push({ at: V(r.at[0] - s * 0.9, y + r.at[1], r.at[2] - 0.8), face: s > 0 ? -Math.PI / 2 : Math.PI / 2, pose: 'workTable', what: 'rack' });
    }
    // Where a berthed ship's ramp leaves the gangway, nobody tows across it.
    this.ramps = berthSpurs(C, c, gx, this.gy).map((q) => q.zr);
  }

  /** The hose reels: one at each side's first spur, on the gangway's stringer, its drum toward the spur. */
  props() {
    this.reels = {};
    for (const s of [-1, 1]) {
      const p = this.pads.filter((q) => q.s === s).sort((a, b) => a.sz - b.sz)[0];
      if (!p) continue;
      const at = V(this.gx + s * 1.25, this.y0, p.sz - 0.95);
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.08), MAT.steel).translateY(0.18));
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.3, 14), MAT.reel);
      drum.rotation.x = Math.PI / 2;
      drum.position.y = 0.55;
      g.add(drum);
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 6, 16), MAT.hose);
      coil.position.y = 0.55;
      g.add(coil);
      g.position.copy(at);
      this.I.group.add(g);
      this.reels[s] = { at: at.clone().setY(this.y0 + 0.55), p };
    }
  }

  // --- the people ------------------------------------------------------------------------------------------------

  /** One of this module's own: kind `kind` on side `side`, the cast's person dealt from `k`. */
  own(kind, side, k) {
    const w = this.worker(kind, side, 0x9e37 + k * 101);
    w.key = k; // the roster's `hangar:<k>` (roster.mjs), the same on every page
    crewMember(this.C.L.stations.length + 31 + k * 5, 'flight', { outfit: 'vac' }).then((m) => this.start(w, m), (e) => console.warn('hangar crew could not come aboard', e));
  }

  /** A post of the hangar's in the layout (crew.mjs `placeCrew`, the routine's): theirs becomes a job (true), or not. */
  adopt(m, s) {
    if (!this.I || s.route || s.room !== this.room.id) return false;
    const side = Math.sign(s.at[0] - (this.gx ?? 0)) || 1;
    const kind = /lane/i.test(s.post ?? '') ? 'hose' : 'check';
    const w = this.worker(kind, side, 0x51a7 + Math.round(s.at[0] * 31 + s.at[1] * 17));
    w.adopted = true;
    this.start(w, m);
    return true;
  }

  worker(kind, side, seed) {
    const w = { kind, side, rand: rng(seed), m: null, step: 0, pad: null, wait: 0, gear: null };
    this.workers.push(w);
    return w;
  }

  /** Crew member `m` starts work `w`: on the grating at their side of the gangway, then the first way of their job. */
  start(w, m) {
    const C = this.C;
    w.m = m;
    m.rand = w.rand;
    m.deck = this.room.deck;
    if (!m.root.parent) this.I.group.add(m.root);
    floatIn(m, this.room);
    if (m.footPlate) m.footPlate.removeFromParent(), (m.footPlate = null);
    if (C.clipPlanes) m.root.traverse((o) => o.material && [o.material].flat().forEach((x) => (x.clippingPlanes = C.clipPlanes)));
    const z = w.kind === 'drift' ? this.bay.z[0] + 4 + w.rand() * 10 : this.za + 4 + w.rand() * Math.max(6, this.bay.z[1] - this.za); // spread along the gangway, not all setting off from its end together
    if (!w.adopted) m.root.position.set(w.kind === 'drift' ? w.side * (6 + w.rand() * 6) : this.gx + w.side * 0.35, w.kind === 'drift' ? this.y0 : this.gy, z);
    m.root.position.y = w.kind === 'drift' ? this.y0 : this.gy;
    if (!w.adopted) this.crew.push(m); // an adopted post is the routine's to tick
    if (w.kind === 'tow') w.gear = this.crate(m);
    if (w.kind === 'hose') w.gear = this.hose(w);
    if (w.kind === 'drift') w.gear = this.lanyard();
    w.wait = w.rand() * 3;
    this.next(w);
  }

  // --- the jobs' ways --------------------------------------------------------------------------------------------

  /** Gives `w` its next way: `m.route` from where they are, the stops on it (`m.stops`: turned to the work, doing it),
   *  and where they settle at its end (`m.face`, `m.restPose`, `w.dwell`). */
  next(w) {
    const m = w.m, here = m.root.position.clone();
    const lane = (z) => V(this.gx + w.side * 0.35, this.gy, z);
    const S = WORK.secs, r = w.rand;
    let pts = [here], stops = [], face = null, pose = 'workTable', dwell = 6;
    const stop = (p, s) => (pts.push(p), (stops[pts.length - 1] = s));
    if (w.kind === 'tow') {
      // Out: along the gangway to a spur, out along it, unload by her. Back: in to the gangway and forward to the stores.
      if (w.step % 2 === 0) {
        const p = this.pick(w);
        if (!p) return this.idle(w);
        w.pad = p;
        pts.push(lane(here.z), lane(p.sz));
        const end = V((p.x0 + p.x1) / 2 + w.side * 1.2, this.gy, p.sz);
        pts.push(end);
        face = yawTo(end, V(p.fx, 0, p.fz));
        dwell = between(r, S.unload);
      } else {
        const p = w.pad;
        if (p) pts.push(V(this.gx + w.side * 0.35 + w.side * 0.6, this.gy, p.sz), lane(p.sz - 0.6));
        const home = lane(this.za + 3 + r() * 3);
        pts.push(home);
        face = w.side > 0 ? -Math.PI / 2 : Math.PI / 2;
        dwell = between(r, S.hitch);
      }
    } else if (w.kind === 'check') {
      if (w.step % 2 === 1 && w.back) {
        // Back from her nose, along her spur to the gangway, before the next fighter.
        pts.push(...w.back);
        w.back = null;
        face = null;
        pose = 'lookAround';
        dwell = 0.5 + r() * 1.5;
      } else {
        // A fighter on this side: out along her spur (a look at her flank half way), off its end round to her nose.
        const p = this.pick(w);
        if (!p) return this.idle(w);
        w.pad = p;
        if (Math.abs(here.x - this.gx) > 1.2) pts.push(V(here.x, this.gy, here.z));
        pts.push(lane(here.z), lane(p.sz));
        const mid = V((p.x0 + p.x1) / 2, this.gy, p.sz);
        stop(mid, { face: yawTo(mid, V(p.fx + w.side * -3, 0, p.fz)), pose: 'lookAround', secs: S.look });
        const end = V(p.x1, this.gy, p.sz);
        stop(end, { face: yawTo(end, V(p.fx, 0, p.fz)), pose: 'workTable', secs: S.tail });
        const nose = V(p.fx + w.side * 3.9, this.y0 + 0.9, p.sz + 0.9);
        pts.push(nose);
        face = yawTo(nose, V(p.fx + w.side * 3.0, 0, p.fz));
        pose = r() < 0.5 ? 'workTable' : 'crouchIdle';
        dwell = between(r, S.nose);
        w.back = [end.clone(), lane(p.sz)];
        if (w.step % 2 === 1) w.step++; // keep out-and-back in step
      }
    } else if (w.kind === 'hose') {
      const R = this.reels[w.side];
      if (!R) return this.idle(w);
      if (w.step % 2 === 0) {
        // Out with the hose: from the reel, along the spur, to her forward flank, and connected.
        const p = this.pick(w);
        if (!p) return this.idle(w);
        w.pad = p;
        pts.push(lane(here.z), lane(p.sz));
        pts.push(V(p.x1, this.gy, p.sz));
        const port = V(p.fx + w.side * 0.6, this.y0 + 0.5, p.sz + 0.75);
        pts.push(port);
        face = yawTo(port, V(p.fx + w.side * 0.6, 0, p.fz));
        dwell = between(r, S.connect);
      } else {
        // Back in, the hose hauled after them, and stowed on the reel.
        const p = w.pad;
        if (p) pts.push(V(p.x1, this.gy, p.sz), lane(p.sz));
        const at = V(R.at.x - w.side * 0.45, this.gy, R.at.z);
        pts.push(lane(R.at.z), at);
        face = yawTo(at, R.at);
        dwell = between(r, S.stow);
      }
    } else if (w.kind === 'drift') {
      // Across the open bay to another hold on this side, the whole way in one glide, then a job there.
      // A hold nobody else is at or making for, a few metres off at least.
      const taken = new Set(this.workers.filter((o) => o !== w).map((o) => o.at));
      const A = this.anchors[w.side].filter((q) => !taken.has(q) && q !== w.at && q.at.distanceTo(here) > 4);
      if (!A.length) return this.idle(w);
      const a = A[Math.floor(r() * A.length)];
      w.from = w.at?.at.clone() ?? here.clone().setY(this.y0 + 1.2);
      w.at = a;
      const to = a.at.clone();
      // Off the hold (out from its face), over, and in to it.
      const off = V(-Math.sin(a.face), 0, -Math.cos(a.face)).multiplyScalar(-0.7);
      pts.push(to.clone().add(off));
      face = a.face;
      pose = a.pose;
      dwell = between(r, S.anchor);
      m.hurry = WORK.drift.hurry;
      m.stroke = 40; // the whole way in one push (floating.mjs `travel`)
    }
    w.step++;
    this.go(w, pts, stops, face, pose, dwell);
  }

  /** Nothing to do on this side just now: a look round where they are, and try again. */
  idle(w) {
    this.go(w, [w.m.root.position.clone()], [], w.m.root.rotation.y, 'lookAround', 6 + w.rand() * 6);
  }

  /** A fighter on `w`'s side to go to: on her pad, nobody mending her, not the one they were just at. */
  pick(w) {
    const ok = this.pads.filter((p) => p.s === w.side && this.parked(p.i) && !this.mending(p.i));
    const list = ok.length > 1 ? ok.filter((p) => p !== w.pad) : ok;
    if (!list.length) return null;
    return list[Math.floor(w.rand() * list.length)];
  }

  go(w, pts, stops, face, pose, dwell) {
    const m = w.m;
    m.route = pts.map((p) => p.clone());
    m.ys = pts.map((p) => p.y);
    m.stops = stops;
    m.leg = Math.min(1, m.route.length - 1);
    m.once = true;
    m.arrived = m.route.length < 2;
    m.go = null;
    m.settle = 0;
    m.face = face;
    m.restPose = pose;
    w.dwell = dwell;
    w.t = 0;
    if (!m.arrived) m.play('walk');
    else m.play(pose);
  }

  // --- each frame -----------------------------------------------------------------------------------------------

  /** Every frame while the hangar's deck is drawn (main.mjs): heights along the ways, the next job when one is done,
   *  and the crates, hoses and lanyards. */
  frame(dt, drawn) {
    if (!this.I || !drawn) return;
    for (const w of this.workers) {
      const m = w.m;
      if (!m) continue;
      if (!m.root.parent) {
        // Taken off by the routine (an adopted post at the change of watch): the job goes with them.
        if (w.adopted) this.drop(w);
        continue;
      }
      if (m.possessed) continue; // you are in them (possess.mjs): their job waits until you let go
      this.height(m, dt);
      if (m.arrived) {
        w.t += dt;
        if (w.t > w.dwell) this.next(w);
      }
      if (w.gear) w.gear.frame(dt, w);
    }
  }

  /** The body's height along the way: from the last point's height to the next one's, by how far along it they are. */
  height(m, dt) {
    const R = m.route, k = m.leg;
    if (!R || !m.ys) return;
    let want;
    if (m.arrived || k < 1) want = m.ys[Math.min(k, m.ys.length - 1)];
    else {
      const a = R[k - 1], b = R[k], L = Math.hypot(b.x - a.x, b.z - a.z);
      const t = L < 1e-3 ? 1 : 1 - Math.min(1, Math.hypot(b.x - m.root.position.x, b.z - m.root.position.z) / L);
      want = m.ys[k - 1] + (m.ys[k] - m.ys[k - 1]) * t;
    }
    m.root.position.y += (want - m.root.position.y) * Math.min(1, dt * 2.5);
  }

  drop(w) {
    w.gear?.remove?.();
    this.workers.splice(this.workers.indexOf(w), 1);
  }

  /** Takes every one of this module's own people off (tests). */
  dispose() {
    for (const w of [...this.workers]) {
      if (!w.adopted && w.m) removeCrew(w.m);
      this.drop(w);
    }
    this.crew.length = 0;
  }

  // --- what they work with ---------------------------------------------------------------------------------------

  /** A crate on a line behind crew member `m`: it lags, and the line pulls it along when it is taut. */
  crate(m) {
    const [W, H, D] = WORK.crate, I = this.I;
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(W, H, D), MAT.crate));
    for (const x of [-W * 0.3, W * 0.3]) g.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, H + 0.02, D + 0.02), MAT.strap).translateX(x));
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 4), MAT.line);
    I.group.add(g, line);
    const pos = m.root.position.clone().add(V(0, 0.9, 1.2)), vel = V(0, 0, 0), hand = V(), d = V();
    g.position.copy(pos);
    return {
      frame: (dt) => {
        // The hand: forward of the body's middle, a little low (the line is held at the hip as they pull).
        hand.set(0, 0.95, 0.25).applyAxisAngle(THREE.Object3D.DEFAULT_UP, m.root.rotation.y).add(m.root.position);
        d.subVectors(pos, hand);
        const L = d.length(), max = WORK.line;
        // Weightless: it keeps going until the line goes taut, then is pulled; a little damping (the line's give).
        vel.multiplyScalar(Math.max(0, 1 - 0.6 * dt));
        if (L > max) {
          const n = d.multiplyScalar(1 / L);
          pos.addScaledVector(n, max - L);
          const out = vel.dot(n);
          if (out > 0) vel.addScaledVector(n, -out);
          vel.addScaledVector(n, -(L - max) * 2);
        }
        // Kept off the grating and the deck.
        const floor = (m.ys ? Math.min(...m.ys) : this.gy) + H / 2 + 0.25;
        if (pos.y < floor) (pos.y = floor), (vel.y = Math.abs(vel.y) * 0.3);
        pos.addScaledVector(vel, dt);
        g.position.copy(pos);
        g.rotation.y += (Math.atan2(d.x, d.z) - g.rotation.y) * Math.min(1, dt * 0.8);
        stretch(line, hand, pos);
      },
      remove: () => (g.removeFromParent(), line.removeFromParent())
    };
  }

  /** The hose from the reel on `w`'s side to their hand: weightless, it floats in a loose curve, not a sag. */
  hose(w) {
    const R = this.reels[w.side], I = this.I;
    if (!R) return null;
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), MAT.hose);
    I.group.add(mesh);
    const hand = V();
    let t = 0;
    return {
      frame: (dt) => {
        if ((t -= dt) > 0) return;
        t = 0.1;
        const m = w.m;
        hand.set(0.15, 0.95, -0.35).applyAxisAngle(THREE.Object3D.DEFAULT_UP, m.root.rotation.y).add(m.root.position);
        const pts = [R.at.clone()];
        // From the reel out to the gangway's side at the spur, along the spur, to the hand, in an easy curve.
        const p = w.pad ?? R.p, out = hand.distanceTo(R.at) > 1.2;
        if (out) {
          pts.push(V(this.gx + w.side * 1.1, this.gy + 0.55, p.sz - 0.3));
          const along = Math.abs(hand.x - this.gx) > 2;
          if (along) pts.push(V((this.gx + hand.x) / 2, this.gy + 0.9 + 0.25 * Math.sin(performance.now() / 1700), p.sz + 0.35));
        }
        pts.push(hand.clone());
        if (pts.length < 3) pts.splice(1, 0, R.at.clone().lerp(hand, 0.5).add(V(0, 0.3, 0)));
        mesh.geometry.dispose();
        mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.035, 5, false);
      },
      remove: () => mesh.removeFromParent()
    };
  }

  /** A drifter's lanyard: paid out from the hold they left to their waist while they cross, reeled in at the next. */
  lanyard() {
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1, 4), MAT.line);
    this.I.group.add(line);
    const waist = V();
    return {
      frame: (dt, w) => {
        const m = w.m;
        line.visible = !m.arrived && !!w.from;
        if (!line.visible) return;
        waist.set(0, 1.0, 0).add(m.root.position);
        stretch(line, w.from, waist);
      },
      remove: () => line.removeFromParent()
    };
  }

  /** For the console: what each is doing. */
  info() {
    return this.workers.map((w) => `${w.kind}${w.side > 0 ? '+' : '-'}${w.adopted ? '*' : ''}:${w.m ? (w.m.arrived ? `at work ${w.t.toFixed(0)}/${w.dwell.toFixed(0)}s` : `going ${w.m.leg}/${w.m.route?.length - 1}`) : 'loading'}${w.pad ? ` pad ${w.pad.i + 1}` : ''}`);
  }
}

const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
/** A unit-long cylinder (along y) stretched from `a` to `b`. */
function stretch(mesh, a, b) {
  _d.subVectors(b, a);
  const L = _d.length();
  mesh.position.copy(a).addScaledVector(_d, 0.5);
  mesh.scale.set(1, Math.max(1e-3, L), 1);
  if (L > 1e-4) mesh.quaternion.setFromUnitVectors(_up, _d.multiplyScalar(1 / L));
}
