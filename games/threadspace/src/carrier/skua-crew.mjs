// The Skua's two seats (design/PLAYABLE.md, "The Skua"): the pilot forward under the canopy, the gunner aft in the ball
// turret on her back. You take either seat and Tab swaps them; the other one does their job by themselves.
//
// - **The gunner's seat** is the turret cab of the carrier's turrets (turret-cab.mjs) built small: a proxy gunhouse at
//   a fifth of a metre a unit, so the cab comes out cramped (its `k` 0.2), parented to the ball's guns so it elevates
//   with them. The mouse lays the guns (the ball slews at `turret.slew`), the button fires them, alternate barrels.
// - **The AI gunner** (when you fly her): engages only what is behind her beam and in the ball's arcs. It picks by how
//   soon each thing comes within `ai.close` metres: a missile homing on her first, then a bandit, a bandit lined up on
//   her (its nose within 0.2 rad of her) counted `ai.lined` times as soon; the raider last, and only when nothing else
//   is there. It keeps its target unless another is `ai.switch` times as urgent, waits `ai.react` s on a new one before
//   it fires, and fires bursts of `ai.burst` s with `ai.pause` s between, only while laid within `ai.laid` rad of the
//   lead. It holds its fire when her flight's weapons state is HOLD (fleet.mjs).
// - **The AI pilot** (when you are the gunner): flies the flight's orders, as the map gives them (fleet.mjs `goalOf`:
//   hold, move, attack, escort, strike, recover). For a strike it stands off, holds her nose on the ordered part until
//   the Mattock locks, puts as many on it as the part needs, and turns for home. Bandit style: the velocity it wants,
//   the nose along the change, the drive lit once the nose is on it (weapons/bandits.mjs `pilot`).
//
// `__carrier.crew` (`info()`, `swap()`).

import * as THREE from 'three';
import { TurretCab } from './turret-cab.mjs';
import { intercept } from './weapons/shared.mjs';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _up = new THREE.Vector3();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const slew = (x, to, r) => x + clamp(to - x, -r, r);
const CAB_K = 0.2; // the proxy gunhouse's scale: a cramped cab (turret-cab.mjs sizes it by this)
/** The AI pilot: `vMax` m/s the fastest she closes on a point (`gain` × 10 per metre to go, and no faster than she can
 *  stop at `brake` of her drive), `burnCone` radians off the nose she still burns, `slack` m/s of error she lets ride
 *  before she burns, `stand` m off a struck part, `land` m from the gate she slows to 15 m/s, `opening` m/s the most she
 *  may be opening on a ship and still hold her nose on it, `spare` Mattocks more than a part's hits in the air at once. */
const PILOT = { vMax: 260, gain: 0.08, brake: 0.7, burnCone: 0.12, slack: 4, stand: 5000, land: 300, opening: 40, spare: 2 };
const LINED = 0.2; // radians: a bandit whose nose is this near her is lined up on her

export class SkuaCrew {
  constructor(G) {
    this.G = G;
    this.seat = 'pilot';
    this.train = 0; // radians from dead aft, + to starboard
    this.elev = 0.1;
    this.wantT = 0;
    this.wantE = 0.1;
    this.cool = 0;
    this.barrel = 0;
    this.count = 0;
    this.recoilT = 9;
    this.target = null; // the AI gunner's: { ref, kind, name, urgency }
    this.since = 0; // seconds on this target
    this.burstT = 0; // > 0 firing, < 0 pausing
    this.firedBy = null; // 'you' or 'ai': who fired last
    this.strikeT = 0;
    this.log = [];
  }

  get fi() {
    return this.G.fighter;
  }

  get S() {
    return this.fi?.S;
  }

  /** In a Skua at all. */
  get on() {
    return !!this.fi?.skua && !!this.fi.obj;
  }

  /** You are in the gunner's seat. */
  get gunner() {
    return this.on && this.seat === 'gunner';
  }

  /** Tab in the Skua: the other seat. */
  swap() {
    if (!this.on) return;
    const fi = this.fi;
    this.seat = this.seat === 'pilot' ? 'gunner' : 'pilot';
    if (this.seat === 'gunner') {
      this.cab ??= this.buildCab();
      // Her cockpit's screens are the pilot's: out of them, the outside of her is drawn (fighter.mjs `placeCamera`).
      fi.inside = null;
      fi.obj.traverse((m) => (m.userData.cockpitHidden && (m.visible = true), m.userData.cockpitOnly && (m.visible = false)));
      this.G.cockpit?.hide();
      this.wantT = this.train;
      this.wantE = this.elev;
    } else {
      fi.inside = null; // `placeCamera` sets the cockpit up again
      fi.ctl.aim = null; // her pilot's aim off the controls: yours again
      this.cab?.show(false);
      this.drawSight(null);
    }
    fi.ai = this.seat === 'gunner' ? (c, dt) => this.pilot(c, dt) : null;
    this.G.say?.(this.seat === 'gunner' ? (fi.flying ? 'Into the turret. Your pilot has her: flying the flight\'s orders.' : 'Into the turret. Your pilot has her on the pad.') : 'Forward into the pilot\'s seat. Your gunner has the turret.');
    this.log.push({ t: Math.round(this.G.guns?.time ?? 0), seat: this.seat });
  }

  /** Out of her: back to the pilot's seat for next time. */
  reset() {
    if (this.seat === 'gunner') {
      this.cab?.show(false);
      this.drawSight(null);
    }
    this.seat = 'pilot';
    if (this.fi) (this.fi.ai = null), (this.fi.ctl.aim = null);
    this.target = null;
  }

  // --- the turret ----------------------------------------------------------------------------------------------------

  /** The cab, on a proxy gunhouse inside the ball's guns (the cab is sized by the house's world scale). */
  buildCab() {
    const w = this.fi.obj, u = w.userData;
    const house = new THREE.Group();
    house.name = 'skua-cab-house';
    house.scale.setScalar(CAB_K);
    u.turretGuns.add(house);
    const fake = (this.cabT = { house, guns: new THREE.Group(), s: 1, recoilT: 9, ready: 2, cool: [0, 0], barrel: 0, out: false, hoist: 'running', stock: 0, train: 0, elev: 0 });
    const cab = new TurretCab(fake, this.G.scene);
    // The gunner's eye: the model's `geye`, in the guns' frame.
    cab.fixed.position.copy(u.geye).multiplyScalar(1 / CAB_K);
    cab.show(false);
    return cab;
  }

  /** The ball and its guns where the train and elevation say. */
  poseBall() {
    const u = this.fi.obj.userData;
    // The whole rotation, not just y: the model exports the ball turned aft, which three.js reads back as x = z = π,
    // and writing only y kept those flips, so the ball faced dead ahead at train 0 and could never bear aft.
    if (u.turret) u.turret.rotation.set(0, Math.PI + this.train, 0);
    if (u.turretGuns) u.turretGuns.rotation.x = this.elev;
  }

  /** A direction in her frame as the ball's train and elevation (or null outside its arcs). */
  laying(d, K) {
    const e = Math.asin(clamp(d.y, -1, 1)), t = Math.atan2(d.x, d.z);
    if (Math.abs(t) > K.train || e < K.elev[0] || e > K.elev[1]) return null;
    return { t, e };
  }

  /** One round from the barrel whose turn it is. */
  fire(by) {
    const fi = this.fi, w = fi.obj, u = w.userData, K = this.S.turret, Gn = K.gun, guns = this.G.guns, r = guns.rand ?? Math.random;
    if ((u.turretRounds ??= Gn.rounds) <= 0) return false;
    const gk = guns.fdmg?.gunsK ?? 1, GD = guns.fdmg?.S?.guns;
    if (GD && gk < GD.jam) return (this.cool = 0.25), (guns.jammedT = guns.time), false;
    const one = GD && gk < GD.one;
    this.cool = one ? Gn.every : Gn.every / 2; // two barrels, each one every `every` s
    this.barrel = one ? 0 : 1 - this.barrel;
    u.turretRounds--;
    w.updateWorldMatrix(true, true);
    const g = u.turretGuns;
    const p = g.localToWorld(_p.copy(u.tmuzzles?.[this.barrel] ?? _a.set(0, 0, -2)));
    const d = _d.set((r() - 0.5) * 2 * Gn.spread, (r() - 0.5) * 2 * Gn.spread, -1).normalize().transformDirection(g.matrixWorld);
    const s = guns.fire(p, _a.copy(d).multiplyScalar(Gn.shell).add(fi.body.vel), true, Gn.range / Gn.shell, Gn.damage);
    s.cannon = s.turret = true;
    s.you = by === 'you';
    s.tracer = this.count++ % 3 === 0;
    guns.puffs?.muzzle(p, d, 0.14, { color: '#ffc070', v0: fi.body.vel, lite: true });
    guns.sparkBurst?.(p, 2, { dir: d, spread: 0.15, speed: 140, v0: fi.body.vel, life: 0.2, color: '#ffd080', w: 0.05 });
    if (by === 'you') guns.feel?.fighterShot();
    this.recoilT = 0;
    this.firedBy = by;
    return true;
  }

  // --- the AI gunner -------------------------------------------------------------------------------------------------

  /** Everything the ball could engage now, each with how urgent it is (see the head of this file). */
  threats(out = []) {
    const fi = this.fi, guns = this.G.guns, K = this.S.turret, A = K.ai, w = fi.obj;
    out.length = 0;
    const p = w.getWorldPosition(_p), inv = _q.copy(w.getWorldQuaternion(_q2)).invert();
    const consider = (ref, kind, name, pos, vel, weight = 1) => {
      const r = _a.subVectors(pos, p), d = r.length();
      if (d > A.reach || d < 5) return;
      const local = _b.copy(r).applyQuaternion(inv).multiplyScalar(1 / d);
      if (local.z < A.rear) return; // forward of her beam: her pilot's business
      if (!this.laying(local, K)) return;
      const closing = -_c.subVectors(vel, fi.body.vel).dot(r) / d;
      const soon = Math.max(0, d - A.close) / Math.max(closing, 5); // seconds until it is within `close`
      out.push({ ref, kind, name, d, closing, urgency: weight / (1 + soon) });
    };
    for (const m of guns.missiles ?? []) if (!m.dead && m.side === 'theirs' && m.track === fi) consider(m, 'missile', 'MISSILE', m.pos, m.vel, 10);
    for (const B of guns.bandits ?? []) {
      if (B.dead || B.gone || !B.obj) continue;
      const nose = _d.set(0, 0, -1).applyQuaternion(B.obj.quaternion);
      const lined = nose.angleTo(_c.subVectors(p, B.obj.position)) < LINED;
      consider(B, 'bandit', B.label ?? 'BANDIT', B.obj.position, B.body?.vel ?? B.vel ?? fi.body.vel, lined ? 1 / A.lined : 1);
    }
    const R = guns.raider;
    if (R && !R.gone && !R.dead && !R.target && !R.struck) consider(R, 'raider', R.label ?? 'RAIDER', R.obj.position, _c.copy(R.v ?? _c.set(0, 0, 0)).add(guns.body.vel), 0.05);
    return out;
  }

  /** The AI gunner's frame: pick, lay, fire. */
  gunnerAI(dt) {
    const K = this.S.turret, A = K.ai;
    const list = this.threats((this._threats ??= []));
    const cur = this.target && list.find((x) => x.ref === this.target.ref);
    let best = null;
    for (const x of list) if (!best || x.urgency > best.urgency) best = x;
    if (!cur) (this.target = best), (this.since = 0);
    else if (best && best.ref !== cur.ref && best.urgency > A.switch * cur.urgency) (this.target = best), (this.since = 0);
    else this.target = cur;
    this.since += dt;
    const T = this.target;
    if (!T) {
      // Nothing behind her: the ball back to its rest, guns a little up.
      this.wantT = K.rest ?? 0;
      this.wantE = 0.1;
      this.burstT = 0;
      return;
    }
    const lay = this.lead(T.ref, T.kind);
    if (lay) (this.wantT = lay.t), (this.wantE = lay.e);
    const laid = lay && Math.hypot(lay.t - this.train, lay.e - this.elev) < A.laid;
    const hold = this.weaponsState() === 'hold' || (T.kind === 'raider' && this.weaponsState() !== 'free');
    if (hold || this.since < A.react || !laid) return void (this.burstT = Math.min(this.burstT, 0));
    // Bursts: `burst` s on, `pause` s off.
    if (this.burstT <= 0 && (this.burstT += dt) >= 0) this.burstT = A.burst;
    if (this.burstT > 0) {
      this.burstT -= dt;
      if (this.burstT <= 0) this.burstT = -A.pause;
      if (this.cool <= 0) this.fire('ai');
    }
  }

  /** Where to lay the guns to hit `ref` (her frame's train and elevation), or null. */
  lead(ref, kind) {
    const fi = this.fi, w = fi.obj, Gn = this.S.turret.gun, guns = this.G.guns;
    const pos = kind === 'missile' ? ref.pos : ref.obj.position;
    const vel = kind === 'missile' ? ref.vel : kind === 'raider' ? _c.copy(ref.v ?? _c.set(0, 0, 0)).add(guns.body.vel) : ref.body?.vel ?? ref.vel;
    const u = w.userData;
    const at = u.turretGuns.getWorldPosition(_p);
    const r = _a.subVectors(pos, at), rv = _b.subVectors(vel, fi.body.vel);
    const tt = intercept(r, rv, Gn.shell);
    if (tt == null) return null;
    const aim = r.addScaledVector(rv, tt).normalize().applyQuaternion(_q.copy(w.getWorldQuaternion(_q2)).invert());
    return this.laying(aim, this.S.turret);
  }

  /** Her flight's weapons state (fleet.mjs): 'hold', 'tight' or 'free' ('tight' with no flight). */
  weaponsState() {
    const g = this.G.fleet?.realGroup?.();
    return g?.weapons ?? 'tight';
  }

  // --- the AI pilot --------------------------------------------------------------------------------------------------

  /** Fighter.frame's hook while you are the gunner: sets her control frame `c` (flight.mjs) for the flight's orders. */
  pilot(c, dt) {
    const fi = this.fi, w = fi.obj;
    c.burn = c.retro = c.boost = false;
    c.slide[0] = c.slide[1] = 0;
    c.turn[0] = c.turn[1] = c.turn[2] = 0;
    c.mouse.dx = c.mouse.dy = 0;
    c.stick = null;
    const p = w.position, fleet = this.G.fleet;
    const goal = fleet?.goalFor?.(fleet.realGroup?.()) ?? null;
    const want = _a, carrierV = this.G.body.vel;
    let face = null;
    this.note = '';
    if (!goal || goal.hold) {
      // No orders: hold where she is against the carrier.
      want.copy(goal?.vT ?? carrierV);
      if (goal?.T) this.toward(want, goal.T, goal.vT ?? carrierV);
      this.note = 'holding';
    } else if (goal.move === 'recover') {
      // Home: to the gate off her bay door, slow; flight control takes her at the gate.
      const gate = fi.gateWorld(_c);
      this.toward(want.copy(carrierV), gate, carrierV, PILOT.land < p.distanceTo(gate) ? PILOT.vMax : 15);
      this.note = 'coming home';
      if (fi.canLand(carrierV) && !fi.towed) {
        this.G.doors?.setBay?.(1);
        fi.land();
        this.note = 'landing';
      }
    } else if (goal.move === 'strike' && goal.F) {
      face = this.strike(goal, want, dt);
    } else {
      want.copy(goal.vT);
      this.toward(want, goal.T, goal.vT);
      if (goal.F) face = goal.F.p;
      this.note = goal.move;
    }
    // The nose along the change wanted, the drive lit once it points there; otherwise the nose on `face`.
    const dv = _b.subVectors(want, fi.body.vel), need = dv.length();
    const nose = _d.set(0, 0, -1).applyQuaternion(w.quaternion);
    if (need > (fi.flight.burning ? 1.5 : PILOT.slack) && !this.holdNose) {
      this.aimNose(c, dv);
      c.burn = nose.angleTo(dv) < PILOT.burnCone;
    } else if (face) this.aimNose(c, _c.subVectors(face, p));
    else c.aim = null;
    return c;
  }

  /** `want` (a velocity) gains the closing on `T` (world) from `vT`: proportional, capped by what she can stop in. */
  toward(want, T, vT, vMax = PILOT.vMax) {
    const fi = this.fi, r = _c.subVectors(T, fi.obj.position), d = r.length();
    if (d < 1) return want.copy(vT);
    const a = fi.flight.mainAcc * PILOT.brake;
    const v = Math.min(vMax, d * PILOT.gain * 10, Math.sqrt(2 * a * d));
    return want.copy(vT).addScaledVector(r, v / d);
  }

  /** The strike: stand off on the line to her, hold the nose on the part, release as many as it needs, turn for home. */
  strike(goal, want, dt) {
    const fi = this.fi, guns = this.G.guns, K = this.S.mattock, F = goal.F, p = fi.obj.position;
    const foe = guns.aimFoes?.().find((x) => x.key === goal.foe || x.R === F.ref);
    const part = foe?.aims.by[goal.part];
    const rails = fi.obj.userData.rails ?? [];
    if (!foe || !part || part.out || !rails.some(Boolean)) {
      this.G.fleet?.strikeDone?.(fi, !foe ? 'gone' : !part ? 'no part' : part.out ? 'out' : 'empty');
      this.holdNose = false;
      return null;
    }
    foe.obj.updateWorldMatrix(true, false);
    const at = foe.obj.localToWorld(_p.set(...part.at)).clone();
    const r = _c.subVectors(at, p), d = r.length();
    const vF = foe.vel(new THREE.Vector3());
    const stand = Math.min(PILOT.stand, K.range * 0.85);
    // Out to the stand-off point on the line from her to the part, then closing on her or matched there.
    const T = _d.copy(r).normalize().multiplyScalar(-stand).add(at);
    want.copy(vF);
    if (d > K.range * 0.95 || d < 1500) this.toward(want, T, vF);
    const M = guns.mlock;
    // In reach and not opening on her (a Mattock has its own drive: closing is fine): all the jets on the nose.
    const opening = _b.subVectors(fi.body.vel, vF).dot(r) / -Math.max(1, d);
    this.holdNose = d < K.range * 0.95 && opening < PILOT.opening;
    if (!this.holdNose) {
      this.note = `strike: to ${(stand / 1000).toFixed(1)} km off the ${foe.name}`;
      return at;
    }
    this.note = M?.locked ? `strike: locked on the ${part.name.toLowerCase()}` : `strike: nose on the ${part.name.toLowerCase()}`;
    // Fire once locked on the ordered part, as many as it needs and `spare` more, 1.5 s apart.
    this.strikeT -= dt;
    if (M?.locked && M.part?.id === part.id && this.strikeT <= 0) {
      const need = (part.hits ?? 1) - part.got + PILOT.spare - this.inFlight(foe, part); // a salvo, as the flight's
      if (need > 0) {
        guns.fireMattock();
        this.strikeT = 1.5;
      }
    }
    return at;
  }

  /** Mattocks already flying at `part` of `foe`. */
  inFlight(foe, part) {
    return (this.G.guns.torps ?? []).filter((t) => !t.dead && t.mattock && t.mattock.foe === foe && t.mattock.part === part.id).length;
  }

  aimNose(c, dir) {
    if (dir.lengthSq() < 1e-6) return;
    const w = this.fi.obj;
    _up.set(0, 1, 0).applyQuaternion(w.quaternion);
    _m.lookAt(_a.set(0, 0, 0), dir, _up);
    c.aim = (c.aimQ ??= new THREE.Quaternion()).setFromRotationMatrix(_m);
  }

  // --- each frame ----------------------------------------------------------------------------------------------------

  /** `f` the input frame (yours only in the gunner's seat), `mode` the page's. Before `guns.frame`. */
  frame(dt, f, mode) {
    if (!this.on) {
      if (this.seat === 'gunner') this.reset();
      return;
    }
    const fi = this.fi, K = this.S.turret, u = fi.obj.userData;
    u.turretRounds ??= K.gun.rounds;
    if (fi.phase === 'seated' || fi.phase === 'parked') u.turretRounds = K.gun.rounds; // the drums filled on the pad
    this.cool = Math.max(0, this.cool - dt);
    this.recoilT += dt;
    const you = mode === 'fighter' && this.seat === 'gunner';
    const ballOut = (this.G.guns.fdmg?.gunsK ?? 1) <= 0;
    if (fi.flying && !ballOut) {
      if (you) {
        // The mouse lays the guns (looking aft, so right is her port side).
        this.wantT = clamp(this.wantT - (f.dx || 0) * 0.0022, -K.train, K.train);
        this.wantE = clamp(this.wantE - (f.dy || 0) * 0.0022, K.elev[0], K.elev[1]);
        if (f.trigger && this.cool <= 0) this.fire('you');
        this.target = null;
      } else this.gunnerAI(dt);
    } else if (!fi.flying) (this.wantT = K.rest ?? 0), (this.wantE = 0.1), (this.target = null);
    // On her pad with you in the turret: her pilot launches her when her flight is ordered out.
    if (this.seat === 'gunner' && fi.phase === 'seated' && !fi.rider && fi.flight.online && !fi.held && !(fi.refuelT > 0)) {
      const goal = this.G.fleet?.goalFor?.(this.G.fleet.realGroup?.());
      if (goal && (goal.move === 'launch' || !goal.hold) && goal.move !== 'recover') {
        if (this.G.doors?.openOn(this.G.L.fighters[fi.index]?.side)) fi.launch();
        else this.G.doors?.setBay?.(1);
      }
    }
    const r = K.slew * dt;
    this.train = slew(this.train, this.wantT, r);
    this.elev = slew(this.elev, this.wantE, r);
    this.poseBall();
    // The AI pilot's hook stays set only while you are the gunner.
    fi.ai = this.seat === 'gunner' ? (fi.ai ?? ((c, t) => this.pilot(c, t))) : null;
  }

  /** The camera at the gunner's eye, looking down the guns, and the cab around it (seats/fighter.mjs). */
  placeCamera(camera, dt) {
    const w = this.fi.obj, u = w.userData, cab = this.cab;
    w.updateWorldMatrix(true, true);
    const g = u.turretGuns;
    camera.position.copy(g.localToWorld(_p.copy(u.geye)));
    g.getWorldQuaternion(camera.quaternion);
    const t = this.cabT;
    if (cab && t) {
      t.recoilT = this.recoilT;
      t.train = -this.train;
      t.elev = this.elev;
      t.ready = Math.min(2, u.turretRounds ?? 0);
      t.stock = u.turretRounds ?? 0;
      t.cool[0] = t.cool[1] = this.cool;
      t.barrel = this.barrel;
      t.out = (this.G.guns.fdmg?.gunsK ?? 1) <= 0;
      cab.show(true);
      const shim = (this.shim ??= { W: { gun: { reload: 0.09, rack: 2 } }, gunner: {} });
      shim.W.gun.reload = this.S.turret.gun.every;
      Object.assign(shim.gunner, this.gunnerInfo());
      cab.frame(dt, shim, camera.position, camera.quaternion);
      cab.pose(1, camera, camera.position, camera.quaternion);
    }
  }

  /** The cab's repeater (turret-cab.mjs `drawRepeater`). */
  gunnerInfo() {
    const st = this.weaponsState();
    const T = this.target ?? this.sighted();
    return {
      state: st, stateName: st === 'hold' ? 'HOLD FIRE' : st === 'free' ? 'WEAPONS FREE' : 'WEAPONS TIGHT',
      target: T?.name ?? null, rangeText: T ? (T.d < 1000 ? `${Math.round(T.d)} m` : `${(T.d / 1000).toFixed(2)} km`) : '', closing: T?.closing ?? 0,
      bearing: T ? Math.round(((Math.atan2(T.local?.x ?? 0, T.local?.z ?? 1) * 180) / Math.PI + 540) % 360) : 0, elevation: T ? Math.round(((T.local ? Math.asin(clamp(T.local.y, -1, 1)) : 0) * 180) / Math.PI) : 0
    };
  }

  /** In the gunner's seat: the most urgent thing behind her (what the AI gunner would take), for the sight. */
  sighted() {
    if (!this.fi?.flying) return null;
    const list = this.threats((this._sighted ??= []));
    let best = null;
    for (const x of list) if (!best || x.urgency > best.urgency) best = x;
    return best;
  }

  /** The gunner's sight on the guns' HUD canvas (#c-ghud): the reticle, the lead on what is behind her, the rounds. */
  drawSight(camera) {
    const cv = (this.cv ??= document.getElementById('c-ghud')), g = cv?.getContext('2d');
    if (!g) return;
    if (!camera) {
      if (cv.dataset.skua) g.clearRect(0, 0, cv.width, cv.height), delete cv.dataset.skua;
      return;
    }
    cv.dataset.skua = '1';
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) (cv.width = Math.round(W * dpr)), (cv.height = Math.round(H * dpr));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, green = '#7dffb0', amber = '#ffc24a', red = '#ff5a4a';
    const MONO = 'ui-monospace, Menlo, monospace';
    g.strokeStyle = g.fillStyle = green;
    g.lineWidth = 1.5;
    g.shadowColor = 'rgba(80,255,150,0.6)';
    g.shadowBlur = 6;
    // The reticle: a ring and the cross, a gap in the middle.
    g.beginPath();
    g.arc(cx, cy, 34, 0, Math.PI * 2);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.moveTo(cx + x * 12, cy + y * 12), g.lineTo(cx + x * 52, cy + y * 52);
    g.stroke();
    const project = (p) => {
      const v = _c.copy(p).applyMatrix4(camera.matrixWorldInverse);
      if (v.z > -1) return null;
      v.applyMatrix4(camera.projectionMatrix);
      return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
    };
    // Everything the ball could engage: a box on it, and on the most urgent its lead (where to put the cross).
    const fi = this.fi, list = this.threats((this._drawn ??= []));
    let best = null;
    for (const x of list) if (!best || x.urgency > best.urgency) best = x;
    for (const x of list) {
      const pos = x.kind === 'missile' ? x.ref.pos : x.ref.obj.position;
      const s = project(pos);
      if (!s) continue;
      g.strokeStyle = g.fillStyle = x.kind === 'missile' ? red : x === best ? amber : green;
      g.strokeRect(s.x - 10, s.y - 10, 20, 20);
      g.font = `11px ${MONO}`;
      g.fillText(`${x.name} ${x.d < 1000 ? `${Math.round(x.d)} m` : `${(x.d / 1000).toFixed(1)} km`}`, s.x + 14, s.y - 6);
      if (x === best) {
        const lay = this.lead(x.ref, x.kind);
        if (lay) {
          // The lead in her frame, out to where the round would be.
          const d = _d.set(Math.sin(lay.t) * Math.cos(lay.e), Math.sin(lay.e), Math.cos(lay.t) * Math.cos(lay.e)).applyQuaternion(fi.obj.getWorldQuaternion(_q)).multiplyScalar(x.d).add(fi.obj.userData.turretGuns.getWorldPosition(_p));
          const l = project(d);
          if (l) {
            g.beginPath();
            g.arc(l.x, l.y, 6, 0, Math.PI * 2);
            g.moveTo(s.x, s.y), g.lineTo(l.x, l.y);
            g.stroke();
          }
        }
      }
    }
    g.strokeStyle = g.fillStyle = green;
    const K = this.S.turret, u = fi.obj.userData, rounds = u.turretRounds ?? 0;
    g.font = `13px ${MONO}`;
    g.textAlign = 'left';
    g.fillText(`TURRET  ${String(Math.round((-this.train * 180) / Math.PI)).padStart(4)}°  EL ${String(Math.round((this.elev * 180) / Math.PI)).padStart(3)}°`, 24, H - 84);
    g.fillStyle = rounds < K.gun.rounds * 0.15 ? amber : green;
    g.fillText(`RDS ${rounds}`, 24, H - 64);
    const st = this.weaponsState();
    g.fillStyle = st === 'hold' ? red : st === 'free' ? green : amber;
    g.fillText(st === 'hold' ? 'HOLD FIRE' : st === 'free' ? 'WEAPONS FREE' : 'WEAPONS TIGHT', 24, H - 44);
    g.fillStyle = green;
    g.fillText(`PILOT: ${this.note || (fi.flying ? 'flying' : 'on the pad')}`, 24, H - 24);
    const jam = (this.G.guns.fdmg?.gunsK ?? 1) < (this.G.guns.fdmg?.S?.guns?.jam ?? 0);
    if (jam) (g.fillStyle = red), g.fillText('GUNS JAMMED', cx - 46, cy + 70);
    g.shadowBlur = 0;
  }

  info() {
    const fi = this.fi;
    return { on: this.on, seat: this.seat, train: +this.train.toFixed(3), elev: +this.elev.toFixed(3), rounds: fi?.obj?.userData.turretRounds ?? null, target: this.target ? { kind: this.target.kind, name: this.target.name, d: Math.round(this.target.d) } : null, firedBy: this.firedBy, note: this.note ?? '', log: this.log.slice(-10) };
  }
}
