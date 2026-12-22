// What a Sim needs, and how they feel about it. All numbers are in GAME time (life.mjs: one game minute a second at
// normal speed). No need ever harms a Sim: at the bottom of a bar they drop everything to see to it (life.mjs).

// Each need runs 0–100 (full) and falls by `decay` points a game hour. Roughly: hungry ~5 h after a meal, the loo
// every ~4 h, a shower a day, tired after ~16 h awake.
export const NEEDS = [
  { id: 'hunger', icon: '🍎', decay: 9 },
  { id: 'energy', icon: '⚡', decay: 4.5 },
  { id: 'bladder', icon: '🚽', decay: 11 },
  { id: 'hygiene', icon: '🫧', decay: 3.5 },
  { id: 'fun', icon: '🎈', decay: 7 },
  { id: 'social', icon: '💬', decay: 4 }
];
export const NEED_IDS = NEEDS.map((n) => n.id);
export const needIcon = (id) => NEEDS.find((n) => n.id === id)?.icon ?? '';

// How much a need's level bothers a Sim, 0 (full) to 1 (empty), steeper near the bottom: going from 10 to 40 is worth
// far more than from 60 to 90, so the emptiest bar wins (The Sims' "motive curves", one curve for all).
export const urge = (v) => ((100 - Math.max(0, Math.min(100, v))) / 100) ** 2.2;

// Moodlets: little feelings with a cause, each pushing one emotion by `weight`. Two kinds:
//  - from a need (`when(needs, on)`): there while the need is low (or all are high), gone when it is not;
//  - from something that happened (`minutes`): added by an action, fading after that much game time.
// Emotions: happy, sad, cross, tired, uncomfortable. The strongest wins (moodOf).
export const MOODLETS = {
  hungry: { emotion: 'uncomfortable', weight: 1, icon: '🍽️', when: (n) => n.hunger < 25 && n.hunger >= 8 },
  starving: { emotion: 'cross', weight: 3, icon: '😫', when: (n) => n.hunger < 8 },
  sleepy: { emotion: 'tired', weight: 2, icon: '😴', when: (n) => n.energy < 20 },
  loo: { emotion: 'uncomfortable', weight: 2, icon: '🚽', when: (n) => n.bladder < 20 },
  stinky: { emotion: 'uncomfortable', weight: 1, icon: '🧦', when: (n) => n.hygiene < 20 },
  bored: { emotion: 'sad', weight: 1, icon: '🥱', when: (n) => n.fun < 20 },
  lonely: { emotion: 'sad', weight: 2, icon: '💭', when: (n) => n.social < 15 },
  // With a margin (on above 72, off below 65): at one line it switched on and off as a bar crossed it, and the mood
  // flickered between Happy and Fine (round 6). `on`: they have it now.
  great: { emotion: 'happy', weight: 1, icon: '🌟', when: (n, on) => NEED_IDS.every((id) => n[id] > (on ? 65 : 72)) },
  tasty: { emotion: 'happy', weight: 1, icon: '😋', minutes: 240 },
  rested: { emotion: 'happy', weight: 1, icon: '🛏️', minutes: 360 },
  fresh: { emotion: 'happy', weight: 1, icon: '🚿', minutes: 180 },
  danced: { emotion: 'happy', weight: 2, icon: '💃', minutes: 120 },
  goodChat: { emotion: 'happy', weight: 1, icon: '☎️', minutes: 180 },
  learned: { emotion: 'happy', weight: 1, icon: '💡', minutes: 120 },
  // Round 21: out and about (the rescue's box, the small things outside, helping someone).
  kind: { emotion: 'happy', weight: 2, icon: '💝', minutes: 240 },
  wished: { emotion: 'happy', weight: 1, icon: '⛲', minutes: 240 },
  wishTrue: { emotion: 'happy', weight: 3, icon: '🌠', minutes: 600 },
  hopped: { emotion: 'happy', weight: 1, icon: '🔢', minutes: 180 },
  streetFun: { emotion: 'happy', weight: 1, icon: '🎶', minutes: 180 },
  goodBook: { emotion: 'happy', weight: 1, icon: '📖', minutes: 240 },
  relief: { emotion: 'happy', weight: 1, icon: '😌', minutes: 45 },
  wokenUp: { emotion: 'cross', weight: 1, icon: '😤', minutes: 90 },
  // From being with someone (social.mjs).
  chatted: { emotion: 'happy', weight: 1, icon: '💬', minutes: 180 },
  laughed: { emotion: 'happy', weight: 1, icon: '😂', minutes: 120 },
  complimented: { emotion: 'happy', weight: 1, icon: '😊', minutes: 120 },
  hugged: { emotion: 'happy', weight: 2, icon: '🤗', minutes: 180 },
  smitten: { emotion: 'happy', weight: 2, icon: '💕', minutes: 240 },
  awkward: { emotion: 'uncomfortable', weight: 1, icon: '😬', minutes: 60 },
  teased: { emotion: 'cross', weight: 2, icon: '😤', minutes: 120 },
  // From work and money (work.mjs, round 8).
  promoted: { emotion: 'happy', weight: 2, icon: '🎉', minutes: 1440 },
  pizza: { emotion: 'happy', weight: 1, icon: '🍕', minutes: 240 },
  // Round 9: the office, the park, a date, moving in.
  cosy: { emotion: 'happy', weight: 1, icon: '☕', minutes: 120 },
  ducks: { emotion: 'happy', weight: 1, icon: '🦆', minutes: 180 },
  goodWork: { emotion: 'happy', weight: 1, icon: '⭐', minutes: 240 },
  date: { emotion: 'happy', weight: 2, icon: '🌹', minutes: 480 },
  movedIn: { emotion: 'happy', weight: 2, icon: '🏠', minutes: 1440 },
  // Round 10: at home in a flat made lovely (shop.mjs `beauty`); a new look from the chest of drawers.
  lovelyHome: { emotion: 'happy', weight: 1, icon: '🌸', minutes: 60 },
  newLook: { emotion: 'happy', weight: 1, icon: '👗', minutes: 360 },
  // Round 12: a baby (baby.mjs).
  newBaby: { emotion: 'happy', weight: 3, icon: '👶', minutes: 2880 },
  babyCare: { emotion: 'happy', weight: 1, icon: '🍼', minutes: 120 },
  justMarried: { emotion: 'happy', weight: 3, icon: '💍', minutes: 2880 },
  // Round 14: a party (at a friend's, or yours), and turning up at one nobody asked you to.
  party: { emotion: 'happy', weight: 2, icon: '🎉', minutes: 300 },
  gatecrasher: { emotion: 'happy', weight: 1, icon: '🙊', minutes: 240 },
  // Round 16: from a Sim's traits (traits.mjs). `trait`: only someone with the trait has it (`always`, while `when`
  // holds); the rest come after doing something they love (`after`).
  sunny: { emotion: 'happy', weight: 1, icon: '☀️', trait: true },
  grumbly: { emotion: 'cross', weight: 1, icon: '😒', trait: true, when: (n) => n.fun < 45 },
  yum: { emotion: 'happy', weight: 1, icon: '🤤', minutes: 180 },
  cosyNap: { emotion: 'happy', weight: 1, icon: '😪', minutes: 120 },
  pumped: { emotion: 'happy', weight: 1, icon: '💪', minutes: 180 },
  goodBook: { emotion: 'happy', weight: 1, icon: '📖', minutes: 180 },
  quietTime: { emotion: 'happy', weight: 1, icon: '🤫', minutes: 120 },
  spotless: { emotion: 'happy', weight: 1, icon: '✨', minutes: 180 },
  starry: { emotion: 'happy', weight: 1, icon: '🌠', minutes: 180 },
  oops: { emotion: 'uncomfortable', weight: 1, icon: '🤭', minutes: 30 },
  // Round 16: likes (likes.mjs): two who love the same thing, a present, their favourite.
  kindred: { emotion: 'happy', weight: 2, icon: '💞', minutes: 240 },
  niceGift: { emotion: 'happy', weight: 1, icon: '🎁', minutes: 240 },
  favouriteGift: { emotion: 'happy', weight: 2, icon: '🥰', minutes: 480 },
  // Round 16, phase 2: a dream come true (goals.mjs), a wish come true (wants.mjs).
  dreamComeTrue: { emotion: 'happy', weight: 3, icon: '🏆', minutes: 2880 },
  wishCameTrue: { emotion: 'happy', weight: 1, icon: '✨', minutes: 120 },
  // Round 16, phase 3: things that happen (events.mjs).
  cake: { emotion: 'happy', weight: 1, icon: '🍰', minutes: 180 },
  crunchy: { emotion: 'happy', weight: 1, icon: '🍞', minutes: 60 },
  foundCoins: { emotion: 'happy', weight: 1, icon: '🪙', minutes: 120 },
  goodDeed: { emotion: 'happy', weight: 1, icon: '😇', minutes: 240 },
  sorted: { emotion: 'happy', weight: 1, icon: '👍', minutes: 90 },
  handy: { emotion: 'happy', weight: 2, icon: '🔧', minutes: 360 },
  soggy: { emotion: 'uncomfortable', weight: 1, icon: '🧦', minutes: 45 },
  candlelit: { emotion: 'happy', weight: 1, icon: '🕯️', minutes: 180 },
  spooky: { emotion: 'happy', weight: 1, icon: '👻', minutes: 180 },
  brave: { emotion: 'happy', weight: 1, icon: '🦸', minutes: 240 },
  catCuddle: { emotion: 'happy', weight: 2, icon: '🐱', minutes: 240 },
  // Round 16, phase 5.4 (pets.mjs): playing with the pet, a cuddle with it, and a happy pet at home.
  petPlay: { emotion: 'happy', weight: 1, icon: '🧶', minutes: 180 },
  petCuddle: { emotion: 'happy', weight: 1, icon: '💕', minutes: 180 },
  happyPet: { emotion: 'happy', weight: 1, icon: '🐾', minutes: 90 },
  // Round 17: a walk with the dog; their favourite food; their favourite colour on (always, while they wear it).
  dogWalk: { emotion: 'happy', weight: 2, icon: '🦮', minutes: 240 },
  favouriteFood: { emotion: 'happy', weight: 2, icon: '😍', minutes: 300 },
  myColour: { emotion: 'happy', weight: 1, icon: '🎨', trait: true },
  music: { emotion: 'happy', weight: 1, icon: '🎶', minutes: 120 },
  invited: { emotion: 'happy', weight: 1, icon: '✉️', minutes: 600 },
  weddingGuest: { emotion: 'happy', weight: 2, icon: '💒', minutes: 600 },
  standingOvation: { emotion: 'happy', weight: 3, icon: '👏', minutes: 1440 },
  gaveItAGo: { emotion: 'happy', weight: 1, icon: '🎤', minutes: 360 },
  picnic: { emotion: 'happy', weight: 2, icon: '🧺', minutes: 300 },
  birdsong: { emotion: 'happy', weight: 1, icon: '🐦', minutes: 120 },
  helpedOut: { emotion: 'happy', weight: 2, icon: '🤝', minutes: 360 },
  juicyNews: { emotion: 'happy', weight: 1, icon: '🗞️', minutes: 120 },
  // Round 16, phase 4: good news about a friend (townlife.mjs, the notice board).
  gladForThem: { emotion: 'happy', weight: 1, icon: '🥰', minutes: 360 },
  // Round 16, phase 3.4: the weather's.
  snowman: { emotion: 'happy', weight: 2, icon: '⛄', minutes: 300 },
  splashy: { emotion: 'happy', weight: 1, icon: '💦', minutes: 120 },
  // Round 19: the season's own thing to do (actions.mjs `season`).
  planted: { emotion: 'happy', weight: 1, icon: '🌱', minutes: 180 },
  iceCream: { emotion: 'happy', weight: 1, icon: '🍦', minutes: 120 },
  leafy: { emotion: 'happy', weight: 1, icon: '🍂', minutes: 120 },
  crafty: { emotion: 'happy', weight: 1, icon: '❄️', minutes: 180 },
  singingInRain: { emotion: 'happy', weight: 2, icon: '☔', minutes: 180 },
  rainbow: { emotion: 'happy', weight: 2, icon: '🌈', minutes: 240 },
  brrr: { emotion: 'uncomfortable', weight: 1, icon: '🥶', minutes: 30 },
  iceCream: { emotion: 'happy', weight: 1, icon: '🍦', minutes: 120 },
  // Round 16, phase 6: the calendar's (calendar.mjs).
  blossom: { emotion: 'happy', weight: 1, icon: '🌸', minutes: 180 },
  leafPile: { emotion: 'happy', weight: 1, icon: '🍂', minutes: 180 },
  carols: { emotion: 'happy', weight: 2, icon: '🎶', minutes: 240 },
  birthday: { emotion: 'happy', weight: 3, icon: '🎂', minutes: 1440 },
  birthdayCake: { emotion: 'happy', weight: 2, icon: '🍰', minutes: 360 },
  freshBread: { emotion: 'happy', weight: 1, icon: '🥖', minutes: 240 },
  present: { emotion: 'happy', weight: 1, icon: '🎁', minutes: 360 },
  // Christmas mode (christmas.mjs).
  festive: { emotion: 'happy', weight: 1, icon: '🎄', minutes: 240 },
  xmasPresent: { emotion: 'happy', weight: 2, icon: '🎁', minutes: 360 },
  xmasParty: { emotion: 'happy', weight: 2, icon: '🎅', minutes: 300 },
  xmasBonus: { emotion: 'happy', weight: 1, icon: '💰', minutes: 240 },
  christmasMorning: { emotion: 'happy', weight: 2, icon: '🎄', minutes: 480 },
  lieIn: { emotion: 'happy', weight: 1, icon: '😌', minutes: 180 },
  townEvent: { emotion: 'happy', weight: 2, icon: '🎡', minutes: 300 },
  rosette: { emotion: 'happy', weight: 2, icon: '🏅', minutes: 600 },
  market: { emotion: 'happy', weight: 1, icon: '🧺', minutes: 180 }
};

export const EMOTIONS = {
  veryHappy: { icon: '😄', face: 'happy' },
  happy: { icon: '🙂', face: 'cheerful' },
  fine: { icon: '😌', face: 'neutral' },
  sad: { icon: '😢', face: 'sad' },
  cross: { icon: '😠', face: 'angry' },
  tired: { icon: '😴', face: 'sleepy' },
  uncomfortable: { icon: '😣', face: 'uncomfortable' }
};

// The Sim's emotion from their moodlets: the strongest bad feeling if it is at least as strong as the good ones,
// otherwise happy (very happy from 3), otherwise fine.
export function moodOf(active) {
  const sum = {};
  for (const id of active) {
    const m = MOODLETS[id];
    sum[m.emotion] = (sum[m.emotion] ?? 0) + m.weight;
  }
  const happy = sum.happy ?? 0;
  const [worst, w] = Object.entries(sum).filter(([e]) => e !== 'happy').sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  if (worst && w >= happy) return { emotion: worst, strength: w - happy };
  if (happy >= 3) return { emotion: 'veryHappy', strength: happy };
  if (happy >= 1) return { emotion: 'happy', strength: happy };
  return { emotion: 'fine', strength: 0 };
}
