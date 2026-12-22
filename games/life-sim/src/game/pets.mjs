// Pets (round 16, phase 5.4): a cat or a dog, one a household. Data and the pet's own needs; the page draws it (round
// 18: our own models, built by tools/pets/build_pets.py into assets/animals/pet-<kind>.glb) and walks it round the home, and Life does the caring, as for a baby
// (baby.mjs): the pet's basket (`PET_BED`, shop.mjs `kindOf`) offers what can be done for it, each with `pet` (the
// pet's need points a game hour) and `petUntil` (stop once that need is full), and free will sees to a pet whose needs
// are low (life.mjs `score`). Nothing harms a pet: a need run low only makes it sulk (a bubble saying what it wants)
// until someone sees to it. It never grows old, runs away or gets ill.
// Adopted from the stray cat at the door (events.mjs `cat`, the "Keep it" choice), or by phone (`adoptPet`, the cat or
// the dog, for the shelter's fee). On in a game with skills (phase 5), and on a test URL with ?skills=1.
// Words: strings.mjs `pet.<kind>`, `pet.need.<id>`, `pet.wants.<id>`, `action.<offer id>`.
import { urge } from './needs.mjs';
import { PET_PRESENT } from './christmas.mjs';

//   model    the GLB (built by tools/pets/build_pets.py; facing +Z); `height` its height in the room, metres (a little
//            larger than life, to be seen from the game's camera); `speed` its walk, m/s; `pace` how far its Walk clip
//            goes in a second at normal speed (the clip is sped up to match `speed`, so the paws don't slide)
//   names    the names the card suggests (any name can be typed)
//   coats    the colours of each part (the model's materials: coat, belly, stripe, ear, nose), by coat; one is rolled
//            when the pet comes home (`Pet.coat`)
//   pastimes what it does by itself between wanders, with how often (clip names in the GLB)
// Round 18: the clips (the GLB's): Idle, Walk, Run, Sit, Lie, Sleep, Eat, Play, Stroked, LookUp, Stretch; the cat's
// Groom, Rub and TailFlick; the dog's Beg and Wag (the tail only, played over the rest while it is happy).
const EYES = { eye: 0x2a1a14, shine: 0xffffff, cheek: 0xf6a8a0 };
export const PETS = {
  cat: {
    icon: '🐱', model: 'assets/animals/pet-cat.glb', height: 0.42, speed: 0.4, pace: 0.22,
    names: ['Mimi', 'Tigger', 'Luna', 'Pepper', 'Socks', 'Misty', 'Biscuit', 'Smudge'],
    coats: {
      ginger: { coat: 0xe8913a, belly: 0xfce6c8, stripe: 0xc4661e, ear: 0xf4a9b4, nose: 0xee8f9c, ...EYES },
      black: { coat: 0x2c2b30, belly: 0x3a383e, stripe: 0x2c2b30, ear: 0xd88b98, nose: 0xd88b98, ...EYES, eye: 0x6a8a2a },
      tabby: { coat: 0x9c9aa0, belly: 0xf0eeea, stripe: 0x5c5a62, ear: 0xf4a9b4, nose: 0xee8f9c, ...EYES },
      white: { coat: 0xf6f3ee, belly: 0xffffff, stripe: 0xf6f3ee, ear: 0xf4a9b4, nose: 0xee8f9c, ...EYES, eye: 0x3a5a8a }
    },
    pastimes: [['Idle', 4], ['Sit', 2], ['Lie', 2], ['Groom', 2], ['Stretch', 1], ['TailFlick', 1]]
  },
  dog: {
    icon: '🐶', model: 'assets/animals/pet-dog.glb', height: 0.5, speed: 0.6, pace: 0.28,
    names: ['Rex', 'Buddy', 'Bella', 'Scout', 'Toffee', 'Max', 'Pickle', 'Daisy'],
    coats: {
      golden: { coat: 0xe0ae62, belly: 0xf8e2b8, stripe: 0xe0ae62, ear: 0xc98e45, nose: 0x2b2220, ...EYES },
      brown: { coat: 0x8a5634, belly: 0xc49470, stripe: 0x8a5634, ear: 0x6e4026, nose: 0x2b2220, ...EYES },
      blackWhite: { coat: 0x2c2b30, belly: 0xf6f4f0, stripe: 0xf6f4f0, ear: 0x2c2b30, nose: 0x1c1a1c, ...EYES },
      cream: { coat: 0xf2e4c8, belly: 0xfff6e8, stripe: 0xf2e4c8, ear: 0xe2c89c, nose: 0x3a2c26, ...EYES }
    },
    pastimes: [['Idle', 4], ['Sit', 3], ['Lie', 2], ['Stretch', 1], ['Beg', 1]]
  }
};
export const PET_KINDS = Object.keys(PETS);
// Each runs 0–100 (full) and falls by `decay` points a game hour: a meal twice a day, a game and a cuddle a day.
export const PET_NEEDS = [
  { id: 'hunger', icon: '🥣', decay: 6 },
  { id: 'play', icon: '🧶', decay: 5 },
  { id: 'love', icon: '💕', decay: 4 }
];
// Below this, the pet sulks (says what it wants).
const SULK = 25;
export const MAX_PETS = 1;
// Round 17: a walk in the park, a game hour of it: what it does for the dog (its need points), and for the walker
// (skill points, with skills on). The walker's `dogWalk` moodlet and the tally's 'walkDog' come on arriving.
export const WALK = { pet: { play: 45, love: 20 }, skill: { fitness: 0.8 } };
// The shelter's fee when adopting by phone (the stray cat is free).
export const ADOPT_FEE = 40;

// What can be done for the pet, at its basket; and the phone call to adopt one (the Sim's own, `self`).
export const PET_OFFERS = {
  petBed: [
    // Round 18: down at the pet's level (characters.mjs loads the two clips): a crouch to put the bowl down, kneeling
    // to play and to stroke. They used to stand and wave a hand (or stretch) over it.
    // `petClip`: what the pet does meanwhile (its GLB's clips; round 18).
    { id: 'feedPet', act: 'interact', clip: 'Crouch_Idle_Loop', petClip: 'Eat', minutes: 8, gives: { fun: 5 }, pet: { hunger: 700 }, petUntil: 'hunger', icon: '🥣' },
    { id: 'playPet', act: 'interact', clip: 'Kneel_Work', petClip: 'Play', minutes: 20, gives: { fun: 45, energy: -4 }, pet: { play: 300 }, petUntil: 'play', moodlet: 'petPlay', icon: '🧶' },
    { id: 'strokePet', act: 'interact', clip: 'Kneel_Work', petClip: 'Stroked', minutes: 10, gives: { social: 50, fun: 15 }, pet: { love: 600 }, petUntil: 'love', moodlet: 'petCuddle', icon: '💕' },
    // Round 17: the dog only (`petKind`): off to the park together, the dog at their heel (page.mjs `walkPet`).
    // Christmas mode (christmas.mjs PET_PRESENT): a present for the pet, a toy of its own to play with. Only then.
    { id: 'petPresent', act: 'interact', clip: 'Kneel_Work', petClip: 'Play', minutes: 10, cost: PET_PRESENT.price, gives: { fun: 40 }, pet: { play: 400, love: 300 }, moodlet: 'festive', christmas: true, free: false, icon: '🎁' },
    { id: 'walkDog', act: 'travel', travel: 'park', petKind: 'dog', minutes: 1, gives: {}, free: false, icon: '🦮' }
  ],
  // Round 21: adopting is at the animal rescue now (shopping.mjs); the phone's way is kept for the checks (`offered`).
  self: [{ id: 'adoptPet', offered: false, act: 'self', clip: 'mc_phone', hand: 'phone', minutes: 5, gives: {}, free: false, opens: 'pets', icon: '🐾' }]
};
export function addPets(OFFERS) {
  for (const [key, list] of Object.entries(PET_OFFERS)) OFFERS[key] = [...(OFFERS[key] ?? []), ...list.filter((o) => !(OFFERS[key] ?? []).some((x) => x.id === o.id))];
}

export class Pet {
  constructor({ kind = 'cat', name = '', needs = null, adopted = 0, coat = null } = {}, random = Math.random) {
    Object.assign(this, { kind, name, adopted });
    // Round 18: its colours (PETS `coats`). A save from before has none: the first coat.
    const coats = Object.keys(PETS[kind].coats);
    this.coat = coats.includes(coat) ? coat : needs ? coats[0] : coats[Math.floor(random() * coats.length)];
    this.needs = needs ?? { hunger: 80, play: 70, love: 75 };
    this.sulking = null; // the need it sulks for, or null
    this.bed = null; // its basket (page.mjs)
    this.cared = false; // someone is seeing to it this tick (Life `care`)
    this.events = []; // for the page to show once
  }
  get def() {
    return PETS[this.kind];
  }
  // `min` game minutes passed.
  tick(min) {
    for (const n of PET_NEEDS) this.needs[n.id] = Math.max(0, Math.min(100, this.needs[n.id] - (n.decay * min) / 60));
    this.cared = false;
    const low = PET_NEEDS.map((n) => n.id).filter((id) => this.needs[id] < SULK).sort((a, b) => this.needs[a] - this.needs[b])[0] ?? null;
    if (low && low !== this.sulking) this.events.push({ key: `pet.wants.${low}`, vars: { name: this.name } });
    this.sulking = low;
  }
  care(gives, min) {
    this.cared = true;
    for (const [id, rate] of Object.entries(gives)) this.needs[id] = Math.max(0, Math.min(100, this.needs[id] + (rate * min) / 60));
  }
  // How much `offer` would do for it, the way free will weighs a Sim's own needs.
  relief(offer) {
    let r = 0;
    for (const [id, rate] of Object.entries(offer.pet ?? {})) r += urge(this.needs[id]) - urge(Math.min(100, this.needs[id] + (rate * offer.minutes) / 60));
    return r;
  }
  get happy() {
    return PET_NEEDS.every((n) => this.needs[n.id] >= 60);
  }
  saved() {
    return { kind: this.kind, name: this.name, needs: { ...this.needs }, adopted: this.adopted, coat: this.coat };
  }
}
