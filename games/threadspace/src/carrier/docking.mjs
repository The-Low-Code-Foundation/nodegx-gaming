// Docking with a ship adrift (design/COMMAND.md phase 9), on the cutter's page: the prize built beside her as a third
// ship (no systems, decks hidden), tumbling slowly where the voyage has her (voyage.mjs `prize`, in the carrier's
// frame), and the cutter brought to her port, port to port, and held there rigid.
//
// - **Matching her** (`frame`): within `NEAR` m of her, the helm's `ref` (what "at rest" means to the assist, the
//   docking mode's set velocities and the instruments) is the velocity of the point where the cutter would lie
//   docked, her tumble and all, in place of the host's. K at the helm (docking mode) then flies against her.
// - **The crew's pilot** (crew-orders.mjs, the order `dock`, 0): with a hand on the helm and you not at it, the jets fly
//   her in by docking mode's own loop (newton.mjs `dockFrame`: a set velocity in her frame, an attitude held): round to
//   her port side if she is behind it (`OVER` m above or below her), out to a point `STAND` m off her port, square to
//   it, then in at a crawl.
// - **The catch**: whoever flies, inside `PRIZE.catch` (prize.mjs: range, closing speed, attitude, turn) the collars
//   meet and the clamps pull her home over `PRIZE.clamp` s, then she is held rigid (`rigid`): main.mjs's tick calls
//   `hold()` in place of the helm, her place, attitude, velocity and turn the prize's.
// - **Across** (`board()`, E at her docking port while docked): her page, the prize's (`carrier.html?ship=<prize>&host=
//   <this ship>&docked=1`), where the boarding is fought (boarding.mjs).
// - **Cast off** (`castOff()`, 0 in crew orders again while docked): the clamps let go and she is pushed clear at
//   `PUSH` m/s.
// - **Scuttled** (`decide: 'scuttle'` in the voyage, set aboard her): she casts off at once and the charges go
//   `rec.charges` s later (`blow`): blasts along her, and she is gone.
//
// Not here: the prize as a solid (the cutter's collisions are against her host only), a docking camera.

import * as THREE from 'three';
import { buildCarrier } from './layout.mjs';
import { PRIZE, dockPose } from '../core/prize.mjs';
import { setPrize, goAboard } from '../core/voyage.mjs';
import { hullBlast } from './hitfx.mjs';

const NEAR = 2000; // m: inside this her velocity is the helm's rest
const STAND = 20; // m off her port: where the crew's pilot squares up
const OVER = 40; // m above or below her, on the way round to her port side
const PUSH = 0.4; // m/s the clamps push her off at
const ACC = 0.12; // m/s²: the crew's pilot's braking profile on the jets
const ZERO = new Array(6).fill(0);
const smooth = (k) => k * k * (3 - 2 * k);
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

export class Docking {
  /** `G` the game in hand (main.mjs); `C`, `body`, `helm` her; `world` the group outside; `H` her host, built;
   *  `Lp` the prize's layout; `rec` the voyage's `prize`; `key` her berth key (who docks); `rest` the helm's own `ref`
   *  (the host's velocity); `docked`: start held to her (back from the prize's page). */
  constructor(G, { C, body, helm, world, H, Lp, rec, key, rest, hostId, sfx = null, feel = null, thrusters = null, docked = false, say = () => {} }) {
    Object.assign(this, { G, C, body, helm, world, H, Lp, rec, key, rest, hostId, sfx, feel, thrusters, say });
    this.name = rec.name ?? Lp.name ?? 'the prize';
    this.the = /^the /i.test(this.name) ? this.name.replace(/^The /, 'the ') : `${this.the}`; // "the Quiet One" mid-sentence
    const P = (this.P = buildCarrier(Lp));
    for (const I of P.decks.values()) I.group.visible = false;
    P.machinery.visible = false;
    P.obj.name = 'prize';
    world.add(P.obj);
    H.obj.updateMatrixWorld(true);
    P.obj.position.copy(H.frame.localToWorld(_a.fromArray(rec.p)));
    P.obj.quaternion.copy(H.obj.getWorldQuaternion(_q)).multiply(_q2.fromArray(rec.q ?? [0, 0, 0, 1]));
    this.w = new THREE.Vector3().fromArray(rec.w ?? [0, 0, 0]); // her tumble, rad/s in her own frame
    this.pose = dockPose(C.L, Lp);
    this.T = new THREE.Vector3(); // where her (the cutter's) centre of mass lies docked, world
    this.Tq = new THREE.Quaternion();
    this.vT = new THREE.Vector3(); // that point's velocity
    this.wT = new THREE.Vector3(); // the turn she must have, in her own frame
    this.ref = new THREE.Vector3(); // the helm's rest while near her
    this.phase = docked ? 'rigid' : 'free'; // free → clamp → rigid
    this.armed = true; // the catch may take her (not until she has backed clear after a cast off)
    this.auto = false;
    this.ownDock = false; // docking mode turned on by the crew's pilot (turned off again when it stops)
    this.stage = null;
    this.err = null;
    this.blowT = null;
    this.gone = false;
    this.el = document.createElement('div');
    this.el.id = 'c-prize';
    this.el.style.cssText = 'position:fixed;left:50%;top:112px;transform:translateX(-50%);padding:6px 12px;background:rgba(8,14,20,.78);border:1px solid #3c5a66;border-radius:6px;color:#cfe6ee;font:12px/1.45 ui-monospace,Menlo,monospace;pointer-events:none;z-index:30;white-space:nowrap';
    this.el.hidden = true;
    document.body.appendChild(this.el);
    this.target();
    if (docked) this.hold(0);
    addEventListener('pagehide', () => this.save());
    // Charges set aboard her (boarding.mjs): off at once, and away.
    if (rec.decide === 'scuttle' && rec.state !== 'scuttled') {
      if (this.phase === 'rigid') this.castOff(true);
      this.blowT = rec.charges ?? 25;
      this.say(`Charges set aboard ${this.the}: ${Math.round(this.blowT)} seconds. Clamps off, pushing clear.`, 6);
    }
  }

  get rigid() {
    return this.phase !== 'free' && !this.gone;
  }

  /** Where she would lie docked, and how that point moves (world). */
  target() {
    const { P, C, pose } = this;
    P.obj.updateMatrixWorld(true);
    const qy = _q.setFromAxisAngle(UP, pose.yaw);
    // Her centre of mass in the prize's layout frame: her layout origin there, plus her `com` turned by the yaw.
    _a.fromArray(C.L.com).applyQuaternion(qy).add(_b.fromArray(pose.p));
    P.frame.localToWorld(this.T.copy(_a));
    this.Tq.copy(P.obj.quaternion).multiply(qy);
    // The point's velocity: the prize's (at rest against the host) plus her tumble about her centre.
    const wW = _c.copy(this.w).applyQuaternion(P.obj.quaternion);
    this.vT.copy(this.rest).add(_b.subVectors(this.T, P.obj.position).cross(wW).negate());
    this.wT.copy(wW).applyQuaternion(_q2.copy(this.Tq).invert());
    return this;
  }

  /** The way out of her port, world. */
  outW(out = new THREE.Vector3()) {
    return out.fromArray(this.Lp.dock.out).applyQuaternion(this.P.obj.quaternion);
  }

  /** Each tick, before the helm (main.mjs): her tumble, the helm's rest, the crew's pilot, the catch, the charges. */
  frame(dt, mode) {
    if (this.gone) return;
    const { P, C, body, helm } = this;
    const wl = this.w.length();
    if (wl > 0) P.obj.quaternion.multiply(_q.setFromAxisAngle(_a.copy(this.w).divideScalar(wl), wl * dt)).normalize();
    this.target();
    const d = C.obj.position.distanceTo(this.T);
    // Her velocity is the helm's rest near her (and the host's again away from her).
    const near = d < NEAR && !this.G.berth?.carried;
    if (near) (this.ref.copy(this.vT)), (helm.ref = this.ref);
    else if (helm.ref === this.ref) helm.ref = this.rest;
    if (this.blowT != null && (this.blowT -= dt) <= 0) this.blow();
    if (this.phase === 'clamp') {
      this.clampT += dt;
      if (this.clampT >= PRIZE.clamp) this.docked();
      this.err = null;
      return this.draw(d, mode);
    }
    if (this.phase === 'rigid') return this.draw(d, mode);
    // The errors the catch reads.
    const closing = _a.subVectors(body.vel, this.vT).length();
    const deg = (2 * Math.acos(Math.min(1, Math.abs(_q.copy(C.obj.quaternion).dot(this.Tq)))) * 180) / Math.PI;
    const spin = (_b.subVectors(body.ang, this.wT).length() * 180) / Math.PI;
    this.err = { d, closing, deg, spin };
    const K = PRIZE.catch;
    if (d > K.d + 3) this.armed = true; // cast off, the collars do not catch again until she has backed clear
    if (this.armed && this.blowT == null && d < K.d && closing < K.v && deg < K.deg && spin < K.spin) this.catch();
    else this.pilot(dt, mode, d);
    this.draw(d, mode);
  }

  /** The crew's pilot, flying her in on docking mode (the order `dock`, crew-orders.mjs). */
  pilot(dt, mode, d) {
    const { G, helm, C } = this, O = G.orders;
    const want = O?.helmOrder === 'dock' && !!O.on('helm') && mode !== 'helm' && d < NEAR && this.blowT == null && !G.berth?.carried;
    if (!want) {
      if (this.auto && this.ownDock) helm.dockMode(false);
      this.auto = this.ownDock = false;
      this.stage = null;
      return;
    }
    if (!this.auto) {
      this.auto = true;
      if (!helm.dock?.on) (helm.dockMode(true, { max: 6, rate: 0.09 }), (this.ownDock = true));
      this.stage = null;
    }
    const D = helm.dock;
    D.aim = this.Tq;
    D.hold = true;
    // Where to go: round to her port side, out off her port, then in.
    const out = this.outW(_a), up = _b.copy(UP).applyQuaternion(this.P.obj.quaternion);
    const rel = _c.subVectors(C.obj.position, this.P.obj.position);
    const side = rel.dot(out);
    const stand = this.T.clone().addScaledVector(out, STAND);
    let goal = stand, vmax = 6;
    if (!this.stage) this.stage = side > 8 ? 'stand' : 'round';
    if (this.stage === 'round') {
      goal = this.P.obj.position.clone().addScaledVector(up, Math.sign(rel.dot(up)) * OVER || OVER).addScaledVector(out, Math.max(side, 0) + 10);
      if (C.obj.position.distanceTo(goal) < 4 || side > 12) this.stage = 'stand';
    } else if (this.stage === 'stand') {
      const att = this.err?.deg ?? 90;
      if (C.obj.position.distanceTo(stand) < 1.5 && att < 4) this.stage = 'in';
    } else if (this.stage === 'in') {
      goal = this.T;
      vmax = 0.35;
    }
    const to = goal.clone().sub(C.obj.position), dist = to.length();
    const v = Math.min(vmax, Math.sqrt(2 * ACC * dist) * 0.8);
    to.setLength(dist > 0.01 ? v : 0);
    // Docking mode's set velocity is against the helm's rest (her, here), in the cutter's own frame.
    D.set.copy(to.applyQuaternion(_q.copy(C.obj.quaternion).invert()));
  }

  /** The collars meet: the clamps pull her home. */
  catch() {
    const { C, body } = this;
    this.phase = 'clamp';
    this.clampT = 0;
    // Where she was caught, in the docked frame, eased out over the clamping.
    const qi = _q.copy(this.Tq).invert();
    this.offP = C.obj.position.clone().sub(this.T).applyQuaternion(qi);
    this.offQ = qi.clone().multiply(C.obj.quaternion);
    if (this.ownDock) this.helm.dockMode(false);
    this.auto = this.ownDock = false;
    body.vel.copy(this.vT);
    this.sfx?.cue?.('hiss', { vol: 0.5 });
    this.say(`Contact. Collars mated with ${this.the}: clamps closing.`, 4);
  }

  docked() {
    this.phase = 'rigid';
    const state = ['taken', 'fight', 'repelled'].includes(this.rec.state) ? this.rec.state : 'docked';
    this.rec = setPrize({ state, by: this.key, docked: true });
    if (this.G.orders?.helmOrder === 'dock') this.G.orders.helmOrder = 'hold';
    this.say(`Docked with ${this.the}, port to port. E at her docking port to go across${state === 'taken' ? ' (she is ours)' : ': the party is ready'}.`, 6);
  }

  /** Held to her (main.mjs's tick, in place of the helm): her place, attitude, velocity and turn are the prize's. */
  hold(dt) {
    const { C, body } = this;
    if (this.phase === 'clamp') {
      const k = smooth(Math.min(1, this.clampT / PRIZE.clamp));
      C.obj.position.copy(_a.copy(this.offP).multiplyScalar(1 - k).applyQuaternion(this.Tq).add(this.T));
      C.obj.quaternion.copy(this.Tq).multiply(_q.identity().slerp(this.offQ, 1 - k));
    } else {
      C.obj.position.copy(this.T);
      C.obj.quaternion.copy(this.Tq);
    }
    body.vel.copy(this.vT);
    body.ang.copy(this.wT);
    this.thrusters?.allocate(ZERO);
  }

  /** The clamps let go: she is pushed clear of the prize's port. */
  castOff(quiet = false) {
    if (this.phase === 'free') return;
    this.phase = 'free';
    this.armed = false;
    this.target();
    this.body.vel.copy(this.vT).addScaledVector(this.outW(_a), PUSH);
    this.rec = setPrize({ docked: false });
    if (!quiet) this.say(`Clamps off. Clear of ${this.the}.`, 4);
  }

  /** E at her docking port, docked: across into the prize, on her own page (boarding.mjs). */
  board() {
    const { G } = this;
    if (this.phase !== 'rigid') return false;
    const you = G.possession?.cur?.e?.key ?? null;
    this.save();
    goAboard(this.rec.ship, { host: G.ship_id, docked: 1, board: this.rec.id, from: G.berth?.spec?.id ?? null, home: this.hostId ?? null, possess: you }, { line: `Across the collar into ${this.the}'s lock.` });
    return true;
  }

  /** What the docking port's use says. */
  label() {
    if (this.phase !== 'rigid') return null;
    const s = this.rec.state;
    return s === 'taken' ? `Go aboard ${this.the} (she is ours)` : s === 'repelled' ? `Go across into ${this.the} again` : `Go across into ${this.the}: board her`;
  }

  /** The charges go: blasts along her, and she is gone. */
  blow() {
    this.blowT = null;
    const { P, world } = this;
    const B = this.G.C?.blazes?.in(world);
    const box = this.Lp.envelope;
    P.obj.updateMatrixWorld(true);
    for (let i = 0; i < 5; i++) {
      const z = box.min[2] + ((i + 0.5) / 5) * (box.max[2] - box.min[2]);
      const p = P.frame.localToWorld(new THREE.Vector3(0, 0, z));
      const out = new THREE.Vector3(i % 2 ? 1 : -1, 0.4, 0).applyQuaternion(P.obj.quaternion).normalize();
      setTimeout(() => B && hullBlast(B, p, out, 4, 0.6), i * 260);
    }
    setTimeout(() => {
      P.obj.visible = false;
      this.gone = true;
      if (this.helm.ref === this.ref) this.helm.ref = this.rest;
    }, 1400);
    this.rec = setPrize({ state: 'scuttled' });
    this.feel?.blast?.(this.C.obj.position.distanceTo(this.P.obj.position));
    this.say(`${this.the[0].toUpperCase()}${this.the.slice(1)} is gone.`, 5);
  }

  /** Her attitude kept for the next page (in the carrier's frame). */
  save() {
    if (this.gone) return;
    const q = _q.copy(this.H.obj.getWorldQuaternion(_q2)).invert().multiply(this.P.obj.quaternion);
    this.rec = setPrize({ q: q.toArray().map((x) => Math.round(x * 1e6) / 1e6) });
  }

  draw(d, mode) {
    const show = !this.gone && (d < 600 || this.rigid) && (mode === 'helm' || mode === 'walk');
    this.el.hidden = !show;
    if (!show) return;
    const E = this.err, K = PRIZE.catch, f = (x, n = 1) => x.toFixed(n);
    let html;
    if (this.phase === 'rigid') html = `<b>DOCKED</b> · ${this.name} · ${this.label()} · O 0: cast off`;
    else if (this.phase === 'clamp') html = `<b>CLAMPING</b> · ${f(PRIZE.clamp - this.clampT)} s`;
    else {
      const ok = (v, lim) => `<span style="color:${v < lim ? '#8ee08a' : '#ffc850'}">`;
      html = `<b>${this.name.toUpperCase()}</b> · port ${ok(E.d, K.d)}${f(E.d)} m</span> · closing ${ok(E.closing, K.v)}${f(E.closing, 2)} m/s</span> · att ${ok(E.deg, K.deg)}${f(E.deg)}°</span> · turn ${ok(E.spin, K.spin)}${f(E.spin)}°/s</span>${this.auto ? ` · <i>pilot: ${this.stage}</i>` : ' · K docking mode, or O 0: the helm docks her'}`;
    }
    if (this.blowT != null) html += ` · <b style="color:#ff7a6a">CHARGES ${Math.ceil(this.blowT)} s</b>`;
    if (html !== this.html) (this.el.innerHTML = html), (this.html = html);
  }

  info() {
    return { phase: this.phase, auto: this.auto, stage: this.stage, err: this.err && Object.fromEntries(Object.entries(this.err).map(([k, v]) => [k, Math.round(v * 100) / 100])), rec: this.rec };
  }
}
