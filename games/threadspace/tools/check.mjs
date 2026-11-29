// The one check over a ship's content: the ship's folder and everything that names something in it.
//
//   node tools/check.mjs            # from this folder; prints what it checked and any problems (exit 1 if any)
//   node tools/check.mjs cutter     # another ship's folder (ships/cutter/); the default is the carrier
//   node tools/check.mjs --quiet    # problems only
//
// Every content tool runs it (`tools/carrier-v2.mjs` after writing the layout, `tools/voices.mjs` before recording),
// and so should every session that changes content. It checks names, not shapes in space: the layout's geometry (no
// overlaps, inside the hull, every room reachable) is `tools/carrier-v2.mjs`'s, which builds it.
//
// What it checks:
// - the ship's folder (ships/carrier/): every file `index.json` names exists and holds exactly the entries it lists;
// - every room the layout names (crew posts, floor lines, switchboards, kit racks, magazines, tanks, the drone bay,
//   railgun rooms, turret barbettes) is a compartment, a drum room or a drum's ring corridor;
// - the berths (`berths`, a carrier's hangar): each one's ship has a folder with an `envelope` and a `dock`; her
//   envelope, placed at the berth's `at` and `yaw`, is inside the hangar with `BERTH.clear` metres to its walls, floor
//   and deckhead, to the gangway down the middle, to the other berths and to the fighter pads and their launch runs;
//   the bay door on her side opens at least `BERTH.door` (long, high) in front of her and she goes under its head;
//   her docking port faces the gangway and `port`, `sill`, `skin` and `box` are where her own layout puts them;
// - the career (career.json): each step's `do` is a kind career.mjs runs, its `who` is an officer, its rooms exist,
//   a drill's `kind` is a damage control job, `unlock` and `refuse` name things the game unlocks, each rank's action
//   station names a room or a seat and an officer;
// - the player's career (content/careers/<id>.json, which spans ships; checked whichever ship is asked for): every
//   ship it names has a folder, and a carried one's `page` names a berth of its host that holds her; ranks, quals and
//   unlocks name each other properly and the code knows every unlock; each person has a file, a `ship`, and a spot
//   inside a room of that ship (their own, or the layout station that names them: `stations[].person`); each step
//   names a ship, a kind career.mjs runs and that ship can play (a muster needs her watches.json, a gunnery step a
//   turret and a target sled, a drill one of her own kinds in a room she lists for it, a launch or a pilot's plan a
//   berth), a person who stands aboard that ship, rooms she has, and an order; a `run` is unbroken and on one ship;
//   every line is checked against the glossary;
// - the routine (watches.json): its rooms exist, `first` and `you.section` are sections;
// - the trades (content/professions/, with the carrier): the index lists exactly the files there and its default is one;
//   each trade's rooms exist, its muster's spots stand in its muster room, its bunk is a rack's bottom berth in a berths
//   room and you wake in that room, its items and kit are things (content/things.json) that fit the locker and your
//   pockets, its leading hand has a file and a cast, its lines and the player's career with its words put in say
//   nothing the glossary avoids, and every `{…}` the career uses is one a trade fills; the things each have a kind
//   and a look;
// - the rooms brought to life (content/rooms/, design/ROOMS.md; each file's `ship` says which ship checks it): the
//   index lists exactly the files there; each room is the ship's, its `kind` has props (src/core/life.mjs `PROPS`), its
//   `trade` is a trade, its keeper a person with a cast and a body, every keeper spot and task spot stands inside the
//   room; its day's hours are times that never overlap; every period's `keeper` is a spot, its `hands` poses are known,
//   its `show` names props of its kind, its `tasks` are tasks and its `menu` a meal the room's menus have; each task
//   has its words, a trade (or `all`) and a thing it `needs` that is a thing; each event is one the code knows and names
//   a period; every line fills only known words and says nothing the glossary avoids;
// - spots: an officer's post, the start, the resume and your bunk stand inside the room they name;
// - people (content/people/): everyone the career, the routine and the announcements name has a file, its `id` is
//   its name, its `dept` is a uniform, it has a recorded `cast`; a file nobody names is reported, not a problem;
// - the cast: every speaker has a `design`, `gender`, `language` and `style`; every clip in assets/voice/index.json
//   is by a known speaker (lines nobody says any more are `node tools/voices.mjs --prune`'s, and reported);
// - the announcements (content/announcements/): the index lists exactly the files there; each one's `who` speaks,
//   its `to` names audiences and channels the announcer knows, its slots are the ship's or listed, its `priority` is
//   1 to 5; every call the code makes (`emit('call', { id: '…' })` in src/) has a file, and a file no code calls is
//   reported; the `nets` name rooms; the condition-one call has the warning's seconds among its values;
// - the missions (content/missions/, the carrier's): the index lists exactly the files there and its costs; each
//   mission's things, objectives, events and burn (src/core/missions.mjs `checkMission`); nothing but her yard within
//   1.5 km of her; no raid in the opening; every mission reached from the opening; and each one played through
//   headless (`playThrough`), finishing with nothing failed;
// - the glossary (content/glossary.json): no spoken line (the career, the pipes, the calls) says a word in `avoid`;
// - how much is recorded: the lines without a clip are reported (they are shown, not spoken).
//
// A ship may have no career.json, watches.json or voices.json (the cutter has none: she runs as free roam, without a
// routine, and the ship's calls show as subtitles). What is not there is not checked, and is noted.
//
// To check a new kind of content, add a section below that pushes to `problems` (and `notes` for what is only worth
// knowing), and a line to the list above.

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadLayout } from '../src/core/ship.mjs';
import { PEOPLE, peopleNamed } from '../src/core/people.mjs';
import { CALLS, AUDIENCES, CHANNELS, SHIP_SLOTS, DEPTS as NETS, callLines, expand } from '../src/core/announcer.mjs';
import { TRADES, berthOf, fillTrade, tradeWords } from '../src/core/trade.mjs';
import { ROOMS, PROPS, EVENTS, WORDS, hm, allPeriods, linesOf, overlaps } from '../src/core/life.mjs';
import { BOUGHT, instantiate, sparesOf } from '../src/core/crew/bought.mjs';
import { NEED_IDS, MOODLETS } from '../src/core/crew/needs.mjs';
import { TRAITS } from '../src/core/crew/traits.mjs';
import { BOUGHT as BOUGHT_OFFERS, ALL as OFFERS } from '../src/core/crew/offers.mjs';
import { CrewSim } from '../src/core/crew/sim.mjs';
import { MISSIONS, checkMission, playThrough } from '../src/core/missions.mjs';
import { checkAims } from '../src/core/aims.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');

// What the code knows. Keep these in step with it: the steps career.mjs `check()` runs, what `unlock` and `refuse`
// may name (career.mjs `allows()`), the seats an action station may be (`stations.ranks.*.seat`), the uniforms
// (crew.mjs `DEPTS`) and the poses (crew.mjs `CLIPS`).
const STEPS = ['talk', 'go', 'read', 'sleep', 'muster', 'rounds', 'drill', 'suit', 'man', 'shoot', 'raid', 'board', 'launch', 'land', 'helm', 'turn', 'transit'];
const UNLOCKS = ['guns', 'raids', 'fighters', 'helm'];
const SEATS = ['gun', 'fighter', 'helm'];
// The player's career (content/careers/): the kinds it adds, what it may unlock (`career.allows()` is asked for each
// somewhere, or will be: see the file's `unlocks`), a pilot's legs (pilot.mjs) and a capture's grades (recovery.mjs).
const CAREERS = 'content/careers';
const STEPS_SERVICE = [...STEPS, 'pilot', 'obey', 'stow'];
const UNLOCKS_SERVICE = ['guns', 'helm', 'launch', 'firecontrol', 'fighters', 'raids'];
const LEGS = ['launch', 'goto', 'hold', 'turn', 'recover', 'fight'];
const GRADES = ['clean', 'fair', 'rough'];
const DEPTS = ['command', 'flight', 'engineering', 'crew'];
const POSES = ['idle', 'walk', 'sitChair', 'workTable', 'talk', 'lookAround'];
/** What a drum room's hands may do as well as a pose (crew.mjs `ACTS`, which hands.mjs takes for a pose; crew.mjs
 *  needs three.js, so the names are kept here too): a room you buy uses them. */
const ACT_NAMES = ['eat', 'rest', 'chat', 'loaf', 'gym', 'bench', 'console'];
const CREW = 'content/crew/index.json';
// A berthed ship's room: metres clear all round her, the bay door's clear opening in front of her [long, high], and the
// half-width of the gangway down the hangar's middle (sets/hangar.mjs `gangway`).
const BERTH = { clear: 3, door: [44, 11], gangway: 0.8 };

/** Checks the ship in `ships/<ship>`. Returns { problems, notes, counts }. */
export async function check({ root = ROOT, ship = 'carrier' } = {}) {
  const problems = [], notes = [], counts = {};
  const path = (p) => `${root}/${p}`;
  const read = async (p) => JSON.parse(readFileSync(p));
  const json = (p) => JSON.parse(readFileSync(path(p)));
  const dir = `ships/${ship}`;

  // ---- the ship's folder ----
  const index = json(`${dir}/index.json`);
  for (const [f, keys] of Object.entries(index.layout)) {
    if (!existsSync(path(`${dir}/${f}.json`))) { problems.push(`${dir}/${f}.json is missing (index.json names it)`); continue; }
    const have = Object.keys(json(`${dir}/${f}.json`));
    for (const k of have) if (!keys.includes(k)) problems.push(`${dir}/${f}.json holds "${k}", which index.json does not list for it`);
    for (const k of keys) if (!have.includes(k)) problems.push(`${dir}/${f}.json has no "${k}" (index.json lists it)`);
  }
  let L;
  try {
    L = await loadLayout(path(dir), read);
  } catch (e) {
    problems.push(String(e.message ?? e));
    return { problems, notes, counts };
  }
  // The optional files: a ship without one is checked as if it were empty.
  const optional = (f) => (existsSync(path(`${dir}/${f}`)) ? json(`${dir}/${f}`) : (notes.push(`${dir}/${f}: none (optional)`), null));
  const K = optional('career.json') ?? {}, W = optional('watches.json') ?? {}, V = optional('voices.json');
  // The ship's own voices (`ai`, `ship`) are the carrier's where a ship has none of her own.
  const VS = V ?? (existsSync(path('ships/carrier/voices.json')) ? json('ships/carrier/voices.json') : {});

  // ---- rooms ----
  const rooms = new Map();
  for (const c of L.compartments) rooms.set(c.id, c);
  for (const r of L.drum?.rooms ?? []) rooms.set(r.id, r);
  for (const h of L.drum?.halves ?? []) for (const d of L.drum.decks) rooms.set(`ring-${h.id}-${d.id}`, { id: `ring-${h.id}-${d.id}`, ring: true });
  counts.rooms = rooms.size;
  const room = (where, id) => {
    if (typeof id !== 'string') return problems.push(`${where}: no room given`), null;
    const r = rooms.get(id);
    if (!r) problems.push(`${where} names room "${id}", which the layout does not have`);
    return r ?? null;
  };
  const spot = (where, id, at) => {
    const r = room(where, id);
    if (!r || !at || r.ring || !r.x) return;
    const [x, z] = at, e = 0.05;
    if (x < r.x[0] - e || x > r.x[1] + e || z < r.z[0] - e || z > r.z[1] + e) problems.push(`${where} stands at [${at}], outside ${id} (x ${r.x}, z ${r.z})`);
  };

  // what the layout names
  const W8 = L.weapons ?? {};
  const named = [
    ...(L.stations ?? []).map((s, i) => [`stations[${i}]`, s.room]),
    ...(L.routes?.lines ?? []).map((r) => [`floor line "${r.name}"`, r.to]),
    ...(L.damage?.switchboards ?? []).map((r) => ['damage.switchboards', r]),
    ...Object.entries(L.damage?.kits ?? {}).flatMap(([k, kit]) => (kit.rooms ?? []).map((r) => [`damage.kits.${k}.rooms`, r])),
    ...Object.entries(L.damage?.kinds ?? {}).flatMap(([k, kind]) => (Array.isArray(kind.rooms) ? kind.rooms : []).map((r) => [`damage.kinds.${k}.rooms`, r])),
    ...(W8.turrets ?? []).flatMap((t) => [[`turret ${t.mount} barbette`, t.barbette], [`turret ${t.mount} magazine`, t.magazine]]),
    ...(L.mounts ?? []).filter((m) => m.magazine).map((m) => [`mount ${m.id} magazine`, m.magazine]),
    ...(W8.tubes?.magazine ? [['weapons.tubes.magazine', W8.tubes.magazine]] : []),
    ...['port', 'starboard'].flatMap((k) => (W8.broadside?.[k]?.magazines ?? []).map((m) => [`weapons.broadside.${k}.magazines`, m])),
    ...['port', 'starboard'].filter((k) => W8.railgun?.[k]?.room).map((k) => [`weapons.railgun.${k}.room`, W8.railgun[k].room]),
    ...(L.plant?.propellant?.tanks ?? []).map((t) => ['plant.propellant.tanks', t]),
    ...(L.integrity?.drones?.from ? [['integrity.drones.from', L.integrity.drones.from]] : []),
    ...Object.entries(L.integrity?.mend?.at ?? {}).flatMap(([c, r]) => [['integrity.mend.at (key)', c], [`integrity.mend.at.${c}`, r]]),
  ];
  const mend = L.integrity?.mend;
  if (mend?.kit && !L.damage?.kits?.[mend.kit]) problems.push(`integrity.mend.kit "${mend.kit}" is not a key of damage.kits`);
  for (const sys of mend?.order ?? []) if (!L.compartments.some((c) => c.system === sys)) problems.push(`integrity.mend.order names "${sys}", which no compartment's system is`);
  for (const [where, id] of named) room(where, id);
  for (const [i, s] of (L.stations ?? []).entries()) {
    spot(`stations[${i}] (${s.post ?? s.room})`, s.room, s.at);
    if (s.pose && !POSES.includes(s.pose)) problems.push(`stations[${i}] has pose "${s.pose}" (one of ${POSES.join(', ')})`);
    if (s.dept && !DEPTS.includes(s.dept)) problems.push(`stations[${i}] has dept "${s.dept}" (one of ${DEPTS.join(', ')})`);
  }
  for (const t of W8.turrets ?? []) if (!(L.mounts ?? []).some((m) => m.id === t.mount)) problems.push(`turret ${t.mount} has no mount`);

  // ---- aim points (src/core/aims.mjs): where a Mattock can be locked on a ship, the raider's and any ship's own ----
  for (const [where, A] of [['weapons.raider.aims', W8.raider?.aims], ['aims', L.aims]]) if (A) problems.push(...checkAims(A, where));
  // ---- the Skua (tools/skua.mjs): her loaded mass, her rails, her turret's arcs, and every pad that names a craft ----
  for (const [k, p] of (L.fighters ?? []).entries()) if (p.craft && !L[p.craft]) problems.push(`fighters[${k}]: craft "${p.craft}" has no layout entry of that name`);
  if (L.skua) {
    const S = L.skua, K = S.mattock, T = S.turret;
    if (S.kind !== 'skua') problems.push('skua: kind is not "skua"');
    if (!K || K.rails?.length !== K.count) problems.push(`skua.mattock: ${K?.rails?.length} rails for ${K?.count} Mattocks`);
    else if (Math.abs(S.empty + K.count * K.mass - S.mass) > 1) problems.push(`skua: mass ${S.mass} is not empty ${S.empty} + ${K.count} × ${K.mass}`);
    if (!T || !(T.elev[0] < T.elev[1]) || !(T.train > 0)) problems.push('skua.turret: its arcs are not train > 0 and elev [down, up]');
    if (!(S.flight?.tank?.rcs > 0)) problems.push('skua.flight.tank: no jet gas');
  }

  // ---- the berths ----
  for (const [i, b] of (L.berths ?? []).entries()) {
    const at = `berths[${i}] (${b.id})`, e = 0.011;
    const hg = L.compartments.find((c) => (c.bayDoors ?? []).some((d) => d.side === b.door));
    if (!hg) { problems.push(`${at}: no hangar has a bay door on side "${b.door}"`); continue; }
    if (!existsSync(path(`ships/${b.ship}/index.json`))) { problems.push(`${at}: its ship "${b.ship}" has no folder ships/${b.ship}/`); continue; }
    const S = await loadLayout(path(`ships/${b.ship}`), read);
    if (!S.envelope || !S.dock) { problems.push(`${at}: ships/${b.ship} has no envelope or dock`); continue; }
    if (![0, Math.PI].some((y) => Math.abs(b.yaw - y) < 1e-3)) { problems.push(`${at}: yaw ${b.yaw} (0, bow forward, or π, bow aft)`); continue; }
    const f = b.yaw ? -1 : 1, E = S.envelope, K = S.dock;
    const span = (k) => [b.at[k] + (k === 1 ? 1 : f) * E.min[k], b.at[k] + (k === 1 ? 1 : f) * E.max[k]].sort((p, q) => p - q);
    const [bx, by, bz] = [span(0), span(1), span(2)];
    const floor = L.decks.find((d) => d.id === hg.deck).floor, head = floor + (hg.h ?? 3);
    const short = (what, d) => { if (d < BERTH.clear - e) problems.push(`${at}: ${Math.round(d * 100) / 100} m to ${what} (${BERTH.clear} m clear wanted)`); };
    short('the hangar\'s port wall', bx[0] - hg.x[0]); short('the hangar\'s starboard wall', hg.x[1] - bx[1]);
    short('the hangar\'s forward bulkhead', bz[0] - hg.z[0]); short('the hangar\'s after bulkhead', hg.z[1] - bz[1]);
    short('the hangar floor', by[0] - floor); short('the deckhead', head - by[1]);
    // the gangway, from the airlock's door down the middle
    const lock = L.doors.find((d) => d.between.includes(hg.id) && d.between.some((id) => rooms.get(id)?.airlock));
    const gx = lock?.at ?? 0;
    short('the gangway', Math.min(Math.abs(bx[0] - gx), Math.abs(bx[1] - gx)) - BERTH.gangway);
    if (bx[0] < gx && bx[1] > gx) problems.push(`${at}: she lies across the gangway`);
    // the fighters on her side and their runs out of the door (a strip as wide as the craft on the pad, a fighter or a
    // Skua, from the pad to the wall)
    for (const [k, p] of (L.fighters ?? []).entries()) {
      if (Math.sign(p.at[0] - gx) !== Math.sign(b.at[0] - gx)) continue;
      const fw = ((p.craft && L[p.craft]?.size?.[0]) || L.fighter?.size?.[0] || 3.6) / 2;
      short(`${p.craft ?? 'fighter'} pad ${k + 1} and its launch run`, Math.max(bz[0] - (p.at[1] + fw), p.at[1] - fw - bz[1]));
    }
    for (const o of (L.berths ?? []).filter((o) => o !== b && o.box)) short(`${o.id}`, Math.max(bx[0] - o.box.x[1], o.box.x[0] - bx[1], bz[0] - o.box.z[1], o.box.z[0] - bz[1]));
    // her bay door: a clear opening in front of her, and her way out through it
    const d = hg.bayDoors.find((d) => d.side === b.door), mid = (bz[0] + bz[1]) / 2;
    if ((b.out < 0) !== (b.door === 'w')) problems.push(`${at}: out ${b.out} is not the side of door "${b.door}"`);
    if (Math.sign(b.at[0] - gx) !== Math.sign(b.out)) problems.push(`${at}: she is not on the side of the gangway she leaves by`);
    if (d.from > mid - BERTH.door[0] / 2 + e || d.to < mid + BERTH.door[0] / 2 - e) problems.push(`${at}: the bay door (z ${d.from} to ${d.to}) is not open ${BERTH.door[0]} m in front of her (z ${mid - BERTH.door[0] / 2} to ${mid + BERTH.door[0] / 2})`);
    if (d.height < BERTH.door[1]) problems.push(`${at}: the bay door is ${d.height} m high (${BERTH.door[1]} wanted)`);
    if (by[1] > floor + d.height - 1) problems.push(`${at}: she stands ${by[1] - floor} m high, the door ${d.height}`);
    // her docking port: toward the gangway, and where her own layout puts it
    const port = [b.at[0] + f * K.at[0], b.at[1] + K.at[1], b.at[2] + f * K.at[2]];
    if ((b.port ?? []).length !== 3 || port.some((v, k) => Math.abs(v - b.port[k]) > e)) problems.push(`${at}: port [${b.port}] is not her docking port's place [${port.map((v) => Math.round(v * 1000) / 1000)}]`);
    if (Math.abs(port[0] - gx) > Math.abs(b.at[0] - gx)) problems.push(`${at}: her docking port faces away from the gangway`);
    if (b.sill != null && Math.abs(b.sill - (port[1] - K.h / 2)) > e) problems.push(`${at}: sill ${b.sill} is not her port's sill`);
    if (b.skin != null && Math.abs(b.skin - (b.at[0] + f * K.skin)) > e) problems.push(`${at}: skin ${b.skin} is not her skin at the port`);
    if (b.box && [bx, by, bz].some((r, k) => r.some((v, j) => Math.abs(v - b.box['xyz'[k]][j]) > e))) problems.push(`${at}: box is not her envelope in the berth`);
    const hw = Math.max(...L.hull.main.filter((q) => q.z >= bz[0] - 20 && q.z <= bz[1] + 20).map((q) => q.w), 0) / 2;
    if (!(b.clear >= hw + Math.max(-E.min[0], E.max[0]))) problems.push(`${at}: clear ${b.clear} is not clear of the hull (${hw} m half-width) by her half-beam`);
  }
  counts.berths = L.berths?.length ?? 0;

  // ---- the career ----
  const officers = new Set((K.people ?? []).map((p) => p.id));
  const sections = new Set((W.sections ?? []).map((s) => s.id));
  for (const p of K.people ?? []) {
    spot(`career officer ${p.id}`, p.room, p.at);
    if (p.pose && !POSES.includes(p.pose)) problems.push(`career officer ${p.id} has pose "${p.pose}"`);
  }
  if (K.start) spot('career.start', K.start.room, K.start.at);
  if (K.resume) spot('career.resume', K.resume.room, K.resume.at);
  for (const k of Object.keys(K.refuse ?? {})) if (!UNLOCKS.includes(k)) problems.push(`career.refuse.${k}: not something the game unlocks (${UNLOCKS.join(', ')})`);
  (K.steps ?? []).forEach((st, i) => {
    const at = `career step ${i + 1} (${st.do})`;
    if (!STEPS.includes(st.do)) problems.push(`${at}: "${st.do}" is not a step career.mjs runs`);
    if (st.who !== undefined && !officers.has(st.who)) problems.push(`${at}: who "${st.who}" is not an officer in career.people`);
    if (st.do === 'talk' && st.who === undefined) problems.push(`${at}: a talk step needs a who`);
    if (st.room !== undefined) room(at, st.room);
    for (const r of st.rooms ?? []) room(at, r);
    if (st.do === 'drill' && !L.damage?.kinds?.[st.kind]) problems.push(`${at}: drill kind "${st.kind}" is not in damage.kinds`);
    for (const u of st.unlock ?? []) if (!UNLOCKS.includes(u)) problems.push(`${at}: unlock "${u}" is not something the game unlocks`);
    if (['shoot', 'raid'].includes(st.do) && st.from && !['port', 'starboard', 'above', 'below'].includes(st.from)) problems.push(`${at}: from "${st.from}"`);
    if (!st.order) problems.push(`${at}: no order (the duty card's line)`);
  });
  counts.steps = K.steps?.length ?? 0;
  for (const [rank, s] of Object.entries(K.stations?.ranks ?? {})) {
    const at = `career.stations.ranks.${rank}`;
    if (s.room) room(at, s.room);
    else if (!SEATS.includes(s.seat)) problems.push(`${at}: neither a room nor a seat (${SEATS.join(', ')})`);
    if (s.who && !officers.has(s.who)) problems.push(`${at}: who "${s.who}" is not an officer`);
  }

  // ---- the player's career (it spans ships) ----
  const glossary = existsSync(path('content/glossary.json')) ? json('content/glossary.json') : null;
  const careerPeople = new Set(); // everyone a career or a layout station names, for the people section below
  for (const s of L.stations ?? []) if (s.person) careerPeople.add(s.person);
  for (const f of existsSync(path(CAREERS)) ? readdirSync(path(CAREERS)).filter((f) => f.endsWith('.json')) : []) {
    const P = json(`${CAREERS}/${f}`), at0 = `${CAREERS}/${f}`;
    const bad = (m) => problems.push(`${at0}: ${m}`);
    if (P.id !== f.slice(0, -5)) bad(`its id is "${P.id}"`);
    if (!P.about?.draft) notes.push(`${at0}: no about.draft (say whether the words are final)`);
    // its ships: a layout each, with her rooms, and what she can play
    const ships = new Map();
    for (const [id, S] of Object.entries(P.ships ?? {})) {
      if (!existsSync(path(`ships/${id}/index.json`))) { bad(`ships.${id}: no folder ships/${id}/`); continue; }
      const SL = id === ship ? L : await loadLayout(path(`ships/${id}`), read);
      const rs = new Map();
      for (const c of SL.compartments) rs.set(c.id, c);
      for (const r of SL.drum?.rooms ?? []) rs.set(r.id, r);
      ships.set(id, { L: SL, rooms: rs, routine: existsSync(path(`ships/${id}/watches.json`)) ? json(`ships/${id}/watches.json`) : null, carried: !!S.page?.berth });
      if (!S.go) bad(`ships.${id}: no go (the card's line when the order is aboard her)`);
      if (S.page?.berth) {
        const hostDir = `ships/${S.page.host}`;
        const HL = existsSync(path(`${hostDir}/index.json`)) ? (S.page.host === ship ? L : await loadLayout(path(hostDir), read)) : null;
        const b = HL?.berths?.find((x) => x.id === S.page.berth);
        if (!b) bad(`ships.${id}.page: host "${S.page.host}" has no berth "${S.page.berth}"`);
        else if (b.ship !== id) bad(`ships.${id}.page: berth ${b.id} holds "${b.ship}"`);
      }
      const m = /^berth:(.+)$/.exec(S.page?.at ?? '');
      if (m && !SL.berths?.some((x) => x.id === m[1])) bad(`ships.${id}.page.at: she has no berth "${m[1]}"`);
    }
    const inRoom = (where, sid, id, at) => {
      const r = ships.get(sid)?.rooms.get(id);
      if (!r) return bad(`${where} names room "${id}", which ships/${sid} does not have`), null;
      if (at && r.x && (at[0] < r.x[0] - 0.05 || at[0] > r.x[1] + 0.05 || at[1] < r.z[0] - 0.05 || at[1] > r.z[1] + 0.05)) bad(`${where} stands at [${at}], outside ${id} (x ${r.x}, z ${r.z})`);
      return r;
    };
    // ranks, quals, unlocks
    const ranks = (P.ranks ?? []).map((r) => r.name), quals = Object.keys(P.quals ?? {}), unlocks = Object.keys(P.unlocks ?? {});
    if (new Set(ranks).size !== ranks.length) bad('ranks: a name twice');
    for (const r of P.ranks ?? []) {
      for (const n of r.nets ?? []) if (!NETS.includes(n)) bad(`rank "${r.name}": net "${n}" (one of ${NETS.join(', ')})`);
      for (const q of r.needs ?? []) if (!quals.includes(q)) bad(`rank "${r.name}" needs "${q}", which is not in quals`);
    }
    for (const u of unlocks) if (!UNLOCKS_SERVICE.includes(u)) bad(`unlocks.${u}: not something the game keeps shut (${UNLOCKS_SERVICE.join(', ')})`);
    for (const [q, Q] of Object.entries(P.quals ?? {})) {
      if (!ships.has(Q.ship)) bad(`quals.${q}: ship "${Q.ship}"`);
      for (const u of Q.unlock ?? []) if (!unlocks.includes(u)) bad(`quals.${q} unlocks "${u}", which is not in unlocks`);
    }
    for (const [sid, R] of Object.entries(P.refuse ?? {})) {
      if (!ships.has(sid)) bad(`refuse.${sid}: not one of its ships`);
      for (const k of Object.keys(R)) if (!unlocks.includes(k)) bad(`refuse.${sid}.${k}: not in unlocks`);
    }
    // people: a file, a ship, a spot aboard her
    const aboard = new Map(); // ship → the ids who stand on her
    for (const p of P.people ?? []) {
      const at = `person ${p.id} (${p.ship})`;
      careerPeople.add(p.id);
      const S = ships.get(p.ship);
      if (!S) { bad(`${at}: ship "${p.ship}" is not one of its ships`); continue; }
      if (aboard.get(p.ship)?.has(p.id)) bad(`${at}: aboard her twice`);
      aboard.set(p.ship, (aboard.get(p.ship) ?? new Set()).add(p.id));
      const st = p.room ? p : (S.L.stations ?? []).find((x) => x.person === p.id);
      if (!st) bad(`${at}: no room of their own and no station of ships/${p.ship} names them (stations[].person)`);
      else inRoom(at, p.ship, st.room, st.at);
      if (st?.pose && !POSES.includes(st.pose)) bad(`${at}: pose "${st.pose}"`);
      const pf = `${PEOPLE}/${p.id}.json`;
      if (!existsSync(path(pf))) { bad(`${pf} is missing`); continue; }
      const who = json(pf);
      if (who.id !== p.id || !who.name || !DEPTS.includes(who.dept)) bad(`${pf}: needs its id, a name and a dept (${DEPTS.join(', ')})`);
      for (const k of ['design', 'gender', 'language', 'style']) if (!who.cast?.[k]) bad(`${pf}: no cast.${k}`);
      if (who.body && existsSync(path('assets/people/index.json')) && !json('assets/people/index.json').people.some((m) => m.name === who.body)) bad(`${pf}: body "${who.body}" is not a model in assets/people/index.json`);
    }
    // where it starts, and where it is picked up
    if (!ranks.includes(P.start?.rank)) bad(`start.rank "${P.start?.rank}" is not in ranks`);
    if (!ships.has(P.start?.ship)) bad(`start.ship "${P.start?.ship}"`);
    else inRoom('start', P.start.ship, P.start.room, P.start.at);
    for (const sid of ships.keys()) {
      if (!P.resume?.[sid]) bad(`resume.${sid}: none (where a career picked up aboard her starts)`);
      else inRoom(`resume.${sid}`, sid, P.resume[sid].room, P.resume[sid].at);
    }
    // the steps
    const spokenK = [['start.say', P.start?.say], ...Object.entries(P.resume ?? {}).map(([k, v]) => [`resume.${k}.say`, v.say]), ...Object.entries(P.ships ?? {}).flatMap(([k, v]) => [[`ships.${k}.go`, v.go], [`ships.${k}.aboard`, v.aboard]]), ['end.order', P.end?.order]];
    for (const [sid, R] of Object.entries(P.refuse ?? {})) for (const [k, v] of Object.entries(R)) spokenK.push([`refuse.${sid}.${k}`, v]);
    (P.steps ?? []).forEach((st, i) => {
      const at = `step ${i + 1} (${st.do}, ${st.ship})`, S = ships.get(st.ship), SL = S?.L;
      if (!S) return bad(`${at}: ship "${st.ship}" is not one of its ships`);
      if (!STEPS_SERVICE.includes(st.do)) bad(`${at}: "${st.do}" is not a step career.mjs runs`);
      if (!st.order) bad(`${at}: no order (the duty card's line)`);
      if (st.who !== undefined && !aboard.get(st.ship)?.has(st.who)) bad(`${at}: who "${st.who}" does not stand aboard ${st.ship} (people)`);
      if (st.do === 'talk' && st.who === undefined) bad(`${at}: a talk step needs a who`);
      if (st.room !== undefined) inRoom(at, st.ship, st.room);
      for (const r of st.rooms ?? []) inRoom(at, st.ship, r);
      if (['go'].includes(st.do) && !st.room) bad(`${at}: no room`);
      if (st.do === 'rounds' && !st.rooms?.length) bad(`${at}: no rooms`);
      if (st.do === 'drill') {
        const kind = SL.damage?.kinds?.[st.kind];
        if (!kind) bad(`${at}: drill kind "${st.kind}" is not in ships/${st.ship}'s damage.kinds`);
        else if (Array.isArray(kind.rooms) && !kind.rooms.includes(st.room)) bad(`${at}: ${st.room} is not a room ships/${st.ship} lists for a ${st.kind} job (${kind.rooms.join(', ')})`);
      }
      if (['muster', 'sleep', 'read'].includes(st.do) && !S.routine) bad(`${at}: ships/${st.ship} has no watches.json (the routine: the muster, your bunk, the watch bill)`);
      if (st.skipTo && !S.routine) bad(`${at}: skipTo needs a ship with a routine`);
      if (st.skipTo && st.skipTo.before == null && st.skipTo.relieved == null) bad(`${at}: skipTo needs before or relieved (minutes)`);
      if (['man', 'shoot', 'obey', 'raid'].includes(st.do) && !SL.weapons?.turrets?.length) bad(`${at}: ships/${st.ship} has no turret`);
      if (['shoot', 'obey'].includes(st.do)) {
        if (!SL.weapons?.target) bad(`${at}: ships/${st.ship} has no weapons.target (the towed sled)`);
        if (!(st.hits > 0)) bad(`${at}: no hits`);
        if (st.from && !['port', 'starboard', 'above', 'below'].includes(st.from)) bad(`${at}: from "${st.from}"`);
      }
      if (st.do === 'obey' && !(st.hold > 0)) bad(`${at}: no hold (seconds under WEAPONS HOLD)`);
      if (st.do === 'obey' && !st.fail) bad(`${at}: no fail (said when you fire against orders)`);
      if (['board'].includes(st.do) && !SL.fighters?.length) bad(`${at}: ships/${st.ship} has no fighters`);
      if (['launch', 'land'].includes(st.do) && !S.carried && !SL.fighters?.length) bad(`${at}: ships/${st.ship} is not carried in a berth and has no fighters`);
      if (st.do === 'land' && st.grade && !GRADES.includes(st.grade)) bad(`${at}: grade "${st.grade}" (${GRADES.join(', ')})`);
      if (st.do === 'transit' && st.at && !(Array.isArray(st.at) && st.at.length === 3)) bad(`${at}: at is [x, y, z]`);
      if (st.do === 'pilot') {
        if (!S.carried) bad(`${at}: ships/${st.ship} is not carried in a berth (the crew pilot flies a carried ship)`);
        if (!Array.isArray(st.plan) || !st.plan.length) bad(`${at}: no plan`);
        for (const leg of st.plan ?? []) {
          if (!LEGS.includes(leg.do)) bad(`${at}: leg "${leg.do}" (${LEGS.join(', ')})`);
          if (leg.do === 'goto' && !(Array.isArray(leg.at) && leg.at.length === 3)) bad(`${at}: a goto leg needs at [x, y, z]`);
          if (leg.do === 'hold' && !(leg.secs > 0) && leg.until !== 'told') bad(`${at}: a hold leg needs secs, or until "told"`);
        }
        if (st.until && !(st.plan ?? []).some((leg) => leg.do === st.until)) bad(`${at}: until "${st.until}" is not a leg of its plan`);
        if (!st.self) bad(`${at}: no self (the card's line when there is no crew pilot and you fly it)`);
      }
      if (st.rank && !ranks.includes(st.rank)) bad(`${at}: rank "${st.rank}" is not in ranks`);
      if (st.qual && !quals.includes(st.qual)) bad(`${at}: qual "${st.qual}" is not in quals`);
      for (const u of st.unlock ?? []) if (!unlocks.includes(u)) bad(`${at}: unlock "${u}" is not in unlocks`);
      if (st.run) {
        const first = P.steps.findIndex((x) => x.run === st.run), last = P.steps.findLastIndex((x) => x.run === st.run);
        if (P.steps.slice(first, last + 1).some((x) => x.run !== st.run || x.ship !== st.ship)) bad(`${at}: run "${st.run}" is broken up, or crosses ships`);
      }
      for (const k of ['say', 'start', 'fail', 'tight', 'short', 'rough', 'self', 'order', 'each']) if (st[k]) spokenK.push([`${at} ${k}`, st[k]]);
      for (const [k, v] of Object.entries(st.adrift ?? {})) spokenK.push([`${at} adrift.${k}`, v]);
      if (st.skipTo?.say) spokenK.push([`${at} skipTo.say`, st.skipTo.say]);
    });
    for (const [where, t] of spokenK) for (const a of (t && glossary?.avoid) || []) if (new RegExp(`\\b${a.not.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(t)) bad(`${where} says "${a.not}" (the glossary says "${a.say}"): ${t}`);
    counts.careers = (counts.careers ?? 0) + 1;
    counts.careerSteps = (counts.careerSteps ?? 0) + (P.steps?.length ?? 0);
  }
  // A layout station that names a person: they have a file.
  for (const [i, s] of (L.stations ?? []).entries()) if (s.person && !existsSync(path(`${PEOPLE}/${s.person}.json`))) problems.push(`stations[${i}] names person "${s.person}", who has no ${PEOPLE}/${s.person}.json`);

  // ---- the routine ----
  if (W.first && !sections.has(W.first)) problems.push(`watches.first "${W.first}" is not a section`);
  if (W.you) {
    if (!sections.has(W.you.section)) problems.push(`watches.you.section "${W.you.section}" is not a section`);
    spot('watches.you (muster spot)', W.you.muster, W.you.at);
    if (W.you.bunk) spot('watches.you.bunk', W.you.bunk.room, W.you.bunk.at);
  }
  for (const w of W.watches ?? []) for (const t of [w.from, w.to]) if (!/^\d\d:\d\d$/.test(t ?? '')) problems.push(`watch "${w.name}": time "${t}" is not hh:mm`);
  for (const [k, u] of Object.entries(W.drum?.rooms ?? {})) if (!rooms.has(k)) problems.push(`watches.drum.rooms names room "${k}", which the layout does not have`);
  // `uses` and `stations.stay` are kinds of room (a drum room's `use`), not rooms.
  const uses = new Set((L.drum?.rooms ?? []).map((r) => r.use));
  for (const u of Object.keys(W.drum?.uses ?? {})) if (!uses.has(u)) problems.push(`watches.drum.uses.${u}: no drum room has that use (${[...uses].join(', ')})`);
  for (const u of W.drum?.stations?.stay ?? []) if (!uses.has(u)) problems.push(`watches.drum.stations.stay: no drum room has use "${u}"`);

  // ---- the trades (content/professions/) and your things (content/things.json) ----
  // Checked with the carrier, whose rooms they name (a trade is a job aboard her).
  if (ship !== 'carrier') notes.push(`${TRADES}: the trades name the carrier's rooms; checked with her`);
  else if (!existsSync(path(`${TRADES}/index.json`))) problems.push(`${TRADES}/index.json is missing`);
  else {
    const TI = json(`${TRADES}/index.json`), TH = existsSync(path('content/things.json')) ? json('content/things.json') : null;
    if (!TH) problems.push('content/things.json is missing');
    const things = TH?.things ?? {};
    for (const [id, th] of Object.entries(things)) {
      const at = `content/things.json ${id}`;
      if (!th.name || !th.blurb) problems.push(`${at}: no name or blurb`);
      if (!['personal', 'trade'].includes(th.kind)) problems.push(`${at}: kind "${th.kind}" (personal or trade)`);
      const lk = th.look;
      if (!lk || !['box', 'cyl'].includes(lk.shape) || lk.size?.length !== (lk.shape === 'box' ? 3 : 2) || !/^#[0-9a-f]{6}$/i.test(lk.color ?? '')) problems.push(`${at}: look is not a box [w, h, d] or a cyl [r, h] with a #colour`);
    }
    for (const k of ['pool', 'door']) for (const id of TH?.[k] ?? []) if (things[id]?.kind !== 'personal') problems.push(`content/things.json ${k}: "${id}" is not a personal thing`);
    for (const k of ['on', 'locker', 'shelf', 'cutter']) if (!(TH?.slots?.[k] > 0)) problems.push(`content/things.json slots.${k}: how many`);
    if (TH && (TH.personal > TH.pool.length || TH.onYou > TH.personal || TH.onYou > TH.slots.on)) problems.push('content/things.json: personal, onYou and the pool do not fit together');
    const files = readdirSync(path(TRADES)).filter((f) => f.endsWith('.json') && f !== 'index.json').map((f) => f.slice(0, -5));
    for (const f of files) if (!TI.trades.includes(f)) problems.push(`${TRADES}/${f}.json is not in its index.json`);
    if (!TI.trades.includes(TI.default)) problems.push(`${TRADES}/index.json: default "${TI.default}" is not one of its trades`);
    const peopleOf = new Map(), racksTaken = new Map();
    for (const id of TI.trades) {
      const f = `${TRADES}/${id}.json`;
      if (!existsSync(path(f))) { problems.push(`${f} is missing (its index.json lists it)`); continue; }
      const t = json(f), at = f;
      if (t.id !== id) problems.push(`${at}: its id is "${t.id}"`);
      for (const k of ['title', 'pitch', 'blurb', 'part', 'start']) if (typeof t[k] !== 'string' || !t[k]) problems.push(`${at}: no ${k}`);
      if (!DEPTS.includes(t.dept)) problems.push(`${at}: dept "${t.dept}" is not a uniform (${DEPTS.join(', ')})`);
      if (!t.rooms?.length) problems.push(`${at}: no rooms (the rooms the trade works in)`);
      for (const r of t.rooms ?? []) room(`${at} rooms`, r);
      // the muster: every spot in the room (the way out may leave it)
      const M = t.muster ?? {};
      spot(`${at} muster.at`, M.room, M.at);
      if (!(M.line?.length >= (W.muster?.hands ?? 1))) problems.push(`${at}: muster.line has ${M.line?.length ?? 0} spots (watches.json muster.hands: ${W.muster?.hands})`);
      for (const [i, p] of (M.line ?? []).entries()) spot(`${at} muster.line[${i}]`, M.room, p);
      spot(`${at} muster.leader`, M.room, M.leader?.at);
      if (typeof M.face !== 'number' || typeof M.leader?.yaw !== 'number') problems.push(`${at}: muster.face and muster.leader.yaw are angles`);
      if (!M.out?.length) problems.push(`${at}: muster.out (the way the party marches off)`);
      // the bunk: a rack's bottom berth in a berths room, and where you wake beside it
      const br = room(`${at} bunk`, t.bunk?.room);
      if (br) {
        if (br.use !== 'berths') problems.push(`${at}: bunk room "${br.id}" is not a berths room (its use is "${br.use}")`);
        else {
          const B = berthOf(br, t.bunk.at);
          if (!B) problems.push(`${at}: bunk.at [${t.bunk.at}] is not at a rack's bottom berth in ${br.id} (src/core/trade.mjs quartersPlan)`);
          else {
            const key = `${br.id} rack ${B.rack.k}`; // one trade to a rack: each one's plate and things are its own
            if (racksTaken.has(key)) problems.push(`${at}: its rack (${key}) is ${racksTaken.get(key)}'s too`);
            else racksTaken.set(key, t.id);
          }
        }
        spot(`${at} wake`, br.id, t.wake?.at);
      }
      for (const k of ['items', 'kit']) for (const it of t[k] ?? []) if (!things[it]) problems.push(`${at}: ${k} "${it}" is not in content/things.json`);
      for (const it of t.items ?? []) if (things[it] && things[it].kind !== 'trade') problems.push(`${at}: item "${it}" is not a trade thing`);
      if ((t.items?.length ?? 0) + (TH?.personal ?? 0) - (TH?.onYou ?? 0) > (TH?.slots?.locker ?? 0)) problems.push(`${at}: the locker cannot hold its items and your personal things`);
      if ((t.kit?.length ?? 0) + (TH?.onYou ?? 0) > (TH?.slots?.on ?? 0)) problems.push(`${at}: you cannot carry its kit and your personal things`);
      // the leading hand: a person with a cast
      const lf = `${PEOPLE}/${t.leading}.json`;
      if (!existsSync(path(lf))) problems.push(`${at}: leading "${t.leading}" has no ${lf}`);
      else {
        const p = json(lf);
        peopleOf.set(t.leading, p);
        careerPeople.add(t.leading);
        if (!DEPTS.includes(p.dept)) problems.push(`${lf}: dept "${p.dept}" is not a uniform`);
        for (const k of ['design', 'gender', 'language', 'style']) if (!p.cast?.[k]) problems.push(`${lf}: no ${k} in its cast`);
      }
      // what is said: the trade's own lines, and the player's career with this trade's words put in
      const words = tradeWords(t, (r) => rooms.get(r)?.name, peopleOf);
      const said = [[`${at} start`, t.start]];
      for (const fp of existsSync(path(CAREERS)) ? readdirSync(path(CAREERS)).filter((f) => f.endsWith('.json')) : []) {
        const P = json(`${CAREERS}/${fp}`);
        const each = (o, w) => (typeof o === 'string' ? [[w, o]] : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => each(v, `${w}.${k}`)) : []);
        for (const [w, s] of each({ start: P.start, resume: P.resume, steps: P.steps }, `${CAREERS}/${fp}`)) {
          const filled = fillTrade(s, words);
          if (/\{(start|trade|part|muster|bunk|leading)\}/.test(filled)) problems.push(`${w}: "${s}" is not filled by trade ${id}`);
          if (filled !== s) said.push([`${w} (as ${id})`, filled]);
        }
      }
      for (const [where, s] of said) for (const a of glossary?.avoid ?? []) if (new RegExp(`\\b${a.not.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(s)) problems.push(`${where} says "${a.not}" (the glossary says "${a.say}"): ${s}`);
    }
    counts.trades = TI.trades.length;
  }

  // ---- the rooms brought to life (content/rooms/) ----
  let lifeRoom = (R, id, at) => problems.push(`${at}: no ${ROOMS}/index.json to check a room brought to life against`);
  if (!existsSync(path(`${ROOMS}/index.json`))) notes.push(`${ROOMS}/index.json: none (no rooms brought to life)`);
  else {
    const RI = json(`${ROOMS}/index.json`);
    const files = readdirSync(path(ROOMS)).filter((f) => f.endsWith('.json') && f !== 'index.json').map((f) => f.slice(0, -5));
    for (const f of files) if (!RI.rooms.includes(f)) problems.push(`${ROOMS}/${f}.json is not in its index.json`);
    const all = new Map();
    for (const id of RI.rooms) {
      if (!existsSync(path(`${ROOMS}/${id}.json`))) problems.push(`${ROOMS}/${id}.json is missing (its index.json lists it)`);
      else all.set(id, json(`${ROOMS}/${id}.json`));
    }
    const tradeIds = existsSync(path(`${TRADES}/index.json`)) ? json(`${TRADES}/index.json`).trades : [];
    const thingsAll = existsSync(path('content/things.json')) ? json('content/things.json').things : {};
    /** One room brought to life: `R` as loaded (a room you buy: instantiated into a spare room, `bought`), checked
     *  against the layout, the trades, the things and the glossary. */
    lifeRoom = (R, id, at, bought = false) => {
    if (R.id !== id) problems.push(`${at}: its id is "${R.id}"`);
    room(at, id);
    if (!bought && !PROPS[R.kind]) problems.push(`${at}: kind "${R.kind}" has no props (src/core/life.mjs PROPS: ${Object.keys(PROPS).join(', ')})`);
    if (!R.job) problems.push(`${at}: no job (what it does for the ship)`);
    if (R.trade != null && !tradeIds.includes(R.trade)) problems.push(`${at}: trade "${R.trade}" is not a trade`);
    if (R.meals && !all.get(R.meals)?.menus) problems.push(`${at}: meals "${R.meals}" is not a room with menus`);
    const K = R.keeper;
    if (K) {
      const lf = `${PEOPLE}/${K.who}.json`;
      if (!existsSync(path(lf))) problems.push(`${at}: keeper "${K.who}" has no ${lf}`);
      else {
        const p = json(lf);
        careerPeople.add(K.who);
        for (const k of ['design', 'gender', 'language', 'style']) if (!p.cast?.[k]) problems.push(`${lf}: no ${k} in its cast`);
      }
      if (!(K.body >= 0 && K.body <= 5)) problems.push(`${at}: keeper.body ${K.body} (0 to 5: crew.mjs)`);
      if (!DEPTS.includes(K.dept ?? 'crew')) problems.push(`${at}: keeper.dept "${K.dept}" is not a uniform`);
      for (const [name, sp] of Object.entries(K.spots ?? {})) {
        spot(`${at} keeper.spots.${name}`, id, sp.at);
        if (sp.pose && !POSES.includes(sp.pose)) problems.push(`${at} keeper.spots.${name}: pose "${sp.pose}" (${POSES.join(', ')})`);
      }
    }
    for (const [k, T] of Object.entries(R.tasks ?? {})) {
      const w = `${at} tasks.${k}`;
      for (const f of ['label', 'doing', 'done']) if (!T[f]) problems.push(`${w}: no ${f}`);
      if (!(T.secs > 0)) problems.push(`${w}: secs (how long you hold to it)`);
      spot(w, id, T.at);
      if (T.trade !== 'all' && !tradeIds.includes(T.trade)) problems.push(`${w}: trade "${T.trade}" is neither a trade nor "all"`);
      if (T.needs && !thingsAll[T.needs]) problems.push(`${w}: needs "${T.needs}", which is not in content/things.json`);
      if (T.needs && !T.lacks) notes.push(`${w}: needs ${T.needs} but has no lacks line (a plain one is said)`);
      for (const k of Object.keys(T.gives ?? {})) if (!NEED_IDS.includes(k)) problems.push(`${w}: gives "${k}", which is not a need (${NEED_IDS.join(', ')})`);
      if (T.train != null && !(T.train > 0)) problems.push(`${w}: train ${T.train} (skill points, over 0)`);
    }
    for (const [m, a, b] of overlaps(R).slice(0, 1)) problems.push(`${at}: periods "${a}" and "${b}" both hold ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    const ids = new Set();
    for (const P of allPeriods(R)) {
      const w = `${at} ${P.id}`;
      if (ids.has(P.id)) problems.push(`${at}: two periods are "${P.id}"`);
      ids.add(P.id);
      if (R.day.includes(P) && !(P.hours?.length === 2 && P.hours.every((h) => /^\d\d:\d\d$/.test(h) && hm(h) <= 86400))) problems.push(`${w}: hours ${JSON.stringify(P.hours)} (two "hh:mm")`);
      if (!P.doing) problems.push(`${w}: no doing (what is going on)`);
      if (P.keeper && !K?.spots?.[P.keeper]) problems.push(`${w}: keeper "${P.keeper}" is not one of the keeper's spots`);
      if (P.hands) {
        if (!(P.hands.n?.length === 2 && P.hands.n[0] <= P.hands.n[1])) problems.push(`${w}: hands.n [least, most]`);
        for (const q of [...(P.hands.poses ?? []), ...(P.hands.first ?? [])]) if (!POSES.includes(q) && !(bought && ACT_NAMES.includes(q))) problems.push(`${w}: hands pose "${q}" (${POSES.join(', ')}${bought ? `, ${ACT_NAMES.join(', ')}` : ''})`);
        for (const d of P.hands.depts ?? []) if (!DEPTS.includes(d)) problems.push(`${w}: hands dept "${d}" is not a uniform`);
      }
      for (const q of P.show ?? []) if (!PROPS[R.kind]?.includes(q)) problems.push(`${w}: show "${q}" is not a ${R.kind} prop (${PROPS[R.kind]?.join(', ')})`);
      for (const t of P.tasks ?? []) if (!R.tasks?.[t]) problems.push(`${w}: task "${t}" is not one of the room's tasks`);
      if (P.menu && !(R.meals ? all.get(R.meals) : R)?.menus?.[P.menu]?.length) problems.push(`${w}: menu "${P.menu}" is not on the menus`);
    }
    for (const [k, E] of Object.entries(R.events ?? {})) {
      if (!EVENTS.includes(k)) problems.push(`${at}: event "${k}" (${EVENTS.join(', ')})`);
      if (!ids.has(E.period)) problems.push(`${at} events.${k}: period "${E.period}" is not one of its periods`);
    }
    for (const [where, t] of linesOf(R, at)) {
      for (const [, w] of t.matchAll(/\{(\w+)\}/g)) if (!WORDS.includes(w)) problems.push(`${where}: {${w}} is not a word a room fills (${WORDS.join(', ')})`);
      for (const a of glossary?.avoid ?? []) if (new RegExp(`\\b${a.not.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(t)) problems.push(`${where} says "${a.not}" (the glossary says "${a.say}"): ${t}`);
    }
    };
    let n = 0;
    for (const [id, R] of all) {
      if ((R.ship ?? 'carrier') !== ship) continue;
      n++;
      lifeRoom(R, id, `${ROOMS}/${id}.json`);
    }
    if (!n) notes.push(`${ROOMS}: no room of ${ship}'s brought to life yet`);
    counts.life = n;
  }

  // ---- the crew as Sims (content/crew/index.json) and the rooms you buy (content/rooms/bought/) ----
  // design/COMMAND.md phase 6, src/core/crew/. Each kind of room is checked as a room brought to life in the first
  // spare room of each row (a forward-row room and an after-row one turn its spots differently), its offers against
  // offers.mjs; the crew's departments against the stations and the uniforms, each named person's links, and the sim
  // run for three ship days with a room bought and a recruit given a job, its numbers kept in range.
  const kinds = new Map();
  if (!(ship === 'carrier' && L.drum)) {
    // Not her rooms or crew, but their people are named there (so their files are not reported as nobody's).
    for (const k of existsSync(path(`${BOUGHT}/index.json`)) ? json(`${BOUGHT}/index.json`).kinds : []) if (existsSync(path(`${BOUGHT}/${k}.json`))) careerPeople.add(json(`${BOUGHT}/${k}.json`).keeper?.who);
    for (const p of existsSync(path(CREW)) ? json(CREW).people : []) if (p.person) careerPeople.add(p.person);
  }
  else if (!existsSync(path(`${BOUGHT}/index.json`))) problems.push(`${BOUGHT}/index.json is missing`);
  else {
    const BI = json(`${BOUGHT}/index.json`);
    const files = readdirSync(path(BOUGHT)).filter((f) => f.endsWith('.json') && f !== 'index.json').map((f) => f.slice(0, -5));
    for (const f of files) if (!BI.kinds.includes(f)) problems.push(`${BOUGHT}/${f}.json is not in its index.json`);
    const spares = sparesOf(L), fore = spares.find((r) => r.row !== 'aft'), aft = spares.find((r) => r.row === 'aft');
    if (!fore || !aft) problems.push(`${BOUGHT}: the drums want a spare room in each row (have ${spares.length})`);
    for (const k of BI.kinds) {
      const at = `${BOUGHT}/${k}.json`;
      if (!existsSync(path(at))) { problems.push(`${at} is missing (its index.json lists it)`); continue; }
      const T = { ...json(at) };
      T.kind ??= k;
      kinds.set(k, T);
      if (T.kind !== k) problems.push(`${at}: its kind is "${T.kind}"`);
      const B = T.buy;
      if (!B?.name || !B.blurb || !(B.cost > 0) || !B.use) problems.push(`${at}: buy wants name, blurb, cost (over 0) and use`);
      if (!BOUGHT_OFFERS[B?.offers]) problems.push(`${at}: buy.offers "${B?.offers}" is not a kind in offers.mjs BOUGHT (${Object.keys(BOUGHT_OFFERS).join(', ')})`);
      if ((T.day ?? []).some((P) => P.coach) && !T.keeper) problems.push(`${at}: a period coaches, but there is no keeper to do it`);
      if (T.keeper?.who) careerPeople.add(T.keeper.who);
      for (const r of [fore, aft].filter(Boolean)) lifeRoom(instantiate(T, r, ship), r.id, `${at} (in ${r.id})`, true);
    }
    counts.bought = kinds.size;
  }
  if (kinds.size && !existsSync(path(CREW))) problems.push(`${CREW} is missing`);
  else if (kinds.size) {
    const D = json(CREW);
    const posts = new Set((L.stations ?? []).map((s) => s.post));
    const secs = new Set(['red', 'white', 'blue', 'day']);
    let counted = 0;
    for (const [id, d] of Object.entries(D.departments ?? {})) {
      const at = `${CREW} departments.${id}`;
      if (!d.name || !d.skill) problems.push(`${at}: wants name and skill`);
      if (!DEPTS.includes(d.collar)) problems.push(`${at}: collar "${d.collar}" is not a uniform (${DEPTS.join(', ')})`);
      for (const p of d.posts ?? []) if (!posts.has(p)) problems.push(`${at}: post "${p}" is not a post on the watch bill (stations.json)`);
      if (!(d.jobs?.length > 0)) problems.push(`${at}: no jobs (what a recruit with no post does)`);
      for (const [s, n] of Object.entries(d.aboard ?? {})) {
        if (!secs.has(s)) problems.push(`${at}: aboard.${s} is not a watch section (red, white, blue, day)`);
        if (!(n >= 0)) problems.push(`${at}: aboard.${s} ${n}`);
        counted += n;
      }
      if (!(d.complement > 0)) problems.push(`${at}: complement`);
    }
    const ids = new Set(), crafts = new Set(['red', 'blue', 'gold', 'green'].flatMap((f) => [1, 2, 3].map((n) => `${f}-${n}`)));
    for (const [i, p] of (D.people ?? []).entries()) {
      const at = `${CREW} people[${i}] (${p.id})`;
      if (!p.id || ids.has(p.id)) problems.push(`${at}: no id, or one used twice`);
      ids.add(p.id);
      if (!p.name || !p.job || !p.history) problems.push(`${at}: wants name, job and history`);
      if (!D.departments?.[p.dept]) problems.push(`${at}: dept "${p.dept}" is not a department`);
      if (p.section && !secs.has(p.section) && p.section !== 'none') problems.push(`${at}: section "${p.section}" (red, white, blue, day or none)`);
      const tr = p.traits ?? [];
      if (tr.length !== 3) problems.push(`${at}: ${tr.length} traits (three each)`);
      for (const t of tr) if (!TRAITS[t]) problems.push(`${at}: trait "${t}" is not in traits.mjs`);
      for (const t of tr) if (TRAITS[t]?.opposite && tr.includes(TRAITS[t].opposite)) problems.push(`${at}: both ${t} and ${TRAITS[t].opposite}`);
      if (p.person) {
        if (!existsSync(path(`${PEOPLE}/${p.person}.json`))) problems.push(`${at}: person "${p.person}" has no ${PEOPLE}/${p.person}.json`);
        careerPeople.add(p.person);
      }
      if (p.craft && !crafts.has(p.craft)) problems.push(`${at}: craft "${p.craft}" is not one of the map's fighters (fleet.mjs: red-1 to green-3)`);
      if (p.post != null) {
        const st = L.stations?.[p.post];
        if (!st) problems.push(`${at}: post ${p.post} is not a station`);
        else if (!(D.departments?.[p.dept]?.posts ?? []).includes(st.post)) problems.push(`${at}: post ${p.post} is "${st.post}", not a post of ${p.dept}`);
        if (!['red', 'white', 'blue'].includes(p.section)) problems.push(`${at}: a post is stood in a watch (red, white or blue)`);
      }
      if (p.keeps && !kinds.has(p.keeps)) problems.push(`${at}: keeps "${p.keeps}", which is not a room you can buy`);
      if (p.keeps && kinds.get(p.keeps)?.keeper?.who !== p.person) problems.push(`${at}: keeps ${p.keeps}, whose keeper is "${kinds.get(p.keeps)?.keeper?.who}"`);
    }
    for (const p of D.people ?? []) if (p.post != null && (D.people ?? []).filter((x) => x.post === p.post && x.section === p.section).length > 1) problems.push(`${CREW}: two people stand post ${p.post} in ${p.section} watch`);
    const R = D.recruits;
    if (!R?.ranks?.length || !R.names?.first?.length || !R.names?.last?.length || !R.from?.length || !R.pasts?.length || !(R.per > 0)) problems.push(`${CREW} recruits: wants ranks, names.first, names.last, from, pasts and per`);
    // The sim, three days from a fresh crew: a room bought on the first, three recruits, one given a job.
    try {
      const sim = new CrewSim(D, { W, L, kinds, ship });
      let t = 86400 + 8 * 3600;
      sim.step(t);
      const k0 = [...kinds.keys()][0], why = sim.buy(k0, sim.spares()[0].id);
      if (why) problems.push(`crew sim: buying a ${k0}: ${why}`);
      const got = sim.recruit();
      const hired = sim.assign(got[0].id, got[0].suits);
      if (typeof hired === 'string') problems.push(`crew sim: a recruit's job: ${hired}`);
      for (let h = 0; h < 72; h += 3) sim.step((t += 3 * 3600));
      const all = sim.needsAll();
      for (const [k, v] of Object.entries(all)) if (!(v > 15 && v <= 100)) problems.push(`crew sim: after three days the crew's ${k} is ${Math.round(v)} (15 to 100 wanted: needs.mjs, offers.mjs)`);
      for (const p of sim.named) {
        const st = sim.s.people[p.id];
        if (!st || NEED_IDS.some((k) => !(st.needs[k] >= 0 && st.needs[k] <= 100))) problems.push(`crew sim: ${p.id}'s needs are out of range`);
        for (const m of st?.active ?? []) if (!MOODLETS[m]) problems.push(`crew sim: ${p.id} has moodlet "${m}", which needs.mjs does not have`);
        if (st?.doing && !OFFERS.has(st.doing.offer)) problems.push(`crew sim: ${p.id} is doing "${st.doing.offer}", not an offer`);
      }
      const aboard = sim.aboard;
      if (aboard !== counted + (D.people ?? []).filter((p) => !p.ship || p.ship === ship).length + 1) notes.push(`crew sim: ${aboard} aboard (counted ${counted}, named ${(D.people ?? []).length}, one hired)`);
      counts.crew = aboard;
    } catch (e) {
      problems.push(`crew sim: ${e.stack ?? e}`);
    }
  }

  // ---- the missions (content/missions/) ----
  // design/COMMAND.md phase 7, src/core/missions.mjs. The carrier's: the index lists exactly the files there and its
  // costs; each mission's things, objectives, events and burn name what the code knows and each other; nothing but the
  // yard she starts at is within 1.5 km of her; the first one (the opening) brings no raid; and each one is played
  // through headless, doing what it asks (`playThrough`), and must finish with nothing failed.
  if (ship === 'carrier' && L.drum) {
    if (!existsSync(path(`${MISSIONS}/index.json`))) problems.push(`${MISSIONS}/index.json is missing`);
    else {
      const MI = json(`${MISSIONS}/index.json`), ids = MI.order ?? [];
      const files = readdirSync(path(MISSIONS)).filter((f) => f.endsWith('.json') && f !== 'index.json').map((f) => f.slice(0, -5));
      for (const f of files) if (!ids.includes(f)) problems.push(`${MISSIONS}/${f}.json is not in its index.json`);
      const C = MI.costs ?? {};
      if (!(C.repair >= 0 && C.repairMin >= 0 && C.fighter > 0 && C.cutter > 0) || !C.ammo) problems.push(`${MISSIONS}/index.json: costs want repair, repairMin, ammo, fighter and cutter`);
      for (const k of ['torpedo', 'broadside', 'slug', 'pdc', 'flak', 'shell']) if (!(C.ammo?.[k] >= 0)) problems.push(`${MISSIONS}/index.json: costs.ammo.${k}`);
      let reached = 0;
      for (const [i, id] of ids.entries()) {
        const at = `${MISSIONS}/${id}.json`;
        if (!existsSync(path(at))) { problems.push(`${at} is missing (its index.json lists it)`); continue; }
        const M = json(at);
        if (M.id !== id) problems.push(`${at}: its id is "${M.id}"`);
        const bad = checkMission(M, at, ids);
        problems.push(...bad);
        if (bad.length) continue;
        // A prize (design/COMMAND.md phase 9) is a ship folder with a docking port and a `prize` entry.
        for (const T of M.things ?? []) if (T.kind === 'prize') {
          const dir = `ships/${T.ship}`;
          if (!existsSync(path(`${dir}/index.json`))) problems.push(`${at}: ${T.id}'s ship "${T.ship}" has no folder (${dir}/)`);
          else {
            const Lp = await loadLayout(path(dir), read);
            if (!Lp.dock || !Lp.prize) problems.push(`${at}: ${dir} wants a dock and a prize entry to be boarded`);
            if (Lp.stations && (Lp.stations.filter((x) => x.hostile).length < T.crew)) problems.push(`${at}: ${T.id} has crew ${T.crew}, but ${dir} has only ${Lp.stations.filter((x) => x.hostile).length} hostile stations`);
          }
        }
        for (const T of M.things ?? []) if (!T.dock && Math.hypot(...T.at) < 1500) problems.push(`${at}: ${T.id} is ${Math.round(Math.hypot(...T.at))} m from the carrier (1.5 km at least: she arrives there)`);
        if (i === 0 && (M.events ?? []).some((E) => E.do === 'raid')) problems.push(`${at}: the opening brings a raid (the first mission is the gentle one)`);
        const P = playThrough(M);
        problems.push(...P.problems);
        if (!P.problems.length) reached++;
        notes.push(`mission ${id}: played through in ${Math.round(P.t / 60)} min of mission time, ${P.got} resources${P.survivors ? `, ${P.survivors} rescued` : ''}`);
      }
      // Every mission is reached from the opening by its burns.
      const seen = new Set();
      for (let id = ids[0]; id && !seen.has(id) && existsSync(path(`${MISSIONS}/${id}.json`)); id = json(`${MISSIONS}/${id}.json`).burn?.to) seen.add(id);
      for (const id of ids) if (!seen.has(id)) problems.push(`${MISSIONS}: "${id}" is never reached from the opening's burns`);
      counts.missions = reached;
    }
  }

  // ---- the announcements ----
  let calls = new Map();
  if (!existsSync(path(`${CALLS}/index.json`))) problems.push(`${CALLS}/index.json is missing`);
  else {
    const listed = json(`${CALLS}/index.json`).calls;
    for (const id of listed) {
      if (!existsSync(path(`${CALLS}/${id}.json`))) problems.push(`${CALLS}/${id}.json is missing (its index.json lists it)`);
      else calls.set(id, json(`${CALLS}/${id}.json`));
    }
    for (const f of readdirSync(path(CALLS)).filter((f) => f.endsWith('.json') && f !== 'index.json')) if (!listed.includes(f.slice(0, -5))) problems.push(`${CALLS}/${f} is not in its index.json`);
    for (const [id, A] of calls) {
      const at = `${CALLS}/${id}.json`;
      if (A.id !== id) problems.push(`${at}: its id is "${A.id}"`);
      if (!Array.isArray(A.say) || !A.say.length) problems.push(`${at}: no say (its words, as a list of pieces)`);
      for (const [who, by] of Object.entries(A.to ?? {})) {
        if (!AUDIENCES.includes(who)) problems.push(`${at}: to "${who}" is not an audience (${AUDIENCES.join(', ')})`);
        if (!CHANNELS.includes(by)) problems.push(`${at}: to ${who} by "${by}" is not a channel (${CHANNELS.join(', ')})`);
      }
      if (!A.to || !Object.keys(A.to).length) problems.push(`${at}: to nobody`);
      if (!(A.priority >= 1 && A.priority <= 5)) problems.push(`${at}: priority ${A.priority} (1 to 5)`);
      for (const piece of A.say ?? []) for (const [, k] of piece.matchAll(/\{(\w+)\}/g)) if (!SHIP_SLOTS.includes(k) && !A.slots?.[k]) problems.push(`${at}: slot {${k}} is neither the ship's (${SHIP_SLOTS.join(', ')}) nor in slots`);
    }
    // Every call the code makes has a file, and every file is called.
    const made = new Set();
    const walkSrc = (d) => {
      for (const f of readdirSync(path(d), { withFileTypes: true })) {
        if (f.isDirectory()) walkSrc(`${d}/${f.name}`);
        else if (f.name.endsWith('.mjs')) for (const m of readFileSync(path(`${d}/${f.name}`), 'utf8').matchAll(/emit\('call', \{ id: (?:'([\w-]+)'|([^,}]+))/g)) {
          if (m[1]) made.add(m[1]);
          else for (const q of m[2].matchAll(/'([\w-]+)'/g)) made.add(q[1]); // id: a ? 'x' : 'y'
        }
      }
    };
    walkSrc('src');
    // Calls made by a name the code builds (damage-<kind>, an endRaid's id).
    for (const k of Object.keys(L.damage?.kinds ?? {})) made.add(`damage-${k}`);
    made.add('raider-off').add('splash');
    // The CIC's calls on a raid seen coming go through its own `say` (src/carrier/contacts.mjs).
    if (existsSync(path('src/carrier/contacts.mjs'))) for (const m of readFileSync(path('src/carrier/contacts.mjs'), 'utf8').matchAll(/this\.say\('([\w-]+)'/g)) made.add(m[1]);
    for (const id of made) if (!calls.has(id) && !/^damage-/.test(id)) problems.push(`the code makes the call "${id}", which has no ${CALLS}/${id}.json`);
    for (const k of Object.keys(L.damage?.kinds ?? {})) if (!calls.has(`damage-${k}`)) problems.push(`damage kind "${k}" has no call: ${CALLS}/damage-${k}.json`);
    for (const id of calls.keys()) if (!made.has(id)) notes.push(`${CALLS}/${id}.json: no code makes this call`);
    const warn = L.integrity?.condition?.warn;
    for (const id of ['condition-one', 'condition-one-hull']) if (warn != null && calls.get(id)?.slots?.warn && !calls.get(id).slots.warn.includes(String(warn))) problems.push(`${CALLS}/${id}.json: integrity.condition.warn is ${warn}, not one of its warn values`);
    for (const [net, list] of Object.entries(V?.nets ?? {})) for (const r of list) room(`voices.json nets.${net}`, r);
    counts.calls = calls.size;
  }

  // ---- the glossary ----
  const G = existsSync(path('content/glossary.json')) ? json('content/glossary.json') : null;
  const spoken = [];
  for (const st of K.steps ?? []) for (const k of ['say', 'start', 'fail']) if (st[k]) spoken.push([`career step (${st.do}) ${k}`, st[k]]);
  for (const st of K.steps ?? []) for (const [k, v] of Object.entries(st.adrift ?? {})) spoken.push([`career muster adrift.${k}`, v]);
  for (const k of ['say', 'closed', 'adrift']) if (K.stations?.[k]) spoken.push([`career.stations.${k}`, K.stations[k]]);
  for (const [k, v] of Object.entries(W.pipes ?? {})) spoken.push([`watches.pipes.${k}`, v]);
  for (const [id, A] of calls) for (const piece of A.say ?? []) for (const t of expand(piece, A.slots)) spoken.push([`${CALLS}/${id}.json`, t]);
  // The crew's talk out in the deep (src/carrier/deep.mjs): each speaker a person with a file, each line checked.
  const DEEP = 'content/deep/talk.json';
  if (existsSync(path(DEEP))) {
    const D = json(DEEP), seen = new Set(), WHEN = ['quiet', 'far', 'deep', 'home', 'debris', 'drive', 'drive-out', 'ghost', 'ghost-gone', 'ping', 'radio'];
    for (const e of D.lines ?? []) {
      if (seen.has(e.id)) problems.push(`${DEEP}: two entries are "${e.id}"`);
      seen.add(e.id);
      if (!WHEN.includes(e.when)) problems.push(`${DEEP} ${e.id}: when "${e.when}" is none of ${WHEN.join(', ')}`);
      for (const [who, t] of e.say ?? []) {
        if (!existsSync(path(`${PEOPLE}/${who}.json`))) problems.push(`${DEEP} ${e.id}: no ${PEOPLE}/${who}.json`);
        spoken.push([`${DEEP} ${e.id}`, t]);
      }
    }
  }
  if (G) {
    for (const [where, t] of spoken) for (const a of G.avoid ?? []) if (new RegExp(`\\b${a.not.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(t)) problems.push(`${where} says "${a.not}" (the glossary says "${a.say}"): ${t}`);
  } else problems.push('content/glossary.json is missing');

  // ---- people ----
  const callers = [...new Set([...calls.values()].map((a) => a.who))].filter((id) => !VS.speakers?.[id]);
  const ids = [...new Set([...peopleNamed(K, W), ...callers])];
  const people = new Map();
  for (const id of ids) {
    const f = `${PEOPLE}/${id}.json`;
    if (!existsSync(path(f))) { problems.push(`${f} is missing (the career, the routine or an announcement names ${id})`); continue; }
    const p = json(f);
    people.set(id, p);
    if (p.id !== id) problems.push(`${f}: its id is "${p.id}"`);
    if (typeof p.name !== 'string' || !p.name) problems.push(`${f}: no name`);
    if (!DEPTS.includes(p.dept)) problems.push(`${f}: dept "${p.dept}" is not a uniform (${DEPTS.join(', ')})`);
    if (!p.cast) problems.push(`${f}: no cast (the recorded voice: tools/voices.mjs)`);
  }
  const files = existsSync(path(PEOPLE)) ? readdirSync(path(PEOPLE)).filter((f) => f.endsWith('.json')) : [];
  for (const f of files) if (!ids.includes(f.slice(0, -5)) && !careerPeople.has(f.slice(0, -5))) notes.push(`${PEOPLE}/${f}: nobody aboard names this person`);
  counts.people = people.size;

  // ---- the cast ----
  const speakers = { ...Object.fromEntries([...people].map(([id, p]) => [id, p.cast]).filter(([, c]) => c)), ...(VS.speakers ?? {}) };
  if (V) for (const k of ['ship', 'ai']) if (!V.speakers?.[k]) problems.push(`${dir}/voices.json: no speakers.${k}`);
  for (const [id, S] of Object.entries(speakers)) for (const k of ['design', 'gender', 'language', 'style']) if (!S?.[k]) problems.push(`speaker ${id}: no ${k} in their cast`);
  for (const id of Object.keys(V?.speakers ?? {})) if (people.has(id)) problems.push(`${dir}/voices.json: ${id} is a person; their cast goes in ${PEOPLE}/${id}.json`);
  if (existsSync(path('assets/voice/index.json'))) {
    const lines = Object.keys(json('assets/voice/index.json').lines ?? {});
    const unknown = [...new Set(lines.map((k) => k.split('|')[0]).filter((s) => !speakers[s]))];
    // The archived first carrier's speakers keep their clips (tools/voices.mjs says both carriers' lines).
    const v1 = existsSync(path('archive/carrier-v1/carrier-v1.career.json')) ? new Set(json('archive/carrier-v1/carrier-v1.career.json').people.map((p) => p.id)) : new Set();
    // A ship with no career names no officers: the clips are another ship's people's (content/people/), not hers to check.
    const others = K.people ? new Set() : new Set(files.map((f) => f.slice(0, -5)));
    for (const s of unknown) if (!others.has(s)) (v1.has(s) ? notes : problems).push(`assets/voice/index.json has clips by "${s}", ${v1.has(s) ? "the archived first carrier's" : 'who is not a speaker'}`);
    counts.clips = lines.length;
    // What is said without a clip is shown, not heard.
    const have = new Set(lines);
    const want = callLines(calls, L).map((l) => `${l.speaker}|${l.text}`);
    const missing = [...new Set(want)].filter((k) => !have.has(k));
    if (missing.length) notes.push(`${missing.length} of the calls' ${new Set(want).size} pieces have no clip yet (shown as subtitles, not spoken): node tools/voices.mjs --list`);
  }
  return { problems, notes, counts };
}

// ---- run from the command line ----
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const quiet = process.argv.includes('--quiet');
  const ship = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'carrier';
  const { problems, notes, counts } = await check({ ship });
  if (!quiet) {
    console.log(`Checked ships/${ship}: ${counts.rooms} rooms, ${counts.berths ? `${counts.berths} berths, ` : ''}${counts.steps} career steps${counts.careers ? ` (and the player's career: ${counts.careerSteps} steps across ships)` : ''}, ${counts.people} people, ${counts.trades ? `${counts.trades} trades, ` : ''}${counts.life ? `${counts.life} rooms brought to life, ` : ''}${counts.bought ? `${counts.bought} rooms to buy, ` : ''}${counts.crew ? `a crew of ${counts.crew} (the sim run three days), ` : ''}${counts.missions ? `${counts.missions} missions played through, ` : ''}${counts.calls ?? 0} announcements, ${counts.clips ?? 0} recorded clips.`);
    for (const n of notes) console.log(`  note: ${n}`);
  }
  if (problems.length) {
    console.log(`${problems.length} problem${problems.length > 1 ? 's' : ''}:\n  ${problems.join('\n  ')}`);
    process.exitCode = 1;
  } else if (!quiet) console.log('No problems.');
}
