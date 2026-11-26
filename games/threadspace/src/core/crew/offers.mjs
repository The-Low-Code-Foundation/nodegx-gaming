// What each room aboard offers the crew (design/COMMAND.md phase 6): the galley and the messes food and company, the
// berths sleep and the heads, the gyms fitness, and the rooms you buy the rest.
//
// Lifted from the Life Sim game (games/life-sim/src/game/actions.mjs: OFFERS, the shape of an offer) with a ship's
// rooms in place of a flat's things. Offers are by the room's `use` (the layout's: berths, mess, gym, hydro, medical,
// workshop…), by a room's own `id` where one room of a use is different (the rec room, the training room), or by a
// bought room's kind (content/rooms/bought/). An offer:
//   id         its name (traits.mjs `likes`, `after` use it)
//   label      what it is on a card; `doing` what someone doing it is doing
//   minutes    how long it takes, in ship minutes
//   gives      need points a ship HOUR while doing it (negative takes)
//   until      stop early once this need is full (sleep until rested)
//   slows      needs that fall slower meanwhile (asleep: hunger at 0.4)
//   moodlet    added when it finishes; `moodletIf(before)` to add it only sometimes
//   skill      training a ship hour (0–100 a skill; ×2 with an instructor in the room: `coach`)
//   coach      what an instructor in the room does for it: { gives: ×n, skill: ×n, moodlet }
//   when       (needs, hour) → false: free will does not consider it now
//   bonus      (needs, hour) → extra score for free will (bedtime)
//   cap        how many at once in one room of this use (the room's `bunks` for a berth)
//   anyone     false: only that department's people use it (`dept`)
// Free will (sim.mjs) scores offers by `gives` alone, as the Life Sim's does.

const night = (h) => h >= 22 || h < 6;
const meal = (h) => (h >= 6.5 && h < 8) || (h >= 11.5 && h < 13.5) || (h >= 17 && h < 19.5) || (h >= 23.75 || h < 0.75);

const SLEEP = {
  id: 'sleep', label: 'Sleep', doing: 'asleep in their rack', minutes: 420, gives: { sleep: 16 }, until: 'sleep',
  slows: { sleep: 0, food: 0.4, hygiene: 0.5, company: 0.2, fun: 0, stress: 0, fitness: 0.6 },
  moodlet: 'rested', moodletIf: (before) => before.sleep < 60,
  when: (n, h) => n.sleep < 50 || (night(h) && n.sleep < 90), bonus: (n, h) => (night(h) ? 0.25 : 0), cap: 'bunks'
};
const REST = { id: 'rest', label: 'Lie on their rack', doing: 'on their rack with a book and headphones', minutes: 60, gives: { sleep: 2, stress: 3, fun: 4 }, cap: 'bunks' };
const WASH = { id: 'wash', label: 'Shower', doing: 'in the heads', minutes: 15, gives: { hygiene: 320 }, until: 'hygiene', moodlet: 'fresh', moodletIf: (b) => b.hygiene < 60, cap: 2 };
const EAT = {
  id: 'eat', label: 'Eat a meal', doing: 'eating in the mess', minutes: 30, gives: { food: 170, company: 20 }, until: 'food',
  moodlet: 'goodMeal', moodletIf: (b) => b.food < 45, when: (n, h) => meal(h) || n.food < 30, bonus: (n, h) => (meal(h) && n.food < 70 ? 0.08 : 0), cap: 32
};
const CHAT = { id: 'chat', label: 'Sit and talk', doing: 'talking over a brew', minutes: 40, gives: { company: 60, fun: 8 }, moodlet: 'chatted', moodletIf: (b) => b.company < 40, cap: 16 };
const CARDS = { id: 'cards', label: 'Play cards', doing: 'playing cards', minutes: 60, gives: { fun: 30, company: 25, stress: 3 }, cap: 8 };
const WORKOUT = {
  id: 'workout', label: 'Work out', doing: 'working out', minutes: 45, gives: { fitness: 48, stress: 14, hygiene: -22, sleep: -4 }, cap: 6,
  coach: { gives: 1.5, moodlet: 'coached' }
};
const TRAIN = {
  id: 'train', label: 'Train', doing: 'training on the simulators', minutes: 90, gives: { fun: 4, stress: -4 }, skill: 1.2, cap: 10,
  moodlet: 'learned', coach: { skill: 2, moodlet: 'coached' }
};
const TREAT = { id: 'treat', label: 'See the medic', doing: 'being seen to in the sick bay', minutes: 60, gives: { health: 40, stress: 4 }, until: 'health', moodlet: 'mended', when: (n) => n.health < 65, cap: 2 };
const TINKER = { id: 'tinker', label: 'Tinker at a bench', doing: 'tinkering with a project at a bench', minutes: 60, gives: { fun: 26, stress: 8 }, cap: 3 };
const TEND = { id: 'tend', label: 'Tend the plants', doing: 'tending the plants', minutes: 60, gives: { fun: 14, stress: 16, food: 6 }, cap: 1 };

/** By room use (the layout's `use`). */
export const BY_USE = {
  berths: [SLEEP, REST, WASH],
  officers: [SLEEP, REST, WASH],
  marines: [SLEEP, REST, WASH],
  mess: [EAT, CHAT, CARDS],
  wardroom: [EAT, CHAT],
  gym: [WORKOUT],
  medical: [TREAT],
  workshop: [TINKER],
  hydro: [TEND]
};

/** By room id, where one room is unlike the rest of its use. */
export const BY_ID = {
  'rec-room': [CARDS, { ...CHAT, cap: 16 }, { ...WORKOUT, id: 'workout', cap: 4 }],
  training: [{ ...TRAIN, coach: null, label: 'Train (no instructor)' }],
  galley: [] // the galley's a workplace: its food comes to the messes (content/rooms/galley.json)
};

/** By the kind of a room you buy (content/rooms/bought/<kind>.json `buy.offers` names them). */
export const BOUGHT = {
  gym: [{ ...WORKOUT, cap: 12 }],
  meditation: [{ id: 'meditate', label: 'Meditate', doing: 'meditating', minutes: 40, gives: { stress: 70, fun: 4 }, moodlet: 'centred', moodletIf: (b) => b.stress < 60, cap: 12, coach: { gives: 1.4, moodlet: 'centred' } }],
  training: [{ ...TRAIN, cap: 12 }],
  bar: [
    { id: 'drink', label: 'Have a drink', doing: 'having a drink in the bar', minutes: 60, gives: { fun: 50, company: 55, stress: 22, health: -1 }, moodlet: 'goodNight', moodletIf: (b) => b.fun < 50 || b.company < 50, when: (n, h) => h >= 17 || h < 1, cap: 30 },
    { ...CARDS, cap: 12, gives: { fun: 40, company: 30, stress: 8 } }
  ],
  hydroponics: [{ ...TEND, cap: 6, gives: { fun: 20, stress: 24, food: 10 } }],
  library: [
    { id: 'read', label: 'Read', doing: 'reading in the library', minutes: 60, gives: { fun: 28, stress: 20 }, cap: 16, moodlet: 'goodBook', moodletIf: (b) => b.fun < 40 },
    { id: 'study', label: 'Study', doing: 'studying for their next rate', minutes: 90, gives: { fun: 4 }, skill: 0.7, cap: 16, moodlet: 'learned' }
  ],
  chapel: [
    { id: 'reflect', label: 'Sit quietly', doing: 'sitting quietly in the chapel', minutes: 30, gives: { stress: 50, company: 6 }, moodlet: 'peace', moodletIf: (b) => b.stress < 55, cap: 30 },
    { id: 'service', label: 'Evening service', doing: 'at the evening service', minutes: 45, gives: { stress: 45, company: 45 }, moodlet: 'peace', when: (n, h) => h >= 19 && h < 20.5, cap: 30, coach: { gives: 1.3 } }
  ]
};

/** Every offer there is, by id (the first of each). */
export const ALL = new Map();
for (const list of [...Object.values(BY_USE), ...Object.values(BY_ID), ...Object.values(BOUGHT)]) for (const o of list) if (!ALL.has(o.id)) ALL.set(o.id, o);

/** What room `r` (a layout room: `use`, `id`, `bunks`) offers, as [{ offer, cap }]: by its bought kind first, then its
 *  id, then its use. */
export function offersOf(r, kind = null) {
  const list = (kind && BOUGHT[kind]) ?? BY_ID[r.id] ?? BY_USE[r.use] ?? [];
  return list.map((o) => ({ offer: o, cap: o.cap === 'bunks' ? r.bunks ?? 8 : o.cap ?? 4 }));
}
