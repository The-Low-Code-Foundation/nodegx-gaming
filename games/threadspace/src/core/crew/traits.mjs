// Personality: three traits each, so no two crew members live the same watch (design/COMMAND.md phase 6).
//
// Lifted from the Life Sim game (games/life-sim/src/game/traits.mjs: TRAITS, rollTraits, fits, decayOf, likingOf,
// alwaysOf, ignoredBy, afterOf, learnOf), with a warship's traits in place of a town's. Data only; the sim (sim.mjs)
// reads it: how fast their needs fall, what free will likes doing, moodlets of their own, how fast they learn.
//
// A trait:
//   label      its name on the card; `does` one line on what it means
//   opposite   a trait it can't go with (nobody is both steady and jumpy)
//   decay      { need: ×n }: that need falls n times as fast (1 = like anyone)
//   nightDecay { need: ×n } between 22:00 and 04:00 only; `morningDecay` between 05:00 and 10:00
//   likes      { offer id: ×n }: free will scores it n times (0.5: less keen)
//   always     a moodlet they always have (`when` on the moodlet: only while that holds)
//   after      { offer id: moodlet }: added when they finish it
//   ignores    need moodlets they don't feel
//   learn      ×n training gained (the training room, the library)
//   skills     { skill: ×n }: that skill's training
// Nothing here harms anyone: a grumbler grumbles, a jumpy one jumps.
export const TRAITS = {
  steady: { label: 'Steady', does: 'Calm under fire; strain builds slowly.', opposite: 'jumpy', decay: { stress: 0.6 }, always: 'steadyHand' },
  jumpy: { label: 'Jumpy', does: 'Feels every hit; needs somewhere quiet.', opposite: 'steady', decay: { stress: 1.5 }, always: 'jumpy', likes: { meditate: 1.6, reflect: 1.4 } },
  sociable: { label: 'Sociable', does: 'Lonely fast; loves the bar and the mess.', opposite: 'loner', decay: { company: 1.4 }, likes: { drink: 1.6, chat: 1.6, cards: 1.4, eat: 1.2 } },
  loner: { label: 'Loner', does: 'Happy with a book; company wears off slowly.', opposite: 'sociable', decay: { company: 0.6 }, likes: { read: 1.6, meditate: 1.3, drink: 0.6, chat: 0.6 } },
  athlete: { label: 'Athlete', does: 'Lives in the gym; loses condition fast without it.', opposite: 'idle', decay: { fitness: 1.6, hygiene: 1.15 }, likes: { workout: 2.2 }, after: { workout: 'pumped' }, skills: { piloting: 1.1 } },
  idle: { label: 'Idle', does: 'Would rather lie in; dodges the gym.', opposite: 'athlete', decay: { sleep: 1.2 }, likes: { rest: 1.6, sleep: 1.2, workout: 0.4, cards: 1.3 } },
  bookish: { label: 'Bookish', does: 'Learns fast; the library is home.', likes: { read: 2, study: 1.8, train: 1.3 }, learn: 1.3, after: { read: 'goodBook' } },
  devout: { label: 'Devout', does: 'Finds peace in the chapel.', likes: { reflect: 2.2, service: 2 }, decay: { stress: 0.85 } },
  joker: { label: 'Joker', does: 'Keeps the mess laughing; bored easily.', decay: { fun: 1.3 }, likes: { cards: 1.8, drink: 1.3, chat: 1.4 } },
  grumbler: { label: 'Grumbler', does: 'Grumbles when there is nothing to do.', always: 'grumbly', likes: { cards: 1.3, tinker: 1.4 } },
  neat: { label: 'Neat', does: 'Showers often; hates a grubby ship.', opposite: 'scruffy', decay: { hygiene: 1.2 }, likes: { wash: 1.5 } },
  scruffy: { label: 'Scruffy', does: 'Never notices needing a wash.', opposite: 'neat', decay: { hygiene: 0.8 }, ignores: ['grubby'] },
  nightOwl: { label: 'Night owl', does: 'Wide awake on the middle watch, dead at breakfast.', nightDecay: { sleep: 0.5 }, morningDecay: { sleep: 1.4 } },
  foodie: { label: 'Foodie', does: 'Lives for the next meal; loves the garden.', decay: { food: 1.15 }, likes: { eat: 1.6, tend: 1.6 }, after: { eat: 'goodMeal' } },
  ambitious: { label: 'Ambitious', does: 'Always training for the next rate.', likes: { train: 2, study: 1.5 }, learn: 1.2, decay: { stress: 1.1 } },
  hardy: { label: 'Hardy', does: 'Rarely ill; shrugs off knocks.', decay: { health: 0.5 }, skills: { damage: 1.2 } }
};
export const TRAIT_IDS = Object.keys(TRAITS);
export const PER_PERSON = 3;

/** Three traits that go together (`random`: the dice to use; `keep`: ones already chosen). */
export function rollTraits(random, keep = []) {
  const out = [...keep];
  const pool = TRAIT_IDS.filter((id) => !out.includes(id));
  while (out.length < PER_PERSON && pool.length) {
    const id = pool.splice(Math.floor(random() * pool.length), 1)[0];
    if (fits(out, id)) out.push(id);
  }
  return out;
}
/** Can `id` join `list`? Not twice, not with its opposite, not past three. */
export const fits = (list, id) => !!TRAITS[id] && !list.includes(id) && list.length < PER_PERSON && !list.some((o) => TRAITS[o].opposite === id || TRAITS[id].opposite === o);

const def = (id) => TRAITS[id] ?? {};
const night = (h) => h >= 22 || h < 4;
const morning = (h) => h >= 5 && h < 10;
/** How fast `need` falls for someone with `traits` at `hour` (× the need's own decay). */
export function decayOf(traits, need, hour) {
  let k = 1;
  for (const id of traits) {
    const tr = def(id);
    k *= tr.decay?.[need] ?? 1;
    if (night(hour)) k *= tr.nightDecay?.[need] ?? 1;
    if (morning(hour)) k *= tr.morningDecay?.[need] ?? 1;
  }
  return k;
}
/** How keen free will is on an offer. */
export const likingOf = (traits, id) => traits.reduce((k, t) => k * (def(t).likes?.[id] ?? 1), 1);
export const alwaysOf = (traits) => traits.map((t) => def(t).always).filter(Boolean);
export const ignoredBy = (traits) => new Set(traits.flatMap((t) => def(t).ignores ?? []));
/** The moodlets that finishing `offer` gives them. */
export const afterOf = (traits, offer) => traits.map((t) => def(t).after?.[offer]).filter(Boolean);
/** How fast they learn `skill`. */
export const learnOf = (traits, skill) => traits.reduce((k, t) => k * (def(t).learn ?? 1) * (def(t).skills?.[skill] ?? 1), 1);
