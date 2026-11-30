// Missions in the game (design/COMMAND.md phase 7): the patch of space she is in, what is in it, what is to be done
// there, and the long burn to the next. The rules are src/core/missions.mjs (`Mission`, headless; the format is at the
// top of that file); this is what puts them aboard:
//
// - **What is there** (`build`): each thing of the mission as a mesh in the world (`world`, main.mjs: a station, a
//   rock, a field of rocks, the derelict Meridian, a wreck, crates, a hauler, a lifeboat, a beacon), at its place from
//   the file (metres, the carrier at the origin as she arrives, nose -z), with a marker that keeps a few pixels on the
//   screen however far off it is. The opening's yard is main.mjs's own `dock`, already there; a mission without
//   `dock: true` hides it.
// - **The rules' world** (`world()`): ours (the carrier and every craft of the fleet, fleet.mjs, as the cheap model has
//   her or as you fly her), the foes (the raider and its bandits), whether a raid is on, the views you have opened, who
//   you are in, the orders given on the map. `frame(dt)` steps the mission on the game's own time (a paused map pauses
//   it) and does what it hands back: a raid (`ship.attack(from, { escorts })`: seen coming from far out, phase 1), a
//   line on the screen, resources credited, a load lost, a ship sunk.
// - **The space map** (space-map.mjs): `mapDraw` puts each thing on the map (a ring; gold where an objective wants it,
//   cyan to be surveyed), `orderFor(u, id)` is the order a right click on it gives the ship picked (salvage it, survey
//   it, escort it, or go near it), `thingCard` its card, `listHtml` the mission on the list card.
// - **Resources** (Homeworld's RUs): the crew sim's `s.resources` (crew-life.mjs; 1,500 to start), which pays for the
//   rooms you buy. Salvage brought home and objectives done add to it; repairs (carrier-repair.mjs `stores`: each job
//   pays `costs.repair` a second of its work before a drone or a party starts on it), ammunition, replacements for
//   lost craft and recruits come out of it (content/missions/index.json `costs`).
// - **The long burn** (`burnCard`, `light`): once a mission is complete, the burn out to the next. Her craft come home
//   first; you choose what to pay for (repairs, rounds, replacements, volunteers) as far as the resources go; then the
//   ship's clock runs forward `burn.days` with the crew living through it (the sim stepped a day at a time: they eat,
//   sleep, train, and the sick bay treats the hurt), the volunteers you took and the survivors you rescued come aboard
//   to be given jobs (the crew panel's Recruits), every repair paid for is done, and she arrives in the next patch of
//   space at the origin, at rest, for its briefing (`briefCard`). The last mission's burn has nowhere to go: free roam,
//   the random raids back.
// - **The cards**: the tracker (`#c-mission`: the mission, its objectives with their progress, the resources, and the
//   long burn's button once it is done), the briefing (`#c-brief`) and the burn (`#c-burn`).
//
// - **The Kiln** (design/HOT-WORK.md): a mission with `kiln` spawns that fleet (src/carrier/kiln.mjs) and keeps it in
//   its state (`st.kiln`, `Kiln.save`). A `kiln` thing is one of their ships: the rules follow her through `world.kiln`;
//   her own mesh and blip are the fleet's (the thing's mesh is only her marker lamp). Once her drive is out she is
//   boarded from her card on the map or a right click: the Shrike breaches her (a frigate with a collar: 12 marines,
//   prize.mjs `BREACH`), or a cutter docks with her. Taken, her hands surrender and the debrief card (`#c-debrief`,
//   content/kiln/debrief.json) says how it went, who is in the brig (`m.s.brig`) and how many hands sign on
//   (`m.s.joined`, recruits on the long burn).
// - **Prizes** (design/COMMAND.md phase 9, src/core/prize.mjs): a `prize` thing is her own layout built (`ships`, loaded
//   by main.mjs), tumbling slowly. A cutter picked and a right click on her: she flies to her port and holds there
//   (`board`, a fleet `salvage` step with `why: 'board'`); the rules dock her and fight the boarding cheaply. Her card
//   has "Go into the fight" (her page, through the cutter: `goFight`) and, once taken, Claim (a prize crew out of the
//   departments, `takeCrew`; she goes to a free berth she fits, else the frigate mooring, else alongside: `placeFor`,
//   drawn there, `voyage.prizes`) or Scuttle (her `value` paid, and she blows). What the cutter's and the prize's
//   pages did (voyage.prize) comes back into the mission at load (`fromPrize`).
//
// What is kept (voyage.mission, localStorage, across a page load and the crossing to a cutter): the mission, its
// state, the phase (brief, on, burn, end) and the ship's clock. The resources and the crew are the crew sim's own
// (voyage.crew). Her damage, rounds and raids are not kept across a page load (the carrier's never were). On a cutter's
// page the mission waits: it runs on the carrier's page only.
//
// Off (`campaign` false, nothing here runs and `ship.auto`'s random raids are as they were): on a scripted check's page
// (`hold=1`), with `?mission=0`, or on a ship without fighters. `?mission=<id>` starts mission <id> fresh. `?dc=0`
// keeps the mission's raids from coming (their objectives pass once their time has gone by).

import * as THREE from 'three';
import { Mission, KINDS, freshState, EVA_SECS } from '../core/missions.mjs';
import { loadVoyage, saveVoyage, setPrize, goAboard } from '../core/voyage.mjs';
import { PRIZE, BREACH, CheapBoarding, dockPose, crewFor, takeCrew, placeFor } from '../core/prize.mjs';
import { KILN_LAYOUTS } from '../core/kiln-layout.mjs';
import { fetchJson } from '../core/ship.mjs';
import { buildCarrier } from './layout.mjs';
import { hullBlast } from './hitfx.mjs';
import { lootMesh } from './eva.mjs';
import { station, derelict, asteroidField } from '../scenery.mjs';
import { freighter, pod } from '../ships.mjs';
import { mulberry } from '../util.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const km = (d) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(d < 10000 ? 1 : 0)} km`);
const v3 = (a, out = new THREE.Vector3()) => out.set(a[0], a[1], a[2]);
const DAY = 86400;
const _qs = new THREE.Quaternion(), _vs = new THREE.Vector3();
/** A marker's colours: wanted by an objective (to take, to bring home), to survey, there to be seen, done with. */
const MARK = { take: '#ffc850', scan: '#7dd8ff', ship: '#9fe0b0', plain: '#b8c2cc', done: '#5c6670' };
const SAVE_T = 5;

/** A marker that keeps its size on the screen (pixels, not metres) and blinks, so a thing reads from far off. */
let ringTex = null;
function ringTexture() {
  if (ringTex) return ringTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = '#ffffff';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(32, 32, 24, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(32, 32, 4, 0, Math.PI * 2);
  g.fill();
  ringTex = new THREE.CanvasTexture(c);
  ringTex.colorSpace = THREE.SRGBColorSpace;
  return ringTex;
}

/** Its own copies of the shared materials (the cutaway's planes go on the carrier's), darkened by `dim`. */
function ownMaterials(obj, dim = 1) {
  obj.traverse((o) => {
    if (!o.material) return;
    const one = (m) => {
      const n = m.clone();
      if (dim !== 1 && n.color && !n.emissive?.getHex?.()) n.color.multiplyScalar(dim);
      return n;
    };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  });
  return obj;
}

/** A lumpy rock `size` metres across. */
function rock(size, seed) {
  const r = mulberry(seed), geo = new THREE.IcosahedronGeometry(1, 3), p = geo.attributes.position, v = new THREE.Vector3();
  const bumps = [0, 1, 2, 3, 4].map(() => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let k = 1;
    for (const b of bumps) k += 0.16 * Math.max(0, v.dot(b)) ** 3 - 0.05;
    k *= 0.9 + 0.2 * r();
    p.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#8d9299', roughness: 0.95, metalness: 0.05, flatShading: true }));
  m.scale.setScalar(size / 2);
  m.rotation.set(r() * 6, r() * 6, r() * 6);
  return m;
}

/** A prize's layout `Lp` built as a mesh to look at (no systems, decks and machinery hidden), her centre of mass at the
 *  group's origin. */
export function prizeMesh(Lp) {
  const P = buildCarrier(Lp);
  for (const I of P.decks.values()) I.group.visible = false;
  P.machinery.visible = false;
  const g = new THREE.Group();
  g.add(P.obj);
  g.userData.P = P;
  return g;
}

/** The mesh for thing `T` (its kind's), not yet placed. `ships`: the prizes' layouts by id. */
function meshFor(T, seed, ships = {}) {
  const g = new THREE.Group();
  const r = mulberry(seed);
  if (T.kind === 'prize' && ships[T.ship]) {
    const m = prizeMesh(ships[T.ship]);
    g.add(m);
    g.userData.P = m.userData.P;
    g.userData.spin = new THREE.Vector3(0.25, 1, 0.12).normalize().multiplyScalar(((T.spin ?? 0.5) * Math.PI) / 180);
  } else if (T.kind === 'rock') g.add(rock(T.size ?? 120, seed));
  else if (T.kind === 'rocks') {
    const f = asteroidField(r, T.count ?? 14);
    f.scale.setScalar((T.radius ?? 1500) / 2700);
    g.add(f);
  } else if (T.kind === 'station') g.add(ownMaterials(station({ seed: 5 + (seed % 7) })));
  else if (T.kind === 'derelict') g.add(ownMaterials(derelict()));
  else if (T.kind === 'wreck') {
    const w = ownMaterials(freighter(), 0.45);
    w.rotation.set(0.5, 1.1, 2.4);
    g.add(w);
  } else if (T.take === 'eva' || T.kind === 'core' || T.kind === 'sensor' || T.kind === 'body') {
    // Small enough for a space walk (eva.mjs): the walk's own mesh, so it is the same thing from the map and from her lock.
    g.add(lootMesh(T.kind));
  } else if (T.kind === 'crates' || T.kind === 'lifeboat') {
    const n = T.kind === 'crates' ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const p = ownMaterials(pod({ core: T.kind === 'lifeboat' }));
      p.position.set((r() - 0.5) * 14, (r() - 0.5) * 8, (r() - 0.5) * 14);
      p.rotation.set(r() * 6, r() * 6, r() * 6);
      if (T.kind === 'lifeboat') p.scale.setScalar(1.6);
      g.add(p);
    }
  } else if (T.kind === 'hauler') g.add(ownMaterials(freighter()));
  else if (T.kind === 'beacon') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 6, 8), new THREE.MeshStandardMaterial({ color: '#9aa4ad', roughness: 0.6, metalness: 0.4 }));
    g.add(m);
  }
  // A light on it that blinks (and, from far off, the marker).
  const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(), color: MARK.plain, transparent: true, depthWrite: false, sizeAttenuation: false, opacity: 0.9 }));
  lamp.scale.set(0.022, 0.022, 1);
  lamp.renderOrder = 900;
  g.add(lamp);
  g.userData.lamp = lamp;
  return g;
}

export class Missions {
  /** `G` the game in hand (main.mjs); `data` the missions (`loadMissions`); `world` the group outside the ship; `dock`
   *  main.mjs's station; `mode()` the seat you are in; `start` a mission id to start fresh (`?mission=<id>`), or null;
   *  `campaign` false: nothing runs; `raids` false: the mission's raids never come (`?dc=0`). */
  constructor(G, { data, world, dock, mode, start = null, campaign = true, raids = true, ships = {} }) {
    Object.assign(this, { G, data, world, dock, mode, raids, ships });
    this.claimed = []; // the prizes claimed and where they lie: { rec, o (the mesh) }
    this.campaign = !!campaign && !!data?.index?.order?.length;
    this.costs = data?.index?.costs ?? {};
    this.views = new Set();
    this.meshes = new Map();
    this.started = false;
    this.saveT = SAVE_T;
    this.cardT = 0;
    this.html = {};
    this.log = []; // what happened, for tests and the card: { t, what }
    this.el = document.getElementById('c-mission');
    this.briefEl = document.getElementById('c-brief');
    this.burnEl = document.getElementById('c-burn');
    // The stocks she starts with are full: the burn fills them back to these.
    const g = G.guns;
    this.full = {
      tubes: g.tubeStock ?? 0,
      broad: Object.fromEntries(Object.entries(g.broad ?? {}).map(([k, b]) => [k, b.stock])),
      rail: g.rail?.stock != null ? { one: g.rail.stock } : Object.fromEntries(Object.entries(g.rail ?? {}).map(([k, b]) => [k, b.stock])),
      pdcs: (g.pdcs ?? []).map((p) => p.stock),
      turrets: (g.turrets ?? []).map((t) => t.stock)
    };
    if (!this.campaign) return;
    // What was kept: the mission she is in, or the opening.
    const v = loadVoyage();
    let st = v.mission?.v === 1 && v.mission.campaign ? v.mission : null;
    if (start && data.byId.has(start)) st = null;
    if (st && !data.byId.has(st.id)) st = null;
    const id = st?.id ?? (start && data.byId.has(start) ? start : data.index.order[0]);
    this.st = st ?? { v: 1, campaign: true, id, phase: 'brief', s: null, clock: null, burn: null };
    this.M = data.byId.get(this.st.id);
    this.m = new Mission(this.M, this.st.s);
    this.st.s = this.m.s;
    // The ship's clock goes on from where the voyage left it (the long burns moved it on).
    if (this.st.clock != null && G.routine && this.st.clock > G.routine.t) G.routine.setTime(this.st.clock);
    this.build();
    this.fromHolds();
    this.debriefLoad ??= fetchJson('content/kiln/debrief.json').then((d) => (this.debriefText = d)).catch(() => null);
    this.debriefEl = document.getElementById('c-debrief');
    // A Kiln ship's boarding (her own page, boarding.mjs) comes in once her fleet is back: its claim or scuttle is
    // done to her unit.
    const kilnRec = !!loadVoyage().prize?.kiln;
    if (!kilnRec) this.fromPrize();
    this.buildClaimed();
    this.kilnUp();
    if (kilnRec) this.fromPrize();
    this.debriefEl?.addEventListener('pointerdown', (e) => e.target.closest('[data-do="close"]') && ((this.debriefEl.hidden = true), e.stopPropagation()));
    // Repairs are paid for out of the resources (carrier-repair.mjs `paid`).
    if (G.repair) G.repair.stores = (t) => this.spend(Math.max(this.costs.repairMin ?? 10, (this.costs.repair ?? 0.5) * (t.T ?? 0)), `repair: ${t.part?.name ?? t.name ?? 'a job'}`);
    // Recruits come on the long burn now, not on R.
    if (G.crewPanel) G.crewPanel.recruitBlock = () => (this.st.phase === 'end' ? null : 'Recruits come aboard between missions, on the long burn.');
    this.hookCards();
    addEventListener('pagehide', () => this.save());
  }

  /** What a cutter's crew stowed in her hold on a space walk (eva.mjs, voyage.mjs `eva`): each into her load
   *  (core/missions.mjs `walked`), credited once she is parked aboard, as anything salvaged is. The record is cleared. */
  fromHolds() {
    const v = loadVoyage();
    if (!v.eva) return;
    let any = false;
    for (const [key, rec] of Object.entries(v.eva)) {
      const [host, berth] = key.split('/');
      if (host !== this.G.ship_id || !rec?.hold?.length) continue;
      for (const id of rec.hold) if (this.m.walked(id, `cutter-${berth}`)) this.log.push({ t: this.m.s.t, what: `walked: ${id} (cutter-${berth})` });
      rec.hold = [];
      rec.things = [];
      any = true;
    }
    if (any) saveVoyage(v);
  }

  /** The things only a space walk takes (`take: "eva"`), still here, within `r` m of world point `at`: as fleet.mjs's
   *  crossing hands them to a cutter's page ({ id, kind, name, value, p, v }, against the carrier). */
  evaThings(at, r) {
    if (!this.m) return [];
    const { C, body } = this.G;
    C.obj.updateMatrixWorld(true);
    const qi = C.frame.getWorldQuaternion(new THREE.Quaternion()).invert();
    const out = [];
    for (const T of this.M.things ?? []) {
      if (T.take !== 'eva' || !this.m.here(T.id)) continue;
      const p = this.posOfThing(T.id);
      if (p.distanceTo(at) > r) continue;
      const v = this.velOfThing(T.id).sub(body.vel).applyQuaternion(qi);
      const r3 = (a) => a.toArray().map((x) => Math.round(x * 1000) / 1000);
      out.push({ id: T.id, kind: T.kind, name: T.name, value: T.value ?? 0, p: r3(C.frame.worldToLocal(p.clone())), v: r3(v) });
    }
    return out;
  }

  /** The mission's raids are its own: `ship.auto`'s random ones wait (main.mjs) until the written missions are done. */
  get holdsRaids() {
    return this.campaign && this.st?.phase !== 'end';
  }

  // --- the patch of space ---------------------------------------------------------------------------------------------

  /** The meshes of this mission's things, in the world; the yard's dock shown only where the mission has it. */
  build() {
    for (const o of this.meshes.values()) if (o !== this.dock) this.world.remove(o);
    this.meshes.clear();
    if (this.dock) this.dock.visible = !!this.M.dock;
    (this.M.things ?? []).forEach((T, i) => {
      let o;
      if (T.dock && this.dock) {
        o = this.dock;
        if (!o.userData.lamp) {
          const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(), color: MARK.plain, transparent: true, depthWrite: false, sizeAttenuation: false, opacity: 0.9 }));
          lamp.scale.set(0.022, 0.022, 1);
          lamp.renderOrder = 900;
          o.add(lamp);
          o.userData.lamp = lamp;
        }
      } else {
        o = meshFor(T, 11 + i * 37 + this.M.id.length, this.ships);
        o.name = `mission-${T.id}`;
        o.position.copy(v3(T.at));
        if (T.path) o.lookAt(v3(T.path));
        this.world.add(o);
      }
      this.meshes.set(T.id, o);
    });
    this.place();
  }

  /** Each thing where the rules have it, shown or not, and its marker's colour. */
  place(time = 0) {
    for (const [id, o] of this.meshes) {
      const T = this.m.thing(id), p = this.m.posOf(id), st = this.m.s.things[id];
      if (!T.dock) o.position.set(p.x, p.y, p.z);
      o.visible = !!st?.shown && !st.gone && (st.hull > 0 || !T.path);
      if (o.userData.P) {
        // A prize: tumbling slowly where she drifts; her materials are shared with the ship's, which the cutaway clips.
        const w = o.userData.spin, wl = w.length(), dt = Math.max(0, time - (o.userData.t ?? time));
        o.userData.t = time;
        if (wl > 0 && dt > 0 && dt < 1) o.quaternion.multiply(_qs.setFromAxisAngle(_vs.copy(w).divideScalar(wl), wl * dt));
        if (this.mode?.() === 'cutaway') o.visible = false;
      }
      const lamp = o.userData.lamp;
      if (!lamp) continue;
      const kind = this.markOf(id);
      lamp.material.color.set(MARK[kind]);
      lamp.material.opacity = kind === 'done' ? 0.35 : 0.55 + 0.4 * (Math.sin(time * 3 + id.length) > 0 ? 1 : 0.4);
    }
  }

  /** What a thing's marker says: take (an objective wants it brought home, or it is worth something), scan (an open
   *  survey wants it), ship (a ship of the mission's), plain, or done (nothing more wanted of it). */
  markOf(id) {
    const m = this.m, T = m.thing(id);
    if (m.wanted(id)) return 'take';
    const open = (this.M.objectives ?? []).filter((O) => m.open(O));
    if (open.some((O) => O.kind === 'scan' && O.thing === id)) return 'scan';
    if (open.some((O) => (O.kind === 'escort' || O.kind === 'rescue') && O.thing === id)) return 'ship';
    if (open.some((O) => O.kind === 'board' && O.thing === id)) return 'take';
    if ((this.M.objectives ?? []).some((O) => O.thing === id || O.things?.includes(id))) return 'done';
    return KINDS[T.kind]?.ship ? 'ship' : 'plain';
  }

  /** Where thing `id` is now (world). */
  posOfThing(id, out = new THREE.Vector3()) {
    const k = this.liveKiln(id);
    if (k) return out.copy(k.obj.position);
    const p = this.m?.posOf(id);
    return p ? out.set(p.x, p.y, p.z) : null;
  }

  velOfThing(id, out = new THREE.Vector3()) {
    const k = this.liveKiln(id);
    if (k) return out.copy(k.body.vel);
    const v = this.m?.velOf(id) ?? { x: 0, y: 0, z: 0 };
    return out.set(v.x, v.y, v.z);
  }

  /** A Kiln ship's unit (kiln.mjs) while their fleet still flies her: where she is now, not where the rules last saw
   *  her (they are not stepped while the briefing is up, and round to the decimetre). Null once she is a prize. */
  liveKiln(id) {
    const T = this.m?.byThing.get(id);
    if (T?.kind !== 'kiln' || this.m.s.things[id]?.prize) return null;
    const u = this.G.kiln?.units.find((x) => x.id === T.unit);
    return u && !['jumped', 'broken', 'destroyed'].includes(u.state) ? u : null;
  }

  // --- the rules' world -----------------------------------------------------------------------------------------------

  /** A raid is on: seen coming, or a raider in reach. */
  raidOn() {
    const R = this.G.guns.raider;
    return !!this.G.ship.inbound || !!(R && !R.gone && !R.dead && !R.target);
  }

  rulesWorld() {
    const { G } = this, F = G.fleet;
    return {
      ours: () => {
        const out = [{ id: 'carrier', kind: 'carrier', p: G.C.obj.position, v: G.body.vel, out: false, parked: false, lost: false }];
        for (const g of F?.groups ?? []) {
          for (const c of g.crafts) {
            const p = c.pos(new THREE.Vector3());
            const v = c.real && G.fighter?.body ? G.fighter.body.vel : c.out && c.s ? c.s.v : G.body.vel;
            const st = g.step, breach = g.kind === 'frigate' && !!g.berth?.P?.L?.collar && this.m.s.collar !== 'wrecked';
            out.push({ id: c.id, kind: c.kind, p, v, out: c.out, parked: c.state === 'parked', lost: c.state === 'lost', board: st?.move === 'salvage' && st.why === 'board' ? st.thing : null, ...(breach ? { breach, party: BREACH.party } : {}) });
          }
        }
        return out;
      },
      foes: () => (F?.foes() ?? []).filter((f) => f.kind === 'raider' || f.kind === 'bandit').map((f) => ({ kind: f.kind, p: f.p })),
      kiln: (unit) => {
        const u = G.kiln?.units.find((x) => x.id === unit);
        return u ? { kind: u.kind, p: u.obj.position, v: u.body.vel, state: u.state, wardens: u.crew.wardens, hands: u.crew.hands, lostHands: u.lost.hands } : null;
      },
      raidOn: this.raidOn(),
      views: this.views,
      possessed: !!G.possession?.cur,
      ordered: new Set((F?.log ?? []).filter((l) => l.move).map((l) => l.move))
    };
  }

  /** Off the start screen (main.mjs `go('free')`, or a page opened at a place): the briefing, if it is due. */
  begin() {
    if (!this.campaign) return;
    this.started = true;
    if (this.st.phase === 'brief') this.briefCard();
    else if (this.st.phase === 'burn') this.burnCard();
  }

  /** Each tick (main.mjs, after the fleet): the views you have opened, the rules, what they hand back, the meshes. */
  frame(dt, time = 0) {
    if (!this.campaign) return;
    this.ticked = true;
    this.looked();
    if (this.started && this.st.phase === 'on') {
      for (const a of this.m.step(dt, this.rulesWorld())) this.act(a);
      if (this.m.complete && !this.st.doneSaid) {
        this.st.doneSaid = true;
        this.note(`${this.M.name}: done. The long burn is yours when you are ready (the mission card).`, 8);
        this.save();
      }
    }
    this.place(time);
    if ((this.saveT -= dt) <= 0) this.save();
  }

  /** The views you have opened (the objectives that teach them). */
  looked() {
    const { G } = this;
    if (this.mode?.() === 'cutaway') this.views.add('cutaway');
    if (G.space?.on) this.views.add('space');
    if (G.crewPanel?.open) this.views.add('crew');
  }

  /** Does what the rules handed back. */
  act(a) {
    const { G } = this;
    if (a.do === 'raid') {
      this.log.push({ t: this.m.s.t, what: `raid ${a.id} from ${a.from}` });
      if (this.raids) G.ship.attack(a.from, { escorts: a.escorts });
      else this.note('(A raid was due: raids are off on this page.)');
    } else if (a.do === 'say') this.note(a.text, 8);
    else if (a.do === 'reveal') this.note(`CIC: new contact, ${this.m.thing(a.thing)?.name ?? 'something'}, on the map.`);
    else if (a.do === 'credit') {
      this.earn(a.n);
      this.note(`+${a.n} resources: ${a.why}.`, 4);
    } else if (a.do === 'done') this.log.push({ t: this.m.s.t, what: `done ${a.O.id}` });
    else if (a.do === 'failed') (this.log.push({ t: this.m.s.t, what: `failed ${a.O.id}` }), this.note(`Failed: ${a.O.text}`, 6));
    else if (a.do === 'taken') this.note(`${this.m.thing(a.thing)?.name} taken aboard ${G.fleet?.craft(a.by)?.name ?? a.by}: bring her home.`, 5);
    else if (a.do === 'lost') this.note(`${this.m.thing(a.thing)?.name} is lost with ${G.fleet?.craft(a.by)?.name ?? a.by}.`, 6);
    else if (a.do === 'survivors') this.note(`${a.n} survivors aboard. They will want work: they come to the jobs board on the long burn.`, 6);
    else if (a.do === 'sunk') this.note(`The ${this.m.thing(a.thing)?.name ?? 'ship'} is gone.`, 6);
    else if (a.do === 'docked' && a.breach) (this.unitOf(a.thing) && (this.unitOf(a.thing).boarded = true), this.note(`The Shrike's collar is through ${this.theOf(a.thing)}'s hull: twelve marines are going in.`, 6));
    else if (a.do === 'docked') (this.unitOf(a.thing) && (this.unitOf(a.thing).boarded = true), this.note(`${G.fleet?.craft(a.by)?.name ?? 'The cutter'} is docked with ${this.theOf(a.thing)}: her crew are going across. (Her card: join the fight.)`, 6));
    else if (a.do === 'escaped') this.note(`${this.capOf(a.thing)} ${a.how === 'jumped' ? 'has jumped: she is gone' : a.how === 'broken' ? 'has broken up: no prize now' : 'is destroyed'}.`, 7);
    else if (a.do === 'debrief') (this.log.push({ t: this.m.s.t, what: `debrief ${a.thing}: ${a.word}, ${a.down} down, ${a.joined} of ${a.hands} join` }), this.debriefCard(a));
    else if (a.do === 'boarded') this.note(`${this.capOf(a.thing)} is taken. Claim her or scuttle her: her card on the map.`, 7);
    else if (a.do === 'repelled') this.note(`The boarders are thrown back off ${this.theOf(a.thing)}. The cutter docks again and her crew go back in.`, 6);
    else if (a.do === 'claimed') (this.note(`${this.capOf(a.thing)} is claimed: her prize crew are aboard.`, 6), this.unitOf(a.thing) && (this.unitOf(a.thing).state = 'taken'));
    else if (a.do === 'scuttled' && this.unitOf(a.thing)) (this.note(`${this.capOf(a.thing)} is stripped and scuttled.`, 6), G.kiln.destroyed(this.unitOf(a.thing), { quiet: true }));
    else if (a.do === 'scuttled') this.blowMesh(a.thing);
    this.cardHtml = null;
  }

  note(text, secs = 5) {
    this.last = text;
    this.G.say?.(text, secs);
  }

  // --- resources -----------------------------------------------------------------------------------------------------

  get resources() {
    return this.G.crew?.sim?.s.resources ?? (this.st.bank ??= 1500);
  }

  earn(n) {
    if (this.G.crew?.sim) this.G.crew.sim.s.resources += n;
    else this.st.bank = this.resources + n;
  }

  /** Pays `n` if there is that much: true, or false and nothing paid. */
  spend(n, why = '') {
    n = Math.ceil(n);
    if (this.resources < n) return false;
    this.earn(-n);
    if (why) this.log.push({ t: this.m?.s.t ?? 0, what: `-${n} ${why}` });
    return true;
  }

  // --- the space map -------------------------------------------------------------------------------------------------

  /** Each thing on the map (space-map.mjs `draw`), as a ring with its name and what is wanted of it. */
  mapDraw(map, planeY) {
    if (!this.campaign || !this.m) return;
    for (const { rec, o } of this.claimed) map.blip(o.position, planeY, { kind: 'mark', id: `prize:${rec.id}`, col: MARK.ship, size: 5, shape: 'ring', label: rec.name, sub: `prize · ${rec.place?.kind === 'mooring' ? 'moored' : rec.place?.kind ?? ''}` });
    const C0 = this.G.C.obj.position;
    for (const T of this.M.things ?? []) {
      if (T.kind === 'kiln') {
        // Her blip is the fleet's foe (fleet.mjs `foes`, kiln.mjs); claimed, she is ours: a prize ring where she drifts.
        const u = this.G.kiln?.units.find((x) => x.id === T.unit);
        if (u?.state === 'taken') map.blip(u.obj.position, planeY, { kind: 'mark', id: `prize:${T.id}`, col: MARK.ship, size: 6, shape: 'ring', label: T.name, sub: 'prize · her prize crew aboard' });
        continue;
      }
      if (!this.m.here(T.id) && !(T.path && this.m.s.things[T.id]?.shown)) continue;
      const p = this.posOfThing(T.id), kind = this.markOf(T.id);
      const sub = [km(p.distanceTo(C0)), this.wantText(T.id)].filter(Boolean).join(' · ');
      map.blip(p, planeY, { kind: 'thing', id: `m:${T.id}`, col: MARK[kind], size: T.kind === 'rocks' ? 7 : 5, shape: 'ring', label: T.name, sub, vel: T.path ? this.velOfThing(T.id).sub(this.G.body.vel) : null, r: T.radius ?? 20 });
    }
  }

  /** What is wanted of thing `id`, in a few words. */
  wantText(id) {
    const m = this.m, T = m.thing(id), st = m.s.things[id];
    const O = (this.M.objectives ?? []).find((o) => m.open(o) && (o.thing === id || o.things?.includes(id)));
    if (st?.gone && !st.credited) return 'aboard: bring her home';
    if (T.kind === 'prize' || (T.kind === 'kiln' && !(O?.kind === 'scan'))) return this.boardText(id);
    if (O?.kind === 'scan') return `survey: ${Math.round(m.progress(O) * 100)}%`;
    if (O?.kind === 'escort') return `escort · hull ${Math.round(st.hull)}%`;
    if (m.wanted(id) && T.take === 'eva') return `a space walk from a cutter${m.s.work[id] ? ` · ${Math.round((m.s.work[id] / (T.secs ?? EVA_SECS)) * 100)}%` : ''}`;
    if (m.wanted(id)) return `${T.take === 'cutter' ? 'a cutter' : T.take === 'fighter' ? 'a fighter' : 'a fighter or a cutter'} to take it${m.s.work[id] ? ` · ${Math.round((m.s.work[id] / (T.secs ?? 15)) * 100)}%` : ''}`;
    return '';
  }

  /** The order a right click on thing `id` gives unit `u` (space-map.mjs): salvage it, survey it, escort it, or go
   *  near it. Null, with a line said, when `u` can do nothing with it. */
  orderFor(u, id) {
    const m = this.m, T = m?.thing(id), F = this.G.fleet;
    if (!T) return null;
    const p = this.posOfThing(id);
    const near = (d) => {
      const from = F.posOfUnit(u.id) ?? this.G.C.obj.position.clone();
      const off = from.clone().sub(p);
      if (off.lengthSq() < 1) off.set(1, 0, 0);
      return p.clone().add(off.setLength(d));
    };
    if (u.kind === 'carrier') return { move: 'move', at: near(Math.max(1500, (T.radius ?? 0) + 1500)) };
    if (T.kind === 'kiln') return this.kilnOrder(u, id);
    if (T.kind === 'prize' && !m.s.things[id]?.prize && !(this.M.objectives ?? []).some((O) => O.kind === 'scan' && O.thing === id && m.open(O))) {
      // A ship adrift to board: a cutter to her port (prize.mjs `dockPose`), where the rules dock her.
      if (u.kind !== 'cutter') return this.note(`${this.capOf(id)}: boarding her wants a cutter.`), null;
      return { move: 'salvage', thing: id, why: 'board', off: this.dockOff(id, u) };
    }
    const open = (this.M.objectives ?? []).filter((O) => m.open(O));
    if (T.path && open.some((O) => O.kind === 'escort' && O.thing === id)) return { move: 'escort', of: `m:${id}` };
    if (m.wanted(id)) {
      const k = u.kind === 'cutter' ? 'cutter' : 'fighter';
      if (!m.takes(T, k)) return this.note(`${T.name}: that wants ${T.take === 'eva' ? 'a cutter: it is a space walk' : T.take === 'cutter' ? 'a cutter' : 'a fighter'}.`), null;
      // A space walk's thing: she holds 30 m off it, and her crew go out on the lanyard (eva.mjs, the cheap fleet's
      // `secs` alongside).
      if (T.take === 'eva') {
        const from = F.posOfUnit(u.id) ?? this.G.C.obj.position.clone();
        const off = from.clone().sub(p);
        if (off.lengthSq() < 1) off.set(1, 0, 0);
        return { move: 'salvage', thing: id, why: 'take', off: off.setLength(30) };
      }
      return { move: 'salvage', thing: id, why: 'take' };
    }
    const scan = open.find((O) => O.kind === 'scan' && O.thing === id);
    if (scan) {
      const from = F.posOfUnit(u.id) ?? this.G.C.obj.position.clone();
      const off = from.clone().sub(p);
      if (off.lengthSq() < 1) off.set(1, 0, 0);
      return { move: 'salvage', thing: id, why: 'scan', off: off.setLength(Math.min(800, (scan.reach ?? 2000) * 0.45)) };
    }
    return { move: 'move', at: near(Math.max(400, (T.radius ?? 0) + 400)) };
  }

  /** Whether step `s` (a `salvage`) is done with: the thing taken, or its survey done. */
  doneWith(s) {
    const m = this.m;
    if (!m?.thing(s.thing)) return true;
    if (s.why === 'board') return !!m.s.things[s.thing]?.prize || !m.here(s.thing);
    if (s.why === 'take') return !m.here(s.thing) || !m.wanted(s.thing);
    return !(this.M.objectives ?? []).some((O) => O.kind === 'scan' && O.thing === s.thing && m.open(O));
  }

  /** Whether any of group `g`'s craft carries something home. */
  carrying(g) {
    return g.crafts.some((c) => this.m?.s.carry[c.id]?.length);
  }

  /** Its name after "the" (fleet.mjs's orders: "escort the Lantern"). */
  thingName(id) {
    return (this.m?.thing(id)?.name ?? id).replace(/^the /i, '');
  }

  /** The card of thing `id` on the map. */
  thingCard(id, map) {
    const m = this.m, T = m?.thing(id);
    if (!T) return null;
    const p = this.posOfThing(id), F = this.G.fleet;
    const groups = F.groups.filter((g) => g.crafts.some((c) => c.state !== 'lost'));
    const what = this.wantText(id) || { prize: 'a ship adrift', rock: 'a rock', rocks: 'a field of rocks', station: 'a station', derelict: 'a derelict', wreck: 'a wreck', crates: 'crates adrift', hauler: 'a ship', lifeboat: 'a lifeboat', beacon: 'a beacon', core: 'a data core', sensor: 'a sensor pod', body: 'a body' }[T.kind];
    const worth = T.kind === 'prize' ? this.prizeRows(id) : T.value ? `<div class="m-row"><span class="m-lbl">Worth</span>${T.value} resources brought home</div>` : T.survivors ? `<div class="m-row"><span class="m-lbl">Aboard</span>${T.survivors} people</div>` : '';
    return `${map.head(T.name, `${km(p.distanceTo(this.G.C.obj.position))} from the carrier · ${esc(what)}`, MARK[this.markOf(id)])}
      ${worth}
      <div class="m-row"><span class="m-lbl">Send</span>${groups.map((g) => `<button class="small" data-do="thingWith" data-id="${esc(g.id)}">${esc(g.short)}</button>`).join('')}<button class="small" data-do="thingWith" data-id="carrier">Carrier</button></div>
      <div class="m-note">${esc(this.howTo(T))}</div>`;
  }

  howTo(T) {
    if (T.kind === 'prize') return `A ship adrift with her crew aboard. Pick a cutter and right-click her: the cutter docks with her port and her crew (three) go across to take her. Join the fight from here, or let it be fought. Taken, claim her (a prize crew from the departments) or scuttle her (${T.value ?? 0} resources).`;
    if (KINDS[T.kind]?.take && T.take === 'eva') return `Too small and loose for any craft's doors: send a cutter. She holds 30 m off it for ${T.secs ?? 90} s while a hand goes out on the lanyard and brings it to her lock, then comes home with it. Or go across to her (her crew's card) and walk out for it yourself. It counts once she is back aboard.`;
    if (KINDS[T.kind]?.take && T.take) return `To take it: send ${T.take === 'cutter' ? 'a cutter' : T.take === 'fighter' ? 'a fighter' : 'a flight or a cutter'}; she holds alongside for ${T.secs ?? 15} s, then comes home with it. It counts once she is back aboard.`;
    if (T.path) return 'A ship under way: escort her and keep the raiders off.';
    if (KINDS[T.kind]?.scan) return 'Send a ship within range of it to survey it.';
    return '';
  }

  // --- prizes (design/COMMAND.md phase 9) -----------------------------------------------------------------------------

  theOf(id) {
    const n = this.m?.thing(id)?.name ?? 'her';
    return /^the /i.test(n) ? n.replace(/^The /, 'the ') : n;
  }

  capOf(id) {
    const t = this.theOf(id);
    return t[0].toUpperCase() + t.slice(1);
  }

  /** Where boarding prize `id` stands, in a few words. */
  boardText(id) {
    const m = this.m, st = m.s.things[id], b = st?.board;
    if (st?.prize) return st.prize;
    if (st?.end) return st.end === 'jumped' ? 'jumped: gone' : st.end === 'broken' ? 'broken up' : 'destroyed';
    if ((this.M.objectives ?? []).some((O) => O.kind === 'scan' && O.thing === id && m.open(O))) return 'survey her first';
    const kiln = m.thing(id).kind === 'kiln';
    if (kiln && !b && st?.ks !== 'adrift') return st?.ks === 'run' ? 'running for her jump point: stop her drive' : 'stop her drive, then board her';
    if (!b) return kiln ? 'adrift: the Shrike to breach her' : 'a cutter to dock with her';
    if (b.phase === 'docking') return `${b.breach ? 'breaching' : 'docking'} · ${Math.round((b.dockT / (b.breach ? BREACH.secs : PRIZE.secs)) * 100)}%`;
    if (b.phase === 'fight') return `boarding · her crew ${m.foesDown(id)} down`;
    if (b.phase === 'taken') return 'taken: claim or scuttle';
    return 'repelled: docking again';
  }

  /** The prize's card's own rows: the boarding, and Claim and Scuttle once she is taken. */
  prizeRows(id) {
    const m = this.m, T = m.thing(id), b = m.boarding(id), Lp = this.ships[T.ship];
    const need = Lp ? crewFor(Lp) : null;
    const rows = [`<div class="m-row"><span class="m-lbl">Aboard</span>${T.crew ?? '?'} of her crew · scuttled, ${T.value ?? 0} resources</div>`];
    if (b?.fight) {
      const f = new CheapBoarding({ state: b.fight });
      rows.push(`<div class="m-row"><span class="m-lbl">Boarding</span>her crew ${f.foesUp} of ${f.s.down.length} up · boarders ${f.partyUp} of ${f.s.hits.length} up</div>`);
    }
    if (b && (b.phase === 'fight' || b.phase === 'taken')) rows.push(`<div class="m-row"><button class="small" data-do="boardGo" title="Her page, through the cutter docked to her: the airlock card">${b.phase === 'fight' ? 'Join the fight' : 'Go aboard her'}</button></div>`);
    if (b?.phase === 'taken' && !m.s.things[id]?.prize) {
      const crew = need ? Object.entries(need.need).map(([d, n]) => `${n} ${d}`).join(', ') : '';
      rows.push(`<div class="m-row"><button class="small primary" data-do="prize" data-how="claim" title="A prize crew from the departments: ${esc(crew)}">Claim her (${need?.n ?? '?'} crew)</button><button class="small" data-do="prize" data-how="scuttle">Scuttle her (+${T.value ?? 0})</button></div>`);
    }
    return rows.join('');
  }

  /** Where cutter `u` holds, docked with prize `id`: her centre of mass against the prize's (world). */
  dockOff(id, u) {
    const o = this.meshes.get(id), P = o?.userData.P, Lp = this.ships[this.m.thing(id).ship];
    const Lc = u?.berth?.P?.L ?? this.G.fleet?.groups.find((g) => g.kind === 'cutter')?.berth?.P?.L;
    if (!P || !Lc || !Lp) return new THREE.Vector3(-12, 0, 0);
    const pose = dockPose(Lc, Lp), qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), pose.yaw);
    return new THREE.Vector3(...Lc.com).applyQuaternion(qy).add(new THREE.Vector3(...pose.p)).sub(new THREE.Vector3(...Lp.com)).applyQuaternion(o.quaternion);
  }

  /** The voyage's record of prize `id` for cutter group `g`'s page: where she is (the carrier's frame), how the boarding
   *  stands, and, if docked, where the cutter lies (`out`, ten numbers as fleet.mjs `crossTo` writes them). */
  prizeFor(g, id = g?.step?.why === 'board' ? g.step.thing : null) {
    const m = this.m, T = m?.thing(id), o = this.meshes.get(id);
    if (!T || T.kind !== 'prize' || !o) return null;
    const { C } = this.G;
    C.obj.updateMatrixWorld(true);
    const qc = C.frame.getWorldQuaternion(new THREE.Quaternion()), qi = qc.clone().invert();
    const p = C.frame.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
    const q = qi.clone().multiply(o.quaternion);
    const b = m.boarding(id), docked = !!b && b.phase !== 'docking';
    const rec = {
      id, ship: T.ship, name: T.name, p: p.toArray(), q: q.toArray(), w: o.userData.spin.toArray(), by: `${this.G.ship_id}/${g.berth.spec.id}`,
      state: !b || b.phase === 'docking' ? 'adrift' : b.phase === 'taken' ? 'taken' : b.phase === 'repelled' ? 'repelled' : 'fight',
      docked, fight: b?.fight ?? null, decide: null
    };
    let out = null;
    if (docked) {
      const off = this.dockOff(id, g).applyQuaternion(qi), Lc = g.berth.P.L, Lp = this.ships[T.ship];
      const pose = dockPose(Lc, Lp), qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), pose.yaw);
      const qq = q.clone().multiply(qy);
      out = [...p.clone().add(off).toArray(), 0, 0, 0, ...qq.toArray()].map((x) => Math.round(x * 1000) / 1000).join(',');
    }
    return { rec, out };
  }

  /** "Go into the fight" on her card: her page, through the cutter docked to her (boarding.mjs). */
  goFight(id) {
    const b = this.m.boarding(id), grp = b && this.G.fleet?.unit(b.by);
    if (!grp?.berth) return this.note('No cutter is docked with her.');
    const P = this.prizeFor(grp, id);
    setPrize(P.rec);
    goAboard(P.rec.ship, { host: grp.berth.spec.ship, docked: 1, board: id, from: grp.berth.spec.id, home: this.G.ship_id }, { line: `Across into ${this.theOf(id)}, through ${grp.name.toLowerCase()}.` });
  }

  /** Claim or scuttle prize `id` (her card's buttons). */
  decidePrize(id, how) {
    const m = this.m, T = m.thing(id);
    if (m.boarding(id)?.phase !== 'taken' || m.s.things[id]?.prize) return;
    if (how === 'claim') {
      const Lp = this.ships[T.ship];
      const sim = this.G.crew?.sim;
      const need = T.kind === 'kiln' ? this.kilnCrew(id) : Lp ? crewFor(Lp).need : null;
      if (sim && need) {
        const got = takeCrew(sim, need, `the prize crew of ${this.theOf(id)}`);
        if (!got.ok) return this.note(`Not enough hands for her prize crew: short in ${got.short.join(', ')}.`, 6);
      }
      for (const a of m.decide(id, 'claim')) this.act(a);
      if (T.kind !== 'kiln') this.claim(id);
    } else for (const a of m.decide(id, 'scuttle')) this.act(a);
    this.save();
  }

  /** Where a claimed prize goes (prize.mjs `placeFor`): noted in the voyage and drawn there. */
  claim(id) {
    const T = this.m.thing(id), Lp = this.ships[T.ship], F = this.G.fleet;
    const v = loadVoyage();
    v.prizes ??= [];
    const cutters = F?.groups.filter((g) => g.kind === 'cutter') ?? [];
    const free = cutters.filter((g) => g.crafts.every((c) => c.state === 'lost')).map((g) => g.berth.spec.id);
    const envelopes = Object.fromEntries(cutters.map((g) => [g.berth.spec.ship, g.berth.P?.L?.envelope?.size]).filter(([, e]) => e));
    // A mooring is taken by a prize already there, or by the frigate that lies at it (moorings.mjs) unless she is lost.
    const frigates = F?.groups.filter((g) => g.kind === 'frigate' && g.crafts.some((c) => c.state !== 'lost')).map((g) => g.mooring) ?? [];
    const taken = [...v.prizes.filter((x) => x.place?.kind === 'mooring').map((x) => x.place.id), ...frigates];
    const place = Lp ? placeFor(Lp, this.G.L, { free, envelopes, taken }) : { kind: 'alongside', id: null };
    const rec = { id: `${this.M.id}/${id}`, ship: T.ship, name: T.name, place };
    v.prizes.push(rec);
    if (v.prize?.id === id) v.prize = null;
    saveVoyage(v);
    this.addClaimed(rec);
    const where = place.kind === 'mooring' ? `the frigate mooring, to ${this.G.L.moorings?.find((m) => m.id === place.id)?.out < 0 ? 'port' : 'starboard'}` : place.kind === 'berth' ? `the ${place.id.replace('berth-', '').replace('-', ' ')} berth` : 'alongside';
    this.note(`${this.capOf(id)}'s prize crew bring her in to ${where}.`, 6);
  }

  /** The prizes claimed (voyage.prizes), drawn where they lie. */
  buildClaimed() {
    for (const rec of loadVoyage().prizes ?? []) this.addClaimed(rec);
  }

  addClaimed(rec) {
    const Lp = this.ships[rec.ship];
    if (!Lp || this.claimed.some((c) => c.rec.id === rec.id)) return;
    const o = prizeMesh(Lp);
    o.name = `prize-${rec.id}`;
    this.world.add(o);
    this.claimed.push({ rec, o });
    this.placeClaimed();
  }

  /** Each claimed prize at her place in the carrier's frame: the mooring's `at` and `yaw`, a berth's, or alongside. */
  placeClaimed() {
    const { C, L } = this.G;
    if (!this.claimed.length) return;
    C.obj.updateMatrixWorld(true);
    const qc = C.frame.getWorldQuaternion(_qs);
    for (const { rec, o } of this.claimed) {
      const pl = rec.place ?? {};
      const spot = pl.kind === 'mooring' ? L.moorings?.find((x) => x.id === pl.id) : pl.kind === 'berth' ? L.berths?.find((x) => x.id === pl.id) : null;
      const at = spot?.at ?? [L.envelope?.max?.[0] + 60 || 120, 0, 0];
      o.position.copy(C.frame.localToWorld(_vs.fromArray(at)));
      o.quaternion.copy(qc).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spot?.yaw ?? 0));
      o.visible = this.mode?.() !== 'cutaway';
    }
  }

  /** Scuttled: blasts along her, and she is gone (the rules hide her). */
  blowMesh(id) {
    const o = this.meshes.get(id), P = o?.userData.P;
    this.note(`${this.capOf(id)} is stripped and scuttled.`, 6);
    if (!P || !o.visible) return;
    const B = this.G.C?.blazes?.in(this.world), Lp = P.L;
    o.updateMatrixWorld(true);
    for (let i = 0; i < 5; i++) {
      const z = Lp.envelope.min[2] + ((i + 0.5) / 5) * (Lp.envelope.max[2] - Lp.envelope.min[2]);
      const p = P.frame.localToWorld(new THREE.Vector3(0, 0, z));
      const out = new THREE.Vector3(i % 2 ? 1 : -1, 0.4, 0).applyQuaternion(o.quaternion).normalize();
      setTimeout(() => B && hullBlast(B, p, out, 4, 0.6), i * 260);
    }
  }

  /** What the cutter's and the prize's pages did (voyage.prize), into the mission: docked, the fight's state, taken,
   *  repelled, claimed or scuttled. A claim or a scuttle clears the record. */
  fromPrize() {
    const rec = loadVoyage().prize, m = this.m;
    if (!rec?.id || !m?.thing(rec.id) || m.s.things[rec.id]?.prize) return;
    // The Shrike's collar wrecked against her (ram.mjs, flown too fast): no breach; the Shrike's own page holed her.
    if (rec.kiln && rec.wrecked) return void ((m.s.collar = 'wrecked'), this.note(`The Shrike hit ${this.theOf(rec.id)} at ${rec.speed} m/s: her collar is wrecked, no breach. A cutter can still board her.`, 8), setPrize(null), this.save());
    const id = rec.id, st = m.s.things[id];
    const o = this.meshes.get(id);
    if (o && rec.q) this.G.C.obj.updateMatrixWorld(true), o.quaternion.copy(this.G.C.frame.getWorldQuaternion(_qs)).multiply(new THREE.Quaternion().fromArray(rec.q)); // as the cutter's page left her
    const by = rec.kiln ? rec.by : rec.by ? `cutter-${rec.by.split('/')[1]}` : st.board?.by ?? null;
    const T = m.thing(id);
    let fight = rec.fight ?? st.board?.fight ?? new CheapBoarding({ party: 3, foes: T.crew ?? 6, seed: 7 }).s;
    // The real fight's state has no odds of its own: the breach's (prize.mjs BREACH) go on with it on the map.
    if (rec.kiln && rec.fight && st.board?.fight) fight = { ...rec.fight, ...(st.board.fight.k ? { k: st.board.fight.k } : {}), ...(st.board.fight.kf ? { kf: st.board.fight.kf } : {}) };
    if (['docked', 'fight', 'taken', 'repelled', 'scuttled'].includes(rec.state) || rec.decide) st.board = { by, phase: 'fight', dockT: PRIZE.secs, fight, real: false, ...(rec.kiln && rec.breach ? { breach: true } : {}) };
    if (rec.state === 'taken' || rec.decide || rec.state === 'scuttled') m.boarded(id, 'taken', fight);
    if (rec.kiln) { const a = m.debrief(id); if (a) this.act(a); } // taken on her page: the debrief before the claim
    else if (rec.state === 'repelled') m.boarded(id, 'repelled', fight);
    if (rec.state === 'scuttled' || rec.decide === 'scuttle') {
      for (const a of m.decide(id, 'scuttle')) if (a.do !== 'scuttled' || rec.kiln) this.act(a);
      this.note(`${this.capOf(id)} was scuttled: +${T.value ?? 0} resources.`, 6);
      setPrize(null);
    } else if (rec.decide === 'claim') this.decidePrize(id, 'claim');
    // A Kiln ship's record is taken in once: the map's cheap fight goes on from it (a claim or a scuttle above is done).
    if (rec.kiln) setPrize(null);
    this.save();
  }

  // --- the Kiln (design/HOT-WORK.md) ---------------------------------------------------------------------------------

  /** The Kiln's fleet for this mission: put back as it was kept, or spawned fresh from its layout; none, cleared. */
  kilnUp() {
    const K = this.G.kiln;
    if (!K) return;
    if (!this.M.kiln || !KILN_LAYOUTS[this.M.kiln]) {
      if (this.st.kilnOwn) K.clear(), (this.st.kilnOwn = false);
      return;
    }
    if (this.st.kiln?.units?.length) K.load(this.st.kiln);
    else K.spawn(KILN_LAYOUTS[this.M.kiln]);
    this.st.kilnOwn = true;
    // Ships boarded or taken stay that way.
    for (const T of this.M.things ?? []) {
      const u = T.kind === 'kiln' && this.unitOf(T.id), st = this.m.s.things[T.id];
      if (u && st?.board && st.board.phase !== 'docking') u.boarded = true;
      if (u && st?.prize === 'claimed') u.state = 'taken';
    }
  }

  /** The Kiln unit thing `id` is, or null. */
  unitOf(id) {
    const T = this.m?.thing(id);
    return T?.kind === 'kiln' ? this.G.kiln?.units.find((u) => u.id === T.unit) ?? null : null;
  }

  /** The mission thing that is Kiln unit `unitId`, or null. */
  thingOfUnit(unitId) {
    return (this.M?.things ?? []).find((T) => T.kind === 'kiln' && T.unit === unitId) ?? null;
  }

  /** The prize crew a Kiln ship needs, by department. */
  kilnCrew(id) {
    return this.unitOf(id)?.kind === 'crucible' ? { flight: 2, engineering: 3, supply: 2, marines: 4 } : { flight: 1, engineering: 1, marines: 2 };
  }

  /** The order for unit `u` at Kiln thing `id`: under way, an attack (a strike for bombers, from her card); adrift, the
   *  Shrike to breach her (her nose to the hull on the side she comes from) or a cutter to dock. */
  kilnOrder(u, id) {
    const m = this.m, T = m.thing(id), st = m.s.things[id], k = this.unitOf(id);
    if (!k || st?.end || st?.prize) return null;
    const breach = u.kind === 'frigate' && !!u.berth?.P?.L?.collar && m.s.collar !== 'wrecked';
    // Under way: an attack; for the Shrike or a cutter one that stays on her and boards the moment her drive is out
    // (fleet.mjs `boardNow`), so the order a captain means ("take her") is the one given.
    const adrift = st?.ks === 'adrift' || k.state === 'adrift'; // the fleet may see her go adrift a step before the rules
    if (!adrift || st?.board?.phase === 'taken') return st?.board?.phase === 'taken' ? null : { move: 'attack', foe: k.id, ...(breach || u.kind === 'cutter' ? { board: id } : {}) };
    if (!breach && u.kind !== 'cutter') return this.note(`${this.capOf(id)} is adrift: boarding her wants the Shrike (or a cutter).`), null;
    const from = this.G.fleet.posOfUnit(u.id) ?? this.G.C.obj.position.clone();
    const off = from.clone().sub(k.obj.position);
    if (off.lengthSq() < 1) off.set(1, 0, 0);
    // A Crucible's turrets are on her bow: come in on her aft quarter, on the side you come from, out of their arc.
    if (k.kind === 'crucible') {
      const n = k.nose, side = off.clone().addScaledVector(n, -off.dot(n));
      if (side.lengthSq() < 1) side.set(n.z, 0, -n.x);
      off.copy(side.normalize().multiplyScalar(0.8)).addScaledVector(n, -0.6);
    }
    // Her beam's half and a little: the Shrike's nose (her collar) at the hull, her centre this far off.
    const beam = Math.max(k.K.size[0], k.K.size[1]);
    return { move: 'salvage', thing: id, why: 'board', off: off.setLength(beam + (breach ? 38 : 18)) };
  }

  /** A right click on Kiln foe `foeId` with unit `g` picked (space-map.mjs): the boarding order if she is a mission's
   *  ship adrift, else null (the map's attack). */
  foeOrder(g, foeId) {
    const T = this.thingOfUnit(foeId);
    if (!T || !this.m) return null;
    return g.kind === 'frigate' || g.kind === 'cutter' ? this.kilnOrder(g, T.id) : null;
  }

  /** A Kiln foe's card's own rows (space-map.mjs `foeCard`): the boarding, Breach with, Claim and Scuttle. */
  kilnRows(f) {
    const T = this.thingOfUnit(f.id);
    if (!T || !this.m) return '';
    const m = this.m, id = T.id, st = m.s.things[id], b = st?.board, F = this.G.fleet;
    const rows = [`<div class="m-row"><span class="m-lbl">Prize</span>${esc(this.boardText(id))} · scuttled, ${T.value ?? 0} resources</div>`];
    if (b?.fight) {
      const c = new CheapBoarding({ state: b.fight });
      rows.push(`<div class="m-row"><span class="m-lbl">Boarding</span>wardens ${c.foesUp} of ${c.s.down.length} up · ${b.breach ? 'marines' : 'boarders'} ${c.partyUp} of ${c.s.hits.length} up</div>`);
      if (b.phase === 'fight' && this.walkable(id)) rows.push(`<div class="m-row"><button class="small primary" data-do="kilnFight" title="Aboard her, in first person: in one of ${b.breach ? 'the marines' : 'the boarders'}, against her wardens">Go into the fight</button></div>`);
    }
    if (st?.ks === 'adrift' && !st.prize && (!b || b.phase === 'docking' || b.phase === 'repelled')) {
      const can = F.groups.filter((g) => (g.kind === 'frigate' && g.berth?.P?.L?.collar && m.s.collar !== 'wrecked') || g.kind === 'cutter').filter((g) => g.crafts.some((c) => c.state !== 'lost'));
      if (can.length) rows.push(`<div class="m-row"><span class="m-lbl">Board with</span>${can.map((g) => `<button class="small${g.kind === 'frigate' ? ' primary' : ''}" data-do="boardWith" data-id="${esc(g.id)}" title="${g.kind === 'frigate' ? 'Her collar to the hull: automatic under 4 m/s, twelve marines' : 'Docked alongside: her crew of three go across'}">${esc(g.short ?? g.name)}</button>`).join('')}</div>`);
    }
    if (b?.phase === 'taken' && !st.prize) {
      const need = this.kilnCrew(id), n = Object.values(need).reduce((a, x) => a + x, 0);
      rows.push(`<div class="m-row"><button class="small primary" data-do="kilnPrize" data-how="claim" title="A prize crew from the departments: ${esc(Object.entries(need).map(([d, k]) => `${k} ${d}`).join(', '))}">Claim her (${n} crew)</button><button class="small" data-do="kilnPrize" data-how="scuttle">Scuttle her (+${T.value ?? 0})</button>${st.debrief ? '<button class="small" data-do="kilnDebrief">Debrief</button>' : ''}</div>`);
    }
    return rows.join('');
  }

  /** Whether Kiln thing `id` has an inside to fight in (a ship folder: the Cleaver, tools/cleaver.mjs); the Ember Wife
   *  is fought only as the cheap fight. */
  walkable(id) {
    return this.unitOf(id)?.kind === 'cleaver';
  }

  /** "Go into the fight" on a Kiln ship's card: her page (`?ship=cleaver`), the one boarding her against her lock (the
   *  Shrike by her collar, `breach=1`), the fight as the map has it (boarding.mjs). Back on the map when it is done. */
  kilnFight(id) {
    const m = this.m, T = m.thing(id), b = m.boarding(id), k = this.unitOf(id), g = b && this.G.fleet?.unit(b.by);
    if (!k || b?.phase !== 'fight' || !g?.berth) return this.note('Nobody is aboard her to fight with.');
    const { C } = this.G;
    C.obj.updateMatrixWorld(true);
    const qi = C.frame.getWorldQuaternion(new THREE.Quaternion()).invert();
    const p = C.frame.worldToLocal(k.obj.getWorldPosition(new THREE.Vector3()));
    const q = qi.multiply(k.obj.getWorldQuaternion(new THREE.Quaternion()));
    b.real = true;
    this.save();
    setPrize({
      id, ship: 'cleaver', name: T.name, p: p.toArray(), q: q.toArray(), w: [0, 0, 0], by: g.id, kiln: true, breach: !!b.breach,
      party: b.breach ? b.fight.hits.length : 0, state: 'fight', docked: true, fight: b.fight, decide: null
    });
    goAboard('cleaver', { host: g.berth.spec.ship, docked: 1, board: id, from: g.id, home: this.G.ship_id, ...(b.breach ? { breach: 1 } : {}) }, { line: `Across into ${this.theOf(id)}, through ${b.breach ? 'the Shrike\'s collar' : `${g.name.toLowerCase()}'s lock`}.` });
  }

  /** The debrief (design/HOT-WORK.md D9): the marines' talk by how the fight went, her hands, the brig. */
  debriefCard(d) {
    if (!this.debriefText && this.debriefLoad && !d.waited) return void this.debriefLoad.then(() => this.debriefCard({ ...d, waited: true }));
    const el = this.debriefEl, D = this.debriefText;
    if (!el) return this.note(`${d.name} taken: ${d.joined} of her ${d.hands} hands sign on, ${d.wardens} wardens to the brig.`, 8);
    const fill = (t) => String(t ?? '').replace(/\{(\w+)\}/g, (_, k) => (k === 'name' ? d.name.replace(/^the /i, 'The ') : d[k] ?? ''));
    const talk = (D?.talk?.[d.word] ?? []).map(([who, line]) => `<p><b>${esc(who)}:</b> ${esc(fill(line))}</p>`).join('');
    const hands = !d.hands ? '' : fill(D?.hands?.[d.joined === 0 ? 'none' : d.joined >= d.hands * 0.4 ? 'many' : 'few'] ?? '{joined} of her {hands} hands sign on.');
    el.innerHTML = `<div class="mi-card"><div class="mi-kicker">Debrief · ${esc(d.breach ? 'the Shrike\'s marines' : 'the boarding party')} · ${esc(d.word)}</div><h2>${esc(d.name)} taken</h2>
      ${talk}
      <div class="mi-sub">Afterwards</div>
      <div class="mi-line"><span>${d.breach ? 'Marines' : 'Boarders'}</span><i>${d.down ? `${d.down} down, with the surgeon` : 'none down'}</i><b>${d.boarders - d.down} of ${d.boarders}</b></div>
      <div class="mi-line"><span>Her hands</span><i>${esc(hands)}</i><b>${d.joined}</b></div>
      <div class="mi-line"><span>The brig</span><i>${esc(fill(D?.brig ?? '{wardens} wardens in the brig.'))}</i><b>${d.wardens}</b></div>
      <div class="mi-note">${this.m?.s.things[d.thing]?.prize === 'claimed' ? 'She is claimed: her prize crew are aboard.' : this.m?.s.things[d.thing]?.prize ? 'She is scuttled.' : 'Claim her (a prize crew from the departments) or scuttle her: her card on the map.'} The hands who signed on come aboard on the long burn.</div>
      <button class="primary" data-do="close">Carry on</button></div>`;
    el.hidden = false;
  }

  /** The mission on the map's list card. */
  listHtml() {
    if (!this.campaign || !this.m) return '';
    const rows = (this.M.things ?? []).filter((T) => this.m.here(T.id)).map((T) => `<div class="m-person" data-do="pick" data-kind="${T.kind === 'kiln' ? 'foe' : 'thing'}" data-id="${T.kind === 'kiln' ? esc(T.unit) : `m:${esc(T.id)}`}"><span><b style="color:${MARK[this.markOf(T.id)]}">${esc(T.name)}</b> ${esc(this.wantText(T.id))}</span></div>`).join('');
    return `<div class="m-crew"><div class="m-lbl">${esc(this.M.name)}</div>${rows}</div>`;
  }

  barText() {
    if (!this.campaign || !this.m) return '';
    return ` · <b>${esc(this.M.name.toUpperCase())}</b> ${esc(this.M.place ?? '')} · ${Math.floor(this.resources)} resources`;
  }

  // --- the cards -----------------------------------------------------------------------------------------------------

  hookCards() {
    const on = (el, fn) => el?.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-do]');
      if (!b) return;
      e.stopPropagation();
      e.preventDefault();
      fn(b.dataset.do, b.dataset);
    });
    on(this.el, (d) => {
      if (d === 'burn') this.toBurn();
      if (d === 'fold') (this.folded = !this.folded), (this.cardHtml = null);
    });
    on(this.briefEl, (d) => d === 'go' && this.go());
    on(this.burnEl, (d, ds) => this.burnAct(d, ds));
  }

  /** The tracker, four times a second (main.mjs `frame`, from the draw). */
  draw(real) {
    if (!this.campaign || !this.el) return;
    // Time stopped (the map paused with Space): the views you open still count, at no time gone by.
    if (!this.ticked && this.started && this.st.phase === 'on') {
      this.looked();
      for (const a of this.m.step(0, this.rulesWorld())) this.act(a);
    }
    this.ticked = false;
    if ((this.cardT -= real) > 0 && this.cardHtml != null) return;
    this.cardT = 0.25;
    const show = this.started && (this.st.phase === 'on' || this.st.phase === 'end') && (this.briefEl?.hidden ?? true) && (this.burnEl?.hidden ?? true);
    const mode = this.mode?.(), overview = mode === 'cutaway' || this.G.space?.on;
    this.el.hidden = !show;
    if (!show) return;
    this.el.classList.toggle('person', !overview);
    const html = this.trackerHtml(overview);
    if (html !== this.cardHtml) (this.cardHtml = html), (this.el.innerHTML = html);
  }

  trackerHtml(full) {
    if (this.st.phase === 'end') return `<div class="mi-head"><b>Free roam</b><span>${Math.floor(this.resources)} resources</span></div><div class="mi-note">The written missions are done. Raiders come as they please.</div>`;
    const m = this.m, rows = m.list().filter((r) => full || r.state === 'open');
    const li = rows.map((r) => {
      const pct = r.prog != null && r.state === 'open' && r.prog > 0 ? ` <i>${Math.round(r.prog * 100)}%</i>` : '';
      const mark = { done: '✓', failed: '✗', open: '›', later: '·' }[r.state];
      return `<li class="${r.state}"><span class="mk">${mark}</span><span>${esc(r.text)}${r.O.optional ? ' <i>(optional)</i>' : ''}${pct}</span></li>`;
    }).join('');
    const done = m.complete;
    const raid = Object.values(m.s.raids).some((r) => !r.over) ? '<div class="mi-alert">A raid is on.</div>' : '';
    return `<div class="mi-head"><b>${esc(this.M.name)}</b><span>${esc(this.M.place ?? '')}</span><button data-do="fold" title="Fold">${this.folded ? '+' : '–'}</button></div>
      ${this.folded ? '' : `<ol class="mi-obj">${li || '<li class="done"><span class="mk">✓</span><span>Nothing left to do here.</span></li>'}</ol>`}
      ${raid}
      <div class="mi-res">${Math.floor(this.resources)} resources${m.s.got ? ` · +${m.s.got} here` : ''}</div>
      ${done ? '<button class="primary" data-do="burn">The long burn…</button>' : ''}`;
  }

  /** The briefing: where she is and what is to be done. */
  briefCard() {
    const el = this.briefEl;
    if (!el) return this.go();
    const obj = (this.M.objectives ?? []).filter((O) => !(O.after ?? []).length || O.kind !== 'possess').slice(0, 6);
    el.innerHTML = `<div class="mi-card"><div class="mi-kicker">${esc(this.M.place ?? '')}</div><h2>${esc(this.M.name)}</h2>
      <p>${esc(this.M.brief ?? '')}</p>
      <ol class="mi-obj">${obj.map((O) => `<li class="open"><span class="mk">›</span><span>${esc(O.text)}</span></li>`).join('')}</ol>
      <div class="mi-res">${Math.floor(this.resources)} resources</div>
      <button class="primary" data-do="go">Take command</button></div>`;
    el.hidden = false;
  }

  go() {
    if (this.briefEl) this.briefEl.hidden = true;
    if (this.st.phase === 'brief') this.st.phase = 'on';
    this.cardHtml = null;
    this.save();
  }

  // --- the long burn -------------------------------------------------------------------------------------------------

  /** To the burn's card (the tracker's button). Her craft come home first, and no raid may be on. */
  toBurn() {
    if (!this.m.complete) return this.note('Not yet: there is still work here.');
    const out = this.outCraft();
    if (out.length) {
      for (const g of this.G.fleet.groups) if (g.crafts.some((c) => c.out || c.state === 'launch')) this.G.fleet.order(g.id, { move: 'recover' });
      return this.note(`Bringing them home first: ${out.map((c) => c.name).join(', ')}. The burn waits for them.`, 6);
    }
    if (this.raidOn()) return this.note('Not with a raider about.');
    if (!this.M.burn) {
      this.st.phase = 'end';
      this.note('The written missions are done: she is yours to roam. Raiders come as they please.', 8);
      this.cardHtml = null;
      return this.save();
    }
    this.st.phase = 'burn';
    this.st.burn = { repair: true, ammo: true, replace: true, take: this.M.burn.recruits?.come ?? 0 };
    this.save();
    this.burnCard();
  }

  /** Craft not aboard: out, launching or landing (the real one you fly too). */
  outCraft() {
    return (this.G.fleet?.groups ?? []).flatMap((g) => g.crafts).filter((c) => c.out || c.state === 'launch' || c.state === 'landing' || (c.real && this.G.fighter?.flying));
  }

  /** What the burn would cost: { repair: { jobs, n }, ammo: { rounds, n }, replace: { list, n }, recruit: { come, cost } }. */
  bill() {
    const { G } = this, C = this.costs, g = G.guns, A = C.ammo ?? {};
    const R = G.repair;
    R?.scan?.();
    const jobs = (R?.tasks ?? []).filter((t) => t.phase !== 'done' && !t.paid);
    const repair = { jobs: jobs.length, n: Math.ceil(jobs.reduce((a, t) => a + Math.max(C.repairMin ?? 10, (C.repair ?? 0.5) * (t.T ?? 0)), 0)) };
    let rounds = 0, n = 0;
    const add = (have, full, per) => {
      const d = Math.max(0, (full ?? 0) - (have ?? 0));
      rounds += d;
      n += d * (per ?? 0);
    };
    add(g.tubeStock, this.full.tubes, A.torpedo);
    for (const [k, f] of Object.entries(this.full.broad)) add(g.broad?.[k]?.stock, f, A.broadside);
    if (this.full.rail.one != null) add(g.rail?.stock, this.full.rail.one, A.slug);
    else for (const [k, f] of Object.entries(this.full.rail)) add(g.rail?.[k]?.stock, f, A.slug);
    (g.pdcs ?? []).forEach((p, i) => add(p.stock, this.full.pdcs[i], p.type === 'flak' ? A.flak : A.pdc));
    (g.turrets ?? []).forEach((t, i) => add(t.stock, this.full.turrets[i], A.shell));
    const lost = (G.fleet?.groups ?? []).flatMap((x) => x.crafts).filter((c) => c.state === 'lost');
    const replace = { list: lost, n: lost.reduce((a, c) => a + (c.kind === 'cutter' ? C.cutter ?? 1500 : C.fighter ?? 600), 0) };
    const rc = this.M.burn?.recruits ?? {};
    return { repair, ammo: { rounds, n: Math.ceil(n) }, replace, recruit: { come: rc.come ?? 0, cost: rc.cost ?? 0, from: rc.from ?? null }, survivors: this.m.s.survivors ?? 0, joined: this.m.s.joined ?? 0, brig: this.m.s.brig ?? 0 };
  }

  burnCard() {
    const el = this.burnEl;
    if (!el) return this.light();
    const b = this.bill(), c = this.st.burn ?? (this.st.burn = { repair: true, ammo: true, replace: true, take: b.recruit.come });
    const next = this.M.burn.to ? this.data.byId.get(this.M.burn.to) : null;
    const total = (c.repair ? b.repair.n : 0) + (c.ammo ? b.ammo.n : 0) + (c.replace ? b.replace.n : 0) + c.take * b.recruit.cost;
    const row = (key, label, n, what) => `<label class="mi-line"><input type="checkbox" data-do="tick" data-key="${key}" ${c[key] ? 'checked' : ''} ${n ? '' : 'disabled'}/><span>${label}</span><i>${what}</i><b>${n}</b></label>`;
    el.innerHTML = `<div class="mi-card"><div class="mi-kicker">The long burn · ${this.M.burn.days} days</div><h2>${next ? `To ${esc(next.name)}` : 'Out past the charts'}</h2>
      <p>${esc(this.M.burn.text ?? '')}</p>
      <div class="mi-sub">What to pay for on the way</div>
      ${row('repair', 'Repairs', b.repair.n, b.repair.jobs ? `${b.repair.jobs} job${b.repair.jobs > 1 ? 's' : ''}` : 'she is whole')}
      ${row('ammo', 'Rounds', b.ammo.n, b.ammo.rounds ? `${b.ammo.rounds} rounds` : 'her magazines are full')}
      ${row('replace', 'Replacements', b.replace.n, b.replace.list.length ? b.replace.list.map((x) => x.name).join(', ') : 'nothing lost')}
      <div class="mi-line"><span>Volunteers</span><i>${b.recruit.come ? `${esc(b.recruit.from ?? '')} · ${b.recruit.cost} each` : 'none'}</i>
        <span class="mi-step"><button class="small" data-do="take" data-d="-1">−</button><b>${c.take}</b><button class="small" data-do="take" data-d="1">+</button></span><b>${c.take * b.recruit.cost}</b></div>
      ${b.survivors ? `<div class="mi-line"><span>Survivors</span><i>rescued: they come aboard free</i><b>${b.survivors}</b></div>` : ''}
      ${b.joined ? `<div class="mi-line"><span>Kiln hands</span><i>who signed on after the boarding: free</i><b>${b.joined}</b></div>` : ''}
      ${b.brig ? `<div class="mi-line"><span>The brig</span><i>Kiln wardens, handed over at the yard</i><b>${b.brig}</b></div>` : ''}
      <div class="mi-total"><span>${Math.floor(this.resources)} resources</span><b class="${total > this.resources ? 'bad' : ''}">− ${total}</b></div>
      ${total > this.resources ? '<div class="mi-note">Not enough for all of it: what is paid for first is the repairs, then the rounds, the replacements and the volunteers, as far as it goes.</div>' : ''}
      <div class="mi-note">The crew live the days through: they eat, sleep, train, and the sick bay sees to the hurt. Recruits wait on the crew panel (C) for a job.</div>
      <button class="primary" data-do="light">Light the drive</button> <button data-do="stay">Not yet</button></div>`;
    el.hidden = false;
  }

  burnAct(d, ds) {
    const c = this.st.burn;
    if (d === 'tick') c[ds.key] = !c[ds.key];
    else if (d === 'take') c.take = Math.max(0, Math.min(this.M.burn?.recruits?.come ?? 0, c.take + Number(ds.d)));
    else if (d === 'stay') {
      this.st.phase = 'on';
      this.burnEl.hidden = true;
      this.cardHtml = null;
      return this.save();
    } else if (d === 'light') return this.light();
    this.burnCard();
  }

  /** The burn itself: pay, the days go by, the recruits come aboard, and she arrives in the next patch of space. */
  light() {
    const { G } = this, b = this.bill(), c = this.st.burn ?? { repair: true, ammo: true, replace: true, take: 0 }, Bn = this.M.burn;
    const done = [];
    // Repairs: every job the stores pay for is finished on the way.
    if (c.repair && G.repair) {
      const before = (G.repair.tasks ?? []).length;
      const left = G.repair.finishAll();
      if (before) done.push(`${before - left} repair${before - left === 1 ? '' : 's'} done${left ? `, ${left} waiting for stores` : ''}`);
    }
    // Rounds, a magazine at a time, as far as the resources go.
    if (c.ammo && b.ammo.rounds) {
      const got = this.restock();
      done.push(`${got} rounds struck down into the magazines`);
    }
    // Lost craft replaced from the yard's spares.
    if (c.replace) {
      for (const x of b.replace.list) {
        if (!this.spend(x.kind === 'cutter' ? this.costs.cutter ?? 1500 : this.costs.fighter ?? 600, `replace ${x.name}`)) break;
        G.fleet.restore(x);
        done.push(`${x.name} replaced`);
      }
    }
    // The days go by, with the crew living through them.
    const days = Bn.days ?? 3, t0 = G.routine?.t ?? 0, t1 = t0 + days * DAY;
    const sim = G.crew?.sim;
    if (sim) {
      const ctx = { gq: false, flying: new Set(), you: null };
      for (let t = t0 + DAY; t < t1 + 1; t += DAY) sim.step(Math.min(t, t1), ctx);
    }
    G.routine?.setTime(t1);
    // Who comes aboard: the volunteers you paid for, and the survivors you brought home, free.
    let joined = 0;
    const take = Math.min(c.take, Math.floor(this.resources / Math.max(1, b.recruit.cost || 1)));
    if (sim && take > 0 && this.spend(take * b.recruit.cost, `${take} volunteers`)) (sim.recruit(take, { from: b.recruit.from }), (joined += take));
    if (sim && b.survivors > 0) (sim.recruit(b.survivors, { from: `rescued from the ${this.thingNameOfSurvivors() ?? 'wreck'}` }), (joined += b.survivors));
    if (sim && b.joined > 0) (sim.recruit(b.joined, { from: 'the Kiln: hands who signed on after the boarding' }), (joined += b.joined));
    if (b.brig) done.push(`${b.brig} Kiln warden${b.brig > 1 ? 's' : ''} handed over from the brig`);
    if (joined) done.push(`${joined} recruit${joined > 1 ? 's' : ''} aboard, waiting for a job`);
    G.crew?.save?.();
    this.log.push({ t: 0, what: `burn to ${Bn.to ?? 'free roam'}: ${done.join('; ')}` });
    this.burnEl.hidden = true;
    if (!Bn.to) {
      // The last of the written missions: she is the player's to roam, and the random raids come back.
      this.st.phase = 'end';
      this.st.burn = null;
      this.cardHtml = null;
      this.save();
      return this.note(`${days} days on the drive. ${done.join('. ')}. The written missions are done: she is yours to roam.`, 10);
    }
    // She arrives: at the origin, at rest, the next mission's patch of space round her.
    this.arrive(Bn.to);
    this.note(`${days} days on the drive. ${done.join('. ')}.`, 8);
    this.briefCard();
  }

  thingNameOfSurvivors() {
    return (this.M.things ?? []).find((T) => T.survivors)?.name?.replace(/^the /i, '');
  }

  /** Fills her magazines, cheapest per round last, as far as the resources go. Returns the rounds struck down. */
  restock() {
    const g = this.G.guns, A = this.costs.ammo ?? {};
    let got = 0;
    const fill = (have, full, per, set) => {
      let d = Math.max(0, (full ?? 0) - (have ?? 0));
      if (!d) return;
      if (per > 0) d = Math.min(d, Math.floor(this.resources / per));
      if (d <= 0) return;
      this.spend(d * (per ?? 0));
      set((have ?? 0) + d);
      got += d;
    };
    fill(g.tubeStock, this.full.tubes, A.torpedo, (v) => (g.tubeStock = v));
    for (const [k, f] of Object.entries(this.full.broad)) if (g.broad?.[k]) fill(g.broad[k].stock, f, A.broadside, (v) => (g.broad[k].stock = v));
    if (this.full.rail.one != null && g.rail) fill(g.rail.stock, this.full.rail.one, A.slug, (v) => (g.rail.stock = v));
    else for (const [k, f] of Object.entries(this.full.rail)) if (g.rail?.[k]) fill(g.rail[k].stock, f, A.slug, (v) => (g.rail[k].stock = v));
    (g.turrets ?? []).forEach((t, i) => fill(t.stock, this.full.turrets[i], A.shell, (v) => (t.stock = v)));
    (g.pdcs ?? []).forEach((p, i) => fill(p.stock, this.full.pdcs[i], p.type === 'flak' ? A.flak : A.pdc, (v) => (p.stock = v)));
    return got;
  }

  /** Into mission `id`: its things built, the carrier at the origin and at rest. */
  arrive(id) {
    const { G } = this;
    this.M = this.data.byId.get(id);
    this.m = new Mission(this.M, freshState(this.M));
    Object.assign(this.st, { id, phase: 'brief', s: this.m.s, burn: null, doneSaid: false, clock: G.routine?.t ?? null });
    if (G.pilot?.busy) G.pilot.abort('arrived');
    if (G.fleet) G.fleet.carrier.plan = [];
    G.C.obj.position.set(0, 0, 0);
    G.C.obj.quaternion.identity();
    G.body.vel.set(0, 0, 0);
    G.body.ang.set(0, 0, 0);
    G.C.obj.updateMatrixWorld(true);
    this.build();
    this.st.kiln = null;
    this.kilnUp();
    this.cardHtml = null;
    this.save();
  }

  save() {
    if (!this.campaign) return;
    this.st.s = this.m.s;
    this.st.kiln = this.M.kiln && this.G.kiln?.units.length ? this.G.kiln.save() : null;
    this.st.clock = this.G.routine?.t ?? this.st.clock;
    const v = loadVoyage();
    v.mission = this.st;
    saveVoyage(v);
    this.saveT = SAVE_T;
  }

  /** For the console and tests. */
  info() {
    if (!this.campaign) return { campaign: false };
    return {
      id: this.st.id, phase: this.st.phase, t: Math.round(this.m.s.t), resources: Math.floor(this.resources), got: this.m.s.got, complete: this.m.complete,
      objectives: this.m.list().map((r) => `${r.state} ${r.O.id}${r.prog != null ? ` ${Math.round(r.prog * 100)}%` : ''}`),
      carry: this.m.s.carry, raids: this.m.s.raids, log: this.log.slice(-12)
    };
  }
}
