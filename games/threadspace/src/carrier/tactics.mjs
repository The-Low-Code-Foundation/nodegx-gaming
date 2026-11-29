// How a ship fights when her drive pushes only along her nose (design/TACTICS.md). Shared by our cheap ships on the map
// (fleet.mjs) and the Kiln Compact's (kiln.mjs), so both sides fly by the same rules.
//
// Three pieces, each a step on a plain state `s` ({ p, v, nose, w, ph }, as flightplan.mjs's `Mover.state`) with a
// craft's numbers `S` (the Mover's spec: `aMain`, `thr`, `alpha`, `slack`, `aJets`, `vMax`, `vJets`, `tauP`, `tol`):
//
// - `thrust(s, S, dv, dt, { nose })`: the change of velocity wanted, done the only way she can: the main drive along her
//   nose (she turns to put it there, bang-bang at `alpha`), the jets for what is left, at `aJets`. With `nose` given
//   (her guns on a target) the nose goes there instead, and the drive helps only when the change wanted is ahead of it.
//   Nothing slides at a set speed, and nothing brakes without turning over first.
// - `chase(s, S, P, V, A, dt, …)`: to a point that moves (at `V`, speeding up at `A`) and stay on it, never "there":
//   at each step the closing speed she could still stop from, through a flip (`flipTime`) and a burn at 80% of her
//   drive, plus the point's own velocity and a lead on its acceleration. A target that runs is chased, not stopped at.
//   Used for a gunship's station off her target (a cutter, a frigate, a Skua's turret) and for a strike's stand-off.
// - `dogfight(s, S, gun, T, threats, dt, rand)`: a fighter's fight with fixed forward guns, by a few standard moves:
//   * **Set up the pass** (outside gun range): close on the target with a slant (`side`), never faster than `PASS.v`
//     past her, so the gun run is long; if she is closing too fast she turns over and checks it before the merge.
//   * **Gun run** (in range): the nose on the lead point and the guns firing while it is within `gun.cone`; the drive
//     burns only when it helps (she wants more closing, or is opening), the jets keep her moving across the target's
//     line (`PASS.across`), so she is never a still target.
//   * **Pass and reverse**: she does not stop at the merge. She goes by, keeps her nose on the target as she passes,
//     and her drive, pointed at it, takes out the opening and brings her round for the next pass: the zero-g reversal,
//     shooting all the way.
//   * **Jink**: under a gun (an enemy inside `THREAT.range` with its nose on her), the slant changes every second or two.
//   * **Break**: under a gun she is not pointing back at, a hard burn square to the threat's line for `BREAK.secs`, then
//     she turns into it (`retarget`): the one on her tail becomes her target.
//   It returns { onTarget, d, aim, mode, retarget }. The caller fires when `onTarget`.
//
// No scene, no DOM. The only random numbers are the caller's own (`rand`).

import * as THREE from 'three';
import { slew } from './flightplan.mjs';

export const PASS = { v: 140, across: 60, close: 80, open: 40, near: 600, slant: 0.3, max: 300, check: 40 };
export const THREAT = { range: 1600, cone: Math.cos(0.22) };
export const BREAK = { secs: 2.6, every: 7 };
export const JINK = { min: 1.2, max: 2.8 };

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const _r = new THREE.Vector3(), _h = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _l = new THREE.Vector3();
const _aim = new THREE.Vector3(), _t = new THREE.Vector3(), _dv = new THREE.Vector3();
const ZERO = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Seconds to turn end for end and settle (flightplan.mjs `flipTime`). */
export function flipTime(S) {
  return 2 * Math.sqrt(Math.PI / Math.max(1e-5, S.alpha)) + (S.slack ?? 0.5);
}

/** The nose toward unit `dir`, the turn sped up and slowed down so as to stop on it (Mover's law). Angle left. */
export function turnTo(s, dir, alpha, dt) {
  const ang = Math.acos(clamp(s.nose.dot(dir), -1, 1));
  const want = Math.sqrt(2 * alpha * ang) * 0.95;
  s.w = Math.max(0, (s.w ?? 0) + clamp(want - (s.w ?? 0), -alpha * dt, alpha * dt));
  return slew(s.nose, dir, Math.min(ang, s.w * dt));
}

/** The change of velocity `dv` (world, used up) done by her drive along her nose and her jets. Returns { main (0–1),
 *  off (radians the nose is off where it is going) }. */
export function thrust(s, S, dv, dt, { nose = null, cone = 0.15 } = {}) {
  const aB = S.aMain * (S.thr ?? 1), need = dv.length();
  let off = 0;
  if (nose) off = turnTo(s, nose, S.alpha, dt);
  else if (need > S.aJets * 2.5) off = turnTo(s, _u.copy(dv).multiplyScalar(1 / need), S.alpha, dt);
  else s.w = Math.max(0, (s.w ?? 0) - S.alpha * dt);
  let main = 0;
  const along = dv.dot(s.nose);
  if (along > 0 && aB > 0 && (nose || off < cone)) {
    const a = Math.min(aB, along / dt);
    s.v.addScaledVector(s.nose, a * dt);
    dv.addScaledVector(s.nose, -a * dt);
    main = a / aB;
  }
  const j = Math.min(dv.length(), S.aJets * dt);
  if (j > 1e-9) s.v.addScaledVector(dv.normalize(), j);
  return { main, off };
}

/** The closing speed from `d` metres that she can still stop from at the point: through her flip, then the burn. */
export function stopSpeed(S, d) {
  const aB = S.aMain * (S.thr ?? 1) * 0.8, tf = flipTime(S) + (S.light ?? 0);
  if (aB < 0.05) return Math.min(S.vJets ?? 10, d / (S.tauP ?? 3));
  const x = Math.max(0, d - (S.tol ?? 8));
  return aB * (-tf + Math.sqrt(tf * tf + (2 * x) / aB));
}

/** One step toward the moving point `P` (velocity `V`, acceleration `A`, world), and on it: never done. `nose`: hold the
 *  nose there (a gun), the drive helping when it can. `vMax`: a cap on the closing speed where she is (near the
 *  carrier). Changes `s`; returns the distance to the point. */
export function chase(s, S, P, V, A, dt, { nose = null, vMax = Infinity, lead = 6 } = {}) {
  const r = _r.copy(P).sub(s.p), d = r.length(), rh = _h.copy(r).multiplyScalar(1 / Math.max(d, 1e-6));
  let vc = d < (S.hop ?? 200) ? Math.min(S.vJets ?? 12, d / (S.tauP ?? 3), Math.sqrt(2 * (S.aJets ?? 1) * d)) : stopSpeed(S, d);
  vc = Math.max(vc, Math.min(S.vJets ?? 12, d / (S.tauP ?? 3)));
  vc = Math.min(vc, S.vMax ?? 300, vMax);
  const want = _w.copy(V).addScaledVector(A ?? ZERO, lead).addScaledVector(rh, vc);
  const rel = _t.copy(s.v).sub(V), closing = rel.dot(rh);
  const dv = want.sub(s.v);
  const { main, off } = thrust(s, S, dv, dt, { nose });
  s.p.addScaledVector(s.v, dt);
  // In words, for the map's card (flightplan.mjs PHASE_NAME).
  s.ph = off > 0.35 ? (s.nose.dot(rh) > 0 ? 'turn' : 'flip') : main > 0.05 ? (s.nose.dot(rh) > 0 ? 'burn' : 'brake') : d < (S.hop ?? 200) ? 'jets' : closing > 1 ? 'coast' : 'pursue';
  return d;
}

/** Where a gun's round meets the target: her place `T.p` led for her velocity past the shooter over the round's time
 *  of flight (the round keeps the shooter's velocity). Into `out`; returns the time. */
export function leadPoint(s, T, speed, out) {
  const r = _t.copy(T.p).sub(s.p), d = r.length();
  const rv = _l.copy(T.v).sub(s.v);
  let tof = d / speed;
  for (let i = 0; i < 2; i++) tof = _u.copy(r).addScaledVector(rv, tof).length() / speed;
  out.copy(T.p).addScaledVector(rv, tof);
  if (T.a) out.addScaledVector(T.a, 0.5 * tof * tof);
  return tof;
}

/** The threat most on her: an enemy inside `THREAT.range` with its nose on her, nearest first. */
export function underGun(s, threats) {
  let best = null, bd = Infinity;
  for (const t of threats ?? []) {
    if (!t.nose) continue;
    const r = _t.copy(s.p).sub(t.p), d = r.length();
    if (d > THREAT.range || d >= bd) continue;
    if (r.multiplyScalar(1 / Math.max(d, 1)).dot(t.nose) > THREAT.cone) (best = t), (bd = d);
  }
  return best;
}

/** A fighter's fight against `T` ({ p, v, a?, nose? }) with fixed guns `gun` ({ range, speed, cone }): see the header.
 *  `threats`: the enemy craft about (each { p, v, nose, ref }). Changes `s` (and keeps its own `s.df`). */
export function dogfight(s, S, gun, T, threats, dt, rand = Math.random) {
  const df = (s.df ??= { mode: 'pass', t: 0, side: rand() < 0.5 ? 1 : -1, jinkT: 0, breakT: 0, cool: 0, axis: null });
  df.t += dt;
  df.cool = Math.max(0, df.cool - dt);
  const r = _r.copy(T.p).sub(s.p), d = r.length(), rh = _h.copy(r).multiplyScalar(1 / Math.max(d, 1));
  const rel = _t.copy(s.v).sub(T.v), closing = rel.dot(rh);
  // Her own way across the target's line: square to it, kept from step to step (`axis`), turned by a jink.
  if (!df.axis || Math.abs(df.axis.dot(rh)) > 0.6) {
    df.axis = new THREE.Vector3().crossVectors(rh, Math.abs(rh.y) > 0.9 ? _u.set(1, 0, 0) : UP).normalize();
    if (rand() < 0.5) df.axis.negate();
  }
  df.axis.addScaledVector(rh, -df.axis.dot(rh)).normalize();
  const threat = underGun(s, threats);
  let retarget = null;
  // Jink: under a gun, a new way across every second or two.
  if (threat && (df.jinkT -= dt) <= 0) {
    df.jinkT = JINK.min + rand() * (JINK.max - JINK.min);
    df.axis.applyAxisAngle(rh, (0.5 + rand()) * Math.PI * (rand() < 0.5 ? 1 : -1));
  }
  // Break: a gun on her that hers is not on.
  if (df.mode !== 'break' && threat && df.cool <= 0 && threat.ref !== T.ref) {
    const toThreat = _u.copy(threat.p).sub(s.p).normalize();
    if (s.nose.dot(toThreat) < 0.85) {
      df.mode = 'break';
      df.t = 0;
      df.cool = BREAK.every;
      df.breakDir = new THREE.Vector3().crossVectors(toThreat, df.axis).normalize();
      if (df.breakDir.lengthSq() < 0.5) df.breakDir.copy(df.axis);
      df.threat = threat;
    }
  }
  const aim = _aim;
  leadPoint(s, T, gun.speed, aim);
  const aimDir = aim.sub(s.p).normalize();
  let nose = null;
  if (df.mode === 'break') {
    // Hard over, square to the threat's line, flat out; then turn into it.
    thrust(s, S, _dv.copy(df.breakDir).multiplyScalar(S.aMain * 2), dt, { nose: df.breakDir });
    s.p.addScaledVector(s.v, dt);
    s.ph = 'break';
    if (df.t > BREAK.secs) {
      df.mode = 'pass';
      retarget = df.threat?.ref ?? null;
      df.threat = null;
    }
    return { onTarget: false, d, aim: aimDir, mode: 'break', retarget };
  }
  const want = _w.copy(T.v);
  if (T.a) want.addScaledVector(T.a, 3);
  if (d > gun.range * 1.3) {
    // Setting up the pass: in at a slant, at a closing speed she can check before the merge.
    // (The target may be closing too, and turning into her: she keeps a margin, 0.7 of what she could stop from.)
    const vc = Math.min(PASS.v + 0.02 * (d - gun.range * 1.3), 0.7 * stopSpeed(S, d - gun.range * 1.2) + PASS.v * 0.4, PASS.max, S.vMax ?? 450);
    want.addScaledVector(rh, vc).addScaledVector(df.axis, vc * PASS.slant);
    df.mode = 'pass';
    // Closing much faster than that: the nose comes off the target to check it (a flip and a burn); else it is on.
    const over = closing - vc;
    nose = over > PASS.check || d > gun.range * 3 ? null : aimDir;
  } else {
    // The gun run, the pass and the reversal: the nose on the lead throughout; she keeps closing slowly while out of
    // reach, opens a little inside `near` (she goes by, she does not stop), and always moves across the line.
    const vc = d > PASS.near ? PASS.close : -PASS.open;
    want.addScaledVector(rh, vc).addScaledVector(df.axis, PASS.across);
    df.mode = closing > 5 ? 'run' : 'reverse';
    nose = aimDir;
  }
  const dv = want.sub(s.v);
  const { off } = thrust(s, S, dv, dt, { nose });
  s.p.addScaledVector(s.v, dt);
  s.ph = df.mode === 'run' ? 'gunrun' : df.mode === 'reverse' ? 'reverse' : off > 0.35 ? 'flip' : 'pursue';
  const onTarget = !!nose && d < gun.range && s.nose.dot(aimDir) > Math.cos(gun.cone);
  return { onTarget, d, aim: aimDir, mode: df.mode, retarget, threat };
}

/** How likely a round is to hit, for the cheap fights: better close, worse across a fast-crossing target's line. */
export function hitChance(base, d, range, crossing) {
  return clamp((base * (1 - d / range) + 0.06) / (1 + (crossing / 220) ** 2), 0, 0.9);
}
