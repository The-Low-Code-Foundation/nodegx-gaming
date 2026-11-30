// The carrier prototype (carrier.html): a ship you walk around inside, fly from her bridge with real inertia, and
// look into through a cutaway, and a fighter you launch from her hangar (fighter.mjs). Five seats, each a module in
// seats/: walking (first person, walk.mjs), the helm (helm.mjs), the fighter (fighter.mjs), a gun turret (gun.mjs,
// weapons.mjs), and the cutaway (cutaway.mjs). This file makes everything, wires it up, and runs the frame (`tick`).
//
// The ship keeps flying whatever seat you are in: walk away from the helm with her turning and she goes on turning
// (with flight assist on, the helm's assist brings her to rest on her own). Inside, you never feel it: the decks are
// in her frame (layout.mjs), and the world goes past the windows and the open bay.
//
// How the systems talk: what happened goes on the ship's bus (`C.bus`, src/core/events.mjs); what a use of something
// asks for (a ladder, the helm, a hatch) goes through `hooks`, below. `G` is the game in hand, which the seats read.
//
//   ?ship=<id>   the ship to run: the folder ships/<id>/ (default `carrier`). Everything on the page comes from it, and
//   each system runs by what her layout has (no drums, no hangar, no fighters, no career: see "what she has", below)
//   ?host=<id>   a second ship built beside her, 400 m off the port beam, seen from outside only (no systems)
//   ?at=bridge|helm|hangar|engineering|mess|fighter|gun|gun-ventral   start there   ?view=cutaway   start in the cutaway
//   ?debug=1   K in a fighter refills her tanks anywhere (normally they are topped up on the pad after a landing)
//   ?seed=N&hold=1   repeatable runs for tools/carrier-check.mjs (no frames until a script steps them)
//   __carrier in the console: the ship, the helm, the walker, the fighter, go(roomId), info() (draw calls, triangles,
//   frame time)

import * as THREE from 'three';
import { Input } from '../input.mjs';
import { Walker } from '../controllers/walk.mjs';
import { station } from '../scenery.mjs';
import { buildCarrier, loadHull, machineryFrame } from './layout.mjs';
import { drumsFrame } from './drum.mjs';
import { setsFrame, lookOf } from './sets.mjs';
import { Ambience } from './ambience.mjs';
import { StatusCalls } from './status-calls.mjs';
import { Rigid, Thrusters, Helm, thrustersFromLayout, buildThrusterMeshes, updatePlumes } from './newton.mjs';
import { Puffs } from './puff.mjs';
import { Cutaway } from './cutaway.mjs';
import { CarrierHud, KEYS } from './hud.mjs';
import { tickCrew } from './crew.mjs';
import { HangarCrew } from './hangar-crew.mjs';
import { Traffic } from './traffic.mjs';
import { lodFrame, lodInfo, FULL as CROWD_FULL } from './crowd.mjs';
import { crewBrace, crewJolt } from './floating.mjs';
import { Hands } from './hands.mjs';
import { Fighter } from './fighter.mjs';
import { loadFighterModel, swapFighters } from './fighter-model.mjs';
import { Approach } from './approach.mjs';
import { Cockpit } from './cockpit.mjs';
import { DamageControl } from './damage.mjs';
import { Integrity } from './integrity.mjs';
import { Weapons } from './weapons.mjs';
import { Plant } from './plant.mjs';
import { HelmSight } from './helmsight.mjs';
import { Targeting } from './targeting.mjs';
import { Sfx } from '../sfx.mjs';
import { Feel } from './gunfeel.mjs';
import { Gas } from './gas.mjs';
import { Blazes } from './blaze.mjs';
import { FlightAudio } from './flight-audio.mjs';
import { Career, loadCareer } from './career.mjs';
import { Routine, NoRoutine, fmt } from './watch.mjs';
import { Voices } from './voice.mjs';
import { Bus } from '../core/events.mjs';
import { View } from './render.mjs';
import { Drive } from './drive.mjs';
import { Doors } from './doors.mjs';
import { Berth, standIn } from './berth.mjs';
import { Recovery } from './recovery.mjs';
import { Pilot, hostFrame, keepOut } from './pilot.mjs';
import { Mend } from './mend.mjs';
import { CrewOrders } from './crew-orders.mjs';
import { Berths, berthKey } from './berths.mjs';
import { Moorings } from './moorings.mjs';
import { buildRider } from './rider.mjs';
import { Pods } from './pods.mjs';
import { Upkeep } from './upkeep.mjs';
import { setShip, goAboard, arrived, loadVoyage, saveVoyage, setPrize, onLeave } from '../core/voyage.mjs';
import { Docking } from './docking.mjs';
import { Boarding } from './boarding.mjs';
import { Ram } from './ram.mjs';
import { dockPose, breachPose } from '../core/prize.mjs';
import { loadTrades, youOf, applyTrade, leadingHands } from '../core/trade.mjs';
import { Things } from '../core/things.mjs';
import { WhoYouAre } from './you.mjs';
import { YourRack } from './rack.mjs';
import { RoomLife } from './life.mjs';
import { loadRooms, keepersOf } from '../core/life.mjs';
import { Arms } from './arms.mjs';
import { Collisions, ShipCollisions } from './collide.mjs';
import { berthedOthers } from './berthed.mjs';
import { FighterDamage } from './fighter-damage.mjs';
import { Repairs } from './fighter-repair.mjs';
import { CarrierDamage } from './carrier-damage.mjs';
import { HullRepair } from './carrier-repair.mjs';
import { Rescue } from './rescue.mjs';
import { Tow } from './tow.mjs';
import { loadLayout, fetchJson } from '../core/ship.mjs';
import { loadPeople, peopleNamed, joinPeople } from '../core/people.mjs';
import { Announcer, loadCalls, DEPTS } from '../core/announcer.mjs';
import { WalkSeat } from './seats/walk.mjs';
import { Floater } from './weightless.mjs';
import { Guide } from './guide.mjs';
import { HelmSeat } from './seats/helm.mjs';
import { FighterSeat } from './seats/fighter.mjs';
import { SkuaCrew } from './skua-crew.mjs';
import { GunSeat } from './seats/gun.mjs';
import { CutawaySeat } from './seats/cutaway.mjs';
import { Beacons } from './beacons.mjs';
import { Deep } from './deep.mjs';
import { Contacts } from './contacts.mjs';
import { Aboard } from './aboard.mjs';
import { Roster } from './roster.mjs';
import { Possession, overview } from './possess.mjs';
import { SpaceWalk } from './eva.mjs';
import { ShipView } from './ship-view.mjs';
import { Wheel } from './wheel.mjs';
import { CrewLife } from './crew-life.mjs';
import { CrewPanel } from './crew-panel.mjs';
import { loadKinds } from '../core/crew/bought.mjs';
import { Fleet } from './fleet.mjs';
import { Kiln } from './kiln.mjs';
import { SpaceMap } from './space-map.mjs';
import { Missions } from './missions.mjs';
import { Screen } from './screen.mjs';
import { Skirmish } from './skirmish.mjs';
import { loadMissions } from '../core/missions.mjs';
import { glass as GLASS } from '../interiors.mjs';

// The spin-drum carrier (design/CARRIER-REBUILD.md). The first carrier (400 m, three decks, gravity only while her
// drive burns) is archived in archive/carrier-v1/, with how to bring it back; the code paths for a layout without drums
// or with a railgun are still here.
// A ship is a folder (src/core/ship.mjs): her layout in parts, joined here, and beside it her career and routine (the
// rooms and the spots in them are hers).
const q = new URLSearchParams(location.search);
const idOf = (v, d = null) => (/^[a-z0-9-]+$/.test(v ?? '') ? v : d);
const SHIP_ID = idOf(q.get('ship'), 'carrier');
const SHIP = `ships/${SHIP_ID}`;
const L = await loadLayout(SHIP, fetchJson);
// A ship may have none of these three (the cutter has none): `null`, and what reads them is made without them, below.
const optional = (f) => fetchJson(`${SHIP}/${f}`).catch(() => null);
// The career (career.mjs): the player's, which spans ships (content/careers/, seen from this ship), or with
// `?career=ship` this ship's own career.json (the carrier's first week). Without one she is free roam only.
const K = await loadCareer({ q, ship: SHIP_ID, dir: SHIP, L, read: fetchJson });
const W = await optional('watches.json'); // the ship's routine: clock, watches, muster (watch.mjs)
// Who you are (design/WHO-YOU-ARE.md): the trades (content/professions/, src/core/trade.mjs) and your things
// (content/things.json, src/core/things.mjs). Your trade, body and skin are the voyage's (`voyage.career.you`), chosen
// on a fresh career's card (you.mjs); until then, and in free roam, the defaults.
const TRADES = await loadTrades(fetchJson).catch((e) => (console.warn('no trades', e), null));
const TH = await fetchJson('content/things.json').catch(() => null);
// The rooms brought to life (design/ROOMS.md, content/rooms/, life.mjs): her rooms' days, keepers, tasks and events.
const LIFE = await loadRooms(fetchJson, SHIP_ID).catch((e) => (console.warn('no rooms brought to life', e), null));
// The crew as Sims (design/COMMAND.md phase 6, content/crew/, src/core/crew/): the named crew and the counted, their
// needs, and the rooms you can buy into the drums' spare rooms (content/rooms/bought/). Only a ship with drums and a
// routine: the carrier.
const CREW = L.drum && W ? await fetchJson('content/crew/index.json').catch((e) => (console.warn('no crew', e), null)) : null;
const KINDS = CREW ? await loadKinds(fetchJson).catch((e) => (console.warn('no rooms to buy', e), new Map())) : new Map();
let you = youOf(loadVoyage().career?.you, TRADES);
// The officers and leading hands are people (content/people/): the ship's files say where they stand, and their own
// files who they are. Every trade's leading hand comes aboard with them (the card may choose any).
const PEOPLE = await loadPeople([...new Set([...peopleNamed(K ?? {}, W ?? {}), ...(TRADES ? leadingHands(TRADES) : []), ...(LIFE ? keepersOf(LIFE) : []), ...[...KINDS.values()].map((T) => T.keeper?.who).filter(Boolean)])], fetchJson);
joinPeople(K ?? {}, W ?? {}, PEOPLE);
// The ship's calls (content/announcements/, src/core/announcer.mjs), who speaks for her (voices.json), and the people
// who speak on her broadcast without standing a post (the captain, the engineer officer, the medical officer).
// Without one, the two voices that are not people (the ship's automated voice and the bridge's talker) keep their
// names for the subtitles, and no department has a net of its own.
const V = (await optional('voices.json')) ?? { speakers: { ship: { label: 'Bridge', tannoy: true }, ai: { label: 'Ship', tannoy: true } }, nets: {} };
const CALLS = await loadCalls(fetchJson);
const callers = await loadPeople([...new Set([...CALLS.values()].map((a) => a.who))].filter((id) => !V.speakers[id]), fetchJson);
// What she has. Each system below is made, or left out, by these: never by the ship's name.
const HAS = {
  drums: !!L.drum,
  fighters: !!(L.fighter && L.fighters?.length), // a hangar's fighters, and all that flies and mends them
  broadside: !!L.weapons.broadside,
  railguns: !!L.weapons.railgun?.port,
  spinal: !!(L.weapons.railgun && !L.weapons.railgun.port),
  career: !!K,
  routine: !!W
};
// The room the helm is in: the layout's `helm.room`, or the carrier's bridge.
const HELM_ROOM = L.helm.room ?? 'bridge';
if (HAS.spinal) {
  // A ship with a railgun along her keel (the archived first carrier) aims it by turning the whole ship.
  document.getElementById('c-railkey')?.remove();
  KEYS.helm = KEYS.helm.replace(' · <b>railgun</b> Q', '');
  document.getElementById('c-arm').textContent = 'a railgun you aim by turning the whole ship';
  document.getElementById('c-armkey').textContent = 'railgun';
  KEYS.helm = KEYS.helm.replace('<b>broadside</b> click', '<b>railgun</b> click');
}
// The page's words for what she lacks: the keys line, and the start screen (its drums, fighters and career).
if (!HAS.railguns) KEYS.helm = KEYS.helm.replace(' · <b>railgun</b> Q', '');
if (!HAS.broadside && !HAS.spinal) KEYS.helm = KEYS.helm.replace(' · <b>broadside</b> click', '');
if (!HAS.routine) for (const k of ['walk', 'float']) KEYS[k] = KEYS[k].replace(' · <b>watch bill</b> B', '');
if (!HAS.railguns) document.getElementById('c-railkey')?.remove();
if (!HAS.broadside && !HAS.spinal) {
  document.getElementById('c-armclick')?.remove();
  document.getElementById('c-arm').textContent = 'a turret and torpedo tubes';
}
for (const el of document.querySelectorAll('[data-has]')) if (!el.dataset.has.split(' ').every((k) => HAS[k])) el.remove();
for (const el of document.querySelectorAll('[data-lacks]')) if (el.dataset.lacks.split(' ').some((k) => HAS[k])) el.remove();
if (q.has('ship')) {
  // Another ship than the page's own: her name on the start screen and the tab.
  document.getElementById('c-name').textContent = L.name.toUpperCase();
  document.title = `ThreadSpace ${L.name}`;
}
// A frigate (tools/heron.mjs, tools/shrike.mjs): her own words on the start screen, from her layout's `blurb`.
const blurbEl = document.querySelector('#c-start [data-lacks="fighters"]');
if (blurbEl && L.blurb) blurbEl.textContent = L.blurb;

const canvas = document.getElementById('view');
const fadeEl = document.getElementById('fade');
const view = new View(canvas, q);
const { renderer, scene, camera, composer, bloom, lightPool, hemi, space, ABOARD, budget } = view;
// The windows' panes: barely there. A brighter tint read as dusk through the glass, under the tone mapping; out here
// what is beyond a window is black.
GLASS.color.set('#5a7896');
GLASS.opacity = 0.022;

// Somewhere to leave from: the station she was docked at, a kilometre off her port bow.
const dock = station({ seed: 3 });
dock.position.set(-900, -80, -1300);
dock.rotation.y = 0.6;
// Its own copies of the shared materials: the cutaway's planes go on the carrier's materials, not the station's.
dock.traverse((o) => {
  if (o.material) o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
});
// What is outside the ship (design/CARRIER-POLISH.md, "Frame rate"): the station, the raider, the torpedoes and
// shells, the gas. With `C.exterior` (her hull and everything on it, gathered below) it is drawn only when you can see
// out: not from a drum, a lift, the hub, a ladder or a windowless room.
const world = new THREE.Group();
world.name = 'outside-world';
scene.add(world);
world.add(dock);

let mode = 'walk';
let modeBefore = 'walk';
let lastOutside = 'cutaway'; // the outside view Tab goes back to: her cut open, or the map (`outside`)
let fading = false;
/** The game in hand: what the seats (seats/) and the drive read. Filled in as things are made. */
const G = {
  L, q, camera, SPIN: !!L.drum, ship_id: SHIP_ID, mode: () => mode, setMode, fadeThen, get fading() { return fading; },
  setBefore: (m) => (modeBefore = m), // the seat Tab goes back to from the cutaway (possess.mjs: you let go there)
  command: false // the ship's command (design/COMMAND.md): you are nobody until you go into someone (possess.mjs)
};

// What the layout's uses ask for (layout.mjs, drum.mjs, hub.mjs): E on a ladder, the helm, the bay switch, a fighter,
// a kit locker, the drums' lifts and ladders.
const hooks = {
  ladder: (l, end) => walk.ladder(l, end),
  // The career keeps the helm and the fighters shut until you have earned them (career.mjs).
  helm: () => (G.boarding?.helmRefused() ? null : career.allows('helm') ? setMode('helm') : career.refuse('helm')),
  bay: () => doors.setBay(doors.want ? 0 : 1),
  fighter: (i) => (career.allows('fighters') ? fadeThen(() => fighterSeat.board(i)) : career.refuse('fighters')),
  // Suit bottles go into your suit, not your hands (integrity.mjs `don`); the rest are kits you carry to a job (damage.mjs).
  kit: (k) => (L.damage.kits[k]?.worn ? ship.don() : dc.take(k)),
  drum: (kind, a) => walk.drum(kind, a),
  // The lockers by each drum's lift (drum.mjs `suitLockers`): into or out of your duty suit.
  change: () => ship.change(),
  suited: () => ship.suit,
  // The game in hand, for a set whose screens show it and whose switches work it (sets/flight-deck.mjs).
  game: () => G
};

const C = buildCarrier(L, hooks);
C.bus = new Bus(); // what the systems say to each other (src/core/events.mjs)
scene.add(C.obj);
const thrusterList = thrustersFromLayout(L);
buildThrusterMeshes(C.frame, thrusterList);
// Her hull as built in Blender, assets/<ship id>/hull.glb; with no file (or ?hull=code) the lofted hull shows.
const blenderHull = q.get('hull') !== 'code' && (await loadHull(C, `assets/${SHIP_ID}/hull.glb`));
// The fighters as built in Blender (fighter-model.mjs), with their cockpits; ?fighter=code keeps the code-built Wrens.
const blenderFighters = HAS.fighters && q.get('fighter') !== 'code' && (await loadFighterModel(undefined, { skua: L.fighters?.some((f) => f.craft === 'skua') }));
if (blenderFighters) swapFighters(C);
// Her inertia as a box the size of her hull.
const body = new Rigid({ mass: L.mass, size: [Math.max(...L.hull.main.map((s) => s.w)), Math.max(...L.hull.main.map((s) => s.h)), L.length] });
const deckOf = (id) => C.rooms.get(id)?.deck;
const BRIDGE_DECK = deckOf(HELM_ROOM), HANGAR_DECK = deckOf('hangar');
const thrusters = new Thrusters(thrusterList, body);
const helm = new Helm(C.obj, body, thrusters);
const doors = new Doors(C); // the bay doors, the hatch lids
// Gas in vacuum (gas.mjs): what the fighter's drive and jets throw out, and the carrier's own, each in its own pool.
const gas = new Gas(world, 2600);
const carrierGas = new Gas(world, 4000);
// The manoeuvring jets' puffs and the guns' muzzle blasts (puff.mjs): one pool, one draw. The fighter's jets reach it
// through her gas (gas.mjs `DriveFx`).
const puffs = (gas.puffs = new Puffs(world));
// Fire, smoke, sparks and spray (blaze.mjs): damage's particles, one pool per frame they are drawn in (hitfx.mjs).
const blazes = (C.blazes = new Blazes(C));
// The fighter's sound: live DSP worklets fed from her flight (flight-audio.mjs), on the page's AudioContext.
const sfx = new Sfx();
const flightAudio = new FlightAudio(sfx);
const ambience = new Ambience(sfx); // the ship's own sound: air, hum, rumble, the hull creaking (ambience.mjs)
// The fighter you fly, the lane she lands down and her cockpit: only a ship with fighters in a hangar has them
// (`fighter` is null without, and so is everything made for her below: her damage, the rescue craft, the repairs, her
// seat, the collisions).
const fighter = HAS.fighters ? new Fighter(C, scene, { gas, audio: flightAudio, debug: q.get('debug') === '1' }) : null;
const approach = fighter && new Approach(C); // the lane of rings you fly back aboard down
const cockpit = fighter && new Cockpit(document.getElementById('c-fhud'));

// Damage control: fires, faults and leaks called out over the speakers (damage.mjs), started by hits. The ship's
// integrity (integrity.mjs): each compartment's air and health, the raids whose shells hole her, the pressure doors and
// the repair drones. ?dc=0 means no raids (a drill can still be called from the damage control centre); ?voice=0 keeps
// everyone quiet: the speakers keep to alarms, and nobody speaks.
// The voices (voice.mjs): recorded clips (assets/voice/); a line with none is not spoken.
const voices = new Voices({ on: q.get('voice') !== '0' });
const seed = +q.get('seed') || undefined; // ?seed=N: repeatable runs (carrier.html, tools/carrier-check.mjs)
const dc = new DamageControl(C, { sfx, auto: false, seed });
const autoRaids = q.get('dc') !== '0' && !q.has('board'); // no raids while a boarding is fought aboard her (boarding.mjs)
const ship = new Integrity(C, {
  dc, sfx, thrusters: thrusterList, auto: autoRaids, seed,
  hooks: {
    // Blacked out: carried into `room`, coming round on its floor.
    rescue: (room, done) => fadeThen(() => {
      setMode('walk');
      walk.goDeck(room.deck, (room.x[0] + room.x[1]) / 2, (room.z[0] + room.z[1]) / 2, walker.yaw, room.seg);
      done();
    })
  }
});
dc.airOf = (id) => ship.airOf(id);
dc.draftOf = (id, p, out) => ship.draftAt(id, p, out); // a fire leans on the draft to a hole
// The guns, the point defence, the torpedoes, the railgun and the raider (weapons.mjs). The hatches to the turrets sit
// you in one.
const guns = new Weapons(C, world, {
  ship, body, sfx, dc, seed,
  hooks: {
    man: (t) => (career.allows('guns') ? fadeThen(() => gunSeat.man(t)) : career.refuse('guns'))
  }
});
// Seen coming (design/COMMAND.md phase 1): a raid starts as a contact far out (weapons/raid.mjs `farOff`), when the
// layout's raider has an `approach`. `?near=1` keeps the old start, inside gun range (tools/carrier-check.mjs).
guns.far = ship.far = q.get('near') !== '1' && !!L.weapons?.raider?.approach;
// How her guns and the hits on her are heard and felt aboard: through the structure, and as the room swaying
// (gunfeel.mjs); and a hit's shove on her body (weapons/projectiles.mjs `struck`). `ship.aboard`: set each frame.
const feel = new Feel(sfx);
guns.feel = ship.feel = feel;
guns.gas = carrierGas;
guns.puffs = puffs;
// Where a hit on your fighter lands and what it does (fighter-damage.mjs): her parts, the damage drawn on her, the
// cockpit's damage page and tones. `guns.fhull` is what is left of them all.
guns.fdmg = fighter && L.fighter.damage ? new FighterDamage(C, fighter, { gas, blazes, sfx, hull: L.weapons.fighter?.hull ?? 100, say: (t) => dc.say(null, t, 0, 4) }) : null;
ship.knock = (p, dir, kind) => guns.struck(p, dir, kind);
// A torpedo hit's streaking debris, in the world (weapons/tracers.mjs), on top of integrity.mjs's fireball and dust in
// her own frame. No ring: there is no air out there to carry a shock. A shell's own spatter is already drawn where it
// met the plating (projectiles.mjs).
ship.sparks = (p, out, kind) => {
  if (kind !== 'kick') return;
  const P = C.frame.localToWorld(p.clone()), O = out.clone().transformDirection(C.frame.matrixWorld);
  guns.impact(P, O.negate(), 3, '#ffb060');
};
// The weightless crew brace at the call and take a hit's kick (floating.mjs).
C.bus.on('brace', (e) => crewBrace(e.on));
C.bus.on('jolt', crewJolt);
// Shot dead in space: hands off, and the tug goes out to bring her in (rescue.mjs `disabled`), not flight control's
// carry from wherever she is. Flight control takes her only at the gate, off the tug's bar.
C.bus.on('fighter-down', () => {
  fighter.disabled = true;
  rescue.disabled();
});
// A crash that finishes her: she breaks up (weapons/raid.mjs `fighterHit`), you see the fireball for a moment (fighter.mjs
// `WRECK_T`), then come round in the sick bay, hurt; the spare airframe is on her pad under her number (fighter.mjs `salvage`).
let wreckedAt = 0; // the speed of the crash that wrecked her
C.bus.on('fighter-wrecked', (e) => (wreckedAt = e.speed));
C.bus.on('fighter-wreck-over', () => fadeThen(() => {
  cockpit.detach();
  const wreck = fighter.obj;
  const pad = fighter.salvage();
  if (wreck) guns.fdmg?.scrap(wreck); // a spare airframe: whole and unmarked, not a repair job
  setMode('walk');
  const sick = [...C.rooms.values()].find((r) => r.system === 'medical') ?? C.rooms.get('hangar');
  walk.goDeck(sick.deck, (sick.x[0] + sick.x[1]) / 2, (sick.z[0] + sick.z[1]) / 2, walker.yaw, sick.seg);
  if (walker.floater) walker.floater.hurt = Math.max(walker.floater.hurt, 0.5);
  dc.say(null, `You hit the carrier at ${Math.round(wreckedAt)} m/s and she broke up. The crash and rescue team cut you out of what was left: you are in the ${sick.name.toLowerCase()}, bruised. The spare airframe is on pad ${pad + 1}.`, 0, 9);
}));
// Her heat and her reaction mass (plant.mjs): the guns put heat in, the radiators take it out, the drive burns
// propellant. The status board in the cutaway shows them with the guns.
const plant = new Plant(C, { ship, thrusters: thrusterList, dc, sfx });
guns.plant = plant;
ship.status = () => {
  // Each kind of point defence its own row: guns in action, and the rounds left in their magazines.
  const kind = (type) => {
    const gs = guns.pdcs.filter((g) => g.type === type);
    const up = gs.filter((g) => g.ok && g.stock > 0).length;
    const full = gs.length * ((type === 'flak' ? L.weapons.flak : L.weapons.pdc)?.stock ?? 1);
    return { n: gs.length, text: `${up}/${gs.length} guns · ${Math.round((gs.reduce((a, g) => a + g.stock, 0) / Math.max(1, full)) * 100)}% rounds` };
  };
  const close = kind('close'), flak = kind('flak');
  return [
    ['Close-in guns', ship.sys('pdc'), close.text],
    ...(flak.n ? [['Flak', ship.sys('pdc'), flak.text]] : []),
    ['Torpedo tubes', (ship.node(L.weapons.tubes?.magazine)?.health ?? 100) / 100, `${guns.tubeStock} torpedoes`],
    ...(HAS.spinal
      ? [['Railgun', ship.power && !plant.hot ? 1 : 0.3, `${guns.rail.stock} slugs · ${guns.rail.charge >= 1 ? 'charged' : `${Math.round(guns.rail.charge * 100)}%`}`]]
      : HAS.broadside
        ? [['Broadside', Math.min(...['port', 'starboard'].map((k) => (guns.broadsideSide(k).fed ? 1 : 0.2))), ['port', 'starboard'].map((k) => `${k} ${guns.broad[k].stock}${guns.broad[k].t > 0 ? ' (reloading)' : ''}`).join(' · ')]]
        : []),
    ...(guns.railSides
      ? [['Railguns', Math.min(...guns.railSides.map((k) => { const r = guns.railSide(k, null); return r.ok ? (ship.power && !plant.hot ? 1 : 0.3) : 0.2; })), guns.railSides.map((k) => `${k} ${guns.rail[k].stock}${guns.rail[k].charge < 1 ? ` (${Math.round(guns.rail[k].charge * 100)}%)` : ''}`).join(' · ')]]
      : []),
    ...plant.rows(),
    ...(parts ? parts.rows() : []),
    ...(hullRepair ? hullRepair.rows() : [])
  ];
};
// The helm's sight (helmsight.mjs): the railgun's pip, the nav plot, the heat and the Δv, over the view from the helm.
const helmSight = new HelmSight(C, { body, helm, thrusters: thrusterList, rcs: thrusters, guns, plant, ship, dc });
// The career: orders from the officers, drills, promotions, and the ship opening up as you earn it. Free roam (any
// `?at=` or `?view=`, or the start screen's button) has everything open.
// A ship with no career.json gets an empty one (`Career.none`): no officers, no orders, everything open.
if (SHIP_ID !== 'carrier') Career.key = `threadspace.${SHIP_ID}.career`; // each ship's career saves under its own key
// Your trade, put into the career's start and words and your line on the watch bill (src/core/trade.mjs), before
// anything reads them.
const tradeOf = (y) => TRADES?.byId.get(y.trade) ?? null;
const putTrade = (y) => tradeOf(y) && applyTrade(K, W, tradeOf(y), { roomName: (id) => C.rooms.get(id)?.name, people: PEOPLE, ship: SHIP_ID });
putTrade(you);
const career = new Career(C, K ?? Career.none, { dc, ship, guns, fighter, obj: C.obj, body, sfx, voices, G });
if (loadVoyage().career?.you) career.you = you;

// The ship's routine (watch.mjs): the clock and the bells, the watches, the crew at their posts by watch, the watch
// bill, your bunk and your section's muster. ?crew=0 leaves the crew ashore (the officers still come aboard).
// A ship with no watches.json has only a clock (`NoRoutine`): her crew are at their posts all the time.
const routine = W ? new Routine(C, W, { sfx, crew: q.get('crew') !== '0', ship, dc }) : new NoRoutine(C, { crew: q.get('crew') !== '0' || q.has('board') }); // a prize's crew are the boarding's defenders
// The airless hangar's crews at work (hangar-crew.mjs): towing, checking the fighters, hauling a hose, drifting between
// the holds; it takes the routine's hangar posts as they come aboard, so it is made before any of them can.
const hangarCrew = q.get('crew') !== '0' ? new HangarCrew(C, {
  parked: (i) => { const f = G.fighter, obj = C.fighters?.[i]; return !!obj && (f?.obj !== obj || f.phase === 'seated' || f.phase === 'parked'); },
  mending: (i) => !!G.repairs?.jobs?.has(i)
}) : null;
// People passing along the fixed hull's long passages, weightless (traffic.mjs).
const traffic = !C.drums ? null : new Traffic(C, { crew: q.get('crew') !== '0' });
Object.assign(G, { hangarCrew, traffic }); // for the roster (roster.mjs): they can be gone into too
const crew = routine.crew;
career.routine = routine;
career.nav = helmSight; // the transit step's waypoint
const sleepEl = document.getElementById('c-sleep');
routine.tell = (who, text, secs = 6) => (career.on ? career.tell(who, text, secs) : routine.note(who ? `${who.name}: ${text}` : text, secs));
routine.onTurnIn = (go) => {
  // Lights out, the hours go by, and someone shakes your bunk.
  fading = true;
  fadeEl.classList.add('on');
  setTimeout(() => {
    go();
    sleepEl.textContent = `You sleep. ${fmt(routine.t)}: someone shakes your bunk.`;
    sleepEl.hidden = false;
    setTimeout(() => {
      sleepEl.hidden = true;
      fadeEl.classList.remove('on');
      career.woke();
      if (career.on) career.save();
      setTimeout(() => (fading = false), 300);
    }, 2400);
  }, 500);
};
routine.onMuster = (present, leader, line) => career.musterCalled(present, leader, line);
// Your things and your berth (src/core/things.mjs, rack.mjs): your rack and locker in your trade's quarters aboard the
// carrier, your stowage at the fourth bunk on the cutter.
const things = TH && TRADES ? new Things(TH, tradeOf(you), you.seed, { bus: C.bus }) : null;
const rack = (G.rack = things ? new YourRack(C, { things, dc, input: { lock: () => input.lock(), unlock: () => input.unlock() }, tell: (t) => routine.note(t, 4) }) : null);
rack?.place({ bunk: W?.you?.bunk, trade: tradeOf(you), you });
// The off-watch hands in the drums (hands.mjs): in the rooms by the routine, at the lifts at the change of watch, up
// the spokes at action stations. Only round you, and only out of your sight.
const hands = C.drums && W?.drum && q.get('crew') !== '0' ? new Hands(C, W.drum, { routine, ship, sfx, camera }) : null;

// The announcer (src/core/announcer.mjs): every call the ship makes, said to whoever it is for, by the tannoy, their
// headset or the cockpit radio, with a subtitle (#c-sub). Who you are is your rank's nets (free roam: every net) and
// the seat you are in.
const speakers = Object.fromEntries([...Object.entries(V.speakers), ...[...callers.values(), ...(K?.people ?? []), ...(W?.sections ?? []).map((s) => s.leader)].map((p) => [p.id, { label: p.name }])]);
const announcer = new Announcer(C, CALLS, {
  voices, sfx, speakers, nets: V.nets, el: document.getElementById('c-sub'),
  airOf: (id) => ship.airOf(id), unsafe: L.integrity.air.unsafe
});
const SEAT_NET = { helm: 'bridge', gun: 'gunners', fighter: 'flight' };
// The rooms brought to life (life.mjs): each room's day by the clock, its keeper, your tasks there, and what it does at
// general quarters, a fire or a breach. Its people are drawn with the drums' hands (`hands.life`).
const life = (G.life = LIFE?.size ? new RoomLife(C, LIFE, {
  routine, ship, dc, things, hands, announcer, crew: q.get('crew') !== '0',
  trade: () => tradeOf(you), nameOf: (id) => PEOPLE.get(id)?.name ?? id
}) : null);
if (hands) hands.life = life;
announcer.you = () => {
  const depts = new Set(career.on ? career.nets : DEPTS);
  if (SEAT_NET[mode]) depts.add(SEAT_NET[mode]);
  const room = mode === 'walk' ? walk.roomNow() : mode === 'helm' ? HELM_ROOM : null;
  return { mode, room, sealed: !!ship.helmet || mode === 'eva', depts };
};

const walker = new Walker(C.decks.get(L.spawn.deck));
const input = new Input(canvas);
const cut = new Cutaway(C, camera, canvas, document.getElementById('c-labels'));
const CAM0 = { near: camera.near, far: camera.far }; // the game's lens (render.mjs), put back after the map's
// A right click (no drag) with her cut open: she moves there, as on the map (design/COMMAND.md step 10). A right drag
// pans, as before.
{
  let down = null;
  canvas.addEventListener('pointerdown', (e) => (down = e.button === 2 ? { x: e.clientX, y: e.clientY } : null));
  canvas.addEventListener('pointerup', (e) => {
    const d = down;
    down = null;
    if (!d || e.button !== 2 || mode !== 'cutaway' || cut.lens || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return;
    const r = canvas.getBoundingClientRect();
    G.space?.cutOrder(e.clientX - r.left, e.clientY - r.top, e.ctrlKey || e.metaKey || e.shiftKey);
  });
}
const hud = new CarrierHud(cut);
hud.onLevel = (i) => cut.setLevel(i);
const drive = new Drive({ thrusters: thrusterList, body, dc, helmSight, spin: G.SPIN }); // what the drive's push feels like aboard
// The ship's voice on what breaks and comes back: the drive, power, a leak, the jets (status-calls.mjs).
const status = new StatusCalls(C, { ship, plant, thrusters: thrusterList, fighter, guns, flightAudio, ambience, sfx, carried: () => !!berth?.carried });
helmSight.lightDelay = () => drive.delay();

Object.assign(G, {
  C, walker, input, hud, cut, sfx, dc, ship, guns, plant, helm, helmSight, body, fighter, approach, cockpit, career, routine,
  hands, doors, drive, deckOf, blenderFighters, helmDeck: BRIDGE_DECK
});
const walk = (G.walk = new WalkSeat(G));
const guide = new Guide(C, walker, { on: q.get('guide') !== '0' }); // the gold diamond on the way to your order (guide.mjs)
const rescue = (G.rescue = fighter && new Rescue(G)); // the tanker and the tug, called from the cockpit (rescue.mjs)
// A damaged fighter on her pad is mended by drones and the deck crew, and held until she is (fighter-repair.mjs).
const repairs = (G.repairs = guns.fdmg && L.fighter.repair ? new Repairs(G, { crew: q.get('crew') !== '0' }) : null);
// The carrier's own outside parts and what a hit on each does, and the drones and parties that mend her (ROADMAP phase
// 9 session 4: carrier-damage.mjs, carrier-repair.mjs).
Object.assign(G, { thrusterList, carrierGas });
const parts = (G.parts = ship.parts = L.integrity.parts ? new CarrierDamage(G) : null);
const hullRepair = (G.repair = ship.repair = parts ? new HullRepair(G, { crew: q.get('crew') !== '0' }) : null);
walker.floater = new Floater(G); // weightless: the handholds, pushing off, drifting, the puffer (weightless.mjs)
// The deep (deep.mjs): how far from home you are, and what that does to the light, the dust, the radio and the crew;
// and the deep's events. The ship's small signs of life (aboard.mjs): the hull ticking in the sun, the lamps dipping.
// The CIC's picture of a raid seen coming, general quarters (Y) and time compression (, .): contacts.mjs.
const contacts = (G.contacts = new Contacts(G, { guns, ship, dc, el: document.getElementById('c-contact') }));
helmSight.contacts = contacts;
// Seeing the others from the seat (targeting.mjs, design/PLAYABLE.md "Seeing the others"): the marks on the HUDs, the
// target (T Y B U, Esc) and whoever last hit you. It reads the fleet's lists and changes nothing.
const targeting = (G.targeting = helmSight.targeting = new Targeting(G));
const deep = (G.deep = new Deep(G, {
  home: () => host?.obj ?? C.obj, world, view, ambience, announcer, sfx,
  crew: () => (orders?.crew ?? []).map((c) => ({ id: c.id, who: c.who }))
}));
const aboard = (G.aboard = new Aboard(G, { view, ambience, lightPool }));
let beacons = null, hostBeacons = null; // her running lights and her host's (beacons.mjs), once the hulls are built
const helmSeat = new HelmSeat(G);
const fighterSeat = fighter && new FighterSeat(G);
// The Skua's two seats (skua-crew.mjs): Tab swaps you between her pilot and her gunner; the other flies or fights alone.
const skuaCrew = (G.skua = fighter && L.skua ? new SkuaCrew(G) : null);
const gunSeat = new GunSeat(G);
const cutSeat = new CutawaySeat(G);
// The space map's "seat" (space-map.mjs): no camera of its own to place (the map draws itself), its keys are the map's.
const spaceSeat = { frame() {}, key: (code) => G.space?.key(code) }; // (its line at the top is the map's bar: `setMode` clears the HUD's)
const seats = { walk, helm: helmSeat, ...(fighterSeat ? { fighter: fighterSeat } : {}), gun: gunSeat, cutaway: cutSeat, space: spaceSeat };
G.cockpit = cockpit;
Object.assign(G, {
  scene, seats,
  say: (t, secs = 5) => routine.note(t, secs),
  // The crew at her helm (pilot.mjs), made the first time the space map gives her an order (fleet.mjs): the carrier's
  // helmsman flies quietly (the pilot's calls are the cutter commander's). A small ship's own pilot is made below.
  // Her hands are the command department's training (crew-life.mjs `helmSkill`; 0.8, the pilot's default, as she began).
  crewPilot: () => (pilot ??= G.pilot = window.__carrier.pilot = new Pilot(G, { who: 'Helmsman', calls: false, seed: seed ?? 1, minMain: 0.2, replan: true, skill: G.crew?.helmSkill() }))
});
// The ship's command (design/COMMAND.md phase 3): the ship view's crew (roster.mjs, ship-view.mjs) and going into any of
// them (possess.mjs). Someone aboard another ship is reached through the crossing (`cross`, below).
const roster = (G.roster = new Roster(G, { here: SHIP_ID, people: PEOPLE, helmRoom: HELM_ROOM }));
const possession = (G.possession = new Possession(G, { roster, seats, cross: (e) => cross(e), say: (t) => routine.note(t, 6) }));
const shipView = (G.shipView = new ShipView(G, { roster, possession, cut, camera }));
// The drums held still (wheel.mjs, design/PLAYABLE.md step 4): a drum's level in the ship view shows her plan; a room
// clicked side on, or on the plan, opens its card.
const wheel = (G.wheel = C.drums ? new Wheel(G, shipView) : null);
shipView.wheel = wheel;
cut.onLevel = (lv) => wheel?.show(cut.on && lv.drum ? lv.drum : null);
cut.onRoom = (id, x, y) => shipView.showRoom(id, x, y);
let hidAlongside = false; // the moored frigates hidden while the ship view is side on or on a drum
// The crew as Sims (crew-life.mjs, crew-panel.mjs): their needs on the ship's clock, the rooms you buy, the recruits,
// and in the ship view the crew panel (C) and a person's needs on their card. Made before any drum segment is built,
// so a room bought on an earlier visit is furnished as it is built (drum.mjs `C.furnish`).
const crewLife = (G.crew = CREW ? new CrewLife(G, { D: CREW, kinds: KINDS, W, ship: SHIP_ID }) : null);
const crewPanel = (G.crewPanel = crewLife ? new CrewPanel(G, crewLife, { shipView, say: (t) => routine.note(t, 6) }) : null);
walk.goDeck(L.spawn.deck, L.spawn.at[0], L.spawn.at[1], L.spawn.yaw);
// Your own arms in first person (arms.mjs, design/ARMS.md): your body and skin from the card, in what you are wearing,
// on the hold, the helm's grips or the turret's. It reads what you are doing and writes nothing but its own bones.
const _grip = (I, g) => g && { p: g.p.clone().applyMatrix4(I.group.matrixWorld), axis: g.axis.clone().transformDirection(I.group.matrixWorld), r: g.r };
const arms = (G.arms = new Arms(scene, () => {
  const hg = C.grips?.helm, hI = hg && C.decks.get(hg.deck), cab = mode === 'gun' ? guns.cab : null;
  cab?.yoke.updateMatrixWorld(); // placed on the sight this frame (turret-cab.mjs `frame`), drawn only at the render
  return {
    mode, outlook: helmSeat.outlook, fading, walk, walker, floater: walker.floater,
    cards: { start: !document.getElementById('c-start').hidden || !!whoCard?.isOpen, up: !!(rack?.open || routine.billOpen || orders?.open) },
    use: mode === 'walk' && !walker.float && !!walker.nearestUse(),
    helmGrips: mode === 'helm' && hI ? { L: _grip(hI, hg.L), R: _grip(hI, hg.R) } : null,
    gun: mode === 'gun' ? { seated: guns.seated, zoom: guns.zoom, grips: cab?.grips && cab.yoke.visible ? cab.grips.map((g) => ({ p: g.p.clone().applyMatrix4(cab.yoke.matrixWorld), axis: g.axis.clone().transformDirection(cab.yoke.matrixWorld), r: g.r })) : null } : null
  };
}));

input.onAction = (code) => {
  if (fading) return;
  // In a Skua, Tab is the other seat (skua-crew.mjs), and ` (backquote) does what Tab does everywhere else.
  if (code === 'Tab' && mode === 'fighter' && skuaCrew?.on) return skuaCrew.swap();
  if (code === 'Backquote') code = 'Tab';
  if (code === 'Tab') {
    // One outside view (design/COMMAND.md step 10): Tab goes from the person you are in to outside, as you left it
    // (zoomed in on her with her cut open, or the map), and back to the person (possess.mjs); with nobody, the last
    // person you were in. With nobody ever, in the command's views, there is no one to go back to yet, so Tab goes
    // between her cut open and the map.
    if (!overview(mode)) return setMode(G.space && lastOutside === 'space' ? 'space' : 'cutaway');
    if (possession.cur) return possession.resume();
    if (possession.last && G.command) return possession.back();
    // Back from a carried ship's page to the map (`toHostMap`): Tab goes back across to who you were in aboard her.
    const R = G.returnTo, ru = R && G.fleet?.unit(R.unit);
    if (ru && !possession.cur) return G.fleet.crossTo(ru, R.key);
    if (G.command && G.space) return setMode(mode === 'cutaway' ? 'space' : 'cutaway'), routine.note('Pick someone to take control of: click them, or choose them from the crew list (N).', 4);
    return backTo(modeBefore);
  }
  if (code === 'Backspace') return possession.back(); // back to the last person you were in
  if (mode === 'space' && G.space.key(code)) return; // the map's keys (space-map.mjs)
  // Y: general quarters while the CIC's contact card offers it (a raid tracked, the ship not at stations), and in a seat
  // that targets the next of ours otherwise (targeting.mjs).
  const gqOffered = !!contacts.track && !ship.stations;
  if (code === 'Period' || code === 'Comma' || (code === 'KeyY' && (gqOffered || !targeting.seat(mode)))) return contacts.key(code); // time compression, general quarters
  if (mode === 'space') return;
  if (mode === 'cutaway') return cutSeat.key(code);
  if (G.boarding?.key(code)) return; // a prize taken: 1 claim, 2 scuttle (boarding.mjs)
  if (G.ram?.key(code)) return; // the Shrike clamped to a Cleaver: E goes into the fight (ram.mjs)
  if (orders?.key(code, mode)) return; // a small ship's crew: O, and with the card up its keys (crew-orders.mjs)
  if (rack?.open) return; // your locker is open: its card has the keys (rack.mjs)
  if (routine.billOpen) {
    // The watch bill is up: E or B puts it away.
    if (code === 'KeyE' || code === 'KeyB') routine.closeBill();
    return;
  }
  if (career.blocks(code, mode)) return; // a key the career keeps from you yet (L: launch and recovery by your own hand)
  // Nobody flies her home with someone outside on the lanyard (eva.mjs).
  if (mode === 'helm' && code === 'KeyL' && (G.eva?.w || G.eva?.cycling)) return routine.note('Not with someone outside on the lanyard: bring them in first (crew orders, 9).', 4);
  if (targeting.key(code, mode)) return; // T Y B U: the target (targeting.mjs)
  seats[mode].key(code);
};

/** Whether you can see out of the ship from where you are: from any seat but walking; walking, see `walk.seesOut`. */
function seesOut() {
  return mode !== 'walk' || walk.seesOut();
}

/** Into seat or view `m`. `pose` { pos, target } (world): going between the two outside views on the zoom
 *  (`outside`), the camera as it was, so the view goes on from there. */
function setMode(m, pose = null) {
  if (m === mode) return;
  if (m === 'space' && toHostMap()) return; // a carried ship's page: the map is her host's (below)
  if (mode === 'cutaway') cut.exit(), G.shipView?.exit(), G.wheel?.show(null), G.space?.cutOut();
  if (mode === 'space') {
    G.space?.exit();
    // The map's lens reaches 400 km (space-map.mjs `place`); the rest of the game's, as render.mjs made it.
    camera.near = CAM0.near;
    camera.far = CAM0.far;
    camera.updateProjectionMatrix();
  }
  // Out of a fighter in flight to a view: she flies on with her flight (fleet.mjs; Tab takes her back, possess.mjs).
  if (mode === 'fighter' && overview(m) && fighter?.flying) G.fleet?.swapOut();
  if (overview(m)) {
    if (!overview(mode)) modeBefore = mode;
    input.unlock();
    input.lockAllowed = false;
    if (m === 'cutaway') cut.enter(pose);
    lastOutside = m;
  } else input.lockAllowed = true;
  mode = m;
  hud.mode(m);
  if (m === 'cutaway') G.shipView?.enter(); // the crew on it (ship-view.mjs)
  if (m === 'space') G.space?.enter(pose), hud.where(''), hud.use(null); // the patch of space round her (space-map.mjs)
}

/** One outside view (design/COMMAND.md step 10, Richard, 28 November 2026: "there maybe need to be a fusion between
 *  these two views"). The map and the ship view are one: wheel in on her on the map and, closer than `OPEN.in` of her
 *  length, she opens (the cutaway takes over from the map's camera, at a deck); wheel out of her past `OPEN.out` and
 *  the map takes it back. The gap between the two keeps it from flicking. Not while an order waits for its target on
 *  the map, nor from the section or a drum held still (their cameras are fixed). */
const OPEN = { in: 1.15, out: 1.5 };
function outside() {
  const S = G.space, len = L.length;
  if (!S || fading || !len) return;
  if (mode === 'space' && S.on && !S.arm && (S.follow === 'carrier' || !S.follow) && S.dist < OPEN.in * len && S.distGoal <= S.dist * 1.001 && S.center.distanceTo(C.obj.position) < len * 0.6) {
    // At a deck: the one she was last opened at, else her middle one.
    if (!cut.levels[cut.level]?.deck) cut.setLevel(cut.levelOf(`deck-${L.decks[Math.floor((L.decks.length - 1) / 2)].id}`));
    setMode('cutaway', { pos: S.cam.position.clone(), target: S.center.clone() });
  } else if (mode === 'cutaway' && (cut.reach ?? 0) > OPEN.out * len) {
    setMode('space', { pos: camera.position.clone(), target: cut.controls.target.clone() });
  }
}

/** Back to seat `m` from a view: a fighter that flew on without you (fleet.mjs `swapOut`) is taken back first. */
function backTo(m) {
  if (m === 'fighter' && !fighter?.obj && G.fleet?.yours) {
    const why = G.fleet.board(G.fleet.yours);
    if (why) routine.note(why, 4);
    return;
  }
  setMode(m);
}

function fadeThen(fn) {
  fading = true;
  fadeEl.classList.add('on');
  setTimeout(() => {
    fn();
    fadeEl.classList.remove('on');
    setTimeout(() => (fading = false), 300);
  }, 380);
}

// --- the frame -------------------------------------------------------------------------------------------------------

const IDLE = { keys: new Set(), dx: 0, dy: 0, wheel: 0, clicked: false, trigger: false };
let last = performance.now(), time = 0, avgDt = 1 / 60, saveT = 15;
let collide = null; // made once the ship's outside is gathered, at the end of this file
let bump = null; // the ship you fly against her host (collide.mjs `ShipCollisions`), made with the host
let host = null; // ?host=<id>: a second ship beside her, made at the end of this file
let berth = null; // ?berth=<id>: she is carried in that berth of the host's hangar (berth.mjs), made with the host
let pilot = null; // the crew at the helm (pilot.mjs): a carried ship's, made with her berth; a small ship's own, at the end
let mend = null, orders = null; // a small ship's crew: mending her (mend.mjs) and who does what (crew-orders.mjs)
let upkeep = null; // a carried ship's upkeep on her cradle, her damage kept between pages (upkeep.mjs)
let hostDoors = null, hostHangar = null; // the host's bay doors, worked from here, and her hangar deck, drawn round you

function frame() {
  const now = performance.now();
  budget.frame((now - last) / 1000);
  // Time compression (contacts.mjs): the extra time as more steps of the simulation, and only the last one drawn.
  // On the space map, paused or slowed while you plan (space-map.mjs `steps`), and drawn whether time runs or not.
  const real = Math.min(0.1, (now - last) / 1000), steps = G.space ? G.space.steps(real) : contacts.steps(real);
  for (let i = 0; i < steps.length; i++) tick(steps[i], i === steps.length - 1, real);
  if (mode === 'cutaway' && !steps.length) drawCut(real); // her cut open, time stopped: the camera and the render still go
  G.space?.draw(real);
  if (mode === 'cutaway') G.space?.cutDraw(real, camera); // her plan, the orders in force, and the pause, while she is open
  outside(); // wheeled in close on her, she opens; wheeled out, the map (design/COMMAND.md step 10)
  if (mode === 'space' && G.space?.on) drawSpace(real); // paused or not, the world from the map's camera
  G.missions?.draw(real); // the mission's card (missions.mjs)
  G.screen?.frame(); // what is on screen, and the drawers (screen.mjs)
  last = now;
  requestAnimationFrame(frame);
}

/** One step of everything, then a render. The page calls it every animation frame; `__carrier.tick()` can call it by
 *  hand (a hidden tab gets no animation frames). The order matters (tools/carrier-check.mjs checks it holds): you move,
 *  the ship's systems step, the doors, the guns, then what is drawn, the seat's camera, the sound, the routine, the
 *  lights and the render. */
const ambLast = {}; // where you were last frame: your boots in the suit's room tone (ambience.mjs)
/** What the host's hangar is doing to her, for the sound through the cradle (ambience.mjs `hostFrame`). Reads only. */
function hostSound() {
  const onCradle = berth.phase === 'berthed';
  return {
    phase: berth.phase,
    door: berth.hostDoors?.kOf(berth.spec.door) ?? 0,
    push: berth.phase === 'launch' ? berth.v : 0,
    work: onCradle && !!upkeep?.job,
    fuel: onCradle && !!upkeep && upkeep.prop() < 1,
    rearm: onCradle && !!upkeep && (L.weapons?.turrets ?? []).some((_, i) => upkeep.stock(i) < upkeep.full)
  };
}
const _lurch = new THREE.Vector3();
/** `draw` false: a step of time compression, which only the frame's last step draws. `real`: the wall clock's
 *  seconds this frame (the subtitles keep to it). */
function tick(dt, draw = true, real = dt) {
  time += dt;
  avgDt += (dt - avgDt) * 0.05;
  const f = input.frame();

  walk.move(f, dt);
  drive.hold();
  // Carried in a berth, her place is her host's to give (berth.mjs): the helm's hands do nothing until the hand-over.
  // The crew's pilot (pilot.mjs), flying a plan, gives the helm its command in place of your hands.
  orders?.frame(dt, mode); // the crew's jobs: starts or stops the pilot's plan for the helm's order
  const crewCmd = pilot?.frame(dt) ?? null;
  G.docking?.frame(dt, mode); // a prize beside her (docking.mjs): her tumble, the helm's rest, the crew's pilot, the catch
  if (berth?.carried) {
    thrusters.allocate(new Array(6).fill(0));
    berth.frame(dt);
  } else if (G.docking?.rigid) G.docking.hold(dt); // docked: held to the prize, port to port
  else if (G.ram?.rigid) G.ram.hold(); // the Shrike's collar in a Kiln ship's hull (ram.mjs)
  else helm.frame(crewCmd ?? (mode === 'helm' ? f : IDLE), dt, !!crewCmd || mode === 'helm');
  hostDoors?.frame(dt);
  G.tow?.frame(dt); // flight control's tug, after the berth has placed her (tow.mjs)
  berth?.lane?.frame(dt, mode === 'helm' && !fading); // the recovery lane: where she is on it, the capture or the wave-off (recovery.mjs)
  drive.standBy(dt, helm, mode === 'helm');
  if (fighter) {
    const padSide = L.fighters[fighter.index]?.side; // she goes out and comes in on her pad's side: that door
    // A frigate's fighter (fighter.mjs `rider`) drops from her bay under the frigate: no door, no lane.
    fighter.frame(mode === 'fighter' ? f : IDLE, dt, mode === 'fighter' && !skuaCrew?.gunner, { carrier: body, bayOpen: fighter.rider ? true : doors.openOn(padSide) });
    rescue.frame(dt); // a tanker or a tug out to her: after she has moved, so the tow bar holds her where it is
    // The approach lane: lit while you are out in her, and flight control catches you at its end.
    const lane = approach.frame(dt, fighter, body, mode !== 'walk' && !fighter.rider && (fighter.flying || fighter.phase === 'landing'));
    if (mode === 'fighter' && fighter.flying && !fighter.rider && lane.call === 'catch' && doors.openOn(padSide)) fighter.capture(lane);
  }
  updatePlumes(thrusterList, time, carrierGas, dt, puffs);
  G.fleet?.drives(dt, time, carrierGas, puffs); // the map's cutters: their drive and jets lit as they fly (fleet.mjs)
  carrierGas.stepTick();
  gas.frame(dt, time);
  carrierGas.frame(dt, time);
  puffs.frame(dt);
  blazes.frame(dt);
  if (fighter) {
    flightAudio.setActive(mode === 'fighter' && fighter.aboard);
    flightAudio.frame(fighter.flight);
  }
  machineryFrame(C, time, { power: ship.power, reactor: ship.sys('reactor') });
  setsFrame(C, dt, time);
  ship.auto = autoRaids && career.allows('raids') && !G.missions?.holdsRaids; // raiders come by themselves once you are a gunner; in a mission, its own
  dc.frame(dt, f, walker, mode);
  ship.frame(dt, f, walker, mode);
  plant.frame(dt, { stations: ship.stations }); // after integrity has set the thrusters' health: heat and tanks cap the drive
  parts?.frame(dt); // what each hurt part does (next frame's thrusters, turrets, doors, drums), and a holed tank's push
  helmSeat.fire(f);
  doors.frame(dt);
  C.obj.updateMatrixWorld(true);
  collide?.tick(dt);
  collide?.frame(dt); // the fighter against the ship: after everything has moved, before her guns fire
  bump?.tick(dt);
  bump?.frame(dt); // the ship you fly against her host (not while her berth carries her)
  G.boarding?.frame(dt, mode === 'walk' && !fading ? f : IDLE, mode); // a boarding fought aboard her (boarding.mjs)
  G.eva?.frame(dt, mode === 'eva' ? f : IDLE, mode); // a space walk from her airlock: the lock, the line, the one outside (eva.mjs)
  if (fighter) guns.fly(fighter, mode === 'fighter' && !fading && f.trigger && !skuaCrew?.gunner); // her cannon: the mouse button, out in space
  skuaCrew?.frame(dt, mode === 'fighter' && !fading ? f : IDLE, mode); // a Skua's turret: yours, or her gunner's (skua-crew.mjs)
  guns.frame(dt, mode === 'gun' ? f : IDLE, mode, camera);
  contacts.frame(dt); // the CIC's picture of a raid seen coming, general quarters and time compression
  G.fleet?.frame(dt); // the space map's ships, cheaply: her flights and cutters flying their orders (fleet.mjs)
  G.kiln?.frame(dt); // the Kiln Compact's fleet, when there is one (kiln.mjs)
  G.skirmish?.frame(dt, camera); // the cheap fight seen: tracers, hits, explosions, the cheap ships' turrets (skirmish.mjs)
  G.missions?.frame(dt, time); // the mission in this patch of space: its rules, raids, things and resources (missions.mjs)
  guns.fdmg?.frame(dt, { cockpit: mode === 'fighter' && !fading }); // her damage seen and heard: looks only
  repairs?.frame(dt, f, walker, mode); // the repair crews on the damaged fighters' pads; holds the one you are in
  hullRepair?.frame(dt, f, walker, mode); // the drones and damage control parties mending her, by priority
  mend?.frame(dt, orders ? orders.crew.filter((c) => c.job === 'repair') : [], f, walker, mode); // her hands and you mending her systems
  upkeep?.frame(dt, { working: berth?.phase === 'berthed' }); // a carried ship's hangar crew, while she is on her cradle
  G.berths?.frame(dt, f, walker, mode); // the carried ships' upkeep, seen from the host

  // Which decks are drawn: the one you stand on; the bridge from the helm; none from the chase view; the hangar deck
  // from a fighter (you are in it, or you can see into it through the open bay); all in the cutaway.
  const bridgeView = mode === 'helm' && helmSeat.outlook === 'bridge';
  for (const [id, I] of C.decks) {
    I.group.visible = mode === 'cutaway' || (mode === 'walk' && walk.fixedShown(id)) || (bridgeView && id === BRIDGE_DECK) || (mode === 'fighter' && id === HANGAR_DECK);
  }
  // Only what you can see from here: the outside when you can see out, the machinery behind the fixed hull's windows
  // only from the fixed hull.
  const out = seesOut();
  const { drumNow, hubNow, swing, ride } = walk;
  C.exterior.visible = out;
  world.visible = out;
  C.machinery.visible = mode !== 'eva' && (mode !== 'helm' || helmSeat.outlook === 'bridge') && !(mode === 'walk' && (drumNow || hubNow || swing || ride || walk.podNow));
  // The drums: their blocks through the cutaway, their outside through the sleeve's open ends when you can see out,
  // and the segments round you while you walk in one.
  if (C.drums) {
    C.drums.group.visible = mode === 'cutaway' || out || (mode === 'walk' && !!(drumNow || hubNow || swing)); // `out`: through the sleeve's open ends
    // In the ship view the whole ship shows the drums as they are (the wheels turning, their spokes and lifts: the sleeve
    // is an open frame, design/PLAYABLE.md step 5); a deck or the section cut shows the rooms as blocks.
    // The ship view shows the wheels as they are, turning, at every level (Richard, 27 November 2026: the room blocks at
    // a cut level read as solid shapes again); their rooms will have their own de-spun view (PLAYABLE.md step 4).
    for (const h of C.drums.halves) (h.blocks.visible = false), (h.segs.visible = mode === 'walk' && !!drumNow), (h.outside.visible = out || mode === 'cutaway');
  }
  // Side on and a drum held still (cutaway.mjs `lens`, PLAYABLE.md step 4): her alone, the moored frigates hidden (they
  // lie across her beam, between the camera and the cut). Held still, only that drum is drawn, turning dimly behind its
  // plan (wheel.mjs): her hull, decks and the world are hidden.
  const lens = mode === 'cutaway' ? cut.lens : null;
  if (!!lens !== hidAlongside) {
    hidAlongside = !!lens;
    for (const s of G.moorings?.ships ?? []) s.group.visible = !hidAlongside;
  }
  if (lens === 'wheel') {
    const hid = cut.levels[cut.level].drum;
    C.exterior.visible = world.visible = C.machinery.visible = false;
    for (const I of C.decks.values()) I.group.visible = false;
    for (const h of C.drums?.halves ?? []) h.outside.visible = h.id === hid;
  }
  if (mode === 'cutaway') C.overlay.visible = lens !== 'wheel';
  drumsFrame(C, dt);
  G.ram?.frame(dt); // the Shrike's collar near a Kiln ship adrift: out, and the hit judged (ram.mjs)
  C.fittings?.frame(dt); // a frigate's pods, collar and booms (fittings.mjs)
  G.pods?.frame(mode === 'walk'); // the pods' rooms follow them; the one you are in is drawn (pods.mjs)
  G.moorings?.frame(dt); // the frigates moored beside her, or flying (moorings.mjs)
  if (host) {
    // The cutaway's planes are on materials both ships share (util.mjs `mat`), and would cut her too: not drawn there.
    host.obj.visible = mode !== 'cutaway';
    drumsFrame(host, dt);
    // Her hangar is drawn while you are in it or near enough to see in through an open door.
    if (hostHangar) hostHangar.group.visible = !!berth && (berth.carried || camera.position.distanceToSquared(host.obj.position) < 1500 ** 2);
  }
  // A drum deck is drawn while you walk in it (and only the segments round you: the rest are hidden, and so is whoever
  // stands in them).
  const drawnDeck = (d) => (C.isDrum(d) ? mode === 'walk' && walk.drumNow?.I.deck.id === d : C.decks.get(d).group.visible);
  lodFrame(camera, dt); // who is near enough for the full look, the rest in the crowd's (crowd.mjs)
  tickCrew(crew, dt, drawnDeck);
  if (hands) tickCrew(hands.crew, dt, drawnDeck);
  if (life) tickCrew(life.crew, dt, drawnDeck);
  if (G.boarding?.crew) tickCrew(G.boarding.crew, dt, drawnDeck); // the boarding party (boarding.mjs)
  if (repairs) tickCrew(repairs.crew, dt, drawnDeck);
  if (hullRepair) tickCrew(hullRepair.crew, dt, drawnDeck);
  if (traffic) tickCrew(traffic.crew, dt, drawnDeck);
  if (hangarCrew?.room) tickCrew(hangarCrew.crew, dt, drawnDeck), hangarCrew.frame(dt, drawnDeck(hangarCrew.room.deck));
  career.tickPeople(dt, (p) => drawnDeck(p.deck) && (!C.isDrum(p.deck) || p.I.group.visible));
  possession.frame(dt); // the seat you are in, and the people you let go on their way back to their spots (possess.mjs)

  // The main drive's push, what it does to you, and the seat's camera and HUD.
  const push = drive.frame(dt);
  aboard.frame(dt, { inside: mode !== 'fighter' && mode !== 'cutaway' }); // the hull ticking, the lamps dipping as she lights
  C.push = push; // the gimballed couches swing round for a burn (floating.mjs `gimbal`)
  walk.feel(push, dt);
  targeting.frame(dt); // what is about you, and your target, before the seat's HUD draws them (targeting.mjs)
  seats[mode].frame(dt, drive, f); // (`f`: the helm's outside view orbits on the right button)
  walker.floater.tick(dt, mode); // an injury healing, and the brace countdown (weightless.mjs)
  // A hit shakes you, the harder the nearer it struck (aboard only: from outside you see it instead).
  if (ship.shake > 0.01 && (mode === 'walk' || mode === 'gun' || bridgeView)) {
    const s = ship.shake;
    camera.position.x += (Math.random() - 0.5) * s * 0.12;
    camera.position.y += (Math.random() - 0.5) * s * 0.12;
    camera.rotateZ((Math.random() - 0.5) * s * 0.02);
  }
  // A torpedo hit's lurch (integrity.mjs `impact`): the room jumps along the blast and rings back, so the view jumps
  // the other way. Loose and weightless, the Floater throws you for real as well (weightless.mjs `jolt`).
  // A sharp jump that rings at 2 Hz, then the slow sway of the whole hull taking it, at half a hertz.
  const lurch = ship.lurch;
  if (lurch && (lurch.t += dt) < 3) {
    if (mode === 'walk' || mode === 'gun' || bridgeView) {
      const t = lurch.t;
      const k = lurch.size * (0.32 * Math.exp(-t * 3) * Math.cos(t * 13) + 0.18 * Math.exp(-t * 1.1) * Math.sin(t * 3.2));
      camera.position.addScaledVector(_lurch.copy(lurch.dir).transformDirection(C.frame.matrixWorld), -k);
      camera.rotateX(k * 0.12);
      camera.rotateZ(lurch.size * 0.025 * Math.exp(-t * 1.1) * Math.sin(t * 2.6));
    }
  } else if (lurch) ship.lurch = null;
  // Her guns and the hits, through the structure (gunfeel.mjs); in the cockpit, your own cannon's shiver.
  ship.aboard = mode === 'walk' || mode === 'gun' || mode === 'helm';
  feel.frame(dt, camera, mode === 'walk' || mode === 'gun' || bridgeView ? 'aboard' : mode === 'fighter' && fighter?.view === 'cockpit' ? 'cockpit' : null);
  // A hit on your fighter throws you about in the seat.
  if (mode === 'fighter' && guns.jolt > 0.01) {
    camera.rotateZ((Math.random() - 0.5) * guns.jolt * 0.05);
    camera.rotateX((Math.random() - 0.5) * guns.jolt * 0.03);
  }
  const roomNow = mode !== 'walk' ? null : walk.roomNow();
  const placeNow = walk.placeNow();
  const hearRoom = roomNow ?? (mode === 'helm' ? HELM_ROOM : null);
  ambience.frame(dt, {
    room: hearRoom ? C.rooms.get(hearRoom) : null, air: mode === 'eva' ? 0 : hearRoom ? ship.airOf(hearRoom) / L.integrity.air.nominal : 1, power: ship.power,
    drive: Math.min(1, push / 15), inside: mode !== 'fighter' && mode !== 'cutaway', engine: drive, ship,
    host: berth ? hostSound() : null, // the ship carrying her, heard through the cradle until the arms let go
    outside: mode === 'eva' ? G.eva.sound() : null, // your helmet out on a space walk: her machinery only through a rail or her hull (eva.mjs)
    suit: (mode === 'walk' && ship.helmet) || mode === 'eva', moved: mode === 'eva' ? 0 : mode === 'walk' ? Math.min(0.5, Math.hypot(walker.pos.x - (ambLast.x ?? walker.pos.x), walker.pos.z - (ambLast.z ?? walker.pos.z))) : 0 // the suit's room tone (ambience.mjs); a jump is not a step
  });
  status.frame(dt, f, mode); // the ship's voice on the drive, power, leaks and jets, as they change (status-calls.mjs)
  ambLast.x = walker.pos.x;
  ambLast.z = walker.pos.z;
  routine.rankName = career.on ? career.rank : null;
  routine.frame(dt, { mode, deck: placeNow, seg: walk.drumNow?.seg, room: roomNow, x: walker.pos.x, z: walker.pos.z });
  hands?.frame(dt, { mode, drum: walk.drumNow, ride: walk.ride, room: roomNow, x: walker.pos.x, z: walker.pos.z });
  life?.frame(dt, { mode, drum: walk.drumNow, room: roomNow, x: walker.pos.x, z: walker.pos.z });
  crewLife?.frame(dt, { mode, drum: walk.drumNow, room: roomNow, x: walker.pos.x, z: walker.pos.z });
  crewPanel?.frame(dt);
  if (mode !== 'walk') routine.closeBill();
  career.frame(dt, { mode, deck: placeNow, seg: walk.drumNow?.seg, room: roomNow });
  guide.frame(career.on ? career.target() : null, mode, walk, camera);
  if (draw) announcer.frame(real); // the calls and their subtitles keep to the wall clock under time compression
  // The clock is kept with the career, now and then as well as at each order.
  if (career.on && (saveT -= dt) <= 0) (saveT = 15), career.save();
  helmSeat.after();
  if (mode !== 'cutaway' && !(mode === 'helm' && helmSeat.outlook === 'chase') && !(mode === 'fighter' && fighter.view === 'chase')) camera.up.set(0, 1, 0);
  if (fighter) {
    if (mode !== 'fighter') cockpit.hide();
    fighter.gl.draw(mode === 'fighter' && fighter.view === 'cockpit');
  }
  helmSight.frame(dt, fading ? null : mode, camera);
  // A little wider from the cockpit, so the panel's screens are in view.
  const fov = mode === 'gun' ? guns.fov() : mode === 'fighter' && fighter.view === 'cockpit' ? 76 : mode === 'cutaway' ? cut.fov : 70; // (the ship view's: narrow side on, cutaway.mjs)
  if (mode !== 'space' && camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  if (!draw) return; // a step of time compression: the frame's last step draws
  if (mode === 'space') return; // the space map draws the view itself, from its own camera, paused or not (`drawSpace`)
  // The lighting for where you are (render.mjs), the lamps round you, night in the passages, and the render.
  const inside = mode === 'walk' || mode === 'gun' || bridgeView;
  view.light({ mode, dark: mode === 'walk' && !ship.power, inside, look: mode === 'walk' && roomNow ? lookOf(C.rooms.get(roomNow) ?? walk.podNow?.c ?? { system: 'corridor' }) : null });
 // Out in it: the cutter off her cradle, or a fighter flying. Her lamps are lit off the cradle.
  const outNow = berth ? !['berthed', 'opening', 'launch', 'closing', 'capture'].includes(berth.phase) : mode === 'fighter' && !!fighter?.flying;
  deep.frame(dt, { camera, out: outNow, quiet: !ship.stations && !fading, mode });
  if (beacons) {
    beacons.on = !berth || !['berthed', 'closing'].includes(berth.phase);
    beacons.frame(time, camera, renderer);
  }
  hostBeacons?.frame(time, camera, renderer);
  space.frame(camera, dt);
  const lit = [...C.decks.values()].filter((I) => I.group.visible).concat(walk.lit(), hostHangar?.group.visible ? [hostHangar] : []);
  lightPool.update(camera.position, mode === 'cutaway' ? [] : lit);
  aboard.lamps();
  routine.light(lightPool, hemi, { mode, room: roomNow }); // night: red lighting in the passages
  gas.setView(camera, renderer.domElement.height);
  carrierGas.setView(camera, renderer.domElement.height);
  blazes.setView(camera, renderer.domElement.height);
  G.skirmish?.view(camera); // its tracers laid out facing this camera, its particles sent
  puffs.flush();
  // Your arms, on the camera as it is now (arms.mjs): what you wear, then where your hands are.
  // In someone (possess.mjs): their body, department and clothes; else yours.
  arms.wear(possession.look() ?? { you, dept: tradeOf(you)?.dept ?? 'crew', outfit: ship.suit === false ? 'uniform' : 'duty', helmet: !!ship.helmet });
  arms.frame(dt, camera);
  view.draw({ mode, inside });
}

/** The space map's view (space-map.mjs, design/PLAYABLE.md step 3, Homeworld's one camera): the world as it is, the
 *  carrier, her flights and cutters, the raid and the mission's things, from the map's camera, every animation frame
 *  whether or not time runs (paused, `tick` does not run). The map's own overlay (icons, names, paths) is over it. */
function drawSpace(dt) {
  G.space.place(camera);
  view.light({ mode: 'space', dark: false, inside: false, look: null });
  deep.sky.position.copy(camera.position); // the deep's own far things ride with the camera (deep.mjs `frame`)
  space.dustLevel = 0; // no motes streaking past a camera kilometres out (deep.mjs sets it again off the map)
  if (beacons) beacons.frame(time, camera, renderer);
  hostBeacons?.frame(time, camera, renderer);
  space.frame(camera, dt);
  lightPool.update(camera.position, []);
  aboard.lamps();
  gas.setView(camera, renderer.domElement.height);
  carrierGas.setView(camera, renderer.domElement.height);
  blazes.setView(camera, renderer.domElement.height);
  G.skirmish?.view(camera); // its tracers laid out facing this camera, its particles sent
  puffs.flush();
  arms.group.visible = false;
  view.draw({ mode: 'space', inside: false });
}

/** Her cut open with time stopped (the map's pause, held while she is open: design/COMMAND.md step 10). `tick` does
 *  not run, so the ship view's camera, its crew's dots and the render are done here, as `drawSpace` does for the map.
 *  What is drawn and hidden stays as the last step left it. */
function drawCut(real) {
  cutSeat.frame(real);
  if (camera.fov !== cut.fov) (camera.fov = cut.fov), camera.updateProjectionMatrix();
  view.light({ mode, dark: false, inside: false, look: null });
  deep.sky.position.copy(camera.position);
  if (beacons) beacons.frame(time, camera, renderer);
  hostBeacons?.frame(time, camera, renderer);
  space.frame(camera, real);
  lightPool.update(camera.position, []);
  aboard.lamps();
  gas.setView(camera, renderer.domElement.height);
  carrierGas.setView(camera, renderer.domElement.height);
  blazes.setView(camera, renderer.domElement.height);
  G.skirmish?.view(camera); // its tracers laid out facing this camera, its particles sent
  puffs.flush();
  arms.group.visible = false;
  view.draw({ mode, inside: false });
}

hud.mode(mode);

// --- start ---------------------------------------------------------------------------------------------------------

const centre = (id, yaw = 0) => { const c = C.rooms.get(id); return c?.deck && [c.deck, (c.x[0] + c.x[1]) / 2, (c.z[0] + c.z[1]) / 2, yaw]; };
const AT = L.version === 2
  ? { bridge: centre(HELM_ROOM), hangar: centre('hangar', Math.PI / 2), engineering: centre('eng-control', Math.PI) ?? centre([...C.rooms.values()].find((c) => c.system === 'engineering' && c.access === 'walk')?.id, Math.PI), tunnel: centre('tunnel') }
  : { bridge: [1, 0, -140, 0], hangar: [3, -2, 0, Math.PI / 2], engineering: [3, 0, 134, Math.PI], mess: [2, 0, -70, -Math.PI / 2] };
if (q.get('at') === 'helm') {
  walk.goDeck(BRIDGE_DECK, L.helm.at[0], L.version === 2 ? L.helm.at[1] : -144.6, 0);
  setMode('helm');
} else if (q.get('at') === 'fighter' && fighter) {
  walk.goDeck(HANGAR_DECK, ...(L.version === 2 ? AT.hangar.slice(1) : [-2, 0, Math.PI / 2]));
  fighterSeat.board(1);
} else if ((q.get('at') === 'gun' || q.get('at') === 'gun-ventral') && guns.turrets[q.get('at') === 'gun' ? 0 : 1]) {
  const t = guns.turrets[q.get('at') === 'gun' ? 0 : 1];
  walk.goDeck(t.spec.from.deck, t.spec.from.at[0], t.spec.from.at[1], t.spec.from.yaw);
  gunSeat.man(t);
} else if (q.get('at') === 'sickbay') {
  // Brought in from a wreck (the cutter broke up against this ship: collide.mjs `ShipCollisions.wreck`, the host block
  // below): you come round in the sick bay, hurt, and are told what happened.
  const sick = [...C.rooms.values()].find((r) => r.system === 'medical') ?? C.rooms.get(HELM_ROOM);
  walk.goDeck(sick.deck, (sick.x[0] + sick.x[1]) / 2, (sick.z[0] + sick.z[1]) / 2, walker.yaw, sick.seg);
  if (walker.floater) walker.floater.hurt = Math.max(walker.floater.hurt, 0.5);
  const v = Math.round(+q.get('speed') || 0);
  career.arrive();
  if (q.has('wreck')) dc.say(null, `You struck the ${L.name?.toLowerCase().includes('carrier') ? 'carrier' : 'ship'}${v ? ` at ${v} m/s` : ''} and the cutter broke up. The crash and rescue team cut you out of what was left: you are in the ${sick.name.toLowerCase()}, bruised. The cutter was recovered and is being rebuilt on her cradle.`, 0, 12);
} else if (AT[q.get('at')]) {
  walk.goDeck(...AT[q.get('at')]);
  if (C.rooms.get('hangar')?.vacuum && q.get('at') === 'hangar') ship.don(); // the hangar is airless: start suited
}
if (q.get('view') === 'cutaway') setMode('cutaway');

const startEl = document.getElementById('c-start');
// "Start a new game" on the start screen: the voyage (missions, crew, fleet, prizes) and every ship's career are
// forgotten, and the page opens on the first mission again. Shipyard designs and settings are kept.
document.getElementById('c-newgame')?.addEventListener('click', (e) => {
  e.preventDefault();
  if (!confirm('Start a new game? This voyage, its missions and crew are forgotten. It cannot be undone.')) return;
  globalThis.__newGame = true; // what saves as the page goes (pagehide) must not write this voyage back
  for (const k of Object.keys(localStorage)) if (k === 'threadspace.voyage' || /^threadspace\.[^.]+\.career$/.test(k)) localStorage.removeItem(k);
  location.href = location.pathname;
});

const boardBtn = document.getElementById('c-board');
const againBtn = document.getElementById('c-again');
const saved = K && Career.saved(K);
// The deck hand's career is retired as the start (design/COMMAND.md phase 3): the game opens as the ship's command. It
// is still aboard behind `?career=` (`service`, the player's; `ship`, the carrier's first week) for the scripted checks.
const careerAsked = q.has('career');
if (!K || !careerAsked) boardBtn.hidden = true;
if (saved?.i && careerAsked) {
  boardBtn.textContent = `Carry on as ${saved.rank.toLowerCase()}`;
  againBtn.hidden = false;
}
if (careerAsked && K) (boardBtn.classList.add('primary'), document.getElementById('c-free').classList.remove('primary'));
/** Off the start screen: into the career (fresh or carried on), or free roam. A fresh player's career (nothing saved
 *  against these steps, or Start again) asks who you are first (you.mjs). */
function go(how) {
  startEl.hidden = true;
  sfx.start(); // sound needs a click to start
  if (fighter) flightAudio.init();
  ambience.start();
  if (how === 'free') {
    // The ship's command: nobody yet, the ship view open, her crew on it to go into (possess.mjs).
    career.free();
    G.command = true;
    setMode('cutaway');
    G.missions?.begin(); // the mission she is in: its briefing, if it is due (missions.mjs)
  } else {
    const fresh = how === 'fresh' || !Career.saved(K);
    if (fresh && whoCard && career.voy && K.start.ship === SHIP_ID) return whoCard.open(loadVoyage().career?.you ?? null);
    begin(fresh);
  }
  if (mode !== 'cutaway') input.lock();
}
function begin(fresh) {
  const at = career.begin(fresh);
  if (at.aboard) return goAboard(at.aboard, at.params, at.line ? { line: at.line } : {}); // the career is in hand aboard another ship
  walk.goDeck(at.deck, at.x, at.z, at.yaw, at.seg);
}
/** Who you are, chosen: your trade into the career and the bill, your rack and your things, then the career begins. */
function chosen(y) {
  you = youOf({ ...y, seed: 1 + Math.floor(Math.random() * 1e9) }, TRADES);
  putTrade(you);
  routine.setYou?.();
  career.you = you;
  things?.set(tradeOf(you), you.seed, true);
  rack?.place({ bunk: W?.you?.bunk, trade: tradeOf(you), you });
  begin(true);
  if (mode !== 'cutaway') input.lock();
}
const whoCard = TRADES && TH ? new WhoYouAre({ T: TRADES, TH, roomName: (id) => C.rooms.get(id)?.name, done: chosen, back: () => (startEl.hidden = false) }) : null;
boardBtn.addEventListener('click', () => go('carry-on'));
againBtn.addEventListener('click', () => go('fresh'));
document.getElementById('c-free').addEventListener('click', () => go('free'));
// `berth`: you came through her docking port. Back from a frigate at her mooring (`at=mooring:<id>`), the start
// screen stays: Take command opens the ship view.
if ((q.has('at') && !q.get('at').startsWith('mooring:')) || q.has('view') || q.has('berth')) startEl.hidden = true;
// Started without the start screen (?at=, ?view=): sound starts with the first click or key.
const wake = () => {
  sfx.start();
  if (fighter) flightAudio.init();
  ambience.start();
};
window.addEventListener('pointerdown', wake, { once: true });
window.addEventListener('keydown', wake, { once: true });

window.__carrier = {
  ship_id: SHIP_ID, HAS, world, C, L, K, W, crew, routine, hands, body, helm, thrusters, walker, renderer, camera, cut, fighter, dc, ship, guns, plant, helmSight, sfx, approach, cockpit, career, voices, announcer,
  contacts, hangarCrew, traffic, gas, carrierGas, puffs, blazes, feel, flightAudio, composer, bloom, ABOARD, ambience, status, input, G, seats, drive, doors, rescue, repairs, parts, hullRepair, deep, aboard, view,
  TRADES, things, rack, whoCard, arms, life, sims: crewLife, crewPanel, you: () => you, crowd: { info: lodInfo, FULL: CROWD_FULL }, skua: skuaCrew,
  mode: () => mode,
  tick: (n = 1, dt = 1 / 60) => {
    for (let i = 0; i < n; i++) tick(dt);
    return window.__carrier.info();
  },
  view: (v) => (helmSeat.outlook = v),
  /** Opens the bay doors at once (the doors normally take six seconds). */
  bayNow: () => doors.bayNow(),
  setMode,
  /** Stands you at (x, z) on a deck (a drum deck's key and segment, drum.mjs), walking. */
  place(deck, x, z, yaw = walker.yaw, seg = 0) {
    setMode('walk');
    walk.goDeck(deck, x, z, yaw, seg);
  },
  drum: () => walk.drumNow && { half: walk.drumNow.hid, deck: walk.drumNow.did, seg: walk.drumNow.seg, built: C.drums.built.size, ride: walk.ride },
  go(roomId) {
    const d = L.drum?.rooms.find((r) => r.id === roomId); // a drum room: stand in it
    if (d) {
      setMode('walk');
      walk.enterDrum(d.half, d.deck, d.seg, (d.x[0] + d.x[1]) / 2, (d.z[0] + d.z[1]) / 2);
      return true;
    }
    const c = C.rooms.get(roomId);
    if (!c || c.access !== 'walk') return false;
    setMode('walk');
    walk.goDeck(c.deck, (c.x[0] + c.x[1]) / 2, (c.z[0] + c.z[1]) / 2, walker.yaw);
    return true;
  },
  /** Sets the ship's clock: `__carrier.time('17:55')` (today), or `time('06:00', 2)` (day 2). */
  time(hhmm, day = Math.floor(routine.t / 86400) + 1) {
    const [h, m] = hhmm.split(':').map(Number);
    routine.setTime((day - 1) * 86400 + h * 3600 + m * 60);
    return fmt(routine.t);
  },
  blenderHull,
  budget,
  info: () => ({ pr: budget.pr, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, frameMs: +(avgDt * 1000).toFixed(1), mode, deck: walk.drumNow ? `${walk.drumNow.I.deck.id}:${walk.drumNow.seg}` : walk.deckNow, fighter: fighter?.phase })
};

// Her running lights (beacons.mjs), on her hull: made before the outside is gathered, so they are part of it.
beacons = window.__carrier.beacons = new Beacons(C, { sun: view.sun });
// A frigate's fighter in her bay under the belly (rider.mjs): after the lights (placed by rays on her hull), before the
// outside is gathered, so she is part of it. On this page she stays clamped: the carrier's space map flies her.
G.rider = window.__carrier.rider = L.rider ? await buildRider(C) : null;
// `?rider=out` (fleet.mjs `crossToFrigate`): the map has her fighter out, so her bay is empty and its arms drawn up.
const RIDER_OUT = !!G.rider && q.get('rider') === 'out';
if (RIDER_OUT) (G.rider.obj.visible = false), G.rider.set(0);

// The ship's outside: everything on her frame but the decks, the drums, the machinery (seen through windows) and the
// cutaway's overlay. Gathered once all of it is built; things added to the frame later (a ladder's trunk) stay out.
C.exterior = new THREE.Group();
C.exterior.name = 'exterior';
for (const o of [...C.frame.children]) if (![C.machinery, C.overlay, C.drums?.group, ...[...C.decks.values()].map((I) => I.group)].includes(o)) C.exterior.add(o);
C.frame.add(C.exterior);
// What the fighter can hit (collide.mjs): the outside's meshes, the hangar from inside, the parked fighters.
if (fighter) collide = new Collisions(C, { fighter, guns, ship, doors, spec: L.fighter.collide });
window.__carrier.collide = collide;
window.__carrier.guide = guide;
// Inside a frigate's crew pods (pods.mjs, the Heron's): a room in each, turning with it, reached by the lifts where
// her collars meet the spine passage. Built after the outside is gathered: the rooms are drawn while the hull is not.
const pods = (G.pods = window.__carrier.pods = L.pods && C.fittings?.collars.length ? new Pods(G) : null);

// The ships she carries, on their cradles in her hangar (berths.mjs): E at one's docking port takes you aboard her.
// `?at=berth:<id>` is how you arrive from one: by her port, on the platform at the end of her spur, suited.
const berths = (G.berths = L.berths?.length ? await new Berths(G, SHIP_ID, { code: q.get('hull') === 'code' }).build() : null);
window.__carrier.berths = berths;
// A berthed ship is solid to the fighter you fly, as her cradle is.
if (collide) for (const s of berths?.ships ?? []) collide.shape.addShip(s.P, s.P.L.name?.toLowerCase() ?? 'berthed ship');
// The frigates at her moorings (moorings.mjs): the Heron to starboard and the Shrike to port, flown by the space
// map's fleet (fleet.mjs, `kind: 'frigate'`). Solid to the fighter you fly, as the berthed ships are.
const moorings = (G.moorings = L.moorings?.some((m) => m.ship) ? await new Moorings(G).build() : null);
window.__carrier.moorings = moorings;
if (collide) for (const s of moorings?.ships ?? []) collide.shape.addShip(s.P, s.P.L.name ?? 'frigate');
// Their fighters under their bellies (rider.mjs), hung after they were made solid: she flies off, and the space map's
// fleet flies her (fleet.mjs, a frigate's `rider`).
for (const s of moorings?.ships ?? []) s.rider = await buildRider(s.P);
if (q.get('at')?.startsWith('berth:')) {
  const a = berths?.arrival(q.get('at').slice(6));
  if (a) {
    walk.goDeck(a.deck, a.x, a.z, a.yaw);
    if (a.y !== undefined) walker.pos.y = a.y;
    walker.floater?.reset?.();
    ship.don();
    career.arrive(); // the career goes on aboard this ship, or free roam (career.mjs)
  }
}

/** A carried ship's radiators: folded in the bay and while flight control has her (`now`: at once, for the start),
 *  spread when she is handed over. */
function carriedRads(phase, now = false) {
  plant.want = phase === 'out' ? 1 : 0;
  if (now) for (const r of plant.radiators ?? []) r.k = 0;
}

// ?host=<id>: a second ship beside her (a debug flag: the proof that `buildCarrier` builds two layouts in one page).
// Built with no hooks and no systems, standing in the world 400 m off the port beam where she starts, and drawn from
// outside only: her hull and outside fittings, her drums as seen through the sleeve's ends (turning), her decks,
// machinery and cutaway overlay hidden. Her point defence guns are not there: those are made by `Weapons`, not the build.
const HOST_ID = idOf(q.get('host'));
let moorSpec = null, moorOut = false; // a frigate's page at her host's mooring (below)
const DOCKED = !!HOST_ID && q.get('docked') === '1' && !q.has('berth'); // a prize's page: the cutter docked to her
if (HOST_ID) {
  const HL = await loadLayout(`ships/${HOST_ID}`, fetchJson);
  const H = (host = buildCarrier(HL));
  buildThrusterMeshes(H.frame, thrustersFromLayout(HL));
  if (q.get('hull') !== 'code') await loadHull(H, `assets/${HOST_ID}/hull.glb`);
  // Her fighters on their pads as built in Blender, as on her own page (the code-built ones are an old shape).
  if (H.fighters?.length && q.get('fighter') !== 'code' && (await loadFighterModel(undefined, { skua: HL.fighters?.some((f) => f.craft === 'skua') }))) swapFighters(H);
  for (const I of H.decks.values()) I.group.visible = false;
  H.machinery.visible = false;
  for (const h of H.drums?.halves ?? []) h.blocks.visible = h.segs.visible = false;
  C.obj.updateMatrixWorld(true);
  H.obj.position.copy(C.obj.localToWorld(new THREE.Vector3(-400, 0, 0)));
  H.obj.quaternion.copy(C.obj.quaternion);
  // `?docked=1` on a prize's page (boarding.mjs): the host is the cutter, docked to her port (prize.mjs `dockPose`).
  if (DOCKED) {
    // `&breach=1`: a breacher's collar against her lock (the Shrike on a Kiln ship, design/HOT-WORK.md), not a port.
    const pose = (q.get('breach') === '1' && breachPose(HL, L)) || dockPose(HL, L), qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), pose.yaw);
    H.obj.position.copy(C.frame.localToWorld(new THREE.Vector3(...HL.com).applyQuaternion(qy).add(new THREE.Vector3(...pose.p))));
    H.obj.quaternion.copy(C.obj.quaternion).multiply(qy);
  }
  // `?mooring=<id>` on a frigate's page (design/COMMAND.md, the frigates): she lies at that mooring of the host's
  // (moorings.mjs), or, with `&out=` (fleet.mjs `crossToFrigate`: her centre of mass, velocity and attitude in the
  // host's frame), out where the space map had her. The host stands still; she moves.
  moorSpec = !DOCKED && !q.has('berth') && q.get('mooring') ? HL.moorings?.find((m) => m.id === q.get('mooring')) ?? null : null;
  if (moorSpec) {
    const out = (q.get('out') ?? '').split(',').map(Number);
    moorOut = out.length === 10 && out.every(Number.isFinite);
    C.obj.updateMatrixWorld(true);
    const Hcom = new THREE.Vector3(...HL.com);
    if (moorOut) {
      const qh = new THREE.Quaternion(...out.slice(6, 10)).normalize().invert();
      H.obj.quaternion.copy(C.obj.quaternion).multiply(qh);
      H.obj.position.copy(C.obj.position).sub(new THREE.Vector3(...out.slice(0, 3)).sub(Hcom).applyQuaternion(H.obj.quaternion));
      body.vel.copy(new THREE.Vector3(...out.slice(3, 6)).applyQuaternion(H.obj.quaternion));
    } else {
      const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -(moorSpec.yaw ?? 0));
      H.obj.quaternion.copy(C.obj.quaternion).multiply(qy);
      const origin = C.frame.localToWorld(new THREE.Vector3());
      H.obj.position.copy(origin).sub(new THREE.Vector3(...moorSpec.at).sub(Hcom).applyQuaternion(H.obj.quaternion));
    }
    C.fittings?.snap(!moorOut); // moored: pods stowed, collar and booms in; out: the pods out and turning
  }
  world.add(H.obj);
  window.__carrier.host = H;
  G.host = { obj: H.obj, name: HL.name ?? 'Carrier' }; // ours, on the HUDs (targeting.mjs)
  hostBeacons = window.__carrier.hostBeacons = new Beacons(H, { sun: view.sun }); // her lamps and her glint, seen from out here
  // ?berth=<id>: she starts carried in that berth of the host's hangar (berth.mjs), the hangar drawn round her and the
  // host's bay doors worked from here. `?berth=1` takes the first berth; a host with a hangar but no `berths` in her
  // layout gets a stand-in.
  const want = q.get('berth');
  const spec = want && (HL.berths?.find((b) => b.id === want) ?? HL.berths?.[0] ?? standIn(HL, L));
  if (spec) {
    hostHangar = H.decks.get(H.rooms.get('hangar').deck);
    hostHangar.group.visible = true;
    hostDoors = new Doors(H);
    berth = G.berth = new Berth({
      C, body, H, hostDoors, spec,
      say: (t, secs) => helmSight.say(t, secs),
      held: () => upkeep?.held() ?? null, // not cleared to launch while the hangar crew have her vital systems down (upkeep.mjs)
      crew: () => (pilot?.busy ? pilot.who : null), // a recovery the crew flew is marked so (`lastRecovery.crew`)
      // Where she is, for the next page: in her berth, or out.
      // Her radiators stay folded in the bay and on the way in and out; they spread once she is clear.
      onChange: (phase) => (carriedRads(phase), phase === 'berthed' ? setShip(berthKey(HOST_ID, spec.id), { ship: SHIP_ID }) : phase === 'out' ? setShip(berthKey(HOST_ID, spec.id), { ship: SHIP_ID, out: true }) : null)
    });
    helm.ref = berth.hostVel; // speeds at the helm are against her mothership
    carriedRads('berthed', true);
    // Out in space already: the space map crossed you to her where she flew (fleet.mjs `crossTo`): place, velocity
    // and attitude against the host, ten numbers.
    const out = (q.get('out') ?? '').split(',').map(Number);
    if (out.length === 10 && out.every(Number.isFinite)) {
      berth.startOut(new THREE.Vector3(...out.slice(0, 3)), new THREE.Vector3(...out.slice(3, 6)), new THREE.Quaternion(...out.slice(6, 10)).normalize());
      carriedRads('out');
    }
    // Flying her home yourself: the lane off her berth, flight control's calls and the docking display (recovery.mjs).
    berth.lane = helmSight.dock = new Recovery({ C, body, helm, berth });
    // The crew at her helm (pilot.mjs): flies a plan of legs through the same helm. `?skill=` 0 to 1 (or 1 to 10).
    pilot = G.pilot = window.__carrier.pilot = new Pilot(G, { skill: q.get('skill') ?? undefined, seed: seed ?? 1 });
    KEYS.helm = KEYS.helm.replace(' · <b>view</b> V', ' · <b>launch / request recovery</b> L (again: flight control flies her in) · <b>docking mode</b> K · <b>berth heading</b> H · <b>view</b> V');
    if (mode === 'helm') hud.keysEl.innerHTML = KEYS.helm; // (already at the helm, `?at=helm`: the line was written before this)
    // Her docking port (the layout's `dock`): on the cradle, it is the way back aboard the host.
    const dk = L.dock, lock = dk && C.rooms.get(dk.room);
    if (lock) {
      const u = C.decks.get(lock.deck).use('dock', '', dk.at[0] - (dk.out?.[0] ?? 0) * 0.6, dk.at[2], () => {
        if (G.docking?.board()) return; // docked with a prize: across into her (docking.mjs)
        if (berth.phase === 'out' && G.eva) return G.eva.goOut(); // out in space: a space walk from her lock (eva.mjs)
        if (berth.phase !== 'berthed') return dc.say(null, 'The docking port stays shut: she is not on her cradle.', 0, 3);
        sfx.cue('hiss', { vol: 0.4 });
        goAboard(HOST_ID, { at: `berth:${spec.id}` }, { line: 'Docking port shut behind you. Pumping the lock down.' });
      }, { r: 1.8 });
      Object.defineProperty(u, 'label', { get: () => G.docking?.label() ?? (berth.phase === 'berthed' ? `Go aboard the ${HL.name?.toLowerCase().includes('carrier') ? 'carrier' : HL.name}` : berth.phase === 'out' && G.eva ? (G.eva.cant() ? `Airlock: ${G.eva.cant()}` : 'Suit up and go out on the lanyard') : 'Docking port: shut') });
    }
    // Come aboard through the port (no `?at=`): you start in her airlock.
    if (lock && !q.has('at')) {
      walk.goDeck(lock.deck, (lock.x[0] + lock.x[1]) / 2, (lock.z[0] + lock.z[1]) / 2, Math.PI / 2);
      walker.floater?.reset?.();
      career.arrive();
    }
    window.__carrier.berth = berth;
    window.__carrier.hostDoors = hostDoors;
    // Flight control's tug (tow.mjs): one of the host's own, off its stand in her hangar, brings her in when she is
    // handed to flight control (`takeIn`), in place of the path alone.
    berth.tug = G.tow = window.__carrier.tow = new Tow(G, { H, berth, doors: hostDoors, scene: world });
    // What her last sortie did to her, from the voyage, and the hangar crew on her while she is on her cradle.
    upkeep = G.upkeep = window.__carrier.upkeep = new Upkeep({ L, key: berthKey(HOST_ID, spec.id), live: { ship, plant, guns }, say: (t) => helmSight.say(t, 4) });
  }
  // She is solid against her host (collide.mjs `ShipCollisions`): the host's outside, her hangar, cradles and parked
  // fighters, and the ships in her other berths (berthed.mjs: drawn here for that, nothing to use). A crash that
  // finishes her: a white-out, the voyage notes her back on her cradle being rebuilt, and you come round in the host's
  // sick bay (`?at=sickbay`, above).
  const hostName = HL.name?.toLowerCase().includes('carrier') ? 'the carrier' : HL.name ?? 'the ship';
  if (!DOCKED) bump = new ShipCollisions({
    C, body, host: H, hostDoors, berth, ship, guns, plant, feel, hostName,
    say: (t, secs) => helmSight.say(t, secs),
    onWreck: (hit) => {
      fading = true;
      fadeEl.style.background = '#fff';
      fadeEl.classList.add('on');
      if (spec) setShip(berthKey(HOST_ID, spec.id), { ship: SHIP_ID, rebuilt: true });
      setTimeout(() => goAboard(HOST_ID, { at: 'sickbay', wreck: spec?.id ?? '1', speed: Math.round(hit.speed) }, { line: 'The crash and rescue team has you. Stand by.', secs: 1.2, title: 'CRASH AND RESCUE' }), 900);
    }
  });
  // At her mooring: E at her boarding port crosses to the host while she lies there (within 150 m of it, under 2 m/s).
  const dk = L.dock, lock = moorSpec && dk && C.rooms.get(dk.room);
  if (lock) {
    const near = () => {
      H.obj.updateMatrixWorld(true);
      const d = H.frame.worldToLocal(C.frame.localToWorld(new THREE.Vector3())).distanceTo(new THREE.Vector3(...moorSpec.at));
      return d < 150 && body.vel.length() < 2 ? null : `${Math.round(d)} m off her mooring${body.vel.length() >= 2 ? `, ${body.vel.length().toFixed(1)} m/s` : ''}`;
    };
    const u = C.decks.get(lock.deck).use('mooring', '', dk.at[0] - (dk.out?.[0] ?? 0) * 0.6, dk.at[2], () => {
      const why = near();
      if (why) return dc.say(null, `The boarding port stays shut: she is ${why}. Bring her alongside first.`, 0, 4);
      sfx.cue('hiss', { vol: 0.4 });
      goAboard(HOST_ID, { at: `mooring:${moorSpec.id}` }, { line: `Across the boarding tube to ${hostName}.` });
    }, { r: 1.8 });
    Object.defineProperty(u, 'label', { get: () => (near() ? 'Boarding port: shut (she is off her mooring)' : `Cross to ${hostName}`) });
    // The hatch over her fighter's canopy (the layout's `rider.hatch`, rider.mjs): down into her cockpit in the bay,
    // across to the host's page (`?at=rider:<mooring>`, where the space map's fleet has her). Off her mooring the hatch
    // stays shut, as the boarding port does: her fighter is the host's map's to fly, from her pilot there.
    const RH = L.rider?.hatch, hd = RH && C.decks.get(RH.deck);
    if (hd) {
      const at3 = (m, x, y, z) => (m.position.set(x, y, z), m);
      const hatch = new THREE.Group();
      hatch.add(at3(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.03, 1.0), new THREE.MeshStandardMaterial({ color: '#2a2f36', roughness: 0.8, metalness: 0.4 })), 0, 0.015, 0));
      const rim = new THREE.MeshStandardMaterial({ color: '#c9a43a', roughness: 0.7 });
      for (const [w, d, x, z] of [[1.16, 0.08, 0, 0.54], [1.16, 0.08, 0, -0.54], [0.08, 1.0, 0.54, 0], [0.08, 1.0, -0.54, 0]]) hatch.add(at3(new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, d), rim), x, 0.018, z));
      hatch.add(at3(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 0.06), rim), 0, 0.05, 0.3)); // the handle
      hatch.position.set(RH.at[0], hd.floorY, RH.at[1]);
      hd.group.add(hatch);
      const hu = hd.use('rider-hatch', '', RH.at[0], RH.at[1], () => {
        // As her boarding port: only while she lies at her mooring. Under way, the host's space map flies her fighter.
        const why = near();
        if (why) return dc.say(null, `The hatch stays shut: she is ${why}. Under way, her fighter is flown from ${hostName}'s space map.`, 0, 5);
        if (RIDER_OUT) return dc.say(null, `Her fighter is out: her bay is empty. She is flown from ${hostName}'s space map.`, 0, 5);
        sfx.cue('hiss', { vol: 0.3 });
        goAboard(HOST_ID, { at: `rider:${moorSpec.id}` }, { line: 'Down through the hatch. Canopy shut over you.', secs: 1.2, title: 'INTO HER FIGHTER' });
      }, { r: 1.2 });
      Object.defineProperty(hu, 'label', { get: () => (near() ? 'Hatch to her fighter: shut (she is off her mooring)' : RIDER_OUT ? 'Hatch to her fighter: shut (her fighter is out)' : 'Down into her fighter') });
    }
    if (!q.has('at')) {
      walk.goDeck(lock.deck, (lock.x[0] + lock.x[1]) / 2, (lock.z[0] + lock.z[1]) / 2, Math.PI / 2);
      walker.floater?.reset?.();
    }
  }
  if (hostHangar) for (const s of await berthedOthers(H, HOST_ID, spec?.id, { code: q.get('hull') === 'code', known: { [SHIP_ID]: L } })) bump.shape.addShip(s.P, s.P.L.name?.toLowerCase() ?? 'berthed ship');
  window.__carrier.bump = bump;
}

// A small ship (no fighters: the cutter) has her crew at work: a pilot at her helm whether or not she is carried, the
// hands mending what hits wreck (the layout's `integrity.mend`), and their jobs given from any seat (O).
if (!HAS.fighters) {
  pilot ??= G.pilot = window.__carrier.pilot = new Pilot(G, { skill: q.get('skill') ?? undefined, seed: seed ?? 1 });
  if (L.integrity.mend) mend = G.mend = window.__carrier.mend = new Mend(G);
  orders = G.orders = window.__carrier.orders = new CrewOrders(G);
  // Across from the space map with her orders (fleet.mjs `crossTo`): her helm flies them, whoever you went into.
  if (q.has('order') && berth?.phase === 'out') orders.fromMap(q.get('order'), q.get('at')?.split(',').map(Number), q.get('what') ?? '');
  // A frigate at her host's mooring flies in the host's frame, round the host's hull. The map's "home" is the point
  // off her mooring (coming alongside is the map's, for now).
  if (moorSpec && host) {
    pilot.frame0 = hostFrame({ H: host, hostVel: new THREE.Vector3() });
    pilot.keep = keepOut(host.L);
    if (moorOut && q.has('order')) {
      const o = q.get('order'), m = moorSpec, off = [m.at[0] + (m.out ?? 1) * 80, m.at[1], m.at[2]];
      orders.fromMap(o === 'home' ? 'goto' : o, o === 'home' ? off : q.get('at')?.split(',').map(Number), o === 'home' ? 'back to her mooring' : q.get('what') ?? '');
    }
  }
  for (const k of Object.keys(KEYS)) if (k !== 'cutaway') KEYS[k] += ' · <b>crew orders</b> O';
  hud.keysEl.innerHTML = KEYS[mode] ?? hud.keysEl.innerHTML;
}

// Space walks (eva.mjs, design/COMMAND.md phase 8): a carried small ship out of her berth, from her airlock (the
// docking port's lock) on a lanyard, in the heavy suit; you (E at the port) or a hand (crew orders, 9). Its seat is
// `eva`. Nothing runs until someone goes out.
if (berth && L.dock && !HAS.fighters) {
  const eva = (G.eva = window.__carrier.eva = new SpaceWalk(G, { world, host, key: berthKey(HOST_ID, berth.spec.id), say: (t, secs = 4) => routine.note(t, secs) }));
  seats.eva = { key: (c) => eva.key(c), frame: () => eva.seat(camera) };
}

// A prize adrift beside her (design/COMMAND.md phase 9, docking.mjs): the space map's crossing put her in the voyage
// (`voyage.prize`, for this cutter: `by`), or `?prize=1` lays one 250 m off her bow for a test (and starts her out, 700 m
// off her berth's door, if she is on her cradle). `?docked=1` (back from the prize's page) starts her held to her.
if (berth && L.dock && !HAS.fighters) {
  const myKey = berthKey(HOST_ID, berth.spec.id);
  let rec = loadVoyage().prize;
  if (q.get('prize') === '1') {
    if (berth.phase !== 'out') {
      const sp = berth.spec;
      berth.startOut(new THREE.Vector3(sp.at[0] + (sp.out ?? -1) * 700, sp.at[1], sp.at[2]), new THREE.Vector3(), new THREE.Quaternion());
      carriedRads('out');
    }
    host.obj.updateMatrixWorld(true);
    const at = host.frame.worldToLocal(C.obj.localToWorld(new THREE.Vector3(0, 0, -250)));
    const qp = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 2.2);
    rec = setPrize({ id: 'test', ship: 'raider', name: 'The Quiet One', p: at.toArray(), q: qp.toArray(), w: [0.002, 0.009, 0.001], state: 'adrift', by: myKey, fight: null, decide: null, docked: false });
  }
  if (rec?.p && rec.ship && !['scuttled', 'claimed'].includes(rec.state) && (!rec.by || rec.by === myKey)) {
    const Lp = await loadLayout(`ships/${rec.ship}`, fetchJson);
    G.docking = window.__carrier.docking = new Docking(G, {
      C, body, helm, world, H: host, Lp, rec, key: myKey, rest: berth.hostVel, hostId: HOST_ID, sfx, feel, thrusters,
      docked: q.get('docked') === '1' && !!rec.docked && rec.decide !== 'scuttle' && berth.phase === 'out',
      say: (t, secs = 4) => helmSight.say(t, secs)
    });
    if (q.get('dock') === '1' && orders) orders.helmOrder = 'dock'; // the map's board order: her helm docks her
  }
}

// The Kiln's ships on a frigate's own page, as the carrier's page left them in the fleet note, going on as they were;
// and on the Shrike's, her breach flown by hand into one adrift (design/HOT-WORK.md D8, ram.mjs).
if (moorSpec && host) G.ram = window.__carrier.ram = new Ram(G, { C, L, host, world, body, thrusters, ship, say: (t, secs = 4) => helmSight.say(t, secs) });

// The boarding fight (design/COMMAND.md phase 9, boarding.mjs): on a prize's page (`?board=<thing>`, the cutter
// docked to her), her crew against the cutter's.
if (q.has('board') && DOCKED && L.prize && L.dock) {
  G.command = true;
  startEl.hidden = true;
  G.boarding = window.__carrier.boarding = new Boarding(G, {
    C, L, H: host, hostId: HOST_ID, scene: view.scene, camera, rec: loadVoyage().prize, home: q.get('home') ?? 'carrier', from: q.get('from') ?? null,
    say: (t, secs = 4) => routine.note(t, secs)
  });
}

/** Into someone aboard another ship (possess.mjs): her page through the crossing, the airlock's card up (voyage.mjs
 *  `goAboard`), with `?possess=<key>`. From a carried ship, back aboard her host by her docking port; from the host, to
 *  a carried ship as the player's career reaches her (`ships.<id>.page`: her host and berth). */
function cross(e) {
  const P = HOST_ID && e.ship === HOST_ID && berth ? { at: `berth:${berth.spec.id}` } : career.K?.ships?.[e.ship]?.page;
  if (!P) return routine.note(`There is no way across to the ${e.ship} from here.`, 4);
  // A carried ship of this one: the space map's fleet knows where she is, on her cradle or out (fleet.mjs `crossTo`).
  const carried = P.berth && G.fleet?.unit(`cutter-${P.berth}`);
  if (carried) return G.fleet.crossTo(carried, e.key);
  if (berth && berth.phase !== 'berthed') return routine.note('She is not on her cradle: no way across until she is.', 4);
  goAboard(e.ship, { ...P, possess: e.key }, { line: `Across to the ${e.ship}: ${e.name ?? e.job}.` });
}

/** The map from a carried ship's page (a cutter's in her berth, a frigate's at her mooring): the fleet and the map are
 *  her host's, so zooming out to it (or Tab to it) goes back to the host's page with the map open on her (Richard,
 *  28 November 2026: on the Heron's page the map had only her in it, to move or hold). What goes: where she is (ten
 *  numbers, as fleet.mjs `crossTo` writes them) if she is off her cradle or mooring, her helm's order, and who you were
 *  in, so Tab there brings you back across to them. Returns whether it is going. */
let leaving = false;
function toHostMap() {
  if (!HOST_ID || !host) return false;
  if (DOCKED) return prizeToMap();
  const unit = moorSpec ? `frigate-${SHIP_ID}` : berth ? `cutter-${berth.spec.id}` : null;
  if (!unit) return false;
  if (leaving) return true;
  if (berth && berth.phase !== 'berthed' && berth.phase !== 'out') return routine.note(`She is ${berth.status() ?? 'busy'}: the map once she is clear.`, 4), true;
  const H = host, params = { view: 'space', from: unit };
  H.obj.updateMatrixWorld(true);
  C.obj.updateMatrixWorld(true);
  const qi = H.frame.getWorldQuaternion(new THREE.Quaternion()).invert();
  const vel = body.vel.clone().sub(berth?.hostVel ?? new THREE.Vector3());
  const off = moorSpec ? H.frame.worldToLocal(C.frame.localToWorld(new THREE.Vector3())).distanceTo(new THREE.Vector3(...moorSpec.at)) : 0;
  const out = berth ? berth.phase === 'out' : moorOut || off > 3 || vel.length() > 0.3;
  if (out) {
    const p = H.frame.worldToLocal(C.obj.getWorldPosition(new THREE.Vector3()));
    const v = vel.applyQuaternion(qi);
    const qq = qi.clone().multiply(C.obj.getWorldQuaternion(new THREE.Quaternion()));
    params.out = [...p.toArray(), ...v.toArray(), ...qq.toArray()].map((x) => Math.round(x * 1000) / 1000).join(',');
    const o = orders?.helmOrder;
    params.order = o === 'home' ? 'home' : o === 'goto' && orders.gotoAt ? 'goto' : o === 'fight' || o === 'evade' ? 'fight' : 'hold';
    if (params.order === 'goto') params.at = orders.gotoAt.map((x) => Math.round(x)).join(',');
    // Clamped to a prize (docking.mjs): she is on the map's boarding order still, so the map's plan goes on (`keep`,
    // fleet.mjs `arrive`); her page's crew orders know nothing of it.
    if (G.docking?.rigid || G.ram?.rigid) (params.order = 'keep'), delete params.at;
  }
  const back = possession.cur?.key ?? possession.last;
  if (back) params.back = back;
  leaving = true;
  goAboard(HOST_ID, params, { line: 'Up to the plot: the whole patch of space.', secs: 0.8, title: 'THE MAP' });
  return true;
}

/** Zooming out on a prize's page (docked to a cutter, boarding.mjs): her map is the carrier's, two hosts up (`home`),
 *  as a carried ship's is (before 28 November 2026 she opened a map of her own with only herself in it). The fight is
 *  saved into the voyage's prize record first (the carrier's page takes it into the mission, missions.mjs
 *  `fromPrize`), and the cutter docked to her comes back on the map where she lies, on the plan the map gave her
 *  (`order=keep`). No `back` goes with it: Tab on the map does not cross back into her (her people are the party
 *  from the cutter; the cutter's card has them). */
function prizeToMap() {
  const B = G.boarding;
  if (!B) return false;
  if (leaving) return true;
  B.save();
  const params = B.mapParams();
  leaving = true;
  goAboard(B.home ?? 'carrier', params, { line: 'Up to the plot: the whole patch of space.', secs: 0.8, title: 'THE MAP' });
  return true;
}

// ?possess=<key>: come across from another ship to go into someone (possess.mjs): into them once they are aboard.
if (q.has('possess')) {
  G.command = true;
  startEl.hidden = true;
  const key = q.get('possess');
  const t0 = performance.now();
  const wait = () => {
    const e = roster.find(key);
    if (e?.m?.root.parent) return possession.into(e, { now: true });
    if (performance.now() - t0 < 20000) return setTimeout(wait, 250);
    routine.note('They are not aboard: the ship view has her crew (Tab).', 6);
  };
  wait();
}
window.__carrier.possession = possession;
window.__carrier.shipView = shipView;
window.__carrier.roster = roster;

// The space map (design/COMMAND.md phase 4): her fleet, cheaply (fleet.mjs), and the map that orders it
// (space-map.mjs), the third view in the Tab cycle. Nothing in either runs until an order is given.
const fleet = (G.fleet = window.__carrier.fleet = new Fleet(G, { people: PEOPLE }));
G.space = window.__carrier.space = new SpaceMap(G, { fleet, contacts, possession, roster, input });
// The Kiln Compact (kiln.mjs, design/HOT-WORK.md): an enemy fleet with places, states and minds of their own. Nothing
// until one is spawned (the Hot Work mission, or `?kiln=1` for its layout), and never on a scripted check's page.
const kiln = (G.kiln = window.__carrier.kiln = guns.kiln = new Kiln(G, { scene: world, ship, drive }));
// The cheap fight seen (skirmish.mjs): fleet.mjs and kiln.mjs hand it each burst, kill and turret's aim. Looks only:
// nothing in it runs until one of them calls it.
G.skirmish = window.__carrier.skirmish = new Skirmish(G, { scene: world, puffs });
if (q.get('kiln') === '1' && q.get('hold') !== '1' && !HOST_ID && SHIP_ID === 'carrier') kiln.spawn();
// Her fleet across the crossings (fleet.mjs `save`, `load`): going aboard another ship notes what every flight, cutter
// and frigate was doing, and her page puts it back as it loads (all but the one you went across in, whose own way back
// says where she is). A note older than `FLEET_KEEP` is a different sitting: the fleet starts on its pads. Not on a
// carried ship's page (the fleet is her host's) nor a scripted check's (`hold=1`).
// The note's `spent` is the game time the pages you were on ran (each adds its own as you leave it, below), which the
// fleet flies through once the missions and the ship you come back in are in place (`catchUp`, further down).
const FLEET_KEEP = 2 * 3600e3;
let fleetNote = null;
if (!HOST_ID && q.get('hold') !== '1') {
  const v = loadVoyage();
  if (v.fleet) {
    if (v.fleet.ship === SHIP_ID && Date.now() - (v.fleet.at ?? 0) < FLEET_KEEP) fleet.load((fleetNote = v.fleet));
    delete v.fleet;
    saveVoyage(v);
  }
  onLeave((v, id, params) => (v.fleet = { ...fleet.save(fleet.awayFor(id, params)), at: Date.now(), kiln: G.kiln?.near(C.frame, (u) => G.missions?.thingOfUnit(u), body.vel) ?? null }));
} else if (HOST_ID) onLeave((v) => v.fleet && (v.fleet.spent = (v.fleet.spent ?? 0) + time));
// ?at=rider:<mooring id>: down through the hatch over her canopy from a frigate at her mooring (main.mjs, the frigate's
// page), into the cockpit of her fighter in her bay (fleet.mjs, the rider; possess.mjs, her pilot).
if (q.get('at')?.startsWith('rider:')) {
  const ship = L.moorings?.find((m) => m.id === q.get('at').slice(6))?.ship;
  const e = ship && roster.find(`pilot:rider-${ship}`);
  if (e) possession.into(e, { now: true });
  else routine.note('Her fighter is not in her bay.', 5);
}

// Missions in patches of space (design/COMMAND.md phase 7, missions.mjs): what is out here, what is to be done, the
// resources, and the long burn to the next. Off on a scripted check's page (`hold=1`), with `?mission=0`, with
// `?career=` (the deck hand's career is its own story) and on a ship with no fighters; `?mission=<id>` starts that one.
const MISSION_Q = q.get('mission');
const campaignOn = q.get('hold') !== '1' && MISSION_Q !== '0' && !careerAsked && SHIP_ID === 'carrier' && fleet.groups.length > 0;
const MDATA = campaignOn ? await loadMissions(fetchJson).catch((e) => (console.warn('no missions', e), null)) : null;
// The prizes' layouts (design/COMMAND.md phase 9): every ship a mission leaves adrift to board, and every prize claimed.
const PRIZE_SHIPS = {};
if (MDATA) {
  const ids = new Set((loadVoyage().prizes ?? []).map((x) => x.ship));
  for (const M of MDATA.byId.values()) for (const T of M.things ?? []) if (T.kind === 'prize' && T.ship) ids.add(T.ship);
  await Promise.all([...ids].map(async (id) => (PRIZE_SHIPS[id] = await loadLayout(`ships/${id}`, fetchJson).catch(() => null))));
}
G.missions = window.__carrier.missions = new Missions(G, { data: MDATA, world, dock, mode: () => mode, start: MISSION_Q, campaign: !!MDATA, raids: autoRaids, ships: PRIZE_SHIPS });
// The screen: what each view shows, and the drawers the rest lives in (design/PLAYABLE.md step 1).
G.screen = window.__carrier.screen = new Screen(G);
// ?view=space&from=<unit>: back from a carried ship's page to the map (`toHostMap` there): she is put out where she
// was with her order (fleet.mjs `arrive`), the map opens on her, and Tab takes you back across to `back`, who you
// were in aboard her.
if (q.get('view') === 'space' && G.space) {
  G.command = true;
  startEl.hidden = true;
  const from = q.get('from'), nums = (s) => (s ?? '').split(',').map(Number);
  const out = nums(q.get('out')), at = nums(q.get('at'));
  if (from) fleet.arrive(from, out.length === 10 && out.every(Number.isFinite) ? out : null, { order: q.get('order') ?? 'hold', at: at.length === 3 && at.every(Number.isFinite) ? at : null });
  if (from && q.get('back')) G.returnTo = { unit: from, key: q.get('back') };
  setMode('space');
  if (from && fleet.unit(from)) G.space.select({ kind: 'unit', id: from }, true), G.space.focusOn(from);
}
// The fleet flies through the time you were away (fleet.mjs `catchUp`): after the missions (a salvage asks them where
// its thing is) and after the ship you came back in is put out (an escort of her flies to where she is now).
if (fleetNote?.spent > 0) fleet.catchUp(fleetNote.spent, [fleetNote.away]);
if (startEl.hidden) G.missions.begin(); // a page opened at a place (?at=, the crossing back from a cutter): no start screen

// ?hold=1: no frames until a script steps them with `__carrier.tick()` (tools/carrier-check.mjs).
arrived(); // came through a docking port: she is built, the airlock's card comes down (voyage.mjs)
if (q.get('hold') !== '1') frame();
