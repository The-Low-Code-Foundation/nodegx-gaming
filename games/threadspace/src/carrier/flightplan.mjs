// Flight plans as the map draws and times them (design/COMMAND.md phase 4): a move is the real thing, turn, burn,
// coast, flip, brake, and the jets for the last metres, never a straight slide at a set speed.
//
// `Mover` is the crew pilot's stretch (pilot.mjs `stretch`) as sums on a point: the same phases, the same rule for
// when to turn over (her closing speed through the flip and the light-up, then the burn at 85% of what she plans on,
// and `short` metres for the jets), the same "nose along the change of velocity she needs" while she burns and the jets
// taking out what drift she has across the line. It has no controls, no error and no reaction time: it is how a ship
// the map flies cheaply moves (fleet.mjs), and, run forward, what the map draws for any order, the carrier's too, whose
// real move is flown by the crew pilot at her helm (so the drawn plan is her plan, give or take the pilot's hands).
//
// A target can move: `T` (world) drifts at `vT`, and everything is reckoned against it, so "escort her" and "come
// home to the bay" are the same move as "go there".
//
// A craft's numbers (`spec`): `aMain` (m/s², the drive flat out), `thr` (of it, what a burn uses), `alpha` (rad/s²,
// how fast she can start and stop a turn), `slack` (s added to a turn end for end: a pilot's hands), `aJets` (m/s² on
// the jets), `vMax`, `vJets` (m/s caps), `hop` (m: nearer than this, the jets alone), `tol` (m: "there"), `short` (m:
// the jets' last stretch), `tauP` (s: how gently the jets close the last metres), `light` (s before her drive lights).
//
// Nothing here draws a random number or touches the scene.

import * as THREE from 'three';

const _r = new THREE.Vector3(), _h = new THREE.Vector3(), _d = new THREE.Vector3(), _x = new THREE.Vector3(), _vr = new THREE.Vector3();
const _p = new THREE.Vector3(), _n = new THREE.Vector3();

export const PHASE_NAME = { plan: 'planning', jets: 'on the jets', turn: 'turning to burn', burn: 'burning', coast: 'coasting', flip: 'turning over', brake: 'braking', there: 'on station', pursue: 'closing', gunrun: 'on a gun run', reverse: 'reversing onto her', break: 'breaking', rejoin: 'rejoining' };

/** Rotates unit vector `n` toward unit vector `to` by at most `a` radians (in place). Returns the angle left. */
export function slew(n, to, a) {
  const c = Math.max(-1, Math.min(1, n.dot(to))), ang = Math.acos(c);
  if (ang < 1e-6) return 0;
  if (a >= ang) return n.copy(to), 0;
  // The way round: across `to` from `n` (any way at all when they are opposite).
  _x.copy(to).addScaledVector(n, -c);
  if (_x.lengthSq() < 1e-10) _x.set(0, 1, 0).cross(n).lengthSq() > 1e-6 ? _x.set(0, 1, 0).cross(n) : _x.set(1, 0, 0);
  _x.normalize();
  const s = Math.sin(a), k = Math.cos(a);
  n.multiplyScalar(k).addScaledVector(_x, s).normalize();
  return ang - a;
}

const OWN = new Set(['plan', 'jets', 'there', 'turn', 'burn', 'coast', 'flip', 'brake']);

/** Caps vector `v` at length `m` (in place). */
const capLen = (v, m) => (v.lengthSq() > m * m ? v.setLength(m) : v);

export class Mover {
  constructor(spec) {
    this.S = { thr: 1, slack: 0.5, vMax: 300, vJets: 12, hop: 300, tol: 8, short: 40, tauP: 3, light: 0, ...spec };
  }

  /** Seconds to turn her end for end and settle (the pilot's `flipTime`). */
  flipTime() {
    const S = this.S;
    return 2 * Math.sqrt(Math.PI / Math.max(1e-5, S.alpha)) + S.slack;
  }

  /** How far she runs from closing at `vc` to stopped: through the flip and the light-up, then the burn, then the jets. */
  stopDist(vc, vEnd = 0) {
    const S = this.S, aB = S.aMain * S.thr;
    return vc > vEnd + 1 ? vc * (this.flipTime() + S.light) + (vc * vc - vEnd * vEnd) / (2 * aB * 0.85) + S.short + S.tol : 0;
  }

  /** A fresh state: place `p`, velocity `v` (world), nose `nose` (unit), turning at `w` rad/s. */
  static state(p, v, nose, w = 0) {
    return { p: p.clone(), v: v.clone(), nose: nose.clone().normalize(), w, ph: 'plan', t: 0 };
  }

  /** One step of `dt` seconds toward `T` (world), which moves at `vT`. Changes `s`. Returns the distance to go; `s.ph`
   *  is 'there' once she is stopped on it. `hold`: keep station on it (the jets only, never 'there'). */
  step(s, T, vT, dt, { hold = false, vMax = Infinity } = {}) {
    const S = this.S, aB = S.aMain * S.thr;
    s.t += dt;
    if (!OWN.has(s.ph)) s.ph = 'plan'; // fresh from a fight (tactics.mjs's phases): plan the move again
    const r = _r.copy(T).sub(s.p), d = r.length(), rh = _h.copy(r).multiplyScalar(1 / Math.max(d, 1e-6));
    const vr = _vr.copy(s.v).sub(vT), sp = vr.length(), vc = vr.dot(rh);
    if (s.ph === 'plan' || (hold && s.ph !== 'jets' && s.ph !== 'there')) s.ph = hold || d < S.hop || S.aMain < 0.2 ? 'jets' : 'turn';
    if (s.ph === 'there' && !hold && d > S.tol * 3) s.ph = 'jets';
    // Off station and far: a move again, not a crawl on the jets.
    if (s.ph === 'jets' && !hold && d > S.hop * 1.5 && S.aMain >= 0.2) (s.ph = 'turn'), (s.turnAt = null);
    // The jets take out what drift she has across the line (her drive pushes only along her nose).
    const across = () => s.v.sub(capLen(_d.copy(vr).addScaledVector(rh, -vc), S.aJets * dt));
    const turnTo = (dir) => {
      // A turn on her jets: speeding up, then slowing it down so as to stop on the line (bang-bang, rate `w`).
      const ang = Math.acos(Math.max(-1, Math.min(1, s.nose.dot(dir))));
      const want = Math.sqrt(2 * S.alpha * ang) * 0.95;
      s.w += Math.max(-S.alpha * dt, Math.min(S.alpha * dt, want - s.w));
      s.w = Math.max(0, s.w);
      return slew(s.nose, dir, Math.min(ang, s.w * dt));
    };
    if (s.ph === 'jets' || s.ph === 'there') {
      // Straight at it on the jets, never faster than she could stop from.
      const v = Math.min(S.vJets, d / S.tauP, Math.sqrt(2 * S.aJets * Math.max(0, d)));
      const want = _d.copy(rh).multiplyScalar(v).add(vT);
      s.v.add(capLen(want.sub(s.v), S.aJets * dt));
      // `face`: a hop on the jets turns her to face the way she goes, as a pilot would (the map reads it as a ship
      // going somewhere, not a model sliding); holding station, or at the last metres, she stays as she lies.
      if (S.face && !hold && d > S.tol * 4) turnTo(rh);
      else s.w = Math.max(0, s.w - S.alpha * dt);
      if (!hold && d < S.tol && sp < 0.5) s.ph = 'there';
    } else if (s.ph === 'turn' || s.ph === 'burn' || s.ph === 'coast') {
      // The nose along the change of velocity she needs: at the point, less whatever she has across the line to it.
      const dir = _n.copy(rh).multiplyScalar(Math.max(vc, 0) + 30).sub(vr).normalize();
      const off = turnTo(dir);
      across();
      const vCap = Math.min(S.vMax, vMax); // `vMax`: a limit where she is (fleet.mjs: slow near the carrier)
      if (s.ph === 'turn') {
        // Round and settling (a target that moves never lets the turn quite stop): light the drive.
        if (off < 0.05 && (s.w < 0.02 || off < 0.02 || s.t - (s.turnAt ??= s.t) > 3 * Math.sqrt(Math.PI / Math.max(1e-5, S.alpha)))) (s.ph = 'burn'), (s.turnAt = null);
      } else if (s.ph === 'burn') {
        if (off < 0.12) s.v.addScaledVector(s.nose, aB * dt);
        if (vc >= vCap) s.ph = 'coast';
      } else if (vc < vCap - 5 && off < 0.12) s.ph = 'burn'; // coasting under a limit that has opened up (clear of the carrier)
      if (s.ph !== 'turn' && this.stopDist(vc) >= d) s.ph = 'flip';
    } else if (s.ph === 'flip' || s.ph === 'brake') {
      // Tail first: the nose against the way she is going.
      const off = sp > 1.5 ? turnTo(_n.copy(vr).negate().normalize()) : 0;
      across();
      const need = (vc * vc) / (2 * Math.max(d - S.short, 1));
      if (s.ph === 'flip') {
        if (off < 0.06 && need >= aB * 0.8) s.ph = 'brake';
      } else if (off < 0.2) s.v.addScaledVector(s.nose, Math.min(S.aMain, need) * dt);
      if (sp <= 3 || vc <= 0.5) s.ph = 'jets';
    }
    s.p.addScaledVector(s.v, dt);
    return d;
  }

  /** The plan from state `s0` to `T` (moving at `vT`), run forward in steps of `dt` up to `max` seconds: the path, a mark
   *  at each change of phase, the time each phase takes, and when she is there (`eta`, null if not inside `max`). */
  predict(s0, T, vT, { dt = 1, max = 3600, every = 1 } = {}) {
    const s = { ...s0, p: s0.p.clone(), v: s0.v.clone(), nose: s0.nose.clone(), ph: s0.ph ?? 'plan', t: 0 };
    const t0 = T.clone(), legs = {}, marks = [], pts = [s.p.clone()];
    let was = s.ph === 'plan' ? null : s.ph, eta = null, k = 0;
    // A long move is stepped coarser: as fine as she turns, at most a 200th of the way.
    for (let t = 0; t < max; t += dt) {
      _p.copy(t0).addScaledVector(vT, t);
      this.step(s, _p, vT, dt);
      if (s.ph !== was) marks.push({ ph: s.ph, t, p: s.p.clone() }), (was = s.ph);
      legs[s.ph] = (legs[s.ph] ?? 0) + dt;
      if (++k % every === 0) pts.push(s.p.clone());
      if (s.ph === 'there') {
        eta = t + dt;
        break;
      }
    }
    pts.push(s.p.clone());
    return { pts, marks, legs, eta, end: s.p.clone(), T: _p.clone() };
  }
}

/** "2:35", "45 s", "1 h 04". */
export function clockOf(s) {
  if (s == null || !Number.isFinite(s)) return '—';
  s = Math.max(0, Math.round(s));
  if (s < 60) return `${s} s`;
  if (s >= 3600) return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The legs of a plan in words: "turn 20 s · burn 1:10 · coast 3:00 · flip 40 s · brake 1:05". */
export function legsOf(P) {
  const L = P.legs, out = [];
  for (const k of ['turn', 'burn', 'coast', 'flip', 'brake']) if (L[k] >= 1) out.push(`${k} ${clockOf(L[k])}`);
  if (!out.length && L.jets) out.push(`on the jets ${clockOf(L.jets)}`);
  return out.join(' · ');
}
