// Christmas mode: from the first of December to Twelfth Night (6 January), by the clock of the computer the game runs
// on (not the game's own calendar), the town has a white Christmas. Data only; the page (page.mjs, "Christmas mode")
// makes it true:
//   - snow falling and on the ground every day, in the park, on the street and in the home's garden (weatherNow says
//     'snow'; dressing.mjs `weatherLook` with a `hole` over the home so none falls or lies indoors), and winter's look on
//     the grass and trees whatever the game's season (`seasonLook('winter')`);
//   - fairy lights along the street and a big tree in the park (`christmasStreet`, `christmasTown`);
//   - everyone out of doors in a padded coat, a knitted hat with a bobble and a scarf, and a Santa hat at a Christmas
//     party at home (winter.mjs, page.mjs `winterTick`);
//   - a Christmas tree with twinkling lights to buy (shop.mjs `xmasTree`, world.mjs `XMAS_TREE`; hang baubles on it or
//     look at the lights: actions.mjs `xmasTree`), and a big one for the garden (`GARDEN`, the Home Store's catalogue);
//   - a Christmas present for anyone (social.mjs `xmasGift`: the page asks which, from `PRESENTS`) or the pet
//     (pets.mjs `petPresent`, `PET_PRESENT`);
//   - a Christmas party at home: the usual party (town.mjs HOME_PARTY) with paper chains and baubles (dressing.mjs
//     `partyDecor(w, d, { christmas })`), Santa hats, and the `xmasParty` moodlet; from the phone too (actions.mjs);
//   - a Christmas bonus with a day's pay at work (`BONUS`), once a Christmas for each of the household;
//   - Christmas morning (`MORNING`): presents from the household and from friends, once a Christmas, the first game
//     morning on or after Christmas Eve by the computer's date.
// URL switch: `?christmas=1` (on whatever the date), `?christmas=0` (off whatever the date). Words: strings.mjs `xmas.…`.
// The save keeps `christmas` (page.mjs `xmasState`: the year, who had a bonus, the morning, the garden tree).

export const CHRISTMAS = { from: { month: 12, day: 1 }, to: { month: 1, day: 6 } };
// Is it Christmas now (a Date), or as the URL says?
export function christmasOn(now = new Date(), param = null) {
  if (param === '1') return true;
  if (param === '0') return false;
  const m = now.getMonth() + 1, d = now.getDate();
  return (m === CHRISTMAS.from.month && d >= CHRISTMAS.from.day) || (m === CHRISTMAS.to.month && d <= CHRISTMAS.to.day);
}
// Which Christmas (its December's year): what the save keeps, so each one comes once.
export const christmasYear = (now = new Date()) => (now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());
// From Christmas Eve on (Christmas morning's presents).
export const pastEve = (now = new Date()) => now.getMonth() === 0 || (now.getMonth() === 11 && now.getDate() >= 24);

// The presents (social.mjs `xmasGift` opens the list): its price in coins, how much it adds to the friendship, and the
// favourite (likes.mjs) it goes down best with: `like` 'food' (a hamper of it), 'colour' (a jumper in their colour) or
// 'activity' (a book, a game). A present they love adds `LOVED` more and a toast that says why.
export const PRESENTS = [
  { id: 'socks', icon: '🧦', price: 6, friendship: 4 },
  { id: 'hamper', icon: '🧺', price: 14, friendship: 7, like: 'food' },
  { id: 'mug', icon: '☕', price: 12, friendship: 6 },
  { id: 'jumper', icon: '🧶', price: 22, friendship: 9, like: 'colour' },
  { id: 'book', icon: '📚', price: 18, friendship: 8, like: 'activity' },
  { id: 'teddy', icon: '🧸', price: 25, friendship: 10 },
  { id: 'game', icon: '🎮', price: 45, friendship: 14, like: 'activity' }
];
export const LOVED = 6;
export const presentById = (id) => PRESENTS.find((p) => p.id === id) ?? null;
// The pet's present: a toy of its own (pets.mjs `PET_OFFERS` `petPresent`, at the basket, costs `price`).
export const PET_PRESENT = { price: 8, toy: { dog: 'bone', cat: 'mouse' } };

// The Christmas bonus: with the first day's pay at work in Christmas mode (life.mjs `payDay` calls the page's `onPay`), `days`
// days' pay at the job's level, at least `least` coins. Once a Christmas for each Sim (the save's `christmas.bonus`).
export const BONUS = { days: 2, least: 40 };
export const bonusFor = (dayPay) => Math.max(BONUS.least, Math.round(dayPay * BONUS.days));

// Christmas morning: from `at` o'clock, presents for each of the household from the others in it and from up to `most`
// friends (from `friends` friendship), `friendship` more with each, a moodlet, the life story.
export const MORNING = { at: 8, friends: 20, most: 3, friendship: 3 };

// The tree for the garden (the shop's lovely tab): not placed by hand; it stands outside the home's front, right of the
// patio (page.mjs `gardenTreeTick`), and there is one.
export const GARDEN = { price: 70 };

// Winter clothes' colours: the coat in their favourite colour when they have one (likes.mjs COLOUR_HEX), the rest by
// their name, so a Sim keeps the same coat, hat and scarf.
export const WOOL = [0xc8344a, 0x2f6fd0, 0x3f9b5a, 0x2a3340, 0xe8873a, 0x7a4fd1, 0x2a9d9a, 0xf2c94c, 0x8a5a3a, 0xe889b5, 0x5d6d7e, 0xf4f1ea];
export function woolFor(name, favourite = null) {
  let h = 7;
  for (const ch of name ?? '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pick = (k) => WOOL[(h >>> (k * 4)) % WOOL.length];
  const coat = favourite ?? pick(0);
  let hat = pick(1);
  if (hat === coat) hat = WOOL[(WOOL.indexOf(hat) + 3) % WOOL.length];
  let scarf = pick(2);
  if (scarf === hat) scarf = WOOL[(WOOL.indexOf(scarf) + 5) % WOOL.length];
  return { coat, hat, scarf, scarf2: scarf === 0xf4f1ea ? 0xc8344a : 0xfbfbf6 };
}
