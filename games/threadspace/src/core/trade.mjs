// Your trade (design/WHO-YOU-ARE.md): a low-level rating's job aboard the carrier, between sorties on the cutter. The
// trades are content, one file each in content/professions/ (index.json lists them, the first the default), checked by
// tools/check.mjs. Who you are is saved in the voyage (`voyage.career.you`: { trade, body, skin, seed }, src/core/
// voyage.mjs) and chosen on a fresh career (src/carrier/you.mjs, the card).
//
// A trade sets your line on the watch bill (`watches.json` `you`: part, muster, bunk, and your leading hand), where its
// party musters (`watches.json` `muster`), and where the player's career starts and picks up (`start`, `resume`). It is
// applied to the files as loaded (`applyTrade`), in place, from the originals kept the first time, so it can be applied
// again when the card changes it. The career's words may name it: `{start}` (the trade's own wake line), `{trade}`,
// `{part}`, `{muster}` (the muster room), `{bunk}` (your quarters) and `{leading}` (your leading hand).
//
// No three.js here: tools/check.mjs imports it.

export const TRADES = 'content/professions';

/** The trades: { index, list (in the card's order), byId, default }. `read(path)` reads a JSON file. */
export async function loadTrades(read, dir = TRADES) {
  const index = await read(`${dir}/index.json`);
  const list = await Promise.all(index.trades.map((id) => read(`${dir}/${id}.json`)));
  return { index, list, byId: new Map(list.map((t) => [t.id, t])), default: index.default ?? list[0]?.id };
}

/** The bodies you may be (assets/people/index.json): three women and three men. The first is the default. */
export const BODIES = ['Female_Adult_01', 'Female_Adult_05', 'Female_Adult_12', 'Male_Adult_01', 'Male_Adult_04', 'Male_Adult_08'];

/** Skin tones for the card, light to dark (sRGB): your body's own skin is tinted to one of these (wardrobe.mjs `tone`). */
export const SKINS = ['#f1d6c3', '#e5bf9f', '#d3a27e', '#bd855f', '#a06a46', '#835234', '#653d27', '#472b1d'];

/** Who you are when nothing says: the default trade, the first body, its own skin. */
export const defaultYou = (T) => ({ trade: T?.default ?? 'dc', body: BODIES[0], skin: null, seed: 1 });

/** Who you are, from a saved `you` (or none): anything missing or no longer known is the default. */
export function youOf(saved, T) {
  const d = defaultYou(T), y = { ...d, ...(saved ?? {}) };
  if (T && !T.byId.has(y.trade)) y.trade = d.trade;
  if (!BODIES.includes(y.body)) y.body = d.body;
  if (y.skin != null && !/^#[0-9a-f]{6}$/i.test(y.skin)) y.skin = null;
  return y;
}

/** The plan of a drum's berths room (sets/drum-sets.mjs `drumQuarters` builds it from this): three racks three high,
 *  two on the back wall and one along the port wall, each with the spot in front of its bottom berth (`berth`), and the
 *  lockers down the starboard wall, each with the spot you open it from (`use`). All in the room's own frame. */
export function quartersPlan(c) {
  const fore = c.row !== 'aft', [z1, z2] = c.z, x1 = c.x[0], x2 = c.x[1], D = z2 - z1;
  const Z = (v) => (fore ? z1 + v : z2 - v), R = (ry) => (fore ? ry : Math.PI - ry);
  const racks = [
    { k: 0, x: -2.2, z: Z(0.5), ry: R(0), berth: [-2.2, Z(1.3)] },
    { k: 1, x: 2.2, z: Z(0.5), ry: R(0), berth: [2.2, Z(1.3)] },
    { k: 2, x: x1 + 0.5, z: Z(3.6), ry: R(Math.PI / 2), berth: [x1 + 1.3, Z(3.6)] } // along the port wall, facing in
  ];
  const lockers = [];
  for (let v = 1.6, k = 0; v < D - 1.4; v += 0.66, k++) lockers.push({ k, x: x2 - 0.3, z: Z(v), ry: R(-Math.PI / 2), use: [x2 - 0.95, Z(v)] });
  return { fore, Z, R, D, x1, x2, racks, lockers };
}

/** Your rack and locker in berths room `c`, from your bunk's spot `at`: the rack whose bottom berth is nearest (null if
 *  none is within 0.4 m), and the locker nearest that rack. */
export function berthOf(c, at) {
  const P = quartersPlan(c), d = (p) => Math.hypot(p[0] - at[0], p[1] - at[1]);
  const rack = P.racks.reduce((a, r) => (d(r.berth) < d(a.berth) ? r : a));
  if (d(rack.berth) > 0.4) return null;
  const locker = P.lockers.reduce((a, l) => (Math.hypot(l.x - rack.x, l.z - rack.z) < Math.hypot(a.x - rack.x, a.z - rack.z) ? l : a));
  return { plan: P, rack, locker };
}

const lcFirst = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s);

/** `text` with the trade's words put in (`words`, below). Placeholders it does not know (`{time}`) are left. */
export const fillTrade = (text, w) => (typeof text === 'string' ? text.replace(/\{(start|trade|part|muster|bunk|leading)\}/g, (m, k) => w[k] ?? m) : text);

/** The words the career may use for trade `t` (`roomName(id)` a room's name; `people` a Map by id). */
export function tradeWords(t, roomName, people) {
  return { start: t.start, trade: lcFirst(t.title), part: lcFirst(t.part), muster: lcFirst(roomName(t.muster.room) ?? t.muster.room), bunk: roomName(t.bunk.room) ?? t.bunk.room, leading: people?.get(t.leading)?.name ?? t.leading };
}

/** Every string in `o` (a step, deep) with the trade's words put in. */
const fillDeep = (o, w) => (typeof o === 'string' ? fillTrade(o, w) : Array.isArray(o) ? o.map((x) => fillDeep(x, w)) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fillDeep(v, w)])) : o);

const ORIG = new WeakMap();

/** Applies trade `t` to the player's career `K` (if it is one: it has `ships`; a ship's own career is left as it is)
 *  and the ship's routine `W` (if any), in place. `roomName(id)`, `people` (a Map by id of everyone: the trade's
 *  leading hand among them). Applying another trade later starts again from the files as they were loaded. */
export function applyTrade(K, W, t, { roomName = () => null, people = new Map(), ship = 'carrier' } = {}) {
  const w = tradeWords(t, roomName, people);
  if (K?.ships && K.start) {
    let o = ORIG.get(K);
    if (!o) ORIG.set(K, (o = JSON.parse(JSON.stringify({ start: K.start, resume: K.resume?.[ship] ?? null, steps: K.steps }))));
    // The trade's rack is aboard the ship the career starts on (the carrier): only there do the start and the resume
    // move to it. Every ship's page reads the words.
    K.start.say = fillTrade(o.start.say, w);
    if (o.start.ship === ship) {
      Object.assign(K.start, { room: t.bunk.room, at: t.wake.at, yaw: t.wake.yaw ?? 0 });
      delete K.start.seg;
      if (o.resume) K.resume[ship] = { ...o.resume, room: t.bunk.room, at: t.wake.at, yaw: t.wake.yaw ?? 0, say: fillTrade(o.resume.say, w) };
    }
    o.steps.forEach((st, i) => (K.steps[i] = fillDeep(st, w)));
    K.trade = t.id;
  }
  if (W?.you) {
    let o = ORIG.get(W);
    if (!o) ORIG.set(W, (o = JSON.parse(JSON.stringify({ you: W.you, muster: W.muster }))));
    const M = t.muster;
    // The objects stay the same (the routine holds them); what is in them is the trade's.
    for (const k of Object.keys(W.you)) delete W.you[k];
    Object.assign(W.you, { ...o.you, part: t.part, muster: M.room, at: M.at, bunk: { room: t.bunk.room, at: t.bunk.at }, trade: t.id });
    const lead = people.get(t.leading);
    if (lead) W.you.leading = lead;
    Object.assign(W.muster, { ...o.muster, line: M.line, face: M.face, leader: M.leader, out: M.out });
  }
  return w;
}

/** Every leading hand the trades name (for loading their people's files with the rest). */
export const leadingHands = (T) => [...new Set(T.list.map((t) => t.leading))];
