// The Kiln Compact, the enemy as a fleet (design/HOT-WORK.md): a carrier, her frigates and the craft on her racks, each
// with a place, a velocity, a nose, parts and a crew, and minds of their own. The raider and its bandits
// (weapons/raid.mjs, bandits.mjs) are a raid that comes at her; the Kiln are a fleet that is somewhere, doing
// something, until it sees you.
//
// - **Quiet** (`alert` false): the Crucible lies moored where she was put, the hab cans turning; the Cleavers keep their
//   stations (`picket`, `cutting`); Sparks on `patrol` fly a loop round the Crucible; the rest hang on her racks.
// - **Seen** (`raise(why)`): any ship of ours within `KILN.seen` of a Kiln ship, a hit on any of them, or the carrier's
//   drive lit hard inside `KILN.flare`. Once only. Then the racks launch one craft every `launchEvery` s, the Cleavers
//   come about for the nearest of ours, and the Crucible casts off and, `castOff` s later, burns for her jump point
//   (`jumpAt` m out along her nose). Reaching it she is gone (`jumped`). Says `kiln-alert` and `kiln-jumped` on the bus.
// - **Parts** (`PARTS`): each ship's parts have health; what reaches her is put on a part (a gun's round on one by its
//   share, with a Cleaver's nose armour taking `armour` of a round from within `armourCone` of her bow; a torpedo on
//   the part it locked, `torpedoHit(u, part)`, each part taking `torps` of them to wreck). A wrecked drive leaves her
//   `adrift`; a wrecked gun or turret is silent; a wrecked rack side launches nothing more (what hangs there is lost);
//   the Crucible's spine or a Cleaver's keel wrecked breaks her (`broken`: a hulk, no prize). Her crew are `wardens`
//   and `hands`; hits on her hub, habs or bridge kill some, the hands first (`lost`).
// - **Their craft**: a Spark (`spark`) fights the nearest of ours, on its gas (`gas`, ~3 min); at bingo it goes home
//   to a free rack slot, is refuelled, and goes out again. Hurt badly it is `adrift` (pilot alive: a tug could bring
//   it home), else destroyed. A Clinker (`clinker`) runs at the carrier and lets its two slag torpedoes go at
//   `release` m (the weapons' own torpedoes, `guns.torpedo(…, 'theirs', aim)`), then goes home to rearm.
//
// Every drive here pushes only along its ship's nose (`drive`): to slow down she turns over first, and backing away
// with her nose on you is the jets' work, slow (design/TACTICS.md). A Spark fights by tactics.mjs's `dogfight`, as
// our fighters do: gun runs, the pass and reversal, jinks and breaks, firing only with her nose on the lead.
//
// The cheap fight is the fleet's (fleet.mjs `fight`: ours fire at these through `hit`); theirs fire from here at our
// cheap craft (`c.hull`, `fleet.lose`), at the fighter you fly (`guns.fighterHit`), and at the carrier
// (`ship.hit`). Your own rounds and missiles reach them through `guns.foes()` and `guns.foeHit` (each unit has `obj`,
// `K.size`, `K.hull`, `centre`, `hull`, `label`, `body.vel` and `kiln`). Everything rolls this file's own dice: nothing
// here runs unless a Kiln fleet is spawned (`spawn`: the Hot Work mission, or `?kiln=1`), so the scripted checks
// never see it.

import * as THREE from 'three';
import { crucible, cleaver, spark, clinker } from './kiln-ships.mjs';
import { setThrust } from '../ships.mjs';
import { mulberry, clamp } from '../util.mjs';
import { Aims } from '../core/aims.mjs';
import { HOT_WORK, KILN_CREW } from '../core/kiln-layout.mjs';
import { dogfight, hitChance } from './tactics.mjs';

export const KILN = {
  seen: 15000, // m: any of ours this close to a Kiln ship (not racked) and they have seen you
  flare: 25000, // m: the carrier's drive lit over `flareK` of full this close to the Crucible and they see the flare
  flareK: 0.3,
  launchEvery: 6, // s between craft off the racks once they are alert
  crucible: { name: 'Ember Wife', hull: 4600, accel: 0.785, castOff: 180, jumpAt: 100000, gun: { range: 5000, every: 1.2, rate: 2, dmg: 40, base: 0.4, arc: -0.3 }, pdc: { range: 1500, every: 0.5, rate: 2, dmg: 3, base: 0.2 }, crew: KILN_CREW.crucible },
  cleaver: { hull: 1000, accel: 2.4, turn: Math.PI / 40, jets: 0.25, stand: 3600, gun: { range: 7000, every: 9, dmg: 260, speed: 3000, cone: 0.03, base: 0.75, small: 0.08 }, pdc: { range: 1500, every: 0.5, rate: 2, dmg: 3, base: 0.2 }, armour: 0.25, armourCone: 0.6, crew: KILN_CREW.cleaver },
  spark: { hull: 60, accel: 37, jets: 6, alpha: 1.5, speed: 260, leash: 15000, guard: 3000, gas: 600, burn: 3.3, bingo: 0.15, gun: { range: 1600, every: 0.5, rate: 2, dmg: 3, base: 0.35, speed: 1100, cone: 0.06 }, refuel: 60, crew: KILN_CREW.spark },
  armour: { frigate: 0.35 }, // what a hit on one of ours does, as a share, by kind (`damageOurs`)
  clinker: { hull: 140, accel: 15, jets: 3, speed: 220, gas: 900, burn: 3, release: 3500, rearm: 120, crew: KILN_CREW.clinker }
};

/** Each kind's parts: `hp`, `torps` (torpedoes to wreck it), `does`. The hull is their sum. */
export const PARTS = {
  crucible: { drive: { hp: 500, torps: 2, does: 'drive' }, 'turret-d': { hp: 200, torps: 1, does: 'gun' }, 'turret-v': { hp: 200, torps: 1, does: 'gun' }, 'rack-port': { hp: 150, torps: 1, does: 'rack' }, 'rack-stbd': { hp: 150, torps: 1, does: 'rack' }, hub: { hp: 700, torps: 3, does: 'crew' }, spine: { hp: 1800, torps: 6, does: 'keel' }, bow: { hp: 900, torps: 3, does: 'crew' } },
  cleaver: { drive: { hp: 200, torps: 1, does: 'drive' }, gun: { hp: 200, torps: 1, does: 'gun' }, bridge: { hp: 150, torps: 1, does: 'crew' }, keel: { hp: 450, torps: 3, does: 'keel' } },
  spark: { body: { hp: 60, torps: 1, does: 'keel' } },
  clinker: { body: { hp: 140, torps: 1, does: 'keel' } }
};
/** What the Skua's Mattock sight calls each part (core/aims.mjs `name`, `short`), what it is to the aims' rules (`does`)
 *  and how near the pip must pass (`r`, metres). */
const AIM_NAMES = {
  drive: ['Drive', 'DRV', 'drive'], gun: ['Mass driver', 'GUN', 'turret'], bridge: ['Bridge', 'BRG', 'bridge'], keel: ['Keel', 'KEEL', 'hull'],
  'turret-d': ['Dorsal turret', 'TUR D', 'turret'], 'turret-v': ['Ventral turret', 'TUR V', 'turret'], 'rack-port': ['Port rack', 'RACK P', 'racks'],
  'rack-stbd': ['Starboard rack', 'RACK S', 'racks'], hub: ['Hub', 'HUB', 'bridge'], spine: ['Spine', 'SPINE', 'hull'], bow: ['Bow', 'BOW', 'bridge']
};

/** How many torpedoes anywhere disable a Cleaver (drive and gun out). */
const CLEAVER_DISABLE = 2;
const NAMES = { crucible: 'Crucible', cleaver: 'Cleaver', spark: 'Spark', clinker: 'Clinker' };
const KINDS = new Set(['crucible', 'cleaver', 'spark', 'clinker']);
export const isKiln = (kind) => KINDS.has(kind);

const FWD = new THREE.Vector3(0, 0, -1);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

/** The Hot Work layout (design/HOT-WORK.md): src/core/kiln-layout.mjs, plain data the mission rules read too. */
export { HOT_WORK };

export class Kiln {
  /** `G` the game in hand (main.mjs): `C`, `body`, `fleet`, `guns`, `fighter`, `say`. `scene` where their meshes go,
   *  `ship` the carrier's integrity (her hits), `drive` her drive (its `frac`, for the flare). */
  constructor(G, { scene, ship = null, drive = null, seed = 1453 } = {}) {
    Object.assign(this, { G, scene, ship, drive });
    this.rand = mulberry(seed);
    this.units = [];
    this.alert = false;
    this.why = null;
    this.time = 0;
    this.launchT = 0;
    this.seenT = 0;
    this.slugs = []; // the Cleavers' mass driver slugs in flight: { mesh, p, v, t, hit: () => void }
    this.log = [];
    this.home = null; // the rock the Crucible is moored to
  }

  // --- spawning ------------------------------------------------------------------------------------------------------

  /** Puts a Kiln fleet in the world: `spec` like `HOT_WORK` (`ships`: kind, id, name, at, nose, state). */
  spawn(spec = HOT_WORK) {
    this.clear();
    this.home = spec.rock ? new THREE.Vector3(...spec.rock) : null;
    for (const s of spec.ships) this.add(s);
    return this;
  }

  clear() {
    if (this.G.guns?.aimTargets) this.G.guns.aimTargets = this.G.guns.aimTargets.filter((f) => !f.kilnUnit);
    for (const u of this.units) u.obj.removeFromParent();
    for (const s of this.slugs) s.mesh.removeFromParent();
    this.units = [];
    this.slugs = [];
    this.alert = false;
  }

  /** One ship: `{ kind, id, name, at, nose, state }` (world metres). */
  add({ kind, id, name, at = [0, 0, 0], nose = [0, 0, -1], state = 'hold', vel = [0, 0, 0], racks }) {
    const obj = kind === 'crucible' ? crucible({ racks }) : kind === 'cleaver' ? cleaver() : kind === 'spark' ? spark() : clinker();
    obj.traverse((o) => o.isMesh && (o.frustumCulled = false));
    obj.position.fromArray(at);
    const n = new THREE.Vector3(...nose).normalize();
    obj.quaternion.setFromUnitVectors(FWD, n);
    this.scene.add(obj);
    const u = this.unit(kind, id ?? `${kind}-${this.units.length + 1}`, name ?? `${NAMES[kind]} ${this.units.filter((x) => x.kind === kind).length + 1}`, obj, state);
    u.body.vel.fromArray(vel);
    u.station = obj.position.clone();
    u.noseStart = n.clone();
    if (kind === 'crucible') u.racks = obj.userData.racks.map((r, i) => ({ ...r, side: i < 4 ? 'rack-port' : 'rack-stbd', i, refuelT: 0 }));
    this.units.push(u);
    if (kind === 'crucible' || kind === 'cleaver') (this.G.guns.aimTargets ??= []).push((u.aim = this.aimTarget(u)));
    return u;
  }

  unit(kind, id, name, obj, state) {
    const K = KILN[kind], P = PARTS[kind];
    const parts = {};
    for (const [k, p] of Object.entries(P)) parts[k] = { ...p, max: p.hp, torpsTaken: 0 };
    const hullMax = Object.values(P).reduce((s, p) => s + p.hp, 0);
    const size = obj.userData.size ?? [5, 5, 5];
    return {
      kiln: this, kind, id, name, label: name.toUpperCase(), obj, state, parts, hull: hullMax,
      K: { ...K, hull: hullMax, size }, centre: new THREE.Vector3(),
      body: { vel: new THREE.Vector3() }, nose: new THREE.Vector3(0, 0, -1).applyQuaternion(obj.quaternion),
      crew: { ...(K.crew ?? { wardens: 0, hands: 0 }) }, lost: { wardens: 0, hands: 0 },
      gas: K.gas ?? 0, gunT: this.rand() * 2, pdcT: 0, torps: kind === 'clinker' ? 2 : 0, torpHits: 0,
      target: null, t: 0, patrolA: this.rand() * Math.PI * 2, slot: null, mother: null, byYou: 0
    };
  }

  // --- what the others see -------------------------------------------------------------------------------------------

  /** Units in the world (not racked, not gone). */
  live() {
    return this.units.filter((u) => u.state !== 'racked' && u.state !== 'jumped' && u.state !== 'gone' && u.state !== 'destroyed' && u.state !== 'taken');
  }

  /** For fleet.mjs `foes()`: the map's view of them. */
  foes() {
    return this.live().map((u) => ({ ref: u, id: u.id, kind: u.kind, name: u.name, p: u.obj.position, v: u.body.vel, nose: u.nose, hull: Math.max(0, u.hull / u.K.hull), known: true, state: this.doing(u), kiln: true }));
  }

  /** For the weapons (`guns.foes()`): every one a round can hit. Broken hulks and drifting craft still take rounds. */
  targets() {
    return this.live();
  }

  doing(u) {
    const s = u.state;
    if (u.kind === 'crucible') return { moored: 'moored, cutting up the hulk', castoff: 'casting off', run: `running for the jump point, ${km(this.jumpLeft(u))} to go`, adrift: 'adrift: her drive is out', broken: 'broken', taken: 'taken' }[s] ?? s;
    if (u.kind === 'cleaver') return { picket: 'on picket', cutting: 'cutting at the hulk', attack: u.target ? `coming about for ${u.target.name}` : 'coming about', adrift: 'adrift: her drive is out', broken: 'broken', taken: 'taken' }[s] ?? s;
    return { patrol: 'on patrol', attack: u.target ? `on ${u.target.name}` : 'hunting', strike: 'on a torpedo run', home: 'going home', adrift: 'adrift: pilot alive', guard: 'guarding the carrier' }[s] ?? s;
  }

  jumpLeft(u) {
    return u.jumpPoint ? u.obj.position.distanceTo(u.jumpPoint) : KILN.crucible.jumpAt;
  }

  info() {
    return { alert: this.alert, why: this.why, t: Math.round(this.time), units: this.units.map((u) => ({ id: u.id, kind: u.kind, state: u.state, hull: Math.round(u.hull), parts: Object.fromEntries(Object.entries(u.parts).map(([k, p]) => [k, Math.round(p.hp)])), crew: u.crew, lost: u.lost, at: u.state === 'racked' ? null : u.obj.position.toArray().map(Math.round), gas: Math.round(u.gas) })), log: this.log.slice(-12) };
  }

  // --- ours, as they see them ----------------------------------------------------------------------------------------

  /** Every ship of ours out there: `{ c, kind, p, v, real, carrier }`. */
  ours() {
    const out = [], G = this.G;
    out.push({ c: null, kind: 'carrier', name: 'the carrier', p: G.C.obj.position, v: G.body.vel, carrier: true });
    for (const g of G.fleet?.groups ?? [])
      for (const c of g.crafts) {
        if (c.state !== 'out' || c.lost) continue;
        const nose = c.real || !c.s ? new THREE.Vector3(0, 0, -1).applyQuaternion(c.mesh.getWorldQuaternion(_q2)) : c.s.nose;
        out.push({ c, ref: c, kind: c.kind, name: c.name ?? g.name, p: c.pos(new THREE.Vector3()), v: c.real ? G.fighter?.body?.vel ?? c.v : c.s?.v ?? c.v, nose, real: c.real });
      }
    return out;
  }

  nearest(p, list, pred = () => true) {
    let best = null, bd = Infinity;
    for (const o of list) {
      if (!pred(o)) continue;
      const d = o.p.distanceTo(p);
      if (d < bd) (bd = d), (best = o);
    }
    return best ? { o: best, d: bd } : null;
  }

  // --- the alert -----------------------------------------------------------------------------------------------------

  raise(why) {
    if (this.alert) return;
    this.alert = true;
    this.why = why;
    this.log.push({ t: Math.round(this.time), alert: why });
    this.G.say?.(`The Kiln have seen us: ${why}.`);
    this.G.C?.bus?.emit('kiln-alert', { why });
    for (const u of this.units) {
      if (u.kind === 'crucible' && u.state === 'moored') (u.state = 'castoff'), (u.t = 0);
      if (u.kind === 'cleaver' && (u.state === 'picket' || u.state === 'cutting')) u.state = 'attack';
      if (u.kind === 'spark' && u.state === 'patrol') u.state = 'attack';
    }
  }

  watch(dt) {
    if (this.alert || (this.seenT -= dt) > 0) return;
    this.seenT = 0.5;
    const ours = this.ours();
    for (const u of this.live()) {
      const n = this.nearest(u.obj.position, ours);
      if (n && n.d < KILN.seen) return this.raise(`${n.o.name} at ${km(n.d)} from the ${u.name}`);
    }
    const cr = this.units.find((u) => u.kind === 'crucible');
    if (cr && (this.drive?.frac ?? 0) > KILN.flareK && cr.obj.position.distanceTo(this.G.C.obj.position) < KILN.flare) this.raise('the carrier’s drive flare');
  }

  // --- the frame -----------------------------------------------------------------------------------------------------

  frame(dt) {
    if (dt <= 0 || !this.units.length) return;
    this.time += dt;
    this.watch(dt);
    const ours = this.ours();
    for (const u of this.units) {
      if (u.state === 'racked' || u.state === 'jumped' || u.state === 'destroyed' || u.state === 'gone') continue;
      u.t += dt;
      if (u.kind === 'crucible') this.crucibleFrame(u, dt, ours);
      else if (u.kind === 'cleaver') this.cleaverFrame(u, dt, ours);
      else if (u.kind === 'spark') this.sparkFrame(u, dt, ours);
      else this.clinkerFrame(u, dt, ours);
      u.obj.position.addScaledVector(u.body.vel, dt);
      u.obj.quaternion.setFromUnitVectors(FWD, u.nose);
    }
    // The cans turn whatever she is doing.
    for (const u of this.units) if (u.kind === 'crucible' && u.state !== 'broken') u.obj.userData.rotor.rotation.z += ((u.obj.userData.rpm * Math.PI * 2) / 60) * dt;
    this.slugsFrame(dt);
  }

  /** Turn `u.nose` toward `want` (unit) at no more than `rate` rad/s. */
  turn(u, want, rate, dt) {
    const ang = u.nose.angleTo(want);
    if (ang < 1e-5) return 0;
    const k = Math.min(1, (rate * dt) / ang);
    u.nose.applyQuaternion(_q.identity().slerp(_q2.setFromUnitVectors(u.nose, want), k)).normalize();
    return ang;
  }

  /** Her drive lit to `k` (0 to 1): the plume, and the heat a seeker sees (`heat`). */
  thrust(u, k) {
    u.burn = k;
    setThrust(u.obj, k);
  }

  /** How bright `u` is in the infrared (weapons/missiles.mjs `heatSources`; the layout's `weapons.heat`). */
  heat(u, H) {
    const big = u.kind === 'crucible' ? 3 : u.kind === 'cleaver' ? 1 : 0;
    if (!big) return H.fighter.base + H.fighter.drive * (u.burn ?? 0);
    return big * (H.raider.base + H.raider.drive * (u.burn ?? 0));
  }

  /** Change `u`'s velocity toward `want` (world) by at most `acc` m/s² this step; the plume lights to match. */
  steer(u, want, acc, dt) {
    const dv = _a.subVectors(want, u.body.vel), l = dv.length(), max = acc * dt;
    if (l > max) dv.multiplyScalar(max / l);
    u.body.vel.add(dv);
    this.thrust(u, clamp(l / Math.max(1e-6, acc * 2), 0, 1));
    return l;
  }

  /** Toward velocity `want` (world) the only way her drive can: along her nose, which turns (at `rate` rad/s) toward
   *  `noseTo` (unit; null: the way the change she needs points, once it is more than her jets' work), the main drive
   *  (`acc` m/s²) lit only while that change is ahead of the nose, her jets (`jets` m/s²) doing the rest. (Not
   *  `drive`: that is the carrier's drive, `this.drive`.) */
  push(u, want, acc, jets, noseTo, rate, dt) {
    const dv = _a.subVectors(want, u.body.vel), need = dv.length();
    const to = noseTo ?? (need > jets * 3 ? _b.copy(dv).multiplyScalar(1 / need) : null);
    const off = to ? this.turn(u, to, rate, dt) : 0;
    const along = dv.dot(u.nose);
    let k = 0;
    if (along > 0 && off < 0.3) {
      const a = Math.min(acc, along / dt);
      u.body.vel.addScaledVector(u.nose, a * dt);
      dv.addScaledVector(u.nose, -a * dt);
      k = a / acc;
    }
    u.body.vel.add(dv.clampLength(0, jets * dt));
    this.thrust(u, k);
    return off;
  }

  crucibleFrame(u, dt, ours) {
    const K = KILN.crucible;
    if (u.state === 'castoff' && u.t > K.castOff && u.parts.drive.hp > 0) {
      u.state = 'run';
      u.jumpPoint = u.obj.position.clone().addScaledVector(u.nose, K.jumpAt);
      this.G.say?.(`The ${u.name} has cast off and is burning for her jump point.`);
      this.log.push({ t: Math.round(this.time), run: u.id });
    }
    // Her drive out before she has run (moored once they are alert, or casting off) leaves her adrift as surely.
    if ((u.state === 'castoff' || (u.state === 'moored' && this.alert)) && u.parts.drive.hp <= 0) u.state = 'run';
    if (u.state === 'run') {
      if (u.parts.drive.hp <= 0) (u.state = 'adrift'), this.thrust(u, 0), this.G.say?.(`The ${u.name}'s drive is out. She's adrift.`), this.G.C?.bus?.emit('kiln-adrift', { id: u.id });
      else {
        const k = u.parts.drive.hp / u.parts.drive.max;
        u.body.vel.addScaledVector(u.nose, K.accel * (0.4 + 0.6 * k) * dt);
        this.thrust(u, 0.6 + 0.4 * k);
        if (this.jumpLeft(u) < 200 || _a.subVectors(u.obj.position, u.jumpPoint).dot(u.nose) > 0) this.jumped(u);
      }
    } else this.thrust(u, 0);
    if (u.state === 'broken' || u.state === 'taken') return;
    // The racks, once they are alert.
    if (this.alert && (this.launchT -= dt) <= 0) {
      const r = u.racks.find((r) => r.craft && !r.refuelT && u.parts[r.side].hp > 0);
      if (r) (this.launch(u, r), (this.launchT = KILN.launchEvery));
    }
    for (const r of u.racks) if (r.refuelT > 0 && (r.refuelT -= dt) <= 0) r.refuelT = 0;
    // Her guns: the turrets at the nearest ship of ours in reach, the close-in guns at craft. Boarded (`boarded`, set by
    // the mission when the Shrike's collar or a cutter is through), her gunners are fighting for their decks instead.
    if (this.alert && !u.boarded) {
      if ((u.gunT -= dt) <= 0) {
        u.gunT = K.gun.every;
        const up = ['turret-d', 'turret-v'].filter((k) => u.parts[k].hp > 0).length;
        // Both turrets are on her bow: they bear on what is forward of `K.gun.arc` (the cosine off her nose), not aft.
        const n = this.nearest(u.obj.position, ours, (o) => o.p.distanceTo(u.obj.position) < K.gun.range && _a.subVectors(o.p, u.obj.position).normalize().dot(u.nose) > K.gun.arc);
        if (up && n) this.shoot(u, n.o, n.d, { ...K.gun, rate: K.gun.rate * up }, n.o.kind === 'fighter' ? 0.35 : n.o.kind === 'frigate' ? 0.5 : 1);
        u.aimAt = up && n ? n.o.p : null;
      }
      this.G.skirmish?.aim(u.obj, u.aimAt ?? null, dt); // her turrets train on what they shoot at
      this.pdc(u, dt, ours, K.pdc);
    }
  }

  jumped(u) {
    u.state = 'jumped';
    u.obj.visible = false;
    this.G.say?.(`The ${u.name} has jumped. She's gone.`);
    this.log.push({ t: Math.round(this.time), jumped: u.id });
    this.G.C?.bus?.emit('kiln-jumped', { id: u.id });
  }

  /** Off rack `r` of carrier `u`: the craft let go below her, with her velocity and a push away. */
  launch(u, r) {
    const craft = r.craft, kind = r.kind;
    u.obj.updateMatrixWorld(true);
    const p = craft.getWorldPosition(new THREE.Vector3());
    craft.removeFromParent();
    craft.position.copy(p);
    this.scene.add(craft);
    let c = this.units.find((x) => x.obj === craft);
    if (!c) {
      c = this.unit(kind, `${u.id}-${kind}-${r.i + 1}`, `${NAMES[kind]} ${this.units.filter((x) => x.kind === kind).length + 1}`, craft, 'attack');
      this.units.push(c);
    }
    c.state = kind === 'clinker' ? 'strike' : 'attack';
    c.mother = u;
    c.station = p.clone();
    c.slot = null;
    c.t = 0;
    c.nose.copy(u.nose);
    c.body.vel.copy(u.body.vel).addScaledVector(_a.set(0, -1, 0).applyQuaternion(u.obj.quaternion), 15);
    r.craft = null;
    this.log.push({ t: Math.round(this.time), launch: c.id });
  }

  /** A craft home on a free slot of its mother's racks. */
  dock(c) {
    const u = c.mother, r = u?.racks.find((r) => !r.craft && u.parts[r.side].hp > 0);
    if (!r) return false;
    c.obj.removeFromParent();
    c.obj.position.set(0, 0, 0);
    c.obj.quaternion.identity();
    r.slot.add(c.obj);
    r.craft = c.obj;
    r.kind = c.kind;
    r.refuelT = c.kind === 'clinker' ? KILN.clinker.rearm : KILN.spark.refuel;
    c.state = 'racked';
    c.gas = c.K.gas;
    c.torps = c.kind === 'clinker' ? 2 : 0;
    c.body.vel.set(0, 0, 0);
    this.thrust(c, 0);
    return true;
  }

  cleaverFrame(u, dt, ours) {
    const K = KILN.cleaver;
    if (u.state === 'broken' || u.state === 'taken') return this.thrust(u, 0);
    const drive = u.parts.drive.hp > 0;
    if (!drive && u.state !== 'adrift') ((u.state = 'adrift'), this.G.say?.(`${u.name} is dead in space.`), this.G.C?.bus?.emit('kiln-adrift', { id: u.id }));
    if (u.state === 'picket' || u.state === 'cutting') {
      this.steer(u, _b.copy(u.station).sub(u.obj.position).multiplyScalar(0.05), K.jets, dt); // hold station
      this.thrust(u, 0);
    } else if (u.state === 'attack') {
      // The nearest ship of ours (not a fighter, if there is one in reach of her gun: she cannot hit them).
      if (!u.target || (u.t > 5 && ((u.t = 0), true))) {
        const big = this.nearest(u.obj.position, ours, (o) => o.kind !== 'fighter' && o.p.distanceTo(u.obj.position) < 40000);
        u.target = big?.o ?? this.nearest(u.obj.position, ours)?.o ?? null;
      }
      const T = u.target;
      if (T) {
        const r = _b.subVectors(T.p, u.obj.position), d = r.length(), dir = _c.copy(r).multiplyScalar(1 / Math.max(d, 1)).clone();
        // Close to her standoff, at the speed her drive can stop from. In her gun's reach the nose stays on (her mass
        // driver fires only along it), so her drive can only close: to back off she has her jets, which are slow.
        const want = _d.copy(T.v).addScaledVector(dir, clamp((d - K.stand) * 0.02, -60, 120));
        this.push(u, want, K.accel, K.jets, d < K.gun.range * 1.15 ? dir : null, K.turn, dt);
        const off = u.nose.angleTo(dir);
        // The mass driver: only along her nose.
        if (u.parts.gun.hp > 0 && (u.gunT -= dt) <= 0 && off < K.gun.cone && d < K.gun.range) {
          u.gunT = K.gun.every;
          this.spinal(u, T, d);
        }
      }
    } else this.thrust(u, 0);
    if (this.alert && !u.boarded) this.pdc(u, dt, ours, K.pdc);
  }

  /** A Cleaver's slug: seen flying, its hit worked out now, put on her target when it gets there. */
  spinal(u, T, d) {
    const K = KILN.cleaver.gun;
    const muzzle = _a.set(0, 0, -38).applyQuaternion(u.obj.quaternion).add(u.obj.position).clone();
    const t = d / K.speed;
    const chance = (T.kind === 'fighter' ? K.small : K.base) * (1 - (0.4 * d) / K.range);
    const hit = this.rand() < chance;
    const aim = _b.copy(T.p).addScaledVector(T.v, t);
    if (!hit) aim.add(_c.set(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(240));
    const v = aim.sub(muzzle).multiplyScalar(1 / t).clone();
    const mesh = new THREE.Mesh(SLUG_GEO, SLUG_MAT);
    mesh.position.copy(muzzle);
    mesh.quaternion.setFromUnitVectors(FWD, v.clone().normalize());
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.slugs.push({ mesh, v, t, hit: hit ? () => this.damageOurs(T, K.dmg, u) : null });
    this.G.guns?.flash?.(muzzle, 12, '#ffc070', 0.3);
    u.body.vel.addScaledVector(u.nose, -0.15); // her recoil
  }

  slugsFrame(dt) {
    for (const s of this.slugs) {
      s.mesh.position.addScaledVector(s.v, dt);
      if ((s.t -= dt) <= 0) {
        if (s.hit) s.hit(), this.G.skirmish ? this.G.skirmish.hit(s.mesh.position, { size: 6 }) : this.G.guns?.flash?.(s.mesh.position, 20, '#ffb050', 0.4);
        s.mesh.removeFromParent();
        s.done = true;
      }
    }
    this.slugs = this.slugs.filter((s) => !s.done);
  }

  /** Close-in guns at the nearest craft of ours inside `K.range`. */
  pdc(u, dt, ours, K) {
    if ((u.pdcT -= dt) > 0) return;
    u.pdcT = K.every;
    const n = this.nearest(u.obj.position, ours, (o) => !o.carrier && o.kind === 'fighter' && o.p.distanceTo(u.obj.position) < K.range);
    if (n) this.shoot(u, n.o, n.d, K, 1, null, 'pdc');
  }

  /** A burst from `u` at ours `o`, `d` away: hits rolled and put on her. */
  shoot(u, o, d, gun, k = 1, crossing = null, kind = null) {
    const chance = crossing == null ? gun.base * (1 - d / gun.range) * k : hitChance(gun.base, d, gun.range, crossing) * k;
    const n = Math.max(1, Math.round(gun.rate ?? 1));
    let hits = 0;
    for (let i = 0; i < n; i++) if (this.rand() < chance) hits++;
    const big = u.kind === 'crucible' && kind !== 'pdc';
    this.G.skirmish?.shot({ from: u.kind === 'spark' ? _c.copy(u.obj.position).addScaledVector(u.nose, 4) : u.obj.position, to: o.p, vFrom: u.body.vel, vTo: o.v, kind: kind ?? (big ? 'turret' : 'cannon'), n, hit: hits, side: 'theirs', mesh: big ? u.obj : null, scale: big ? 1.8 : 0.6 });
    if (hits) this.damageOurs(o, hits * gun.dmg, u);
  }

  /** Damage on one of ours: the carrier through her integrity, the fighter you fly through her parts, a cheap craft's
   *  hull. */
  damageOurs(o, dmg, by) {
    const G = this.G;
    if (o.carrier) {
      const rel = _a.subVectors(by.obj.position, G.C.obj.position);
      G.C.obj.updateMatrixWorld(true);
      const local = rel.applyQuaternion(_q.copy(G.C.obj.quaternion).invert());
      const from = Math.abs(local.y) > Math.abs(local.x) ? (local.y > 0 ? 'above' : 'below') : local.x > 0 ? 'starboard' : 'port';
      this.ship?.hit?.({ from, damage: Math.min(100, dmg) });
      return;
    }
    if (o.real) return G.guns?.fighterHit?.(o.p.clone(), dmg, false, _b.subVectors(o.p, by.obj.position).normalize().clone());
    const c = o.c;
    if (!c || c.state === 'lost') return;
    // A frigate is armoured (the Shrike and the Heron: plate made to go up against a hull): she takes `frigate` of it.
    c.hull -= dmg * (c.kind === 'frigate' ? KILN.armour.frigate : 1);
    if (c.hull <= 0) G.fleet?.lose(c);
  }

  sparkFrame(u, dt, ours) {
    const K = KILN.spark;
    if (u.state === 'adrift') return this.thrust(u, 0);
    if (u.state === 'patrol' || u.state === 'guard') {
      // A loop round her carrier (or where she started) at cruise: wide on patrol, close on guard. Neither spends gas
      // to speak of. On guard she goes for anything of ours that comes inside her leash.
      const c = this.homeOf(u), R = u.state === 'guard' ? K.guard : 8000;
      u.patrolA += dt * (150 / R);
      const want = _b.set(Math.cos(u.patrolA) * R, 0, Math.sin(u.patrolA) * R).add(c).sub(u.obj.position).multiplyScalar(0.02).clampLength(0, 150);
      if (u.mother) want.add(u.mother.body.vel);
      const vr = _c.copy(u.body.vel).sub(u.mother?.body.vel ?? _d.set(0, 0, 0));
      this.push(u, want, K.accel * 0.3, K.jets, vr.lengthSq() > 1 ? vr.normalize().clone() : null, 2, dt);
      if (u.state === 'guard' && u.t > 2) ((u.t = 0), (u.target = this.prey(u, ours)) && (u.state = 'attack'));
      return;
    }
    // Gas: burned while it fights; at bingo, home.
    u.gas = Math.max(0, u.gas - K.burn * dt);
    if (u.state === 'attack' && u.gas < K.gas * K.bingo && u.mother && u.mother.state !== 'broken' && u.mother.state !== 'jumped') u.state = 'home';
    if (u.gas <= 0 && u.state !== 'home') return ((u.state = 'adrift'), this.thrust(u, 0));
    if (u.state === 'home') {
      const m = u.mother;
      if (!m || m.state === 'jumped' || m.state === 'broken') return ((u.state = 'adrift'), this.thrust(u, 0));
      const r = _b.subVectors(m.obj.position, u.obj.position).add(_c.set(0, -14, 40).applyQuaternion(m.obj.quaternion)), d = r.length();
      const want = _d.copy(m.body.vel).addScaledVector(r.normalize(), Math.min(K.speed, d * 0.05 + 2));
      this.push(u, want, K.accel * 0.5, K.jets, null, 2, dt);
      if (d < 60 && !this.dock(u)) u.state = 'guard';
      return;
    }
    // Attack: the nearest of ours inside her leash, fighters first; with none, back to guard her carrier.
    // Looked at again every 4 s, but she keeps the one she is on unless another is much nearer: a fighter that
    // swaps her target at every look never finishes a pass on any of them.
    if (!u.target || u.t > 4) {
      u.t = 0;
      const n = this.prey(u, ours), had = u.target && ours.find((o) => o.ref === u.target.ref && o.p.distanceTo(this.homeOf(u)) < KILN.spark.leash);
      u.target = !had || !n || n.ref === had.ref || n.p.distanceTo(u.obj.position) < 0.6 * had.p.distanceTo(u.obj.position) ? n : had;
    }
    const T = u.target;
    if (!T) return void (u.state = 'guard');
    // Our fighters' own fight (tactics.mjs): her drive along her nose, her guns where her nose is. Against the carrier
    // she makes gun runs on her as on anything else.
    const st = (u.st ??= { p: new THREE.Vector3(), v: u.body.vel, nose: u.nose, w: 0, ph: 'plan' });
    st.p.copy(u.obj.position); // the fight steps her place too; this file moves her itself, after
    const S = (this.sparkS ??= { aMain: K.accel, thr: 1, alpha: K.alpha, slack: 0.4, aJets: K.jets, vMax: 450, vJets: 30, hop: 200, tauP: 2, tol: 25 });
    const threats = ours.filter((o) => o.kind === 'fighter' && o.nose).map((o) => ({ p: o.p, v: o.v, nose: o.nose, ref: o.ref }));
    const f = dogfight(st, S, K.gun, T, threats, dt, this.rand);
    if (f.retarget) u.target = ours.find((o) => o.ref === f.retarget) ?? u.target;
    this.thrust(u, f.mode === 'break' ? 1 : 0.5);
    if ((u.gunT -= dt) <= 0 && f.onTarget) {
      u.gunT = K.gun.every;
      const rv = _a.copy(T.v).sub(u.body.vel), rh = _b.copy(T.p).sub(u.obj.position).normalize();
      this.shoot(u, T, f.d, K.gun, T.carrier ? 1.4 : 1, rv.addScaledVector(rh, -rv.dot(rh)).length());
    }
  }

  /** Where a Spark keeps to: her carrier, else her station. */
  homeOf(u) {
    return (u.mother ?? this.units.find((x) => x.kind === 'crucible' && x.state !== 'jumped'))?.obj.position ?? u.station;
  }

  /** What a Spark goes for: the nearest of ours within `leash` of her home, fighters first. */
  prey(u, ours) {
    const h = this.homeOf(u), L = KILN.spark.leash, near = (o) => o.p.distanceTo(h) < L;
    return this.nearest(u.obj.position, ours, (o) => near(o) && o.kind === 'fighter')?.o ?? this.nearest(u.obj.position, ours, near)?.o ?? null;
  }

  clinkerFrame(u, dt, ours) {
    const K = KILN.clinker;
    if (u.state === 'adrift') return this.thrust(u, 0);
    u.gas = Math.max(0, u.gas - K.burn * dt);
    const G = this.G;
    if (u.state === 'strike') {
      const T = ours[0]; // the carrier
      const r = _b.subVectors(T.p, u.obj.position), d = r.length(), dir = _c.copy(r).multiplyScalar(1 / Math.max(1, d));
      this.push(u, _d.copy(T.v).addScaledVector(dir, K.speed), K.accel, K.jets, null, 1, dt);
      if (d < K.release && u.torps > 0) {
        // Both slag torpedoes, the weapons' own, at a point in her.
        for (let i = 0; i < u.torps; i++) {
          const p = u.obj.position.clone().add(_a.set(i ? 1.1 : -1.1, -2, 0).applyQuaternion(u.obj.quaternion));
          const b = this.ship?.pick?.()?.b; // a compartment of hers, as the raider's torpedoes pick one
          const aim = b ? new THREE.Vector3((b.x[0] + b.x[1]) / 2, (b.y[0] + b.y[1]) / 2, (b.z[0] + b.z[1]) / 2) : new THREE.Vector3(0, 0, (this.rand() - 0.5) * 200);
          G.guns?.torpedo?.(p, u.body.vel.clone().addScaledVector(dir, 20), 'theirs', aim);
          const t = u.obj.userData.torps?.[i];
          if (t) t.visible = false;
        }
        u.torps = 0;
        G.say?.(`${u.name}: torpedoes in the water.`);
        u.state = 'home';
      }
      if (u.gas <= 0) u.state = 'adrift';
      return;
    }
    if (u.state === 'home') {
      const m = u.mother;
      if (!m || m.state === 'jumped' || m.state === 'broken') return ((u.state = 'adrift'), this.thrust(u, 0));
      const r = _b.subVectors(m.obj.position, u.obj.position).add(_c.set(0, -14, 40).applyQuaternion(m.obj.quaternion)), d = r.length();
      this.push(u, _d.copy(m.body.vel).addScaledVector(r.normalize(), Math.min(K.speed, d * 0.05 + 2)), K.accel * 0.5, K.jets, null, 1, dt);
      if (d < 60) {
        for (const t of u.obj.userData.torps ?? []) t.visible = true;
        if (!this.dock(u)) u.state = 'adrift';
      }
    }
  }

  // --- hits ----------------------------------------------------------------------------------------------------------

  /** A hit on `u`: `dmg` from a round (fleet.mjs `fight`, `guns.foeHit`). `at` the world point if known, `from` where
   *  it came from, `part` to put it on a part, `you` your own round. */
  hit(u, dmg, { at = null, from = null, part = null, you = false } = {}) {
    if (!u || u.state === 'destroyed' || u.state === 'jumped') return;
    if (you) u.byYou++;
    this.raise(`a hit on the ${u.name}`);
    // A Cleaver's nose armour: a round from within `armourCone` of her bow.
    const src = from ?? at;
    if (u.kind === 'cleaver' && src && !part) {
      const dir = _a.subVectors(src, u.obj.position).normalize();
      if (dir.dot(u.nose) > Math.cos(KILN.cleaver.armourCone)) dmg *= KILN.cleaver.armour;
    }
    part ??= this.pickPart(u, at);
    this.harm(u, part, dmg);
  }

  /** The part a round lands on: the one nearest `at` when it is given, else by share. */
  pickPart(u, at) {
    const aims = u.obj.userData.aims;
    if (at && aims) {
      const local = u.obj.worldToLocal(_a.copy(at));
      let best = null, bd = Infinity;
      for (const [k, p] of Object.entries(aims)) {
        if (!u.parts[k]) continue;
        const d = _b.fromArray(p).distanceTo(local);
        if (d < bd) (bd = d), (best = k);
      }
      if (best) return best;
    }
    const ks = Object.keys(u.parts), total = ks.reduce((s, k) => s + u.parts[k].max, 0);
    let r = this.rand() * total;
    for (const k of ks) if ((r -= u.parts[k].max) <= 0) return k;
    return ks[ks.length - 1];
  }

  /** One torpedo (a Mattock) on part `part` of `u` (the Skua's lock). Each part takes its `torps` to wreck. */
  torpedoHit(u, part, { you = false } = {}) {
    if (!u?.parts[part]) part = this.pickPart(u, null);
    const P = u.parts[part];
    P.torpsTaken++;
    u.torpHits++;
    this.raise(`a torpedo in the ${u.name}`);
    if (you) u.byYou++;
    this.harm(u, part, P.max / P.torps + 1);
    if (u.kind === 'cleaver' && u.torpHits >= CLEAVER_DISABLE) for (const k of ['drive', 'gun']) this.harm(u, k, u.parts[k].hp);
    this.G.guns?.flash?.(this.aimWorld(u, part, new THREE.Vector3()), u.kind === 'crucible' ? 40 : 25, '#ffb050', 0.6);
  }

  /** `u` as a ship the Skua's Mattocks can lock (weapons/mattocks.mjs `aimTargets`): her parts as aim points, each
   *  `torps` hits to put out. The warhead's hit goes through `torpedoHit`, so her parts, crew and states are this
   *  file's as for any torpedo; the aims' own count only draws the sight. */
  aimTarget(u) {
    const at = u.obj.userData.aims ?? {}, big = u.kind === 'crucible';
    const points = Object.entries(u.parts).filter(([k]) => at[k]).map(([k, P]) => {
      const [name, short, does] = AIM_NAMES[k] ?? [k, k.toUpperCase(), 'hull'];
      return { id: k, name, short, does, at: at[k], r: big ? 9 : 4, hits: P.torps };
    });
    const live = () => !['destroyed', 'jumped', 'gone', 'broken', 'taken', 'racked'].includes(u.state);
    return {
      key: u.id, name: u.name, obj: u.obj, aims: new Aims({ disable: 2, points }), size: Math.max(...u.K.size), kilnUnit: u,
      vel: (o) => o.copy(u.body.vel), live,
      hit: () => {}, // the hull's share is in `torpedoHit`
      out: (part, res, at, you) => this.torpedoHit(u, part?.id ?? null, { you: !!you })
    };
  }

  /** Part `k` of `u` wrecked, however (a Mattock, guns, a slug): her aim point out too, so a strike on it is over
   *  (fleet.mjs `strikeFire` reads the aim points) and the sight shows it out. */
  aimOut(u, k) {
    const a = u.aim?.aims.by[k];
    if (a && !a.out) (a.out = true), (a.got = Math.max(a.got, a.hits ?? 1));
  }

  /** Where part `k` of `u` is in the world. */
  aimWorld(u, k, out) {
    const a = u.obj.userData.aims?.[k];
    return a ? u.obj.localToWorld(out.fromArray(a)) : out.copy(u.obj.position);
  }

  harm(u, part, dmg) {
    const P = u.parts[part];
    if (!P || dmg <= 0) return;
    const was = P.hp;
    P.hp = Math.max(0, P.hp - dmg);
    const took = was - P.hp;
    u.hull = Object.values(u.parts).reduce((s, p) => s + p.hp, 0);
    if (P.hp <= 0) this.aimOut(u, part);
    // Her people: hits where they live kill some, the hands first (there are more of them, and nowhere to go).
    if (P.does === 'crew' && took > 0) {
      u.toll = (u.toll ?? 0) + (took / P.max) * (u.crew.hands + u.crew.wardens) * 0.25; // a share of them, carried over
      const n = Math.floor(u.toll);
      u.toll -= n;
      for (let i = 0; i < n; i++) {
        const who = u.crew.hands > 0 && this.rand() < u.crew.hands / (u.crew.hands + u.crew.wardens) ? 'hands' : 'wardens';
        if (u.crew[who] > 0) (u.crew[who]--, u.lost[who]++);
      }
    }
    if (was > 0 && P.hp <= 0) this.wrecked(u, part);
    // A small craft dies at nothing left; hurt under a third, it may be left drifting with its pilot alive.
    if (u.kind === 'spark' || u.kind === 'clinker') {
      if (u.hull <= 0) return this.destroyed(u);
      if (u.hull < u.K.hull / 3 && u.state !== 'adrift' && this.rand() < 0.25) {
        u.state = 'adrift';
        this.thrust(u, 0);
        this.G.say?.(`${u.name} is drifting, her pilot alive.`);
      }
    }
  }

  wrecked(u, part) {
    const P = u.parts[part];
    this.log.push({ t: Math.round(this.time), wrecked: `${u.id}:${part}` });
    this.G.C?.bus?.emit('kiln-part', { id: u.id, part });
    if (P.does === 'rack') for (const r of u.racks ?? []) if (r.side === part && r.craft) (r.craft.removeFromParent(), (r.craft = null));
    if (P.does === 'keel') {
      if (u.kind === 'spark' || u.kind === 'clinker') return;
      u.state = 'broken';
      this.thrust(u, 0);
      this.G.say?.(`The ${u.name} has broken up. She's no prize now.`);
      this.G.C?.bus?.emit('kiln-broken', { id: u.id });
    }
    if (P.does === 'drive') this.G.say?.(`${u.name}: drive out.`);
  }

  destroyed(u, { quiet = false } = {}) {
    u.state = 'destroyed';
    u.obj.removeFromParent();
    const size = u.kind === 'crucible' ? 90 : u.kind === 'cleaver' ? 40 : 18;
    if (this.G.skirmish) this.G.skirmish.boom(u.obj.position, { size, v: u.body.vel, kind: u.kind === 'crucible' ? 'big' : u.kind === 'cleaver' ? 'ship' : 'craft' });
    else this.G.guns?.flash?.(u.obj.position, size, '#ffb050', 1);
    this.log.push({ t: Math.round(this.time), destroyed: u.id });
    if (!quiet) this.G.say?.(`Splash one ${NAMES[u.kind]}.`);
  }

  // --- across a crossing -----------------------------------------------------------------------------------------------

  /** The Kiln's ships for a carried ship's page (ram.mjs: shown and moving there, and the ones adrift breached by
   *  hand), in `frame` (the carrier's): { id, thing (the mission's, via `thingOf`), kind, name, state, p, q, v, a,
   *  wardens }. `v` her velocity against the carrier and `a` her drive's push, both in that frame, so she goes on as
   *  she was going (play-test, 30 November 2026: taking the Shrike's helm, the Ember Wife running alongside on the map
   *  was missing from her page, or stood still while you flew on at her speed). */
  near(frame, thingOf = () => null, vel = null) {
    frame.updateMatrixWorld(true);
    const qi = frame.getWorldQuaternion(new THREE.Quaternion()).invert();
    const r2 = (x) => Math.round(x * 100) / 100;
    return this.live().filter((u) => u.state !== 'broken').map((u) => {
      const v = u.body.vel.clone().sub(vel ?? _d.set(0, 0, 0)).applyQuaternion(qi);
      const a = u.state === 'run' || u.state === 'castoff' ? u.nose.clone().multiplyScalar(u.K.accel ?? 0).applyQuaternion(qi) : new THREE.Vector3();
      return {
        id: u.id, thing: thingOf(u.id)?.id ?? null, kind: u.kind, name: thingOf(u.id)?.name ?? u.name, state: u.state,
        p: frame.worldToLocal(u.obj.getWorldPosition(new THREE.Vector3())).toArray().map(r2),
        q: qi.clone().multiply(u.obj.getWorldQuaternion(new THREE.Quaternion())).toArray(), v: v.toArray().map(r2), a: a.toArray().map(r2),
        wardens: Math.max(0, (u.crew?.wardens ?? 0))
      };
    });
  }

  /** What to keep in the voyage's fleet note (fleet.mjs `save`), world metres. */
  save() {
    if (!this.units.length) return null;
    return {
      alert: this.alert, why: this.why, time: this.time, home: this.home?.toArray() ?? null,
      units: this.units.map((u) => ({
        kind: u.kind, id: u.id, name: u.name, state: u.state, t: u.t, at: u.obj.position.toArray(), nose: u.nose.toArray(), vel: u.body.vel.toArray(),
        parts: Object.fromEntries(Object.entries(u.parts).map(([k, p]) => [k, [p.hp, p.torpsTaken]])), crew: u.crew, lost: u.lost, gas: u.gas, torps: u.torps, torpHits: u.torpHits, boarded: !!u.boarded,
        jumpPoint: u.jumpPoint?.toArray() ?? null, station: u.station?.toArray() ?? null, mother: u.mother?.id ?? null,
        racks: u.racks?.map((r) => (r.craft ? { kind: r.kind, unit: this.units.find((x) => x.obj === r.craft)?.id ?? null, refuelT: r.refuelT } : null)) ?? null
      }))
    };
  }

  load(s) {
    if (!s?.units?.length) return;
    this.clear();
    this.home = s.home ? new THREE.Vector3(...s.home) : null;
    // Carriers first (their racks), then the rest.
    const order = [...s.units.filter((u) => u.kind === 'crucible'), ...s.units.filter((u) => u.kind !== 'crucible')];
    for (const d of order) {
      if (d.state === 'racked') continue; // a racked craft is rebuilt on its slot by its carrier
      const racks = d.racks?.map((r) => r?.kind ?? null);
      const u = this.add({ kind: d.kind, id: d.id, name: d.name, at: d.at, nose: d.nose, state: d.state, vel: d.vel, racks });
      Object.assign(u, { t: d.t, crew: d.crew, lost: d.lost, gas: d.gas, torps: d.torps, torpHits: d.torpHits, boarded: !!d.boarded });
      for (const [k, [hp, n]] of Object.entries(d.parts)) if (u.parts[k]) (u.parts[k].hp = hp), (u.parts[k].torpsTaken = n), hp <= 0 && this.aimOut(u, k);
      u.hull = Object.values(u.parts).reduce((a, p) => a + p.hp, 0);
      if (d.jumpPoint) u.jumpPoint = new THREE.Vector3(...d.jumpPoint);
      if (d.station) u.station = new THREE.Vector3(...d.station);
      if (d.racks) d.racks.forEach((r, i) => r && u.racks[i] && (u.racks[i].refuelT = r.refuelT ?? 0));
      if (u.state === 'jumped' || u.state === 'destroyed') u.obj.visible = false;
    }
    for (const d of order) if (d.mother) { const u = this.units.find((x) => x.id === d.id), m = this.units.find((x) => x.id === d.mother); if (u && m) u.mother = m; }
    this.alert = s.alert;
    this.why = s.why;
    this.time = s.time ?? 0;
  }
}

const SLUG_GEO = new THREE.CylinderGeometry(0.5, 0.5, 30, 5).rotateX(Math.PI / 2);
const SLUG_MAT = new THREE.MeshBasicMaterial({ color: '#ffd090', toneMapped: false });
const km = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
