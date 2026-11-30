// The Shrike's breach flown by hand (design/HOT-WORK.md D8), on her own page (`?ship=shrike&host=carrier&mooring=…`).
// On the map the breach is automatic under 4 m/s (src/core/missions.mjs); here you put her collar into a Kiln ship's
// hull yourself, and the speed you hit at matters (prize.mjs `BREACH.ram`):
//
// - under `soft` m/s: a clean catch. The claws bite and the marines go in unhurt.
// - under `hard`: a hard catch. Some of the marines are knocked about (hits in the cheap fight's state).
// - under `wreck`: the catch holds, but her bow is holed through the collar room (integrity.mjs `arrive`) and more of
//   the marines are hurt.
// - `wreck` and over: the collar crumples. No breach, her bow holed badly; the Kiln ship takes the knock too.
//
// The Kiln are not on this page (kiln.mjs runs on the carrier's): the carrier's page leaves their ships in the voyage's
// fleet note (`fleet.kiln`, kiln.mjs `near`, in her frame, with each one's velocity and drive), and they are built here
// from the same looks (kiln-ships.mjs) and go on as they were going: the ones under way at their velocity and push
// (`ships`, which the targeting sees: targeting.mjs), the ones adrift drifting (`targets`, the collar's). They do not
// fight here: the cheap fight is the carrier's page's. On a frigate without a collar (the Heron) they are only shown. A breach writes the voyage's prize record (`kiln: true`,
// `breach: true`, the fight with the knocks in it), which the carrier's page takes into the mission as the map's breach
// would (missions.mjs `fromPrize`). E then goes into the fight aboard a Cleaver (boarding.mjs); the Ember Wife's is
// fought on the map. The collar runs out by itself inside `RAM.arm` m of one of them and in again when you are clear.
// Rolls no dice; touches nothing until the Shrike's collar is near a Kiln ship.

import * as THREE from 'three';
import { BREACH, CheapBoarding } from '../core/prize.mjs';
import { setPrize, goAboard, loadVoyage } from '../core/voyage.mjs';
import { cleaver, crucible, spark, clinker } from './kiln-ships.mjs';

export const RAM = {
  arm: 400, // m: inside this of a Kiln ship adrift, the collar runs out (fittings.mjs)
  show: 900, // m: the ram card shows inside this
  pad: 0, // m: the collar's mouth this near her box (her looks' `size`, half extents) is a touch
  pen: [1.5, 4], // m: how far a hard and a wrecking hit go into her bow
  damage: [25, 70],
  hole: [0.4, 1.6] // m²
};

const ZERO = new Array(6).fill(0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion();

export class Ram {
  /** `G` the game in hand; `C`, `L` the Shrike; `host` the carrier built beside her; `world`; `body`, `thrusters`;
   *  `ship` her integrity; `say(text, secs)`. */
  constructor(G, { C, L, host, world, body, thrusters, ship, say }) {
    Object.assign(this, { G, C, L, host, world, body, thrusters, ship, say });
    this.K = L.collar ?? null;
    this.targets = []; // the ones adrift a breach can take (the collar's)
    this.ships = []; // every one shown: { id, kind, name, state, obj, v (world), a (world), adrift }
    this.done = null; // { thing, result, speed } once she has hit one
    this.rigid = false;
    this.el = document.createElement('div');
    this.el.id = 'c-ram';
    this.el.style.cssText = 'position:fixed;left:50%;top:120px;transform:translateX(-50%);padding:6px 12px;background:rgba(8,14,20,.8);border:1px solid #6a4a2c;border-radius:6px;color:#efd9bf;font:12px/1.5 ui-monospace,Menlo,monospace;pointer-events:none;z-index:30;text-align:center';
    this.el.hidden = true;
    document.body.appendChild(this.el);
    this.build();
  }

  /** The Kiln's ships, from the fleet note the carrier's page left (kiln.mjs `near`), in the host's frame put into
   *  the world here (the host stands still on this page). */
  build() {
    const list = loadVoyage().fleet?.kiln ?? [];
    const H = this.host;
    H.obj.updateMatrixWorld(true);
    const hq = H.frame.getWorldQuaternion(new THREE.Quaternion());
    const LOOK = { crucible, cleaver, spark, clinker };
    for (const k of list) {
      if (!LOOK[k.kind]) continue;
      const obj = LOOK[k.kind]();
      obj.traverse((o) => o.isMesh && (o.frustumCulled = false));
      obj.position.copy(H.frame.localToWorld(new THREE.Vector3(...k.p)));
      obj.quaternion.copy(hq).multiply(new THREE.Quaternion(...k.q));
      obj.name = `kiln-${k.id}`;
      this.world.add(obj);
      obj.updateMatrixWorld(true);
      const adrift = k.state === 'adrift';
      const ship = {
        ...k, obj, adrift,
        v: new THREE.Vector3(...(k.v ?? [0, 0, 0])).applyQuaternion(hq),
        a: adrift ? new THREE.Vector3() : new THREE.Vector3(...(k.a ?? [0, 0, 0])).applyQuaternion(hq)
      };
      this.ships.push(ship);
      if (!adrift || !k.thing || (k.kind !== 'cleaver' && k.kind !== 'crucible')) continue;
      const size = obj.userData.size ?? [6, 4.5, 25]; // half extents (kiln.mjs `K.size`)
      this.targets.push(Object.assign(ship, { half: new THREE.Vector3(...size) }));
    }
  }

  /** Each one on as she was going (`ships`): her drive's push, her velocity. A ship clamped to the Shrike moves with her
   *  (main.mjs holds them both). */
  move(dt) {
    for (const t of this.ships) {
      if (this.rigid && this.held === t) continue;
      t.v.addScaledVector(t.a, dt);
      t.obj.position.addScaledVector(t.v, dt);
    }
  }

  /** The collar's mouth, in her frame, as far out as it is run now. */
  mouth(out = new THREE.Vector3()) {
    const K = this.K, F = this.C.fittings, ext = (F?.out ?? 1) * K.ext;
    return out.set(...K.at).addScaledVector(_b.set(...K.dir), K.len + ext);
  }

  frame(dt) {
    this.move(dt);
    if (!this.K || !this.targets.length) return;
    if (this.rigid) return this.draw(null, 0, 0);
    const C = this.C;
    C.obj.updateMatrixWorld(true);
    const m = C.frame.localToWorld(this.mouth(_a)).clone();
    // How far the collar's mouth is from each one's box (her looks' half extents, in her frame).
    let best = null, bd = Infinity;
    for (const t of this.targets) {
      const p = t.obj.worldToLocal(_b.copy(m)), h = t.half;
      const d = Math.hypot(Math.max(0, Math.abs(p.x) - h.x), Math.max(0, Math.abs(p.y) - h.y), Math.max(0, Math.abs(p.z) - h.z));
      if (d < bd) (bd = d), (best = t);
    }
    // The collar: out near one of them, in again when clear.
    if (C.fittings?.goal) C.fittings.goal.collar = !this.done && bd < RAM.arm;
    // The speed she meets her at: against her drift (she is not standing still in the host's frame).
    const speed = best ? _b.copy(this.body.vel).sub(best.v).length() : this.body.vel.length();
    if (!this.done && best && bd <= RAM.pad) this.hit(best, speed);
    this.draw(best, bd, speed);
  }

  /** The collar meets her hull at `speed` m/s. */
  hit(t, speed) {
    const R = BREACH.ram;
    const result = speed < R.soft ? 'clean' : speed < R.hard ? 'hard' : speed < R.wreck ? 'holed' : 'wrecked';
    this.done = { thing: t.thing, result, speed };
    const k = Math.min(1, Math.max(0, (speed - R.hard) / (R.wreck - R.hard)));
    if (result === 'holed' || result === 'wrecked') {
      const K = this.K, entry = this.mouth(new THREE.Vector3()), dir = new THREE.Vector3(...K.dir).negate();
      const w = result === 'wrecked' ? 1 : k;
      this.ship?.arrive?.(entry, dir, { pen: RAM.pen[0] + (RAM.pen[1] - RAM.pen[0]) * w, damage: RAM.damage[0] + (RAM.damage[1] - RAM.damage[0]) * w, hole: RAM.hole[0] + (RAM.hole[1] - RAM.hole[0]) * w });
    }
    if (result === 'wrecked') {
      // She bounces off: what she had along the collar is gone, a little back the other way.
      const n = _b.set(...this.K.dir).applyQuaternion(this.C.obj.getWorldQuaternion(_q));
      this.body.vel.addScaledVector(n, -this.body.vel.dot(n) * 1.3);
      setPrize({ id: t.thing, ship: t.kind === 'cleaver' ? 'cleaver' : null, name: t.name, kiln: true, breach: true, by: this.unit(), state: 'rammed', wrecked: true, speed: Math.round(speed * 10) / 10 });
      return this.say(`${speed.toFixed(1)} m/s: the collar crumples against ${this.theOf(t)}. No breach, and her bow is holed.`, 7);
    }
    // The claws bite: held to her from now on (she stops drifting: the two are one hulk on this page).
    this.rigid = true;
    this.held = t;
    t.v.set(0, 0, 0);
    this.host.obj.updateMatrixWorld(true);
    t.p = this.host.frame.worldToLocal(t.obj.position.clone()).toArray().map((x) => Math.round(x * 100) / 100); // where she is now
    this.T = this.C.obj.position.clone();
    this.Tq = this.C.obj.quaternion.clone();
    const party = BREACH.party, wardens = t.wardens ?? 6;
    const fight = new CheapBoarding({ party, foes: wardens, seed: (t.thing.length * 7919) ^ Math.round(speed * 100), k: BREACH.k, kf: BREACH.kf }).s;
    // The knocks: under `soft` none; then up to `hurt` hits each by how hard, more marines the harder.
    const hurtN = result === 'clean' ? 0 : Math.round(party * Math.min(1, (speed - R.soft) / (R.wreck - R.soft)));
    for (let i = 0; i < hurtN; i++) fight.hits[party - 1 - i] = Math.min(2, R.hurt + (result === 'holed' && i % 2 === 0 ? 1 : 0));
    this.rec = setPrize({
      id: t.thing, ship: t.kind === 'cleaver' ? 'cleaver' : null, name: t.name, p: t.p, q: t.q, w: [0, 0, 0], kiln: true, breach: true, by: this.unit(),
      party, state: 'fight', docked: true, fight, decide: null, ram: { result, speed: Math.round(speed * 10) / 10 }
    });
    const words = { clean: 'A clean catch: the claws bite and the marines go in.', hard: `A hard catch: ${hurtN} of the marines are knocked about going in.`, holed: `The catch holds, but her bow is holed through the collar room, and ${hurtN} of the marines are hurt.` };
    this.say(`${speed.toFixed(1)} m/s. ${words[result]} ${t.kind === 'cleaver' ? 'E: go into the fight.' : 'The fight is on the map.'}`, 8);
  }

  /** Held to her by the claws (main.mjs's tick, as docking.mjs `hold`). */
  hold() {
    this.C.obj.position.copy(this.T);
    this.C.obj.quaternion.copy(this.Tq);
    this.body.vel.set(0, 0, 0);
    this.body.ang.set(0, 0, 0);
    this.thrusters?.allocate?.(ZERO);
  }

  /** E once breached into a Cleaver: her page (boarding.mjs), the Shrike's collar to her lock. */
  key(code) {
    if (code !== 'KeyE' || !this.rigid || !this.rec || this.rec.ship !== 'cleaver') return false;
    const rec = setPrize({ hostOut: this.out() });
    goAboard('cleaver', { host: this.G.ship_id, docked: 1, board: rec.id, from: this.unit(), home: this.hostId(), breach: 1 }, { line: `Through the collar into ${this.theOf(rec)}.` });
    return true;
  }

  /** Her place in the host's frame, as the ten numbers a crossing carries (main.mjs `toHostMap`). */
  out() {
    const H = this.host, C = this.C;
    H.obj.updateMatrixWorld(true);
    C.obj.updateMatrixWorld(true);
    const qi = H.frame.getWorldQuaternion(new THREE.Quaternion()).invert();
    const p = H.frame.worldToLocal(C.obj.getWorldPosition(new THREE.Vector3()));
    const qq = qi.clone().multiply(C.obj.getWorldQuaternion(new THREE.Quaternion()));
    return [...p.toArray(), 0, 0, 0, ...qq.toArray()].map((x) => Math.round(x * 1000) / 1000).join(',');
  }

  unit() {
    return `frigate-${this.G.ship_id}`;
  }

  hostId() {
    return new URLSearchParams(location.search).get('host') ?? 'carrier';
  }

  theOf(t) {
    const n = t.name ?? 'her';
    return /^the /i.test(n) ? n.replace(/^The /, 'the ') : n;
  }

  draw(t, d, speed) {
    const R = BREACH.ram;
    let html = '';
    if (this.rigid && this.rec) html = `<b>CLAMPED TO ${String(this.rec.name).toUpperCase()}</b> · ${this.rec.ram?.result} catch at ${this.rec.ram?.speed} m/s${this.rec.ship === 'cleaver' ? ' · E: go into the fight' : ' · the marines fight on: zoom out to the map'}`;
    else if (t && d < RAM.show && !this.done) {
      const col = speed < R.soft ? '#8ee08a' : speed < R.hard ? '#ffd27a' : speed < R.wreck ? '#ff9a5a' : '#ff5a4a';
      const word = speed < R.soft ? 'clean catch' : speed < R.hard ? 'hard catch' : speed < R.wreck ? 'holes her bow' : 'wrecks the collar';
      html = `<b>BREACH ${String(t.name).toUpperCase()}</b> · collar ${this.C.fittings?.out >= 1 ? 'out' : 'running out'} · ${Math.max(0, d).toFixed(0)} m · <span style="color:${col}">${speed.toFixed(1)} m/s: ${word}</span><div style="color:#9aa">nose in, collar first · under ${R.soft} m/s clean · under ${R.hard} hard · under ${R.wreck} holes her bow · over that wrecks the collar</div>`;
    }
    this.el.hidden = !html;
    if (html !== this.html) (this.el.innerHTML = html), (this.html = html);
  }

  info() {
    return { ships: this.ships.map((t) => ({ id: t.id, kind: t.kind, state: t.state, v: Math.round(t.v.length()) })), targets: this.targets.map((t) => ({ thing: t.thing, kind: t.kind, p: t.obj.position.toArray().map(Math.round) })), done: this.done, rigid: this.rigid, rec: this.rec ?? null };
  }
}
