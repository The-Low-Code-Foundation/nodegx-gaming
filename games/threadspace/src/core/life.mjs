// The rooms brought to life (design/ROOMS.md), as data: content/rooms/<id>.json, listed in content/rooms/index.json.
// Each room has a job for the ship, a day of periods by the ship's clock, a keeper (someone with a reason to be there),
// tasks (a use for you) and events (what it does when the ship is in trouble). This file reads them and answers the
// questions both the game (src/carrier/life.mjs) and tools/check.mjs ask: which period is in force at a time, what
// is on the menu, what a line says with its words put in. No three.js, no DOM.
//
// `read(path)` is how to read a JSON file (src/core/ship.mjs `fetchJson` in the browser, `readFileSync` in node).

export const ROOMS = 'content/rooms';

/** The props each kind of room can show (src/carrier/sets/life-props.mjs builds them; a period's `show` names them). */
export const PROPS = {
  galley: ['hobs', 'steam', 'oven', 'veg', 'dough', 'washing', 'sandwiches'],
  mess: ['food', 'urn', 'trays', 'soup', 'sandwiches', 'dirty', 'menu']
};

/** What a room may react to, most pressing first: the first that is on (and that the room has an entry for) wins. */
export const EVENTS = ['stations', 'fire-here', 'breach-here', 'fire', 'breach', 'stand-down'];

/** The words a line may have filled in: `menu` (the period's meal), `where` (in a task's `lacks`: where the thing is). */
export const WORDS = ['menu', 'where'];

const DAY = 86400;

/** "hh:mm" as seconds from midnight ("24:00" is the day's end). */
export const hm = (s) => {
  const [h, m] = String(s).split(':').map(Number);
  return h * 3600 + m * 60;
};

/** Whether `s` (seconds from midnight) is inside [a, b): a span past midnight when b is before a. */
export const inHours = (s, [a, b]) => (a <= b ? s >= a && s < b : s >= a || s < b);

/** The rooms brought to life on ship `ship`: a Map by room id, each file as it is. */
export async function loadRooms(read, ship, dir = ROOMS) {
  const index = await read(`${dir}/index.json`);
  const all = await Promise.all(index.rooms.map((id) => read(`${dir}/${id}.json`)));
  return new Map(all.filter((R) => (R.ship ?? 'carrier') === ship).map((R) => [R.id, R]));
}

/** The keepers the rooms name (content/people/ ids), to load with the ship's people. */
export const keepersOf = (rooms) => [...rooms.values()].map((R) => R.keeper?.who).filter(Boolean);

/** The day's period in force at ship time `t` (seconds from day 1 00:00), or null (the room is quiet then). */
export function periodAt(R, t) {
  const s = ((t % DAY) + DAY) % DAY;
  return R.day.find((p) => inHours(s, p.hours.map(hm))) ?? null;
}

/** A period by its id, of the day's or the event-only ones. */
export const periodOf = (R, id) => R.day.find((p) => p.id === id) ?? R.periods?.find((p) => p.id === id) ?? null;

/** The day number (0 from day 1) a day period started on, at ship time `t`: a period past midnight belongs to the day
 *  it began. */
export function dayOf(p, t) {
  const d = Math.floor(t / DAY), s = t - d * DAY;
  if (!p?.hours) return d;
  const [a, b] = p.hours.map(hm);
  return a > b && s < b ? d - 1 : d;
}

/** The meal `key` (a key of the galley's `menus`) on day `day`: one a day in turn. `rooms` all the rooms, for a mess's
 *  `meals` (the room whose menus it serves). */
export function menuOf(rooms, R, key, day) {
  const M = (R.meals ? rooms.get(R.meals) : R)?.menus?.[key];
  return M?.length ? M[((day % M.length) + M.length) % M.length] : '';
}

/** `text` with its {words} put in. */
export const fill = (text, words) => String(text ?? '').replace(/\{(\w+)\}/g, (all, k) => (k in words ? words[k] : all));

/** Every period of a room, the day's and the event-only ones. */
export const allPeriods = (R) => [...R.day, ...(R.periods ?? [])];

/** Every line a room says (for the glossary check): [where, text]. */
export function linesOf(R, at) {
  const out = [];
  for (const p of allPeriods(R)) for (const [i, s] of (p.say ?? []).entries()) out.push([`${at} ${p.id}.say[${i}]`, s]);
  for (const [id, t] of Object.entries(R.tasks ?? {})) for (const k of ['lacks', 'ask', 'done', 'says']) if (t[k]) out.push([`${at} tasks.${id}.${k}`, t[k]]);
  for (const [k, e] of Object.entries(R.events ?? {})) if (e.say) out.push([`${at} events.${k}.say`, e.say]);
  return out;
}

/** Which minutes of the day two day periods both claim: [[minute, a, b]] (the check reports the first). */
export function overlaps(R) {
  const out = [];
  for (let m = 0; m < 1440; m++) {
    const on = R.day.filter((p) => inHours(m * 60, p.hours.map(hm)));
    if (on.length > 1) out.push([m, on[0].id, on[1].id]);
  }
  return out;
}
