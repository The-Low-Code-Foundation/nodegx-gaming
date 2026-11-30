// The Mattock: the Skua's guided torpedo (design/PLAYABLE.md, "The Skua"; the 28 November 2026 design review, D5). Part
// of `Weapons` (weapons.mjs).
//
// Bombers are there to disable a ship the player means to board and keep, not to sink her, so a Mattock is aimed at a
// part of a ship rather than at the ship: the ship's layout declares its aim points (src/core/aims.mjs: the drive, the
// turrets, the tubes, the bridge, the keel…) and how many hits put each out. Hold her nose within `cone` of a ship
// inside `range` for `lock` seconds and the lock is made; while you keep the nose on her the part under the pip is the
// one it will go for (`mlock.part`), and Q fires it. Off the rail it drops `push` m/s clear of her belly and coasts
// `drop` seconds before its motor lights, then flies to the locked point by proportional navigation in the torpedoes'
// own frame (broadside.mjs `torpsFrame`, which reads `t.mattock` for its numbers and its aim), weaving in its last
// stretch. The ship's point defence takes it only in its last `pdRange` metres (pdc.mjs `raiderPdc`).
//
// A hit puts one hit on the part it was locked on (or on the part the warhead went off by) and `hull` on her hull. What
// a part out does to the raider (`raiderOut`): her drive out, she is dead in space (adrift on the velocity she had,
// raid.mjs `adriftFrame`); a turret out, its guns, flak and point defence stop; the tubes out, no more torpedoes; the
// bridge out, everything she fires comes half as often. With `aims.disable` parts out she strikes: a drifting hulk, the
// raid over, a prize to board (`strike`). Her keel broken (`sinks`), she breaks up.
//
// `aimFoes()` is every ship a Mattock can be locked on: the raider now; another kind of ship adds herself to
// `this.aimTargets` (each `{ key, name, obj, aims: Aims, vel(out), size, live(), hit(at, dmg, you), out(part, res) }`).
//
// The Skua's rails are reloaded on her pad, one every `reload` s after her tanks are full (`mattockRearm`).
// `__carrier.guns.mlock`, `.mattockLog`.

import { THREE, _a, _b, _c, torpedoMesh } from './shared.mjs';
import { Aims } from '../../core/aims.mjs';

const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _o = new THREE.Vector3(), _w = new THREE.Vector3(), _iq = new THREE.Quaternion();
const LOST = 0.6; // seconds off the ship before a lock is lost

/** A Mattock's body: the torpedo mesh slimmed to its 5.4 × 0.25 m (the flare and the flame left as they are). */
function mattockMesh(K) {
  const g = torpedoMesh(true);
  const kr = (K.radius ?? 0.25) / 0.45, kl = (K.length ?? 5.4) / 5;
  for (const c of g.children) {
    if (c === g.userData.flare || c === g.userData.flame) continue;
    c.scale.set(kr, kl, kr); // the cylinders stand along their own y, turned onto z
    c.position.z *= kl;
  }
  g.userData.flare.position.z *= kl;
  g.userData.flame.position.z *= kl;
  return g;
}

/** Mixed into `Weapons` (weapons.mjs). */
export const mattockParts = {
  /** Every ship a Mattock can be locked on now (see the head of this file). */
  aimFoes() {
    const out = (this._aimFoes ??= []);
    out.length = 0;
    const R = this.raider;
    if (R && !R.gone && !R.dead && !R.target && R.K.aims) {
      R.aims ??= new Aims(R.K.aims);
      R.aimFoe ??= {
        key: 'raider', name: 'raider', obj: R.obj, aims: R.aims, size: Math.max(...R.K.size) / 2, R,
        vel: (o) => o.copy(R.v).add(this.body.vel),
        live: () => !R.gone && !R.dead,
        hit: (at, dmg, you) => this.raiderHit(at, dmg, you),
        out: (part, res, at, you) => this.raiderOut(R, part, res, at, you)
      };
      out.push(R.aimFoe);
    }
    for (const f of this.aimTargets ?? []) if (f.live()) out.push(f);
    return out;
  },

  /** The Skua's sight, each frame you fly her: the ship under her nose, the lock building on it, the part under the
   *  pip. `this.mlock` = { foe, part, off, t, locked, range } or null. */
  mattockLock(dt) {
    const fi = this.fighter;
    const K = fi?.S?.mattock;
    if (!K || !fi.flying || !fi.obj || this.crippled || !(fi.obj.userData.rails ?? []).some(Boolean)) return void (this.mlock = null);
    const w = fi.obj, p = w.getWorldPosition(_p), nose = _n.set(0, 0, -1).transformDirection(w.matrixWorld);
    let best = null, bo = Infinity, bd = 0;
    for (const F of this.aimFoes()) {
      const to = _a.subVectors(F.obj.position, p), d = to.length();
      if (d > K.range || d < 30) continue;
      const off = Math.max(0, to.normalize().angleTo(nose) - Math.atan(F.size / d));
      if (off < K.cone && off < bo) (best = F), (bo = off), (bd = d);
    }
    const L = this.mlock;
    if (!best) {
      if (L && (L.lostT = (L.lostT ?? 0) + dt) > LOST) {
        if (L.locked) this.dc?.say(null, 'Mattock: lock lost.', 0, 2);
        this.mlock = null;
      }
      return;
    }
    if (!L || L.foe !== best) this.mlock = { foe: best, part: null, off: 0, t: 0, locked: false, range: bd };
    const M = this.mlock;
    M.lostT = 0;
    M.range = bd;
    M.t += dt;
    // The part under the pip: her nose's line, in the ship's own frame.
    best.obj.updateWorldMatrix(true, false);
    const o = best.obj.worldToLocal(_o.copy(p));
    best.obj.getWorldQuaternion(_iq).invert();
    const dl = _w.copy(nose).applyQuaternion(_iq);
    const pk = best.aims.pick([o.x, o.y, o.z], [dl.x, dl.y, dl.z], K.pip);
    M.part = pk?.part ?? null;
    M.off = pk?.off ?? 0;
    if (!M.locked && M.t >= K.lock) {
      M.locked = true;
      this.fdmg?.beep?.(1500, 0.09, 0.05);
      this.fdmg?.beep?.(1900, 0.12, 0.05, 0.12);
      this.dc?.say(null, `Mattock locked on the ${best.name}${M.part ? `: ${M.part.name.toLowerCase()}` : ''}. Q to release.`, 0, 3);
    }
  },

  /** Q in the Skua's pilot seat: the next Mattock off her rails at the locked part. False (and why on the card) if not. */
  fireMattock() {
    const fi = this.fighter, K = fi?.S?.mattock, w = fi?.obj;
    if (!K || !fi.flying || !w) return false;
    const rails = w.userData.rails ?? [];
    const k = rails.findIndex(Boolean);
    if (k < 0) return this.dc?.say(null, 'Rails empty: no Mattocks left. Home to rearm.', 0, 3), false;
    // Her rails shot up past `rails.cook` (fighter-damage.mjs `railsK`): the release gear is wrecked.
    if ((this.fdmg?.railsK ?? 1) < (fi.S.damage?.rails?.cook ?? 0)) return this.dc?.say(null, 'Torpedo rails wrecked: cannot release. Home for the deck crew.', 0, 3), false;
    const M = this.mlock;
    if (!M?.locked || !M.part) return this.dc?.say(null, M ? `No lock yet: hold her nose on the ${M.foe.name} ${Math.max(0, K.lock - M.t).toFixed(1)} s more.` : `No lock: hold her nose on a ship inside ${K.range / 1000} km for ${K.lock} s.`, 0, 3), false;
    w.updateWorldMatrix(true, false);
    const p = w.localToWorld(_p.set(...K.rails[k]));
    const down = _n.set(0, -1, 0).transformDirection(w.matrixWorld);
    const t = this.launchMattock({ p, vel: _a.copy(fi.body.vel).addScaledVector(down, K.push), q: w.getWorldQuaternion(_iq), K, foe: M.foe, part: M.part, you: true });
    rails[k] = false;
    if (w.userData.mattocks?.[k]) w.userData.mattocks[k].visible = false;
    fi.setMass();
    this.jolt = Math.max(this.jolt ?? 0, 0.5);
    this.feel?.railOff?.();
    const left = rails.filter(Boolean).length;
    this.dc?.say(null, `Mattock away: the ${M.foe.name}'s ${M.part.name.toLowerCase()}. ${left ? `${left} left.` : 'Rails empty.'}`, 0, 3);
    this.C.bus?.emit('mattock-away', { part: M.part.id, foe: M.foe.key, you: true });
    return t;
  },

  /** A Mattock into the world: at `p` with velocity `vel` and attitude `q`, after `part` of `foe`. Its motor lights
   *  `K.drop` s later (it coasts first: `t.t` starts below 0). Also the map's Strike order (fleet.mjs). */
  launchMattock({ p, vel, q, K, foe, part, you = false, by = null }) {
    const obj = mattockMesh(K);
    obj.traverse((o) => (o.frustumCulled = false));
    obj.position.copy(p);
    obj.quaternion.copy(q);
    this.scene.add(obj);
    const t = {
      obj, pos: p.clone(), prev: p.clone(), vel: vel.clone(), side: 'ours', aim: null, t: -(K.drop ?? 1), jink: new THREE.Vector3(), jinkT: 0, dead: false, acc: new THREE.Vector3(),
      mattock: { K, foe, part: part.id, at: new THREE.Vector3(...part.at), you, by }
    };
    this.torps.push(t);
    (this.mattockLog ??= []).push({ t: +this.time.toFixed(2), ev: 'away', part: part.id, foe: foe.key, by: by ?? (you ? 'you' : null) });
    return t;
  },

  /** Where a Mattock is going (torpsFrame): its locked point in the world, and the ship's velocity into `vOut`; null
   *  once the ship is gone (it flies on as it was). */
  mattockAim(t, out, vOut) {
    const F = t.mattock.foe;
    if (!F.live()) return null;
    F.obj.updateWorldMatrix(true, false);
    F.vel(vOut);
    return F.obj.localToWorld(out.copy(t.mattock.at));
  },

  /** What a Mattock meets (torpsFrame): within `fuse` of its point, or the ship's hull on its way there. */
  mattockMeets(t, tp) {
    const F = t.mattock.foe, K = t.mattock.K;
    if (!tp || !F.live()) return;
    if (t.pos.distanceTo(tp) < K.fuse + 2) return this.mattockHit(t, t.pos);
    // Swept: where it came nearest its point over this step (the point moving at her velocity), so a step of the map's
    // time compression cannot carry it through the fuse unseen (play-test, 30 November 2026: every Mattock of a strike
    // flown at a quarter second a step went past its drive and was spent).
    const step = t.pos.distanceTo(t.prev), sp = t.vel.length();
    if (step > K.fuse && sp > 1) {
      const dt = step / sp, vT = F.vel ? F.vel(_c) : _c.set(0, 0, 0);
      const a = _a.copy(t.prev).sub(tp).addScaledVector(vT, dt), b = _w.copy(t.pos).sub(tp), ab = _o.subVectors(b, a);
      const k = Math.max(0, Math.min(1, -a.dot(ab) / Math.max(1e-6, ab.lengthSq())));
      if (a.addScaledVector(ab, k).length() < K.fuse + 2) return this.mattockHit(t, _w.copy(tp).add(a));
    }
    if (F.R && F.obj.position.distanceTo(t.pos) < K.fuse + F.R.K.size[2] * 0.5 && this.hitsRaider(t.prev, t.pos, _b)) return this.mattockHit(t, _b);
  },

  /** A Mattock goes off at `at` on its ship: the flash and the bang (as a torpedo's), a hit on the part it was locked on
   *  (or the part it went off by), the hull's share, and what that part out does. */
  mattockHit(t, at) {
    const M = t.mattock, F = M.foe, A = F.aims;
    at = at.clone();
    this.detonate(t, true, at); // the looks only: `true` keeps the old torpedo's damage off her
    if (!F.live()) return;
    F.obj.updateWorldMatrix(true, false);
    const l = F.obj.worldToLocal(_c.copy(at)), local = [l.x, l.y, l.z];
    let part = A.by[M.part];
    if (!part || Math.hypot(part.at[0] - l.x, part.at[1] - l.y, part.at[2] - l.z) > 2 * (part.r ?? 3) + M.K.fuse + 4) part = A.partAt(local);
    const res = part ? A.hit(part.id, 1, this.time) : null;
    (this.mattockLog ??= []).push({ t: +this.time.toFixed(2), ev: 'hit', locked: M.part, part: part?.id ?? null, got: part?.got ?? 0, out: !!res?.out, by: M.by ?? (M.you ? 'you' : null) });
    this.C.bus?.emit('mattock-hit', { foe: F.key, part: part?.id ?? null, out: !!res?.out, you: M.you });
    F.hit(at, M.K.hull, M.you);
    if (F.live()) F.out(part, res, at, M.you);
  },

  /** What a Mattock's hit does to the raider: her parts out, she strikes, or she breaks up. */
  raiderOut(R, part, res, at, you) {
    const A = R.aims, say = (s) => this.dc?.say(null, s, 0, 5);
    if (!part) return say('Mattock hit the raider: no part of note.');
    if (A.sunk) {
      say(`Mattock hit: her ${part.name.toLowerCase()} is broken. She is breaking up.`);
      return this.raiderHit(at, R.hull + 1, you);
    }
    if (res?.out) {
      if (part.does === 'drive') {
        R.adrift = true;
        R.drift = _a.copy(R.v).add(this.body.vel).clone();
        R.tumble = new THREE.Vector3(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(0.06);
        say('Mattock hit: the raider\'s drive is out. She is dead in space.');
      } else if (part.does === 'turret') {
        const T = R.obj.userData.turrets?.[part.index];
        if (T) (T.out = true), (T.pitch.rotation.x = -0.25);
        say(`Mattock hit: her ${part.name.toLowerCase()} is out.`);
      } else if (part.does === 'tubes') say('Mattock hit: her torpedo room is wrecked. No more torpedoes from her.');
      else if (part.does === 'bridge') say('Mattock hit: her bridge is hit. Her fire slackens.');
      else say(`Mattock hit: her ${part.name.toLowerCase()} is out.`);
      this.flash(at, 14, '#ff9040', 1.2);
    } else if (res) say(`Mattock hit her ${part.name.toLowerCase()}: ${part.got} of ${part.hits}.`);
    if (A.disabled) this.strike(R);
  },

  /** The raider has too many parts out to fight: she strikes. The raid is over; she drifts on as a hulk (a prize). */
  strike(R) {
    if (R.gone) return;
    R.struck = true;
    R.gone = true;
    const vel = R.drift ?? _a.copy(R.v).add(this.body.vel).clone();
    (this.hulks ??= []).push({ obj: R.obj, vel: vel.clone(), spin: R.tumble ?? new THREE.Vector3(0.01, 0.02, 0) });
    for (const t of R.obj.userData.turrets ?? []) t.pitch.rotation.x = -0.25;
    this.ship.raidOver();
    (this.mattockLog ??= []).push({ t: +this.time.toFixed(2), ev: 'struck' });
    this.C.bus?.emit('raider-struck', {});
    this.dc?.say(null, 'The raider has struck: disabled and adrift. A prize, if the boarding party can take her.', 0, 7);
  },

  /** The raider adrift with her drive out: on the velocity she had, turning slowly (raid.mjs `raiderFrame`). */
  adriftFrame(R, dt) {
    R.obj.position.addScaledVector(R.drift, dt);
    R.v.copy(R.drift).sub(this.body.vel);
    R.rel.copy(R.v);
    const s = R.tumble;
    if (s) R.obj.rotateX(s.x * dt), R.obj.rotateY(s.y * dt), R.obj.rotateZ(s.z * dt);
    R.obj.updateMatrixWorld(true);
  },

  /** Each frame: the hulks drift, the lock (the Skua you fly), and her rails reloaded on the pad. */
  mattocksFrame(dt) {
    for (const h of this.hulks ?? []) {
      h.obj.position.addScaledVector(h.vel, dt);
      h.obj.rotateX(h.spin.x * dt), h.obj.rotateY(h.spin.y * dt), h.obj.rotateZ(h.spin.z * dt);
    }
    if (this.fighter?.skua) this.mattockLock(dt);
    else this.mlock = null;
    this.mattockRearm(dt);
  },

  /** The deck crew hang a new Mattock on an empty rail every `reload` s, each Skua on her pad once her tanks are full
   *  (the one you are in: once the deck crew have finished topping her up). */
  mattockRearm(dt) {
    const fi = this.fighter;
    for (const w of this.C.fighters ?? []) {
      const u = w.userData;
      if (u.craft !== 'skua' || !u.rails || u.rails.every(Boolean)) continue;
      const mine = fi?.obj === w;
      if (mine && (fi.phase !== 'seated' || fi.rider || fi.refuelT > 0)) continue;
      if (!mine && (!w.visible || u.away)) continue; // out with her flight (fleet.mjs), not on her pad
      const K = this.L.skua?.mattock;
      if (!K) continue;
      if ((u.reloadT = (u.reloadT ?? 0) + dt) < K.reload) continue;
      u.reloadT = 0;
      const k = u.rails.findIndex((r) => !r);
      u.rails[k] = true;
      if (u.mattocks?.[k]) u.mattocks[k].visible = true;
      if (mine) fi.setMass();
    }
  },

  /** For the HUD: the rails (true loaded) and the time to the next reload on the pad. */
  railsOf(w) {
    const u = w?.userData, K = this.L.skua?.mattock;
    return { rails: u?.rails ?? [], next: K && u?.rails?.some((r) => !r) ? Math.max(0, K.reload - (u.reloadT ?? 0)) : 0 };
  }
};

