// The life prototype (public/life/): realistic flatmates with needs, moods, free will, a to-do list, what they do
// together (social.mjs), and (round 9) three places: home, the office they work at, and the park. You see one place at
// a time, the one the Sim you look after is in: when they go to work, you go with them.
//   ?person=0…11 (who moves in; default 0)  ?flatmate=0…11 | none (default: anyone else, at random)  ?speed=0…3
//   ?needs=hunger:10,energy:80 (start values; ?needs2= for the flatmate)  ?freewill=0  ?start=07:30 (the clock)
//   ?seed=1 (free will's dice, for tests)  ?year=CE2 (the school year the work questions are pitched at)
//   ?colleagues=2,3,4,5 (who works at the office; default four others, at random) | none
//   ?traits=lazy,joker,neat (round 16: the first Sim's traits; ?traits2= the flatmate's; a test's URL has none otherwise)
//   ?goal=family|career|dreamHouse|popular|chef (round 16, phase 2: the first Sim's dream; ?goal2= the flatmate's;
//   ?goals=1 rolls them; a test's URL has no dreams, wants or happy points otherwise)
//   ?story=savings|friend|sweetheart|broke|inherit (round 16: how the life begins, starts.mjs; a test's URL: as before)
//   ?town=N (round 16: the town's seed; a test's URL has the classic Sunny Lane, 0, and a new game a town of its own)
//   ?calendar=1 (round 16, phase 6: the seasons, birthdays, the town's events and weekends on a test URL)
//   ?season=spring|summer|autumn|winter (today its first day) or ?date=1…28 (today that day of the year): the calendar on too
//   ?birthday=today|1…28 (with the calendar on: the first Sim's birthday)
// Round 10: a plain /life/ starts with "carry on, or a new game?" (a save in this browser) or the create-a-Sim screen,
// and saves as it goes. A test's URL (?seed=, ?person= or ?flatmate=) starts straight in as before and saves nothing;
// ?menu adds the start back (and saving) to a test's URL; ?save=1 saves without it.
// Round 12: two Sims in love who live together can have a baby (baby.mjs): a cot in the flat, a name on a card.
// Round 14 (town.mjs): the town — the colleagues and two neighbours live in houses you can go round to (parties most
// evenings, invited or not), houses for sale to look round and buy, an extension to build; everything in your home can
// be moved, sold or put away in the boxes, and the shop has a lot more in it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeSky, tick as tickDressing, daylight, partyDecor, weatherLook, greySky, snowman, seasonLook, eventDecor, splashLook, sownFlowers, boardNotes, streetTraffic, ROAD, leafHeap } from '../dressing.mjs';
import { CAR_COLOURS, carBox, longOf } from '../cars.mjs';
import { CANDIDATES, loadTemplate } from '../characters.mjs';
import { buildPlace, STATIONS, MADE, measure, ghost, placementOf, houseFurniture, stallModel, wetPuddles, PUDDLE_TIME, TWINKLE, WIND } from '../world.mjs';
import { winterWear } from './winter.mjs';
import { Sim } from '../sim.mjs';
import { Life, SPEEDS, SKILL_LEVELS, skillLevel } from './life.mjs';
import { NEEDS, MOODLETS, EMOTIONS } from './needs.mjs';
import { OFFERS, offersFor, offerById } from './actions.mjs';
import { INTERACTIONS, interactionById, bondOf, peekBond, lockOf, friendshipLevel, romanceLevel, allBonds, setBonds, spouseOf } from './social.mjs';
import { CAREERS, START_MONEY, TASK, weekday, levelOfJob, nextLevel, careerOf, workPlaceOf, stationsOf } from './work.mjs';
import { YEARS, DEFAULT_YEAR, ask, record, topicsFor } from './school/school.mjs';
import { t } from './strings.mjs';
import { Props } from './props.mjs';
import { people } from './looks.mjs';
import { createSim, lookControls } from './create.mjs';
import { readSave, writeSave, clearSave, lifeState, restoreLife } from './save.mjs';
import { ownedGarments, garmentsOf, closetOf, costOf } from './clothes.mjs';
import { SHOP, SHOP_KINDS, shopItem, CAMP_BED, COT, PET_BED, sellPrice, LOVELY, kindOf, FLAT_FURNITURE, clearDoorway, CARS, CAR, carById } from './shop.mjs';
import { SIZES, EXTENSION, HOUSES, houseById, FLAT_LOOK, COLLEAGUE_HOUSES, NEIGHBOURS, awake, PARTY, INVITED, partyHouse, partyNow, GUEST, HOME_PARTY, STREET_SIZE, streetLayout, TOWN, makeTown, rollTown, townDice } from './town.mjs';
import { blankLook } from './looks.mjs';
import { makeProp, wear } from './props.mjs';
import { Baby, BABY_NEEDS, BABY_NAMES, BLANKETS, MAX_BABIES } from './baby.mjs';
import { CHILDCARE, NURSERY_CARED, careNow, careCost, nurseryOpen } from './childcare.mjs';
import { STARTS, startById, surprise } from './starts.mjs';
import { TRAITS, TRAIT_IDS, PERKS, rollTraits, cleanTraits, fits } from './traits.mjs';
import { REWARDS, rewardById, cantBuy, rewardsOn } from './rewards.mjs';
import { rollLikes, cleanLikes, GIFT, COLOUR_HEX } from './likes.mjs';
import { GOALS, goalById, openGoals, rollGoal, stepsDone, STEP_POINTS, GOAL_POINTS } from './goals.mjs';
import { WANTS, WANT_SLOTS, WANT_LASTS, rollWant, wantById } from './wants.mjs';
import { DECK, EVENTS, POWER_CUT, eventById, pickEvent, pickWho, outcomeOf } from './events.mjs';
import { WEATHER, rollWeather } from './weather.mjs';
import { Pet, PETS, PET_KINDS, PET_NEEDS, MAX_PETS, ADOPT_FEE, WALK, addPets } from './pets.mjs';
import { SKILLS, SKILL_IDS, addSkills, levelsOf, FIXING, EARNING, ODD_JOB, freshSide, earnWhy } from './skills.mjs';
import { TOWNLIFE, dayOfTown, startTown, priceFor, REACH, pickReach, sociable, DRAWN, getOn } from './townlife.mjs';
import { NOTE, NOTES, NOTE_KINDS, partyAt as notePartyAt, townNoteById, pickAnswer, pickTownNote } from './notes.mjs';
import { makeMenus, makeFace, LOW } from './menus.mjs';
import { makeOutside, LITTLE_OFFERS } from './outside.mjs';
import { makeDriving, mindCars, TOWN_OFFERS, GO_TOWN } from './driving.mjs';
import { mindPeople } from './crowd.mjs';
import { trot, heelOf, makeWay } from './paws.mjs';
import { makeScenes, freshStreet } from './scenes.mjs';
import { makeShopping, addOffers, SHOP_OFFERS, SEEDS } from './shopping.mjs';
import { christmasOn, christmasYear, pastEve, PRESENTS, LOVED, presentById, PET_PRESENT, bonusFor, MORNING, GARDEN, woolFor } from './christmas.mjs';
import { CALENDAR, SEASONS, SEASON_IDS, seasonById, YEAR_DAYS, dateOf, yearDayOf, rollStart, startFor, rollBirthday, BIRTHDAY, PRESENT_KINDS, TOWN_EVENTS, TOWN_EVENT, PRIZES, contestPlace, townEventOn, eventOpen, WEEKEND, isWeekend } from './calendar.mjs';

const params = new URLSearchParams(location.search);
// Christmas mode (christmas.mjs): 1 December to 6 January by this computer's clock, or `?christmas=1|0`.
const xmas = christmasOn(new Date(), params.get('christmas'));
const xmasYear = christmasYear(new Date());
const $ = (id) => document.getElementById(id);
for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
for (const el of document.querySelectorAll('[data-title]')) (el.title = t(el.dataset.title)), el.setAttribute('aria-label', el.title);
$('hint').textContent = t('ui.hint');
$('loading').textContent = t('ui.loading');

// A seeded random for tests (?seed=), Math.random otherwise.
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};
const random = params.has('seed') ? seeded(Number(params.get('seed'))) : Math.random;

// ---- the scene ----
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
$('view').appendChild(renderer.domElement);
const scene = new THREE.Scene();
// Round 11 (polish): a soft room light for the shiny things to reflect (ceramic, metal, glossy tiles: `shine` below,
// once the places are built; on every surface it was half the frame in software, and the tablet pays per pixel too),
// a sky that follows the clock, and a haze its colour so the ground fades into it instead of ending at an edge.
const pmrem = new THREE.PMREMGenerator(renderer);
const roomLight = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();
const shiny = [];
const skyDome = makeSky();
scene.add(skyDome.mesh);
scene.fog = new THREE.Fog(0xcfe2ee, 24, 60);
const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 200);
skyDome.update(12, camera);
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { minPolarAngle: 0.45, maxPolarAngle: 1.15, minDistance: 4, enableDamping: true, screenSpacePanning: false });
const sky = new THREE.HemisphereLight(0xe6eeff, 0x8a7458, 1.4);
const sun = new THREE.DirectionalLight(0xfff2dd, 2.2);
const lamp = new THREE.PointLight(0xffd9a0, 0, 9, 1.4);
lamp.position.set(-0.5, 2.3, 0.3);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 2.5; // soft edges (PCF)
scene.add(sky, sun, sun.target, lamp);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---- the places ----
// All three sit at the world's origin; only the one you are looking at is shown (and only the Sims in it).
const labels = Object.fromEntries(STATIONS.map((s) => [s.id, t(`station.${s.id}`)]));
// Round 14: the flat is built empty (its door only) and furnished by the page from the household's furniture (below),
// so anything in it can be moved, sold or put away. `home` is whichever home the household has now: the flat, the flat
// with an extension, or a house they bought (`rehome`). The town's houses are built the first time someone goes.
// Round 15: and Sunny Lane, the street the houses stand on (world.mjs lifeStreet). Round 16: built once the start is
// chosen, because the street is the town's (town.mjs makeTown: a new game's own, or the saved one).
const [flat, office, park] = await Promise.all([buildPlace('lifeHome', { empty: true }), buildPlace('lifeOffice', { labels }), buildPlace('lifePark')]);
let street = null;
let home = flat;
home.house = 'flat';
const places = { home, office, park };
// Round 16, phase 5.3: a career's own place (work.mjs `place`: the café), built the first time someone has that job
// (taking it, a save with it, or the morning they go), as a town house is.
// Round 21: shopping.mjs and what goes on outside, made once everything they use is (near the loop).
let shopping = null, outside = null, scenes = null, driving = null;
const CAREER_PLACES = { cafe: 'lifeCafe', vet: 'lifeVet', bakery: 'lifeBakery' };
const careerLabels = (career) => Object.fromEntries(STATIONS.map((s) => [s.id, stationName(career, s.id)]));
const workBuilding = new Map();
function careerPlace(id) {
  if (places[id]) return Promise.resolve(places[id]);
  if (!CAREER_PLACES[id]) return Promise.resolve(null);
  if (!workBuilding.has(id))
    workBuilding.set(id, (async () => {
      // The stations' names are the career's that works there (the bakery's are the baker's).
      const career = Object.keys(CAREERS).find((k) => (CAREERS[k].place ?? 'office') === id) ?? id;
      const p = await buildPlace(CAREER_PLACES[id], { labels: careerLabels(career) });
      shine(p);
      scene.add(p.group);
      p.group.visible = view === p;
      p.work = id;
      places[id] = p;
      workBuilding.delete(id);
      return p;
    })());
  return workBuilding.get(id);
}
// A station's name: the career's own (the café's till), or the office's.
function stationName(career, id) {
  const key = `station.${career}.${id}`;
  return career && career !== 'office' && t(key) !== key ? t(key) : t(`station.${id}`);
}
const stationJob = (career, id) => (career && career !== 'office' && t(`station.${career}.${id}.job`) !== `station.${career}.${id}.job` ? t(`station.${career}.${id}.job`) : t(`station.${id}.job`));
const workOf = (l) => (l.job ? places[workPlaceOf(l.job)] ?? office : office);
// The days a career works, in words ("Monday to Friday").
const daysWords = (career) => (t(`job.${career}.days`) !== `job.${career}.days` ? t(`job.${career}.days`) : t('ui.job.weekdays'));
// The shiny things take the room light; matte ones (walls, floors, cloth, wood) don't need it.
function shine(p) {
  p.group.traverse((o) => {
    for (const m of o.material ? [o.material].flat() : [])
      if (m.isMeshStandardMaterial && !m.envMap && (m.metalness > 0.3 || m.roughness < 0.3) && !shiny.includes(m)) (m.envMap = roomLight), shiny.push(m);
  });
}
for (const p of [home, office, park]) shine(p);
const allPlaces = () => [...new Set(Object.values(places))];
const nameOf = (p) => Object.keys(places).find((k) => places[k] === p);
for (const p of [home, office, park]) scene.add(p.group);
const place = home; // the flat as it was at the start (round 8's name, kept for the checks)
let view = null;
// `centre`: where to look (the Sim you look after, when the view goes with them); the camera keeps the place's angle.
function setView(p, centre = null) {
  if (view === p) return;
  view = p;
  for (const q of allPlaces()) q.group.visible = q === p;
  controls.target.set(...p.view.target);
  camera.position.set(...p.view.camera);
  // The flat is seen whole; anywhere bigger (round 14: a house too), the camera starts on the one you look after.
  if (centre && p.bounds.w > 8) {
    const shift = centre.clone().setY(p.view.target[1]).sub(controls.target);
    controls.target.add(shift);
    camera.position.add(shift);
  }
  controls.maxDistance = p.view.max;
  controls.update();
  Object.assign(sun.shadow.camera, { left: -p.shadow, right: p.shadow, top: p.shadow, bottom: -p.shadow, near: 1, far: 40 + p.shadow * 2 });
  sun.shadow.camera.updateProjectionMatrix();
  if (p.view.fog) [scene.fog.near, scene.fog.far] = p.view.fog;
  $('menu').hidden = true;
}
setView(home);

// ---- the Sims ----
// People 0–5 are women, 6–11 men. The flatmate is anyone else, new on every load (the brief, 10-29: "a random character on
// page load for now"); ?flatmate= picks one (the checks: 7, Hugo), ?flatmate=none lives alone, the single-Sim control.
// Math.random, never the seeded dice: drawing from those would move the first Sim's seeded choices.
const hhmm = (m) => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
const NAMES = ['Ada', 'Bea', 'Cleo', 'Dora', 'Eva', 'Flo', 'Gus', 'Hugo', 'Ivan', 'Jules', 'Kofi', 'Leo'];
const quick = ['seed', 'person', 'flatmate'].some((k) => params.has(k)) && !params.has('menu');
const saving = !quick || params.has('save');
// Round 16, phase 2: dreams, wishes and happy points (goals.mjs, wants.mjs). Off on a test's URL unless asked for.
const aimsOn = !quick || params.has('goal') || params.has('goals');
// Round 16, phase 5: skills from objects (skills.mjs), not on a test URL unless `?skills=1`: the skill gains of the
// things already in the game, the new things to do and to buy. Off, seeded free will chooses as it did.
const skillsOn = !quick || params.has('skills');
if (skillsOn) addPets(OFFERS);
if (skillsOn) addSkills(OFFERS, INTERACTIONS);
// Round 16, phase 3: things happen (events.mjs), not on a test URL unless `?events=1` (or `?event=<id>`: that one, at
// once). The deck's state: when it is next looked at, what came up when, today's count, a party you were asked to.
const eventsOn = !quick || params.has('events') || params.has('event');
let forcedEvent = params.get('event');
let neighboursIn = false;
const template = await loadTemplate(CANDIDATES.find((c) => c.id === 'rocketbox'), { renderer, scene, camera });
// Every Sim is a clone of their person; the person's own body stays aside to lend its hair and clothes (looks.mjs).
const folk = people(template);
// Christmas mode: winter clothes (winter.mjs) are made from the body as it is dressed, so a change of clothes takes
// them off first (and puts back any hair they trimmed) and `winterTick` makes them again for the new look.
// Declared up here because the make-your-Sim screen (before anyone lives here) dresses a body through `redress` too.
const everyone = []; // everyone with a body: the household, then the colleagues, neighbours and newcomers
const redressBody = folk.redress;
folk.redress = async (body, look) => {
  const l = everyone.find((x) => x.sim?.body === body);
  if (l) (l.redressing = (l.redressing ?? 0) + 1), l.winter?.dispose(), (l.winter = null);
  try {
    return await redressBody(body, look);
  } finally {
    if (l) l.redressing--;
  }
};

// ---- the start (round 10): carry on, or a new game made on the create-a-Sim screen ----
const YEAR_STORED = (() => {
  try {
    return localStorage.getItem('lifesim.year');
  } catch {
    return null;
  }
})();
// Round 16, phase 6: the calendar (calendar.mjs; its date is set once the clock is, below). Before the start screen: the dreams it offers ask (`openGoals`).
const seasonForced = SEASON_IDS.includes(params.get('season')) ? params.get('season') : null;
const dateForced = params.has('date') ? Math.max(1, Math.min(YEAR_DAYS, Number(params.get('date')) || 1)) - 1 : null;
const calendarOn = !quick || params.has('calendar') || !!seasonForced || dateForced != null;
let start = null;
if (!quick) start = await startScreen(readSave());
const saved = start?.kind === 'continue' ? start.save : null;
const calendar = { start: null, told: null, day: null, outing: null, cake: {}, events: {}, ...(saved?.calendar ?? {}) };
// Round 16, phase 3.4: the day's weather ({ day, id }: weather.mjs), rolled each morning; a test URL has sunshine unless
// `?weather=rain|snow|sun` (which keeps it so).
const weatherForced = WEATHER[params.get('weather')] ? params.get('weather') : null;
// Round 16, phase 6.1: and with the calendar on, the season's weather.
const weatherOn = !quick || !!weatherForced || calendarOn;
let weather = saved?.weather ?? null;
// The event deck's state (round 16, phase 3; `eventsOn` above).
const deck = { next: null, last: null, seen: {}, day: null, today: 0, party: null, ...(saved?.deck ?? {}) };
// Round 18 (v9): the notice board's notes (notes.mjs): the household's (`mine`), the town's (`town`), the next note's
// number, the lost cat being looked for (`seek`), the day the town last pinned one, and when the town next looks.
const board = { mine: [], town: [], next: 1, seek: null, townDay: null, at: 0, ...(saved?.notes ?? {}) };
// Christmas mode (christmas.mjs): this Christmas's own (`year`): who has had their bonus (by name), whether Christmas
// morning's presents came, whether the household bought a tree for the garden, whether the welcome was said. A save
// from another Christmas starts it afresh; a save from before keeps none (an optional field: still v10).
const xmasState = { year: xmasYear, bonus: {}, morning: false, garden: false, told: false, ...(saved?.christmas?.year === xmasYear ? saved.christmas : {}) };
// Round 16, phase 4: the town lives without you (townlife.mjs), not on a test URL unless `?townlife=1`. Its state: the
// last day played out, the day someone last moved in (and when each newcomer did), the town's babies, the notice
// board's news (and how many are new to the household), whether its bonds have been started.
const townLifeOn = !quick || params.has('townlife');
const townLife = { day: null, lastNew: null, arrived: {}, babies: [], news: [], unread: 0, started: false, ...(saved?.town?.life ?? {}) };
const person = start?.kind === 'new' ? start.who : saved ? saved.lives[0].who : Number(params.get('person') ?? 0);
// Not in a saved game: everyone is who they were.
// Round 16: how this life begins (starts.mjs): chosen after making the Sim, or ?story= on a test's URL.
const story = saved ? null : startById(start?.story ?? params.get('story'));
const mate = saved ? null : params.get('flatmate') === 'none' ? null : params.has('flatmate') ? Number(params.get('flatmate')) : story && !story.mate ? null : (person + 1 + Math.floor(Math.random() * 11)) % 12;
// Round 16, phase 2: and what do they dream of? (goals.mjs) One card each, and "surprise me".
function goalCard(name) {
  return new Promise((resolve) => {
    $('card').innerHTML = `<h2>${t('goal.title', { name })}</h2><p class="intro">${t('goal.intro')}</p>${goalRows(openGoals([], skillsOn, calendarOn))}
      <div class="actions"><button class="go" id="goal-surprise">🎲 ${t('start.surprise')}</button></div>`;
    $('card').hidden = $('card-back').hidden = false;
    const done = (id) => (($('card').hidden = $('card-back').hidden = true), resolve(id));
    for (const b of $('card').querySelectorAll('[data-goal]')) b.onclick = () => done(b.dataset.goal);
    $('goal-surprise').onclick = () => done(rollGoal([], Math.random, skillsOn, calendarOn));
  });
}
// (A function, not a const: the start screen asks before this line has run.)
function goalRows(list) {
  return list.map((g) => `<div class="offer"><div class="big">${g.icon}</div><div><b>${t(`goal.${g.id}`)}</b><div>${t(`goal.${g.id}.does`)}</div></div><button class="go" data-goal="${g.id}">${t('start.pick')}</button></div>`).join('');
}
// How does it begin? The game's starts, one card each, and "surprise me".
function storyCard() {
  return new Promise((resolve) => {
    const row = (s) => `<div class="offer"><div class="big">${s.icon}</div><div><b>${t(`start.${s.id}`)}</b><div>${t(`start.${s.id}.does`, { coins: s.money })}</div></div><button class="go" data-story="${s.id}">${t('start.pick')}</button></div>`;
    $('card').innerHTML = `<h2>${t('start.title')}</h2><p class="intro">${t('start.intro')}</p>${STARTS.map(row).join('')}
      <div class="actions"><button class="go" id="story-surprise">🎲 ${t('start.surprise')}</button></div>`;
    $('card').hidden = $('card-back').hidden = false;
    const done = (s) => (($('card').hidden = $('card-back').hidden = true), resolve(s));
    for (const b of $('card').querySelectorAll('[data-story]')) b.onclick = () => done(startById(b.dataset.story));
    $('story-surprise').onclick = () => done(surprise());
  });
}
// ---- the town (round 16, town.mjs makeTown) ----
// A saved game: its town (a save from before round 16: the classic Sunny Lane, which it was). A new game: a new town,
// rolled here. A test's URL: the classic town, or ?town=N.
const townSeed = saved ? Number(saved.town?.seed ?? 0) : params.has('town') ? Number(params.get('town')) : quick ? 0 : rollTown();
makeTown(townSeed);
// Round 16, phase 4: and the town as it has changed since (townlife.mjs): which houses are lived in, which for sale.
for (const s of saved?.town?.houses ?? []) {
  const h = houseById(s.id);
  if (!h || !['lived', 'sale'].includes(s.kind)) continue;
  h.kind = s.kind;
  if (s.kind === 'sale') Object.assign(h, { price: Number(s.price) || priceFor(h.size, Math.random), name: Number(s.name) || 0 });
  else delete h.price;
}
// Where someone lives, as saved (townlife.mjs moves people), or where they were put at the start.
const homeOf = (who, start) => (houseById(saved?.town?.homes?.[who]) ? saved.town.homes[who] : start);
const streetName = () => t(`town.street.${TOWN.street}`);
const houseName = (h) => (h ? t(`house.name.${h.name}`) : '');
street = places.street = await buildPlace('lifeStreet', { ...STREET_SIZE, fronts: streetLayout(), name: streetName() });
shine(street);
scene.add(street.group);
street.group.visible = view === street;

// Carry on (a save in this browser), or a new game. With no save, straight to making a Sim.
async function startScreen(save) {
  renderer.render(scene, camera);
  if (save) {
    const names = save.lives.map((l) => l.name).join(', ');
    const when = `${t('ui.day', { day: Math.floor(save.minutes / 1440) + 1, weekday: t(`day.${Math.floor(save.minutes / 1440) % 7}`) })} · ${hhmm(save.minutes)}`;
    const choice = await new Promise((resolve) => {
      $('card').innerHTML = `<h2>${t('ui.start.title')}</h2>
        <div class="offer"><div class="big">🏠</div><div><b>${t('ui.start.carryOn', { names })}</b><div>${when} · ${t('ui.coins', { n: save.money })}</div></div><button class="go" id="start-continue">${t('ui.start.continue')}</button></div>
        <div class="offer"><div class="big">✨</div><div><b>${t('ui.start.new')}</b><div>${t('ui.start.newHint')}</div></div><button id="start-new">${t('ui.start.newButton')}</button></div>`;
      $('card').hidden = $('card-back').hidden = false;
      $('start-continue').onclick = () => resolve('continue');
      $('start-new').onclick = () => {
        $('card').innerHTML = `<h2>${t('ui.start.sure')}</h2><p class="intro">${t('ui.start.sureText', { names })}</p>
          <div class="actions"><button id="start-back">${t('ui.start.back')}</button><button class="go" id="start-yes">${t('ui.start.yes')}</button></div>`;
        $('start-back').onclick = () => resolve(startScreen(save));
        $('start-yes').onclick = () => resolve('new');
      };
    });
    if (typeof choice === 'object') return choice;
    $('card').hidden = $('card-back').hidden = true;
    if (choice === 'continue') return { kind: 'continue', save };
  }
  $('loading').textContent = '';
  for (const p of allPlaces()) p.group.visible = false;
  sun.position.set(3, 6, 5);
  sun.target.position.set(0, 0, 0);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -1, near: 1, far: 20 });
  sun.shadow.camera.updateProjectionMatrix();
  const yearNow = [params.get('year'), YEAR_STORED, DEFAULT_YEAR].find((y) => YEARS.includes(y));
  // Its own light backdrop and stand: no sky or haze there (round 11).
  const haze = scene.fog;
  scene.fog = null;
  skyDome.mesh.visible = false;
  const made = await createSim({ renderer, scene, camera, controls, folk, t, names: NAMES, years: YEARS, year: yearNow, person: Number(params.get('person') ?? Math.floor(Math.random() * 12)) });
  scene.fog = haze;
  skyDome.mesh.visible = true;
  const story = await storyCard();
  const goal = await goalCard(made.name);
  view = null;
  setView(home);
  return { kind: 'new', ...made, story: story.id, goal };
}

// A bubble a Sim, a column to click them by, and their place in the game. `body`: one already made (the create-a-Sim
// screen's); otherwise their person, dressed in `look`.
const proxyGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.75, 8).translate(0, 0.875, 0);
const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
const lives = []; // who lives here (the household)
// ---- the household's home (round 14): which one, and how big. The flat ('flat', size 0) to begin with; a house in the
// town once bought (`paid`: what it cost, and its extensions: what it sells for when they move on). ----
let homeState = { id: saved?.home?.id ?? 'flat', size: saved?.home?.size ?? 0, paid: saved?.home?.paid ?? 0 };
// Round 16: an inherited house (starts.mjs 'inherit'): the biggest one for sale is theirs, and sells for its price.
if (story?.home === 'inherit') {
  const h = HOUSES.filter((x) => x.kind === 'sale').sort((a, b) => b.size - a.size || b.price - a.price)[0];
  homeState = { id: h.id, size: h.size, paid: h.price };
}
// A house, empty but for its door, for the household to furnish: the flat as it was made, or any size (town.mjs SIZES).
async function buildHomePlace(st) {
  const p = st.id === 'flat' && !st.size ? await buildPlace('lifeHome', { empty: true }) : await buildPlace('lifeHouse', { ...SIZES[st.size], look: st.id === 'flat' ? FLAT_LOOK : houseById(st.id).look });
  p.house = st.id;
  shine(p);
  scene.add(p.group);
  return p;
}
if (homeState.id !== 'flat' || homeState.size) {
  const p = await buildHomePlace(homeState);
  scene.remove(flat.group);
  home = places.home = p;
  view = null;
  setView(home);
}
// The money is the household's: whoever earns it, anyone can spend it.
// `childcare` (round 13): who looks after the babies while everyone is out, 'nanny' or 'nursery' (null: ask).
const household = { money: saved?.money ?? story?.money ?? START_MONEY, childcare: saved?.childcare ?? null, bread: saved?.bread ?? 0 };
// Round 16, phase 5.2: the side earnings (skills.mjs): paintings not yet sold, the vegetables, today's odd job.
household.side = skillsOn ? { ...freshSide(), ...(saved?.side ?? {}) } : null;
// Round 18 (v10): the household's car ({ kind, colour, drive, paid: the week petrol was last paid }), or none.
// Round 21: seeds bought and not yet sown ({ kind: how many }), and what grows in the garden's beds ({ bed, kind, day }).
household.seeds = Object.fromEntries(SEEDS.map((e) => [e.id, Math.max(0, Number(saved?.seeds?.[e.id]) || 0)]));
household.wish = saved?.wish?.id ? { ...saved.wish } : null;
household.beds = Array.isArray(saved?.beds) ? saved.beds.filter((b) => SEEDS.some((e) => e.id === b?.kind)).map((b) => ({ bed: Number(b.bed) || 0, kind: b.kind, day: Number(b.day) || 0 })) : [];
// Round 21: someone in the street needs a hand (scenes.mjs): the last ones, who was helped, the bakery after its fire.
household.street = { ...freshStreet(), ...(saved?.street ?? {}) };
household.car = saved?.car && ['hatch', 'estate', 'camper', 'convertible'].includes(saved.car.kind) ? { ...saved.car } : null;
async function makeSim(who, at, i, { name = null, look = null, body = null, ...opts } = {}) {
  const sim = new Sim(body ?? (await folk.body(who, look)), at);
  scene.add(sim.group);
  if (sim.blob) scene.add(sim.blob);
  // Each Sim their own dice: the others' fidgets don't move the first Sim's seeded choices (the round 6 checks).
  const dice = i && params.has('seed') ? seeded(Number(params.get('seed')) + 1000 * i) : i ? Math.random : random;
  const life = new Life(sim, at, { name: name || NAMES[who] || `Sim ${i + 1}`, random: dice, ...opts });
  life.who = who;
  life.look = look;
  // A click on a Sim lands on this (an invisible column the size of a person): the body is skinned, so its triangles
  // are not where the raycaster would look for them.
  const proxy = new THREE.Mesh(proxyGeo, proxyMat);
  proxy.userData.life = life;
  life.proxy = proxy;
  sim.group.add(proxy);
  life.places = places;
  life.everyone = everyone;
  life.clock = () => minutes;
  life.onMoveIn = moveIn;
  life.onBaby = haveBaby;
  life.onDressUp = dressUp;
  life.mayLeave = mayLeave;
  life.via = via;
  // Round 18: home by car (`parking`).
  life.parking = parking;
  life.partnerOf = (other) => partners(life, other);
  life.onArrive = arrived;
  life.onDid = wished;
  life.onPay = christmasBonus;
  life.offerOk = (offer) => inWeather(offer) && !offerWhy(life, offer) && (!offer.bread || household.bread > 0);
  // Round 16, phase 6: the season's and the weekend's leanings, and a weekend lie-in (calendar.mjs).
  if (calendarOn) (life.lean = (id, hour) => leanOf(life, id, hour)), (life.lieIn = () => lieInNow(life));
  life.onDone = (l, o, item) => (shopping?.done(l, o, item), outside?.done(l, o, item), driving?.done(l, o, item));
  life.needPlace = (id) => careerPlace(id);
  life.raining = () => weatherNow() === 'rain' && (life.place === places.park || life.place === places.street || (!!places.town && life.place === places.town) || (!!places.shops && life.place === places.shops && !shopping?.shopOf(life))); // round 20: they run in the rain
  life.titleOf = (p) => titleOf(p);
  everyone.push(life);
  return life;
}
// Who moves in: the Sim you made (or person 0 in a test) and a flatmate at random (the brief, 10-29: "a random character
// on page load for now"; ?flatmate= picks one, ?flatmate=none lives alone, the single-Sim control), or the saved
// household. Math.random picks the flatmate, never the seeded dice: drawing from those would move the first Sim's
// seeded choices.
const members = saved
  ? saved.lives.map((s) => ({ who: s.who, name: s.name, look: s.look, s }))
  : [{ who: person, name: start?.name, look: start?.look ?? null, body: start?.body ?? null, year: start?.year, traits: start?.traits }, ...(mate != null ? [{ who: mate }] : [])];
for (const [i, m] of members.entries()) {
  const life = await makeSim(m.who, home, i, { household, name: m.name, look: m.look, body: m.body });
  // The flatmate starts on the rug (the second start spot is behind the TV in this flat).
  life.sim.position.copy(home.freeSpot(i === 0 ? 0 : i === 1 ? 2 : i + 1));
  const startNeeds = params.get(i ? 'needs2' : 'needs');
  if (startNeeds) for (const kv of startNeeds.split(',')) life.needs[kv.split(':')[0]] = Number(kv.split(':')[1]);
  if (m.s) restoreLife(life, m.s, saved.minutes);
  // Round 16, phase 5.3: a saved job somewhere else than the office (the café): that place built now, ready for the day.
  if (life.job && CAREERS[life.job.career] && workPlaceOf(life.job) !== 'office') await careerPlace(workPlaceOf(life.job));
  if (m.year) life.year = m.year;
  // Round 16 (traits.mjs): who they are. A new game: the ones chosen on the make-your-Sim screen (or rolled), and any
  // three for the flatmate. A test's URL: none unless ?traits= (so a seeded test's free will chooses as it did).
  // And (likes.mjs) their favourites; none on a test's URL, for the same reason.
  if (!m.s) life.likes = quick ? null : rollLikes(Math.random, skillsOn);
  // A save from before round 16 (v1, v2): three traits and favourites for each of them now (save.mjs).
  if (m.s && !cleanTraits(life.traits).length) life.traits = rollTraits();
  if (m.s && !cleanLikes(life.likes)) life.likes = rollLikes(Math.random, skillsOn);
  // Round 16, phase 2: their dream (chosen on the start screen, or rolled; the flatmate's rolled). `quiet`: steps that
  // are already true when it begins are ticked off without points (a Team member's first career steps).
  if (!m.s && aimsOn) {
    const asked = i === 0 ? start?.goal ?? params.get('goal') : params.get('goal2');
    const id = goalById(asked) && !goalById(asked).later && (skillsOn || !goalById(asked).skills) && (calendarOn || !goalById(asked).calendar) ? asked : rollGoal([], Math.random, skillsOn, calendarOn);
    life.goal = id ? { id, step: 0, quiet: true } : null;
  }
  if (!m.s) life.traits = params.has(i ? 'traits2' : 'traits') ? cleanTraits(params.get(i ? 'traits2' : 'traits').split(',')) : quick ? [] : rollTraits(Math.random, cleanTraits(m.traits));
  life.freeWill = params.get('freewill') !== '0';
  lives.push(life);
}
if (saved) setBonds(saved.bonds);
// Round 16: how the household get on at the start, and a job from day one (starts.mjs).
if (story?.bond && lives[1]) Object.assign(bondOf(lives[0], lives[1]), story.bond);
if (story?.job) {
  // Round 19: 'any' is any career open in this game (the broke start's job offer), and its place built ready.
  const open = Object.entries(CAREERS).filter(([, c]) => !c.skills || skillsOn).map(([id]) => id);
  const career = story.job.career === 'any' ? open[Math.floor(Math.random() * open.length)] : story.job.career;
  lives[0].job = { ...story.job, career, performance: 0, lastDay: -1 };
  if (workPlaceOf(lives[0].job) !== 'office') await careerPlace(workPlaceOf(lives[0].job));
}
// What stands in the household's home, in order: saved, and put back. Round 14: all of it, the flat's own things too
// (shop.mjs FLAT_FURNITURE, `base`: they came with the flat, and make it no lovelier), so anything can be moved, sold
// or put in the boxes. `extras` (round 10's name, the checks'): what was added, bought or a cot or a camp bed.
// `storage`: the boxes, things put away to put out again (shop.mjs ids).
const furniture = [];
const extras = () => furniture.filter((e) => !e.base);
const storage = Array.isArray(saved?.storage) ? saved.storage.filter((id) => kindOf(id)) : [];
// The flat's own things among them (ids, once each): put out again, they are still the flat's own (no lovelier).
const boxedBase = Array.isArray(saved?.boxedBase) ? [...saved.boxedBase] : [];
const srcOf = (s) => (s.made ? MADE[s.made] : `assets/furniture/${s.model}.glb`);
// Placed in one go (one instanced mesh a model, as world.mjs furnishes a place).
async function placeFurniture(list) {
  const ok = list.filter((e) => kindOf(e.id));
  const items = await home.add(ok.map(placementOf));
  // The shiny ones (the loo's ceramic, the fridge's metal) take the room light, as the places' own things do.
  shine(home);
  return ok.map((e, i) => {
    const s = kindOf(e.id), item = items[i];
    Object.assign(item, { bought: s, beauty: e.base ? 0 : s.beauty ?? 0 });
    furniture.push({ id: e.id, x: e.x, z: e.z, turn: e.turn ?? 0, ...(e.width ? { width: e.width } : {}), ...(e.base ? { base: true } : {}), item });
    return item;
  });
}
const placeExtra = async (e) => (await placeFurniture([e]))[0];
const entryOf = (item) => furniture.find((e) => e.item === item) ?? null;
function removeExtra(item) {
  const k = furniture.findIndex((e) => e.item === item);
  if (k >= 0) furniture.splice(k, 1);
  for (const l of everyone) if (l.home === item || (item.twin && l.home === item.twin)) l.home = null;
  home.remove(item);
}
// ---- a double bed (round 15) ----
// A couple who live together (married, or in love) share a double bed when there is one: a side each, their own beds
// left free (a camp bed is folded away). Checked a few times a second, so it happens when the bed is bought, moved, or
// carried to a new home, and when two fall in love or marry. The other side of anyone else's bed is left alone.
const partners = (a, b) => a !== b && lives.includes(a) && lives.includes(b) && (bondOf(a, b).married || romanceLevel(bondOf(a, b)).id === 'inLove');
function shareBeds() {
  const doubles = home.items.filter((i) => i.twin && !i.side && !i.gone);
  if (!doubles.length) return;
  for (const [k, a] of lives.entries())
    for (const b of lives.slice(k + 1)) {
      if (!partners(a, b)) continue;
      const theirs = (d) => [d.owner, d.twin.owner].every((o) => !o || o === a || o === b);
      const bed = doubles.find((d) => [d.owner, d.twin.owner].includes(a) && theirs(d)) ?? doubles.find((d) => [d.owner, d.twin.owner].includes(b) && theirs(d)) ?? doubles.find(theirs);
      if (!bed || (a.home === bed || a.home === bed.twin) && (b.home === bed || b.home === bed.twin)) continue;
      // Whoever has a side keeps it.
      const [first, second] = bed.owner === b || bed.twin.owner === a ? [b, a] : [a, b];
      for (const l of [a, b]) {
        const old = l.home;
        if (!old || old === bed || old === bed.twin) continue;
        old.owner = null;
        l.home = null;
        if (old.bought?.id === 'campBed') removeExtra(old);
      }
      bed.owner = first, first.home = bed;
      bed.twin.owner = second, second.home = bed.twin;
      toast(t('ui.bed.share', { a: first.name, b: second.name }));
      save();
    }
}
// A click on a double bed: the side that is theirs, or the one free.
const sideFor = (l, item) => (!item?.twin || item.side ? item : item.twin.owner === l || (item.owner && item.owner !== l) || (item.user && item.user !== l.sim) ? item.twin : item);
// A new game: the flat as it comes. A round-13 save (v1): the flat as it came, and what they had added to it.
// Round 16: an inherited house has only the basics in it (starts.mjs), spread out from where they stand in the flat
// to the same walls of the bigger house, each where it fits.
if (!saved && story?.home === 'inherit') {
  const { w, d } = home.bounds, out = (v, half, next) => (Math.abs(v) >= half - 1.0 ? v + Math.sign(v) * (next - half) : v * (next / half));
  const basics = FLAT_FURNITURE.filter((e) => story.basics.includes(e.id) && (e.id !== 'bed' || e.z < 0 || lives.length > 1));
  for (const e of basics) {
    const spot = await fitSpot(kindOf(e.id), { ...e, x: out(e.x, 3.5, w / 2), z: out(e.z, 3, d / 2) }, 6);
    if (spot) await placeFurniture([{ ...e, ...spot, base: true }]);
  }
} else await placeFurniture((homeState.id === 'flat' && !homeState.size && saved?.furniture ? clearDoorway(saved.furniture) : saved?.furniture) ?? [...FLAT_FURNITURE.map((e) => ({ ...e, base: true })), ...(saved?.extras ?? [])]);

// ---- a wedding (round 12, social.mjs `marry`) ----
// Wedding clothes for as long as it lasts: a bride's outfit all white with a long skirt, a veil and flowers; a groom's
// a dark suit with a bow tie and a rose (props.mjs `wear`). Then their own clothes again, as they were.
const BRIDE = ['#fbf8f2', '#fbf8f2', '#fbf8f2'], GROOM = ['#1f2a44', '#1f2a44', '#15181f'];
const isWoman = (l) => /^Female/.test(folk.cast[l.who]?.name ?? '');
// `later`: just married, so the clothes stay on a moment for the hearts (real time: it is a moment to see).
function dressUp(list, on, later = false) {
  for (const l of list) {
    clearTimeout(l.undressLater);
    if (!on && later) {
      l.undressLater = setTimeout(() => dressUp([l], false), 3000);
      continue;
    }
    l.undress?.();
    l.undress = null;
    const own = l.look ?? blankLook();
    if (!on) {
      folk.redress(l.sim.body, own);
      continue;
    }
    const kind = isWoman(l) ? 'bride' : 'groom';
    folk.redress(l.sim.body, { ...structuredClone(own), outfit: { ...own.outfit, pattern: null, colours: kind === 'bride' ? BRIDE : GROOM } });
    l.undress = wear(l.sim, kind);
  }
}

// A kiss (round 12, an interaction's `kiss`): Rocketbox has no kissing clip, so while it is 'said' the two lean in to
// each other from the spine, on top of whatever the body plays, and straighten up after. `leanTo` remembers what was
// set: a frame where the clip did not write the spine again must not lean twice.
const leanQ = new THREE.Quaternion(), parentQ = new THREE.Quaternion(), leanAxis = new THREE.Vector3();
function lean(l, dt) {
  const d = l.doing, ld = d?.role === 'partner' ? d.lead : d;
  const want = ld?.offer.kiss && ld.started && ld.phase === 'say' ? 1 : 0;
  l.kissLean = (l.kissLean ?? 0) + (want - (l.kissLean ?? 0)) * Math.min(1, dt * 2.5);
  const spine = l.sim.body.outer.getObjectByName('ls_spine');
  if (!spine) return;
  if (l.leanTo && spine.quaternion.equals(l.leanTo)) spine.quaternion.copy(l.leanFrom);
  l.leanTo = null;
  if (l.kissLean < 0.01) return;
  l.leanFrom = spine.quaternion.clone();
  const turn = l.sim.group.rotation.y;
  leanAxis.set(Math.cos(turn), 0, -Math.sin(turn)); // up × forward: tips the top of the body forward
  spine.parent.updateWorldMatrix(true, false);
  spine.parent.getWorldQuaternion(parentQ);
  leanQ.setFromAxisAngle(leanAxis, 0.24 * l.kissLean);
  spine.quaternion.premultiply(parentQ.clone().invert().multiply(leanQ).multiply(parentQ));
  l.leanTo = spine.quaternion.clone();
}

// ---- babies (round 12, baby.mjs) ----
// Each in their own cot (an extra, like a camp bed: moved like something bought, never sold), drawn lying in it, out
// of it while someone cuddles them (they are in that Sim's arms: props.mjs).
const babies = [];
const newBabies = []; // born, waiting for the welcome card (their name)
function addBaby(baby, cot) {
  baby.cot = cot;
  cot.baby = baby;
  if (!baby.mesh) dressBaby(baby);
  if (!baby.bubble) makeBubble(baby);
  if (!babies.includes(baby)) babies.push(baby);
}
// The baby in their blanket's colour (again when it is changed on the welcome card).
function dressBaby(baby) {
  baby.mesh?.removeFromParent();
  baby.mesh = makeProp(`baby:${baby.colour}`);
  baby.mesh.rotation.order = 'YXZ';
  home.group.add(baby.mesh);
}
// "Have a baby" went well (life.mjs haveBaby): a cot where it fits, the baby in it, and the welcome card.
async function haveBaby(a, b) {
  if (babies.length >= MAX_BABIES) return;
  const baby = new Baby({ girl: Math.random() < 0.5, parents: [a.name, b.name], born: minutes });
  babies.push(baby);
  a.events.push({ key: 'ui.baby.born', vars: { name: a.name, other: b.name } });
  addBaby(baby, await placeExtra(await spotFor(COT, { id: 'cot', x: -0.6, z: -1.6, turn: 0 })));
  newBabies.push(baby);
}
// The cot they lie in: its place among what was added (a v1 save), or in the furniture (v2).
for (const s of saved?.babies ?? []) {
  const e = (saved.v >= 2 ? furniture : extras())[s.cot];
  if (e?.item && e.id === 'cot') addBaby(new Baby(s), e.item);
}
// ---- a pet (round 16, phase 5.4: pets.mjs) ----
// One a household, in its basket at home (shop.mjs PET_BED, placed with the furniture, moved like a cot). It walks
// about the home on the walk grid (Idle and Walking clips), comes to its basket when someone sees to it, and curls up
// there at night. Click it (or the basket) for what can be done for it. Drawn only when you look at home.
const pets = [];
const newPets = []; // adopted, waiting for their name on the welcome card
const petLoader = new GLTFLoader();
const petModels = {};
const PET_NIGHT = (h) => h >= 22 || h < 7;
async function drawPet(pet) {
  const def = PETS[pet.kind];
  petModels[pet.kind] ??= petLoader.loadAsync(def.model);
  const gltf = await petModels[pet.kind];
  const body = SkeletonUtils.clone(gltf.scene);
  // Round 18: its coat (pets.mjs PETS `coats`), on materials of its own.
  const coat = def.coats[pet.coat] ?? Object.values(def.coats)[0];
  body.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    if (coat[o.material.name] !== undefined) o.material.color.setHex(coat[o.material.name]);
  });
  const box = new THREE.Box3().setFromObject(body), size = box.getSize(new THREE.Vector3());
  const k = def.height / size.y;
  body.scale.setScalar(k);
  body.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k);
  // Round 18: the models face +Z, as the game's things do (Quaternius's faced +X).
  const inner = new THREE.Group();
  inner.add(body);
  const group = new THREE.Group();
  group.add(inner);
  body.traverse((o) => o.isMesh && ((o.castShadow = true), (o.frustumCulled = false)));
  // A click on it (an invisible box its size) is a click on its basket.
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.35, def.height, Math.max(size.x, size.z) * k), proxyMat);
  proxy.position.y = def.height / 2;
  proxy.userData.petBed = pet.bed;
  group.add(proxy);
  scene.add(group);
  const mixer = new THREE.AnimationMixer(body);
  const acts = Object.fromEntries(gltf.animations.map((a) => [a.name, mixer.clipAction(a)]));
  Object.assign(pet, { mesh: group, proxy, mixer, acts, path: [], wait: 2, playing: null, pastime: 'Idle' });
  // The dog's wag: the tail only, over whatever else plays, while it is happy (`drawPets`).
  if (acts.Wag) acts.Wag.setEffectiveWeight(0).play();
  pet.mesh.position.copy(pet.bed.spot);
  petPlay(pet, 'Idle');
  if (!pet.bubble) makeBubble(pet);
}
// Round 18: a clip by its name in the GLB (`Idle` when it has none such: the dog doesn't groom), at `pace` (1 normal).
function petPlay(pet, which, pace = 1) {
  if (!pet.acts[which]) which = 'Idle';
  const next = pet.acts[which];
  next.timeScale = pace;
  if (pet.playing === which) return;
  const was = pet.playing && pet.acts[pet.playing];
  next.reset().play();
  if (was) next.crossFadeFrom(was, 0.3, false);
  pet.playing = which;
}
// Its basket placed again (moved, or the household moved house: a new item each time). `jump`: it is there at once.
function rebed(pet, item, jump = false) {
  item.pet = pet;
  pet.bed = item;
  if (pet.proxy) pet.proxy.userData.petBed = item;
  pet.path = [];
  if (jump && pet.mesh) pet.mesh.position.copy(item.spot).setY(0);
}
// Where it lies in its basket.
// Its basket, and its welcome card. `kind` null: the shelter's card (the cat or the dog, for the fee).
async function adoptPet(kind, fee = 0, coat = null) {
  if (pets.length >= MAX_PETS || !home) return null;
  household.money -= fee;
  const pet = new Pet({ kind, adopted: minutes, coat });
  const bed = await placeExtra(await spotFor(PET_BED, { id: 'petBed', x: 1.4, z: 1.2, turn: 0 }));
  bed.pet = pet;
  pet.bed = bed;
  pets.push(pet);
  await drawPet(pet);
  newPets.push(pet);
  save();
  return pet;
}
function petCard(pet) {
  let name = '';
  const def = PETS[pet.kind];
  let hint = def.names[Math.floor(Math.random() * def.names.length)];
  const draw = () => {
    openCard(sel, 'pet', `<h2>${def.icon} ${t(`pet.welcome.${pet.kind}`)}</h2><p class="intro">${t('pet.intro', { names: lives.map((l) => l.name).join(' & ') })}</p>
      <div class="levels baby-name"><span>${t('ui.baby.name')}</span><input id="pet-name" maxlength="14" placeholder="${hint}" value="${name}"><button id="pet-dice" title="${t('ui.baby.another')}">🎲</button></div>
      <div class="actions"><button class="go" id="pet-welcome">${t('pet.home')}</button></div>`);
    $('pet-name').oninput = () => (name = cleanName($('pet-name').value));
    $('pet-dice').onclick = () => ((hint = def.names[Math.floor(Math.random() * def.names.length)]), draw());
    $('pet-welcome').onclick = () => {
      pet.name = name || hint;
      closeCard();
      toast(t('pet.homeNow', { name: pet.name }));
      for (const l of lives) l.count('pet');
      milestone(def.icon, 'pet.diary', { name: pet.name, kind: t(`pet.${pet.kind}`) });
      save();
    };
  };
  draw();
}
// The shelter, by phone (the `adoptPet` offer's card): the cat or the dog.
function openPets(l) {
  l.card = null;
  const rows = PET_KINDS.map((k) => `<div class="offer"><div class="big">${PETS[k].icon}</div><div><b>${t(`pet.${k}`)}</b><div>${t(`pet.${k}.does`)}</div></div>
      <button class="go" data-kind="${k}" ${household.money < ADOPT_FEE || pets.length >= MAX_PETS ? 'disabled' : ''}>${t('pet.adopt')} <span class="cost">${t('ui.cost', { cost: ADOPT_FEE })}</span></button></div>`).join('');
  openCard(l, 'pets', `<h2>🐾 ${t('pet.shelter')}</h2><p class="intro">${t('pet.shelter.intro')}</p>${rows}<div class="actions"><button id="card-close">${t('ui.card.notNow')}</button></div>`);
  $('card-close').onclick = closeCard;
  for (const b of $('card').querySelectorAll('[data-kind]')) b.onclick = () => (closeCard(), adoptPet(b.dataset.kind, ADOPT_FEE));
}
// Each frame (`dt` game minutes, the walk's seconds): where it goes. Seen to: at its basket, facing whoever it is. At
// night: in its basket. Otherwise a wander to a free spot now and then, and a sit in between.
const petLook = new THREE.Vector3();
// Round 17: the pet at home (not out on a walk), with pets on and named.
const homePet = () => (skillsOn && pets[0]?.name && !pets[0].walker ? pets[0] : null);
// Round 17: walking the dog (pets.mjs `walkDog`, at its basket). The dog goes wherever its walker goes (the street, the
// park, a friend's) at their heel, drawn in that place, and is home again when they are. Not saved: a game loaded
// mid-walk has the dog at home.
const heel = new THREE.Vector3();
function walkPet(pet, w, dt) {
  if (!w.present || (w.place === home && w.doing?.offer.id !== 'walkDog')) {
    // Home again (or the walk called off before the door): from where the walker is, back to wandering.
    if (pet.out) pet.mesh.position.copy(w.sim.position).setY(0);
    Object.assign(pet, { walker: null, out: false, walked: false, where: null, path: [], wait: 2 });
    return false;
  }
  if (w.place !== home) pet.out = true;
  pet.mesh.visible = view === w.place;
  const r = w.sim.group.rotation.y;
  // Just behind, a little to one side.
  const about = peopleIn(w.place);
  heel.copy(heelOf(pet.mesh, w.sim, w.place.grid, about, -0.25));
  petLook.copy(heel).sub(pet.mesh.position).setY(0);
  const d = petLook.length();
  if (pet.where !== w.place || d > 5) {
    // A new place (out of a door): there at once.
    pet.where = w.place;
    pet.mesh.position.copy(heel);
    petPlay(pet, 'Sit');
    return true;
  }
  makeWay(pet.mesh, w.place.grid, dt, about);
  const def = PETS[pet.kind], v = Math.min(3.2, Math.max(def.speed * 2, d * 2)), went = d > 0.08 ? trot(pet.mesh, heel, w.place.grid, dt, v, about) : null;
  if (went?.moved > 0.001) {
    pet.mesh.rotation.y = turnPet(pet.mesh.rotation.y, Math.atan2(went.x, went.z), dt * 10);
    // Round 18: trotting to keep up, its legs at the speed it goes.
    petPlay(pet, 'Run', Math.min(3, v / (def.pace * 1.9)));
  } else {
    pet.mesh.rotation.y = turnPet(pet.mesh.rotation.y, r, dt * 5);
    petPlay(pet, 'Sit');
  }
  return true;
}
// Round 26: who a pet goes round, and turning a little at a time.
const peopleIn = (p, but = null) => everyone.filter((l) => l.present && l.place === p && l !== but).map((l) => l.sim.position);
const turnPet = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, k);
// The pets people go round (crowd.mjs): on the floor, where they are, and whose they are.
function paws() {
  const out = pets.filter((p) => p.mesh?.visible && p.mesh.position.y < 0.2).map((p) => ({ at: p.mesh.position, place: p.walker ? p.where ?? home : home, owner: p.walker, bed: p.bed })), w = outside.walk;
  if (w?.dog.mesh?.visible) out.push({ at: w.dog.mesh.position, place: w.place, owner: w.o, bed: w.dog.bed });
  return out;
}
function drawPets(dt) {
  for (const pet of pets) {
    if (!pet.mesh) continue;
    pet.walker ??= everyone.find((l) => l.present && l.doing?.offer.id === 'walkDog' && l.doing.item === pet.bed) ?? null;
    pet.mixer.update(dt);
    if (pet.walker && walkPet(pet, pet.walker, dt)) continue;
    pet.mesh.visible = view === home && !!pet.bed && !pet.bed.gone;
    // Round 18: someone coming to see to it, or doing it (`seen`): it waits in its basket, looking up at them, then eats
    // at its bowl, plays or is stroked (the offer's `petClip`), facing them. At night it sleeps curled up in its basket. A
    // hungry pet waits by its bowl. Otherwise it wanders, and in between does something of its own (`pastimes`).
    const carer = everyone.find((l) => l.present && l.place === home && l.doing?.item === pet.bed && l.doing.offer.pet);
    const seen = !!carer?.doing.started, clip = seen ? carer.doing.offer.petClip : null;
    const night = PET_NIGHT((minutes % 1440) / 60);
    const hungry = pet.sulking === 'hunger';
    const at = clip === 'Eat' || (hungry && !carer && !night) ? AT_BOWL : clip === 'Stroked' ? BY_HAND : carer || night ? IN_BASKET : null;
    const goal = at && basketPoint(pet, at);
    const flat = pet.mesh.position.clone().setY(0);
    if (at === BY_HAND) pet.mesh.position.lerp(goal, Math.min(1, dt * 4));
    else if (goal) {
      const g = goal.clone().setY(0);
      if (flat.distanceTo(g) > 0.15 && (!pet.path.length || pet.path.at(-1).distanceTo(g) > 0.15)) pet.path = home.grid.path(flat, g).concat(g);
    }
    if (!goal) makeWay(pet.mesh, home.grid, dt, peopleIn(home));
    if (!goal && !pet.path.length && (pet.wait -= dt) <= 0) {
      const there = new THREE.Vector3((Math.random() - 0.5) * (home.bounds.w - 1.5), 0, (Math.random() - 0.5) * (home.bounds.d - 1.5));
      if (home.grid.free(there) && there.distanceTo(flat) < 4) pet.path = home.grid.path(flat, there);
      pet.wait = 4 + Math.random() * 8;
      pet.pastime = pickPastime(pet);
    }
    const next = pet.path[0], def = PETS[pet.kind];
    // Up onto its cushion and down again (in the basket, `goal.y`), never through it.
    const y = !next && goal ? goal.y : 0;
    pet.mesh.position.y += Math.sign(y - pet.mesh.position.y) * Math.min(Math.abs(y - pet.mesh.position.y), dt * 0.8);
    if (next) {
      petPlay(pet, 'Walk', def.speed / def.pace);
      const basket = goal && pet.path.length === 1, went = basket ? null : trot(pet.mesh, next, home.grid, dt, def.speed, peopleIn(home, carer));
      if (went) {
        if (went.left < 0.04) pet.path.shift();
        if (went.moved > 0.0005) pet.mesh.rotation.y = turnPet(pet.mesh.rotation.y, Math.atan2(went.x, went.z), dt * 10);
        else petPlay(pet, 'Idle');
      } else {
        // (The last step, into its basket or up to its bowl.)
        petLook.copy(next).sub(flat);
        const d = petLook.length(), step = def.speed * dt;
        if (d <= step) pet.mesh.position.set(next.x, pet.mesh.position.y, next.z), pet.path.shift();
        else pet.mesh.position.addScaledVector(petLook.divideScalar(d), step);
        if (d > 0.01) pet.mesh.rotation.y = Math.atan2(petLook.x, petLook.z);
      }
    } else {
      // A cat rubs against the legs of whoever has just come to it (`Rub`); a dog looks up.
      const close = carer && carer.sim.position.distanceTo(pet.mesh.position) < 0.75;
      petPlay(pet, clip ?? (carer ? (close && pet.acts.Rub ? 'Rub' : 'LookUp') : night && goal ? 'Sleep' : goal ? 'Sit' : pet.pastime));
      // Facing whoever sees to it; at the bowl, the bowl; asleep, along its basket.
      const face = clip === 'Eat' || (goal && !carer && hungry) ? basketPoint(pet, BOWL) : carer ? carer.sim.position : null;
      if (face) pet.mesh.rotation.y = Math.atan2(face.x - pet.mesh.position.x, face.z - pet.mesh.position.z);
      else if (goal) pet.mesh.rotation.y = pet.bed.obj.rotation.y + Math.PI / 2;
    }
    strokeHands(pet, clip === 'Stroked' ? carer : null);
    // The dog's tail wags over the rest while it is happy or being seen to (not asleep or lying down).
    pet.acts.Wag?.setEffectiveWeight((pet.happy || carer) && !['Sleep', 'Lie'].includes(pet.playing) ? 1 : 0);
  }
}
// Round 18: places in the basket (world.mjs MADE.PET_BED, in its own units: the model is 1 tall), and something to do.
// Stroked, it comes to the cushion's front edge, under the hands of whoever kneels there (`BY_HAND`).
const BY_HAND = new THREE.Vector3(0, 0.55, -0.02), IN_BASKET = new THREE.Vector3(0, 0.55, -0.33), BOWL = new THREE.Vector3(0.73, 0, 1.0), AT_BOWL = new THREE.Vector3(1.6, 0, 1.0);
// Round 21: stroking it: the right hand along the top of its head, the left on its side (sim.mjs `grip`), in a frame that
// follows its head. By kind: how far its crown is above the head's bone, and half its width.
const STROKE = { dog: [0.2, 0.1], cat: [0.15, 0.075] };
function strokeHands(pet, l) {
  if (!l) return pet.stroke && ((pet.stroke = null), 0);
  const at = (pet.stroke?.l === l ? pet.stroke : (pet.stroke = { l, frame: new THREE.Object3D(), head: pet.mesh.getObjectByName('head') }));
  if (!at.head) return;
  at.head.getWorldPosition(at.frame.position);
  at.frame.rotation.y = pet.mesh.rotation.y;
  if (l.sim.gripping?.object === at.frame || l.sim.state !== 'interact') return;
  const [crown, side] = STROKE[pet.kind];
  l.sim.grip({ object: at.frame, states: ['interact'], delay: 0.9, fade: 0.7, hands: [
    { side: 'right', at: [0.03, crown + 0.035, 0.08], pole: [-1, 0.1, -0.5], fingers: [-0.15, -0.12, -1], palm: [0, -1, 0], curl: 12, thumb: 10, move: [[0, 0, 1], 0.045, 0.45] },
    { side: 'left', at: [-side - 0.035, -0.13, 0.1], pole: [1, -0.4, -0.5], fingers: [0.1, 0, -1], palm: [1, 0, 0], curl: 14, thumb: 10 }
  ] });
}
const basketPoint = (pet, local) => local.clone().applyMatrix4(pet.bed.obj.matrix);
function pickPastime(pet) {
  const list = PETS[pet.kind].pastimes, all = list.reduce((a, [, w]) => a + w, 0);
  let r = Math.random() * all;
  for (const [clip, w] of list) if ((r -= w) <= 0) return clip;
  return 'Idle';
}
// The pets' needs, and the household glad of a happy pet (at home).
function petsTick(min) {
  for (const pet of pets) {
    pet.tick(min);
    // Round 17: out on a walk. In the park it plays and is loved (pets.mjs WALK), and its walker gets fitter.
    const w = pet.walker;
    if (w && w.place === park) {
      pet.care(WALK.pet, min);
      if (skillsOn) for (const [id, rate] of Object.entries(WALK.skill)) w.learn(id, (rate * min) / 60);
      if (!pet.walked) {
        pet.walked = true;
        w.addMoodlet('dogWalk');
        w.count('walkDog');
      }
    }
    if (pet.happy) for (const l of lives) if (l.present && l.place === home && !l.timed.has('happyPet')) l.addMoodlet('happyPet');
  }
}
for (const s of saved?.pets ?? []) {
  const e = furniture[s.bed];
  if (e?.item && e.id === 'petBed' && PETS[s.kind]) {
    const pet = new Pet(s);
    pet.bed = e.item;
    e.item.pet = pet;
    pets.push(pet);
    drawPet(pet);
  }
}
const babyAt = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
function drawBabies(seconds) {
  const held = new Set(everyone.filter((l) => l.present && l.place === home && l.showing?.offer === 'cuddleBaby').map((l) => l.showing.item));
  for (const b of babies) {
    const m = b.mesh, cot = b.cot;
    // Just born: the cot is still being put in.
    if (!m) continue;
    m.visible = view === home && !held.has(cot) && !b.away;
    if (!m.visible) continue;
    const turn = cot.obj.rotation.y;
    m.position.set(0.03, 0.565, 0).applyAxisAngle(UP, turn).add(cot.obj.position);
    // Breathing, slower asleep; a wriggle while crying.
    b.wiggle = (b.wiggle ?? 0) + seconds;
    const state = b.state;
    m.userData.face(state);
    m.scale.set(1, 1 + Math.sin(b.wiggle * (state === 'asleep' ? 1.6 : 3)) * 0.03, 1);
    m.rotation.set(state === 'crying' ? Math.sin(b.wiggle * 9) * 0.08 : 0, turn, 0);
  }
}
// The welcome card: a girl or a boy, a name (typed, or one suggested), a blanket colour. The game waits.
const cleanName = (s) => s.replace(/[<>&"]/g, '').trim().slice(0, 14);
function babyCard(b) {
  const pick = () => BABY_NAMES[b.girl ? 'girl' : 'boy'][Math.floor(Math.random() * 10)];
  let name = '', hint = pick();
  const draw = () => {
    openCard(sel, 'baby', `<h2>👶 ${t('ui.baby.title')}</h2><p class="intro">${t('ui.baby.intro', { a: b.parents[0], b: b.parents[1] })}</p>
      <div class="levels"><span>${t('ui.baby.is')}</span><button data-girl="1" class="${b.girl ? 'on' : ''}">👧 ${t('ui.baby.girl')}</button><button data-girl="0" class="${b.girl ? '' : 'on'}">👦 ${t('ui.baby.boy')}</button></div>
      <div class="levels baby-name"><span>${t('ui.baby.name')}</span><input id="baby-name" maxlength="14" placeholder="${hint}" value="${name}"><button id="baby-dice" title="${t('ui.baby.another')}">🎲</button></div>
      <div class="levels"><span>${t('ui.baby.blanket')}</span>${BLANKETS.map((c) => `<button data-colour="${c}" class="swatch ${c === b.colour ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div>
      <div class="actions"><button class="go" id="baby-welcome">${t('ui.baby.welcome')}</button></div>`);
    $('baby-name').oninput = () => (name = cleanName($('baby-name').value));
    for (const el of $('card').querySelectorAll('[data-girl]'))
      el.onclick = () => {
        const girl = el.dataset.girl === '1';
        if (girl === b.girl) return;
        // The blanket follows, unless one was chosen.
        if (b.colour === BLANKETS[b.girl ? 0 : 1]) (b.colour = BLANKETS[girl ? 0 : 1]), dressBaby(b);
        b.girl = girl;
        hint = pick();
        draw();
      };
    $('baby-dice').onclick = () => ((name = pick()), draw());
    for (const el of $('card').querySelectorAll('[data-colour]')) el.onclick = () => ((b.colour = el.dataset.colour), dressBaby(b), draw());
    $('baby-welcome').onclick = () => {
      b.name = name || hint;
      closeCard();
      toast(t('ui.baby.home', { name: b.name }));
      save();
    };
  };
  draw();
}

// ---- childcare (round 13, childcare.mjs): a baby is never home alone ----
// The last grown-up out of the door goes only if someone will look after the babies (Life `mayLeave`): the nanny, who
// comes to the flat (a person you can watch at the cot), or the nursery, where the babies go with them. With neither
// possible now (not chosen yet; the nursery shut), a card asks: choose one, or stay at home. Whoever comes home first
// takes over: the nanny is paid and goes, the babies come back from the nursery.
let caring = null; // { kind: 'nanny' | 'nursery', since (game minutes) }
let careAsk = null; // { life, entry }: someone at the door, waiting for the card
let nurseryPaidDay = -1;
let nanny = null; // her Life, made the first time she is needed
const babyNames = () => babies.filter((b) => b.name).map((b) => b.name).join(' & ') || t('ui.care.theBaby');
const someoneHome = (but = null) => lives.some((l) => l !== but && l.present && l.place === home);
// Paid from the purse; short of coins, what there is (no debt in this game).
function payCare(cost) {
  const paid = Math.min(cost, household.money);
  household.money -= paid;
  return paid;
}
function mayLeave(l, d) {
  if (!babies.length || someoneHome(l)) return true;
  const kind = careAsk ? null : careNow(household.childcare, minutes);
  const entry = { offer: d.offer, item: d.item, by: d.by, endsAt: d.endsAt, why: d.why };
  // The nanny not here yet (her first time: she is loaded): they wait at the door for her.
  if (kind === 'nanny' && !nanny) {
    nannyLife().then(() => goAgain(l, entry));
    return false;
  }
  if (kind) return beginCare(kind, l), true;
  if (!careAsk) careAsk = { life: l, entry };
  renderCards();
  return false;
}
// Out of the door again, now that someone can look after the babies: before anything they chose meanwhile.
function goAgain(l, entry) {
  l.queue.unshift(entry);
  if (l.doing && l.doing.by === 'self') l.stop('you');
}
function beginCare(kind, leaver = null) {
  caring = { kind, since: minutes };
  if (kind === 'nursery') {
    for (const b of babies) b.goAway('nursery');
    const day = Math.floor(minutes / 1440);
    const paid = nurseryPaidDay === day ? null : payCare(CHILDCARE.nursery.perDay);
    nurseryPaidDay = day;
    toast(t('ui.care.nursery.drop', { name: leaver?.name ?? '', baby: babyNames() }) + (paid != null ? ` (−${paid} 🪙)` : ''));
    return;
  }
  if (!nanny) return void nannyLife().then(() => caring?.kind === 'nanny' && nannyArrives());
  nannyArrives();
}
function nannyArrives() {
  const n = nanny;
  // Still here from last time (gone out again before she left): she stays.
  if (n.present && n.place === home) {
    n.queue = [];
    if (n.doing?.offer.travel) (n.doing = null), n.sim.finish();
  } else {
    n.present = true;
    n.arrive(home);
  }
  toast(t('ui.care.nanny.comes', { nanny: n.name, baby: babyNames() }));
}
function endCare() {
  const c = caring;
  caring = null;
  const back = lives.find((l) => l.present && l.place === home);
  if (c.kind === 'nursery') {
    for (const b of babies) b.home(NURSERY_CARED);
    return toast(t('ui.care.nursery.back', { name: back?.name ?? '', baby: babyNames() }));
  }
  const paid = payCare(careCost('nanny', c.since, minutes));
  if (nanny) {
    if (nanny.doing) nanny.stop('home');
    nanny.queue = [{ offer: { id: 'goHome', act: 'travel', travel: 'away', minutes: 1, gives: {}, icon: '🏠', free: false }, by: 'self' }];
  }
  toast(t('ui.care.nanny.paid', { nanny: nanny?.name ?? '', coins: paid }));
}
// Every step: whoever is home takes over; and, should the babies ever be on their own some other way, the nanny comes.
// Someone home again while the card waits (back from the park for the loo): no question any more, out they go.
function minding() {
  if (!babies.length) return;
  if (careAsk && someoneHome(careAsk.life)) {
    const { life: l, entry } = careAsk;
    careAsk = null;
    if (card?.kind === 'care') closeCard();
    goAgain(l, entry);
  }
  const anyone = someoneHome();
  if (anyone && caring) endCare();
  else if (!anyone && !caring && !careAsk) beginCare(careNow(household.childcare, minutes) ?? 'nanny');
}
// The nanny: someone who is neither in the household nor at the office, a woman if one is free. Not clickable.
let nannyMade = null;
function nannyLife() {
  return (nannyMade ??= (async () => {
    const taken = new Set([...lives, ...colleagues, ...neighbours].map((l) => l.who));
    const free = [...Array(12).keys()].filter((n) => !taken.has(n));
    const women = free.filter((n) => /^Female/.test(folk.cast[n]?.name ?? ''));
    const pool = women.length ? women : free.length ? free : [0];
    const who = pool[Math.floor(Math.random() * pool.length)];
    const n = await makeSim(who, home, 20, { household: { money: 0 } });
    Object.assign(n, { homePlace: null, present: false, carer: true, freeWill: true });
    for (const id of Object.keys(n.needs)) n.needs[id] = 90;
    n.proxy.userData.life = null;
    n.sim.group.visible = false;
    makeBubble(n);
    return (nanny = n);
  })());
}
// The card: who looks after the babies while they are out. The game waits. Choosing one is remembered.
function careCard() {
  const { life: l, entry } = careAsk;
  const open = nurseryOpen(minutes), work = entry.by === 'job';
  const row = (kind, price, note, ok = true) => `<div class="offer"><div class="big">${CHILDCARE[kind].icon}</div><div><b>${t(`ui.care.${kind}`)}</b><div>${price} · ${note}</div></div>
    <button class="go" data-care="${kind}" ${ok ? '' : 'disabled'}>${t('ui.care.choose')}</button></div>`;
  openCard(l, 'care', `<h2>👶 ${t('ui.care.title', { baby: babyNames() })}</h2><p class="intro">${t('ui.care.intro', { name: l.name, baby: babyNames() })}</p>
    ${row('nanny', t('ui.care.nanny.price', { coins: CHILDCARE.nanny.perHour }), t('ui.care.nanny.note'))}
    ${row('nursery', t('ui.care.nursery.price', { coins: CHILDCARE.nursery.perDay }), open ? t('ui.care.nursery.note', { from: hhmm(CHILDCARE.nursery.opens), to: hhmm(CHILDCARE.nursery.closes) }) : t('ui.care.nursery.shut', { from: hhmm(CHILDCARE.nursery.opens) }), open)}
    <div class="actions"><button id="care-stay">🏠 ${t(work ? 'ui.care.stay.work' : 'ui.care.stay', { name: l.name })}</button></div>`);
  for (const b of $('card').querySelectorAll('[data-care]'))
    b.onclick = () => {
      household.childcare = b.dataset.care;
      if (b.dataset.care === 'nanny') nannyLife();
      careAsk = null;
      closeCard();
      goAgain(l, entry);
      save();
    };
  $('care-stay').onclick = () => {
    careAsk = null;
    closeCard();
    toast(t(work ? 'ui.care.stayed.work' : 'ui.care.stayed', { name: l.name, baby: babyNames() }));
  };
}
// A bed each: free will leaves the other's alone (you can still send anyone to either). A saved game: the beds they had.
const beds = home.items.filter((i) => i.name === 'Bed_Single');
// Round 15: a double bed counts once here (its other side is `side`, saved as `side: 1` on whoever sleeps there), so a
// save from before keeps its numbers.
const sleepers = () => home.items.filter((i) => i.use?.act === 'sleep' && !i.side);
if (saved) saved.lives.forEach((s, i) => { let b = sleepers()[s.bed]; if (b && s.side && b.twin) b = b.twin; if (b) (b.owner = lives[i]), (lives[i].home = b); });
else if (lives.length > 1) lives.forEach((l, i) => beds[i] && ((beds[i].owner = l), (l.home = beds[i])));
const [life] = lives;
const sim = life.sim;
// The Sim you look after: the panels show them, your clicks are for them. The others get on with their lives.
let sel = life;
// Round 21: the menus (menus.mjs). At work, Me opens on the job (the work stations are there).
const menus = makeMenus({ $, t, onOpen: () => queueMicrotask(() => { try { renderPanels(), renderPeople(), renderAims(); } catch {} }) });
$('face').onclick = () => (sel.present && sel.place !== view ? setView(sel.place, sel.sim.position) : (menus.showTab(sel.shift ? 'job' : 'how'), menus.toggle('me')));
$('dock').querySelector('[data-open=dreams]').hidden = !aimsOn;
$('freewill').checked = life.freeWill;
$('freewill').onchange = () => lives.forEach((l) => (l.freeWill = $('freewill').checked));

// The desks at the office: one each, handed out as people start there (the first six).
const desks = office.items.filter((i) => i.use?.offers === 'desk');
const giveDesk = (l) => {
  if (desks.some((d) => d.owner === l)) return;
  const free = desks.find((d) => !d.owner);
  if (free) free.owner = l;
};

// Round 16: someone else's traits: as saved, or rolled (in a seeded town by its dice, so they are the same people
// every time the town is played).
const npcTraits = (who) => {
  const was = cleanTraits(saved?.traits?.[who]);
  return was.length ? was : rollTraits(TOWN.seed ? townDice(TOWN.seed, 100 + who) : Math.random);
};
const npcLikes = (who) => cleanLikes(saved?.likes?.[who]) ?? rollLikes(TOWN.seed ? townDice(TOWN.seed, 200 + who) : Math.random, skillsOn);
// The colleagues (round 9): four other people who work at the office, there on work days from 08:30 to 15:00, each
// with free will. Loaded once the flat is up (they are not needed before the first work day). Math.random picks them,
// never the seeded dice. ?colleagues=2,3 pins them; ?colleagues=none: nobody.
const colleagues = [];
async function loadColleagues() {
  const taken = new Set(lives.map((l) => l.who));
  const pinned = params.get('colleagues');
  let who;
  // A saved game: the same colleagues, at the same levels.
  if (saved) who = (saved.colleagues ?? []).map((c) => c.who).filter((n) => !taken.has(n));
  else if (pinned === 'none') who = [];
  else if (pinned) who = pinned.split(',').map(Number).filter((n) => !taken.has(n));
  else {
    const pool = [...Array(12).keys()].filter((n) => !taken.has(n));
    // Round 16: a seeded town picks them (the same people for the same town and household); the classic one at random.
    const dice = TOWN.seed ? townDice(TOWN.seed, 1) : Math.random;
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(dice() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    who = pool.slice(0, 4);
  }
  for (const [k, n] of who.entries()) {
    const c = await makeSim(n, office, 10 + k, { household: { money: 0 } });
    c.homePlace = null;
    c.present = false;
    // They come in a few minutes apart, not in a crowd at the door.
    c.lateBy = 4 + k * 9;
    c.sim.group.visible = false;
    c.freeWill = true;
    c.traits = npcTraits(n);
    c.likes = npcLikes(n);
    // They have worked there a while: some higher up than others.
    c.job = { career: 'office', level: Math.floor((TOWN.seed ? townDice(TOWN.seed, 10 + k) : Math.random)() * 4), performance: 0, lastDay: -1 };
    const was = saved?.colleagues?.find((x) => x.who === n);
    if (was?.job) c.job = { ...was.job, lastDay: -1 };
    giveDesk(c);
    // Round 14: where they live (town.mjs): you can go round, outside work.
    c.house = homeOf(n, COLLEAGUE_HOUSES[k] ?? 'h3');
    colleagues.push(c);
    makeBubble(c);
  }
}

// Someone moves in (social.mjs "Ask to move in"): into "Who lives here", with a bed. The flat has two; a third
// person gets a camp bed in the free floor by the bookshelf (round 9; a real bed is something to buy later).
async function moveIn(other) {
  if (lives.includes(other)) return;
  lives.push(other);
  // Round 14: a neighbour can move in too (not a colleague: `indexOf` -1 took the last colleague away).
  for (const list of [colleagues, neighbours]) if (list.includes(other)) list.splice(list.indexOf(other), 1);
  other.house = null;
  guests.splice(0, guests.length, ...guests.filter((g) => g.life !== other));
  other.freeWill = $('freewill').checked;
  // Met at their own house (round 14): they come home with you.
  if (other.present && other.place !== home && !other.shift) other.queue.push({ offer: GO_HOME, by: 'self' });
  let bed = home.items.find((i) => i.use?.act === 'sleep' && !i.owner && !i.side);
  // By the bookshelf (round 9), or, with things bought since, wherever it fits.
  if (!bed) bed = await placeExtra(await spotFor(CAMP_BED, { id: 'campBed', x: 0.2, z: -1.2, turn: Math.PI / 2 }));
  bed.owner = other;
  other.home = bed;
  for (const l of lives) if (!l.home) {
    const b = home.items.find((i) => i.use?.act === 'sleep' && !i.owner && !i.side);
    if (b) (b.owner = l), (l.home = b);
  }
  save();
}
// Where `s` (a shop item) fits in the flat: `want` if it does there, else the first free place, scanning the floor.
async function spotFor(s, want) {
  const at = async (x, z, turn) => (home.fits(await measure(srcOf(s), x, z, turn, s.fit, s.use)).ok ? { id: want.id, x, z, turn } : null);
  const first = await at(want.x, want.z, want.turn);
  if (first) return first;
  for (let z = -2.4; z <= 2.4; z += 0.5)
    for (let x = -2.9; x <= 2.9; x += 0.5) for (const turn of [0, Math.PI / 2]) {
      const ok = await at(x, z, turn);
      if (ok) return ok;
    }
  return want;
}

// ---- the town (round 14, town.mjs) ----
// The design brief, 11-11: "multiple houses available in the town with real NPCs, either colleagues or not … parties
// at neighbour's houses … everyone they work with is accessible as a 'friend' to go hang out with … invited or not?
// could be funny … free houses the player can visit with the intention to buy". A house is built the first time someone
// goes there. The people who live in it are there only while someone from the household is (as the colleagues are at
// the office only on work days): they come into view when you arrive, and go when you leave.
const GO_HOME = { id: 'goHome', act: 'travel', travel: 'home', minutes: 1, gives: {}, icon: '🏠', free: false };
const GO_AWAY = { id: 'goHome', act: 'travel', travel: 'away', minutes: 1, gives: {}, icon: '🏠', free: false };
const GO_SHOPS = { id: 'goShops', act: 'travel', travel: 'shops', minutes: 1, gives: {}, icon: '🛍️', free: false };
const GO_STREET = { id: 'goStreet', act: 'travel', travel: 'street', minutes: 1, gives: {}, icon: '🚪', free: false };
const goTo = (id) => ({ id: 'goVisit', act: 'travel', travel: id, minutes: 1, gives: {}, icon: houseById(id)?.kind === 'sale' ? '🪧' : '🏡', free: false });
const neighbours = [];
const guests = []; // { life, comesAt, until, arrived }: friends invited round to your home
let homeParty = null; // { until, decor }
const npcs = () => [...colleagues, ...neighbours];
const residentsOf = (id) => npcs().filter((l) => l.house === id);
const owned = (id) => homeState.id === id;
// Their names, for the house's name: "Dora's house", "Dora and Kofi's house".
function houseTitle(id) {
  const h = houseById(id);
  if (owned(id)) return t('place.home');
  if (h.kind === 'sale') return houseName(houseById(id));
  const names = residentsOf(id).map((l) => l.name);
  return names.length ? t(names.length > 1 ? 'house.of2' : 'house.of', { a: names[0], b: names[1] }) : t('house.empty', { no: h.no });
}
// The two neighbours who don't work with you (no. 9): anyone not in the household, not a colleague, and not the nanny
// (a woman is left free for her when one can be). Loaded the first time they are needed; kept in the save.
let neighboursMade = null;
function loadNeighbours() {
  return (neighboursMade ??= (async () => {
    await colleaguesLoaded;
    const taken = new Set([...lives, ...colleagues, ...(nanny ? [nanny] : [])].map((l) => l.who));
    let who = (saved?.town?.neighbours ?? []).filter((n) => !taken.has(n));
    if (!saved?.town) {
      const free = [...Array(12).keys()].filter((n) => !taken.has(n));
      const dice = TOWN.seed ? townDice(TOWN.seed, 2) : Math.random;
      for (let i = free.length - 1; i > 0; i--) {
        const j = Math.floor(dice() * (i + 1));
        [free[i], free[j]] = [free[j], free[i]];
      }
      const woman = (n) => /^Female/.test(folk.cast[n]?.name ?? '');
      // Keep one woman back for the nanny when there is one to keep.
      const keep = free.filter(woman).length === 1 ? free.find(woman) : null;
      who = free.filter((n) => n !== keep).slice(0, NEIGHBOURS);
    }
    for (const [k, n] of who.entries()) {
      const l = await makeSim(n, park, 30 + k, { household: { money: 0 } });
      Object.assign(l, { homePlace: null, present: false, house: homeOf(n, 'h4'), freeWill: true, traits: npcTraits(n), likes: npcLikes(n) });
      // Round 16, phase 4: someone who moved to town (townlife.mjs) has a dream, and the day they came.
      Object.assign(l, { dream: saved?.town?.dreams?.[n] ?? null, newcomer: townLife.arrived[n] ?? null });
      l.sim.group.visible = false;
      makeBubble(l);
      neighbours.push(l);
    }
    return neighbours;
  })());
}
// A house of the town, built the first time it is needed (empty and with a sign when it is for sale).
const building = new Map();
function housePlace(id) {
  if (owned(id)) return Promise.resolve(home);
  if (places[id]) return Promise.resolve(places[id]);
  if (!building.has(id))
    building.set(id, (async () => {
      const h = houseById(id), { w, d } = SIZES[h.size], living = residentsOf(id);
      const furnished = h.kind === 'lived' ? houseFurniture(w, d, Math.max(1, Math.min(2, living.length)), h.no) : [];
      const p = await buildPlace('lifeHouse', { w, d, look: h.look, forSale: h.kind === 'sale', furniture: furnished, street: streetName() });
      p.house = id;
      shine(p);
      scene.add(p.group);
      p.group.visible = view === p;
      // A bed each for whoever lives there.
      const sleep = p.items.filter((i) => i.use?.act === 'sleep' && !i.side);
      living.forEach((l, i) => sleep[i] && ((sleep[i].owner = l), (l.home = sleep[i])));
      places[id] = p;
      building.delete(id);
      return p;
    })());
  return building.get(id);
}
const titleOf = (p) => (p === home ? t('place.home') : p.house ? houseTitle(p.house) : p === street ? streetName() : t(`place.${nameOf(p)}`));
// ---- Sunny Lane, the street (round 15) ----
// The brief's round-14 list: "The street to walk down instead of the town card (a fifth place: the houses' fronts, the
// bus)". Home to a house, a house to home or to another house, and home to the park and back all go along it (Life
// `via`): out of one front door, down the pavement, in at the other (the park's is the bus stop). The office stays the
// bus's, straight there and back, as it was. A click on a house's door, its front or its name board says who lives there
// and what you can do: knock, go to the party (invited or not), look round, buy, go in.
const frontDoor = (id) => street.items.find((i) => i.use?.front === id) ?? null;
const busStop = street.items.find((i) => i.use?.offers === 'streetBus');
// Round 23: the town is past the right-hand end of the street.
const townSign = street.items.find((i) => i.use?.offers === 'toShops' && i.use.end > 0);
const homeFront = () => homeState.id; // 'flat', or the id of the house they bought
const inTown = (p) => !!p && (p === home || !!p.house);
// ---- cars (round 18, task 06: cars.mjs, shop.mjs CARS, dressing.mjs streetTraffic) ----
// Parked cars and traffic on the street, and the household's own car (one at most), bought on the phone. It stands
// outside the front door; a trip to somewhere beyond the street (the park, work) is by car while it is there: out of
// the door to it, and it drives off; coming back, it drives in and parks, and they get out. The car is saved (v10).
const traffic = streetTraffic({ w: street.bounds.w, d: street.bounds.d, fronts: street.street.fronts, seed: 7 });
street.group.add(traffic.group);
// Round 24: what stands at the kerb is walked round: the parked cars, the household's while it is there, and a For sale
// board. What drives along is waited for (`mindCars`).
traffic.kerb.forEach((c, k) => street.grid.stand(`parked${k}`, carBox(c)));
let ownStands = null;
function streetCars(dt) {
  const { own } = traffic, key = own.car && own.state === 'parked' ? `${own.car.kind} ${own.x.toFixed(2)}` : null;
  if (key !== ownStands) (ownStands = key), street.grid.stand('own', key && carBox({ x: own.x, z: own.z, kind: own.car.kind }));
  const z0 = -street.bounds.d / 2, moving = traffic.driving.map((c) => ({ x: c.x, z: z0 + ROAD.lanes[c.lane], turn: c.lane ? -Math.PI / 2 : Math.PI / 2, v: c.v, long: longOf(c.kind) }));
  if (own.car && (own.state === 'leaving' || own.state === 'arriving')) moving.push({ x: own.x, z: own.z, turn: own.turn, v: own.v, long: longOf(own.car.kind) });
  for (const l of everyone) if (l.sim.wait && (l.inCar || ![street, places.shops, places.town].includes(l.place))) l.sim.wait = false;
  mindCars(dt, everyone.filter((l) => l.present && l.place === street && !l.inCar), moving, street.grid);
}
// Where it is: at home, `away` (with whoever drove it), or `arriving`.
const car = { where: household.car ? 'home' : null, with: null };
const far = (p) => !!p && p !== street && p !== places.shops && p !== home && !p.house;
// Round 23: out for a walk in the town, by choice, with the car left at home.
const onFoot = (l) => !!(l.doing?.offer ?? l.trip)?.onFoot;
// The pavement by the car, outside the household's front door (the car parks on the road beside it).
function carSpot() {
  const door = frontDoor(homeFront());
  return door ? new THREE.Vector3(door.obj.position.x + 0.8, 0, -street.bounds.d / 2 + 3.85) : null;
}
const carDoor = { spot: new THREE.Vector3(), facing: 0, car: true };
function placeCar(state = car.where === 'home' ? 'parked' : 'away') {
  const spot = carSpot();
  if (spot) carDoor.spot.copy(spot);
  traffic.setOwn(household.car, spot, state);
}
placeCar();
// Whether `l` takes the car there: one of the household, the car at home, driving switched on, and somewhere far.
const drives = (to, l) => !!l && lives.includes(l) && !!household.car && household.car.drive !== false && car.where === 'home' && far(places[to]) && !onFoot(l);
// Coming back in it: whoever drove it, from somewhere far.
// (Round 23: from the town only when they drove out of it; from the shops, when they left it there.)
const drivesHome = (from, l) => !!l && car.where === 'away' && car.with === l && (from === places.town && from ? !!l.byCar : from === places.shops && from ? !!l.byCar || driving?.left() === 'shops' : far(from));
street.doorTo = (to, l) => {
  // (On the way home in it already, from the town: `parking` sees to that, and this is the door they walk to after.)
  const homeward = !!l?.byCar && car.where === 'away' && car.with === l;
  if (l && !homeward) l.byCar = drives(to, l);
  return l?.byCar && !homeward ? carDoor : to === 'town' ? townSign : to === 'shops' ? shopping.street.to(l) : to === 'home' ? frontDoor(homeFront()) : houseById(to) ? frontDoor(to) : busStop;
};
street.doorFor = (from, l) => (drivesHome(from, l) ? carDoor : from === places.town && from ? townSign : from === places.shops && from ? shopping.street.from(l) : from === home ? frontDoor(homeFront()) : from?.house ? frontDoor(from.house) : busStop);
// Home in the car: hidden in it (`inCar`) until it has parked, then out and on (Life's `go`).
function parking(l, from, place, go) {
  if (place !== street || !drivesHome(from, l)) return false;
  driving?.gone();
  l.byCar = false;
  car.where = 'arriving';
  l.inCar = true;
  traffic.arrive(() => {
    Object.assign(car, { where: 'home', with: null });
    l.inCar = false;
    go();
  });
  return true;
}
// Off in it: it pulls out and drives away once they have got in (they are there already: Life's arrival).
function droveOff(l, p, from) {
  // Round 23: off somewhere else from the shops, in the car they left there.
  if (from === places.shops && from && far(p) && p !== places.town && car.with === l && driving?.left() === 'shops') driving.gone();
  if (from !== street || !l.byCar || !far(p)) return;
  l.byCar = false;
  Object.assign(car, { where: 'away', with: l });
  traffic.leave();
  return p === places.town;
}
// Petrol once a week (Monday from 06:00), and the car kept outside whichever home they live in.
function carTick() {
  if (!household.car) return;
  const week = Math.floor(minutes / (7 * 1440));
  if (household.car.paid !== week && weekday(minutes) === 0 && (minutes % 1440) >= 6 * 60) {
    household.car.paid = week;
    const paid = Math.min(CAR.petrol, household.money);
    household.money -= paid;
    toast(t('car.petrol', { coins: paid }));
  }
  const spot = carSpot();
  if (car.where === 'home' && traffic.own.state === 'parked' && spot && Math.abs(spot.x - carDoor.spot.x) > 0.01) placeCar();
}
// The phone's card: the cars to buy (with a colour each), or the one they have (drive it or not, sell it).
function openCars(l, pick = {}) {
  l.card = null;
  const mine = household.car;
  if (mine) {
    const c = carById(mine.kind), back = Math.round(c.price * CAR.sell);
    openCard(l, 'cars', `<h2>${c.icon} ${t('car.yours', { car: t(`car.${mine.kind}`), colour: t(`car.colour.${mine.colour}`).toLowerCase() })}</h2><p class="intro">${t('car.yours.intro', { petrol: CAR.petrol })}</p>
      <div class="choices"><button id="car-drive">${mine.drive !== false ? '✅' : '⬜'} ${t('car.drive')}<br><small>${t('car.drive.does')}</small></button>
      <button id="car-sell" ${car.where !== 'home' ? 'disabled' : ''}>💰 ${t('car.sell', { coins: back })}${car.where !== 'home' ? ` <small>${t('car.sell.away')}</small>` : ''}</button></div>
      <div class="actions"><button id="card-close">${t('ui.close')}</button></div>`);
    $('card-close').onclick = closeCard;
    $('car-drive').onclick = () => ((mine.drive = mine.drive === false), save(), openCars(l));
    $('car-sell').onclick = () => {
      household.money += back;
      household.car = null;
      car.where = null;
      driving?.gone();
      placeCar();
      toast(t('car.sold', { car: t(`car.${mine.kind}`).toLowerCase(), coins: back }));
      save();
      closeCard();
    };
    return;
  }
  const rows = CARS.map((c) => {
    const colour = pick[c.id] ?? c.colours[0], short = household.money < c.price;
    const swatches = c.colours.map((k) => `<button class="swatch${k === colour ? ' on' : ''}" data-car="${c.id}" data-colour="${k}" title="${t(`car.colour.${k}`)}" style="background:#${CAR_COLOURS[k].toString(16).padStart(6, '0')}"></button>`).join('');
    return `<div class="car-row"><span class="icon">${c.icon}</span><span><b>${t(`car.${c.id}`)}</b> <span class="cost">${t('ui.cost', { cost: c.price })}</span><br><small>${short ? t('ui.money.short', { name: l.name, cost: c.price }) : t(`car.${c.id}.does`)}</small><span class="swatches">${swatches}</span></span>
      <button class="go" data-buy="${c.id}" ${short ? 'disabled' : ''}>${t('car.buy')}</button></div>`;
  }).join('');
  openCard(l, 'cars', `<h2>🚗 ${t('car.title')}</h2><p class="intro">${t('car.intro', { name: l.name, petrol: CAR.petrol })}</p>${rows}
    <div class="actions"><button id="card-close">${t('ui.card.notNow')}</button></div>`);
  $('card-close').onclick = closeCard;
  for (const b of $('card').querySelectorAll('[data-colour]')) b.onclick = () => openCars(l, { ...pick, [b.dataset.car]: b.dataset.colour });
  for (const b of $('card').querySelectorAll('[data-buy]')) b.onclick = () => buyCar(l, b.dataset.buy, pick[b.dataset.buy]);
}
function buyCar(l, id, colour) {
  const c = carById(id);
  if (!c || household.car || household.money < c.price) return;
  household.money -= c.price;
  household.car = { kind: id, colour: colour ?? c.colours[0], drive: true, paid: Math.floor(minutes / (7 * 1440)) };
  car.where = 'home';
  placeCar();
  l.count('buyCar');
  const named = t(`car.${id}`).toLowerCase();
  milestone(c.icon, 'diary.car', { name: l.name, car: named });
  toast(t('car.bought', { name: l.name, car: named }));
  closeCard();
  save();
}
// The way there (Life `via`): along the street, or straight there. Round 18: by car, along the street too.
function via(from, to, l = null) {
  const there = places[to];
  if (from === street || !there) return null;
  // Round 23: the town and the shops are next to each other; from the town home is along the street.
  const town = places.town;
  if (town && ((from === town && inTown(there)) || (inTown(from) && there === town))) return 'street';
  if (inTown(from) && drives(to, l)) return 'street';
  if (inTown(there) && drivesHome(from, l)) return 'street';
  // Round 21: the shops are past the end of the street.
  const shops = places.shops;
  if (shops && ((inTown(from) && there === shops) || (from === shops && inTown(there)))) return 'street';
  return (inTown(from) && (inTown(there) || there === park)) || (from === park && inTown(there)) ? 'street' : null;
}
// A For sale board is walked round while it is up.
const signStands = (id, sign) => street.grid.stand(`sale${id}`, sign.visible ? new THREE.Box3().setFromObject(sign) : null);
for (const [id, sign] of street.street.signs) signStands(id, sign);
// The name boards over the houses (who lives there, a party, for sale, yours) and the balloons at a party's gate.
function streetTick() {
  if (view !== street) return;
  for (const f of street.street.fronts) {
    const label = street.street.labels.get(f.id), h = houseById(f.id), mine = homeFront() === f.id;
    const party = mine ? !!homeParty : !!h && partyAt(f.id);
    street.street.balloons.get(f.id).visible = party;
    const sign = street.street.signs.get(f.id);
    if (sign && sign.visible !== (!mine && h?.kind === 'sale')) sign.visible = !sign.visible, signStands(f.id, sign);
    if (mine) label.set(`${party ? '🎉' : '🏠'} ${f.no} · ${t('place.home')}`, '#2f6b4f');
    else if (!h) label.set(`🏢 ${f.no} · ${t('street.flats', { street: streetName() })}`, '#56636e');
    else if (h.kind === 'sale') label.set(`🪧 ${f.no} · ${houseName(h)} · ${t('ui.cost', { cost: h.price })}`, '#b5473c');
    else label.set(`${party ? '🎉' : '🏡'} ${f.no} · ${houseTitle(f.id)}`, party ? '#7a4ab0' : '#3a6a9a');
  }
  // Round 16, phase 4.2: the notice board's, with how much is new.
  street.street.board?.set(`📰 ${t('news.board')}${townLife.unread ? ` · ${t('news.unread', { n: townLife.unread })}` : ''}`, townLife.unread ? '#b5473c' : '#56636e');
}
// What a house's door offers, for the one you look after (who may be at home, or anywhere: they walk round).
function openDoorMenu(item, x, y) {
  const id = item.use.front, f = street.street.fronts.find((g) => g.id === id), h = houseById(id), who = sel;
  const rows = [];
  const btn = (key, label, on = true, note = '') => `<button data-${key} ${on ? '' : 'disabled'}>${label}${note ? `<span class="gain">${note}</span>` : ''}</button>`;
  let head;
  if (homeFront() === id) {
    head = `🏠 ${t('place.home')}<small>${f.no} ${streetName()}</small>`;
    rows.push(btn('home', `🏠 ${t('street.goIn')}`, who.place !== home));
  } else if (!h) {
    head = `🏢 ${t('street.flats', { street: streetName() })}<small>${f.no} ${streetName()}</small>`;
    rows.push(btn('none', t('street.movedOut'), false));
  } else if (h.kind === 'sale') {
    const cost = buyCost(id);
    head = `🪧 ${houseName(houseById(id))}<small>${f.no} ${streetName()} · ${t('town.forSale')} · ${t('town.size', SIZES[h.size])}</small>`;
    rows.push(btn('visit', `👀 ${t('town.look')}`, who.place !== places[id]), btn('buy', `🏡 ${t('ui.sale.buy')}`, household.money >= cost, t('ui.cost', { cost: Math.max(0, cost) })));
  } else {
    const v = visitState(id), party = partyAt(id), living = residentsOf(id);
    const tots = babiesAt(id).map((b) => b.name);
    head = `${party ? '🎉' : '🏡'} ${houseTitle(id)}<small>${f.no} ${streetName()}${living.length ? ` · ${living.map((l) => l.name).join(', ')}` : ''}${tots.length ? ` 👶 ${tots.join(', ')}` : ''}</small>`;
    const label = party ? (invited(id) ? `🎉 ${t('street.party')}` : `🙊 ${t('street.crash')}`) : `🚪 ${t('street.knock')}`;
    const here = who.place === places[id];
    rows.push(btn('visit', label, v.ok && !here, here ? '' : v.ok ? '' : t(`town.why.${v.why}`)));
  }
  rows.push(btn('town', `🗺️ ${t('ui.town.map')}`));
  $('menu').innerHTML = `<div class="with">${head}</div>${rows.join('')}`;
  const on = (key, fn) => {
    const b = $('menu').querySelector(`[data-${key}]`);
    if (b) b.onclick = () => (($('menu').hidden = true), fn());
  };
  on('home', () => who.command(GO_HOME));
  on('visit', () => goVisit(id));
  on('buy', () => openBuy(id));
  on('town', () => openTown());
  showMenu(x, y, rows.length + 1);
}
// At home to visit now: awake, not at work, not round somewhere else.
// Round 16, phase 5.3: by the career's own days (the café works Wednesday to Sunday); the office's as it was.
const workDayNow = (l) => l.job && careerOf(l.job).days.includes(weekday(minutes)) && (minutes % 1440) >= Math.min(8 * 60, careerOf(l.job).leave) && (minutes % 1440) < careerOf(l.job).ends;
function homeNow(l) {
  if (!l.house || l.shift || !awake(minutes) || workDayNow(l)) return false;
  return !(l.present && l.place !== places[l.house]);
}
// Can someone go round now? { ok, why } — the town card says why not.
function visitState(id) {
  const h = houseById(id);
  if (owned(id)) return { ok: false, why: 'yours' };
  if (h.kind === 'sale') return { ok: true, why: 'sale' };
  const living = residentsOf(id);
  if (!living.length) return { ok: false, why: 'nobody' };
  if (!awake(minutes)) return { ok: false, why: 'asleep' };
  if (partyAt(id)) return { ok: true, why: 'party' };
  if (living.some(homeNow)) return { ok: true, why: 'home' };
  // Round somewhere else (at a party, or at yours), or at work.
  return { ok: false, why: living.some((l) => l.shift || workDayNow(l)) ? 'atWork' : 'out' };
}
// The parties: an evening at one of the lived-in houses (town.mjs PARTY), and who is invited.
const livedIn = () => HOUSES.filter((h) => h.kind === 'lived' && residentsOf(h.id).length).map((h) => h.id);
// Round 16, phase 3: a birthday party you said yes to (events.mjs) is tonight's party.
const askedParty = () => (deck.party?.day === Math.floor(minutes / 1440) && residentsOf(deck.party.id).length ? deck.party.id : null);
const partyToday = () => (colleaguesIn ? askedParty() ?? partyHouse(minutes, livedIn()) : null);
const partyAt = (id) => partyNow(minutes) && partyToday() === id;
const invited = (id) => askedParty() === id || residentsOf(id).some((r) => lives.some((l) => bondOf(l, r).friendship >= INVITED));
// Who else comes: the household's best friends among everyone else who is free, a few of them.
function partyGuests(id) {
  const best = (l) => Math.max(...lives.map((h) => bondOf(h, l).friendship));
  return npcs().filter((l) => l.house !== id && !l.shift && !guests.some((g) => g.life === l)).sort((a, b) => best(b) - best(a) || a.who - b.who).slice(0, PARTY.guests);
}
// Someone in view (they live there, or came to the party), or not.
// At a party (`party`), they come fed, rested and in the mood for fun and company: they dance, chat and joke, not study
// or cook dinner in someone else's kitchen.
function appear(l, p, inside = true, party = false) {
  if (l.doing) l.stop('away');
  l.queue = [];
  l.present = true;
  for (const id of Object.keys(l.needs)) l.needs[id] = Math.max(l.needs[id], 60 + Math.random() * 30);
  if (party) Object.assign(l.needs, { energy: Math.max(l.needs.energy, 85), hunger: Math.max(l.needs.hunger, 75), fun: 25 + Math.random() * 15, social: 25 + Math.random() * 15 });
  l.arrive(p, null, inside);
  if (inside) l.sim.position.copy(p.freeSpot(npcs().indexOf(l) + 1));
}
function vanish(l) {
  if (l.doing) l.stop('away');
  l.queue = [];
  l.travel('away');
}
function sendHome(l, key) {
  if (l.doing && l.doing.by !== 'job') l.stop('home');
  l.queue = l.queue.filter((e) => e.by === 'job');
  l.queue.unshift({ offer: GO_HOME, by: 'self' });
  if (key) toast(t(key, { name: l.name }));
}
// Arriving somewhere (Life `onArrive`): a welcome at a friend's, a party's welcome (or a gatecrasher's), a house to buy.
function arrived(l, p, from = null) {
  // Round 18: off in the car.
  if (lives.includes(l)) {
    const drove = droveOff(l, p, from);
    // Round 23: into the town, at the wheel or on foot; and straight to the street in the car (nowhere further to go).
    if (p === places.town && p) driving.came(l, from, drove);
    else if (p === street && from && drivesHome(from, l)) parking(l, from, p, () => l.sim.finish());
  }
  // Round 16: where they have been (wants, dreams).
  if (lives.includes(l)) l.count(`go.${p === park ? 'park' : p === office ? 'office' : p === street ? 'street' : p === places.shops ? 'shops' : p === places.town ? 'town' : p === home ? 'home' : p.work ?? 'house'}`);
  if (p === home && lives.includes(l)) broughtHome(l);
  if (!lives.includes(l) || !p.house || p === home) return;
  l.visitOver = false;
  const id = p.house, h = houseById(id);
  if (h.kind === 'sale') return toast(t('ui.sale.look', { name: l.name, house: houseTitle(id), price: h.price }));
  const host = residentsOf(id).find(homeNow) ?? residentsOf(id)[0];
  if (!host) return;
  // Round 16, phase 5.2: come to do the odd job.
  if (l.oddJob === id && household.side?.oddJob?.house === id && !household.side.oddJob.done) l.queue.unshift({ offer: ODD_JOB, by: 'you' });
  l.oddJob = null;
  // Round 16, phase 4: saying hello to someone new in the street (a wish the news gives).
  if (residentsOf(id).some((r) => r.newcomer != null && Math.floor(minutes / 1440) + 1 - r.newcomer <= 7)) l.count('welcome');
  if (partyAt(id)) {
    const asked = invited(id);
    bondOf(l, host).friendship += asked ? 3 : -3;
    l.addMoodlet(asked ? 'party' : 'gatecrasher');
    l.count('party');
    toast(t(asked ? 'ui.party.welcome' : 'ui.party.crash', { name: l.name, host: host.name }));
  } else toast(t('ui.visit.welcome', { name: l.name, host: host.name }));
}
// Every step: who is where in the town. A house with someone from the household in it has its people in view (and,
// during its party, the guests); the others are out of sight. Late at night everyone is sent home.
let partyNoted = -1;
function townTick() {
  if (!colleaguesIn) return;
  const day = Math.floor(minutes / 1440), host = partyToday();
  // The day's invitation (once a day, from 09:00): who is having a party, and whether you're asked.
  if (host && partyNoted !== day && (minutes % 1440) >= 9 * 60 && (minutes % 1440) < PARTY.to) {
    partyNoted = day;
    toast(t(invited(host) ? 'ui.party.invite' : 'ui.party.notInvited', { house: houseTitle(host), from: hhmm(PARTY.from) }));
  }
  for (const h of HOUSES) {
    const p = places[h.id];
    if (!p || p === home) continue;
    const party = partyAt(h.id);
    if (p.decor) p.decor.visible = party;
    else if (party) (p.decor = partyDecor(p.bounds.w, p.bounds.d)), p.group.add(p.decor);
    if (h.kind !== 'lived') continue;
    const visitors = lives.filter((l) => l.present && l.place === p);
    const want = new Set();
    if (visitors.length) {
      for (const r of residentsOf(h.id)) if (homeNow(r)) want.add(r);
      // Round 16, phase 4.4: no more drawn in one place than DRAWN.most (townlife.mjs); the other guests stay data.
      if (party) for (const g of partyGuests(h.id).slice(0, Math.max(0, DRAWN.most - visitors.length - want.size))) want.add(g);
    }
    for (const n of npcs()) {
      const here = n.present && n.place === p;
      if (here && !want.has(n) && !n.shift) vanish(n);
      else if (!here && want.has(n) && !n.present) appear(n, p, n.house === h.id, party);
    }
    // Bedtime: the visitors go home (once each: you can send them back). The party's last evening says so.
    if (party) p.partyDay = Math.floor(minutes / 1440);
    if (!awake(minutes)) for (const l of visitors) if (!l.visitOver) (l.visitOver = true), sendHome(l, p.partyDay === Math.floor((minutes - 60) / 1440) ? 'ui.party.over' : 'ui.visit.late');
    // A house the town changed while someone was in it (townlife.mjs): built again once they have gone.
    if (p.stale && !inUse(p)) dropHouse(h.id);
  }
  guestsTick();
  townLifeTick();
  reachTick();
  calendarTick();
}
// ---- the town lives without you (round 16, phase 4; townlife.mjs) ----
// Once a game day, at 03:00 (TOWNLIFE.at), the town's day is played out as data: nobody is drawn and no animation
// runs (the people out of sight are Lives with no body updated, as the colleagues are off work). The first day starts
// the bonds between the town's people; each day after that, `dayOfTown`. What changed is then made true here: a
// house's inside is built again the next time someone goes (with the beds of whoever lives there now), the street's
// boards follow the houses (streetTick), and a newcomer is made (a body, hidden until met, as the neighbours are).
const arriving = new Map(); // who → { house, dream, traits, likes }: a newcomer whose body is still being made
const inUse = (p) => view === p || everyone.some((l) => l.present && l.place === p);
function dropHouse(id) {
  const p = places[id];
  if (!p || p === home) return;
  if (inUse(p)) return void (p.stale = true);
  scene.remove(p.group);
  for (const l of everyone) if (l.home && p.items.includes(l.home)) l.home = null;
  delete places[id];
}
// Who could move to town: the twelve people, less the household, the town, the nanny, and whoever is on the way (one
// woman kept back for a nanny not yet needed, as loadNeighbours does).
function townPool() {
  const taken = new Set([...lives, ...npcs(), ...(nanny ? [nanny] : [])].map((l) => l.who));
  for (const n of arriving.keys()) taken.add(n);
  const free = [...Array(12).keys()].filter((n) => !taken.has(n));
  const woman = (n) => /^Female/.test(folk.cast[n]?.name ?? '');
  return { pool: free, keepWoman: !nanny && free.filter(woman).length === 1 ? free.find(woman) : null };
}
function townLifeTick() {
  if (!townLifeOn || !neighboursIn || moving) return;
  const today = Math.floor(minutes / 1440) + 1, target = (minutes % 1440) >= TOWNLIFE.at ? today : today - 1;
  // A new game, or a save from before phase 4: the town starts living from today (no days played out behind you).
  if (townLife.day == null) townLife.day = target;
  while (townLife.day < target) playTownDay(++townLife.day);
}
function playTownDay(day) {
  if (!townLife.started) {
    startTown(npcs(), townDice(TOWN.seed, 6999));
    townLife.started = true;
  }
  const { pool, keepWoman } = townPool();
  // Never the household's home, a house one of them is in, or one a newcomer is moving into.
  const mine = (id) => owned(id) || (places[id] && inUse(places[id])) || [...arriving.values()].some((a) => a.house === id);
  const out = dayOfTown({ day, people: npcs(), household: lives, houses: HOUSES, mine, still: (l) => l.present, pool, keepWoman, babies: townLife.babies, lastNew: townLife.lastNew, nameOf: (n) => NAMES[n] }, townDice(TOWN.seed, 7000 + day));
  for (const l of out.moved) l.home = null;
  for (const id of out.houses) dropHouse(id);
  if (out.newcomer) {
    townLife.lastNew = day;
    out.news.find((n) => n.key === 'news.welcome').vars.dream = out.newcomer.dream;
    welcome(out.newcomer, day);
  }
  for (const n of out.news) tellNews(n, day);
  save();
  return out;
}
// Someone new in the street: one of the twelve, with their own traits, likes and dream; a body, hidden until met.
async function welcome({ who, house, traits, likes, dream }, day) {
  arriving.set(who, { house, dream, traits, likes });
  townLife.arrived[who] = day;
  const l = await makeSim(who, park, 40 + who, { household: { money: 0 } });
  Object.assign(l, { homePlace: null, present: false, house, freeWill: true, traits, likes, dream, newcomer: day });
  l.sim.group.visible = false;
  makeBubble(l);
  neighbours.push(l);
  arriving.delete(who);
  save();
}
// The notice board's news (4.2). Someone the household is Friends with: told, and glad for them (a moodlet). Someone
// new: everyone hears, and a wish to go round and say hello (not for the shy).
const GLAD = ['news.birthday', 'news.sweethearts', 'news.inLove', 'news.married', 'news.baby', 'news.bestFriends', 'news.newHome', 'news.bigger'];
const newsText = (n) => t(n.key, { ...n.vars, dream: n.vars.dream ? t(`goal.${n.vars.dream}`) : '', event: n.vars.event ? t(n.vars.event) : '', where: n.vars.where ? t(n.vars.where) : '' });
function tellNews(n, day) {
  townLife.news.unshift({ day, icon: n.icon, key: n.key, vars: { ...n.vars }, who: [...n.who] });
  townLife.news.length = Math.min(townLife.news.length, TOWNLIFE.news);
  townLife.unread = Math.min(TOWNLIFE.news, townLife.unread + 1);
  const known = npcs().filter((o) => n.who.includes(o.name));
  const knows = lives.filter((h) => known.some((o) => (peekBond(h, o)?.friendship ?? 0) >= INVITED));
  if (GLAD.includes(n.key)) for (const h of knows) h.addMoodlet('gladForThem');
  if (knows.length || n.key === 'news.welcome' || n.key === 'news.townEvent') toast(`📰 ${newsText(townLife.news[0])}`);
  if (n.key === 'news.welcome' && aimsOn) for (const h of lives) if (!h.traits?.includes('shy')) giveWant(h, 'welcome');
}
// A wish given (not rolled): in the place of the oldest, for two days.
function giveWant(l, id) {
  l.wants = (l.wants ?? []).filter((w) => w.id !== id);
  if (l.wants.length >= WANT_SLOTS) l.wants.shift();
  l.wants.push({ id, until: minutes + 2 * WANT_LASTS });
}
// ---- the town comes to you (round 16, phase 4.3; townlife.mjs REACH) ----
// Someone there with the Sim you play starts something with them now and then, by their traits and the bond. Gentle:
// a look every REACH.every game minutes, a gap between two, a few a day; never with a card open (a question at a
// work station), never at work's own business, asleep, busy with something you asked or on the way somewhere.
let reachAt = 0;
const reached = new Map(); // a household Sim → { day, n, last }
function reachTick() {
  if (!townLifeOn || card || minutes < reachAt) return;
  reachAt = minutes + REACH.every;
  const day = Math.floor(minutes / 1440);
  for (const you of lives) {
    if (!you.present || you.card || you.doing?.by === 'job' || you.doing?.by === 'you' || you.doing?.other) continue;
    const st = reached.get(you)?.day === day ? reached.get(you) : { day, n: 0, last: -1e9 };
    reached.set(you, st);
    if (st.n >= REACH.perDay || minutes - st.last < REACH.gap) continue;
    for (const them of npcs()) {
      if (!them.present || them.place !== you.place || them.critical || them.card || them.doing?.other || (them.doing && them.doing.by !== 'self')) continue;
      if (you.busyFor(them) || Math.random() >= REACH.chance * sociable(them)) continue;
      // Married to someone else (than the other one): no flirting, from them or with them.
      const married = (p) => {
        const s = spouseOf(p, everyone);
        return !!s && s !== (p === them ? you : them);
      };
      const ix = pickReach(them, you, bondOf(them, you), { married, lockOf, interactionById }, Math.random);
      if (!ix) continue;
      if (them.doing) them.stop('other');
      them.queue = them.queue.filter((e) => e.by === 'job');
      them.start({ offer: ix, other: you, by: 'self', why: 'social' });
      them.think(ix.hearts ?? ix.icon, `action.${ix.id}`);
      toast(t(`ui.reach.${ix.id}`, { a: them.name, b: you.name }));
      st.n++;
      st.last = minutes;
      window.__life.lastReach = { from: them.name, to: you.name, ix: ix.id, at: minutes };
      break;
    }
  }
}
// The babies of the town who live in a house (with their parents).
const babiesAt = (id) => townLife.babies.filter((b) => residentsOf(id).some((r) => b.parents.includes(r.name)));
// Friends round to yours (the phone, "Who lives here"): at the door a little later, a while with you, then home.
// A party at home: everyone the household is Friends with.
function inviteOver(other, quiet = false, stay = GUEST.stays) {
  if (lives.includes(other) || guests.some((g) => g.life === other)) return false;
  if (!awake(minutes) || other.shift || workDayNow(other)) {
    if (!quiet) toast(t('ui.guest.cant', { name: other.name }));
    return false;
  }
  guests.push({ life: other, comesAt: minutes + GUEST.comes + (quiet ? Math.random() * 25 : 0), until: minutes + GUEST.comes + stay, arrived: false });
  if (!quiet) toast(t('ui.guest.asked', { name: sel.name, other: other.name }));
  return true;
}
// Round 18: `paid` (a party note's: paid when it was pinned), `extra` (who said they'd come: people's numbers).
async function throwParty(who = sel, { paid = false, extra = [] } = {}) {
  if (homeParty || (!paid && household.money < HOME_PARTY.cost)) return;
  await loadNeighbours();
  const friends = npcs().filter((l) => extra.includes(l.who) || lives.some((h) => bondOf(h, l).friendship >= INVITED));
  if (!paid) household.money -= HOME_PARTY.cost;
  // Christmas mode: a Christmas party (paper chains and baubles, Santa hats: `winterTick`).
  homeParty = { until: minutes + HOME_PARTY.minutes, decor: partyDecor(home.bounds.w, home.bounds.d, { christmas: xmas }), christmas: xmas };
  home.group.add(homeParty.decor);
  for (const l of lives) if (l.present && l.place === home) l.addMoodlet(xmas ? 'xmasParty' : 'party');
  who.count('hostParty');
  milestone('🥳', birthdayToday(who) ? 'diary.birthdayParty' : 'diary.party', { name: who.name });
  const came = friends.filter((f) => inviteOver(f, true, HOME_PARTY.minutes));
  toast(t(came.length ? (xmas ? 'xmas.party' : 'ui.party.home') : 'ui.party.homeNobody', { n: came.length }));
  save();
}
function guestsTick() {
  const someone = lives.some((l) => l.present && l.place === home);
  if (homeParty && (minutes >= homeParty.until || !awake(minutes))) {
    homeParty.decor.removeFromParent();
    homeParty = null;
    toast(t('ui.party.homeOver'));
  }
  for (const g of [...guests]) {
    const l = g.life;
    const over = minutes >= g.until || !awake(minutes) || (g.arrived && !someone);
    if (over) {
      if (l.present && l.place === home) {
        if (l.doing) l.stop('home');
        l.queue = [GO_AWAY].map((offer) => ({ offer, by: 'self' }));
        if (someone) toast(t('ui.guest.bye', { name: l.name }));
      }
      guests.splice(guests.indexOf(g), 1);
      continue;
    }
    // Round 16, phase 4.4: not past DRAWN.most at home (they come in when someone goes).
    const full = everyone.filter((o) => o.present && o.place === home).length >= DRAWN.most;
    if (!g.arrived && !full && minutes >= g.comesAt && someone && !l.shift && !(l.present && l.place !== home && lives.some((h) => h.present && h.place === l.place))) {
      g.arrived = true;
      appear(l, home, false, !!homeParty);
      toast(t('ui.guest.here', { name: l.name }));
    }
  }
}
// ---- a bigger home: an extension, or a house bought (round 14) ----
// The household's furniture goes with them: what stood against a wall stands against the same wall (it moves with it),
// the rest keeps its place in the room as the room grows (the TV in front of the sofa); then the nearest place it fits;
// what fits nowhere goes in the boxes.
// `v` along a wall `half` from the middle, in a room growing to `next`: a metre from the wall or nearer, with the wall.
const along = (v, half, next) => (Math.abs(v) >= half - 1.0 ? v + Math.sign(v) * (next - half) : v * (next / half));
// The babies go in their cots. Everyone at home stops what they were doing and stands by the new front door.
async function fitSpot(s, e, tries = 3) {
  const at = async (x, z, turn) => (home.fits(await measure(srcOf(s), x, z, turn, e.width ? { width: e.width } : s.fit, s.use ? { ...s.use } : null)).ok ? { x, z, turn } : null);
  const first = await at(e.x, e.z, e.turn ?? 0);
  if (first) return first;
  // A few centimetres first: the flat's own things stood a little into its walls (they were never fitted).
  for (const d of [0.05, 0.1, 0.15, 0.2, 0.3])
    for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ok = await at(e.x + dx * d, e.z + dz * d, e.turn ?? 0);
      if (ok) return ok;
    }
  for (let r = 0.5; r <= tries; r += 0.5)
    for (let k = 0; k < 8 * r; k++) {
      const a = (k / (8 * r)) * Math.PI * 2;
      for (const turn of [e.turn ?? 0, (e.turn ?? 0) + Math.PI / 2]) {
        const ok = await at(Math.round((e.x + Math.cos(a) * r) * 4) / 4, Math.round((e.z + Math.sin(a) * r) * 4) / 4, turn % (Math.PI * 2));
        if (ok) return ok;
      }
    }
  return null;
}
let moving = false;
async function rehome(st) {
  if (moving) return;
  moving = true;
  const was = speed;
  setSpeed(0);
  $('loading').textContent = t('ui.moving');
  const old = home, from = old.bounds;
  const p = await buildHomePlace(st);
  // Stop what anyone is doing with the old home's things.
  const there = everyone.filter((l) => l.present && l.place === old);
  for (const l of there) if (l.doing && l.doing.by !== 'job') l.stop('move');
  for (const l of everyone) l.queue = l.queue.filter((e) => !e.item || !old.items.includes(e.item));
  const van = furniture.splice(0).map((e) => ({ e, owner: e.item.owner ?? null, twinOwner: e.item.twin?.owner ?? null, baby: e.item.baby ?? null, pet: e.item.pet ?? null }));
  for (const l of everyone) if (l.home && old.items.includes(l.home)) l.home = null;
  scene.remove(old.group);
  // The house bought may be the one they are looking round (bought at its own front door): whoever is in it comes into
  // the new home, and the view with them. Its old names go (it is `home` now; the home left is for sale again).
  const looking = places[st.id] && places[st.id] !== old ? places[st.id] : null;
  const visitors = looking ? everyone.filter((l) => l.present && l.place === looking) : [];
  for (const l of visitors) if (l.doing && l.doing.by !== 'job') l.stop('move');
  if (looking) scene.remove(looking.group);
  for (const k of Object.keys(places)) if (k !== 'home' && (places[k] === old || places[k] === looking)) delete places[k];
  home = places.home = p;
  for (const l of everyone) if (l.homePlace === old) l.homePlace = p;
  homeState = { ...st };
  const to = p.bounds;
  const boxed = [];
  // The cots first (a baby must have one), then the beds, then the rest.
  const order = [...van].sort((a, b) => (b.baby ? 2 : b.e.id.match(/bed/i) ? 1 : 0) - (a.baby ? 2 : a.e.id.match(/bed/i) ? 1 : 0));
  for (const { e, owner, twinOwner, baby, pet } of order) {
    const s = kindOf(e.id), want = { ...e, x: along(e.x, from.w / 2, to.w / 2), z: along(e.z, from.d / 2, to.d / 2) };
    // A cot, a camp bed or a pet's basket is never boxed: somewhere nearer the middle if not where it was.
    const spot = (await fitSpot(s, want)) ?? (baby || pet || e.id === 'campBed' ? await fitSpot(s, { ...want, x: 0, z: 0 }, 6) : null);
    if (!spot) {
      if (e.id !== 'campBed' && e.id !== 'cot' && e.id !== 'petBed') boxed.push(e.id), storage.push(e.id), e.base && boxedBase.push(e.id);
      continue;
    }
    const item = await placeExtra({ ...e, ...spot });
    if (owner) (item.owner = owner), (owner.home = item);
    if (twinOwner && item.twin) (item.twin.owner = twinOwner), (twinOwner.home = item.twin);
    if (baby) addBaby(baby, item), home.group.add(baby.mesh);
    if (pet) rebed(pet, item, true);
  }
  for (const l of [...there, ...visitors]) l.arrive(p, null, true);
  if (view === old || view === looking || there.includes(sel) || visitors.includes(sel)) (view = null), setView(p);
  $('loading').textContent = '';
  moving = false;
  setSpeed(was);
  save();
  return boxed;
}
async function extendHome() {
  const next = homeState.size + 1, cost = EXTENSION[next];
  if (!SIZES[next] || household.money < cost) return;
  household.money -= cost;
  const boxed = await rehome({ ...homeState, size: next, paid: homeState.paid + cost });
  toast(t('ui.extend.done', { w: SIZES[next].w, d: SIZES[next].d }));
  milestone('📐', 'diary.extended', { w: SIZES[next].w, d: SIZES[next].d });
  if (boxed?.length) toast(t('ui.move.boxed', { n: boxed.length }));
}
// Buying a house: the one you live in now is sold for what it cost you (the flat is rented: nothing back).
const buyCost = (id) => houseById(id).price - homeState.paid;
async function buyHouse(id) {
  const h = houseById(id);
  if (h.kind !== 'sale' || owned(id) || household.money < buyCost(id)) return;
  household.money -= buyCost(id);
  const boxed = await rehome({ id, size: h.size, paid: h.price });
  toast(t('ui.move.done', { house: houseName(houseById(id)) }));
  milestone('🔑', 'diary.moved', { house: houseName(houseById(id)) });
  if (boxed?.length) toast(t('ui.move.boxed', { n: boxed.length }));
}

// The clock: game minutes since midnight of day 1.
const [h0, m0] = (params.get('start') ?? '07:30').split(':').map(Number);
let minutes = saved?.minutes ?? h0 * 60 + m0;
let speed = Number(params.get('speed') ?? 1);
// ---- the calendar (round 16, phase 6; calendar.mjs) ----
// On in a game; on a test URL only with ?calendar=1, ?season=<spring|summer|autumn|winter> (today its first day) or
// ?date=<1 to 28> (today that day of the year; on a test URL the weekday stays the game's own, so it may not match).
// `calendar`: `start` (the day of the year the game began on: a new game's by the town's dice, the first day of a
// season, so every season begins on a Monday; a save from before phase 6 is in spring's first week the day it loads,
// on the same weekday), `told` (the season last announced), `day` (the last day its birthdays were done), `outing`
// (the last weekend day of an outing), `cake` (the year each one last had a birthday cake), `events` (each town
// event's: the game day it was advertised for, the day it was told, who went and who entered, by day).
const today0 = Math.floor(minutes / 1440);
if (seasonForced || dateForced != null) calendar.start = startFor(today0, dateForced ?? yearDayOf(seasonForced, 1));
else if (calendar.start == null) calendar.start = saved ? startFor(today0, today0 % CALENDAR.seasonDays) : rollStart(TOWN.seed ? townDice(TOWN.seed, 7999) : Math.random);
const dateNow = () => dateOf(Math.floor(minutes / 1440), calendar.start);
// Christmas mode: winter, whatever week of the game's year it is (the clock, the weather, the season's things to do).
const seasonNow = () => (calendarOn ? (xmas ? 'winter' : dateNow().season) : null);
const weekendNow = () => calendarOn && isWeekend(weekday(minutes));
const yearKey = () => `${dateNow().year}`;
// The day's date for the clock: "🌸 Spring 3".
const dateText = () => {
  const d = dateNow(), season = seasonNow();
  return t('season.date', { icon: seasonById(season).icon, season: t(`season.${season}`), n: d.dayOfSeason });
};
// Round 16, phase 6.2: everyone's birthday, a day of the year. The town's people's (and the flatmate's, and anyone who
// moves in) by the town's dice, so the same town has the same birthdays; the Sim you made, as chosen on that screen.
// A save from before phase 6: the town's roll for each of them. ?birthday=today (or 1 to 28) on a test URL: the first
// Sim's is today (that day). Nobody gets older: a birthday is cake, presents and friends.
const npcBirthday = (who) => rollBirthday(townDice(TOWN.seed, 300 + who));
const birthdayOf = (l) => (Number.isInteger(l.birthday) ? l.birthday : npcBirthday(l.who));
if (calendarOn) {
  const asked = params.get('birthday');
  if (!saved && Number.isInteger(start?.birthday)) lives[0].birthday = start.birthday;
  if (asked) lives[0].birthday = asked === 'today' ? dateNow().yearDay : Math.max(1, Math.min(YEAR_DAYS, Number(asked) || 1)) - 1;
  for (const l of lives) l.birthday = birthdayOf(l);
}
const birthdayToday = (l) => calendarOn && birthdayOf(l) === dateNow().yearDay;
// Is it the birthday of someone in the household today (the cake and the party are there: actions.mjs `birthday`)?
const birthdayHere = () => lives.some(birthdayToday);
// Day 1 is a Monday (work.mjs: the work days are Monday to Friday).
const clockText = () => `${t('ui.day', { day: Math.floor(minutes / 1440) + 1, weekday: t(`day.${weekday(minutes)}`) })} · ${hhmm(minutes)}`;
const SPEED_ICONS = ['⏸', '▶', '⏩', '⏭'];
$('speeds').innerHTML = SPEEDS.map((_, i) => `<button data-speed="${i}" title="${t(i ? `ui.speed.${i}` : 'ui.speed.pause')}">${SPEED_ICONS[i]}</button>`).join('');
const setSpeed = (i) => {
  speed = i;
  for (const b of $('speeds').children) b.classList.toggle('on', Number(b.dataset.speed) === i);
};
for (const b of $('speeds').children) b.onclick = () => setSpeed(Number(b.dataset.speed));
setSpeed(speed);
addEventListener('keydown', (e) => {
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName ?? '')) return;
  if (placing) {
    if (e.key === 'r' || e.key === 'R') turnPlacing();
    if (e.key === 'Escape') stopPlacing();
    return;
  }
  if (card) return; // a card is open: the game waits for it
  if (driving.key(e, true)) return; // round 23: at the wheel
  if (e.key === 'Escape') return homeMode ? setHomeMode(null) : ($('menu').hidden = true), menus.close();
  if (e.key === ' ') setSpeed(speed ? 0 : 1);
  if (['1', '2', '3'].includes(e.key)) setSpeed(Number(e.key));
});

// Day and night: the sky, the sun and a lamp that comes on in the evening at home, from the clock.
// Round 11: the sun crosses the sky (east in the morning, west in the evening, warmer and lower at either end), so the
// shadows turn through the day; the sky's colours and the haze follow the hour.
const sunWarm = new THREE.Color(0xffb27a), sunNoon = new THREE.Color(0xfff2dd), sunOffset = new THREE.Vector3();
function light() {
  const hour = (minutes % 1440) / 60;
  const day = daylight(hour); // 0 at night, 1 from 8 to 19
  const arc = THREE.MathUtils.clamp((hour - 6) / 15, 0, 1) * Math.PI; // 0 at 06:00, π at 21:00
  const high = Math.sin(arc);
  sunOffset.set(Math.cos(arc) * 7, 6 + 5 * high, 6);
  skyDome.update(hour, camera, sunOffset);
  // Round 16, phase 3.4: grey for rain and snow (not at night: it is dark anyway), and less sun.
  const wl = WEATHER[weatherNow()].look;
  greySky(skyDome.uniforms, wl.grey * day, wl.grey);
  scene.fog.color.copy(skyDome.uniforms.horizon.value);
  sky.intensity = 0.45 + 0.95 * day;
  sun.intensity = 2.2 * day * wl.sun;
  sun.color.copy(sunWarm).lerp(sunNoon, Math.min(1, high * 1.6));
  for (const m of shiny) m.envMapIntensity = 0.25 + 0.6 * day;
  lamp.intensity = view.house ? 6 * (1 - day) : 0;
  // Round 21: a shop's lights, over whoever is in it.
  const lit = view.shops && view.shops.now ? sel.sim.position : null;
  lamp.position.set(lit ? lit.x : -0.5, lit ? 2.7 : 2.3, lit ? lit.z + 0.6 : 0.3);
  if (lit) lamp.intensity = 3 + 7 * (1 - day);
  // Round 16, phase 3: a power cut at home, after dark: no lamp, and dimmer.
  if (deck.powerOff > minutes && view === home) (lamp.intensity = 0), (sky.intensity *= 0.35 + 0.65 * day);
}

// ---- where: the places, and who is in each. You see the one the Sim you look after is in ----
const PLACE_ICONS = { home: '🏠', office: '🏢', park: '🌳', street: '🏘️', cafe: '☕', vet: '🐾' };
let followed = null; // the place sel was in last frame: when it changes, the view goes with them
// Round 21: the shops (built the first time someone goes).
let shopsMade = null;
function shopsPlace() {
  return (shopsMade ??= (async () => {
    const p = await buildPlace('lifeShops');
    shine(p);
    scene.add(p.group);
    p.group.visible = false;
    places.shops = p;
    shopping.ready(p);
    return p;
  })());
}
// Round 23: the town's streets (streets.mjs), built the first time someone goes, too.
let townMade = null;
function townPlace() {
  return (townMade ??= (async () => {
    const p = await buildPlace('lifeTown');
    shine(p);
    scene.add(p.group);
    p.group.visible = false;
    places.town = p;
    driving.ready(p);
    if (wet != null) wetPuddles(p.items, wet);
    return p;
  })());
}
const placeReady = (id) => (id === 'shops' ? shopsPlace() : id === 'town' ? townPlace() : null);
// Round 21: the "Go out" panel. Where the one you look after can go, and who of the household is there now.
let placesShown = null;
function renderPlaces() {
  if (menus.open !== 'out') return;
  const at = (p) => lives.filter((l) => l.present && l.place === p).map((l) => l.name).join(', ');
  const busy = !!sel.shift || sel.doing?.by === 'job' || !sel.present;
  const here = sel.place;
  const tile = (id, icon, title, note = '', on = true) => `<button data-go="${id}" ${on && !busy ? '' : 'disabled'}><span class="icon">${icon}</span><b>${title}</b><small>${note}</small></button>`;
  const html = [
    tile('shops', '🛍️', t('place.shops'), at(places.shops), here !== places.shops),
    // Round 23: the town, on foot or (with a car outside) at the wheel.
    tile('town', '🗺️', t(household.car && car.where === 'home' && inTown(here) ? 'ui.out.townWalk' : 'place.town'), at(places.town) || t('ui.out.town.does'), here !== places.town),
    household.car && car.where === 'home' && (inTown(here) || here === street) ? tile('drive', '🚗', t('ui.out.townDrive'), t(`car.${household.car.kind}`)) : '',
    tile('park', '🌳', t('place.park'), at(park), here !== park),
    tile('street', '🏘️', t('ui.out.street'), at(street) || streetName(), here !== street),
    tile('friend', '🚪', t('ui.out.friend'), partyToday() && (minutes % 1440) < PARTY.to ? `🎉 ${t('town.partyTonight', { from: hhmm(PARTY.from) })}` : ''),
    here !== home ? tile('home', '🏠', t('ui.out.home'), at(home)) : '',
    tile('sale', '🪧', t('ui.out.sale'))
  ].join('') + (busy ? `<p class="lead">${t('ui.out.busy', { name: sel.name })}</p>` : '');
  if (html === placesShown) return;
  $('places').innerHTML = placesShown = html;
  for (const b of $('places').querySelectorAll('[data-go]')) b.onclick = () => goOut(b.dataset.go);
}
async function goOut(id) {
  menus.close();
  if (id === 'friend' || id === 'sale') return openTown(id);
  // Round 23: at the wheel already: drive there.
  if (driving.at(sel)) return void (driving.driveTo({ street: 'home', home: 'home', shops: 'shops', park: 'park' }[id] ?? 'home') || toast(t('town.noWay')));
  await placeReady(id === 'drive' ? 'town' : id);
  if (id === 'drive' && household.car) household.car.drive = true;
  if (id === 'town' || id === 'drive') return sel.command(id === 'town' ? { ...GO_TOWN, onFoot: true } : GO_TOWN);
  sel.command(id === 'home' ? GO_HOME : id === 'street' ? GO_STREET : id === 'park' ? offerById('Door_1', 'goPark') : GO_SHOPS);
}
// The "Home" panel: moving what is there, putting out what was bought, selling, a party, a bigger home.
let homeShown = null;
function renderHome() {
  if (menus.open !== 'home') return;
  const next = SIZES[homeState.size + 1];
  const tile = (id, icon, title, note = '', on = true) => `<button data-do="${id}" ${on ? '' : 'disabled'}><span class="icon">${icon}</span><b>${title}</b><small>${note}</small></button>`;
  const b = beauty();
  const html = [
    tile('move', '🛋️', t('ui.home.move')),
    tile('place', '📦', t('ui.home.place'), storage.length ? t('ui.home.waiting', { n: storage.length }) : t('ui.home.none'), storage.length > 0),
    tile('sell', '🏷️', t('ui.home.sell')),
    tile('party', '🎉', homeParty ? t('town.partyOn') : xmas ? t('xmas.throwParty') : t('ui.home.party'), t('ui.cost', { cost: HOME_PARTY.cost }), !homeParty && household.money >= HOME_PARTY.cost && awake(minutes) && lives.some((l) => l.present && l.place === home)),
    next ? tile('extend', '🔨', t('ui.home.bigger'), t('ui.cost', { cost: EXTENSION[homeState.size + 1] }), household.money >= EXTENSION[homeState.size + 1]) : '',
    sel.place !== home ? tile('go', '🚶', t('ui.out.home'), '', !sel.shift && sel.doing?.by !== 'job' && sel.present) : ''
  ].join('') + `<p class="lovely">🌸 ${t('ui.shop.howLovely')} <b>${'✿'.repeat(Math.min(b, 6))}${'·'.repeat(Math.max(0, 6 - b))}</b> ${b >= LOVELY ? t('ui.shop.lovelyYes') : t('ui.shop.lovelyNo', { n: LOVELY - b })}</p>`;
  if (html === homeShown) return;
  $('home-things').innerHTML = homeShown = html;
  const act = { move: () => setHomeMode('move'), sell: () => setHomeMode('sell'), place: openBoxes, party: () => throwParty(), extend: openExtend, go: () => sel.command(GO_HOME) };
  for (const el of $('home-things').querySelectorAll('[data-do]')) el.onclick = () => (menus.close(), act[el.dataset.do]());
}
// Moving or selling: you see the home, and a click on a thing picks it up (or asks if you want to sell it).
let homeMode = null;
function setHomeMode(mode) {
  if (mode && placing) stopPlacing();
  homeMode = mode;
  document.body.classList.toggle('home-mode', !!mode);
  $('place-bar').hidden = !mode;
  if (!mode) return void backToSel();
  if (view !== home) setView(home);
  $('place-bar').innerHTML = `<span>${t(`ui.home.${mode}.how`)}</span><button id="mode-done">${t('ui.home.done')}</button>`;
  $('mode-done').onclick = () => setHomeMode(null);
}
// Back to where the one you look after is, after looking at the home without them.
function backToSel() {
  if (sel.present && sel.place !== view) setView(sel.place, sel.sim.position);
}
function homeClick(item) {
  const s = item?.bought;
  if (!s || s.id === 'campBed' || !entryOf(item)) return;
  if (homeMode === 'move') return startPlacing(s, item);
  const keep = !s.price ? t('ui.home.notForSale') : item.user || item.owner ? t('ui.shop.inUse') : lastNeed(item) ? t(`ui.shop.need.${s.need}`) : '';
  if (keep) return toast(keep);
  openCard(sel, 'sell', `<h2>${s.icon} ${t('ui.home.sellAsk', { thing: t(`shop.${s.id}`).replace(/^(A|An|The) /, (m) => m.toLowerCase()) })}</h2><p class="intro">${t('ui.home.sellFor', { coins: sellPrice(s) })}</p>
    <div class="actions"><button id="card-close">${t('ui.home.keep')}</button><button id="sell-box">📥 ${t('ui.shop.store')}</button><button class="go" id="sell-yes">${t('ui.shop.sell')} +${t('ui.cost', { cost: sellPrice(s) })}</button></div>`);
  $('card-close').onclick = closeCard;
  $('sell-box').onclick = () => (closeCard(), store(item));
  $('sell-yes').onclick = () => (closeCard(), sell(item));
}
// What was bought (or put away) and waits to be put out.
function openBoxes() {
  if (card || placing) return;
  const rows = [...new Set(storage)].map((id) => {
    const s = kindOf(id), n = storage.filter((x) => x === id).length;
    return `<div class="offer"><div class="big">${s.icon}</div><div><b>${t(`shop.${id}`)}${n > 1 ? ` ×${n}` : ''}</b><div>${t(`shop.${id}.does`)}</div></div><button class="go" data-unbox="${id}">${t('ui.shop.unbox')}</button></div>`;
  }).join('');
  openCard(sel, 'boxes', `<h2>📦 ${t('ui.home.place')}</h2><p class="intro">${rows ? t('ui.home.boxes') : t('ui.home.none')}</p><div class="rows">${rows}</div><div class="actions"><button id="card-close">${t('ui.shop.done')}</button></div>`);
  for (const el of $('card').querySelectorAll('[data-unbox]')) el.onclick = () => startPlacing(kindOf(el.dataset.unbox), null, true);
  $('card-close').onclick = closeCard;
}
// In the office and the park the camera keeps the one you look after in the middle (the flat is small enough to see whole).
const follow = new THREE.Vector3(), middle = new THREE.Vector3();
let strayed = null;
function followSel() {
  if (sel.place !== followed) {
    followed = sel.place;
    if (sel.present) setView(sel.place, sel.sim.position);
  }
  if (sel.place !== view || !sel.present || card) return;
  // Round 20: in the flat, only while they are out in its garden; back to the whole room when they come in again.
  const small = view.bounds.w <= 8, out = !view.grid.indoors(sel.sim.position);
  if (out) strayed = view;
  if (small && !out && strayed !== view) return;
  follow.copy(small && !out ? middle.set(...view.view.target) : sel.sim.position).setY(controls.target.y).sub(controls.target).multiplyScalar(0.04);
  if (follow.lengthSq() < 1e-6) return void (small && !out && (strayed = null));
  controls.target.add(follow);
  camera.position.add(follow);
}

// ---- clicking: a thing → its menu; the floor → go there; someone → what to do with them ----
const ray = new THREE.Raycaster();
const inView = (l) => l.present && l.place === view && !l.inCar;
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  down = [e.clientX, e.clientY];
  // Round 21: a click on the game closes the open panel (and does nothing else).
  if (menus.open || !$('menu').hidden) down = null;
  menus.close();
  $('menu').hidden = true;
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  // Placing something bought: the click puts it down (or says why it can't go there).
  if (placing) return placeHere(e.clientX, e.clientY);
  if (homeMode) {
    ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
    for (const h of ray.intersectObjects(home.clickable, false)) {
      const item = h.object.userData.item ?? h.object.userData.items?.[h.instanceId] ?? null;
      if (item?.bought && !item.gone) return homeClick(item);
    }
    return;
  }
  // Not where they are: the click is only for looking. Round 15: on the street, a house's door (or the bus stop) still
  // answers: the one you look after walks there from wherever they are.
  const away = sel.place !== view || !sel.present;
  if (away && view !== street) return;
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
  if (driving.at(sel)) return void driving.click(ray);
  // Round 14: everything in the home can be clicked (to move, box or sell it), so something with nothing to do with it
  // (the TV, a plant) no longer stops a click on what stands behind it (a cot behind the TV: parked-lifesim-r14-tvcot).
  // It is the click's only if nothing usable is further along.
  let only = null;
  const fronts = view.street?.hits ?? view.shops?.hits ?? view.town?.hits ?? [];
  const targets = away ? [...view.clickable, ...fronts] : [...everyone.filter((l) => inView(l) && (!l.carer || l.keeper)).map((l) => l.proxy), ...pets.filter((p) => p.mesh?.visible).map((p) => p.proxy), ...outside.proxies(), view.floor, ...view.clickable, ...fronts, ...(view.yard ? view.walls.filter((w) => w.scale.y > 1) : [])];
  for (const h of ray.intersectObjects(targets, false)) {
    const who = h.object.userData.life;
    if (who && scenes.click(who)) return;
    // Round 22: a shopkeeper: what can be done at their counter.
    if (who?.keeper) return void (shopping.keepers.here(who.keeper) && openMenu(shopping.keepers.counterOf(who.keeper), e.clientX, e.clientY));
    if (who) return who === sel ? undefined : openSocialMenu(who, e.clientX, e.clientY);
    // Round 20: a wall that stands stops the click (the garden goes on behind it); a window lets it through.
    if (view.walls.includes(h.object)) return only ? openMenu(only, e.clientX, e.clientY) : undefined;
    const item = h.object.userData.item ? h.object.userData.item : h.object.isInstancedMesh ? h.object.userData.items[h.instanceId] : h.object.userData.front ? frontDoor(h.object.userData.front) : h.object.userData.petBed ?? null;
    if (item?.gone) continue;
    // Round 16, phase 4.2: the notice board (or its name board): what has changed in the town. Read from anywhere.
    if (item?.use?.board || h.object.userData.board) return openNews();
    // Round 21: a shop's front: in through its door (not the one they are in).
    if (h.object.userData.shop) {
      if (h.object.userData.shop === shopping.shopOf(sel)) continue;
      return shopping.enter(sel, h.object.userData.shop);
    }
    if (item?.use?.front) return openDoorMenu(item, e.clientX, e.clientY);
    // Round 18: a puddle on the street too (they go out to it).
    if (away && item?.use?.offers !== 'streetBus' && !item?.use?.puddle) continue;
    if (item && offersFor(item).length) return openMenu(item, e.clientX, e.clientY);
    if (item && item.bought && item.bought.id !== 'campBed') {
      only ??= item;
      continue;
    }
    if (h.object === view.floor) {
      if (only) return openMenu(only, e.clientX, e.clientY);
      // Round 20: out past the hedge, on the pavement: the ways out, as at the front door.
      if (view.yard && h.point.x < view.yard.hedge - 0.6) return openMenu(view.frontDoor, e.clientX, e.clientY);
      if (view.grid.free(h.point)) openMenu(null, e.clientX, e.clientY, h.point.setY(0));
      return;
    }
  }
  if (only) openMenu(only, e.clientX, e.clientY);
});
function openMenu(item, x, y, point = null) {
  const atHome = view === home;
  menuItem = item;
  // Round 14: a front door's "Go home" is for anyone's door but your own.
  const offers = item ? offersFor(item).filter((o) => o.offered !== false && !(o.baby && item.baby?.away) && !(o.away && atHome) && inWeather(o) && (!o.birthday || birthdayHere()) && (!o.bread || household.bread > 0) && (!o.seed || (atHome && household.seeds[o.seed] > 0)) && (!o.petKind || (item.pet?.kind === o.petKind && !item.pet.walker))) : [{ id: 'goHere', act: 'walk' }];
  const gain = (o) =>
    Object.entries(o.advertises ?? o.gives ?? {})
      .filter(([, v]) => v > 0)
      .map(([id]) => NEEDS.find((n) => n.id === id).icon)
      .join('') + (o.skill ? [...new Set(Object.keys(o.skill).map((id) => SKILL_ICONS[id] ?? '🔬'))].join('') : '');
  // A work station says what its job is and the subject it asks.
  const st = item?.use?.station;
  const baby = item?.baby;
  const head = st
    ? `<div class="with">${STATIONS.find((s) => s.id === st).icon} ${stationName(sel.job?.career, st)}<small>${t(`subject.${st}`)} · ${stationJob(sel.job?.career, st)}</small></div>`
    : baby ? `<div class="with">👶 ${baby.name}<small>${t(`ui.baby.state.${baby.state}`)}${baby.crying ? ` · ${t(`baby.need.${baby.crying}`)}` : ''}</small></div>` : '';
  // Anything in the home (round 10: what was bought; round 14: all of it): moved, put away in the boxes, or sold back
  // for half. Not while someone uses it or sleeps in it, and never the last loo, fridge or shower. A cot (round 12)
  // only moves (a baby is in it); the camp bed does none of these.
  const bought = atHome && item?.bought && item.bought.id !== 'campBed' && entryOf(item) ? item.bought : null;
  const keep = bought && (item.user || item.owner ? t('ui.shop.inUse') : lastNeed(item) ? t(`ui.shop.need.${bought.need}`) : '');
  const extra = bought
    ? `<button data-move>↔ ${t('ui.shop.move')}</button>${bought.price ? `<button data-store ${keep ? 'disabled' : ''}>📥 ${t('ui.shop.store')}<span class="gain">${keep || ''}</span></button><button data-sell ${keep ? 'disabled' : ''}>📦 ${t('ui.shop.sell')}<span class="gain">${keep || `+${t('ui.cost', { cost: sellPrice(bought) })}`}</span></button>` : ''}`
    : '';
  // A way out (a front door, the bus stop): anywhere in the town (round 14); and a house for sale's door: buy it.
  const out = item && (item.use?.act === 'door' || item.use?.offers === 'busStop' || item.use?.offers === 'streetBus');
  const sale = out && view.house && houseById(view.house)?.kind === 'sale' && !owned(view.house) ? houseById(view.house) : null;
  const doorRows = out ? `<button data-town>🗺️ ${t('ui.town.go')}</button>${sale ? `<button data-buyhouse>🏡 ${t('ui.sale.buy')}<span class="gain">${t('ui.cost', { cost: sale.price })}</span></button>` : ''}` : '';
  // Round 16, phase 3: greyed when it can't be done now (a power cut), with why.
  const why = (o) => offerWhy(sel, o, item);
  $('menu').innerHTML = head + (shopping?.head(item) ?? '') + (outside?.head(item) ?? '') + offers.map((o, i) => `<button data-i="${i}" ${why(o) ? 'disabled' : ''}>${o.baby ? `${o.icon} ` : ''}${t(`action.${o.id}`)}<span class="gain">${why(o) ? t(why(o)) : o.task ? '🪙' : o.earn ? earnGain(o) : gain(o)}</span></button>`).join('') + extra + doorRows;
  for (const b of $('menu').querySelectorAll('button[data-i]'))
    b.onclick = async () => {
      // Round 21: the shops are built the first time someone goes.
      await placeReady(offers[b.dataset.i].travel);
      // Round 18: a puddle on the street while they are indoors: out of the door first.
      if (item?.use?.puddle && view === street && (sel.place !== street || !sel.present)) sel.command(GO_STREET);
      sel.command(offers[b.dataset.i], sideFor(sel, item), point);
      $('menu').hidden = true;
    };
  if (bought) {
    $('menu').querySelector('[data-move]').onclick = () => (($('menu').hidden = true), startPlacing(bought, item));
    const sellButton = $('menu').querySelector('[data-sell]');
    if (sellButton) sellButton.onclick = () => (($('menu').hidden = true), sell(item));
    const storeButton = $('menu').querySelector('[data-store]');
    if (storeButton) storeButton.onclick = () => (($('menu').hidden = true), store(item));
  }
  if (out) $('menu').querySelector('[data-town]').onclick = () => (($('menu').hidden = true), openTown());
  if (sale) $('menu').querySelector('[data-buyhouse]').onclick = () => (($('menu').hidden = true), openBuy(sale.id));
  showMenu(x, y, offers.length + (head ? 1 : 0) + (bought ? (bought.price ? 3 : 1) : 0) + (out ? (sale ? 2 : 1) : 0));
}
// Round 16, phase 5.2: what an earning thing would bring in now.
function earnGain(o) {
  const side = household.side, lv = (id) => skillLevel(sel.skills[id] ?? 0);
  if (o.earn === 'paintings') return `+${t('ui.cost', { cost: side.paintings.reduce((a, b) => a + b, 0) })}`;
  if (o.earn === 'veg') return `+${t('ui.cost', { cost: Math.round(EARNING.veg.worth(lv('gardening')) * (household.crop?.worth ?? 1)) })}`;
  if (o.earn === 'busk') return t('earn.perHour', { coins: EARNING.busk.tips(lv('music')) });
  return '🪙';
}
function showMenu(x, y, rows) {
  Object.assign($('menu').style, { left: `${Math.min(x, innerWidth - 240)}px`, top: `${Math.max(8, Math.min(y, innerHeight - 46 * rows - 40))}px` });
  $('menu').hidden = false;
}
// Clicking someone else: what your Sim can do with them. The ones the friendship isn't ready for are shown greyed,
// with the level they need ("Needs: Friends"), so the way to a hug is there to see. Asking someone to move in is only
// for someone who doesn't live with you.
function openSocialMenu(other, x, y) {
  const bond = bondOf(sel, other);
  const busy = other.busyFor(sel);
  const asleep = busy === 'asleep' || busy === 'away';
  const shown = INTERACTIONS.filter((ix) =>
    ix.only === 'christmas' ? xmas : ix.only === 'notHousehold' ? !lives.includes(other) : ix.only === 'household' ? lives.includes(other) : ix.only === 'unmarried' ? !spouseOf(sel, everyone) && !spouseOf(other, everyone) : true
  );
  const head = `<div class="with">${t('ui.menu.with', { name: other.name })}<small>${t(`friendship.${friendshipLevel(bond).id}`)}${bond.married ? ` · 💍 ${t('ui.married.short')}` : bond.romance > 0 ? ` · 💗 ${t(`romance.${romanceLevel(bond).id}`)}` : ''}</small>${traitLine(other)}</div>`;
  const rows = asleep
    ? `<div class="note">${t(`ui.busy.${busy}`, { name: other.name })}</div>`
    : shown
        .map((ix) => {
          const lock = lockOf(ix, bond);
          // A baby needs a cot, and the flat has room for MAX_BABIES (round 12).
          const full = !lock && ix.after === 'baby' && babies.length >= MAX_BABIES;
          const why = lock ? `<span class="gain">🔒 ${t('ui.locked', { level: t(`${lock.kind}.${lock.level}`) })}</span>` : full ? `<span class="gain">🔒 ${t('ui.baby.full')}</span>` : '';
          // Round 16: a present costs (greyed out when the coins are short).
          const short = !lock && !full && ix.cost && household.money < ix.cost;
          // Christmas mode: a Christmas present's price is on the list of presents that comes next.
          const price = ix.cost && ix.id !== 'xmasGift' ? ` <span class="cost">${t('ui.cost', { cost: ix.cost })}</span>` : '';
          return `<button data-id="${ix.id}" ${lock || full || short ? 'disabled' : ''}>${ix.icon} ${t(`action.${ix.id}`)}${price}${why}</button>`;
        })
        .join('');
  $('menu').innerHTML = head + rows;
  for (const b of $('menu').querySelectorAll('button'))
    b.onclick = () => {
      // Christmas mode: which present first.
      if (b.dataset.id === 'xmasGift') return openPresents(other, x, y);
      sel.command(interactionById(b.dataset.id), null, null, other);
      $('menu').hidden = true;
    };
  showMenu(x, y, asleep ? 2 : shown.length + 1);
}
// Your Sim's own things to do. One that costs shows its price, and waits greyed out until there is the money; looking
// for a job is there until they have one.
const SELF = offersFor(null).filter((o) => o.offered !== false);
$('self').innerHTML = SELF.map((o, i) => `<button data-i="${i}" data-id="${o.id}">${o.icon ?? (o.id === 'phone' ? '📞' : '📱')} ${t(`action.${o.id}`)}${o.cost ? ` <span class="cost">${t('ui.cost', { cost: o.cost })}</span>` : ''}</button>`).join('');
for (const b of $('self').children) b.onclick = () => sel.command(SELF[b.dataset.i]);
function renderSelf() {
  for (const b of $('self').children) {
    const o = SELF[b.dataset.i];
    // A pizza is delivered to the flat; a job is looked for once.
    b.hidden = (o.christmas && !xmas) || (o.id === 'findJob' && !!sel.job) || ((o.id === 'orderPizza' || o.id === 'orderCake') && sel.place !== home) || (o.id === 'adoptPet' && pets.length >= MAX_PETS) || (o.birthday && !birthdayHere());
    b.disabled = (!!o.cost && household.money < o.cost) || ((o.id === 'birthdayParty' || o.id === 'xmasParty') && (household.money < HOME_PARTY.cost || !!homeParty));
    b.title = b.disabled ? t('ui.money.short', { name: sel.name, cost: o.cost }) : '';
  }
}

// Who lives here: click someone to look after them. The bonds between them, and the friends they have at work.
function select(l) {
  sel = l;
  if (sel.present && sel.place !== view) setView(sel.place, sel.sim.position);
  $('menu').hidden = true;
  renderYear();
}
const bondRows = (a, b) => {
  const bond = bondOf(a, b);
  const f = bond.friendship;
  // Friendship runs -100…100 from the middle of its bar; romance 0…100, shown once there is any or they are friends.
  const fBar = `<div class="bar two"><i style="left:${f < 0 ? 50 + f / 2 : 50}%;width:${Math.abs(f) / 2}%;background:${f < 0 ? '#e05a47' : '#4caf50'}"></i></div>`;
  const romance = bond.romance > 0 || f >= 25
    ? `<div class="bond"><span>💗</span><span>${t('ui.romance')}</span><b>${t(`romance.${romanceLevel(bond).id}`)}</b><div class="bar"><i style="width:${bond.romance}%;background:#e46aa0"></i></div></div>`
    : '';
  return `<div class="pair">${a.name} & ${b.name}${bond.married ? ` · 💍 ${t('ui.married.short')}` : ''}</div><div class="bond"><span>🤝</span><span>${t('ui.friendship')}</span><b>${t(`friendship.${friendshipLevel(bond).id}`)}</b>${fBar}</div>${romance}`;
};
// Round 16: someone's traits in a line (the friends card, the Sim you look after, the menu over someone).
// And their favourites (likes.mjs), once you know them: your own household, or a friend.
const likeLine = (l) => (l?.likes ? `<div class="traitline">❤️ ${['food', 'colour', 'activity'].map((k) => t(`like.${k}.${l.likes[k]}`)).join(' · ')} · 👎 ${t(`like.activity.${l.likes.dislike}`)}</div>` : '');
const knowsLikes = (l) => lives.includes(l) || lives.some((h) => bondOf(h, l).friendship >= GIFT.knows);
const traitLine = (l) =>
  (l?.perks?.length ? `<div class="traitline">${l.perks.map((id) => `${PERKS[id]?.icon ?? '🏅'} ${t(`perk.${id}`)}`).join(' · ')}</div>` : '') +
  (l?.traits?.length ? `<div class="traitline" title="${l.traits.map((id) => t(`trait.${id}.does`)).join(' · ')}">${l.traits.map((id) => `${TRAITS[id].icon} ${t(`trait.${id}`)}`).join(' · ')}</div>` : '') +
  (l?.likes ? (knowsLikes(l) ? likeLine(l) : `<div class="traitline">❤️ ${t('ui.likes.unknown')}</div>`) : '');
let friendsShown = null;
function renderPeople() {
  if (menus.open !== 'me') return;
  const traits = traitLine(sel);
  if ($('traits').innerHTML !== traits) $('traits').innerHTML = traits;
  $('who').innerHTML = lives.map((l, i) => `<button data-i="${i}" class="${l === sel ? 'on' : ''}" title="${t('ui.people.hint')}"><span class="face">${EMOTIONS[l.mood.emotion].icon}</span>${l.name}<small>${l.present ? titleOf(l.place) : ''}</small></button>`).join('');
  $('who').hidden = lives.length < 2;
  for (const b of $('who').children) b.onclick = () => select(lives[b.dataset.i]);
  // The babies (round 12): how each is, and their three needs. Round 13: who is looking after them while everyone is
  // out (the nanny, the nursery), and the household's choice, changed here.
  const named = babies.filter((b) => b.name);
  const where = caring?.kind === 'nursery' ? `${CHILDCARE.nursery.icon} ${t('ui.care.atNursery')}` : caring && nanny?.present ? `${CHILDCARE.nanny.icon} ${t('ui.care.withNanny', { nanny: nanny.name })}` : '';
  const choice = Object.keys(CHILDCARE).map((k) => `<button data-care="${k}" class="${household.childcare === k ? 'on' : ''}">${CHILDCARE[k].icon} ${t(`ui.care.${k}.short`)}</button>`).join('');
  const babiesHtml = named
    .map((b) => `<div class="baby"><div class="who"><span class="face">${b.away ? CHILDCARE.nursery.icon : b.asleep ? '😴' : b.crying ? '😭' : '😊'}</span><b>${b.name}</b><small>${t(b.girl ? 'ui.baby.girl' : 'ui.baby.boy')}</small></div>${BABY_NEEDS.map((n) => `<div class="need" title="${t(`baby.need.${n.id}`)}"><span class="icon">${n.icon}</span><div class="bar"><i style="width:${b.needs[n.id]}%;background:${barColour(b.needs[n.id])}"></i></div></div>`).join('')}</div>`)
    .join('') + (named.length ? `<div class="care">${where ? `<div class="where">${where}</div>` : ''}<div class="choice"><span title="${t('ui.care.hint')}">${t('ui.care.when')}</span>${choice}</div></div>` : '');
  if ($('babies').innerHTML !== babiesHtml) $('babies').innerHTML = babiesHtml;
  for (const b of $('babies').querySelectorAll('[data-care]'))
    b.onclick = () => {
      household.childcare = b.dataset.care;
      if (b.dataset.care === 'nanny') nannyLife();
      save();
    };
  const bondsHtml = lives.flatMap((a, i) => lives.slice(i + 1).map((b) => bondRows(a, b))).join('');
  if ($('bonds').innerHTML !== bondsHtml) $('bonds').innerHTML = bondsHtml;
  // The colleagues and neighbours the one you look after has got to know (talked to at least once). Round 14 (the brief:
  // "everyone they work with is accessible as a 'friend' to go hang out with"): go round to theirs 🏡, or ask them
  // round 📞.
  const known = npcs().filter((c) => { const b = bondOf(sel, c); return b.friendship !== 5 || b.romance > 0; });
  const friendsHtml = known.length
    ? `<h3>${t('ui.friends')}</h3>${known.map((c) => `<div class="friend">${bondRows(sel, c)}${traitLine(c)}<div class="friend-go"><small>${t(c.job ? 'ui.friend.colleague' : 'ui.friend.neighbour')}</small><button data-visit="${c.house}" title="${t('ui.friend.visit', { name: c.name })}" ${visitState(c.house).ok ? '' : 'disabled'}>🏡 ${t('ui.friend.visitShort')}</button><button data-invite="${c.name}" title="${t('ui.friend.invite', { name: c.name })}" ${homeNow(c) && !guests.some((g) => g.life === c) ? '' : 'disabled'}>📞 ${t('ui.friend.inviteShort')}</button></div></div>`).join('')}`
    : '';
  if (friendsShown !== friendsHtml) {
    $('workmates').innerHTML = friendsShown = friendsHtml;
    for (const b of $('workmates').querySelectorAll('[data-visit]')) b.onclick = () => goVisit(b.dataset.visit);
    for (const b of $('workmates').querySelectorAll('[data-invite]')) b.onclick = () => inviteOver(npcs().find((c) => c.name === b.dataset.invite));
  }
}

// ---- the panels ----
const barColour = (v) => (v > 60 ? '#4caf50' : v > 30 ? '#e6b729' : '#e05a47');
$('needs').innerHTML = NEEDS.map((n) => `<div class="need"><span class="icon">${n.icon}</span><span>${t(`need.${n.id}`)}</span><div class="bar"><i id="need-${n.id}"></i></div></div>`).join('');
const SKILL_ICONS = { science: '🔬', maths: '🔢', geography: '🌍', french: '📝', english: '☎️', history: '🏺', ...Object.fromEntries(SKILL_IDS.map((id) => [id, SKILLS[id].icon])) };
// ---- dreams (round 16, phase 2: goals.mjs) ----
// What a dream's steps are tested on (goals.mjs, its top): a Sim's friends and romances, the household, the home.
function factsOf(l) {
  const bonds = everyone.filter((o) => o !== l && !o.carer).map((o) => peekBond(l, o)).filter(Boolean);
  const has = {};
  for (const e of furniture) has[e.id] = true;
  return {
    friends: bonds.filter((b) => b.friendship >= 25).length,
    goodFriends: bonds.filter((b) => b.friendship >= 55).length,
    bestFriends: bonds.filter((b) => b.friendship >= 85).length,
    romance: Math.max(0, ...bonds.map((b) => b.romance)),
    married: bonds.some((b) => b.married),
    together: lives.some((o) => partners(l, o)),
    babies: babies.length,
    job: l.job ? l.job.level + 1 : 0,
    homeSize: homeState.size,
    ownHouse: homeState.id !== 'flat',
    beauty: beauty(),
    things: extras().length,
    has,
    science: skillLevel(l.skills.science ?? 0),
    // Round 16, phase 5: every skill's level (skills.mjs).
    skills: levelsOf(l.skills, skillLevel),
    tally: l.tally
  };
}
// Every few moments: a step done is happy points and a toast; the last one, the dream come true.
function checkGoals() {
  if (!aimsOn) return;
  for (const l of lives) {
    const g = goalById(l.goal?.id);
    if (!g) continue;
    const n = stepsDone(l.goal, factsOf(l));
    if (l.goal.quiet) {
      l.goal.step += n;
      delete l.goal.quiet;
    } else
      for (let k = 0; k < n; k++) {
        const k0 = l.goal.step++, st = g.steps[k0], step = stepKey(l, g, k0);
        l.points += STEP_POINTS;
        toast(t('goal.stepDone', { name: l.name, step: t(step), points: STEP_POINTS }));
        milestone(st.icon, 'diary.step', { name: l.name, step, goal: `goal.${g.id}` });
      }
    if (l.goal.step >= g.steps.length) dreamComeTrue(l, g);
    else if (n) save();
  }
}
// The celebration: points, hearts and a moodlet for everyone at home, and a card to choose the next dream.
function dreamComeTrue(l, g) {
  l.points += GOAL_POINTS;
  l.goalsDone.push(g.id);
  l.goal = null;
  for (const o of lives) if (o.present && o.place === l.place) o.hearts.push({ icon: '🏆' }, { icon: '🎉' });
  l.addMoodlet('dreamComeTrue');
  milestone('🏆', 'diary.dream', { name: l.name, goal: `goal.${g.id}` });
  save();
  openGoalPicker(l, g);
}
function openGoalPicker(l, done = null) {
  if (card) closeCard();
  const open = openGoals(l.goalsDone, skillsOn, calendarOn);
  const head = done ? `<h2>🎉 ${t('goal.cameTrue', { name: l.name, goal: t(`goal.${done.id}`) })}</h2><p class="intro">${t('goal.cameTrueText', { name: l.name, points: GOAL_POINTS })}</p>` : `<h2>${t('goal.title', { name: l.name })}</h2>`;
  openCard(l, 'goal', `${head}${open.length ? `<p class="intro">${t('goal.next', { name: l.name })}</p>${goalRows(open)}` : `<p class="intro">${t('goal.allDone', { name: l.name })}</p>`}
    <div class="actions"><button id="goal-later">${t('goal.later')}</button>${open.length ? `<button class="go" id="goal-roll">🎲 ${t('start.surprise')}</button>` : ''}</div>`);
  const pick = (id) => {
    closeCard();
    if (!id) return;
    l.goal = { id, step: 0, quiet: true };
    toast(t('goal.chosen', { name: l.name, goal: t(`goal.${id}`) }));
    milestone(goalById(id).icon, 'diary.newGoal', { name: l.name, goal: `goal.${id}` });
    save();
  };
  for (const b of $('card').querySelectorAll('[data-goal]')) b.onclick = () => pick(b.dataset.goal);
  $('goal-roll')?.addEventListener('click', () => pick(rollGoal(l.goalsDone, Math.random, skillsOn, calendarOn)));
  $('goal-later').onclick = closeCard;
}
// ---- wishes (round 16, phase 2: wants.mjs) ----
// Three for each Sim in the household, weighted by who they are and how things are; a new one when one comes true, or
// after a day. Math.random rolls them, never the seeded dice (a test's free will must choose as it did).
// A dream's step in words (a strings key). Round 17: the career dream's steps are the Sim's own career's titles (a
// baker climbs from apprentice to master baker, not from assistant to boss); with no job yet, the office's words.
function stepKey(l, g, k) {
  const st = g.steps[k], career = CAREERS[l.job?.career];
  if (g.id === 'career' && k >= 1 && career?.levels[k]) return `job.${l.job.career}.${career.levels[k].id}`;
  return `goal.${g.id}.${st.id}`;
}
function wantCtx(l) {
  const f = factsOf(l);
  return { traits: l.traits, likes: l.likes, goal: l.goal?.id ?? null, needs: l.needs, hour: (minutes % 1440) / 60, money: household.money, job: f.job, friends: f.friends, romance: f.romance, babies: f.babies, has: f.has, weather: weatherNow(), season: seasonNow(), off: offNow(), skills: skillsOn ? f.skills : null, pet: homePet()?.kind ?? null, board: townLifeOn, car: !!household.car, side: skillsOn ? sideNow() : null, calendar: calendarOn,
    // Round 21: the small things outside, and whether someone in the street may still need a hand today.
    outside: !!outside, help: (!quick || params.has('scenes')) && household.street.day < Math.floor(minutes / 1440) && minutes % 1440 < 16 * 60 };
}
// Round 19 (wants.mjs): what the household could earn from today.
function sideNow() {
  const s = household.side, job = oddJobToday();
  return { paintings: s.paintings.length, ripe: s.veg >= 100, oddJob: !!job.house && !job.done };
}
function wantsTick() {
  if (!aimsOn) return;
  for (const l of lives) {
    const kept = l.wants.filter((w) => wantById(w.id) && w.until > minutes);
    if (kept.length === l.wants.length && kept.length >= WANT_SLOTS) continue;
    l.wants = kept;
    while (l.wants.length < WANT_SLOTS) {
      const w = rollWant(wantCtx(l), l.wants.map((x) => x.id));
      if (!w) break;
      l.wants.push({ id: w.id, until: minutes + WANT_LASTS });
    }
  }
}
// What a job brings home at the end of the day (work.mjs `home`): a baker's bread for the fridge, once a work day;
// on a birthday in the household (with the calendar on), the birthday cake from the boulangerie instead.
function broughtHome(l) {
  const c = l.job && careerOf(l.job), day = Math.floor(minutes / 1440);
  if (!c?.home || l.job.lastDay !== day || l.job.broughtDay === day || (minutes % 1440) < c.ends - 60) return;
  l.job.broughtDay = day;
  if (calendarOn && birthdayHere() && lives.filter(birthdayToday).some((b) => calendar.cake[b.name] !== yearKey())) {
    toast(t('ui.baker.cake', { name: l.name }));
    return birthdayCake(l, 'bakery');
  }
  household.bread = Math.min(4, household.bread + c.home.bread);
  toast(t('ui.baker.bread', { name: l.name }));
}
// Life `count` tells us what was done: a wish that was for it comes true.
function wished(l, id) {
  if (id === 'buildSnowman') buildSnowman(l);
  if (id === 'freshBread') household.bread = Math.max(0, household.bread - 1);
  // Round 16, phase 6.4: up after a weekend lie-in.
  if (id === 'sleep' && lives.includes(l) && offToday(l) && (minutes % 1440) >= WEEKEND.lieIn * 60 && (minutes % 1440) < (WEEKEND.lieIn + 1.5) * 60) l.addMoodlet('lieIn');
  // Round 16, phase 6.2: a birthday cake baked or bought, and a birthday party (the household's own: round 15).
  if (id === 'bakeCake' || id === 'orderCake') birthdayCake(l, id === 'bakeCake' ? 'baked' : 'bought');
  // Round 16, phase 6.3: the town event's contest.
  if (id === 'enterContest' && lives.includes(l)) enterContest(l);
  if (id === 'petPresent' && lives.includes(l)) petPresented(l);
  if ((id === 'birthdayParty' || id === 'xmasParty') && lives.includes(l)) {
    if (homeParty) toast(t('town.partyOn'));
    else if (household.money < HOME_PARTY.cost) toast(t('ui.money.short', { name: l.name, cost: HOME_PARTY.cost }));
    else throwParty(l);
  }
  // Round 16, phase 5.2: the neighbour helped is glad of it.
  if (id === 'oddJob' && l.place?.house) for (const r of residentsOf(l.place.house)) bondOf(l, r).friendship += 6;
  if (!aimsOn || !lives.includes(l)) return;
  const k = l.wants.findIndex((w) => wantById(w.id)?.did === id);
  if (k < 0) return;
  const w = wantById(l.wants[k].id);
  l.wants.splice(k, 1);
  l.points += w.points;
  l.addMoodlet('wishCameTrue');
  toast(t('want.done', { name: l.name, want: t(`want.${w.id}`), points: w.points }));
}
// Not that one: another in its place.
function dropWant(l, id) {
  l.wants = l.wants.filter((w) => w.id !== id);
  const w = rollWant(wantCtx(l), [...l.wants.map((x) => x.id), id]);
  if (w) l.wants.push({ id: w.id, until: minutes + WANT_LASTS });
}
// The Aims panel: the dream and how far along, the happy points (round 16, phase 2).
let aimsShown = null;
function renderAims() {
  if (menus.open !== 'dreams' || !aimsOn || !lives.includes(sel)) return;
  const g = goalById(sel.goal?.id);
  const dots = g ? g.steps.map((st, k) => `<span class="${k < sel.goal.step ? 'done' : k === sel.goal.step ? 'next' : ''}" title="${t(stepKey(sel, g, k))}">${st.icon}</span>`).join('') : '';
  const goalHtml = g
    ? `<div class="goal"><b>${g.icon} ${t(`goal.${g.id}`)}</b><div class="steps">${dots}</div><small>${t('goal.nextStep', { step: t(stepKey(sel, g, Math.min(sel.goal.step, g.steps.length - 1))) })}</small></div>`
    : `<div class="goal"><button id="aims-pick">🌠 ${t('goal.pick')}</button></div>`;
  const wants = sel.wants.map((w) => wantById(w.id)).filter(Boolean)
    .map((w) => `<div class="want"><span class="icon">${w.icon}</span><span>${t(`want.${w.id}`)}</span><small>+${w.points}</small><button data-drop="${w.id}" title="${t('want.drop')}">✖</button></div>`).join('');
  const html = `${goalHtml}<h3>${t('want.title')}</h3><div class="wants">${wants}</div><div class="points">🌟 ${t('ui.points', { n: sel.points })} <button id="aims-spend">🎁 ${t('reward.spend')}</button></div>`;
  if (html === aimsShown) return;
  $('aims').innerHTML = aimsShown = html;
  $('aims-pick')?.addEventListener('click', () => openGoalPicker(sel));
  for (const b of $('aims').querySelectorAll('[data-drop]')) b.onclick = () => dropWant(sel, b.dataset.drop);
  $('aims-spend').onclick = () => openRewards(sel);
}
// ---- what happy points buy (round 16, phase 2: rewards.mjs) ----
function openRewards(l) {
  if (card || placing) return;
  const row = (r) => {
    const why = cantBuy(r, l);
    const name = r.kind === 'perk' ? t(`perk.${r.perk}`) : t(`reward.${r.id}`), does = r.kind === 'perk' ? t(`perk.${r.perk}.does`) : t(`reward.${r.id}.does`);
    return `<div class="offer"><div class="big">${r.icon}</div><div><b>${name}</b><div>${does}</div></div><button class="go" data-reward="${r.id}" ${why ? 'disabled' : ''}>${why === 'have' ? t('reward.have') : `🌟 ${r.cost}`}</button></div>`;
  };
  openCard(l, 'rewards', `<h2>🎁 ${t('reward.title', { name: l.name })}</h2><p class="intro">${t('reward.intro', { name: l.name, n: l.points })}</p>
    <h3>${t('reward.kind.perk')}</h3>${rewardsOn(skillsOn, calendarOn).filter((r) => r.kind === 'perk').map(row).join('')}
    <h3>${t('reward.kind.item')}</h3>${rewardsOn(skillsOn, calendarOn).filter((r) => r.kind === 'item').map(row).join('')}
    <h3>${t('reward.kind.trait')}</h3>${rewardsOn(skillsOn, calendarOn).filter((r) => r.kind === 'trait').map(row).join('')}
    <div class="actions"><button id="card-close">${t('ui.close')}</button></div>`);
  $('card-close').onclick = closeCard;
  for (const b of $('card').querySelectorAll('[data-reward]')) b.onclick = () => buyReward(l, rewardById(b.dataset.reward));
}
function buyReward(l, r) {
  if (!r || cantBuy(r, l)) return;
  if (r.kind === 'trait') return swapTrait(l, r);
  l.points -= r.cost;
  closeCard();
  if (r.kind === 'perk') {
    l.perks.push(r.perk);
    toast(t('reward.gotPerk', { name: l.name, perk: t(`perk.${r.perk}`) }));
    milestone(r.icon, 'diary.perk', { name: l.name, perk: `perk.${r.perk}` });
  } else {
    storage.push(r.item);
    toast(t('reward.boxed', { name: l.name, item: t(`shop.${r.item}`) }));
  }
  save();
}
// A new trait: which one goes, then which one comes (one that goes with the other two).
function swapTrait(l, r) {
  const ask = (html) => (($('card').innerHTML = html), $('card'));
  const el = ask(`<h2>🔄 ${t('reward.swap.title', { name: l.name })}</h2><p class="intro">${t('reward.swap.which')}</p>
    <div class="chips traits">${l.traits.map((id) => `<button data-out="${id}">${TRAITS[id].icon} ${t(`trait.${id}`)}</button>`).join('')}</div>
    <div class="actions"><button id="card-close">${t('ui.close')}</button></div>`);
  $('card-close').onclick = closeCard;
  for (const b of el.querySelectorAll('[data-out]'))
    b.onclick = () => {
      const keep = l.traits.filter((id) => id !== b.dataset.out);
      const can = TRAIT_IDS.filter((id) => id !== b.dataset.out && fits(keep, id));
      ask(`<h2>🔄 ${t('reward.swap.title', { name: l.name })}</h2><p class="intro">${t('reward.swap.for', { trait: t(`trait.${b.dataset.out}`) })}</p>
        <div class="chips traits">${can.map((id) => `<button data-in="${id}" title="${t(`trait.${id}.does`)}">${TRAITS[id].icon} ${t(`trait.${id}`)}</button>`).join('')}</div>
        <div class="actions"><button id="card-close">${t('ui.close')}</button></div>`);
      $('card-close').onclick = closeCard;
      for (const c of $('card').querySelectorAll('[data-in]'))
        c.onclick = () => {
          l.points -= r.cost;
          l.traits = l.traits.map((id) => (id === b.dataset.out ? c.dataset.in : id));
          closeCard();
          toast(t('reward.swapped', { name: l.name, was: t(`trait.${b.dataset.out}`), now: t(`trait.${c.dataset.in}`) }));
          milestone(TRAITS[c.dataset.in].icon, 'diary.trait', { name: l.name, trait: `trait.${c.dataset.in}` });
          save();
        };
    };
}
// ---- the life story (round 16, phase 2) ----
// The household's big moments, in order: how it began, dreams and their steps, a job, promotions, best friends, falling
// in love, a wedding, a baby, moving house, a party, a perk or a new trait. Saved (`diary`); the 📖 card reads it.
// `vars` as in a toast: a value with a dot in it is a key of its own ('goal.chef').
const diary = Array.isArray(saved?.diary) ? saved.diary.slice(-300) : [];
function milestone(icon, key, vars = {}) {
  diary.push({ at: Math.floor(minutes), icon, key, vars });
  if (diary.length > 300) diary.shift();
}
// The household's news that is a milestone (Life events, by key): its icon, and (optional) when it counts.
const MILESTONES = {
  'ui.job.taken': { icon: '💼' },
  'ui.job.promoted': { icon: '🎖️' },
  'ui.married': { icon: '💍' },
  'ui.baby.born': { icon: '👶' },
  'ui.movedIn': { icon: '🏠' },
  'ui.bond.friendship': { icon: '🤝', when: (v) => /goodFriends|bestFriends/.test(v.level) },
  'ui.bond.romance': { icon: '💕', when: (v) => /sweethearts|inLove/.test(v.level) },
  'ui.levelUp': { icon: '🔬', when: (v) => v.level % 3 === 0 }
};
const keyVars = (vars) => Object.fromEntries(Object.entries(vars ?? {}).map(([k, v]) => [k, typeof v === 'string' && v.includes('.') ? t(v) : v]));
// Round 16, phase 4.2: the street's notice board, the town's news (townlife.mjs), newest first.
function openNews() {
  if (card || placing) return;
  const rows = townLife.news.map((n, k) => `<div class="diary-row${k < townLife.unread ? ' new' : ''}"><span class="when">${t('ui.day.short', { day: n.day })}</span><span class="icon">${n.icon}</span><span>${newsText(n)}</span></div>`).join('');
  townLife.unread = 0;
  const job = skillsOn ? oddJobRow() : '';
  openCard(sel, 'news', `<h2>📰 ${t('news.title', { street: streetName() })}</h2>${notesRows()}${job}${rows ? `<h3>${t('news.news')}</h3>${rows}` : `<p class="intro">${t(townLifeOn ? 'news.none' : 'news.quiet')}</p>`}
    <div class="actions"><button id="card-close">${t('ui.close')}</button></div>`);
  $('card-close').onclick = closeCard;
  notesButtons();
  $('card').querySelector('[data-oddjob]')?.addEventListener('click', () => {
    sel.oddJob = household.side.oddJob.house;
    goVisit(household.side.oddJob.house);
  });
  save();
}
// Round 16, phase 5.2: today's odd job on the board, a neighbour's (one a day, whoever is at home to be helped), and
// the button to go and do it: greyed with why (handiness too low, done, nobody in).
function oddJobToday() {
  const side = household.side, day = Math.floor(minutes / 1440);
  if (side.oddJob?.day !== day) {
    const homes = livedIn().filter((id) => !owned(id));
    const jobs = EARNING.oddJob.jobs;
    side.oddJob = homes.length ? { day, house: homes[Math.floor(Math.random() * homes.length)], job: jobs[Math.floor(Math.random() * jobs.length)], done: false } : { day, house: null };
  }
  return side.oddJob;
}
function oddJobRow() {
  const job = oddJobToday();
  if (!job.house) return '';
  const host = residentsOf(job.house)[0], level = skillLevel(sel.skills.handiness ?? 0), v = visitState(job.house);
  const why = job.done ? t('earn.oddJob.done') : level < EARNING.oddJob.from ? t('earn.why.oddJob', { level: EARNING.oddJob.from }) : !v.ok ? t(`town.why.${v.why}`) : '';
  return `<div class="diary-row new"><span class="icon">🔨</span><span>${t('earn.oddJob.ask', { name: host?.name ?? '', house: houseTitle(job.house), job: t(`earn.job.${job.job}`), coins: EARNING.oddJob.pay(level) })}</span></div>
    <div class="actions"><button class="go" data-oddjob ${why ? 'disabled' : ''}>🔨 ${t('earn.oddJob.go', { name: sel.name })}${why ? ` <small>${why}</small>` : ''}</button></div>`;
}
// ---- notes on the notice board (round 18, task 05: notes.mjs) ----
// The household pins notes and the town answers them (a call or a knock: an event card naming the note); the town pins
// notes too, answered from the board. Only with town life on (a test URL: ?townlife=1).
const townPerson = (who) => npcs().find((l) => l.who === who) ?? null;
// The town's people as notes.mjs sees them: events' people, and whether married, and their likes.
const notePeople = (l) => eventPeople(l).map((p) => ({ ...p, married: !!spouseOf(p.life, everyone), likes: p.life.likes }));
// A note's words: what it offers, and for a party when.
function noteVars(n) {
  const v = { name: n.by ?? sel.name };
  if (n.kind === 'party') v.what = t('note.party.when', { day: t(`note.party.day.${dayWord(notePartyAt(n))}`), time: hhmm(n.pick.hour * 60) });
  else if (n.pick?.what) v.what = t(`note.${n.kind}.what.${n.pick.what}`);
  return v;
}
// Today, tomorrow or the day after, from now (a party note's words change as the days go by).
const dayWord = (at) => ['today', 'tomorrow', 'after'][Math.max(0, Math.min(2, Math.floor(at / 1440) - Math.floor(minutes / 1440)))];
const daysLeft = (n) => Math.max(1, Math.ceil((n.until - minutes) / 1440));
function notesRows() {
  if (!townLifeOn) return '';
  const mine = board.mine.map((n) => {
    const def = NOTES[n.kind];
    const said = def.answers ? ` <small>${t(n.kind === 'party' ? 'note.coming' : 'note.answers', { n: n.kind === 'party' ? n.coming.length : n.answers })}</small>` : '';
    return `<div class="diary-row note-row"><span class="icon">${def.icon}</span><span>${t(`note.${n.kind}.board`, noteVars(n))}${said} <small>${t('note.daysLeft', { n: daysLeft(n) })}</small></span><button class="mini" data-unpin="${n.id}" title="${t('note.unpin')}">✖</button></div>`;
  }).join('');
  const full = board.mine.length >= NOTE.most;
  const town = board.town.map((n) => {
    const def = townNoteById(n.kind), who = townPerson(n.who);
    if (!def || !who) return '';
    const why = n.answered ? t('townNote.answered') : n.kind === 'party' && deck.party ? t('townNote.why.party') : '';
    return `<div class="diary-row note-row"><span class="icon">${def.icon}</span><span>${t(`townNote.${def.id}.board`, { who: who.name, house: who.house ? houseTitle(who.house) : '', what: n.pick ? t(`townNote.club.${n.pick}`) : '' })} <small>${t('note.daysLeft', { n: daysLeft(n) })}</small></span>
      <button class="mini go" data-answer="${n.id}" ${why ? 'disabled' : ''}>${why || t(`townNote.${def.id}.answer`)}</button></div>`;
  }).join('');
  return `<h3>${t('note.mine')}</h3>${mine || `<p class="intro">${t('note.none')}</p>`}
    <div class="actions"><button class="go" id="pin-note" ${full ? 'disabled' : ''}>📌 ${t('note.pin', { name: sel.name })}${full ? ` <small>${t('note.why.full', { n: NOTE.most })}</small>` : ''}</button></div>
    ${town ? `<h3>${t('note.town')}</h3>${town}` : ''}`;
}
function notesButtons() {
  if (!townLifeOn) return;
  $('pin-note').onclick = () => openPinNote();
  for (const b of $('card').querySelectorAll('[data-unpin]'))
    b.onclick = () => {
      board.mine = board.mine.filter((n) => n.id !== Number(b.dataset.unpin));
      drawBoardNotes();
      closeCard();
      openNews();
    };
  for (const b of $('card').querySelectorAll('[data-answer]')) b.onclick = () => answerTownNote(board.town.find((n) => n.id === Number(b.dataset.answer)));
}
// Why a kind of note can't be pinned now (words), or ''.
function pinWhy(kind) {
  const def = NOTES[kind];
  if (def.skills && !skillsOn) return t('note.why.skills');
  if (def.when && !def.when({ married: !!spouseOf(sel, everyone) })) return t(`note.${kind}.why`);
  if (def.cost && household.money < def.cost) return t('note.why.money');
  if (board.mine.some((n) => n.kind === kind)) return t('note.why.up');
  if (kind === 'sale' && !NOTES.sale.pick.what.some(canSell)) return t('note.why.nothing');
  return '';
}
// The pinning card: the kinds of note, then the chosen kind's choices (`pick`) and how it will read, then "Pin it".
function openPinNote(kind = null, pick = {}) {
  if (!kind) {
    const rows = NOTE_KINDS.map((k) => {
      const def = NOTES[k], why = pinWhy(k);
      return `<button data-kind="${k}" ${why ? 'disabled' : ''}>${def.icon} <b>${t(`note.${k}`)}</b>${def.cost ? ` <span class="cost">${t('ui.cost', { cost: def.cost })}</span>` : ''}<br><small>${why || t(`note.${k}.does`, { name: sel.name })}</small></button>`;
    }).join('');
    openCard(sel, 'pin', `<h2>📌 ${t('note.pinTitle')}</h2><p class="intro">${t('note.pinIntro')}</p><div class="choices note-kinds">${rows}</div>
      <div class="actions"><button id="pin-back">${t('note.back')}</button></div>`);
    for (const b of $('card').querySelectorAll('[data-kind]')) b.onclick = () => openPinNote(b.dataset.kind);
    $('pin-back').onclick = () => (closeCard(), openNews());
    return;
  }
  const def = NOTES[kind];
  for (const [name, ids] of Object.entries(def.pick ?? {})) pick[name] ??= kind === 'sale' && name === 'what' ? ids.find(canSell) ?? ids[0] : ids[0];
  // A party today whose hour has gone (or is too close): the first hour still to come, or tomorrow.
  const gone = (h) => pick.day === 'today' && (minutes % 1440) >= h * 60 - 30;
  if (kind === 'party' && gone(pick.hour)) {
    const h = def.pick.hour.find((x) => !gone(x));
    if (h) pick.hour = h;
    else pick.day = 'tomorrow';
  }
  const groups = Object.entries(def.pick ?? {}).map(([name, ids]) => `<div class="note-pick"><span>${t(`note.pick.${name}`)}</span>${ids.map((id) => {
    const off = (kind === 'sale' && !canSell(id)) || (kind === 'party' && (name === 'hour' ? gone(id) : id === 'today' && def.pick.hour.every(gone)));
    return `<button data-pick="${name}" data-id="${id}" class="${pick[name] === id ? 'on' : ''}" ${off ? 'disabled' : ''}>${name === 'hour' ? hhmm(id * 60) : t(`note.${kind}.${name}.${id}`)}</button>`;
  }).join('')}</div>`).join('');
  const note = { kind, pick, at: minutes, by: sel.name };
  openCard(sel, 'pin', `<h2>${def.icon} ${t(`note.${kind}`)}</h2><p class="intro">${t(`note.${kind}.does`, { name: sel.name })}</p>${groups}
    <div class="note-paper" style="background:#${def.colour.toString(16).padStart(6, '0')}">📌 ${t(`note.${kind}.board`, noteVars(note))}</div>
    <div class="actions"><button id="pin-back">${t('note.back')}</button><button class="go" id="pin-it">📌 ${t('note.pinIt')}${def.cost ? ` <span class="cost">${t('ui.cost', { cost: def.cost })}</span>` : ''}</button></div>`);
  for (const b of $('card').querySelectorAll('[data-pick]')) b.onclick = () => openPinNote(kind, { ...pick, [b.dataset.pick]: b.dataset.pick === 'hour' ? Number(b.dataset.id) : b.dataset.id });
  $('pin-back').onclick = () => openPinNote();
  $('pin-it').onclick = () => {
    pinNote(kind, pick);
    closeCard();
    openNews();
  };
}
function pinNote(kind, pick = {}, by = sel) {
  const def = NOTES[kind];
  if (def.cost) household.money -= def.cost;
  const n = { id: board.next++, kind, pick: { ...pick }, at: minutes, by: by.name, answers: 0, from: [], coming: [] };
  n.until = kind === 'party' ? notePartyAt(n) + 60 : minutes + NOTE.days * 1440;
  board.mine.push(n);
  board.at = Math.min(board.at, minutes + NOTE.every);
  by.count('pinNote');
  toast(t('note.pinned', { name: by.name, note: t(`note.${kind}`) }));
  drawBoardNotes();
  save();
  return n;
}
// Whether there is any of it to sell (a sale note): paintings on the pile, ripe vegetables; a cake is baked to order.
function canSell(what) {
  const side = household.side;
  if (!side) return false;
  return what === 'paintings' ? side.paintings.length > 0 : what === 'veg' ? side.veg >= 100 : true;
}
// One of the note's things sold to whoever answered: the coins.
function sellFromNote(l, note) {
  const side = household.side, what = note.pick.what;
  if (!side || !canSell(what)) return 0;
  const lv = (id) => skillLevel(l.skills[id] ?? 0);
  let coins;
  if (what === 'paintings') coins = side.paintings.shift();
  else if (what === 'veg') {
    coins = Math.round(EARNING.veg.worth(lv('gardening')) * (household.crop?.worth ?? 1));
    side.veg = 0;
  } else {
    coins = 12 + 4 * lv('cooking');
    l.needs.energy = Math.max(0, l.needs.energy - 10);
  }
  household.money += coins;
  side.earned += coins;
  return coins;
}
// Answering a town note, from the board.
function answerTownNote(n) {
  const def = n && townNoteById(n.kind), who = n && townPerson(n.who);
  if (!def || !who || n.answered) return;
  const { seek, bargain, party, diary, ...out } = def.answer;
  const words = { name: sel.name, who: who.name, house: who.house ? houseTitle(who.house) : '' };
  n.answered = true;
  closeCard();
  sel.count('townNote');
  if (seek) {
    board.seek = n.id;
    n.went = Object.fromEntries(lives.map((l) => [l.name, l.tally?.[`go.${seek}`] ?? 0]));
    toast(t(`townNote.${def.id}.done`, words));
    if (sel.place !== places[seek] && seek === 'park') sel.command(offerById('Door_1', 'goPark'));
    drawBoardNotes();
    return save();
  }
  if (bargain) {
    const cheap = SHOP.filter((x) => x.use?.decor && x.price <= 40 && !x.skills);
    const item = cheap[Math.floor(Math.random() * cheap.length)], cost = Math.ceil(item.price / 2);
    if (household.money >= cost) {
      household.money -= cost;
      storage.push(item.id);
      Object.assign(words, { item: t(`shop.${item.id}`), cost });
    }
  }
  if (party && who.house) deck.party = { id: who.house, day: Math.floor(minutes / 1440) };
  eventOutcome(sel, { id: `townNote.${def.id}`, icon: def.icon }, who, mateOf(sel), out);
  toast(t(`townNote.${def.id}.done${words.item ? '.bought' : ''}`, words));
  save();
}
// The board, every UI tick: notes run out, a party note's party begins, the town pins its own (perhaps, once a day
// from 09:00), the lost cat is found, and every NOTE.every game minutes the town reads the household's notes (one
// answer a look, a call or a knock).
function notesTick() {
  if (!townLifeOn || !colleaguesIn || !neighboursIn) return;
  const day = Math.floor(minutes / 1440), hour = (minutes % 1440) / 60;
  for (const n of board.mine.filter((n) => n.kind === 'party' && !n.done && minutes >= notePartyAt(n))) {
    n.done = true;
    const host = lives.find((l) => l.present && l.place === home);
    if (host && awake(minutes)) throwParty(host, { paid: true, extra: n.coming });
    else toast(t('note.party.nobody'));
  }
  board.mine = board.mine.filter((n) => n.until > minutes);
  board.town = board.town.filter((n) => n.until > minutes && townPerson(n.who));
  if (board.townDay !== day && hour >= 9) {
    board.townDay = day;
    if (board.town.length < NOTE.town.most && Math.random() < NOTE.town.perDay) {
      const got = pickTownNote(notePeople(sel), hour, board.town.map((n) => n.kind), Math.random);
      if (got) {
        board.town.push({ id: board.next++, kind: got.note.id, who: got.who.life.who, pick: got.pick, at: minutes, until: minutes + NOTE.town.days * 1440 });
        townLife.unread++;
      }
    }
  }
  if (boardShown !== boardKey()) drawBoardNotes();
  // The lost cat: found once one of them is where it was seen, or has been there since (the tally's `go.park` went
  // up: at speed a stop in the park can be over between two looks).
  const seek = board.seek != null ? board.town.find((n) => n.id === board.seek) : null;
  if (board.seek != null && !seek) board.seek = null;
  if (seek && !card) {
    const def = townNoteById(seek.kind), who = townPerson(seek.who);
    const went = `go.${def.answer.seek}`;
    if (lives.some((l) => (l.present && l.place === places[def.answer.seek]) || (l.tally?.[went] ?? 0) > (seek.went?.[l.name] ?? 0))) {
      board.seek = null;
      board.town = board.town.filter((n) => n !== seek);
      const { seek: _, diary, ...out } = def.answer;
      eventOutcome(sel, { id: `townNote.${def.id}`, icon: def.icon }, who, null, out);
      if (diary) milestone(def.icon, `townNote.${def.id}.diary`, { name: sel.name, who: who.name });
      toast(t(`townNote.${def.id}.found`, { name: sel.name, who: who.name }));
      drawBoardNotes();
    }
  }
  // The town reads the household's notes.
  if (minutes < board.at || card || placing || !eventFree(sel)) return;
  board.at = minutes + NOTE.every;
  if (hour < NOTE.hours[0] || hour >= NOTE.hours[1]) return;
  for (const n of board.mine) {
    const def = NOTES[n.kind];
    if (n.answers >= def.answers || n.done || (n.kind === 'sale' && !canSell(n.pick.what))) continue;
    const people = notePeople(sel).filter((p) => !n.from.includes(p.life.who) && !guests.some((g) => g.life === p.life));
    const p = pickAnswer(n.kind, people, sel, getOn, Math.random);
    if (!p) continue;
    n.answers++;
    n.from.push(p.life.who);
    window.__life.lastNoteAnswer = { note: n.kind, who: p.life.name, at: minutes };
    return openEvent(def.answer, p.life, sel, { vars: noteVars(n), note: n });
  }
}
// The notes on the board in the street (dressing.mjs `boardNotes`): the household's, then the town's.
let boardShown = null;
const boardKey = () => [...board.mine.map((n) => n.kind), '|', ...board.town.map((n) => `${n.kind}${n.id === board.seek ? '?' : ''}`)].join(',');
const boardFx = boardNotes();
function drawBoardNotes() {
  const item = street?.items.find((i) => i.use?.board);
  if (!item) return;
  if (!boardFx.group.parent) {
    street.group.add(boardFx.group);
    boardFx.group.matrixAutoUpdate = false;
    boardFx.group.matrix.copy(item.obj.matrix);
  }
  boardShown = boardKey();
  boardFx.show([
    ...board.mine.map((n) => ({ colour: NOTES[n.kind].colour, icon: NOTES[n.kind].icon })),
    ...board.town.map((n) => ({ colour: townNoteById(n.kind)?.colour ?? 0xffffff, icon: townNoteById(n.kind)?.icon ?? '📌' }))
  ]);
}
function openDiary() {
  if (card || placing) return;
  const rows = [...diary].reverse().map((d) => `<div class="diary-row"><span class="when">${t('ui.day.short', { day: Math.floor(d.at / 1440) + 1 })} · ${hhmm(d.at)}</span><span class="icon">${d.icon}</span><span>${t(d.key, keyVars(d.vars))}</span></div>`).join('');
  openCard(sel, 'diary', `<h2>📖 ${t('diary.title', { names: lives.map((l) => l.name).join(', ') })}</h2>${rows || `<p class="intro">${t('diary.empty')}</p>`}
    <div class="actions"><button id="card-close">${t('ui.close')}</button></div>`);
  $('card-close').onclick = closeCard;
}
// ---- things happen (round 16, phase 3: events.mjs) ----
// Now and then a small event for the Sim you look after: a card with two or three choices, the dice, and what came of it
// put into what the game already has (moodlets, needs, bonds, coins, happy points, the tally, the life story, a guest, a
// party, a trip). Never while a card is open, at a work station, asleep, or on the way somewhere.
const placeKey = (p) => (p === home ? 'home' : p === park ? 'park' : p === office ? 'office' : p === street ? 'street' : p && p === places.shops ? 'shops' : p && p === places.town ? 'town' : p?.house ? 'house' : p?.work ?? null);
function weatherNow() {
  if (weatherForced) return weatherForced;
  // Christmas mode: a white Christmas, every day.
  if (xmas) return 'snow';
  if (!weatherOn) return 'sun';
  const day = Math.floor(minutes / 1440);
  if (weather?.day !== day) weather = { day, id: rollWeather(Math.random, calendarOn ? seasonById(seasonNow()).weather : null), told: false };
  return weather.id;
}
// Once a day, what the weather is (a toast), and how it looks: rain or snow outdoors, no ducks on the pond in the rain;
// the snowmen melt when the snow goes.
const weatherFx = weatherLook();
if (weatherFx) scene.add(weatherFx.group);
if (xmas) seasonLook('winter');
const ducks = park.moving.find((m) => m.kind === 'ducks')?.pond.ducks ?? [];
const snowmen = [];
function weatherTick() {
  const id = weatherNow();
  if (weatherOn && weather && !weather.told && (minutes % 1440) >= 6 * 60) (weather.told = true), toast(t('weather.today', { icon: WEATHER[id].icon, weather: t(`weather.${id}`) }));
  // Christmas mode: the snow in the home's garden too (none inside the walls: `hole`), and a little heavier.
  const outdoors = view === park || (!!places.town && view === places.town) || (!!street && view === street) || (!!view.shops && view === places.shops);
  // Round 20: and in any home's garden, whatever the weather (the windows are clear glass now).
  weatherFx?.set(WEATHER[id].look, outdoors || !!view.yard, { hole: view.yard ? view.bounds : view.shops ? shopping.room : null, heavy: xmas });
  for (const m of ducks) m.visible = id !== 'rain';
  if (id !== 'snow') for (const s of snowmen.splice(0)) s.removeFromParent();
  puddlesTick(id === 'rain');
}
// Christmas mode: everyone in view out of doors (the park, the street, the home's garden on the way out) in a coat, a
// hat with a bobble and a scarf; a Santa hat at a Christmas party at home.
// Made the first time someone needs them (25–40 ms each: one a tick, so a crowd in the park comes in over a second).
function winterTick() {
  if (!xmas) return;
  let made = false;
  for (const l of everyone) {
    if (!inView(l) || l.redressing) continue;
    const out = l.place === park || (!!places.town && l.place === places.town) || (!!street && l.place === street) || (!!places.shops && l.place === places.shops && !shopping.shopOf(l)) || !l.place.grid.indoors(l.sim.position);
    const santa = !!homeParty && l.place === home;
    const kind = santa ? 'santa' : out ? 'out' : null;
    if (!l.winter) {
      if (!kind || made || l.winter === false) continue;
      made = true;
      l.winter = winterWear(l.sim.body, woolFor(l.name, COLOUR_HEX[l.likes?.colour] ?? null)) ?? false;
      if (!l.winter) continue;
    }
    if (l.winter.shown !== kind) l.winter.show(kind);
  }
}
// Round 18: the puddles (world.mjs `PUDDLE`, in the park and on the street) fill over two game hours of rain and dry up
// over three after it; a game that starts in the rain has them already. Not saved.
let wet = null, wetAt = 0;
function puddlesTick(raining) {
  const was = wet;
  wet = wet === null ? (raining ? 0.8 : 0) : Math.min(1, Math.max(0, wet + ((raining ? 1 / 120 : -1 / 180) * (minutes - wetAt))));
  wetAt = minutes;
  if (was !== null && Math.abs(wet - was) < 0.002 && wet !== 0 && wet !== 1) return;
  if (was === wet) return;
  for (const p of [park, street, places.town]) if (p) wetPuddles(p.items, wet);
}
// The water a jump in a puddle throws up (dressing.mjs `splashLook`), at each landing (sim.mjs `splashes`).
const splashFx = splashLook();
if (splashFx) scene.add(splashFx.points);
const splashSeen = new Map();
// Round 19: the autumn's pile of leaves, put down where someone starts jumping in it and taken away when they stop.
const leaves = leafHeap();
scene.add(leaves);
let leavesFor = null;
function splashTick(dt) {
  PUDDLE_TIME.value += dt;
  TWINKLE.value += dt; // the Christmas tree's lights (world.mjs XMAS_TREE)
  WIND.value += dt; // the leaves in the wind (world.mjs `grown`)
  if (!splashFx) return;
  splashFx.tick(dt);
  for (const l of everyone) {
    const n = l.sim.splashes ?? 0;
    // Round 19: an offer's `splash` colour (the autumn's pile of leaves), or water.
    if (n !== (splashSeen.get(l) ?? 0) && inView(l) && l.sim.state === 'splash') splashFx.burst(l.sim.position.clone().setY(0.03), l.doing?.offer.splash ?? null);
    splashSeen.set(l, n);
  }
  const jumper = everyone.find((l) => inView(l) && l.doing?.offer.id === 'leafPile' && l.sim.state === 'splash');
  if (jumper !== leavesFor) {
    leavesFor = jumper ?? null;
    leaves.visible = !!jumper;
    if (jumper) leaves.position.copy(jumper.sim.position).setY(0);
  }
}
// ---- the calendar's day (round 16, phase 6; calendar.mjs) ----
// Each step (townTick): a new season recolours the garden and the park (dressing.mjs seasonLook, nothing new drawn),
// sets the planter's crop (life.mjs, `household.crop`), and is announced once.
let seasonShown = null;
function calendarTick() {
  if (!calendarOn) return;
  const d = dateNow();
  birthdaysTick(d);
  townEventsTick(d);
  weekendTick();
  const season = seasonNow(); // Christmas mode: winter whatever the game's season
  if (season !== seasonShown) {
    seasonLook(season);
    household.crop = seasonById(season).crop;
    const first = seasonShown == null;
    seasonShown = season;
    const told = `${d.year}.${season}`;
    if (calendar.told !== told) {
      calendar.told = told;
      toast(t(first ? 'season.now' : 'season.new', { icon: seasonById(season).icon, season: t(`season.${season}`) }));
    }
  }
}
// The day's birthdays (6.2), once a day from BIRTHDAY.at: someone in the household's is told, and their friends bring
// presents; a townsperson's goes on the notice board. `calendar.day`: the last day done (a reload doesn't do it twice).
function birthdaysTick(d) {
  const day = Math.floor(minutes / 1440);
  if (calendar.day === day || (minutes % 1440) < BIRTHDAY.at * 60) return;
  calendar.day = day;
  for (const l of lives) if (birthdayOf(l) === d.yearDay) birthday(l);
  if (townLifeOn) for (const o of npcs()) if (!lives.includes(o) && birthdayOf(o) === d.yearDay) tellNews({ icon: '🎂', key: 'news.birthday', vars: { a: o.name }, who: [o.name] }, day + 1);
}
function birthday(l) {
  l.addMoodlet('birthday');
  toast(t('birthday.today', { name: l.name }));
  milestone('🎂', 'diary.birthday', { name: l.name });
  if (aimsOn) giveWant(l, 'birthdayCake');
  // Presents from their closest friends in the town, each one of their favourite things (likes.mjs), as a friend knows.
  const friends = npcs().filter((o) => !lives.includes(o) && (peekBond(l, o)?.friendship ?? 0) >= BIRTHDAY.friends)
    .sort((a, b) => peekBond(l, b).friendship - peekBond(l, a).friendship).slice(0, BIRTHDAY.most);
  for (const [k, o] of friends.entries()) {
    const kind = PRESENT_KINDS[(birthdayOf(l) + k) % PRESENT_KINDS.length];
    bondOf(l, o).friendship += BIRTHDAY.presentFriendship;
    l.addMoodlet('present');
    toast(l.likes ? t(`birthday.present.${kind}`, { a: o.name, b: l.name, thing: t(`like.${kind}.${l.likes[kind]}`) }) : t('birthday.present', { a: o.name, b: l.name }));
  }
  if (friends.length) milestone('🎁', 'diary.presents', { name: l.name, n: friends.length });
  window.__life.lastBirthday = { name: l.name, presents: friends.map((o) => o.name), at: minutes };
}
// The birthday cake (baked or bought: actions.mjs `bakeCake`, `orderCake`): whoever's birthday it is blows out the
// candles, once a birthday (`calendar.cake`: the year each one last had it).
function birthdayCake(by, how) {
  for (const l of lives.filter(birthdayToday)) {
    if (calendar.cake[l.name] === yearKey()) continue;
    calendar.cake[l.name] = yearKey();
    l.addMoodlet('birthdayCake');
    l.count('birthdayCake');
    milestone('🎂', `diary.cake.${how}`, { name: l.name, by: by.name });
    toast(t('birthday.candles', { name: l.name }));
  }
}
// ---- Christmas mode (christmas.mjs) ----
// What the page does for it beyond the snow (`weatherNow`), the winter look (`calendarTick`), the clothes
// (`winterTick`), the party (`throwParty`) and the shop (`openShop`): the bonus at work, Christmas morning, the pet's
// present, the tree in the garden, the lights along the street and a big tree in the park, and a welcome.
// The Christmas bonus: with a day's pay at work (Life `payDay` → `onPay`), once a Christmas for each of the household.
function christmasBonus(l, dayPay) {
  if (!xmas || !lives.includes(l) || xmasState.bonus[l.name]) return;
  const bonus = bonusFor(dayPay);
  xmasState.bonus[l.name] = bonus;
  household.money += bonus;
  l.addMoodlet('xmasBonus');
  l.hearts.push({ icon: '💰' });
  toast(t('xmas.bonus', { name: l.name, bonus }));
  milestone('💰', 'xmas.diary.bonus', { name: l.name, bonus });
  save();
}
// The pet's present (pets.mjs `petPresent`): a toy of its own.
function petPresented(l) {
  const pet = pets[0];
  if (pet?.name) toast(t(`xmas.pet.${PET_PRESENT.toy[pet.kind] ?? 'bone'}`, { name: l.name, pet: pet.name }));
}
// Christmas morning: from MORNING.at on the first game morning on or after Christmas Eve (this computer's date), once a
// Christmas. Everyone in the household gets presents from their closest friends in the town (one of PRESENTS each,
// chosen for what they like), a moodlet, and a line in the life story.
function christmasMorningTick() {
  if (!xmas || xmasState.morning || !pastEve(new Date()) || !colleaguesIn) return;
  const hour = (minutes % 1440) / 60;
  if (hour < MORNING.at || hour > 20) return;
  xmasState.morning = true;
  toast(t('xmas.morning'));
  for (const l of lives) {
    l.addMoodlet('christmasMorning');
    const friends = npcs().filter((o) => !lives.includes(o) && (peekBond(l, o)?.friendship ?? 0) >= MORNING.friends)
      .sort((a, b) => peekBond(l, b).friendship - peekBond(l, a).friendship).slice(0, MORNING.most);
    // Housemates give each other something too.
    const from = [...lives.filter((o) => o !== l), ...friends];
    from.forEach((o, k) => {
      const liked = PRESENTS.filter((p) => p.like && l.likes);
      const p = liked.length ? liked[(k + l.name.length) % liked.length] : PRESENTS[(k * 3 + l.name.length) % PRESENTS.length];
      bondOf(l, o).friendship += MORNING.friendship;
      toast(t(p.like && l.likes ? `xmas.got.${p.like}` : 'xmas.got', { a: o.name, b: l.name, thing: t(`xmas.present.${p.id}`), fav: l.likes && p.like ? t(`like.${p.like}.${l.likes[p.like]}`) : '' }));
    });
    milestone('🎄', 'xmas.diary.morning', { name: l.name, n: from.length });
  }
  save();
}
// The tree in the garden (christmas.mjs GARDEN, in the Home Store's catalogue): outside the home's front, right of
// the patio, taller than the one indoors. Made again whenever the home is (a move, an extension).
let gardenTree = null;
function madeObject(model, height) {
  const g = new THREE.Group();
  for (const part of model.parts) {
    const m = new THREE.Mesh(part.geometry, part.material);
    m.matrixAutoUpdate = false;
    m.matrix.copy(part.matrix);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  g.scale.setScalar(height);
  return g;
}
function gardenTreeTick() {
  if (!xmas || !xmasState.garden || gardenTree?.parent === home.group) return;
  gardenTree ??= madeObject(MADE.XMAS_TREE, 2.6);
  gardenTree.position.set(home.bounds.w / 2 + 2.7, 0, home.bounds.d / 2 + 0.6);
  home.group.add(gardenTree);
  // Round 20: people walk in the garden now: round it.
  const { x, z } = gardenTree.position;
  home.yard?.blocks.push(new THREE.Box3(new THREE.Vector3(x - 0.75, 0, z - 0.75), new THREE.Vector3(x + 0.75, 2, z + 0.75)));
  home.grid.rebuild(home.items);
}
function buyGardenTree() {
  if (xmasState.garden || household.money < GARDEN.price) return;
  household.money -= GARDEN.price;
  xmasState.garden = true;
  gardenTreeTick();
  sel.addMoodlet('festive');
  toast(t('xmas.garden.bought', { name: sel.name }));
  milestone('🎄', 'xmas.diary.garden', { name: sel.name });
  save();
}
// The town at Christmas: fairy lights along Sunny Lane, and a big tree in the park, lit (the same tree, 3.6 m). The
// park's tree stands on the plaza's east side, clear of the dance floor in the middle, the benches on the diagonals
// and the fair's stalls; it is one of the park's things (like its bushes: looked at, walked round), so the walk grid
// keeps people out of it, also when the grid is made again.
const XMAS_PARK_TREE = { x: 3.0, z: 0, height: 3.6, foot: 1.2 }; // (foot: as far as its low branches reach)
function christmasTown() {
  if (!xmas) return;
  const { x, z, height, foot } = XMAS_PARK_TREE;
  const tree = madeObject(MADE.XMAS_TREE, height);
  tree.position.set(x, 0, z);
  tree.rotation.y = Math.PI / 2;
  park.group.add(tree);
  const item = { name: 'XmasTree', obj: tree, use: null, footprint: new THREE.Box3(new THREE.Vector3(x - foot, 0, z - foot), new THREE.Vector3(x + foot, height, z + foot)), half: new THREE.Vector3(foot, height / 2, foot) };
  park.items.push(item);
  park.grid.block(item);
}
let streetLit = false;
function christmasStreet() {
  if (!xmas || streetLit || !street) return;
  streetLit = true;
  const fr = street.street.fronts, z = -STREET_SIZE.d / 2 + XMAS_STREET_Z;
  const line = [];
  for (let x = fr[0].x - 2; x <= fr[fr.length - 1].x + 2; x += 6) line.push([x, z]);
  street.group.add(eventDecor('lights', line));
  // Their poles are walked round (as the park's tree is).
  for (const [x, pz] of line) {
    const item = { name: 'XmasPole', obj: new THREE.Object3D(), use: null, footprint: new THREE.Box3(new THREE.Vector3(x - 0.06, 0, pz - 0.06), new THREE.Vector3(x + 0.06, 3.1, pz + 0.06)), half: new THREE.Vector3(0.06, 1.55, 0.06) };
    street.items.push(item);
    street.grid.block(item);
  }
}
const XMAS_STREET_Z = 12.7;
christmasTown();
// Once, when a game starts in Christmas mode: what there is to do.
function christmasWelcome() {
  if (!xmas || xmasState.told) return;
  xmasState.told = true;
  toast(t('xmas.welcome'));
}
// The present card (social.mjs `xmasGift`): which present, and what it costs; then off to give it.
function openPresents(other, x, y) {
  const rows = PRESENTS.map((p) => `<button data-present="${p.id}" ${household.money < p.price ? 'disabled' : ''}>${p.icon} ${t(`xmas.present.${p.id}`).replace(/^./, (c) => c.toUpperCase())} <span class="cost">${t('ui.cost', { cost: p.price })}</span></button>`).join('');
  $('menu').innerHTML = `<div class="with">${t('xmas.pick', { name: other.name })}</div>${rows}`;
  for (const b of $('menu').querySelectorAll('[data-present]'))
    b.onclick = () => {
      const p = presentById(b.dataset.present);
      sel.command({ ...interactionById('xmasGift'), cost: p.price, friendship: p.friendship, present: p.id, presentLike: p.like ?? null }, null, null, other);
      $('menu').hidden = true;
    };
  showMenu(x, y, PRESENTS.length + 1);
}
// ---- the town's events (round 16, phase 6.3; calendar.mjs TOWN_EVENTS) ----
// One a season. On the notice board TOWN_EVENT.ahead days before; on the morning, told, with a wish to go; its stalls
// up at its place (round the park's plaza, or along the street's far pavement) from a little before it opens until it
// closes, under bunting or fairy lights. While someone from the household is there, up to TOWN_EVENT.people of the
// town's people come (each to a stall first, then as they like); the rest of the town stays data. Going counts
// 'townEvent'; the show's contest gives a rosette, coins and happy points by how good they are at its skill (PRIZES).
// `calendar.events[id]`: the game day it was advertised for, the day it was told, who went and who entered (by day).
let fair = null, fairBusy = false; // the event up now: { e, place, items, decor, people }
const eventPlace = (e) => (e.place === 'street' ? street : park);
const evName = (e) => t(`townEvent.${e.id}`);
function stallSpots(e) {
  if (e.place === 'street') {
    const fr = street.street.fronts, mid = (fr[0].x + fr[fr.length - 1].x) / 2, z = -STREET_SIZE.d / 2 + 11.3;
    return [[mid - 5, z, Math.PI], [mid - 7.5, z, Math.PI], [mid + 6.5, z, Math.PI]];
  }
  return [113, 162, -45].map((a) => {
    const x = 3.8 * Math.cos((a * Math.PI) / 180), z = 3.8 * Math.sin((a * Math.PI) / 180);
    return [x, z, Math.atan2(-x, -z)];
  });
}
function decorLine(e) {
  if (e.place === 'street') {
    const fr = street.street.fronts, mid = (fr[0].x + fr[fr.length - 1].x) / 2, z = -STREET_SIZE.d / 2 + 12.7;
    return [-12, -6, 0, 6, 12].map((dx) => [mid + dx, z]);
  }
  return [67.5, 112.5, 157.5, 247.5, 292.5, 337.5, 67.5].map((a) => [5 * Math.cos((a * Math.PI) / 180), 5 * Math.sin((a * Math.PI) / 180)]);
}
function townEventsTick(d) {
  const hour = (minutes % 1440) / 60, day = Math.floor(minutes / 1440);
  if (hour >= BIRTHDAY.at)
    for (const e of TOWN_EVENTS) {
      const until = (yearDayOf(e.season, e.day) - d.yearDay + YEAR_DAYS) % YEAR_DAYS, st = (calendar.events[e.id] ??= {});
      if (until < 1 || until > TOWN_EVENT.ahead || st.advertised === day + until) continue;
      st.advertised = day + until;
      const news = { icon: e.icon, key: 'news.townEvent', vars: { event: `townEvent.${e.id}`, where: `townEvent.where.${e.place}`, when: t(until === 1 ? 'townEvent.tomorrow' : 'townEvent.inDays', { n: until, day: t(`day.${weekday(minutes + until * 1440)}`) }), from: hhmm(e.hours[0] * 60) }, who: [] };
      if (townLifeOn) tellNews(news, day + 1);
      else toast(`📰 ${newsText(news)}`);
    }
  const e = townEventOn(d), st = e && (calendar.events[e.id] ??= {});
  if (e && st.told !== day && hour >= BIRTHDAY.at) {
    st.told = day;
    toast(t('townEvent.today', { icon: e.icon, event: evName(e), where: t(`townEvent.where.${e.place}`), from: hhmm(e.hours[0] * 60), to: hhmm(e.hours[1] * 60) }));
    if (aimsOn) for (const l of lives) giveWant(l, 'townEvent');
  }
  const up = !!e && hour >= e.hours[0] - TOWN_EVENT.before && hour < e.hours[1];
  if (up && !fair && !fairBusy) setUpFair(e);
  else if (!up && fair) takeDownFair();
  else if (fair && eventOpen(fair.e, hour)) fairPeople(day);
}
async function setUpFair(e) {
  fairBusy = true;
  const place = eventPlace(e), spots = stallSpots(e);
  const items = await place.add(e.stalls.map((kind, k) => [stallModel(kind), spots[k][0], spots[k][1], spots[k][2], 2.33, { act: 'interact', label: t(`townEvent.stall.${kind}`), offers: `stall_${kind}`, stall: kind }]));
  const decor = eventDecor(e.decor, decorLine(e));
  place.group.add(decor);
  // Round 26: its poles are walked round.
  decorLine(e).forEach(([x, z], k) => place.grid.stand(`fairPole${k}`, new THREE.Box3(new THREE.Vector3(x - 0.06, 0, z - 0.06), new THREE.Vector3(x + 0.06, 2.7, z + 0.06))));
  fair = { e, place, items, decor, people: [] };
  fairBusy = false;
}
function takeDownFair() {
  const { e, place, items, decor } = fair;
  for (const l of everyone) {
    if (items.includes(l.doing?.item)) l.stop('away');
    l.queue = l.queue.filter((q) => !items.includes(q.item));
  }
  for (const o of fair.people) if (o.present && o.place === place && !lives.includes(o)) vanish(o);
  for (const it of items) place.remove(it);
  decor.removeFromParent();
  decorLine(e).forEach((_, k) => place.grid.stand(`fairPole${k}`, null));
  if (lives.some((l) => l.present && l.place === place)) toast(t('townEvent.over', { icon: e.icon, event: evName(e) }));
  fair = null;
}
// While it's open: the town's people there while someone from the household is (and gone when they go), and going counts.
function fairPeople(day) {
  const { e, place, items } = fair, st = calendar.events[e.id];
  const here = lives.filter((l) => l.present && l.place === place);
  for (const l of here) {
    st.went ??= {};
    if (st.went[l.name] === day) continue;
    st.went[l.name] = day;
    l.count('townEvent');
    l.addMoodlet('townEvent');
    milestone(e.icon, 'diary.townEvent', { name: l.name, event: evName(e) });
  }
  const free = (o) => !lives.includes(o) && !o.carer && !o.shift && !workDayNow(o) && !guests.some((g) => g.life === o) && (!o.present || o.place === place);
  const want = here.length ? npcs().filter(free).sort((a, b) => ((a.who * 7 + day) % 13) - ((b.who * 7 + day) % 13)).slice(0, TOWN_EVENT.people) : [];
  for (const o of fair.people) if (!want.includes(o) && o.present && o.place === place) vanish(o);
  for (const [k, o] of want.entries()) {
    if (o.present && o.place === place) continue;
    appear(o, place, false);
    const item = items[k % items.length], [x, z] = [item.obj?.position.x ?? 0, item.obj?.position.z ?? 0];
    const v = new THREE.Vector3(x * 0.6 + (Math.random() - 0.5) * 2, 0, z * (e.place === 'street' ? 1 : 0.6) - (e.place === 'street' ? 1.5 : 0) + (Math.random() - 0.5) * 2);
    if (place.grid.free(v)) o.sim.position.copy(v);
    const offer = offersFor(item).find((x) => x.free !== false && !x.cost);
    if (offer) o.queue.push({ offer, item, by: 'self' });
  }
  if (want.length && !fair.people.length) toast(t('townEvent.crowd', { icon: e.icon, event: evName(e) }));
  fair.people = want;
}
// The show's contest (a skill's): once a Sim a day; a rosette, coins and happy points by how good they are.
function enterContest(l) {
  if (!fair) return;
  const e = fair.e, st = calendar.events[e.id], day = Math.floor(minutes / 1440), contest = t(`townEvent.contest.${e.id}`);
  st.entered ??= {};
  if (st.entered[l.name] === day) return toast(t('townEvent.contest.again', { name: l.name, contest }));
  st.entered[l.name] = day;
  // A career's head start (calendar.mjs `edge`: a baker at the bake-off).
  // Round 19: and the show-stopper perk's (traits.mjs PERKS `contest`).
  const edge = (e.edge?.[l.job?.career] ?? 0) + (l.perks.includes('showStopper') ? PERKS.showStopper.contest : 0);
  const place = contestPlace(skillLevel(l.skills[e.contest] ?? 0) + edge, Math.random);
  window.__life.lastContest = { name: l.name, event: e.id, skill: e.contest, place, edge };
  if (!place) return toast(t('townEvent.contest.none', { name: l.name, contest, skill: t(`skill.${e.contest}`) }));
  const coins = PRIZES.coins[place - 1];
  household.money += coins;
  if (aimsOn) l.points += PRIZES.points[place - 1];
  l.addMoodlet('rosette');
  // Round 19: for the town champion's dream (goals.mjs).
  l.count('rosette');
  l.count(`rosette.${e.id}`);
  if (place === 1) l.count('firstPlace');
  milestone('🏅', 'diary.rosette', { name: l.name, place: t(`townEvent.place.${place}`), contest, event: evName(e) });
  toast(t('townEvent.contest.won', { name: l.name, place: t(`townEvent.place.${place}`), contest, coins }));
}
// ---- weekends (round 16, phase 6.4; calendar.mjs WEEKEND) ----
// Saturday and Sunday, for whoever isn't working that day (a career's own days: work.mjs, the café and the vet work
// Saturdays): a lie-in, free will keener on naps, the telly, reading, cooking and dancing (and less on study), an
// outing in the late morning (the park, or round to a friend's), and the phone and the door busier (events.mjs).
// The market and the kick-about in the park come up only then (events.mjs `days`).
const worksToday = (l) => !!l.job && careerOf(l.job).days.includes(weekday(minutes));
const offToday = (l) => weekendNow() && !worksToday(l);
// How much keener free will is on an offer now: the season's (calendar.mjs SEASONS `lean`), and the weekend's.
function leanOf(l, id, hour) {
  const k = seasonById(seasonNow()).lean[id] ?? 1;
  return offToday(l) ? k * (WEEKEND.lean[id] ?? 1) : k;
}
// Asleep until WEEKEND.lieIn o'clock (Life: the night's sleep doesn't end before then, rested or not).
function lieInNow(l) {
  return offToday(l) && (minutes % 1440) < WEEKEND.lieIn * 60;
}
// The weekend's outing, once a weekend day at WEEKEND.outing.at: each one at home with free will on and nothing asked of
// them may fancy the park, or a friend's (one they are Friends with who is in).
function weekendTick() {
  const day = Math.floor(minutes / 1440), hour = (minutes % 1440) / 60;
  if (!weekendNow() || calendar.outing === day || hour < WEEKEND.outing.at || hour >= WEEKEND.outing.at + 2) return;
  calendar.outing = day;
  const wd = t(`day.${weekday(minutes)}`);
  for (const l of lives) {
    if (!l.freeWill || !l.present || l.place !== home || worksToday(l) || l.card || l.doing?.by === 'you' || l.queue.some((q) => q.by === 'you') || l.doing?.offer.act === 'sleep') continue;
    const r = Math.random();
    if (r < WEEKEND.outing.park) {
      l.queue.push({ offer: offerById('Door_1', 'goPark'), by: 'self' });
      toast(t('weekend.park', { name: l.name, day: wd }));
    } else if (r < WEEKEND.outing.park + WEEKEND.outing.visit) {
      const f = npcs().filter((o) => !lives.includes(o) && o.house && (peekBond(l, o)?.friendship ?? 0) >= WEEKEND.outing.friends && homeNow(o)).sort((a, b) => peekBond(l, b).friendship - peekBond(l, a).friendship)[0];
      if (!f) continue;
      housePlace(f.house).then(() => l.queue.push({ offer: goTo(f.house), by: 'self' }));
      toast(t('weekend.visit', { name: l.name, other: f.name, day: wd }));
    }
    window.__life.lastOuting = { name: l.name, r, day };
  }
}
// A snowman where they built it (the park's `buildSnowman`), three at most.
function buildSnowman(l) {
  if (l.place !== park || weatherNow() !== 'snow') return;
  const s = snowman();
  s.position.copy(l.sim.position).add(new THREE.Vector3(0, 0, 0.75).applyQuaternion(l.sim.group.quaternion)).setY(0);
  s.rotation.y = l.sim.group.rotation.y + Math.PI;
  park.group.add(s);
  snowmen.push(s);
  if (snowmen.length > 3) snowmen.shift().removeFromParent();
}
const mateOf = (l) => lives.find((o) => o !== l && !o.carer && o.present && o.place === l.place) ?? null;
function eventCtx(l) {
  const f = factsOf(l);
  return {
    place: placeKey(l.place), hour: (minutes % 1440) / 60, day: Math.floor(minutes / 1440), weekday: weekday(minutes), weather: weatherNow(), season: seasonNow(), weekend: weekendNow(),
    traits: l.traits, likes: l.likes, goal: l.goal?.id ?? null, money: household.money, job: f.job, friends: f.friends, romance: f.romance,
    babies: f.babies, has: f.has, mate: mateOf(l)?.name ?? null, seen: deck.seen,
    // Round 17: the household's pet, when it is at home (not out on a walk).
    pet: homePet()?.kind ?? null
  };
}
// The town's people an event can be about, and how they stand with `l`.
const eventPeople = (l) =>
  npcs().filter((o) => !lives.includes(o) && !o.carer).map((o) => ({
    life: o, friendship: peekBond(l, o)?.friendship ?? 0, romance: peekBond(l, o)?.romance ?? 0, traits: o.traits, neighbour: neighbours.includes(o), colleague: colleagues.includes(o),
    free: !o.shift && !workDayNow(o) && !guests.some((g) => g.life === o),
    // Round 16, phase 6.2: with the calendar on, a birthday party or cake at work is on their birthday only.
    birthday: calendarOn ? birthdayToday(o) : undefined,
    house: !!o.house && HOUSES.some((h) => h.id === o.house && h.kind === 'lived')
  }));
// Round 16, phase 3: why an offer isn't there now (a key for the menu's note), or null: in a power cut at home, the telly
// and the oven.
function offerWhy(l, offer, item = null) {
  const shut = shopping?.why(l, offer, item) ?? outside?.why(l, offer);
  if (shut) return shut;
  if (deck.powerOff > minutes && l.place === home && POWER_CUT.off.includes(offer.id)) return 'event.powerOff';
  // Round 16, phase 3.4: the weather's (no ducks to feed in the rain).
  const w = weatherNow();
  if (WEATHER[w].off.includes(offer.id)) return `weather.${w}.off`;
  // Round 16, phase 5.4: one pet a household.
  if (offer.id === 'adoptPet' && pets.length >= MAX_PETS) return 'pet.have';
  // Round 16, phase 5.2: no paintings to sell yet, the vegetables not ripe, not good enough at music to busk.
  if (offer.earn && household.side && lives.includes(l)) return earnWhy(offer, household.side, levelsOf(l.skills, skillLevel));
  return null;
}
// An offer only in one weather (actions.mjs `weather`: a snowman) isn't there at all in another.
// Round 19: and the season's (`season`: only then, with the calendar on).
const inWeather = (offer) => (!offer.weather || offer.weather === weatherNow()) && (!offer.season || offer.season === seasonNow()) && (!offer.christmas || xmas);
// What isn't on offer now, by id (wishes for them don't come up).
const offNow = () => [...WEATHER[weatherNow()].off, ...(deck.powerOff > minutes ? POWER_CUT.off : [])];
const eventFree = (l) => l.present && !l.card && !l.doing?.offer.task && l.doing?.offer.act !== 'sleep' && l.doing?.offer.act !== 'travel';
function eventsTick() {
  if (!eventsOn || !colleaguesIn || card || placing || moving || !eventFree(sel)) return;
  if (forcedEvent && neighboursIn) {
    const e = eventById(forcedEvent);
    forcedEvent = null;
    if (e) return openEvent(e, pickWho(e, eventPeople(sel)));
  }
  if (deck.powerOff && minutes >= deck.powerOff) (deck.powerOff = 0), toast(t('event.powerBack'));
  const day = Math.floor(minutes / 1440);
  if (deck.day !== day) Object.assign(deck, { day, today: 0 });
  deck.next ??= minutes + 60;
  if (minutes < deck.next) return;
  deck.next = minutes + DECK.every;
  const m = minutes % 1440;
  if (m < DECK.from || m >= DECK.to || deck.today >= DECK.most || minutes - (deck.last ?? -1e9) < DECK.gap) return;
  // The chance a look brings one: `perDay` over the looks in a day that aren't in the gap after one.
  // Round 16, phase 6.4: a few more at the weekend (events.mjs DECK `weekend`).
  const perDay = DECK.perDay * (weekendNow() ? DECK.weekend.perDay : 1);
  if (Math.random() >= perDay / ((DECK.to - DECK.from - perDay * DECK.gap) / DECK.every)) return;
  const got = pickEvent(eventCtx(sel), eventPeople(sel));
  if (got) openEvent(got.event, got.who);
}
// The card. `who`: the person it is about (or null).
// Round 18: `ctx.vars` more words for the card; `ctx.note` the household's note it answers (notes.mjs).
function openEvent(e, who = null, l = sel, ctx = {}) {
  const day = Math.floor(minutes / 1440);
  if (deck.day !== day) Object.assign(deck, { day, today: 0 });
  deck.seen[e.id] = day;
  deck.today++;
  deck.last = minutes;
  const c = eventCtx(l), mate = mateOf(l);
  const vars = { name: l.name, who: who?.name ?? '', mate: mate?.name ?? '', house: who?.house ? houseTitle(who.house) : '', pet: pets[0]?.name ?? '', ...(ctx.vars ?? {}) };
  const head = e.kind === 'call' ? `📞 ${t('event.ringing', vars)}` : e.kind === 'knock' ? `🚪 ${t('event.knock', vars)}` : '';
  const shown = e.choices.filter((ch) => !ch.when || ch.when(c));
  const buttons = shown
    .map((ch, i) => {
      const short = ch.cost && household.money < ch.cost;
      // Round 16, phase 5.4: keeping the cat, with pets on (and no pet yet).
      const later = ch.later && !(ch.pets && skillsOn);
      const full = ch.pets && skillsOn && pets.length >= MAX_PETS;
      return `<button data-i="${i}" ${short || later || full ? 'disabled' : ''}>${ch.icon} ${t(`event.${e.id}.${ch.id}`, vars)}${ch.cost ? ` <span class="cost">${t('ui.cost', { cost: ch.cost })}</span>` : ''}${later ? ` <small>${t('event.later')}</small>` : full ? ` <small>${t('pet.have')}</small>` : ''}</button>`;
    })
    .join('');
  openCard(l, 'event', `<h2>${e.icon} ${t(`event.${e.id}`, vars)}</h2>${head ? `<p class="ring">${head}</p>` : ''}<p class="intro">${t(`event.${e.id}.text`, vars)}</p><div class="choices">${buttons}</div>`);
  for (const b of $('card').querySelectorAll('.choices button'))
    b.onclick = () => {
      const ch = shown[b.dataset.i];
      if (ch.cost) household.money -= ch.cost;
      const { result, out } = outcomeOf(ch, l.kit, Math.random, skillsOn ? levelsOf(l.skills, skillLevel) : {});
      const bits = eventOutcome(l, e, who, mate, out, ctx.note);
      // Round 16, phase 5: a try at fixing something teaches handiness (more when it works).
      if (skillsOn && ch.skill) for (const id of Object.keys(ch.skill)) l.learn(id, FIXING.learn[result === 'good' ? 'good' : 'bad']);
      $('card').querySelector('.choices').outerHTML = `<div class="result ${result === 'bad' ? 'no' : 'yes'}"><b>${t(`event.${e.id}.${ch.id}.${result}`, vars)}</b>${bits.length ? `<div class="bits">${bits.join(' · ')}</div>` : ''}</div>
        <div class="actions"><button id="card-close" class="go">${t('event.ok')}</button></div>`;
      $('card-close').onclick = closeCard;
      window.__life.lastEvent = { id: e.id, choice: ch.id, result, who: who?.name ?? null };
    };
}
// Friendship (and romance) between two, with the toast when it reaches a new level (Life's, for the life story too).
function befriend(a, b, friendship = 0, romance = 0) {
  const bond = bondOf(a, b);
  const was = { friendship: friendshipLevel(bond).id, romance: romanceLevel(bond).id };
  bond.friendship = Math.max(-100, Math.min(100, bond.friendship + friendship));
  bond.romance = Math.max(0, Math.min(100, bond.romance + romance));
  for (const kind of ['friendship', 'romance']) {
    const now = (kind === 'friendship' ? friendshipLevel : romanceLevel)(bond).id;
    if (now !== was[kind]) a.events.push({ key: `ui.bond.${kind}`, vars: { a: a.name, b: b.name, level: `${kind}.${now}` } });
  }
}
// What came of a choice; returns what to say under it ("+20 🪙 · 🍰 Cake").
function eventOutcome(l, e, who, mate, out, note = null) {
  const bits = [];
  // Round 18: answering the household's note (notes.mjs): coming to its party, buying what it sells.
  if (note && out.coming && who) note.coming.push(who.who);
  if (note && out.sell) {
    const coins = sellFromNote(l, note);
    if (coins) bits.push(`+${coins} 🪙`);
  }
  if (note && out.count === 'noteAnswered' && who) milestone(NOTES[note.kind].icon, 'diary.noteAnswered', { name: l.name, who: who.name, note: `note.${note.kind}` });
  if (out.money) {
    household.money = Math.max(0, household.money + out.money);
    bits.push(`${out.money > 0 ? '+' : ''}${out.money} 🪙`);
  }
  for (const [k, v] of Object.entries(out.needs ?? {})) l.needs[k] = Math.max(0, Math.min(100, l.needs[k] + v));
  if (out.moodlet) {
    l.addMoodlet(out.moodlet);
    bits.push(`${MOODLETS[out.moodlet].icon} ${t(`moodlet.${out.moodlet}`)}`);
  }
  if (out.whoMoodlet && who) who.addMoodlet(out.whoMoodlet);
  if (out.mateMoodlet && mate) mate.addMoodlet(out.mateMoodlet);
  if (who && (out.friendship || out.romance)) {
    befriend(l, who, out.friendship ?? 0, out.romance ?? 0);
    bits.push(`${out.romance ? '💗' : '🤝'} ${who.name} ${out.friendship >= 0 || out.romance ? '+' : ''}${(out.friendship ?? 0) + (out.romance ?? 0)}`);
  }
  if (mate && (out.mateFriendship || out.mateRomance)) {
    befriend(l, mate, out.mateFriendship ?? 0, out.mateRomance ?? 0);
    bits.push(`${out.mateRomance ? '💗' : '🤝'} ${mate.name}`);
  }
  if (out.points && aimsOn) {
    l.points += out.points;
    bits.push(`+${out.points} 🌟`);
  }
  if (out.count) l.count(out.count);
  if (out.adopt && skillsOn) adoptPet(out.adopt);
  // Round 17: the pet's own events.
  if (out.petNeeds && homePet()) homePet().care(Object.fromEntries(Object.entries(out.petNeeds).map(([k, v]) => [k, v * 60])), 1);
  if (out.diary) milestone(e.icon, `event.${e.id}.diary`, { name: l.name, who: who?.name ?? '' });
  if (out.invite && who && inviteOver(who, true)) guests.at(-1).comesAt = minutes;
  if (out.party && who?.house) deck.party = { id: who.house, day: Math.floor(minutes / 1440) };
  if (out.date && who) l.planDate(who);
  if (out.powerCut) deck.powerOff = minutes + out.powerCut;
  // Off somewhere (on the to-do list: they go when the card is closed). A house is built first, the first time.
  if (out.go === 'park' && l.place !== park) l.command(offerById('Door_1', 'goPark'));
  if (out.go === 'whoHouse' && who?.house && l.place !== places[who.house]) loadNeighbours().then(() => housePlace(who.house)).then(() => l.command(goTo(who.house)));
  return bits;
}

let clockSaid = '';
function renderPanels() {
  const clock = (weatherOn ? `${clockText()} · ${WEATHER[weatherNow()].icon}` : clockText()) + (calendarOn ? `<span class="date"> · ${dateText()}</span>` : '');
  if (clock !== clockSaid) $('clock').innerHTML = clockSaid = clock;
  renderAims();
  $('money').textContent = t('ui.coins', { n: household.money });
  renderLow();
  renderTodo();
  renderPlaces();
  renderHome();
  if (menus.open !== 'me') return;
  renderJob();
  renderSelf();
  for (const n of NEEDS) {
    const v = sel.needs[n.id];
    Object.assign($(`need-${n.id}`).style, { width: `${v}%`, backgroundColor: barColour(v) });
  }
  const emo = sel.mood.emotion;
  $('mood').innerHTML = `<span class="face">${EMOTIONS[emo].icon}</span><span>${t(`emotion.${emo}`)}</span>`;
  $('moodlets').innerHTML = sel.moodlets
    .map((id) => {
      const m = MOODLETS[id];
      const left = sel.timed.get(id);
      const time = left ? `<small>${left >= 60 ? `${Math.round(left / 60)} h` : `${Math.ceil(left)} min`}</small>` : '';
      return `<span class="moodlet ${m.emotion === 'happy' ? '' : 'bad'}" title="${t(`moodlet.${id}.text`)}">${m.icon} ${t(`moodlet.${id}`)} ${time}</span>`;
    })
    .join('');
  // Science always (the bookshelf); the others once they have begun.
  $('skills').innerHTML = Object.keys(SKILL_ICONS)
    .filter((id) => id === 'science' || sel.skills[id] > 0)
    .map((id) => {
      const v = sel.skills[id] ?? 0, lvl = skillLevel(v);
      const into = lvl >= 10 ? 1 : (v - SKILL_LEVELS[lvl]) / (SKILL_LEVELS[lvl + 1] - SKILL_LEVELS[lvl]);
      return `<div class="skill" data-skill="${id}"><span>${SKILL_ICONS[id]}</span><span>${t(`skill.${id}`)}</span><b>${lvl}</b><div class="bar"><i style="width:${into * 100}%"></i></div></div>`;
    })
    .join('') + (household.side && (household.side.paintings.length || household.side.veg || household.side.earned) ? `<div class="traitline">${t('earn.panel', { n: household.side.paintings.length, veg: Math.round(household.side.veg), coins: household.side.earned })}</div>` : '');
}
// The to-do list: only while there is something on it.
function renderTodo() {
  const plan = sel.plan;
  $('todo').hidden = !plan.length;
  $('todo').innerHTML = plan.length
    ? plan
        .map((e, i) => {
          const progress = e.now && e.started && Number.isFinite(e.length ?? e.offer.minutes) ? `<div class="progress"><i style="width:${Math.min(100, (e.minutes / (e.length ?? e.offer.minutes)) * 100)}%"></i></div>` : '';
          return `<div class="task ${e.now ? 'now' : ''}" data-i="${e.now ? -1 : i - (plan[0].now ? 1 : 0)}" title="${t('ui.queue.cancel')}">${e.icon}<small>${t(`action.${e.offer.id}`)}</small>${e.other ? `<span class="with">${e.other.name}</span>` : ''}${e.by === 'self' || e.by === 'partner' ? '<span class="by">💭</span>' : ''}${e.by === 'job' ? '<span class="by">🔒</span>' : ''}${progress}</div>`;
        })
        .join('')
    : '';
  for (const el of $('todo').querySelectorAll('.task')) el.onclick = () => sel.cancel(Number(el.dataset.i));
}

// The face's ring is the mood; beside it, only the needs that are low.
const MOOD_RING = { veryHappy: '#2f9e4f', happy: '#4caf50', fine: '#a9c26a', uncomfortable: '#e6a23c', tired: '#7f8fb8', sad: '#5f86c8', cross: '#d9534f' };
let lowShown = null, ringShown = null;
function renderLow() {
  const emo = sel.mood.emotion, ring = MOOD_RING[emo] ?? '#8fb85a';
  if (ringShown !== emo + sel.name) {
    ringShown = emo + sel.name;
    $('face').style.setProperty('--ring', ring);
    $('face').title = `${sel.name}: ${t(`emotion.${emo}`)}`;
    $('face').setAttribute('aria-label', $('face').title);
    $('face-mood').textContent = EMOTIONS[emo].icon;
  }
  const html = NEEDS.filter((n) => sel.needs[n.id] < LOW).sort((a, b) => sel.needs[a.id] - sel.needs[b.id]).slice(0, 3)
    .map((n) => `<button class="low ${sel.needs[n.id] < 15 ? 'very' : ''}" title="${t(`moodlet.need.low`, { need: t(`need.${n.id}`) })}"><span class="icon">${n.icon}</span>${t(`need.${n.id}`)}</button>`).join('');
  if (html === lowShown) return;
  $('low').innerHTML = lowShown = html;
  for (const b of $('low').children) b.onclick = () => (menus.showTab('how'), menus.show('me'));
}

// The Job panel: the job, its pay and hours, the promotion bar; at work, the stations (Among Us's task list: each with
// how many times it was done today; click one to go and do it) and what today has earned.
function renderJob() {
  const job = sel.job;
  if (!job) {
    $('job').innerHTML = `<div class="none">${t('ui.job.none')}</div><p>${t('ui.job.none.hint')}</p>`;
    return;
  }
  const c = careerOf(job), lvl = levelOfJob(job), next = nextLevel(job);
  const when = sel.shift ? t('ui.job.atWork', { time: hhmm(sel.shift.endsAt) }) : t('ui.job.next', { weekday: t(`day.${nextWorkDay(job)}`), time: hhmm(c.leave) });
  const promo = next ? `<div class="promo"><span>${t('ui.job.promotion')}</span><div class="bar"><i style="width:${job.performance}%"></i></div></div>` : `<div class="note">${t('ui.job.top')}</div>`;
  const stations = sel.shift
    ? `<div class="stations"><div class="line">${t('ui.job.today', { right: sel.today.right, coins: sel.today.coins })}</div>${STATIONS.filter((s) => stationsOf(job, STATIONS.map((x) => x.id)).includes(s.id)).map((s) => {
        const n = sel.today.tasks[s.id] ?? 0;
        return `<button data-station="${s.id}" class="${n ? 'done' : ''}">${s.icon} ${t(`subject.${s.id}`)}${n ? ` <b>✓${n > 1 ? n : ''}</b>` : ''}</button>`;
      }).join('')}</div>`
    : `<p class="hint">${t('ui.job.tasksHint')}</p>`;
  $('job').innerHTML = `<div class="title">${c.icon} <b>${t(`job.${job.career}.${lvl.id}`)}</b></div>
    <div class="line">${t('ui.job.pay', { pay: lvl.pay })} · ${t('ui.job.hours', { from: hhmm(c.starts), to: hhmm(c.ends), days: daysWords(job.career) })}</div>
    <div class="line">${when}</div>${promo}${stations}
    ${sel.shift || sel.doing?.by === 'job' ? '' : `<button class="quit" id="quit-job">${t('ui.job.quitButton')}</button>`}`;
  for (const b of $('job').querySelectorAll('[data-station]'))
    b.onclick = () => {
      const item = workOf(sel).items.find((i) => i.use?.station === b.dataset.station);
      sel.command(offersFor(item)[0], item);
    };
  if ($('quit-job')) $('quit-job').onclick = () => sel.quitJob();
}
// The next day they go in: today if it is a work day and they haven't gone yet.
function nextWorkDay(job) {
  const c = careerOf(job), today = Math.floor(minutes / 1440);
  for (let k = 0; k < 8; k++) {
    const day = today + k;
    if (c.days.includes(day % 7) && !(k === 0 && (job.lastDay === day || minutes % 1440 >= c.ends - 30))) return day % 7;
  }
  return c.days[0];
}

// ---- cards: the jobs going, and a work station's questions ----
// The game waits while a card is open (no clock on a question: time pressure puts young players off), and goes on at the
// speed it was at when the card is closed.
let card = null; // { life, kind, speed }
function openCard(life, kind, html) {
  card = { life, kind, speed: card?.speed ?? speed };
  setSpeed(0);
  menus.close();
  $('menu').hidden = true;
  $('card').classList.remove('side');
  $('card-back').classList.remove('clear');
  $('card').innerHTML = html;
  $('card').hidden = false;
  $('card-back').hidden = false;
}
function closeCard() {
  if (!card) return;
  $('card').hidden = $('card-back').hidden = true;
  $('card').classList.remove('side');
  $('card-back').classList.remove('clear');
  setSpeed(card.speed);
  card = null;
}
function openJobs(life) {
  life.card = null;
  const rows = Object.entries(CAREERS)
    .filter(([, c]) => !c.skills || skillsOn)
    .map(([id, c]) => {
      const lvl = c.levels[0];
      return `<div class="offer"><div class="big">${c.icon}</div><div><b>${t('ui.card.jobs.offer', { job: t(`job.${id}.${lvl.id}`), place: t(`job.${id}.place`) })}</b>
        <div>${t('ui.job.pay', { pay: lvl.pay })} · ${t('ui.job.hours', { from: hhmm(c.starts), to: hhmm(c.ends), days: daysWords(id) })}</div></div>
        <button class="go" data-career="${id}">${t('ui.card.take')}</button></div>`;
    })
    .join('');
  openCard(life, 'jobs', `<h2>${t('ui.card.jobs.title')}</h2>${rows}<div class="actions"><button id="card-close">${t('ui.card.notNow')}</button></div>`);
  for (const b of $('card').querySelectorAll('[data-career]'))
    b.onclick = () => {
      life.takeJob(b.dataset.career);
      if (workPlaceOf(life.job) === 'office') giveDesk(life);
      else careerPlace(workPlaceOf(life.job));
      closeCard();
    };
  $('card-close').onclick = closeCard;
}

// A work station (round 9). The brief, 10-29: "let the kids choose what they want to practise, and make the menu level
// based like CE2 / 6eme for each player, and within that the sub topics". The station is the subject; the card asks
// the level (each Sim keeps their own, so each player can have theirs) and the topic, then TASK.questions questions in a
// row. A right answer pays at once; a wrong one shows the right answer and why, and costs nothing.
const yearOf = (l) => l.year ?? year;
function openStation(life) {
  const station = life.card.station;
  const s = STATIONS.find((x) => x.id === station);
  const head = `<h2>${s.icon} ${stationName(life.job?.career, station)}</h2><p class="intro">${t(`subject.${station}`)} · ${stationJob(life.job?.career, station)}</p>`;
  let round = { right: 0, asked: 0 };
  const done = (more) => {
    life.taskDone(station, round.right, round.asked, more);
    round = { right: 0, asked: 0 };
  };
  const choose = () => {
    const y = yearOf(life);
    const topics = topicsFor(station, y, life.place?.work ?? null);
    const levels = YEARS.map((v) => `<button data-year="${v}" class="${v === y ? 'on' : ''}">${v}</button>`).join('');
    const rows = [`<button data-topic="" class="mix">🎲 ${t('ui.card.station.mix')}</button>`, ...topics.map((tp) => `<button data-topic="${tp.id}">${tp.name}${tp.above ? ` <small>${t('ui.card.station.from', { year: tp.from })}</small>` : ''}</button>`)].join('');
    openCard(life, 'station', `${head}<div class="levels"><span>${t('ui.card.station.level')}</span>${levels}</div>
      <p class="what">${t('ui.card.station.what', { name: life.name })}</p><div class="topics">${rows}</div>
      <div class="actions"><button id="card-close">${t('ui.card.notNow')}</button></div>`);
    for (const b of $('card').querySelectorAll('[data-year]'))
      b.onclick = () => {
        life.year = b.dataset.year;
        if (life === sel) renderYear();
        choose();
      };
    for (const b of $('card').querySelectorAll('[data-topic]')) b.onclick = () => question(b.dataset.topic || null, 1);
    $('card-close').onclick = () => (done(false), closeCard());
  };
  const question = (topic, n) => {
    const q = (life.question = ask({ subject: station, topic, year: yearOf(life), place: life.place?.work ?? null }));
    openCard(life, 'station', `${head}<p class="count">${t('ui.card.station.count', { n, of: TASK.questions })}</p>
      <p class="question">${q.prompt}</p><div class="answers">${q.choices.map((c, i) => `<button data-i="${i}">${c}</button>`).join('')}</div>
      <p class="calm">${t('ui.card.station.calm')}</p>`);
    for (const b of $('card').querySelectorAll('.answers button'))
      b.onclick = () => {
        const right = Number(b.dataset.i) === q.answer;
        for (const x of $('card').querySelectorAll('.answers button')) {
          x.disabled = true;
          if (Number(x.dataset.i) === q.answer) x.classList.add('right');
          else if (x === b) x.classList.add('wrong');
        }
        record(q, right);
        const coins = life.taskAnswer(station, right);
        round.asked++;
        round.right += right ? 1 : 0;
        life.question = { ...q, chose: Number(b.dataset.i), right };
        const last = n >= TASK.questions;
        $('card').querySelector('.calm').outerHTML = `<div class="result ${right ? 'yes' : 'no'}"><b>${right ? `🎉 ${t('ui.card.station.right', { coins })}` : t('ui.card.station.wrong', { answer: q.choices[q.answer] })}</b> ${q.explain ?? ''}</div>
          <div class="actions"><button id="card-next" class="go">${last ? t('ui.card.station.done') : t('ui.card.station.next')}</button></div>`;
        $('card-next').onclick = () => (last ? summary(topic) : question(topic, n + 1));
      };
  };
  const summary = (topic) => {
    const { right, asked } = round;
    const coins = right * TASK.pay(life.job?.level ?? 0);
    openCard(life, 'station', `${head}<div class="result ${right * 3 >= asked * 2 ? 'yes' : 'no'}"><b>${right === asked ? '🌟 ' : ''}${t('ui.card.station.done')}</b> ${t('ui.card.station.summary', { right, of: asked, coins })}</div>
      <div class="actions"><button id="card-again">${t('ui.card.station.again')}</button><button id="card-close" class="go">${t('ui.card.station.finish')}</button></div>`);
    $('card-again').onclick = () => (done(true), question(topic, 1));
    $('card-close').onclick = () => (done(false), closeCard());
  };
  choose();
}
// A card someone is owed: the jobs after looking on the phone; a station's questions when the Sim you look after gets
// there (someone else's waits until you look after them).
function renderCards() {
  if (card || placing) return;
  if (sel.card?.kind === 'station') return openStation(sel);
  if (sel.card === 'look') return openLook(sel);
  if (typeof sel.card === 'string' && (shopping.open(sel) || outside.open(sel))) return;
  if (newBabies.length) return babyCard(newBabies.shift());
  if (newPets.length) return petCard(newPets.shift());
  for (const l of [sel, ...lives.filter((o) => o !== sel)]) if (l.card === 'pets') return openPets(l);
  for (const l of [sel, ...lives.filter((o) => o !== sel)]) if (l.card === 'cars') return openCars(l);
  if (careAsk) return careCard();
  for (const l of [sel, ...lives.filter((o) => o !== sel)]) if (l.card === 'jobs') return openJobs(l);
}

// The school year the questions are pitched at: ?year=, else the last one chosen on this device, else CE2. Each Sim can
// have their own (the station card, or this setting for the one you look after).
const stored = (() => {
  try {
    return localStorage.getItem('lifesim.year');
  } catch {
    return null;
  }
})();
let year = [params.get('year'), stored, DEFAULT_YEAR].find((y) => YEARS.includes(y));
// A new game: the year chosen on the create-a-Sim screen, remembered on this device.
if (start?.kind === 'new' && YEARS.includes(start.year)) {
  year = start.year;
  try {
    localStorage.setItem('lifesim.year', year);
  } catch {}
}
$('more-things').innerHTML = `<button data-more="diary"><span class="icon">📖</span><b>${t('diary.button')}</b></button>${saving ? `<button id="new-game"><span class="icon">✨</span><b>${t('ui.start.new')}</b></button>` : ''}`;
$('more-things').querySelector('[data-more]').onclick = () => (menus.close(), openDiary());
$('settings').innerHTML = `<h3>${t('ui.settings')}</h3><label class="setting"><span>${t('ui.year')}</span><select id="year">${YEARS.map((y) => `<option value="${y}">${t(`year.${y}`)}</option>`).join('')}</select></label>
  ${saving ? `<div class="saved" id="saved"></div>` : ''}`;
function renderYear() {
  $('year').value = yearOf(sel);
}
renderYear();
$('year').onchange = () => {
  sel.year = $('year').value;
  if (sel === life) {
    year = sel.year;
    try {
      localStorage.setItem('lifesim.year', year);
    } catch {}
  }
};

// ---- saving (round 10, save.mjs) ----
// Every game hour, after anything bought, sold or changed, and when the page is put away. Not in a test's URL.
let savedAt = null;
function snapshot() {
  const beds = sleepers();
  return {
    minutes, money: household.money, childcare: household.childcare, bread: household.bread, year,
    lives: lives.map((l) => ({ ...lifeState(l), bed: beds.indexOf(l.home?.side ? l.home.twin : l.home), ...(l.home?.side ? { side: 1 } : {}) })),
    // Before they have loaded (the first save comes straight away), the ones the save had.
    colleagues: colleaguesIn ? colleagues.map((c) => ({ who: c.who, job: c.job && { ...c.job } })) : saved?.colleagues ?? [],
    bonds: allBonds(),
    // Round 14 (v2): everything in the home, where it is; the boxes; which home, and how big; the neighbours.
    furniture: furniture.map(({ item, ...e }) => e),
    // What was added (round 10's name; read by its check and by nothing else since v2).
    extras: extras().map(({ id, x, z, turn }) => ({ id, x, z, turn })),
    storage: [...storage],
    // Round 21 (still v10, optional): seeds and flower beds.
    street: { ...household.street, last: [...household.street.last], helped: { ...household.street.helped } },
    wish: household.wish ? { ...household.wish } : null, seeds: { ...household.seeds }, beds: household.beds.map((b) => ({ ...b })),
    boxedBase: [...boxedBase],
    home: { ...homeState },
    // Round 16, phase 4 (v6): who lives where, which houses are for sale (and for how much), the newcomers' dreams,
    // and town life's own state. Before the neighbours have loaded, the ones the save had (as for the colleagues).
    town: {
      seed: TOWN.seed,
      neighbours: neighboursIn ? [...neighbours.map((n) => n.who), ...arriving.keys()] : saved?.town?.neighbours ?? [],
      homes: neighboursIn ? Object.fromEntries([...npcs().map((l) => [l.who, l.house]), ...[...arriving].map(([n, a]) => [n, a.house])]) : saved?.town?.homes ?? {},
      houses: HOUSES.map(({ id, kind, price, name }) => ({ id, kind, price, name })),
      dreams: { ...(saved?.town?.dreams ?? {}), ...Object.fromEntries(npcs().filter((l) => l.dream).map((l) => [l.who, l.dream])), ...Object.fromEntries([...arriving].map(([n, a]) => [n, a.dream])) },
      life: { ...townLife, arrived: { ...townLife.arrived }, babies: townLife.babies.map((b) => ({ ...b, parents: [...b.parents] })), news: townLife.news.map((n) => ({ ...n, vars: { ...n.vars }, who: [...n.who] })) }
    },
    story: story?.id ?? saved?.story ?? null,
    // Round 16, phase 2: the life story.
    diary: diary.slice(),
    // Round 16, phase 3: the event deck.
    deck: { ...deck, seen: { ...deck.seen } },
    // Round 18 (v9): the notice board's notes.
    notes: structuredClone(board),
    // Round 18 (v10): the car.
    car: household.car && { ...household.car },
    weather: weather && { ...weather },
    // Round 16, phase 6 (v8): the calendar.
    calendar: structuredClone(calendar),
    // Round 16, phase 5 (v7): the side earnings.
    side: household.side && { ...household.side, paintings: [...household.side.paintings], oddJob: household.side.oddJob && { ...household.side.oddJob } },
    // Round 16: everyone else's traits, by person (the household's are in `lives`).
    traits: { ...(saved?.traits ?? {}), ...Object.fromEntries(npcs().map((l) => [l.who, [...(l.traits ?? [])]])), ...Object.fromEntries([...arriving].map(([n, a]) => [n, [...a.traits]])) },
    likes: { ...(saved?.likes ?? {}), ...Object.fromEntries(npcs().filter((l) => l.likes).map((l) => [l.who, { ...l.likes }])), ...Object.fromEntries([...arriving].map(([n, a]) => [n, { ...a.likes }])) },
    // Each baby, with the cot they lie in (its place in `furniture`).
    babies: babies.filter((b) => b.cot).map((b) => ({ ...b.saved(), cot: furniture.findIndex((e) => e.item === b.cot) })),
    // Round 16, phase 5.4 (v7): the pet, with its basket's place in `furniture`.
    pets: pets.filter((p) => p.bed && p.name).map((p) => ({ ...p.saved(), bed: furniture.findIndex((e) => e.item === p.bed) })),
    // Christmas mode: this Christmas's state (or the last one's, kept as it was).
    christmas: xmas ? { ...xmasState, bonus: { ...xmasState.bonus } } : saved?.christmas ?? null
  };
}
function save() {
  if (!saving) return false;
  const ok = writeSave(snapshot());
  if (ok) savedAt = minutes;
  if ($('saved')) $('saved').textContent = ok ? t('ui.saved', { when: clockText() }) : t('ui.saved.no');
  return ok;
}
addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => document.hidden && save());
if ($('new-game'))
  $('new-game').onclick = () => {
    menus.close();
    const names = lives.map((l) => l.name).join(', ');
    openCard(sel, 'newGame', `<h2>${t('ui.start.sure')}</h2><p class="intro">${t('ui.start.sureText', { names })}</p>
      <div class="actions"><button id="card-close">${t('ui.start.back')}</button><button class="go" id="new-yes">${t('ui.start.yes')}</button></div>`);
    $('card-close').onclick = closeCard;
    $('new-yes').onclick = () => {
      clearSave();
      removeEventListener('pagehide', save);
      location.href = location.pathname;
    };
  };

// ---- how lovely the home is (round 10); buying is at the shops since round 21 (the shopping street, below) ----
const beauty = () => furniture.reduce((sum, e) => sum + (e.item.beauty ?? 0), 0);

// ---- the town card (round 14): Sunny Lane, house by house. The game waits while it is open. ----
// Your home (and an extension), who lives in each house (and whether they're in, a party tonight, invited or not), the
// houses for sale (go and look round; buy), the park, a party at yours. "Go" sends the one you look after.
function openTown(only = null) {
  if (card || placing || moving) return;
  const who = sel, money = household.money;
  const busy = !!who.shift || who.doing?.by === 'job' || !who.present;
  const size = (n) => t('town.size', SIZES[n]);
  const row = (icon, title, note, buttons) => `<div class="offer"><div class="big">${icon}</div><div><b>${title}</b><div>${note}</div></div><div class="btns">${buttons}</div></div>`;
  const next = SIZES[homeState.size + 1], ext = EXTENSION[homeState.size + 1];
  const yourNo = homeState.id === 'flat' ? 1 : houseById(homeState.id).no;
  const rows = only ? [] : [
    row('🏠', t('town.yours', { no: yourNo, street: streetName() }), `${homeState.id === 'flat' ? t('town.flat') : houseName(houseById(homeState.id))} · ${size(homeState.size)}`,
      next ? `<button class="go" data-extend ${money < ext ? 'disabled' : ''}>🔨 ${t('town.extend', next)} <small>${t('ui.cost', { cost: ext })}</small></button>` : `<small>${t('town.biggest')}</small>`)
  ];
  for (const h of [...HOUSES].sort((a, b) => a.no - b.no)) {
    if (owned(h.id) || (only === 'friend' && h.kind === 'sale') || (only === 'sale' && h.kind !== 'sale')) continue;
    const v = visitState(h.id), addr = `${h.no} ${streetName()}`;
    if (h.kind === 'sale') {
      const cost = buyCost(h.id);
      rows.push(row('🪧', `${houseName(h)} <small>${addr}</small>`, `${t('town.forSale')} · ${size(h.size)} · ${t('ui.cost', { cost: h.price })}${homeState.paid ? ` · ${t('town.trade', { cost: Math.max(0, cost) })}` : ''}`,
        `<button data-go="${h.id}" ${busy ? 'disabled' : ''}>👀 ${t('town.look')}</button><button class="go" data-buyhouse="${h.id}" ${money < cost ? `disabled title="${t('ui.money.short', { name: who.name, cost })}"` : ''}>🏡 ${t('town.buy')}</button>`));
      continue;
    }
    const living = residentsOf(h.id);
    const tots = babiesAt(h.id).map((b) => b.name);
    const people = living.map((l) => `${l.name} <small>(${t(`friendship.${friendshipLevel(bondOf(who, l)).id}`)}${l.job ? ` · ${t('ui.friend.colleague')}` : ''})</small>`).join(', ') + (tots.length ? ` 👶 <small>${t('town.babies', { names: tots.join(', ') })}</small>` : '');
    const party = partyToday() === h.id && (minutes % 1440) < PARTY.to
      ? ` · 🎉 ${t(partyAt(h.id) ? 'town.partyNow' : 'town.partyTonight', { from: hhmm(PARTY.from) })} ${invited(h.id) ? `✉️ ${t('town.invited')}` : `🙊 ${t('town.notInvited')}`}` : '';
    rows.push(row(partyAt(h.id) ? '🎉' : '🏡', `${houseTitle(h.id)} <small>${addr}</small>`, `${people || t('town.nobody')}${party} · ${t(`town.why.${v.why}`)}`,
      `<button class="go" data-go="${h.id}" ${v.ok && !busy ? '' : 'disabled'}>${partyAt(h.id) ? '🎉' : '🚶'} ${t('town.go')}</button>`));
  }
  if (!only) rows.push(row('🌳', t('place.park'), t('town.park'), `<button data-park ${busy ? 'disabled' : ''}>🚶 ${t('town.go')}</button>`));
  const partyButton = homeParty ? `<small>🎉 ${t('town.partyOn')}</small>` : `<button data-party ${money < HOME_PARTY.cost || !awake(minutes) ? 'disabled' : ''}>${xmas ? `🎅 ${t('xmas.throwParty')}` : `🎉 ${t('town.throwParty')}`} <small>${t('ui.cost', { cost: HOME_PARTY.cost })}</small></button>`;
  openCard(who, 'town', `<h2>${only === 'friend' ? `🚪 ${t('ui.out.friend')}` : only === 'sale' ? `🪧 ${t('ui.out.sale')}` : `🗺️ ${streetName()}`}</h2><p class="intro">${t(busy ? 'town.introBusy' : 'town.intro', { name: who.name, coins: money })}</p>
    <div class="rows town">${rows.join('')}</div><div class="actions">${only ? '' : partyButton}<button id="card-close">${t('ui.shop.done')}</button></div>`);
  $('card-close').onclick = closeCard;
  for (const b of $('card').querySelectorAll('[data-go]')) b.onclick = () => goVisit(b.dataset.go);
  for (const b of $('card').querySelectorAll('[data-buyhouse]')) b.onclick = () => (closeCard(), openBuy(b.dataset.buyhouse));
  $('card').querySelector('[data-park]')?.addEventListener('click', () => (closeCard(), who.command(offerById('Door_1', 'goPark'))));
  $('card').querySelector('[data-extend]')?.addEventListener('click', () => (closeCard(), openExtend()));
  $('card').querySelector('[data-party]')?.addEventListener('click', () => (closeCard(), throwParty()));
}
// Off to a house in the town: built first if it hasn't been (a second, the first time), then out of the door.
async function goVisit(id) {
  const who = sel;
  closeCard();
  if (!id || owned(id)) return;
  await loadNeighbours();
  await housePlace(id);
  who.command(goTo(id));
}
// Sure? cards: buying a house, building an extension.
function openBuy(id) {
  const h = houseById(id), cost = buyCost(id);
  if (card || !h || owned(id)) return;
  const back = homeState.paid ? t('ui.sale.sellOld', { coins: homeState.paid }) : t('ui.sale.rented');
  openCard(sel, 'buy', `<h2>🏡 ${t('ui.sale.title', { house: houseName(houseById(id)) })}</h2><p class="intro">${t('ui.sale.intro', { size: t('town.size', SIZES[h.size]), price: h.price })} ${back}</p>
    <p class="intro">${t('ui.sale.van')}</p>
    <div class="actions"><button id="card-close">${t('ui.start.back')}</button><button class="go" id="buy-yes" ${household.money < cost ? 'disabled' : ''}>🏡 ${t('ui.sale.yes', { cost: Math.max(0, cost) })}</button></div>`);
  $('card-close').onclick = closeCard;
  $('buy-yes').onclick = () => (closeCard(), buyHouse(id));
}
function openExtend() {
  const next = SIZES[homeState.size + 1], cost = EXTENSION[homeState.size + 1];
  if (card || !next) return;
  openCard(sel, 'extend', `<h2>🔨 ${t('ui.extend.title')}</h2><p class="intro">${t('ui.extend.intro', { from: t('town.size', SIZES[homeState.size]), to: t('town.size', next), cost })}</p>
    <div class="actions"><button id="card-close">${t('ui.start.back')}</button><button class="go" id="extend-yes" ${household.money < cost ? 'disabled' : ''}>🔨 ${t('ui.extend.yes', { cost })}</button></div>`);
  $('card-close').onclick = closeCard;
  $('extend-yes').onclick = () => (closeCard(), extendHome());
}

let placing = null; // { s, move (the item being moved), turn, ghost, item (measured here), ok, why, speed }
async function startPlacing(s, move = null, fromBox = false) {
  const was = card?.speed ?? speed;
  closeCard();
  setView(home);
  const g = await ghost(srcOf(s));
  scene.add(g);
  g.visible = false;
  placing = { s, move, fromBox, turn: move ? entryOf(move)?.turn ?? 0 : 0, ghost: g, item: null, ok: false, speed: was };
  setSpeed(0);
  $('place-bar').innerHTML = `<span>${s.icon} ${t(move ? 'ui.place.moving' : fromBox ? 'ui.place.unboxing' : 'ui.place.buying', { thing: t(`shop.${s.id}`), cost: s.price })}</span><button id="place-turn">↻ ${t('ui.place.turn')}</button><button id="place-stop">✕ ${t(move || fromBox ? 'ui.place.stopMove' : 'ui.place.stop')}</button><small id="place-why"></small>`;
  $('place-bar').hidden = false;
  $('place-turn').onclick = turnPlacing;
  $('place-stop').onclick = stopPlacing;
  // Start it where it is (moving) or in the middle of the floor.
  const at = move ? move.obj.position : new THREE.Vector3(0.3, 0, 0.2);
  await hover(at.x, at.z);
}
function stopPlacing() {
  if (!placing) return;
  placing.ghost.removeFromParent();
  $('place-bar').hidden = true;
  setSpeed(placing.speed);
  placing = null;
  // Round 21: still moving things about? The next click picks up the next one. Otherwise back to who you look after.
  if (homeMode) setHomeMode(homeMode);
  else backToSel();
}
function turnPlacing() {
  if (!placing) return;
  placing.turn = (placing.turn + Math.PI / 2) % (Math.PI * 2);
  if (placing.item) hover(placing.item.obj.position.x, placing.item.obj.position.z);
}
// What a new bed replaces: the camp bed of whoever sleeps on it.
const campBedNow = () => furniture.find((e) => e.id === 'campBed')?.item ?? null;
let hoverTicket = 0;
async function hover(x, z) {
  const p = placing;
  if (!p) return;
  const snap = (v) => Math.round(v / 0.25) * 0.25;
  const ticket = ++hoverTicket;
  const item = await measure(srcOf(p.s), snap(x), snap(z), p.turn, p.s.fit, p.s.use ? { ...p.s.use } : null);
  if (ticket !== hoverTicket || placing !== p) return;
  const except = [p.move, p.s.id === 'bed' ? campBedNow() : null].filter(Boolean);
  const { ok, why } = home.fits(item, except);
  Object.assign(p, { item, ok, why });
  p.ghost.matrixAutoUpdate = false;
  p.ghost.matrix.copy(item.obj.matrix);
  p.ghost.visible = true;
  p.ghost.userData.tint(ok);
  $('place-why').textContent = ok ? t('ui.place.ok') : t(`ui.place.${why}`);
}
const floorAt = (cx, cy) => {
  ray.setFromCamera(new THREE.Vector2((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1), camera);
  return ray.intersectObject(home.floor, false)[0]?.point ?? null;
};
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!placing || e.buttons) return;
  const at = floorAt(e.clientX, e.clientY);
  if (at) hover(at.x, at.z);
});
async function placeHere(cx, cy) {
  const p = placing;
  const at = floorAt(cx, cy);
  if (!p || !at) return;
  await hover(at.x, at.z);
  if (placing !== p) return;
  if (!p.ok) return toast(t(`ui.place.${p.why}`));
  const { x, z } = p.item.obj.position;
  if (!p.move && !p.fromBox && household.money < p.s.price) return toast(t('ui.money.short', { name: sel.name, cost: p.s.price }));
  stopPlacing();
  // A thing moved keeps who it belongs to (a bed's sleeper), and stays one of the flat's own (`base`) if it was.
  const owner = p.move?.owner ?? null, twinOwner = p.move?.twin?.owner ?? null;
  const was = p.move ? entryOf(p.move) : null;
  if (p.move) removeExtra(p.move);
  let base = !!was?.base;
  if (p.fromBox) {
    storage.splice(storage.indexOf(p.s.id), 1);
    if (boxedBase.includes(p.s.id)) (base = true), boxedBase.splice(boxedBase.indexOf(p.s.id), 1);
  } else if (!p.move) (household.money -= p.s.price), sel.count('buy');
  const item = await placeExtra({ id: p.s.id, x, z, turn: p.turn, ...(was?.width ? { width: was.width } : {}), ...(base ? { base: true } : {}) });
  if (owner) (item.owner = owner), (owner.home = item);
  if (twinOwner && item.twin) (item.twin.owner = twinOwner), (twinOwner.home = item.twin);
  // A cot moved keeps its baby; a basket its pet.
  if (p.move?.baby) addBaby(p.move.baby, item);
  if (p.move?.pet) rebed(p.move.pet, item);
  // A new bed: for whoever slept on the camp bed (folded away), or anyone without a bed.
  if (!p.move && item.use?.act === 'sleep') {
    const camp = campBedNow();
    const sleeper = (camp && lives.find((l) => l.home === camp)) ?? lives.find((l) => !l.home);
    if (sleeper) {
      if (camp && sleeper.home === camp) removeExtra(camp);
      item.owner = sleeper;
      sleeper.home = item;
      toast(t('ui.shop.bedFor', { name: sleeper.name }));
    }
  }
  toast(t(p.move ? 'ui.shop.moved' : p.fromBox ? 'ui.shop.unboxed' : 'ui.shop.bought', { thing: t(`shop.${p.s.id}`) }));
  save();
}
// The last loo, fridge or shower/bath in the home (shop.mjs `need`): it can be moved, not sold or put away.
const lastNeed = (item) => !!item?.bought?.need && furniture.filter((e) => kindOf(e.id).need === item.bought.need).length <= 1;
// Round 14: put away in the boxes (free), to put out again from the shop's 📦 tab.
function store(item) {
  const e = entryOf(item);
  if (!e || !item.bought?.price || item.user || item.owner || lastNeed(item)) return;
  storage.push(e.id);
  if (e.base) boxedBase.push(e.id);
  removeExtra(item);
  toast(t('ui.shop.stored', { thing: t(`shop.${e.id}`) }));
  save();
}
function sell(item) {
  if (!item?.bought?.price || item.user || item.owner || lastNeed(item)) return;
  household.money += sellPrice(item.bought);
  removeExtra(item);
  toast(t('ui.shop.sold', { thing: t(`shop.${item.bought.id}`), coins: sellPrice(item.bought) }));
  save();
}
function toast(text) {
  const el = document.createElement('div');
  el.textContent = text;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}
// A flat lovely enough (what is bought: shop.mjs `beauty`) cheers up whoever is at home.
let lovelySaid = false;
function lovely() {
  if (beauty() < LOVELY) return;
  for (const l of lives) if (l.present && l.place === home) l.timed.set('lovelyHome', Math.max(l.timed.get('lovelyHome') ?? 0, 30));
  if (!lovelySaid) (lovelySaid = true), toast(t('ui.shop.lovelyNow'));
}

// ---- a new look (round 10): the chest of drawers' card ----
// Clothes and hair (the body was chosen when the Sim was made), tried on live, kept, or put back. The card
// sits at the side and the camera comes close, so the Sim is seen while you choose.
function openLook(l, shop = false) {
  // Round 21: `shop`, the clothes shop's mirror. Round 23: any top, bottoms and shoes, each at its price (theirs to keep).
  // At home, the drawers: the clothes they own, mixed as they like, and their hair, free.
  l.card = null;
  const own = folk.cast[l.who].name, owns = ownedGarments(l.closet, l.look?.outfit, own);
  const before = structuredClone(l.look ?? blankLook());
  const look = structuredClone(before);
  const keepCam = { target: controls.target.clone(), camera: camera.position.clone(), min: controls.minDistance };
  // In the shop they turn from the mirror to show us.
  if (shop) l.sim.group.rotation.y = 0.35;
  const p = l.sim.position, away = shop ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(-p.x, 0, 1.2 - p.z).normalize();
  controls.minDistance = 1;
  controls.target.set(p.x, 1.05, p.z);
  camera.position.set(p.x + away.x * 2.4 + 0.4, 1.7, p.z + away.z * 2.4);
  controls.update();
  openCard(l, 'look', `<h2>👗 ${t(shop ? 'shops.tryOn' : 'ui.look.title', { name: l.name })}</h2><div id="look-rows" class="look"></div>
    <div class="actions"><button id="look-cancel">${t('ui.look.cancel')}</button><button class="go" id="look-keep"></button></div>`);
  $('card').classList.add('side');
  $('card-back').classList.add('clear');
  const changed = () => JSON.stringify(look) !== JSON.stringify(before);
  const price = () => (shop ? costOf(look.outfit, own, owns) : 0);
  const updateKeep = () => {
    const cost = price(), short = household.money < cost;
    $('look-keep').disabled = !changed() || short;
    $('look-keep').textContent = short ? t('ui.money.short', { name: l.name, cost }) : cost ? t('shops.buyClothes', { cost }) : t('ui.look.wear');
  };
  const ctl = lookControls($('look-rows'), {
    folk, t, who: l.who, look, names: NAMES, fav: COLOUR_HEX[l.likes?.colour] ?? null, parts: shop ? ['outfit'] : ['outfit', 'hair'], owned: shop ? null : owns,
    onChange: async () => {
      ctl.fabrics((await folk.redress(l.sim.body, look)).fabrics);
      updateKeep();
    }
  });
  folk.redress(l.sim.body, look).then((r) => ctl.fabrics(r.fabrics));
  updateKeep();
  const close = () => {
    controls.minDistance = keepCam.min;
    controls.target.copy(keepCam.target);
    camera.position.copy(keepCam.camera);
    closeCard();
  };
  $('look-cancel').onclick = async () => {
    await folk.redress(l.sim.body, before);
    close();
  };
  $('look-keep').onclick = () => {
    const bought = price();
    if (bought) (household.money -= bought), (l.closet = ownedGarments([...closetOf(l.closet, own), ...garmentsOf(look.outfit, own)], look.outfit, own)), l.count('buyClothes');
    l.look = look;
    l.addMoodlet('newLook');
    close();
    save();
    // Round 22: over to the counter with the coins, to whoever keeps the shop.
    if (bought) shopping.toCounter(l, () => {});
  };
}

// Over each head: a thought bubble, and hearts floating up after a hug or a flirt that went well. Over the head of the
// one you look after, a green diamond (who your clicks are for).
const headPos = new THREE.Vector3();
const screenOf = (l, up) => {
  l.sim.head.getWorldPosition(headPos);
  headPos.y += up;
  headPos.project(camera);
  return [((headPos.x + 1) / 2) * innerWidth, ((1 - headPos.y) / 2) * innerHeight];
};
function makeBubble(l) {
  l.bubble = document.createElement('div');
  l.bubble.className = 'bubble';
  l.bubble.hidden = true;
  $('bubbles').appendChild(l.bubble);
}
for (const l of lives) makeBubble(l);
const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.09).scale(0.8, 1.6, 0.8), new THREE.MeshStandardMaterial({ color: 0x3ad16a, emissive: 0x1f8a3d, roughness: 0.35 }));
scene.add(marker);
function renderBubbles(now) {
  const placed = [];
  for (const l of everyone) {
    const th = l.thought;
    if (!th || !l.sim.head || !l.sim.group.visible) {
      l.bubble.hidden = true;
      continue;
    }
    let [x, y] = screenOf(l, 0.5);
    // Behind the camera: nothing to say it over.
    if (headPos.z > 1) {
      l.bubble.hidden = true;
      continue;
    }
    const html = `<span class="icon">${th.icon}</span><span>${t(th.key, { name: l.name })}</span>`;
    // Two Sims thinking the same thing side by side ("This is so romantic." on a date): one bubble says it for both
    // (round 11; round 10's shots had two of the same, one on top of the other).
    if (placed.some(([px, py, , said]) => said === html && Math.abs(px - x) < 160 && Math.abs(py - y) < 120)) {
      l.bubble.hidden = true;
      continue;
    }
    // Two Sims side by side (a chat, a hug): the second bubble goes above the first instead of on top of it.
    for (const [px, py, pw] of placed) if (Math.abs(px - x) < pw && Math.abs(py - y) < 44) y = py - 48;
    l.bubble.hidden = false;
    if (l.bubble.innerHTML !== html) l.bubble.innerHTML = html;
    Object.assign(l.bubble.style, { left: `${x}px`, top: `${y}px` });
    placed.push([x, y, l.bubble.offsetWidth || 200, html]);
  }
  for (const l of everyone)
    for (const h of l.hearts.splice(0)) {
      if (!l.sim.group.visible) continue;
      const [x, y] = screenOf(l, 0.3);
      for (let k = 0; k < 5; k++) {
        const el = document.createElement('div');
        el.className = 'heart';
        el.textContent = k ? '❤️' : h.icon;
        Object.assign(el.style, { left: `${x + (k - 2) * 16}px`, top: `${y}px`, animationDelay: `${k * 0.15}s` });
        $('bubbles').appendChild(el);
        setTimeout(() => el.remove(), 2600);
      }
    }
  // Over a baby's cot: crying (and for what), or asleep.
  for (const b of babies) {
    if (!b.bubble) continue;
    const say = b.mesh.visible && b.name ? (b.crying ? [BABY_NEEDS.find((n) => n.id === b.crying).icon, `baby.cry.${b.crying}`] : b.asleep ? ['💤', 'baby.asleep'] : null) : null;
    b.bubble.hidden = !say;
    if (!say) continue;
    b.mesh.getWorldPosition(babyAt);
    babyAt.y += 0.55;
    babyAt.project(camera);
    const html = `<span class="icon">${say[0]}</span><span>${t(say[1], { name: b.name })}</span>`;
    if (b.bubble.innerHTML !== html) b.bubble.innerHTML = html;
    Object.assign(b.bubble.style, { left: `${((babyAt.x + 1) / 2) * innerWidth}px`, top: `${((1 - babyAt.y) / 2) * innerHeight}px` });
  }
  // Round 16, phase 5.4: over a sulking pet, what it wants.
  for (const p of pets) {
    if (!p.bubble) continue;
    const want = p.mesh?.visible && p.name && p.sulking ? PET_NEEDS.find((n) => n.id === p.sulking) : null;
    p.bubble.hidden = !want;
    if (!want) continue;
    p.mesh.getWorldPosition(babyAt);
    babyAt.y += PETS[p.kind].height + 0.35;
    babyAt.project(camera);
    const html = `<span class="icon">${want.icon}</span><span>${t(`pet.wants.${want.id}`, { name: p.name })}</span>`;
    if (p.bubble.innerHTML !== html) p.bubble.innerHTML = html;
    Object.assign(p.bubble.style, { left: `${((babyAt.x + 1) / 2) * innerWidth}px`, top: `${((1 - babyAt.y) / 2) * innerHeight}px` });
  }
  marker.visible = sel.sim.group.visible;
  sel.sim.head?.getWorldPosition(marker.position);
  marker.position.y += 0.3 + Math.sin(now / 400) * 0.03;
  marker.rotation.y = now / 700;
}
// The household's news, and a colleague's only when it is about someone who lives here (a date, moving in).
function renderToasts() {
  for (const b of babies) for (const ev of b.events.splice(0)) if (b.name) toast(t(ev.key, ev.vars));
  for (const p of pets) for (const ev of p.events.splice(0)) if (p.name) toast(t(ev.key, ev.vars));
  for (const l of everyone)
    for (const ev of l.events.splice(0)) {
      if (!lives.includes(l) && !/date|movedIn/.test(ev.key)) continue;
      // Round 16: a milestone goes in the life story too.
      const m = MILESTONES[ev.key];
      if (m && (!m.when || m.when(ev.vars ?? {}))) milestone(m.icon, ev.key, ev.vars);
      const el = document.createElement('div');
      // A value with a dot in it is itself a key (a level's name: 'friendship.friends').
      const vars = Object.fromEntries(Object.entries(ev.vars ?? {}).map(([k, v]) => [k, typeof v === 'string' && v.includes('.') ? t(v) : v]));
      el.textContent = t(ev.key, vars);
      $('toasts').appendChild(el);
      setTimeout(() => el.remove(), 3500);
    }
}

// Round 21: someone standing idle where another has just come to use a thing steps out of the way. Round 25: or where
// someone walking by cannot get past them (`inWay`, crowd.mjs).
const STEP_ASIDE = { id: 'goInside', act: 'walk', minutes: 1, gives: {}, icon: '👣', free: false };
function makeRoom() {
  const here = everyone.filter((l) => l.present && l.place === view && !l.inCar);
  for (const o of here) {
    if (o.keeper || o.doing || o.queue.length || !o.ready()) continue;
    const p = o.sim.position, user = here.find((l) => l.inWay === o) ?? (o !== sel && here.find((l) => l !== o && l.doing?.item && !l.doing.other && l.sim.position.distanceTo(p) < 0.55));
    if (!user) continue;
    const at = [...Array(12).keys()].map((k) => p.clone().add(new THREE.Vector3(Math.sin(k * 0.524), 0, Math.cos(k * 0.524)).multiplyScalar(1.1)))
      .filter((q) => o.place.grid.free(q) && here.every((l) => l === o || l.sim.position.distanceTo(q) > 0.7));
    // (Not into the way they are coming by.)
    const off = (q) => Math.min(...[user.sim.position, ...(user.sim.state === 'walk' ? user.sim.path : [])].map((c) => c.distanceTo(q)));
    if (at.length) (user.inWay = null), o.command(STEP_ASIDE, null, at.sort((a, b) => off(b) - off(a))[0]);
  }
}
// Bodies from assets/extras/ (the shopkeepers, the fire fighters, the older neighbour), and someone made from one: hidden
// until needed, and not one of the town's people.
const loadCast = (list) => loadTemplate({ ...CANDIDATES.find((c) => c.id === 'rocketbox'), castList: async () => list }, { renderer, scene, camera });
async function extraPerson(who, name, body) {
  const o = await makeSim(who, park, 60 + who, { name, body, household: { money: 0 } });
  Object.assign(o, { name, homePlace: null, present: false, carer: true, freeWill: false });
  o.sim.group.visible = false;
  makeBubble(o);
  return o;
}
// ---- the shops (round 21: shopping.mjs, shops.mjs) ----
shopping = makeShopping({
  loadCast, person: extraPerson, fire: () => scenes?.now?.def.id === 'fire',
  // The big Christmas tree for the garden (christmas.mjs GARDEN), in the Home Store's catalogue at Christmas.
  gardenTree: xmas ? {
    row: (coin) => `<div class="offer"><div class="big">🎄</div><div><b>${t('xmas.garden')}</b><div>${t('xmas.garden.does')}</div></div><button class="go" id="garden-tree" ${xmasState.garden || household.money < GARDEN.price ? 'disabled' : ''}>${xmasState.garden ? '✓' : coin(GARDEN.price)}</button></div>`,
    buy: buyGardenTree
  } : null,
  $, t, places, street, household, storage, pets, lives, everyone, npcs, skillsOn, xmas, camera, controls, offersFor,
  openCard, closeCard, toast, milestone, save, openLook, adoptPet, drawPet, petPlay, strokeHands, sownFlowers, appear, vanish, workDayNow, yearOf,
  basketPoint: (pet, near = false) => basketPoint(pet, near ? BY_HAND : IN_BASKET), isGuest: (o) => guests.some((g) => g.life === o), closed: (id) => !!scenes?.closed(id), busy: (o) => !!scenes?.busy(o) || !!outside?.busyWith(o),
  speedOf: () => SPEEDS[speed],
  get home() { return home; }, get view() { return view; }, get sel() { return sel; }, get card() { return card; }, get minutes() { return minutes; }
});
addOffers(OFFERS, SHOP_OFFERS);
// The small things outside (round 21: outside.mjs, little.mjs).
let menuItem = null;
outside = makeOutside({
  $, t, scene, park, street, places, household, lives, everyone, npcs, shopping, openCard, closeCard, toast, save, befriend, appear, vanish, workDayNow,
  drawPet, petPlay, strokeHands, busy: (o) => !!scenes?.busy(o), isGuest: (o) => guests.some((g) => g.life === o), season: () => (calendarOn ? seasonNow() : 'summer'), weather: weatherNow,
  splash: (p) => splashFx?.burst(p, null), happy: (l, n) => aimsOn && (l.points += n), speedOf: () => SPEEDS[speed],
  // A wish for sunshine, on a day that has none (not at Christmas, when it snows every day).
  sunToday: () => weatherOn && !xmas && !weatherForced && weatherNow() !== 'sun' && ((weather.id = 'sun'), true),
  get view() { return view; }, get minutes() { return minutes; }, get menuItem() { return menuItem; }
});
addOffers(OFFERS, LITTLE_OFFERS);
// Out in the town (round 23): the traffic, the car to drive, and who is out for a walk (driving.mjs).
driving = makeDriving({
  $, t, household, car, lives, everyone, npcs, toast, places, appear, vanish, workDayNow, nameOf, streetName, shopsPlace,
  isGuest: (o) => guests.some((g) => g.life === o), busy: (o) => !!scenes?.busy(o) || !!outside.busyWith(o),
  touch: () => matchMedia('(pointer: coarse)').matches, night: () => 1 - daylight((minutes % 1440) / 60),
  get view() { return view; }, get sel() { return sel; }, get minutes() { return minutes; }
});
addOffers(OFFERS, TOWN_OFFERS);
addEventListener('keyup', (e) => driving.key(e, false));
// Someone in the street needs a hand (round 21: scenes.mjs, minigames.mjs, stage.mjs).
scenes = makeScenes({
  $, t, scene, camera, controls, household, places, street, park, lives, everyone, npcs, shopping, shopsPlace, openCard, closeCard, toast, save, befriend, milestone, appear, vanish,
  workDayNow, eventFree, yearOf, drawPet, petPlay, daylight, isGuest: (o) => guests.some((g) => g.life === o), busy: (o) => !!outside.busyWith(o),
  on: !quick || params.has('scenes') || params.has('scene'), force: params.get('scene'), goalsOn: aimsOn, happy: (l, n) => aimsOn && (l.points += n),
  weather: weatherNow, speedOf: () => SPEEDS[speed], placing: () => !!placing || !!moving, ready: () => neighboursIn && colleaguesIn,
  parkedCars: () => [...traffic.parked, ...(household.car && traffic.own.spot ? [traffic.own.spot.x] : [])],
  // How big a point a metre away is on the screen, for smoke and water.
  pixels: () => renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360)),
  loadCast, person: extraPerson,
  // A visitor: one of the twelve who doesn't live in town.
  hasStranger: () => strangers().length > 0,
  stranger: async () => {
    const who = strangers()[0], o = await makeSim(who, park, 60 + who, { name: t('scene.visitorName'), household: { money: 0 } });
    Object.assign(o, { homePlace: null, present: false, carer: true, freeWill: false });
    o.sim.group.visible = false;
    makeBubble(o);
    return o;
  },
  get home() { return home; }, get view() { return view; }, get sel() { return sel; }, get card() { return card; }, get minutes() { return minutes; }
});

const strangers = () => [...Array(12).keys()].filter((n) => !everyone.some((l) => l.who === n) && !arriving.has(n));

// ---- the loop ----
const props = new Props(scene);
const timer = new THREE.Timer();
let uiAt = 0;
const face = makeFace({ renderer, scene, canvas: $('face-pic') });
function frame(now) {
  requestAnimationFrame(frame);
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.1);
  const gameDt = dt * SPEEDS[speed]; // game minutes; also the Sim's animation seconds (1 game minute = 1 s at normal)
  minutes += gameDt;
  mindPeople(gameDt, everyone.filter((l) => l.present && !l.inCar), paws());
  for (const l of everyone) if (l.present) l.sim.update(gameDt, []);
  for (const l of everyone) if (l.present) lean(l, dt);
  if (everyone.some((l) => l.inWay)) makeRoom();
  for (const l of everyone) l.tick(gameDt, dt);
  minding();
  townTick();
  for (const b of babies) b.tick(gameDt, (minutes % 1440) / 60);
  petsTick(gameDt);
  drawPets(gameDt);
  // Round 18: the street's cars (always: the household's may be on its way somewhere).
  streetCars(gameDt);
  traffic.tick(gameDt, everyone.filter((l) => l.present && l.place === street && !l.inCar).map((l) => ({ x: l.sim.position.x, z: l.sim.position.z, wait: l.sim.wait })), 1 - daylight((minutes % 1440) / 60));
  // Round 14: the blob shadow too (it was only hidden by a Sim's own update, which someone out of sight never gets: a
  // shadow lay in the middle of every floor).
  for (const l of everyone) if (!(l.sim.group.visible = inView(l)) && l.sim.blob) l.sim.blob.visible = false;
  // What is in their hands and on the table; the fridge door, the TV picture, the shower water (round 10), in real time
  // (at ⏭ a fridge visit is a quarter of a second of game time: the door would never get open).
  props.update(everyone, view, dt);
  drawBabies(dt);
  driving.frame(gameDt);
  followSel();
  shopping.frame(dt);
  outside.frame(dt);
  scenes.frame(dt);
  view.update(camera, controls.target);
  controls.update();
  light();
  sun.target.position.copy(controls.target).setY(0);
  sun.position.copy(sun.target.position).add(sunOffset);
  tickDressing(dt, { minutes, hour: (minutes % 1440) / 60 });
  weatherFx?.tick(dt, controls.target);
  splashTick(dt);
  if (!document.body.classList.contains('creating')) face.draw(sel.sim, now);
  renderer.render(scene, camera);
  renderBubbles(now);
  if (now - uiAt > 250) {
    uiAt = now;
    lovely();
    if (Math.floor(minutes / 60) !== Math.floor((savedAt ?? -60) / 60)) save();
    renderPanels();
    streetTick();
    shareBeds();
    checkGoals();
    wantsTick();
    eventsTick();
    notesTick();
    carTick();
    makeRoom();
    shopping.tick();
    outside.tick();
    driving.tick();
    scenes.tick();
    weatherTick();
    winterTick();
    christmasMorningTick();
    gardenTreeTick();
    christmasStreet();
    christmasWelcome();
    renderPeople();
    renderToasts();
    renderCards();
  }
}
$('loading').textContent = '';
// The hint: for the first minute, then out of the way.
setTimeout(() => ($('hint').hidden = true), 20000);
requestAnimationFrame(frame);
let colleaguesIn = false;
const colleaguesLoaded = loadColleagues().then(() => (colleaguesIn = true));
// A household that has a nanny: she is ready before she is needed (the first time she is loaded, ~a second).
colleaguesLoaded.then(() => household.childcare === 'nanny' && babies.length && nannyLife());
// Round 14: the two neighbours, after the nanny (who must not be one of them).
const neighboursLoaded = colleaguesLoaded.then(() => nannyMade).then(loadNeighbours);
neighboursLoaded.then(() => (neighboursIn = true));

// For tests: the game's own steps without drawing, `n` game minutes in steps of one (a headless Chrome draws a few
// frames a second, and a day at work at ⏭ ran out of time in round 8). The cards still stop it: it waits for no one.
function advance(n) {
  for (let k = 0; k < n && !card; k++) {
    minutes += 1;
    for (const l of everyone) if (l.present) l.sim.update(1, []);
    for (const l of everyone) l.tick(1, 1 / 60);
    minding();
    townTick();
    for (const b of babies) b.tick(1, (minutes % 1440) / 60);
    petsTick(1);
    // Round 14: the blob shadow too (it was only hidden by a Sim's own update, which someone out of sight never gets: a
  // shadow lay in the middle of every floor).
  for (const l of everyone) if (!(l.sim.group.visible = inView(l)) && l.sim.blob) l.sim.blob.visible = false;
    followSel();
    renderCards();
  }
}

// For tests (tests/*.json): an offer by thing and id.
window.__offerOf = offerById;
window.__offerOfSocial = interactionById;
// The corner, the strip and the buttons appear with the game (life.css): not over the start screen, nor while it loads.
document.body.classList.add('playing');
window.__life = {
  get driving() { return driving; }, townPlace, car,
  life, sim, lives, everyone, colleagues, place, places, camera, controls, renderer, t, bondOf, select, beds, household, ask, closeCard, openStation, setView, desks, props,
  get card() { return card; }, get year() { return year; }, get speed() { return speed; }, get view() { return nameOf(view); },
  get sel() { return sel; }, colleaguesLoaded, town: TOWN, HOUSES, streetName, story,
  // Round 16, phase 2.
  factsOf, checkGoals, openGoalPicker, aimsOn, wantsTick, wantCtx, wished, openRewards, buyReward, diary, openDiary, milestone,
  // Round 16, phase 3.
  eventsOn, deck, eventsTick, openEvent, eventCtx, eventPeople, EVENTS, eventById, lastEvent: null, openMenu, offerWhy,
  // Round 16, phase 5.
  pets, adoptPet, drawPets, PETS, openPets,
  skillsOn, SKILLS, placeExtra, spotFor, shopItem, oddJobToday, EARNING, ODD_JOB, earnGain, careerPlace, workOf, openJobs, openStation,
  // Round 16, phase 4.
  townLifeOn, townLife, townLifeTick, playTownDay, TOWNLIFE, babiesAt, newsText, npcs, openNews, reachTick, REACH, DRAWN, lastReach: null,
  // Round 18: the notice board's notes.
  board, pinNote, answerTownNote, notesTick, openPinNote, drawBoardNotes, lastNoteAnswer: null, get cardNow() { return card; },
  traffic, car, openCars, buyCar, carDoor,
  // Round 16, phase 6.
  calendarOn, calendar, dateNow, seasonNow, weekendNow, calendarTick, SEASONS, TOWN_EVENTS, birthdayOf, birthdayToday, birthdayHere, npcBirthday, get fair() { return fair; }, townEventsTick, weekendTick, leanOf, lieInNow, offToday,
  weatherNow, weatherTick, get weather() { return weather && { ...weather }; }, set weatherId(id) { weather = { day: Math.floor(minutes / 1440), id, told: true }; }, snowmen, weatherFx, ducks, splashFx, wetPuddles: (k) => { for (const p of [park, street]) if (p) wetPuddles(p.items, k); },
  menus, openBoxes, setHomeMode, goOut, shopping, outside, scenes, shopsPlace, folk, get extras() { return extras(); }, furniture, storage, save, snapshot, startPlacing, stopPlacing, turnPlacing, placeHere, hover, sell, beauty, openLook, get home() { return home; }, saving,
  get placing() { return placing; }, get start() { return start?.kind ?? null; },
  setSpeed, advance, get minutes() { return minutes; }, set minutes(v) { minutes = v; },
  babies, haveBaby, get newBabies() { return newBabies.length; }, dressUp, spouseOf: (l) => spouseOf(l, everyone),
  get caring() { return caring && { ...caring }; }, get nanny() { return nanny; }, get careAsk() { return !!careAsk; }, nannyLife,
  // Round 14: the town.
  measure, kindOf, srcOf,
  // Round 15: the street.
  street, via, frontDoor, openDoorMenu, streetTick, shareBeds, sideFor, partners, sleepers,
  neighbours, neighboursLoaded, guests, get homeState() { return { ...homeState }; }, get homeParty() { return !!homeParty; }, housePlace, residentsOf, visitState,
  partyToday, partyAt, invited, openTown, goVisit, openBuy, buyHouse, openExtend, extendHome, inviteOver, throwParty, store, rehome, homeNow, titleOf, get moving() { return moving; },
  ready: true
};
colleaguesLoaded.then(() => (window.__life.colleaguesReady = true));
// Round 16, phase 2: a save from before the life story (v3 or older) starts one now.
if (saved && !Array.isArray(saved.diary)) milestone('📖', 'diary.before', { names: lives.map((l) => l.name).join(', ') });
// The life story begins (a new game): who, how, and their dreams.
if (!saved) {
  milestone(story?.icon ?? '🏠', story ? 'diary.start' : 'diary.startPlain', { name: life.name, mate: lives[1]?.name ?? '', story: story ? `start.${story.id}` : '' });
  for (const l of lives) if (l.goal) milestone(goalById(l.goal.id).icon, 'diary.newGoal', { name: l.name, goal: `goal.${l.goal.id}` });
}
// Round 16: how this life began, said once (a new game, or a test's ?story=).
const startJob = story?.job && life.job ? t(`job.${life.job.career}.${careerOf(life.job).levels[life.job.level].id}`) : '';
if (story) toast(t(`start.${story.id}.toast`, { name: life.name, mate: lives[1]?.name ?? '', house: houseName(houseById(homeState.id)), coins: household.money, job: startJob }));
