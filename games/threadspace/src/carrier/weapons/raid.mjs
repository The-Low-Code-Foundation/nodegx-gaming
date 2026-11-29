// The raider (a Rook corvette) and the gunnery drill's towed target: sending them, flying their passes, their guns
// and torpedo salvos, hits on them, and the raid's end. Part of `Weapons` (weapons.mjs).

import { THREE, corvette, setThrust, metal, at, box, clamp, _a, _b, _c, _d, _e, _f, _g, _q, _m, intercept, sled } from './shared.mjs';
import { softDot } from '../deep.mjs';

const _wpo = new THREE.Vector3(); // her frame's place, for `wpWorld` (its own: callers hand it the shared ones)

/** Mixed into `Weapons` (weapons.mjs). */
export const raidParts = {
  // --- the raid ------------------------------------------------------------------------------------------------------

  /** The waypoints of `n` firing passes down the side `from`, `d` metres off, in the ship's frame: in from ahead, bow
   *  to stern and back, then away. */
  passes(from, d, n) {
    const sideways = from === 'port' || from === 'starboard';
    const sign = from === 'port' || from === 'below' ? -1 : 1;
    // A point `out` metres off her side, `z` along her, in the ship's frame.
    const pt = (out, z) => new THREE.Vector3(sideways ? sign * out : 0, sideways ? this.com.y : this.com.y + sign * out, z);
    const wps = [{ p: pt(d + 1800, -2600) }];
    for (let i = 0; i < n; i++) {
      const dz = i % 2 ? -1 : 1; // bow to stern, then back
      wps.push({ p: pt(d, -1000 * dz), fire: true }, { p: pt(d, 1000 * dz), fire: true });
      wps.push({ p: pt(d + 700, 1900 * dz) }, { p: pt(d + 1700, 1700 * dz) }, { p: pt(d + 1200, 1150 * dz) });
    }
    const last = n % 2 ? 1 : -1;
    wps.push({ p: pt(d + 7000, 5000 * last), leave: true });
    return wps;
  },

  /** Puts `obj` at the first waypoint, flying for the second. `K` is its entry in the layout's `weapons` (its speed,
   *  its size, what it carries); `more` is what makes it a raider or a target. */
  contact(obj, K, from, wps, more) {
    obj.traverse((o) => o.isMesh && (o.frustumCulled = false));
    // `K.fixed` (a small ship that rolls to fight): the passes keep the attitude she has now, and follow only her place.
    const fixedQ = K.fixed ? this.C.frame.getWorldQuaternion(new THREE.Quaternion()) : null;
    const start = this.wpWorld({ fixedQ }, wps[0].p, new THREE.Vector3());
    obj.position.copy(start);
    this.scene.add(obj);
    const fwd = this.wpWorld({ fixedQ }, wps[1].p, new THREE.Vector3()).sub(start).normalize();
    this.raider = {
      obj, K, from, fixedQ, sinceHit: 99, rel: fwd.multiplyScalar(K.speed), wps, wi: 0, gunT: 2 + this.rand() * 2,
      jink: new THREE.Vector3(), jinkT: 0, weave: new THREE.Vector3(), v: fwd.clone(), gone: false, dead: false, smokeT: 0, ...more
    };
    return this.raider;
  },

  /** A waypoint `p` (the ship's frame) in the world, into `out`: turning with her, or with `R.fixedQ` held at the
   *  attitude she had when the contact began and only following her place. */
  wpWorld(R, p, out) {
    if (!R.fixedQ) return this.C.frame.localToWorld(out.copy(p));
    return out.copy(p).applyQuaternion(R.fixedQ).add(this.C.frame.getWorldPosition(_wpo));
  },

  /** A raider comes in from `from` (port, starboard, above, below) for `passes` firing passes, with `escorts` bandits
   *  (weapons/bandits.mjs; the layout's `bandit.count` by default). */
  raid(from = 'port', passes = this.W.raider.passes, escorts = this.W.bandit?.count ?? 0) {
    if (this.raider && !this.raider.gone) {
      if (!this.raider.target) return this.raider;
      this.endRaid(); // a target still out is cut loose: the real thing has turned up
    }
    const R = this.W.raider;
    const d = R.standoff[0] + this.rand() * (R.standoff[1] - R.standoff[0]);
    const obj = corvette();
    setThrust(obj, 1);
    this.tubeT = this.W.tubes?.first ?? 6; // the CIC needs a firing solution before its first salvo
    for (const b of Object.values(this.broad ?? {})) b.t = Math.max(b.t, this.W.broadside.first ?? 20);
    const raider = this.contact(obj, R, from, this.passes(from, d, passes), {
      kind: 'raider', label: 'RAIDER', centre: new THREE.Vector3(0, 1, -6), hull: R.hull,
      torpLeft: R.torpedo?.stock ?? 0, torpT: 3 + this.rand() * 3, pdcT: 0, pdcAim: null
    });
    if (this.far && R.approach) this.farOff(raider);
    this.escorts(raider, escorts);
    return raider;
  },

  // --- seen coming (design/COMMAND.md phase 1) -----------------------------------------------------------------------
  //
  // With `far` (main.mjs: the layout's `raider.approach`, and no `?near=1`), the raider is picked up a long way out by
  // its drive plume, already closing, and flies a real plan to its first pass point, `wps[0]`: turn, burn, coast, flip,
  // brake (the crew pilot's legs, pilot.mjs `stretch`, flown by a ship with one drive and no helm). It arrives there at
  // the passes' own speed and the passes take over (`R.approach` goes null). A raider that misjudges its flip
  // (`approach.late`) cannot stop in time: it goes past, brakes, and comes back on a new plan. Nothing here is a cheat:
  // its velocity changes only by what its drive and jets push, and its drive only pushes along its nose.

  /** Moves raider `R` out to where it is first seen, on the line to its first pass point, closing. */
  farOff(R) {
    const A = R.K.approach, r = this.rand;
    const c = this.C.obj.position, P = this.wpWorld(R, R.wps[0].p, new THREE.Vector3());
    // From the side it comes from, its line a little off that bearing and above or below her.
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.C.obj.quaternion);
    const out = P.clone().sub(c).normalize().applyAxisAngle(up, (r() - 0.5) * 0.7);
    out.addScaledVector(up, (r() - 0.5) * 0.35).normalize();
    const D = A.detect[0] + r() * (A.detect[1] - A.detect[0]);
    R.obj.position.copy(c).addScaledVector(out, D);
    R.rel.subVectors(P, R.obj.position).setLength(A.v0[0] + r() * (A.v0[1] - A.v0[0]));
    R.v.copy(R.rel);
    _m.lookAt(_a.copy(R.obj.position), _b.copy(R.obj.position).add(R.rel), up);
    R.obj.quaternion.setFromRotationMatrix(_m);
    R.obj.updateMatrixWorld(true);
    R.obj.visible = false; // a point of light out there (`plumeFrame`), until it is near enough to see
    const late = r() < A.late.chance ? A.late.k[0] + r() * (A.late.k[1] - A.late.k[0]) : 1;
    R.label = 'UNK DRIVE';
    R.approach = { ph: 'burn', t: 0, late, flipT: Math.PI / A.turn + 3, thrust: 1, overs: 0, flips: 0, plans: 1, seen: D };
  },

  /** One frame of the approach: where the drive points and whether it burns, from the range to the first pass point
   *  and how fast it is closing on it. In place of the passes' steering in `raiderFrame`. */
  approachFrame(R, dt) {
    const A = R.approach, K = R.K.approach, vEnd = R.K.speed;
    A.t += dt;
    const pos = R.obj.position, rel = R.rel;
    const P = this.wpWorld(R, R.wps[0].p, _a);
    const rhat = _b.subVectors(P, pos), d = rhat.length();
    rhat.multiplyScalar(1 / Math.max(d, 1e-6));
    const vc = rel.dot(rhat), sp = rel.length();
    const across = _c.copy(rel).addScaledVector(rhat, -vc);
    // What stopping costs from here: the flip (coasting), the burn at a little under full, and a margin.
    const stop = vc > vEnd ? vc * A.flipT + (vc * vc - vEnd * vEnd) / (2 * K.accel * 0.85) + K.short : 0;
    const face = _d, nose = _e.set(0, 0, -1).applyQuaternion(R.obj.quaternion);
    let drive = 0; // the drive's push wanted, m/s² along `face`
    if (A.ph === 'burn') {
      face.copy(rhat).multiplyScalar(K.vMax).sub(rel); // the change of velocity it wants: closing at vMax
      const need = face.length();
      if (need < 2) A.ph = 'coast';
      else drive = Math.min(K.accel, need / dt);
      face.normalize();
      if (stop * A.late >= d) this.flipNow(R);
    } else if (A.ph === 'coast') {
      face.copy(nose);
      if (stop * A.late >= d) this.flipNow(R);
    } else {
      face.copy(rel).negate().normalize(); // tail first
      if (A.ph === 'flip') {
        if (nose.angleTo(face) < 0.06) A.ph = vc < 0 ? 'over' : 'brake';
      } else if (A.ph === 'brake') {
        drive = clamp((vc * vc - vEnd * vEnd) / (2 * Math.max(d - K.short, 1)), 0, K.accel);
        if (vc < 0 && sp > vEnd * 1.5) {
          // Gone past: it could not stop in time. Brake hard, then come back.
          A.ph = 'over';
          A.overs++;
          this.C.bus?.emit('raider-overshoot', { speed: sp });
        } else if (vc <= vEnd + 1) {
          if (d < 2500) return this.arrived(R);
          A.ph = 'burn'; // stopped short: a new plan from here
          A.plans++;
        }
      }
      if (A.ph === 'over') {
        drive = K.accel;
        if (sp <= vEnd) {
          // Its overrun taken off: near enough, it starts its passes from here (a flip and burn would only overrun again).
          if (d < K.rejoin) return this.arrived(R);
          A.ph = 'burn';
          A.plans++;
        }
      }
    }
    // The nose turns at its rate onto where it wants to push; the drive pushes only along the nose.
    _m.lookAt(_f.set(0, 0, 0), face, _g.set(0, 1, 0).applyQuaternion(this.C.obj.quaternion));
    _q.setFromRotationMatrix(_m);
    R.obj.quaternion.rotateTowards(_q, K.turn * dt);
    nose.set(0, 0, -1).applyQuaternion(R.obj.quaternion);
    const on = nose.angleTo(face) < 0.15;
    A.thrust = on ? drive / K.accel : 0;
    if (on && drive > 0) rel.addScaledVector(nose, drive * dt);
    // Its jets take out the drift across the line, a metre a second each second at most.
    if (A.ph !== 'burn' && across.lengthSq() > 0.01) rel.addScaledVector(across, -Math.min(1, dt / Math.max(1, across.length())));
    setThrust(R.obj, A.thrust);
    R.weave.set(0, 0, 0);
    R.v.copy(rel);
    pos.addScaledVector(R.v, dt).addScaledVector(this.body.vel, dt);
    R.obj.visible = pos.distanceTo(this.C.obj.position) < 30000;
    R.obj.updateMatrixWorld(true);
  },

  flipNow(R) {
    const A = R.approach;
    A.ph = 'flip';
    A.flips++;
    this.C.bus?.emit('raider-turnover', { late: A.late < 1 });
  },

  /** At its first pass point, at the passes' speed: the passes take over (`raiderFrame`). */
  arrived(R) {
    R.approach = null;
    R.obj.visible = true;
    setThrust(R.obj, 1);
    this.C.bus?.emit('raider-arrived');
  },

  /** When the CIC reckons raider `R` will be inside `range` m of her, and at its first pass point, if it flies the
   *  usual plan from here (on time: the CIC cannot know it will flip late). Seconds: { weapons, arrive }, 0 once there. */
  approachEta(R, range) {
    const A = R.approach, K = R.K.approach, vEnd = R.K.speed;
    const P = this.wpWorld(R, R.wps[0].p, _a);
    let d = P.distanceTo(R.obj.position);
    const off = R.obj.position.distanceTo(this.C.obj.position) - d; // her range less the point's
    if (!A) return { weapons: d + off <= range ? 0 : null, arrive: 0 };
    let v = R.rel.dot(_b.subVectors(P, R.obj.position).normalize()), ph = A.ph === 'over' ? 'over' : A.ph, t = 0, tw = d + off <= range ? 0 : null;
    let flip = ph === 'flip' ? _c.set(0, 0, -1).applyQuaternion(R.obj.quaternion).angleTo(_d.copy(R.rel).negate()) / K.turn : 0;
    const step = 1;
    for (let i = 0; i < 900; i++) {
      const stop = v > vEnd ? v * A.flipT + (v * v - vEnd * vEnd) / (2 * K.accel * 0.85) + K.short : 0;
      let a = 0;
      if (ph === 'burn') {
        a = Math.min(K.accel, (K.vMax - v) / step);
        if (stop >= d) (ph = 'flip'), (flip = A.flipT), (a = 0);
      } else if (ph === 'coast') {
        if (stop >= d) (ph = 'flip'), (flip = A.flipT);
      } else if (ph === 'flip') {
        if ((flip -= step) <= 0) ph = v < 0 ? 'over' : 'brake';
      } else if (ph === 'brake') {
        a = -clamp((v * v - vEnd * vEnd) / (2 * Math.max(d - K.short, 1)), 0, K.accel);
        if (v <= vEnd + 1) return { weapons: tw ?? t, arrive: t };
      } else if (ph === 'over') {
        a = K.accel;
        if (v >= -vEnd) {
          if (d < K.rejoin) return { weapons: tw ?? t, arrive: t };
          ph = 'burn';
        }
      }
      v += a * step;
      d -= v * step;
      t += step;
      if (tw == null && d + off <= range) tw = t;
    }
    return { weapons: tw, arrive: null };
  },

  /** The raider seen from far off: its drive is a point of light (it is too small to see past a few kilometres),
   *  bright while it burns and brightest braking, when its plume points at her; nothing while it coasts. */
  plumeFrame(camera) {
    const R = this.raider;
    const p = (this.plume ??= plumePoint(this.scene));
    const range = R && !R.gone && !R.dead && camera ? R.obj.position.distanceTo(camera.position) : 0;
    if (!range || range < 3000) return void (p.visible = false);
    const toUs = _a.subVectors(camera.position, R.obj.position).normalize();
    const nose = _b.set(0, 0, -1).applyQuaternion(R.obj.quaternion);
    const thrust = R.approach ? R.approach.thrust : 1;
    const aspect = 0.5 + 0.5 * Math.max(0, -nose.dot(toUs)); // the plume, out of its tail, toward us
    const k = thrust * aspect * clamp(Math.sqrt(80000 / range), 0.55, 1) * clamp((range - 3000) / 4000, 0, 1);
    p.visible = k > 0.02;
    p.position.copy(camera.position).addScaledVector(toUs, -3000);
    p.material.opacity = Math.min(1, 1.6 * k * (0.85 + 0.15 * Math.sin(this.time * 21) * Math.sin(this.time * 6.3)));
    p.material.size = 5 + 7 * k;
  },

  /** A gunnery drill: a tug streams a target sled down the side `from` on straight, steady passes (the layout's
   *  `weapons.target`). Nothing shoots back, the gun crews hold their fire, and every hit on the sled is counted
   *  (`raider.hits`, and `byYou` for your own). `dismiss()` sends the tug home early. */
  drill(from = 'starboard', passes = this.W.target.passes) {
    if (this.raider && !this.raider.gone) return this.raider;
    const T = this.W.target;
    const d = T.standoff[0] + this.rand() * (T.standoff[1] - T.standoff[0]);
    return this.contact(sled(T.tow), T, from, this.passes(from, d, passes), {
      target: true, label: 'TARGET', centre: new THREE.Vector3(), hull: Infinity, shield: 0, hits: 0, strobeT: 0
    });
  },

  /** The contact breaks off now (a target tug sent home once the shoot is done). */
  dismiss() {
    const R = this.raider;
    if (R && !R.gone && !R.dead) R.wi = R.wps.length - 1;
  },

  raiderFrame(dt) {
    const R = this.raider;
    if (!R || R.gone) return;
    const K = R.K;
    if (R.dead) return;
    // Steer for the next waypoint, which is in the carrier's frame (it moves and turns with her; `fixedQ`: it only moves).
    // Seen coming, it is still on its way in: the approach flies it (`approachFrame`).
    const wp = R.wps[R.wi];
    // A Mattock's hits (weapons/mattocks.mjs, `R.aims`): her drive out, she drifts; her parts out, they stop.
    const A = R.aims;
    if (R.adrift) this.adriftFrame(R, dt);
    else if (R.approach) this.approachFrame(R, dt);
    else this.passFrame(R, wp, dt);
    R.sinceHit += dt;
    // Its turrets track the carrier.
    const centre = this.C.obj.position;
    for (const t of R.obj.userData.turrets ?? []) {
      if (t.out) continue;
      t.yaw.worldToLocal(_a.copy(centre));
      t.yaw.rotation.y = Math.atan2(-_a.x, -_a.z) + t.yaw.rotation.y;
      t.pitch.rotation.x = clamp(Math.atan2(_a.y, Math.hypot(_a.x, _a.z)), -0.2, 0.8);
    }
    const dist = R.obj.position.distanceTo(centre);
    // Its torpedoes: a salvo every so often while the carrier is in their reach, until it has none left.
    const T = K.torpedo;
    if (T && !R.target && !wp.leave && R.torpLeft > 0 && !A?.isOut('tubes') && (R.torpT -= dt) <= 0 && dist > T.range[0] && dist < T.range[1]) {
      R.torpT = T.every * (0.8 + 0.4 * this.rand()) * (A?.isOut('bridge') ? 2 : 1);
      for (let i = 0; i < Math.min(T.salvo, R.torpLeft); i++) this.launchAtCarrier(R, i);
      R.torpLeft -= Math.min(T.salvo, R.torpLeft);
      if (!this.torpCalled || this.time - this.torpCalled > 12) {
        this.torpCalled = this.time;
        this.C.bus?.emit('call', { id: 'torpedoes-inbound' });
        this.dc?.say(null, 'Torpedoes inbound: point defence tracking.', 0, 5);
      }
    }
    // Its own point defence against the carrier's torpedoes.
    if (K.pdc) this.raiderPdc(R, dt);
    // Its guns, on a pass.
    R.gunT -= dt;
    // Her turrets a Mattock has put out (none: no shells; one: half as many), and her bridge hit (half as often again).
    const gunsUp = A ? (R.obj.userData.turrets ?? []).filter((t) => !t.out).length : 2;
    if (K.gun && wp.fire && gunsUp && dist < K.gun.range && R.gunT <= 0) {
      R.gunT = (K.gun.every[0] + this.rand() * (K.gun.every[1] - K.gun.every[0])) * (A ? (gunsUp < 2 ? 2 : 1) * (A.isOut('bridge') ? 2 : 1) : 1);
      this.raiderShot(R);
    }
    // Its turrets turn on a fighter that comes within reach: light, quick shots, led for how she is flying now.
    const fi = this.fighter;
    if (K.flak && fi?.flying && gunsUp && !this.crippled && !wp.leave && (R.flakT = (R.flakT ?? 1.5) - dt) <= 0 && fi.obj.position.distanceTo(R.obj.position) < K.flak.range) {
      R.flakT = K.flak.every[0] + this.rand() * (K.flak.every[1] - K.flak.every[0]);
      this.flakShot(R, fi);
    }
    if (wp.leave && dist > (K.clear ?? 5500)) R.target ? this.endRaid(null, 'The target tug is clear.') : this.endRaid('raider-off', 'The raider is breaking off.');
    // A target's strobe, so you can find it against the stars.
    if (R.target && !R.gone && (R.strobeT -= dt) <= 0) {
      R.strobeT = 1.2;
      this.flash(R.obj.position, 7, '#ffffff', 0.12);
    }
    // Burning once its hull is badly hurt.
    if (!R.target && R.hull < K.hull * 0.5 && (R.smokeT -= dt) <= 0) {
      R.smokeT = 0.08;
      _a.set((this.rand() - 0.5) * 16, 4, (this.rand() - 0.2) * 40).applyMatrix4(R.obj.matrixWorld);
      this.flash(_a, 2 + this.rand() * 3, '#ff8a30', 0.5);
    }
  },

  /** One frame of the firing passes: steer for waypoint `wp` (the steering, the jinking, the move and the nose). */
  passFrame(R, wp, dt) {
    const K = R.K;
    const target = this.wpWorld(R, wp.p, _a);
    const to = _b.subVectors(target, R.obj.position);
    if (to.length() < 160 && R.wi < R.wps.length - 1) R.wi++;
    const want = _c.copy(to).normalize().multiplyScalar(K.speed * (wp.leave ? 1.6 : 1));
    const dv = _d.subVectors(want, R.rel);
    const step = K.accel * dt;
    if (dv.length() > step) dv.setLength(step);
    R.rel.add(dv);
    // Jinking: a sideways push that changes every second or two, so a long shot (seconds in flight) misses and a close
    // one does not.
    if ((R.jinkT -= dt) <= 0) {
      R.jinkT = 1.2 + this.rand() * 1.6;
      R.jink.set(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5);
      R.jink.addScaledVector(R.rel, -R.jink.dot(R.rel) / Math.max(1, R.rel.lengthSq())).setLength(K.jink ?? 0);
      if (R.weave.dot(R.jink) > 0 && this.rand() < 0.6) R.jink.negate(); // weave back and forth, not off in a line
    }
    R.weave.addScaledVector(R.jink, dt).multiplyScalar(1 - Math.min(1, dt * 0.4));
    if (R.weave.length() > 45) R.weave.setLength(45);
    R.v.copy(R.rel).add(R.weave); // its whole velocity past her: what a gun has to lead
    R.obj.position.addScaledVector(R.v, dt).addScaledVector(this.body.vel, dt);
    // Nose along its way past her, banking into the turn.
    _m.lookAt(_a.copy(R.obj.position), _b.copy(R.obj.position).add(R.rel), _c.copy(this.C.obj.up).applyQuaternion(this.C.obj.quaternion));
    _q.setFromRotationMatrix(_m);
    R.obj.quaternion.slerp(_q, Math.min(1, dt * 2.5));
    R.obj.updateMatrixWorld(true);
  },

  /** One shell from the raider, aimed into a compartment chosen by size, led for how it and the carrier are moving. */
  raiderShot(R) {
    const K = R.K, r = this.rand;
    const n = this.ship.pick();
    const b = n.b;
    _a.set(b.x[0] + (b.x[1] - b.x[0]) * (0.2 + 0.6 * r()), b.y[0] + (b.y[1] - b.y[0]) * (0.2 + 0.6 * r()), b.z[0] + (b.z[1] - b.z[0]) * (0.2 + 0.6 * r()));
    const aim = this.C.frame.localToWorld(_a);
    const turrets = R.obj.userData.turrets ?? [];
    const t = turrets[Math.floor(r() * turrets.length)];
    const muzzle = t ? t.pitch.localToWorld(t.tip.clone()) : R.obj.position.clone();
    // The shell's speed past her is its own plus the raider's: lead so that sum points at the target.
    const u = _b.subVectors(aim, muzzle).normalize();
    const rel = R.v, s = K.gun.shell;
    const ur = u.dot(rel);
    const k = ur + Math.sqrt(Math.max(0, ur * ur - rel.lengthSq() + s * s));
    const dir = _c.copy(u).multiplyScalar(k).sub(rel).divideScalar(s);
    dir.x += (r() - 0.5) * 2 * K.gun.spread;
    dir.y += (r() - 0.5) * 2 * K.gun.spread;
    dir.z += (r() - 0.5) * 2 * K.gun.spread;
    dir.normalize();
    const vel = dir.multiplyScalar(s).add(R.v).add(this.body.vel);
    this.fire(muzzle, vel, false, K.gun.range / s + 1);
    // Its muzzle blast, a size below a turret's, carried along with the raider (unseeded: looks only).
    this.blast(muzzle, _d.copy(vel).sub(R.v).sub(this.body.vel).normalize(), 0.8, '#ff9a60', _a.copy(R.v).add(this.body.vel));
    this.sfx?.play('turbolaser', this.ear ? this.ear.distanceTo(muzzle) * 0.6 : 800);
  },

  /** One shot from the raider at the fighter: aimed where she will be if she flies on as she is, so a fighter that
   *  keeps changing her velocity is missed and one that flies straight is not. */
  flakShot(R, fi) {
    const K = R.K.flak, r = this.rand;
    const turrets = R.obj.userData.turrets ?? [];
    const t = turrets[Math.floor(r() * turrets.length)];
    const muzzle = t ? t.pitch.localToWorld(t.tip.clone()) : R.obj.position.clone();
    const own = _a.copy(R.v).add(this.body.vel); // the raider's velocity in the world: its shells keep it
    const to = _b.subVectors(fi.obj.position, muzzle);
    const tt = intercept(to, _c.copy(fi.body.vel).sub(own), K.shell);
    if (tt == null) return;
    const dir = to.addScaledVector(_c, tt).normalize();
    dir.x += (r() - 0.5) * 2 * K.spread;
    dir.y += (r() - 0.5) * 2 * K.spread;
    dir.z += (r() - 0.5) * 2 * K.spread;
    const s = this.fire(muzzle, dir.normalize().multiplyScalar(K.shell).add(own), false, K.range / K.shell + 1, K.damage[0] + r() * (K.damage[1] - K.damage[0]));
    s.flak = true;
    this.puffs?.muzzle(muzzle, _d.copy(dir).sub(own).normalize(), 0.3, { color: '#ff9a60', v0: own });
    this.sfx?.play('turbolaser', this.ear ? this.ear.distanceTo(muzzle) * 0.8 : 900);
  },

  /** The fighter is hit at `p` (world). With her damage map (`fdmg`, fighter-damage.mjs) the hit lands on a part of her
   *  and does what that part does, and her hull (`fhull`) is what is left of all of them; without it, her hull takes
   *  it (the layout's `weapons.fighter.hull`). She is thrown about, and dead in space (`fdmg.dead`, or nothing left) she
   *  says `fighter-down`: hands off, and the tug goes out to tow her in (main.mjs, rescue.mjs). She is mended on her
   *  pad. `dir` (world): the way the shot was going relative to her (a crash: into her); `blast` a missile's burst.
   *  `crash` (collide.mjs): the speed she hit something at; if that finishes her she breaks up instead, a fireball
   *  and her pieces, and says `fighter-wrecked` (main.mjs: you come round in the sick bay, the spare on her pad). */
  fighterHit(p, dmg, crash = 0, dir = null, blast = false) {
    const D = this.fdmg;
    if (D) {
      D.hit(p, dmg, { dir, crash, blast });
      this.fhull = D.total;
    } else this.fhull = Math.max(0, this.fhull - dmg);
    this.jolt = 1;
    this.flash(p, 3, '#ffb070', 0.3);
    this.flash(p, 1.5, '#ffffff', 0.1);
    this.sfx?.play('boom', 30, 12);
    if ((D ? !D.dead : this.fhull > 0) || this.crippled) return;
    this.crippled = true;
    if (crash) {
      const fi = this.fighter, c = fi.obj.getWorldPosition(new THREE.Vector3());
      this.flash(c, 14, '#ffb050', 1.2);
      this.flash(c, 7, '#ffffff', 0.25);
      const wreck = metal('#8d897e', { rough: 0.6 });
      for (let i = 0; i < 6; i++) {
        const piece = box(0.4 + this.rand() * 1.6, 0.2 + this.rand() * 0.6, 0.6 + this.rand() * 2.2, wreck);
        piece.position.copy(c);
        this.scene.add(piece);
        this.fx.push({ kind: 'debris', mesh: piece, t: 0, life: 12, vel: fi.body.vel.clone().multiplyScalar(0.3).add(new THREE.Vector3((this.rand() - 0.5) * 24, (this.rand() - 0.5) * 24, (this.rand() - 0.5) * 24)), spin: new THREE.Vector3(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(5) });
      }
      this.sfx?.play('boom', 20, 25);
      fi.wreck();
      this.C.bus?.emit('fighter-wrecked', { speed: crash, pad: fi.index });
      return;
    }
    this.C.bus?.emit('call', { id: 'fighter-down' });
    this.dc?.say(null, 'You are hit and dead in space: hands off, a tug is coming out to bring you in.', 0, 8);
    this.C.bus?.emit('fighter-down');
  },

  /** The raid is over: `call` is the announcement (an id), `text` the card's line. */
  endRaid(call, text) {
    const R = this.raider;
    if (!R || R.gone) return;
    R.gone = true;
    if (!R.dead) R.obj.removeFromParent();
    this.ship.raidOver();
    if (call) this.C.bus?.emit('call', { id: call });
    if (text) this.dc?.say(null, text, 0, 6);
  },

  /** The raider is hit at `p` (world): its hull takes it, and at nothing it blows up. */
  raiderHit(p, dmg, you = false, small = false) {
    const R = this.raider, K = R.K;
    R.sinceHit = 0;
    if (R.target) {
      // The sled: a hit is a burst on it and a mark on the score. It is not there to be sunk.
      R.hits++;
      this.flash(p, 10, '#ffc070', 0.5);
      this.flash(p, 5, '#ffffff', 0.15);
      this.sfx?.play('boom', this.ear ? Math.min(900, this.ear.distanceTo(p) * 0.5) : 600, 10);
      return;
    }
    R.hull -= dmg;
    if (small) this.flash(p, 1.6, '#ffd090', 0.08); // a point defence round: a spark on its armour
    else {
      this.flash(p, 9, '#ffc070', 0.45);
      this.flash(p, 5, '#ffffff', 0.12);
      this.impact(p, null, 1.2, '#ffc070');
    }
    if (R.hull > 0) return;
    // Destroyed: a fireball, and the wreck in pieces.
    R.dead = true;
    R.killedByYou = you;
    const c = R.obj.position.clone();
    this.flash(c, 70, '#ffb050', 1.6);
    this.flash(c, 35, '#ffffff', 0.4);
    this.ring(c, new THREE.Vector3(0, 1, 0).applyQuaternion(R.obj.quaternion), 160, '#ffb060', 1.1);
    this.sparkBurst(c, 120, { speed: 160, v0: _b.copy(R.v).add(this.body.vel).clone(), life: 2.2, color: '#ffa040', w: 0.5, k: 1.7 });
    for (let i = 0; i < 6; i++) this.flash(_a.copy(c).add(new THREE.Vector3((this.rand() - 0.5) * 30, (this.rand() - 0.5) * 16, (this.rand() - 0.5) * 70)), 20 + this.rand() * 20, '#ff7a30', 0.9 + this.rand());
    const wreck = metal('#5a3634', { rough: 0.7 });
    const vel = R.v.clone().add(this.body.vel);
    for (let i = 0; i < 7; i++) {
      const piece = box(4 + this.rand() * 10, 3 + this.rand() * 6, 6 + this.rand() * 18, wreck);
      piece.position.copy(c).add(new THREE.Vector3((this.rand() - 0.5) * 16, (this.rand() - 0.5) * 8, (this.rand() - 0.5) * 60));
      this.scene.add(piece);
      this.fx.push({ kind: 'debris', mesh: piece, t: 0, life: 25, vel: vel.clone().add(new THREE.Vector3((this.rand() - 0.5) * 70, (this.rand() - 0.5) * 70, (this.rand() - 0.5) * 70)), spin: new THREE.Vector3(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(2) });
    }
    R.obj.removeFromParent();
    this.sfx?.play('boom', this.ear ? Math.min(900, this.ear.distanceTo(c) * 0.5) : 600, 60);
    this.endRaid('splash', 'Splash one: the raider is destroyed.');
  }
};


/** The far raider's drive: one soft point that rides with the camera, as the stars do (`plumeFrame`). */
function plumePoint(scene) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ map: softDot(), color: '#ffd2a8', size: 6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  p.frustumCulled = false;
  p.renderOrder = -6;
  p.name = 'raider-plume';
  scene.add(p);
  return p;
}
