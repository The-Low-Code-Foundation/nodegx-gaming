// The boarding fight (design/COMMAND.md phase 9), on the prize's own page (`carrier.html?ship=<prize>&host=<the cutter>
// &docked=1&board=<thing id>`): inside a hull that is not yours, weightless, with a rifle. Lifted from the first game's
// src/controllers/board.mjs (its defenders' sight and hunt, your rifle, the party, hold E to seize: that file is left
// as it was) and taught to fight where nothing has weight.
//
// - **Her crew, the defenders**: her stations marked `hostile` (tools/raider.mjs), the crew NoRoutine put at them
//   (watch.mjs, crew.mjs `boardCrew`), off the roster (roster.mjs). Unaware until they see one of you (a cone ahead,
//   or close by) or hear a shot within `FIGHT.foe.hear`; then, after a beat (longer to get out of a couch's straps),
//   they go room by room toward you, door to door (floating.mjs's push, glide and catch: a doorway is their cover), and
//   shoot from a hold when they see one of you. Nobody shoots while gliding: a push is a commitment, and a body crossing
//   a doorway in a glide is the shot to take.
// - **The party**: the cutter's crew who stand a post (prize.mjs `partyOf`), suited, each with a rifle, come across
//   into her airlock. They are on the roster (`entries`) as `officer:<id>`, as aboard the cutter, so possession works
//   on them mid-fight (Tab, the ship view: go into another; let go and they fight on by themselves). Not in them, they
//   follow the one you are in a stroke behind, or, if you are in none, go for the nearest of her crew; they shoot
//   what they see from a hold. You start in the commander (or whoever `?possess=` names). Down while you are in them,
//   you go into the next one standing.
// - **Your rifle, weightless** (`shoot`): drawn in front of you (people.mjs `rifle`); the mouse button fires. Holding
//   a hold (weightless.mjs `Floater.held`) you are a steady platform; adrift, your aim wanders (`FIGHT.you.drift` times
//   the spread) and each shot's recoil pushes you back `FIGHT.you.recoil` m/s along your look.
// - **Seizing her**: with all her crew down, hold E at her helm for `FIGHT.seize` s. Then 1 claims her (a prize crew
//   from the carrier: done when you are back aboard her) or 2 scuttles her (charges: the cutter casts off and she blows,
//   docking.mjs). E at her airlock's outer door goes back aboard the cutter.
// - **Repelled**: every boarder down. The cutter's crew haul them back across the collar (her page, still docked).
//
// Line of sight and hits are worked in the deck's plane from the layout, not by rays through meshes: a line is clear
// while every point along it lies in a walkable room or a doorway (`clear`), and a body is a ball about its middle.
// The fight's state goes into the voyage (`voyage.prize.fight`, in prize.mjs `CheapBoarding`'s shape), so the
// carrier's page goes on from where it stands. It rolls its own dice (`rand`), never the page's.

import * as THREE from 'three';
import { PRIZE, partyOf, dockPose, marinesOf } from '../core/prize.mjs';
import { setPrize, goAboard, loadVoyage } from '../core/voyage.mjs';
import { placeCrew } from './crew.mjs';
import { rifle } from '../people.mjs';
import { fetchJson } from '../core/ship.mjs';

/** The numbers. hp: a boarder takes 13 of her crew's hits, one of hers 3 of yours (2 of a boarder's at 30). */
export const FIGHT = {
  you: { every: 0.16, damage: 25, spread: 0.012, drift: 3, recoil: 0.035, flash: 0.06 },
  party: { hp: 100, every: 0.55, damage: 22, spread: 0.07, sight: 30 },
  foe: { hp: 60, every: 0.9, damage: 8, spread: 0.06, sight: 40, cone: 0.35, close: 4, hear: 14, wake: 0.8, unstrap: 1.8 },
  body: 0.45, // m: a body's ball about its middle
  mid: 1.05, // m over the deck: a floating body's middle (crew.mjs `HC` and the float's lift)
  head: 1.55, // m over the deck: where a body looks from
  seize: 2,
  stack: 4, // a party bigger than this comes through the collar this many at a time, the rest as those ahead go down
  look: 0.2, // s between a body's looks round
  save: 2 // s between saves to the voyage
};

/** A Kiln ship's Wardens (design/HOT-WORK.md): armoured, drilled, on their own ship. They take seven of a marine's
 *  hits and hit harder and more often than a raider's crew. */
export const WARDEN = { hp: 150, damage: 12, every: 0.75, spread: 0.05, wake: 0.5 };

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion();
const TRACER = new THREE.BoxGeometry(0.03, 0.03, 1);
const UP = new THREE.Vector3(0, 1, 0);
/** Seeded dice (mulberry32), one set per body in the fight. */
const dice = (a) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Distance from point `p` to the segment `a`→`b` (all Vector3), and how far along it. */
function segDist(p, a, b) {
  const ab = _c.subVectors(b, a), t = Math.max(0, Math.min(1, _a.subVectors(p, a).dot(ab) / Math.max(1e-9, ab.lengthSq())));
  return { d: _b.copy(a).addScaledVector(ab, t).distanceTo(p), t };
}

export class Boarding {
  /** `G` the game in hand (main.mjs); `C`, `L` her (the prize); `H` the cutter docked to her, built; `scene`, `camera`;
   *  `rec` the voyage's prize; `say(text, secs)`. */
  constructor(G, { C, L, H, hostId, scene, camera, rec, say, home, from }) {
    Object.assign(this, { G, C, L, H, hostId, scene, camera, rec, say, home, from });
    this.name = rec?.name ?? L.name ?? 'the prize';
    this.the = /^the /i.test(this.name) ? this.name.replace(/^The /, 'the ') : `the ${this.name}`;
    this.lock = C.rooms.get(L.dock.room);
    this.deck = this.lock.deck;
    this.I = C.decks.get(this.deck);
    this.rooms = L.compartments.filter((c) => c.deck === this.deck && c.access === 'walk');
    this.doors = this.doorPoints();
    this.foes = [];
    this.party = [];
    this.hands = []; // her hands (a Kiln ship's `surrender` stations): they give up when one of you sees them
    // A Kiln ship (design/HOT-WORK.md): boarded from the carrier's map, by the Shrike's marines through her collar (or
    // a cutter's crew); the fight ends back on the map, not aboard the ship that brought you.
    this.kiln = !!rec?.kiln;
    this.FOE = this.kiln ? { ...FIGHT.foe, ...WARDEN } : FIGHT.foe;
    this.hostName = H?.L?.name ?? 'the cutter';
    this.hostThe = /^the /i.test(this.hostName) ? this.hostName.replace(/^The /, 'the ') : `the ${this.hostName}`;
    this.tracers = [];
    this.state = rec?.state === 'taken' ? 'taken' : 'fight'; // fight → taken | repelled
    this.seizing = 0;
    this.saveT = FIGHT.save;
    this.lookT = 0;
    this.rs = 0x9e3779b1 ^ (rec?.id ?? 'x').length;
    this.ready = false;
    this.youCool = 0;
    this.flashT = 0;
    this.kickT = 0;
    this.overT = null;
    this.gun = rifle({ accent: '#7dd8ff' });
    this.gun.visible = false;
    scene.add(this.gun);
    this.el = document.createElement('div');
    this.el.id = 'c-board';
    this.el.style.cssText = 'position:fixed;left:14px;bottom:120px;max-width:420px;padding:8px 12px;background:rgba(8,14,20,.8);border:1px solid #5a4a3c;border-radius:6px;color:#e6dccf;font:12px/1.5 ui-monospace,Menlo,monospace;pointer-events:none;z-index:30';
    document.body.appendChild(this.el);
    this.hurtEl = document.createElement('div');
    this.hurtEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:29;box-shadow:inset 0 0 120px rgba(255,40,30,.7);opacity:0;transition:opacity .25s';
    document.body.appendChild(this.hurtEl);
    this.dockUse();
    this.start();
    addEventListener('pagehide', () => this.save());
  }

  rand() {
    const a = (this.rs = (this.rs + 0x6d2b79f5) | 0);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // --- the places -----------------------------------------------------------------------------------------------------

  /** Each door between two walkable rooms of her deck: its middle point and the two rooms. */
  doorPoints() {
    const out = [];
    for (const d of this.L.doors) {
      const [A, B] = d.between.map((id) => this.rooms.find((r) => r.id === id));
      if (!A || !B) continue;
      for (const [P, Q] of [[A, B], [B, A]]) {
        if (Math.abs(P.x[1] - Q.x[0]) < 1.6) { out.push({ a: A.id, b: B.id, w: d.w ?? 1.2, p: new THREE.Vector3((P.x[1] + Q.x[0]) / 2, this.I.floorY, d.at) }); break; }
        if (Math.abs(P.z[1] - Q.z[0]) < 1.6) { out.push({ a: A.id, b: B.id, w: d.w ?? 1.2, p: new THREE.Vector3(d.at, this.I.floorY, (P.z[1] + Q.z[0]) / 2) }); break; }
      }
    }
    return out;
  }

  roomAt(x, z, pad = 0.05) {
    return this.rooms.find((r) => x >= r.x[0] - pad && x <= r.x[1] + pad && z >= r.z[0] - pad && z <= r.z[1] + pad) ?? null;
  }

  /** Whether (x, z) is inside her: in a walkable room, or in a doorway's gap. */
  inside(x, z) {
    return !!this.roomAt(x, z) || !!this.G.walker.floater?.inDoor?.(this.deck, x, z, 0.05);
  }

  /** How far along `a`→`b` the line stays inside her (1: all the way, clear). On a Kiln ship (rooms built wall to
   *  wall, tools/cleaver.mjs) it also goes from one room into another only through a door between them: the first
   *  ships' rooms stood apart, so the plain test was enough there (and their scripted fight keeps its numbers). */
  clear(a, b) {
    const len = a.distanceTo(b), n = Math.max(1, Math.ceil(len / 0.2));
    let was = this.kiln ? this.roomAt(a.x, a.z, 0) : null;
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
      if (k * len < 0.4) { if (this.kiln) was = this.roomAt(x, z, 0) ?? was; continue; } // a body's own place may be in a doorway's jamb
      if (!this.inside(x, z)) return (i - 1) / n;
      if (!this.kiln) continue;
      const r = this.roomAt(x, z, 0);
      if (r && was && r !== was && !this.doorAt(was.id, r.id, x, z)) return (i - 1) / n;
      if (r) was = r;
    }
    return 1;
  }

  /** Whether (x, z) is in the door between rooms `a` and `b` (or near enough: a line crosses it there). */
  doorAt(a, b, x, z) {
    return this.doors.some((d) => ((d.a === a && d.b === b) || (d.a === b && d.b === a)) && Math.hypot(d.p.x - x, d.p.z - z) < d.w / 2 + 0.35);
  }

  /** The way from room `from` to room `to`: the door points to go through, in order (breadth first). */
  way(from, to) {
    if (!from || !to || from === to) return [];
    const prev = new Map([[from, null]]), todo = [from];
    while (todo.length) {
      const r = todo.shift();
      if (r === to) break;
      for (const d of this.doors) {
        const n = d.a === r ? d.b : d.b === r ? d.a : null;
        if (n && !prev.has(n)) prev.set(n, { r, d }), todo.push(n);
      }
    }
    if (!prev.has(to)) return [];
    const out = [];
    for (let r = to; prev.get(r); r = prev.get(r).r) out.unshift(prev.get(r).d.p);
    return out;
  }

  // --- who is aboard ----------------------------------------------------------------------------------------------------

  /** Her crew from NoRoutine (watch.mjs), and the party brought across into her airlock. */
  async start() {
    const R = this.G.routine;
    const want = this.L.stations.filter((s) => s.hostile).length;
    for (let i = 0; i < 100 && (R.crew?.length ?? 0) < want; i++) await new Promise((r) => setTimeout(r, 100));
    const F = this.rec?.fight;
    // In her stations' order, not the order their bodies loaded in: `i` is each one's place in the fight's record.
    const order = (m) => { const k = this.L.stations.indexOf(m.spec); return k >= 0 ? k : this.L.stations.findIndex((s) => s.post === m.spec.post && s.at?.[0] === m.spec.at?.[0] && s.at?.[1] === m.spec.at?.[1]); };
    this.foes = (R.crew ?? []).filter((m) => m.spec?.hostile).sort((a, b) => order(a) - order(b)).map((m, i) => {
      const d = { m, hp: this.FOE.hp, alive: true, aware: false, wake: 0, cool: 0.5 + this.rand(), seen: null, sees: null, i };
      const hits = F?.down?.[i] ?? 0;
      if (hits >= PRIZE.fight.foeHp) this.down(d, true);
      else d.hp -= (hits / PRIZE.fight.foeHp) * this.FOE.hp;
      d.strapped = m.spec.pose === 'sitChair';
      m.lean?.add(this.rifleFor(m));
      return d;
    });
    // Her hands: they do not fight, and give up when one of you sees them (or a shot is fired close by).
    this.hands = (R.crew ?? []).filter((m) => m.spec?.surrender).map((m, i) => ({ m, up: false, i }));
    // The party: across into her airlock, side by side facing her inner door.
    const Lc = this.H?.L;
    const crew = this.rec?.party ? marinesOf(this.rec.party) : partyOf(Lc);
    const lock = this.lock, cx = (lock.x[0] + lock.x[1]) / 2, cz = (lock.z[0] + lock.z[1]) / 2;
    const spots = crew.length <= 3 ? [[cx - 0.6, cz - 0.6], [cx - 0.6, cz + 0.6], [cx + 0.3, cz]] : this.grid(lock, crew.length);
    const ps = await Promise.all(crew.map(async (c, i) => {
      const file = c.name ? { name: c.name, body: c.body } : await fetchJson(`content/people/${c.id}.json`).catch(() => null);
      const s = { room: lock.id, at: spots[i % spots.length], yaw: -Math.PI / 2, pose: 'idle', dept: c.dept, outfit: 'vac', post: c.post };
      const m = await placeCrew(this.C, s, file?.body ?? 30 + i).catch(() => null);
      if (!m) return null;
      m.spec = null; // not one of her stations' crew
      m.partyOf = this;
      m.lean?.add(this.rifleFor(m));
      const hits = F?.hits?.[i] ?? 0;
      return { m, id: c.id, name: file?.name ?? c.post, post: c.post, dept: c.dept, hp: FIGHT.party.hp * (1 - Math.min(1, hits / PRIZE.fight.partyHp)), alive: true, cool: 1, i };
    }));
    this.party = ps.filter(Boolean);
    for (const p of this.party) p.cool = 1 + this.rand(); // in the party's order, not as their files came in
    // Each body's own dice (crew.mjs, floating.mjs `m.rand`) were dealt as the bodies loaded: deal them again here, in
    // the fight's order, so the same fight plays the same way.
    [...this.foes, ...this.party].forEach((d, k) => (d.m.rand = dice(0x51ed ^ (k * 2654435761))));
    for (const d of this.foes) if (d.alive && d.m.spec?.pose) d.m.stop?.(), d.m.play(d.m.spec.pose, 0); // their rounds of clips again, on those dice
    for (const d of [...this.foes, ...this.party]) d.m.mixer?.setTime?.(0); // and every clip from its start
    for (const p of this.party) if (p.hp <= 0) this.down(p, true);
    this.stackUp();
    this.crew = this.party.map((p) => p.m); // ticked by main.mjs (crew.mjs `tickCrew`)
    this.ready = true;
    if (this.state === 'fight' && !this.foes.some((d) => d.alive)) this.state = 'clear';
    if (this.state !== 'fight') for (const h of this.hands) this.giveUp(h, true);
    // Into the commander (or whoever the crossing named: main.mjs's `?possess=`), in her airlock.
    if (!this.G.q.has('possess')) {
      const e = this.entries().find((x) => this.party.find((p) => p.alive && p.m === x.m));
      if (e) this.G.possession.into(e, { now: true });
    }
    const hands = this.hands.length ? `, and ${this.hands.length} hands who will not fight` : '';
    this.say(this.state === 'taken' ? `Aboard ${this.the}. She is ours.` : `Across into ${this.the}'s lock. ${this.foes.filter((d) => d.alive).length} of her ${this.kiln ? 'wardens' : 'crew'} aboard${hands}: take her helm.`, 6);
  }

  /** `n` spots on a grid in room `r`, half a metre off its walls (a party bigger than three: the Shrike's marines). */
  grid(r, n) {
    const w = r.x[1] - r.x[0] - 1, d = r.z[1] - r.z[0] - 1;
    const cols = Math.max(1, Math.round(Math.sqrt((n * w) / Math.max(d, 0.5)))), rows = Math.ceil(n / cols);
    return Array.from({ length: n }, (_, i) => {
      const a = i % cols, b = Math.floor(i / cols);
      return [r.x[0] + 0.5 + (cols > 1 ? (w * a) / (cols - 1) : w / 2), r.z[0] + 0.5 + (rows > 1 ? (d * b) / (rows - 1) : d / 2)];
    });
  }

  /** One of her hands gives up: arms in, curled where they float, out of the fight (they are prisoners now). */
  giveUp(h, quiet = false) {
    if (h.up) return;
    h.up = true;
    const m = h.m;
    Object.assign(m, { route: null, once: false, arrived: true, go: null, settle: 0 });
    try { m.play('floatBrace', 0.4); } catch { /* a body with no such clip stays as it is */ }
    if (!quiet) this.say(`One of her hands gives up: ${this.hands.filter((x) => x.up).length} of ${this.hands.length} with their hands up.`, 3);
  }

  /** Whether boarder `p` is in the fight: standing, and through the collar (not waiting in it). */
  in(p) {
    return p.alive && !p.wait;
  }

  /** The stack (FIGHT.stack): all but the first few of a big party wait in the collar, out of sight and out of reach. */
  stackUp() {
    const up = this.party.filter((p) => p.alive);
    if (this.party.length <= FIGHT.stack) return;
    up.forEach((p, k) => {
      p.wait = k >= FIGHT.stack;
      p.m.root.visible = !p.wait;
    });
  }

  /** The next one waiting in the collar comes through into her lock, by its door. Returns them, or null. */
  reinforce() {
    const p = this.party.find((x) => x.alive && x.wait);
    if (!p) return null;
    p.wait = false;
    p.m.root.visible = true;
    const dk = this.L.dock;
    p.m.root.position.set(dk.at[0] - dk.out[0] * 0.8, this.I.floorY, dk.at[2] - dk.out[2] * 0.8);
    Object.assign(p.m, { route: null, once: false, arrived: true, go: null });
    p.cool = 0.6 + this.rand() * 0.4;
    return p;
  }

  /** A rifle held across a body's chest (in their `lean`: the body's middle, facing -z). */
  rifleFor(m) {
    const g = rifle({ accent: '#ffb070' });
    g.position.set(0.16, 0.28, -0.32);
    g.scale.setScalar(1.1);
    return g;
  }

  /** The party on the roster (roster.mjs), as aboard the cutter: `officer:<id>`. */
  entries() {
    return this.party.filter((p) => !p.wait).map((p) => ({ key: `officer:${p.id}`, m: p.m, name: p.name, dept: p.dept, job: `${p.post} · boarding party${p.alive ? '' : ' · down'}`, room: p.m.room?.id ?? this.lock.id, seg: null, person: p.id, seat: null, watch: 'Boarding' }));
  }

  /** The boarder you are in, or null. */
  mine() {
    const m = this.G.possession?.cur?.m;
    return (m && this.party.find((p) => p.m === m)) ?? null;
  }

  /** Where body `x` is: its middle and its head (deck frame). The one you are in is where you are. */
  mid(x, out = new THREE.Vector3()) {
    if (x.m.possessed) return out.copy(this.G.walker.eye(out)).addScaledVector(UP, FIGHT.mid - FIGHT.head);
    return out.copy(x.m.root.position).addScaledVector(UP, FIGHT.mid);
  }

  head(x, out = new THREE.Vector3()) {
    if (x.m.possessed) return this.G.walker.eye(out);
    return out.copy(x.m.root.position).addScaledVector(UP, FIGHT.head);
  }

  moving(m) {
    return !!(m.route && !(m.once && m.arrived));
  }

  /** Sends `m` to `to` (deck frame), one leg: floating.mjs's push, glide and catch. */
  go(m, to) {
    m.route = [m.root.position.clone(), to.clone().setY(this.I.floorY)];
    m.leg = 1;
    m.once = true;
    m.arrived = false;
    m.go = null;
    m.settle = 0;
    m.restPose = 'idle';
  }

  /** The room (x, z) is in, or, in a doorway or just through a wall, the nearest. */
  roomNear(x, z) {
    const inR = this.roomAt(x, z);
    if (inR) return inR;
    let best = null, bd = Infinity;
    for (const r of this.rooms) {
      const dx = Math.max(r.x[0] - x, 0, x - r.x[1]), dz = Math.max(r.z[0] - z, 0, z - r.z[1]), d = dx * dx + dz * dz;
      if (d < bd) (bd = d), (best = r);
    }
    return best;
  }

  /** Point `p` brought inside her (in place): into the nearest room, `m` off its walls. */
  snap(p, m = 0.35) {
    if (this.inside(p.x, p.z)) return p;
    const r = this.roomNear(p.x, p.z);
    p.x = Math.min(r.x[1] - m, Math.max(r.x[0] + m, p.x));
    p.z = Math.min(r.z[1] - m, Math.max(r.z[0] + m, p.z));
    return p;
  }

  /** The next point on the way from `m` toward `goal` (deck frame): straight there if the line is clear, else the
   *  next door on the way; `short` m short of the goal itself (not into the body there), `side` m to one side. */
  nextToward(m, goal, { short = 0, side = 0 } = {}) {
    const p = m.root.position;
    goal = this.snap(goal.clone().setY(this.I.floorY));
    let next;
    if (this.clear(p, goal) >= 1) {
      next = goal.clone();
      const d = p.distanceTo(goal);
      if (short) next.lerp(p, Math.min(1, short / Math.max(d, 1e-3)));
    } else {
      const r = this.roomNear(p.x, p.z), g = this.roomNear(goal.x, goal.z);
      next = (this.way(r?.id, g?.id).find((q) => q.distanceTo(p) > 0.6) ?? goal).clone();
    }
    if (side) {
      const dir = _b.subVectors(next, p).setY(0);
      if (dir.lengthSq() > 1e-4) {
        dir.normalize();
        const off = next.clone().add(new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(side));
        if (this.inside(off.x, off.z)) next = off;
      }
    }
    return this.snap(next);
  }

  // --- each frame ---------------------------------------------------------------------------------------------------

  frame(dt, f, mode) {
    if (!this.ready) return;
    this.tracerFrame(dt);
    this.gunFrame(dt, mode);
    this.hurtEl.style.opacity = this.flashT > 0 ? String(Math.min(1, this.flashT * 3)) : '0';
    this.flashT = Math.max(0, this.flashT - dt);
    // Released boarders fight on where they are: they do not go back to a post (possess.mjs `away`).
    const P = this.G.possession;
    if (P?.away?.length) P.away = P.away.filter((a) => !a.m.partyOf);
    if (this.state === 'fight') {
      this.youShoot(dt, f, mode);
      if ((this.lookT -= dt) <= 0) (this.lookT = FIGHT.look), this.look();
      for (const d of this.foes) if (d.alive) this.foe(d, dt);
      for (const p of this.party) if (this.in(p) && !p.m.possessed) this.member(p, dt);
      if (!this.foes.some((d) => d.alive)) {
        this.state = 'clear';
        for (const h of this.hands) this.giveUp(h, true);
        this.say(`${this.the[0].toUpperCase()}${this.the.slice(1)}'s ${this.kiln ? 'wardens' : 'crew'} are all down${this.hands.length ? ', and her hands have given up' : ''}. Her helm: hold E there to take her.`, 6);
      } else if (!this.party.some((p) => p.alive)) this.repelled();
    }
    if (this.state === 'clear') this.youShoot(dt, f, mode), this.seizeFrame(dt, f, mode);
    for (const d of this.foes) if (!d.alive) this.adrift(d.m, dt);
    for (const p of this.party) if (!p.alive && !p.m.possessed) this.adrift(p.m, dt);
    if (this.overT != null && (this.overT -= dt) <= 0) (this.overT = null), this.back(`${this.hostThe[0].toUpperCase()}${this.hostThe.slice(1)}'s crew haul the party back across.`);
    if ((this.saveT -= dt) <= 0) (this.saveT = FIGHT.save), this.save();
    this.draw(mode);
  }

  /** Every look round: who sees whom (for the defenders' and the party's next moves). */
  look() {
    const marks = this.party.filter((p) => this.in(p));
    for (const d of this.foes) {
      if (!d.alive) continue;
      const h = this.head(d, _a.clone());
      const yaw = d.m.root.rotation.y;
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      let best = null, bd = Infinity;
      for (const p of marks) {
        const e = this.head(p, new THREE.Vector3());
        const dd = e.distanceTo(h);
        if (dd > this.FOE.sight || dd > bd) continue;
        // Unaware, they see only ahead, or close by.
        if (!d.aware && dd > this.FOE.close && _b.subVectors(e, h).setY(0).normalize().dot(fwd) < this.FOE.cone) continue;
        if (this.clear(h, e) < 1) continue;
        (best = p), (bd = dd);
      }
      d.sees = best;
      if (best) (d.seen = this.head(best, new THREE.Vector3())), this.alert(d);
    }
    for (const p of marks) {
      if (p.m.possessed) continue;
      const h = this.head(p, new THREE.Vector3());
      let best = null, bd = Infinity;
      for (const d of this.foes) {
        if (!d.alive) continue;
        const e = this.mid(d, new THREE.Vector3());
        const dd = e.distanceTo(h);
        if (dd > FIGHT.party.sight || dd > bd || this.clear(h, e) < 1) continue;
        (best = d), (bd = dd);
      }
      p.sees = best;
    }
    // Her hands: seen by one of you (you too), they give up.
    for (const h of this.hands) {
      if (h.up) continue;
      const e = h.m.root.position.clone().addScaledVector(UP, FIGHT.mid);
      if (marks.some((p) => { const a = this.head(p, new THREE.Vector3()); return a.distanceTo(e) < FIGHT.party.sight && this.clear(a, e) >= 1; })) this.giveUp(h);
    }
  }

  alert(d) {
    if (d.aware) return;
    d.aware = true;
    d.wake = d.strapped ? this.FOE.unstrap : this.FOE.wake;
  }

  /** A shot heard: every one of her crew within `hear` m of it. */
  heard(at) {
    for (const d of this.foes) if (d.alive && !d.aware && d.m.root.position.distanceTo(at) < this.FOE.hear) this.alert(d);
    for (const h of this.hands) if (!h.up && h.m.root.position.distanceTo(at) < this.FOE.close * 2) this.giveUp(h);
  }

  /** One of her crew: wakes, goes door to door toward the last of you seen, and shoots from a hold. */
  foe(d, dt) {
    if (!d.aware) return;
    if (d.wake > 0) return void (d.wake -= dt);
    d.strapped = false;
    const m = d.m;
    d.cool -= dt;
    if (this.moving(m)) return;
    const mark = d.sees?.alive ? d.sees : null;
    if (mark) {
      const h = this.head(d, new THREE.Vector3()), e = this.mid(mark, new THREE.Vector3());
      m.root.rotation.y = Math.atan2(-(e.x - h.x), -(e.z - h.z));
      if (d.cool <= 0) {
        d.cool = this.FOE.every * (0.8 + 0.4 * this.rand());
        this.fire(h.addScaledVector(UP, -0.3), e, this.FOE.spread, this.FOE.damage, 'foe', d);
      }
      return;
    }
    // Lost sight: to the last place one of you was seen, door to door.
    // Every other one of a Kiln ship's wardens holds his room: you go in and take it.
    if (this.kiln && d.i % 2 === 0) return;
    const goal = d.seen ?? this.mid(this.party.find((p) => this.in(p)) ?? this.party[0], new THREE.Vector3());
    const g0 = this.snap(goal.clone().setY(this.I.floorY));
    if (m.root.position.distanceTo(g0) < 2.6 && this.clear(m.root.position, g0) >= 1) return void (d.seen = null);
    const next = this.nextToward(m, goal, { short: 2.5, side: ((d.i % 3) - 1) * 0.4 });
    if (next.distanceTo(m.root.position) > 0.3) this.go(m, next);
  }

  /** One of the party not in your hands: follows the one you are in, or goes for her crew; shoots from a hold. */
  member(p, dt) {
    const m = p.m;
    p.cool -= dt;
    if (this.moving(m)) return;
    const d = p.sees?.alive ? p.sees : null;
    if (d) {
      const h = this.head(p, new THREE.Vector3()), e = this.mid(d, new THREE.Vector3());
      m.root.rotation.y = Math.atan2(-(e.x - h.x), -(e.z - h.z));
      if (p.cool <= 0) {
        p.cool = FIGHT.party.every * (0.8 + 0.4 * this.rand());
        this.fire(h.addScaledVector(UP, -0.3), e, FIGHT.party.spread, FIGHT.party.damage, 'party', p);
      }
      return;
    }
    const lead = this.mine();
    let goal;
    if (lead) {
      goal = this.G.walker.pos.clone();
      // A stroke behind and to one side: not in your line of fire.
      const fwd = this.G.walker.forward(new THREE.Vector3()).setY(0).normalize();
      goal.addScaledVector(fwd, -1.4).add(new THREE.Vector3(-fwd.z, 0, fwd.x).multiplyScalar(p.i % 2 ? -0.8 : 0.8));
      if (!this.inside(goal.x, goal.z)) goal.copy(this.G.walker.pos);
      if (m.root.position.distanceTo(goal.setY(this.I.floorY)) < 2.2) return;
    } else {
      const near = this.foes.filter((x) => x.alive).sort((a, b) => a.m.root.position.distanceTo(m.root.position) - b.m.root.position.distanceTo(m.root.position))[0];
      if (!near) return;
      goal = near.m.root.position.clone();
      if (m.root.position.distanceTo(goal) < 2.2 && this.clear(m.root.position, goal) >= 1) return;
    }
    const next = this.nextToward(m, goal, { short: lead ? 0 : 2, side: (p.i - 1) * 0.45 });
    if (next.distanceTo(m.root.position) > 0.3) this.go(m, next);
  }

  /** A shot from `from` at `at` (deck frame), `spread` radians, by `who` ('you', 'party', 'foe'): what it hits first. */
  fire(from, at, spread, damage, side, by = null) {
    const dir = _a.subVectors(at, from).normalize().clone();
    dir.add(new THREE.Vector3(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(2 * spread)).normalize();
    return this.shot(from, dir, damage, side, by);
  }

  shot(from, dir, damage, side, by) {
    const far = from.clone().addScaledVector(dir, 40);
    const k = this.clear(from, far);
    const end = from.clone().lerp(far, k);
    // The first body of the other side along it, before the wall.
    const targets = side === 'foe' ? this.party.filter((p) => this.in(p)) : this.foes.filter((d) => d.alive);
    let hit = null, ht = Infinity;
    for (const x of targets) {
      const c = this.mid(x, new THREE.Vector3());
      const r = segDist(c, from, end);
      if (r.d < FIGHT.body && r.t < ht) (hit = x), (ht = r.t);
    }
    const stop = hit ? from.clone().lerp(end, ht) : end;
    this.tracer(from, stop, side === 'foe' ? '#ff5540' : side === 'you' ? '#7dd8ff' : '#58e08a');
    this.heard(from);
    this.G.sfx?.cue?.('click', { vol: 0.15 });
    if (hit) this.hurt(hit, damage, side);
    return hit;
  }

  hurt(x, n, side) {
    x.hp -= n;
    if (side !== 'foe') this.alert(x);
    if (x.m.possessed) this.flashT = 0.35;
    if (x.hp <= 0 && x.alive) this.down(x);
  }

  /** Down: limp, adrift where they were hit (the neutral body posture, floating.mjs `drift`). */
  down(x, quiet = false) {
    x.alive = false;
    x.hp = Math.min(0, x.hp);
    const m = x.m;
    Object.assign(m, { route: null, once: false, arrived: true, go: null, settle: 0 });
    m.play('drift', 0.6);
    m.driftV = new THREE.Vector3(this.rand() - 0.5, 0, this.rand() - 0.5).multiplyScalar(0.25);
    if (quiet) return;
    if (x.post && x.name) {
      // One of the party.
      const you = m.possessed;
      this.say(`${x.name} is down${you ? '' : ': out of this fight'}.`, 4);
      const came = this.reinforce();
      if (came && !you) this.say(`${x.name} is down. ${came.name} comes through the collar.`, 4);
      if (you) {
        const next = this.party.find((p) => this.in(p));
        const e = next && this.entries().find((en) => en.m === next.m);
        if (e) setTimeout(() => this.G.possession.into(e, { now: true }), 600), this.say(`${x.name} is down. You are ${next.name}.`, 5);
      }
    } else this.say(`One of her crew down: ${this.foes.filter((d) => d.alive).length} left.`, 3);
  }

  /** A body that is down drifts slowly, turning, inside her. */
  adrift(m, dt) {
    if (!m.driftV) return;
    const p = m.root.position;
    const nx = p.x + m.driftV.x * dt, nz = p.z + m.driftV.z * dt;
    if (this.inside(nx, nz) && this.inside(nx + Math.sign(m.driftV.x) * 0.4, nz + Math.sign(m.driftV.z) * 0.4)) (p.x = nx), (p.z = nz);
    else m.driftV.multiplyScalar(-0.5);
    m.root.rotation.y += dt * 0.15;
  }

  // --- you ------------------------------------------------------------------------------------------------------------

  /** Your rifle: drawn while you are on your feet (or floating) in her, as one of the party. */
  gunFrame(dt, mode) {
    const show = mode === 'walk' && (!!this.mine() || !this.G.possession?.cur);
    this.gun.visible = show;
    if (!show) return;
    const cam = this.camera;
    this.kickT = Math.max(0, this.kickT - dt);
    this.gun.position.set(0.2, -0.22 + this.kickT * 0.3, -0.48 + this.kickT * 0.9).applyQuaternion(cam.quaternion).add(cam.position);
    this.gun.quaternion.copy(cam.quaternion);
    const fl = this.gun.userData.flash;
    if (fl) fl.visible = this.kickT > FIGHT.you.flash * 0.5;
  }

  youShoot(dt, f, mode) {
    this.youCool -= dt;
    if (mode !== 'walk' || !f.trigger || this.youCool > 0) return;
    const p = this.mine();
    if (this.G.possession?.cur && !p) return;
    if (p && !p.alive) return;
    this.youCool = FIGHT.you.every;
    this.kickT = FIGHT.you.flash * 2;
    const W = this.G.walker, F = W.floater;
    const held = !!F?.held;
    const drifting = W.vel.length() > 0.15;
    const spread = FIGHT.you.spread * (held || !drifting ? 1 : FIGHT.you.drift);
    const eye = W.eye(new THREE.Vector3());
    const dir = W.forward(new THREE.Vector3()).add(new THREE.Vector3(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(2 * spread)).normalize();
    // Weightless: the recoil pushes you back along your look unless you have hold of something.
    if (!held) W.vel.addScaledVector(W.forward(_b), -FIGHT.you.recoil);
    // The tracer leaves the muzzle, not your eye.
    const from = eye.clone().add(new THREE.Vector3(0.2, -0.16, -0.5).applyQuaternion(W.quat(_q)));
    if (this.state === 'fight') this.shot(eye, dir, FIGHT.you.damage, 'you', p);
    else this.tracer(from, eye.clone().addScaledVector(dir, 40 * this.clear(eye, eye.clone().addScaledVector(dir, 40))), '#7dd8ff');
  }

  /** Hold E at her helm with her crew all down: she is ours. */
  seizeFrame(dt, f, mode) {
    const h = this.L.helm, at = new THREE.Vector3(h.at[0], this.I.floorY, h.at[1]);
    const near = mode === 'walk' && this.G.walker.pos.distanceTo(at) < 1.8;
    if (near && f.keys.has('KeyE')) {
      this.seizing = Math.min(1, this.seizing + dt / FIGHT.seize);
      if (this.seizing >= 1) this.taken();
    } else this.seizing = Math.max(0, this.seizing - dt);
  }

  taken() {
    this.state = 'taken';
    this.seizing = 0;
    this.rec = setPrize({ state: 'taken', fight: this.fight() });
    this.say(`${this.the[0].toUpperCase()}${this.the.slice(1)} is ours. 1: claim her (a prize crew from the carrier) · 2: scuttle her.`, 8);
  }

  repelled() {
    this.state = 'repelled';
    this.rec = setPrize({ state: 'repelled', fight: this.fight() });
    this.say(`The party is down. Repelled: ${this.hostThe}'s crew are hauling them back across.`, 6);
    this.overT = 4;
  }

  /** Keys (main.mjs, before the seats): 1 claim, 2 scuttle, once she is ours. */
  key(code) {
    if (this.state !== 'taken' || this.rec?.decide) return false;
    if (code === 'Digit1') {
      this.rec = setPrize({ decide: 'claim' });
      this.say(this.kiln ? `Claimed. Her prize crew are called across from the carrier: E at her lock, back to the map.` : `Claimed. Her prize crew are called across from the carrier: back aboard the cutter (E at her lock) and home.`, 7);
      return true;
    }
    if (code === 'Digit2') {
      this.rec = setPrize({ decide: 'scuttle', charges: 25 });
      this.say(`Charges set: 25 seconds. Back across to ${this.hostThe}.`, 4);
      setTimeout(() => this.back(`Charges set. ${this.hostThe[0].toUpperCase()}${this.hostThe.slice(1)} casts off.`), 1200);
      return true;
    }
    return false;
  }

  /** Her helm (layout.mjs's use, main.mjs's `helm` hook) is not taken by a press: hold E there once her crew are down. */
  helmRefused() {
    if (this.state === 'fight') return this.say(`Not while her crew are fighting: ${this.foes.filter((d) => d.alive).length} still up.`, 3), true;
    if (this.state === 'clear') return this.say('Hold E at her helm to take her.', 3), true;
    if (this.state === 'taken') return this.say(`She is ours. ${this.rec?.decide ? `Back aboard ${this.hostThe}: E at her lock.` : '1: claim her · 2: scuttle her.'}`, 4), true;
    return false;
  }

  /** E at her airlock's outer door: back aboard the cutter, docked to her. */
  dockUse() {
    const dk = this.L.dock;
    const u = this.I.use('dock', '', dk.at[0] - dk.out[0] * 0.6, dk.at[2] - dk.out[2] * 0.6, () => this.back(), { r: 1.8 });
    Object.defineProperty(u, 'label', { get: () => (this.state === 'fight' ? `Back across to ${this.hostThe} (the fight is not done)` : `Back aboard ${this.hostThe}`) });
  }

  /** Back across the collar into the cutter (her page, docked to this one). */
  back(line = 'Back across the collar.') {
    this.save();
    // A Kiln ship: back to the carrier's map, where the Shrike (or the cutter) still lies against her (fleet.mjs keeps
    // her, missions.mjs `fromPrize` takes the fight).
    if (this.kiln) return goAboard(this.home ?? 'carrier', this.mapParams(), { line, secs: 0.8, title: 'THE MAP' });
    const out = this.cutterOut();
    const you = this.G.possession?.cur?.key ?? null;
    goAboard(this.hostId, { host: this.home ?? 'carrier', berth: this.from ?? 'berth-port', out, docked: 1, possess: you }, { line });
  }

  /** What going up to the carrier's map takes (main.mjs `prizeToMap`): a cutter docked to a prize comes back where she
   *  lies, on the map's plan (`keep`); a Kiln ship's boarder never left the carrier's map (her `from` is her unit). */
  mapParams() {
    if (this.kiln) return { view: 'space', from: this.from, order: 'keep', ...(this.rec?.hostOut ? { out: this.rec.hostOut } : {}) };
    return { view: 'space', from: `cutter-${this.from ?? 'berth-port'}`, out: this.cutterOut(), order: 'keep' };
  }

  /** Where the cutter docked to her is, in the carrier's frame, as the ten numbers a crossing carries (fleet.mjs
   *  `crossTo`): the prize's place and attitude there (the voyage's prize record), and the docked pose against her.
   *  Also what zooming out to the carrier's map takes (main.mjs `toHostMap`). */
  cutterOut() {
    const rec = loadVoyage().prize ?? this.rec ?? {};
    const Lc = this.H.L, pose = dockPose(Lc, this.L);
    // The cutter in the carrier's frame: the prize's place and attitude there, and the docked pose against her.
    const qp = new THREE.Quaternion().fromArray(rec.q ?? [0, 0, 0, 1]), qy = new THREE.Quaternion().setFromAxisAngle(UP, pose.yaw);
    const inP = new THREE.Vector3().fromArray(Lc.com).applyQuaternion(qy).add(new THREE.Vector3().fromArray(pose.p)).sub(new THREE.Vector3().fromArray(this.L.com));
    const p = inP.applyQuaternion(qp).add(new THREE.Vector3().fromArray(rec.p ?? [0, 0, 0]));
    const q = qp.clone().multiply(qy);
    return [...p.toArray(), 0, 0, 0, ...q.toArray()].map((x) => Math.round(x * 1000) / 1000).join(',');
  }

  /** The fight's state, in the cheap fight's shape (prize.mjs `CheapBoarding`), for the voyage. */
  fight() {
    const F = PRIZE.fight;
    return {
      t: 0, over: this.state === 'taken' ? 'taken' : this.state === 'repelled' ? 'repelled' : null, rs: this.rs, acc: 0,
      hits: this.party.map((p) => Math.round((1 - Math.max(0, p.hp) / FIGHT.party.hp) * F.partyHp)),
      down: this.foes.map((d) => (d.alive ? Math.min(F.foeHp - 1, Math.round((1 - d.hp / this.FOE.hp) * F.foeHp)) : F.foeHp))
    };
  }

  save() {
    if (!this.ready) return;
    this.rec = setPrize({ fight: this.fight(), state: this.state === 'clear' ? 'fight' : this.state === 'fight' ? 'fight' : this.state });
  }

  // --- looks ----------------------------------------------------------------------------------------------------------

  tracer(a, b, color) {
    const len = a.distanceTo(b);
    if (len < 0.05) return;
    const m = new THREE.Mesh(TRACER, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, toneMapped: false, depthWrite: false }));
    m.scale.z = len;
    m.position.copy(a).lerp(b, 0.5);
    this.I.group.add(m); // in the deck's frame, as everything here
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _a.subVectors(b, a).normalize());
    m.userData.t = 0.12;
    this.tracers.push(m);
  }

  tracerFrame(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.userData.t -= dt;
      t.material.opacity = Math.max(0, t.userData.t * 8);
      if (t.userData.t <= 0) {
        t.material.dispose();
        t.removeFromParent();
        this.tracers.splice(i, 1);
      }
    }
  }

  draw(mode) {
    const up = this.foes.filter((d) => d.alive).length;
    const head = this.state === 'taken' ? `<b style="color:#8ee08a">${this.name.toUpperCase()} · OURS</b>` : this.state === 'repelled' ? '<b style="color:#ff7a6a">REPELLED</b>' : `<b>BOARDING ${this.name.toUpperCase()}</b> · her crew ${up} of ${this.foes.length} up`;
    const waiting = this.party.filter((p) => p.alive && p.wait).length;
    const party = this.party.filter((p) => !p.wait).map((p) => `<span style="color:${p.alive ? (p.m.possessed ? '#ffd27a' : '#cfe6ee') : '#7a6a66'}">${p.name.split(' ').pop()} ${p.alive ? Math.max(0, Math.round(p.hp)) : 'down'}</span>`).join(' · ') + (waiting ? ` <span style="color:#9aa">· ${waiting} in the collar</span>` : '');
    const W = this.G.walker, held = !!W.floater?.held;
    const aim = mode === 'walk' && this.state !== 'taken' ? `<div style="color:#9aa">${held ? 'holding on: steady aim' : W.vel.length() > 0.15 ? 'adrift: aim wanders, recoil pushes you' : 'still'} · mouse: fire</div>` : '';
    const seize = this.state === 'clear' ? `<div>Her helm: hold E there${this.seizing > 0 ? ` · ${Math.round(this.seizing * 100)}%` : ''}</div>` : '';
    const after = this.state === 'taken' ? `<div>${this.rec?.decide === 'claim' ? 'Claimed: back aboard the cutter (E at her lock)' : this.rec?.decide === 'scuttle' ? 'Charges set' : '1: claim her · 2: scuttle her'}</div>` : '';
    const hands = this.hands.length ? `<div style="color:#9aa">Her hands: ${this.hands.filter((h) => h.up).length} of ${this.hands.length} with their hands up</div>` : '';
    const html = `${head}<div>${this.rec?.party ? 'Marines' : 'Party'}: ${party}</div>${hands}${aim}${seize}${after}`;
    this.el.hidden = mode === 'space';
    if (html !== this.html) (this.el.innerHTML = html), (this.html = html);
  }

  info() {
    return {
      state: this.state,
      foes: this.foes.map((d) => ({ post: d.m.spec?.post, hp: Math.round(d.hp), alive: d.alive, aware: d.aware, moving: this.moving(d.m), sees: d.sees?.name ?? null, at: d.m.root.position.toArray().map((x) => Math.round(x * 10) / 10) })),
      party: this.party.map((p) => ({ name: p.name, hp: Math.round(p.hp), alive: p.alive, you: !!p.m.possessed, moving: this.moving(p.m), at: p.m.root.position.toArray().map((x) => Math.round(x * 10) / 10) })),
      seizing: this.seizing, rec: this.rec
    };
  }
}
