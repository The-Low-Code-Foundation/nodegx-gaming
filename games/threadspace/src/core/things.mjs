// The things you own and carry (design/WHO-YOU-ARE.md, task 4): a general inventory beside damage control's kit
// (carrier/damage.mjs `dc.carry`, which stays as it is). What there is is content (content/things.json); where each of
// yours is, is the voyage's (src/core/voyage.mjs, `voyage.things`), so it goes with you across the change of ship and
// survives a reload:
//
//   on       the duty suit's pockets and the thigh pouch: what you carry (`slots.on`)
//   locker   your locker in your quarters, aboard the carrier (`slots.locker`)
//   shelf    the shelf in your rack, where a thing that stands (`shelf: true`) can be put out (`slots.shelf`)
//   cutter   your stowage at your bunk in the cutter's crew space (`slots.cutter`)
//
// Weightless, nothing is dropped loose: a thing is carried, stowed, or put on a shelf. Who you are picks your personal
// things (`fresh`): `personal` of the `pool`, by your career's seed, so yours stay yours; the first `onYou` of them are
// in your pockets when you wake, the rest and your trade's things in your locker. The photo and the postcard (`door`)
// are taped inside the locker door, not carried.
//
// No three.js here.

const KEY = 'threadspace.voyage';
export const PLACES = ['on', 'locker', 'shelf', 'cutter'];
export const PLACE_NAMES = { on: 'On you', locker: 'Your locker', shelf: 'Your shelf', cutter: 'Your stowage' };

/** A small seeded random (the same as src/util.mjs `mulberry`, without three.js). */
function mulberry(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Your things as a new hand: `TH` content/things.json, `trade` your trade's file, `seed` your career's. */
export function freshThings(TH, trade, seed = 1) {
  const r = mulberry(seed * 7919 + 13), pool = [...TH.pool];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const mine = pool.slice(0, TH.personal);
  return { seed, trade: trade.id, door: [...TH.door], on: [...mine.slice(0, TH.onYou), ...(trade.kit ?? [])], locker: [...mine.slice(TH.onYou), ...(trade.items ?? [])], shelf: [], cutter: [] };
}

function readVoyage() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? null;
  } catch {
    return null;
  }
}

export class Things {
  /** `TH` content/things.json; `trade`, `seed`: who you are (src/core/trade.mjs `youOf`). Your things are the voyage's
   *  if it has them for this trade and seed; otherwise fresh (and saved only once something moves). `bus` hears
   *  `things` { id, from, to } on every move. */
  constructor(TH, trade, seed, { bus = null } = {}) {
    Object.assign(this, { TH, bus });
    this.set(trade, seed);
  }

  /** Who you are changed (the card, a fresh career): your things are that hand's. `fresh` starts them anew. */
  set(trade, seed, fresh = false) {
    const v = readVoyage()?.things;
    this.s = !fresh && v && v.trade === trade.id && v.seed === seed && PLACES.every((p) => Array.isArray(v[p])) ? v : freshThings(this.TH, trade, seed);
    if (fresh) this.save();
  }

  /** A thing's content (`name`, `blurb`, `kind`, `shelf`, `look`), or null. */
  thing(id) {
    return this.TH.things[id] ?? null;
  }

  /** What is in place `p` ('on', 'locker', 'shelf', 'cutter'), in order. */
  in(p) {
    return this.s[p] ?? [];
  }

  get door() {
    return this.s.door ?? [];
  }

  /** Where thing `id` is, or null. */
  where(id) {
    return PLACES.find((p) => this.s[p].includes(id)) ?? null;
  }

  free(p) {
    return this.TH.slots[p] - this.s[p].length;
  }

  /** Why `id` cannot go to `to`, or null. */
  cannot(id, to) {
    const from = this.where(id);
    if (!from) return 'You do not have that.';
    if (from === to) return null;
    if (to === 'shelf' && !this.thing(id)?.shelf) return `${this.thing(id).name} does not stand on a shelf.`;
    if (this.free(to) <= 0) return { on: 'Your pockets are full.', locker: 'Your locker is full.', shelf: 'Your shelf is full.', cutter: 'Your stowage is full.' }[to];
    return null;
  }

  /** Moves thing `id` to place `to`. Returns null, or why not. */
  move(id, to) {
    const why = this.cannot(id, to);
    if (why) return why;
    const from = this.where(id);
    if (from === to) return null;
    this.s[from] = this.s[from].filter((x) => x !== id);
    this.s[to] = [...this.s[to], id];
    this.save();
    this.bus?.emit('things', { id, from, to });
    return null;
  }

  save() {
    try {
      const v = readVoyage() ?? { v: 1, aboard: 'carrier', ships: {} };
      v.things = this.s;
      localStorage.setItem(KEY, JSON.stringify(v));
    } catch {
      // private windows: your things last as long as the page
    }
  }
}
