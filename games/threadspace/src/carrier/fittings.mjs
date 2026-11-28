// A frigate's moving fittings, from her layout (tools/heron.mjs, tools/shrike.mjs): the Heron's crew pods (`L.pods`),
// the Shrike's breaching collar (`L.collar`) and tow booms (`L.tow`). Built into her outside by layout.mjs
// `buildCarrier` (`C.fittings`), so they come with her wherever she is drawn: her own page, moored beside the carrier,
// flying on the map. Looks only: nothing here keeps the ship's state beyond where the parts are.
//
// The pods: each collar turns about her axis (`dir`), carrying two pods half a turn apart on telescoping arms. Out, the
// arms are at `deployedR` and the collar turns at `rpm`; to stow, the collar spins down over `SPIN_S`, stops with the
// pods level (lying along x, a quarter turn from k = 0's straight down), and the arms run in to `stowedR` over `REEL_S`.
// Putting them out is the same backwards. `goal.pods` says which way; `podsOut()` is whether they are all the way out
// and turning, `podsIn()` whether they are all the way in and still (fleet.mjs waits on it before she moors).
//
// The collar runs out `ext` metres in `COLLAR_S`; the booms lift `lift` radians in `BOOM_S`.

import * as THREE from 'three';
import { loft, metal, DARK, TRIM } from '../ships.mjs';
import { box, at, glow } from '../util.mjs';

const SPIN_S = 30, REEL_S = 16, COLLAR_S = 6, BOOM_S = 5;
const LEVEL = Math.PI / 2; // the collar's angle with the pods lying along x

/** `C.fittings`, or null for a ship that has none. `moored`: start with everything in (pods stowed and still). */
export function buildFittings(C, { moored = false } = {}) {
  const L = C.L;
  if (!L.pods && !L.collar && !L.tow) return null;
  const group = new THREE.Group();
  group.name = 'fittings';
  C.outside.add(group);
  const hullMat = C.hullMat ?? metal('#9aa3ad', { metalness: 0.4 });
  const goal = { pods: !moored, collar: false, tow: false };
  const F = { group, goal, collars: [], collar: null, booms: [], ext: moored ? 0 : 1, spin: moored ? 0 : 1, out: 0, lift: 0 };

  if (L.pods) {
    const P = L.pods, { w, h, len } = P.pod;
    const omega = (P.rpm * 2 * Math.PI) / 60;
    for (const c of P.collars) {
      const col = new THREE.Group();
      col.name = `collar-${c.id}`;
      const zc = (c.z[0] + c.z[1]) / 2, clen = c.z[1] - c.z[0];
      col.position.z = zc;
      col.rotation.z = moored ? LEVEL : 0;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(P.collarR, P.collarR, clen, 32), hullMat);
      ring.rotation.x = Math.PI / 2;
      col.add(ring);
      for (const s of [-1, 1]) col.add(at(new THREE.Mesh(new THREE.CylinderGeometry(P.collarR + 0.08, P.collarR + 0.08, 0.5, 32, 1, true), TRIM), 0, 0, s * (clen / 2 - 0.4)).rotateX(Math.PI / 2));
      const arms = [];
      for (let k = 0; k < 2; k++) {
        const side = new THREE.Group();
        side.rotation.z = k * Math.PI; // k = 0 straight down (-y), as a drum's segment 0
        col.add(side);
        // The arm: three nested sections, so it reads as telescoping; each scaled along y by `place()`.
        const arm = new THREE.Group();
        const parts = [1.4, 1.1, 0.8].map((t, i) => { const m = box(t, 1, t, i ? TRIM : DARK); arm.add(m); return m; });
        side.add(arm);
        const pod = new THREE.Group();
        const shell = loft([{ z: -len / 2, w: w * 0.86, h: h * 0.8 }, { z: -len / 2 + 0.6, w, h }, { z: len / 2 - 0.6, w, h }, { z: len / 2, w: w * 0.86, h: h * 0.8 }], hullMat, { uv: 6 });
        pod.add(shell);
        // Windows along both long sides, lit: people live here.
        for (const sx of [-1, 1]) for (let z = -len / 2 + 1; z <= len / 2 - 1; z += 1.1) pod.add(at(box(0.06, 0.55, 0.7, glow('#ffd9a0')), sx * (w / 2 + 0.02), 0.2, z));
        pod.add(at(box(w * 0.7, 0.2, len * 0.8, TRIM), 0, -h / 2 - 0.1, 0)); // the outer face's armour strip (the floor's side)
        side.add(pod);
        arms.push({ arm, parts, pod });
      }
      group.add(col);
      F.collars.push({ col, arms, dir: c.dir, omega });
    }
  }
  if (L.collar) {
    const K = L.collar, tube = new THREE.Group();
    tube.name = 'breaching-collar';
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(K.r, K.r, K.len + K.ext, 28, 1, true), DARK);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.z = -(K.len + K.ext) / 2 + K.ext; // its root end stays inside her when run in
    tube.add(pipe);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(K.r + 0.15, 0.3, 8, 28), TRIM);
    lip.position.z = -K.len;
    const cutter = new THREE.Mesh(new THREE.TorusGeometry(K.r - 0.2, 0.1, 6, 28), glow('#ff7a2a'));
    cutter.position.z = -K.len - 0.25;
    tube.add(lip, cutter);
    tube.position.set(K.at[0], K.at[1], K.at[2]);
    group.add(tube);
    F.collar = { tube, K };
  }
  if (L.tow) {
    const T = L.tow;
    for (const sx of [-1, 1]) {
      const piv = new THREE.Group();
      piv.position.set(sx * T.at[0], T.at[1], T.at[2]);
      piv.add(at(box(1.2, 0.8, 1.6, DARK), 0, 0, 0)); // the hinge's block
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, T.len, 10), DARK);
      boom.rotation.x = Math.PI / 2;
      boom.position.z = -T.len / 2;
      piv.add(boom);
      piv.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), TRIM), 0, 0, -T.len));
      group.add(piv);
      F.booms.push(piv);
    }
  }

  const place = () => {
    if (!L.pods) return;
    const P = L.pods, R = P.stowedR + (P.deployedR - P.stowedR) * F.ext;
    for (const c of F.collars) for (const { arm, parts, pod } of c.arms) {
      const r0 = P.collarR - 0.2, r1 = R - P.pod.h / 2, span = Math.max(0.1, r1 - r0);
      parts.forEach((m, i) => { const l = span * (1 - i * 0.3); m.scale.y = l; m.position.y = -(r0 + l / 2); });
      pod.position.y = -R;
    }
  };
  place();

  const toward = (v, g, rate) => (v < g ? Math.min(g, v + rate) : Math.max(g, v - rate));
  /** Each frame. */
  F.frame = (dt) => {
    if (L.pods) {
      if (goal.pods) {
        // Out first, then spin up.
        if (F.ext < 1) F.ext = toward(F.ext, 1, dt / REEL_S);
        else F.spin = toward(F.spin, 1, dt / SPIN_S);
      } else if (F.spin > 0) F.spin = toward(F.spin, 0, dt / SPIN_S);
      else {
        // Stopped: bring the pods level, then reel them in.
        let level = true;
        for (const c of F.collars) {
          const r = c.col.rotation.z, tgt = LEVEL + Math.round((r - LEVEL) / Math.PI) * Math.PI;
          c.col.rotation.z = toward(r, tgt, dt * 0.05);
          if (Math.abs(c.col.rotation.z - tgt) > 1e-3) level = false;
        }
        if (level) F.ext = toward(F.ext, 0, dt / REEL_S);
      }
      for (const c of F.collars) c.col.rotation.z += c.dir * c.omega * F.spin * dt;
      place();
    }
    if (F.collar) {
      F.out = toward(F.out, goal.collar ? 1 : 0, dt / COLLAR_S);
      F.collar.tube.position.z = F.collar.K.at[2] - F.out * F.collar.K.ext;
    }
    if (F.booms.length) {
      F.lift = toward(F.lift, goal.tow ? 1 : 0, dt / BOOM_S);
      for (const b of F.booms) b.rotation.x = F.lift * L.tow.lift;
    }
  };
  F.podsOut = () => !L.pods || (F.ext >= 1 && F.spin >= 1);
  F.podsIn = () => !L.pods || (F.ext <= 0 && F.spin <= 0);
  /** At once, with no animation: everything in (`true`) or the pods out and turning. */
  F.snap = (moored) => {
    goal.pods = !moored;
    F.ext = F.spin = moored ? 0 : 1;
    for (const c of F.collars) c.col.rotation.z = moored ? LEVEL : 0;
    place();
  };
  return F;
}
