// What a crew member needs, and how they feel about it (design/COMMAND.md phase 6, the crew as Sims).
//
// Lifted from the Life Sim game (games/life-sim/src/game/needs.mjs: NEEDS, urge, MOODLETS, EMOTIONS, moodOf) and
// changed for a warship: the needs are a sailor's, the moodlets the ship's, and every number is in SHIP time (an hour
// is a ship hour: watch.mjs's clock, `rate` ship seconds a real second). No need ever harms anyone: at the bottom of a
// bar they see to it first (sim.mjs), and the worst it does is make them unhappy, tired and slow to learn.
//
// No three.js, no DOM: the game (src/carrier/crew-life.mjs) and tools/check.mjs both use it.

// Each need runs 0–100 (100: well met) and falls by `decay` points a ship hour. Roughly: hungry ~6 h after a meal, a
// wash a day, tired after ~17 h awake, lonely after a day and a half alone, unfit after a week without a workout.
// `stress` is the one people say the other way round: its bar is how calm they are (100: not stressed at all), so that
// every bar reads the same way; the card calls it "Calm".
export const NEEDS = [
  { id: 'sleep', label: 'Sleep', icon: '😴', decay: 5.8 },
  { id: 'food', label: 'Food', icon: '🍲', decay: 8 },
  { id: 'hygiene', label: 'Hygiene', icon: '🚿', decay: 3.6 },
  { id: 'company', label: 'Company', icon: '💬', decay: 4 },
  { id: 'fun', label: 'Fun', icon: '🎲', decay: 4.2 },
  { id: 'fitness', label: 'Fitness', icon: '💪', decay: 0.9 },
  { id: 'stress', label: 'Calm', icon: '🧘', decay: 2.0 },
  { id: 'health', label: 'Health', icon: '➕', decay: 0.2 }
];
export const NEED_IDS = NEEDS.map((n) => n.id);
export const needOf = (id) => NEEDS.find((n) => n.id === id);

/** How a need falls on watch, at general quarters and asleep (× its decay). On watch: no rest, a little strain; at
 *  general quarters a great deal of it. Asleep, hunger and the rest slow down. */
export const DECAY = {
  watch: { sleep: 1.1, stress: 1.4, company: 0.6, fun: 1.2 },
  quarters: { sleep: 1.4, stress: 6, food: 1.2, company: 0.5, fun: 0.6 },
  asleep: { sleep: 0, food: 0.4, hygiene: 0.5, company: 0.2, fun: 0, stress: 0, fitness: 0.6 }
};

// How much a need's level bothers someone, 0 (full) to 1 (empty), steeper near the bottom: from 10 to 40 is worth far
// more than from 60 to 90, so the emptiest bar wins (the Life Sim's, which is The Sims' "motive curves").
export const urge = (v) => ((100 - Math.max(0, Math.min(100, v))) / 100) ** 2.2;

/** Below this a need cannot wait: free will sees to it first (sim.mjs). */
export const CRITICAL = { sleep: 12, food: 15, hygiene: 8, health: 25 };

// Moodlets: little feelings with a cause, each pushing one emotion by `weight` (the Life Sim's). Two kinds:
//  - from a need (`when(needs, on)`): there while the need is low (or all are high), gone when it is not;
//  - from something that happened (`minutes`, ship minutes): added by an offer, an event or a trait, fading after.
// `trait: true`: only someone with a trait that names it has it (`always`). Emotions: happy, sad, cross, tired,
// uncomfortable, tense. The strongest wins (moodOf).
export const MOODLETS = {
  hungry: { emotion: 'uncomfortable', weight: 1, icon: '🍽️', text: 'Hungry', when: (n) => n.food < 25 && n.food >= 10 },
  starving: { emotion: 'cross', weight: 3, icon: '😫', text: 'Starving', when: (n) => n.food < 10 },
  sleepy: { emotion: 'tired', weight: 2, icon: '😴', text: 'Dead on their feet', when: (n) => n.sleep < 22 },
  grubby: { emotion: 'uncomfortable', weight: 1, icon: '🧦', text: 'Needs a wash', when: (n) => n.hygiene < 20 },
  bored: { emotion: 'sad', weight: 1, icon: '🥱', text: 'Bored', when: (n) => n.fun < 20 },
  lonely: { emotion: 'sad', weight: 2, icon: '💭', text: 'Lonely', when: (n) => n.company < 15 },
  unfit: { emotion: 'uncomfortable', weight: 1, icon: '🫠', text: 'Out of condition', when: (n) => n.fitness < 25 },
  wound: { emotion: 'tense', weight: 2, icon: '😬', text: 'Wound tight', when: (n) => n.stress < 30 && n.stress >= 12 },
  frayed: { emotion: 'tense', weight: 3, icon: '🤯', text: 'At the end of their tether', when: (n) => n.stress < 12 },
  unwell: { emotion: 'uncomfortable', weight: 2, icon: '🤒', text: 'Unwell', when: (n) => n.health < 40 },
  // With a margin (on above 72, off below 65), so the mood does not flicker as a bar crosses one line (the Life Sim's
  // round 6). `on`: they have it now.
  great: { emotion: 'happy', weight: 1, icon: '🌟', text: 'Everything is fine', when: (n, on) => NEED_IDS.every((id) => n[id] > (on ? 65 : 72)) },
  // From what they did (offers.mjs `moodlet`).
  goodMeal: { emotion: 'happy', weight: 1, icon: '😋', text: 'A good meal', minutes: 240 },
  rested: { emotion: 'happy', weight: 1, icon: '🛏️', text: 'Slept well', minutes: 360 },
  fresh: { emotion: 'happy', weight: 1, icon: '🚿', text: 'Fresh from the shower', minutes: 180 },
  pumped: { emotion: 'happy', weight: 1, icon: '💪', text: 'A good workout', minutes: 180 },
  centred: { emotion: 'happy', weight: 2, icon: '🧘', text: 'Calm and clear', minutes: 300 },
  goodNight: { emotion: 'happy', weight: 2, icon: '🍻', text: 'A good night in the bar', minutes: 360 },
  goodBook: { emotion: 'happy', weight: 1, icon: '📖', text: 'A good book', minutes: 180 },
  learned: { emotion: 'happy', weight: 1, icon: '💡', text: 'Learned something', minutes: 120 },
  coached: { emotion: 'happy', weight: 1, icon: '🎯', text: 'Coached by an instructor', minutes: 240 },
  peace: { emotion: 'happy', weight: 1, icon: '🕯️', text: 'At peace', minutes: 300 },
  greens: { emotion: 'happy', weight: 1, icon: '🥬', text: 'Fresh greens on the menu', minutes: 720 },
  mended: { emotion: 'happy', weight: 1, icon: '🩹', text: 'Patched up', minutes: 240 },
  hurt: { emotion: 'uncomfortable', weight: 2, icon: '🤕', text: 'Hurt in the fighting', minutes: 1440 },
  chatted: { emotion: 'happy', weight: 1, icon: '💬', text: 'A good chat', minutes: 180 },
  // From the ship (sim.mjs `event`).
  underFire: { emotion: 'tense', weight: 2, icon: '💥', text: 'Under fire', minutes: 120 },
  stoodDown: { emotion: 'happy', weight: 1, icon: '😮‍💨', text: 'Stood down', minutes: 90 },
  cameHome: { emotion: 'happy', weight: 2, icon: '🛬', text: 'Came home', minutes: 240 },
  newHere: { emotion: 'tense', weight: 1, icon: '🧳', text: 'New aboard', minutes: 1440 },
  welcomed: { emotion: 'happy', weight: 1, icon: '🤝', text: 'Given a job that suits them', minutes: 1440 },
  noRoom: { emotion: 'cross', weight: 1, icon: '🚪', text: 'Nowhere to go for it', minutes: 120 },
  ownRoom: { emotion: 'happy', weight: 2, icon: '🗝️', text: 'A room of their own to run', minutes: 2880 },
  // From traits (traits.mjs `always`).
  steadyHand: { emotion: 'happy', weight: 1, icon: '⚓', text: 'Steady', trait: true },
  grumbly: { emotion: 'cross', weight: 1, icon: '😒', text: 'Grumbling', trait: true, when: (n) => n.fun < 45 },
  jumpy: { emotion: 'tense', weight: 1, icon: '😰', text: 'Jumpy', trait: true, when: (n) => n.stress < 55 }
};

export const EMOTIONS = {
  veryHappy: { icon: '😄', text: 'Very happy' },
  happy: { icon: '🙂', text: 'Happy' },
  fine: { icon: '😌', text: 'Fine' },
  sad: { icon: '😢', text: 'Low' },
  cross: { icon: '😠', text: 'Cross' },
  tired: { icon: '😴', text: 'Tired' },
  uncomfortable: { icon: '😣', text: 'Uncomfortable' },
  tense: { icon: '😬', text: 'Tense' }
};

// The emotion from the moodlets: the strongest bad feeling if it is at least as strong as the good ones, otherwise
// happy (very happy from 3), otherwise fine (the Life Sim's moodOf).
export function moodOf(active) {
  const sum = {};
  for (const id of active) {
    const m = MOODLETS[id];
    if (m) sum[m.emotion] = (sum[m.emotion] ?? 0) + m.weight;
  }
  const happy = sum.happy ?? 0;
  const [worst, w] = Object.entries(sum).filter(([e]) => e !== 'happy').sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  if (worst && w >= happy) return { emotion: worst, strength: w - happy };
  if (happy >= 3) return { emotion: 'veryHappy', strength: happy };
  if (happy >= 1) return { emotion: 'happy', strength: happy };
  return { emotion: 'fine', strength: 0 };
}

/** How happy, 0–100, from the needs and the moodlets: the needs' mean, the worst one counting double, and each moodlet
 *  ±4 by its weight. What the crew panel shows as "happy" and averages per department. */
export function happinessOf(needs, active = []) {
  const vals = NEED_IDS.map((id) => needs[id]);
  const base = (vals.reduce((a, b) => a + b, 0) + Math.min(...vals)) / (vals.length + 1);
  let k = 0;
  for (const id of active) {
    const m = MOODLETS[id];
    if (m) k += (m.emotion === 'happy' ? 4 : -4) * m.weight;
  }
  return Math.max(0, Math.min(100, base + k));
}

/** A fresh set of needs, all at `v` (or each from `from`). */
export const needsAt = (v = 80, from = {}) => Object.fromEntries(NEED_IDS.map((id) => [id, from[id] ?? v]));
