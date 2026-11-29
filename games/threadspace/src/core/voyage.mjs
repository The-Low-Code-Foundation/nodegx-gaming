// The voyage: what is kept when the scene changes from one ship to another (design/ROADMAP.md, "How two ships share
// one engine"). The engine runs the ship you are aboard (carrier.html?ship=<id>); going through an airlock into another
// ship loads the page again for her. What must survive that is here, in localStorage:
//
//   aboard   the ship you are in
//   ships    per carried ship, keyed "<host id>/<berth id>" (berths.mjs `berthKey`): { ship, out, rebuilt, hurt }.
//            `out: true` while she is away from her berth; no entry, or `out` unset, and she is on her cradle.
//            `rebuilt`: a wreck brought back to her cradle (collide.mjs). `hurt`: her damage, reaction mass and rounds
//            as she was last seen (carrier/upkeep.mjs), which the hangar crew work on while she is on her cradle.
//
//   prize    the ship adrift being boarded (design/COMMAND.md phase 9, src/core/prize.mjs; `setPrize`): { id (the
//            mission's thing), ship (her layout folder), name, p, q, w (her place [x, y, z] and attitude [x, y, z, w] in
//            the carrier's frame, and her tumble, rad/s about her own axes), by (the berth key of the cutter boarding
//            her), state ('adrift', 'docked', 'fight', 'taken', 'repelled'), fight (the boarding's state: who is down,
//            prize.mjs `CheapBoarding`), decide (null, 'claim', 'scuttle'), as the cutter's and the prize's pages left
//            her; the carrier's page reads it back into the mission (carrier/missions.mjs `fromPrize`) }.
//   prizes   the prizes claimed: [{ id, ship, name, place: { kind: 'berth' | 'mooring' | 'alongside', id } }].
//
// The career's own save (career.mjs) is still its own key; it joins this one when the career is rewritten for the
// cutter (ROADMAP phase 13).

const KEY = 'threadspace.voyage';

/** The voyage a new game starts with: aboard the carrier, both cutters in their berths. */
const fresh = () => ({ v: 1, aboard: 'carrier', ships: {} });

export function loadVoyage() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (v?.v === 1 && v.ships) return v;
  } catch {
    // an unreadable save is a new voyage
  }
  return fresh();
}

export function saveVoyage(v) {
  if (globalThis.__newGame) return; // "Start a new game" (main.mjs): nothing saves on the way out
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    // private windows: the voyage lasts as long as the page
  }
}

/** Notes where the carried ship `key` ("<host>/<berth>") is: `{ ship }` on her cradle, `{ ship, out: true }` away.
 *  Her `hurt` is kept unless `where` gives one. */
export function setShip(id, where) {
  const v = loadVoyage();
  const hurt = v.ships[id]?.hurt;
  v.ships[id] = hurt && !('hurt' in where) ? { ...where, hurt } : where;
  saveVoyage(v);
  return v;
}

/** A space walk's record for the carried ship `key` (carrier/eva.mjs, design/COMMAND.md phase 8): `things`, what the
 *  space map's crossing found adrift near her that only a walk takes ({ id, kind, name, value, p, v } against the host),
 *  and `hold`, the ids of those her crew stowed in her hold, which the host's page credits to the mission once she is
 *  home (carrier/missions.mjs `fromHolds`). `patch` is merged into it. */
export function setEva(key, patch) {
  const v = loadVoyage();
  v.eva ??= {};
  v.eva[key] = { things: [], hold: [], ...(v.eva[key] ?? {}), ...patch };
  saveVoyage(v);
  return v;
}

/** The prize being boarded (`prize` above): `patch` merged into it, or null to clear it. */
export function setPrize(patch) {
  const v = loadVoyage();
  v.prize = patch === null ? null : { ...(v.prize ?? {}), ...patch };
  saveVoyage(v);
  return v.prize;
}

/** Her damage, reaction mass and rounds (carrier/upkeep.mjs), for the next page that shows her. */
export function setHurt(id, hurt, more = {}) {
  const v = loadVoyage();
  v.ships[id] = { ...(v.ships[id] ?? {}), ...more, hurt };
  saveVoyage(v);
  return v;
}

/** The address of the page that runs ship `id`, with `params` ({ berth, host, at… }). Flags that are about how the
 *  page runs, not about where you are (`voice`, `crew`, `dc`, `post`, `hull`), are carried over from this page. */
export function pageFor(id, params = {}, from = location) {
  const q = new URLSearchParams();
  if (id !== 'carrier') q.set('ship', id);
  for (const [k, val] of Object.entries(params)) if (val !== null && val !== undefined) q.set(k, val);
  const here = new URLSearchParams(from.search);
  for (const k of ['voice', 'crew', 'dc', 'post', 'hull']) if (here.has(k) && !q.has(k)) q.set(k, here.get(k));
  return `${from.pathname}?${q}`;
}

const leaving = [];

/** `fn(voyage, id, params)` runs as this page goes aboard ship `id` (`goAboard`), to note in the voyage what this page
 *  had in hand: the carrier's fleet (carrier/fleet.mjs `save`), so her flights and cutters are where they were when you
 *  come back. */
export function onLeave(fn) {
  leaving.push(fn);
}

/** Goes aboard ship `id`: notes it, puts up the airlock's card (carrier.html `#c-lock`) with `line` on it while the
 *  lock cycles for `secs`, and loads her page, which keeps the card up until she is built (`arrived`). */
export function goAboard(id, params = {}, { line = 'Outer door shut. Cycling.', secs = 1.6, title = null } = {}) {
  const v = loadVoyage();
  v.aboard = id;
  for (const f of leaving) {
    try {
      f(v, id, params);
    } catch (e) {
      console.warn('onLeave', e); // a note that can't be written never keeps you aboard
    }
  }
  saveVoyage(v);
  const el = document.getElementById('c-lock');
  if (el) {
    el.hidden = false;
    el.classList.remove('out');
    const t = document.getElementById('c-lock-line');
    if (t) t.textContent = line;
    const h = el.querySelector('.c-lock-title');
    if (h && title) h.textContent = title; // not through an airlock (a crash's rescue)
  }
  setTimeout(() => (location.href = pageFor(id, params)), el ? secs * 1000 : 0);
}

/** The ship is built: the airlock's card comes down. */
export function arrived() {
  const el = document.getElementById('c-lock');
  if (!el || el.hidden) return;
  el.classList.add('out');
  setTimeout(() => (el.hidden = true), 600);
}
