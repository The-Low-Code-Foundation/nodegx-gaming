// Notes on the notice board (round 18, task 05). The household pins notes on the street's board (a party, looking for
// friends or love, something for sale, help offered, a message), and the town answers them: now and then one of the
// town's people who fits the note phones or knocks, with a card that says which note they read (an event, events.mjs's
// fields, shown by the page's `openEvent`). The town pins notes of its own too (a lost cat, a garage sale, a club, a
// party), and the household can answer one from the board. Data only; the page runs it (page.mjs `notesTick`,
// `openNews`, `pinNote`, `answerTownNote`) and draws the notes on the board (dressing.mjs `boardNotes`).
// Words: strings.mjs `note.<kind>` (its name), `note.<kind>.does`, `note.<kind>.<pick>.<id>` (a choice on the card),
// `note.<kind>.board` (how it reads on the board); `townNote.<id>`, `.board`, `.answer`, `.done`; the answers' cards
// are `event.<answer id>…` like any event's. In the words: {name} who pinned it, {who} the townsperson, {what} its pick.

// `days`: how long a note stays up. `most`: the household's notes up at once. `every`: how often the town looks at the
// board (game minutes), between `hours`. `town`: the town's own notes, how likely one is pinned a day, how many up at
// once, how long each stays up.
export const NOTE = { days: 3, most: 3, every: 60, hours: [9, 21], town: { perDay: 0.6, most: 3, days: 2 } };

// A note the household can pin:
//   icon, colour (the paper's on the board)
//   pick      choices on the pinning card, by name, each a list of ids (the first is chosen to start with)
//   chance    how likely a look brings an answer (× how keen the keenest who fits is: their traits, likes and bond)
//   answers   at most this many answers (0: nobody answers: a message, for others to read)
//   who       who may answer: from the town's people (never the household) who are not at work now. friendship: at
//             least, below: friendship under, single: not married to anyone, house: lives on the street, traits:
//             { trait: ×n }, likes: ×n for each like shared with whoever pinned it, getOn: × how well they'd get on
//   answer    the card an answer brings (an event: kind 'call' or 'knock', choices with outcomes). The page adds, to an
//             outcome: `coming` (a guest for the note's party), `sell` (one of the note's things sold to them)
//   cost      coins to pin it (the party's food and drink)
//   skills    true: only with skills on (things to sell come from skills.mjs EARNING)
export const NOTES = {
  party: {
    icon: '🎉', colour: 0xffd84a, pick: { day: ['today', 'tomorrow', 'after'], hour: [18, 19, 20] },
    chance: 0.45, answers: 5, cost: 40,
    who: { friendship: -20, traits: { chatty: 2, cheerful: 1.6, joker: 1.5, shy: 0.3, grumpy: 0.4 }, likes: 1.3, getOn: true },
    answer: {
      id: 'noteParty', icon: '🎉', kind: 'call',
      choices: [{ id: 'great', icon: '🥳', done: { friendship: 4, coming: true, count: 'noteAnswered' } }]
    }
  },
  friends: {
    icon: '👋', colour: 0x9fd8ff,
    chance: 0.3, answers: 2,
    who: { friendship: -20, below: 40, traits: { chatty: 2.5, cheerful: 1.5, shy: 0.4, grumpy: 0.5 }, likes: 1.6, getOn: true },
    answer: {
      id: 'noteFriends', icon: '👋', kind: 'call',
      choices: [
        { id: 'invite', icon: '🏠', when: (c) => c.place === 'home', done: { friendship: 10, invite: true, count: 'noteAnswered' } },
        { id: 'chat', icon: '💬', done: { friendship: 7, needs: { social: 30 }, moodlet: 'goodChat', count: 'noteAnswered' } },
        { id: 'later', icon: '⏰', done: { friendship: 2 } }
      ]
    }
  },
  love: {
    icon: '💌', colour: 0xffb3c8,
    chance: 0.22, answers: 1,
    when: (c) => !c.married,
    who: { friendship: -10, single: true, traits: { romantic: 3, cheerful: 1.2, shy: 0.5 }, likes: 1.5, getOn: true },
    answer: {
      id: 'noteLove', icon: '💌', kind: 'call',
      choices: [
        { id: 'date', icon: '🌹', done: { friendship: 4, romance: 8, date: true, count: 'noteAnswered' } },
        { id: 'chat', icon: '☕', done: { friendship: 6, romance: 3, needs: { social: 25 }, count: 'noteAnswered' } },
        { id: 'no', icon: '🙂', done: {} }
      ]
    }
  },
  sale: {
    icon: '🏷️', colour: 0xc8f0a8, pick: { what: ['paintings', 'veg', 'cake'] }, skills: true,
    chance: 0.35, answers: 2,
    who: { traits: { foodie: 2, neat: 1.2 }, likes: 1.2 },
    answer: {
      id: 'noteSale', icon: '🏷️', kind: 'knock',
      choices: [
        { id: 'sell', icon: '🪙', done: { friendship: 4, sell: true, count: 'noteAnswered' } },
        { id: 'keep', icon: '🙂', done: {} }
      ]
    }
  },
  help: {
    icon: '🤝', colour: 0xffc890, pick: { what: ['oddJobs', 'babysit', 'petSit'] },
    chance: 0.3, answers: 2,
    who: { house: true, traits: { lazy: 1.8, clumsy: 1.8, sporty: 0.7 }, likes: 1.2 },
    answer: {
      id: 'noteHelp', icon: '🤝', kind: 'call',
      choices: [
        { id: 'go', icon: '💪', done: { friendship: 8, money: 20, needs: { energy: -10 }, moodlet: 'helpedOut', points: 30, go: 'whoHouse', count: 'noteAnswered' } },
        { id: 'no', icon: '🙁', done: {} }
      ]
    }
  },
  message: {
    icon: '📌', colour: 0xffffff, pick: { what: ['thanks', 'hello', 'joke'] },
    answers: 0
  }
};
export const NOTE_KINDS = Object.keys(NOTES);
// When a party note's party is: the game minute (`pinned` the minute it was pinned).
export function partyAt(note, pinned = note.at) {
  const day = Math.floor(pinned / 1440) + ['today', 'tomorrow', 'after'].indexOf(note.pick.day);
  return day * 1440 + note.pick.hour * 60;
}

// The town's notes. `who` as above (the one who pinned it); `answer` the outcome of answering (events.mjs outcome
// fields: friendship is with who pinned it), plus `seek` (go and look in a place: the outcome comes on getting there),
// `bargain` (buy one of their old things, half price, into storage), `party` (their party tonight, and you're asked).
export const TOWN_NOTES = [
  {
    id: 'lostCat', icon: '🐈', colour: 0xfff2b0, weight: 1, who: { house: true },
    answer: { seek: 'park', friendship: 12, points: 40, moodlet: 'goodDeed', diary: true }
  },
  {
    id: 'garageSale', icon: '🏷️', colour: 0xd8f0ff, weight: 1, who: { house: true, traits: { neat: 1.5, messy: 1.5 } },
    answer: { go: 'whoHouse', friendship: 5, bargain: true }
  },
  {
    id: 'club', icon: '🏃', colour: 0xd8ffd0, weight: 1, pick: ['running', 'book', 'choir'], who: { traits: { sporty: 2, bookworm: 2, chatty: 1.3 } },
    answer: { go: 'park', friendship: 8, needs: { social: 30, fun: 20 }, moodlet: 'goodChat' }
  },
  {
    id: 'party', icon: '🎈', colour: 0xffd0f0, weight: 0.7, hours: [9, 17], who: { house: true, traits: { chatty: 2, cheerful: 1.5, shy: 0.3 } },
    answer: { party: true, friendship: 4 }
  }
];
export const townNoteById = (id) => TOWN_NOTES.find((n) => n.id === id) ?? null;

// How keen someone is to answer a note (0: they won't). `p` is the page's view of them (events.mjs `who` people:
// friendship, romance, traits, free, house), `married` and `likes` theirs, `you` whoever pinned it, `getOn` townlife.mjs's.
export function keenness(who, p, you, getOn) {
  if (!p.free) return 0;
  if (who.friendship != null && p.friendship < who.friendship) return 0;
  if (who.below != null && p.friendship >= who.below) return 0;
  if (who.single && p.married) return 0;
  if (who.house && !p.house) return 0;
  let k = 1;
  for (const t of p.traits ?? []) k *= who.traits?.[t] ?? 1;
  if (who.likes && p.likes && you.likes) for (const key of ['food', 'colour', 'activity']) if (p.likes[key] && p.likes[key] === you.likes[key]) k *= who.likes;
  if (who.getOn) k *= getOn(p, you);
  return k;
}
// Who answers (or null): the keener the likelier, and how likely anyone does at all is `chance` × the keenest one's
// keenness (at most 1.5 times).
export function pickAnswer(kind, people, you, getOn, random) {
  const def = NOTES[kind];
  const ranked = people.map((p) => [p, keenness(def.who, p, you, getOn)]).filter(([, k]) => k > 0);
  if (!ranked.length) return null;
  const top = Math.max(...ranked.map(([, k]) => k));
  if (random() >= def.chance * Math.min(1.5, top)) return null;
  let r = random() * ranked.reduce((s, [, k]) => s + k, 0);
  for (const [p, k] of ranked) if ((r -= k) <= 0) return p;
  return ranked.at(-1)[0];
}
// A town note to pin today (or null), with who pins it: by `weight`, someone who fits its `who`.
export function pickTownNote(people, hour, up, random) {
  const options = TOWN_NOTES.filter((n) => !up.includes(n.id) && (!n.hours || (hour >= n.hours[0] && hour < n.hours[1])));
  let r = random() * options.reduce((s, n) => s + n.weight, 0);
  for (const n of options) {
    if ((r -= n.weight) > 0) continue;
    const fits = people.filter((p) => !n.who.house || p.house);
    if (!fits.length) return null;
    const w = fits.map((p) => (p.traits ?? []).reduce((k, t) => k * (n.who.traits?.[t] ?? 1), 1));
    let q = random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < fits.length; i++) if ((q -= w[i]) <= 0) return { note: n, who: fits[i], pick: n.pick ? n.pick[Math.floor(random() * n.pick.length)] : null };
    return { note: n, who: fits.at(-1), pick: n.pick ? n.pick[0] : null };
  }
  return null;
}
