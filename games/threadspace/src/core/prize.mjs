// Boarding and prizes (design/COMMAND.md phase 9), as rules with no three.js and no DOM, so tools/check.mjs and the
// mission rules (src/core/missions.mjs) run them headless. The game's sides are src/carrier/docking.mjs (a cutter
// docking with a ship adrift, on the cutter's page), src/carrier/boarding.mjs (the fight inside her, on her own page)
// and the carrier's (missions.mjs, fleet.mjs: the cheap version of all of it on the space map, and where a claimed
// prize lies).
//
// A prize is a layout folder like any ship (tools/raider.mjs writes the raider's). Her layout's `prize` entry says what
// taking her means: `crew` (the prize crew a claim sends across, by the crew sim's departments), `salvage` (what
// scuttling her pays) and `seize` (the room whose helm you hold to take her). Her `stations` with `hostile: true` are
// her crew: the defenders.
//
// What happens, in order: a cutter docks with her (port to port, rigid: `dockPose`), her boarding party (the cutter's
// crew: `partyOf`) goes across and fights her crew (`CheapBoarding` when nobody is watching, boarding.mjs when you are
// in one of them), and once she is taken you claim her (a prize crew from the carrier's departments: `takeCrew`; she
// goes where she fits: `placeFor`) or scuttle her (her `salvage` paid, and she blows).
//
// The voyage keeps it across pages (`voyage.prize`, src/core/voyage.mjs `setPrize`): which ship, where (in the
// carrier's frame), her state, who of her crew is down and how hurt the party is.


/** The numbers. `gap`: metres between the two hulls' skins when docked (the collars' length: enough for the cutter's
 *  folded radiator to clear the raider's, which both lie 0.25 m proud of their skins at the same height). `reach`, `still`, `secs`:
 *  the cheap model's dock (fleet.mjs, missions.mjs): a cutter within `reach` m of her port, slower than `still` m/s
 *  against her, for `secs` s, is docked. `catch`: the real one's (docking.mjs): the ports within `catch.d` m, closing
 *  slower than `catch.v` m/s, her attitude within `catch.deg`° of the docked one, the two turning apart slower than
 *  `catch.spin`°/s; the clamps then pull her home over `clamp` s. */
export const PRIZE = {
  gap: 0.8,
  reach: 60, still: 1, secs: 20,
  catch: { d: 2.5, v: 0.6, deg: 10, spin: 1.5 },
  clamp: 4,
  // The cheap fight: each second each boarder still up hits one of her crew with `party` of a chance, each of hers
  // hits a boarder with `foes`; a boarder takes `partyHp` hits to go down, one of hers `foeHp`. Her crew are surprised,
  // in duty clothes against vac suits, and come at the airlock one room at a time: the boarders' odds are better.
  fight: { party: 0.15, foes: 0.04, partyHp: 3, foeHp: 2 }
};

/** The Shrike's breach (design/HOT-WORK.md D8): a frigate with a breaching collar (`L.collar`) puts her nose to a ship
 *  adrift and cuts in. On the map it is automatic: within `reach` m (her centre against the prize's, `big` for a
 *  carrier) and slower than `still` m/s against her for `secs` s, the claws bite and `party` marines go in, each
 *  `k` times a cutter crew's hit chance (vac suits, rifles, a drill), her crew's `kf` of theirs (cut into where they did
 *  not expect it). Flown by hand (src/carrier/ram.mjs), the speed she meets the hull at is the breach: under `ram.soft`
 *  m/s the collar seats cleanly, to `ram.hard` it seats with marines hurt in the shock (`ram.hurt` hits each), past
 *  `ram.wreck` the collar is torn off and both ships holed. */
export const BREACH = {
  reach: 120, big: 220, still: 4, secs: 8, party: 12, k: 1.4, kf: 1,
  ram: { soft: 2, hard: 6, wreck: 12, hurt: 1, catch: 14 }
};

/** What a boarding that took her leaves (the debrief, design/HOT-WORK.md D9): her hands surrender (`hands`), the wardens
 *  who went down and lived go to the brig, and of the hands so many sign on with you, fewer the harder the fight was.
 *  `fight` is CheapBoarding's state at the end, `hands` her hands still alive, `lost` those killed before (hits on
 *  where they live). Plain numbers: { boarders, down, hurt (0–1: the party's hits against what it could take), hard
 *  (0–1), word ('clean', 'hard' or 'bloody'), wardens (to the brig), killed (wardens dead), hands, joined, refused }. */
export function debriefOf(fight, hands = 0, lost = 0) {
  const F = PRIZE.fight, n = fight?.hits?.length ?? 0, foes = fight?.down?.length ?? 0;
  const hurt = n ? fight.hits.reduce((a, h) => a + Math.min(h, F.partyHp), 0) / (n * F.partyHp) : 0;
  const down = (fight?.hits ?? []).filter((h) => h >= F.partyHp).length;
  const dead = hands + lost > 0 ? lost / (hands + lost) : 0;
  const hard = Math.min(1, hurt * 0.5 + (n ? down / n : 0) * 1.5 + dead * 0.6);
  // Of her wardens down, the ones who live: about three in five (the rest were killed outright).
  const wardens = Math.round(foes * 0.6);
  const joined = Math.max(0, Math.round(hands * (0.6 - 0.5 * hard)));
  return { boarders: n, down, hurt: Math.round(hurt * 100) / 100, hard: Math.round(hard * 100) / 100, word: hard < 0.25 ? 'clean' : hard < 0.55 ? 'hard' : 'bloody', wardens, killed: foes - wardens, hands, joined, refused: hands - joined };
}

/** The cutter's frame in the prize's when the two are docked: her docking port (`Lc.dock`) on the prize's
 *  (`Lp.dock`), the two doors facing each other `gap` m apart at the skins, both the same way up. Returns { p: [x, y,
 *  z], yaw } (yaw about her y, radians), or null if either has no dock. Each dock's `out` lies in her deck's plane. */
export function dockPose(Lc, Lp, gap = PRIZE.gap) {
  const a = Lc?.dock, b = Lp?.dock;
  if (!a || !b) return null;
  // The yaw that turns the cutter's `out` onto the prize's `-out`.
  const yaw = Math.atan2(-a.out[0], -a.out[2]) - Math.atan2(b.out[0], b.out[2]);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const rot = ([x, y, z]) => [x * c + z * s, y, -x * s + z * c];
  // How far each door stands in from its skin, along its `out`.
  const inA = inFrom(a), inB = inFrom(b);
  const span = inA + gap + inB;
  const want = b.at.map((v, i) => v + b.out[i] * span); // where her door must be, in the prize's frame
  const ra = rot(a.at);
  return { p: want.map((v, i) => v - ra[i]), yaw };
}
/** The breacher `Lf` (a frigate with a `collar`: the Shrike) breaching ship `Lp` at her dock (design/HOT-WORK.md): the
 *  collar's mouth, run in, against her skin at her lock's outer door, pointing into her. { p, yaw }: the breacher's
 *  origin in `Lp`'s frame and her turn about y (as dockPose's). */
export function breachPose(Lf, Lp) {
  const c = Lf?.collar, b = Lp?.dock;
  if (!c || !b) return null;
  // A heading is atan2(x, z); turning by `yaw` about y adds `yaw` to it. The collar's `dir` onto her `-out`.
  const yaw = Math.atan2(-b.out[0], -b.out[2]) - Math.atan2(c.dir[0], c.dir[2]);
  const co = Math.cos(yaw), si = Math.sin(yaw);
  const rot = ([x, y, z]) => [x * co + z * si, y, -x * si + z * co];
  const mouth = c.at.map((v, i) => v + c.dir[i] * c.len); // her collar's mouth, run in
  const skin = b.at.map((v, i) => v + b.out[i] * (inFrom(b) + 0.2)); // a hand off her skin, at her door
  const rm = rot(mouth);
  return { p: skin.map((v, i) => v - rm[i]), yaw };
}

/** The Shrike's marines, `n` of them (design/HOT-WORK.md): a party that is not people in content/people/ (a frigate's
 *  hands are her posts). Placeholder names for the story pass. */
const MARINES = ['Sergeant Vey', 'Marine Ash', 'Marine Brand', 'Marine Cole', 'Marine Dace', 'Marine Eske', 'Marine Ford', 'Marine Gale', 'Marine Hale', 'Marine Irons', 'Marine Jory', 'Marine Kerr', 'Marine Lusk', 'Marine Marr'];
export const marinesOf = (n) => Array.from({ length: n }, (_, i) => ({ id: `marine-${i + 1}`, name: MARINES[i] ?? `Marine ${i + 1}`, post: i ? 'Marine' : 'Marine sergeant', dept: 'crew', body: 40 + i }));

/** How far dock `d`'s door stands in from her skin (`skin` is the coordinate of the skin on the axis `out` lies along). */
const inFrom = (d) => {
  const k = d.out.findIndex((v) => Math.abs(v) > 0.5);
  return k < 0 || d.skin == null ? 0.6 : Math.abs(d.skin - d.at[k]);
};

/** Whether layout `Lp`'s envelope fits inside size [beam, height, length] (a berth's ship's envelope, or a mooring's
 *  box), lying as she is built. */
export function fits(Lp, size) {
  const e = Lp?.envelope?.size;
  return !!e && e[0] <= size[0] + 1e-6 && e[1] <= size[1] + 1e-6 && e[2] <= size[2] + 1e-6;
}

/** Where a claimed prize `Lp` goes on host `H` (the carrier's layout): a free berth she fits (`free`: berth ids with
 *  nothing in them; `envelopes`: by ship id, the envelope sizes of the ships the berths are cut for), else a mooring she
 *  fits (`H.moorings`, not `taken`), else alongside on the map. { kind: 'berth' | 'mooring' | 'alongside', id }. */
export function placeFor(Lp, H, { free = [], envelopes = {}, taken = [] } = {}) {
  for (const b of H?.berths ?? []) {
    if (!free.includes(b.id)) continue;
    const size = envelopes[b.ship] ?? null;
    if (size && fits(Lp, size)) return { kind: 'berth', id: b.id };
  }
  for (const m of H?.moorings ?? []) {
    if (taken.includes(m.id)) continue;
    const size = [m.box.x[1] - m.box.x[0], m.box.y[1] - m.box.y[0], m.box.z[1] - m.box.z[0]];
    if (fits(Lp, size)) return { kind: 'mooring', id: m.id };
  }
  return { kind: 'alongside', id: null };
}

/** The boarding party: a ship's crew who stand a post and are named (`stations[].person`): the cutter's commander,
 *  gunner and engineer. [{ id, post, dept }]. */
export const partyOf = (Lc) => (Lc?.stations ?? []).filter((s) => s.person).map((s) => ({ id: s.person, post: s.post ?? 'Crew', dept: s.dept ?? 'crew' }));

/** Her crew, the defenders: her stations marked `hostile`. [{ i (the station's index), post, room, at }]. */
export const defendersOf = (Lp) => (Lp?.stations ?? []).map((s, i) => ({ i, post: s.post ?? 'Hand', room: s.room, at: s.at, hostile: !!s.hostile })).filter((s) => s.hostile);

/** The prize crew she needs, { dept: n }, and how many in all. */
export function crewFor(Lp) {
  const need = Lp?.prize?.crew ?? { crew: 2 };
  return { need, n: Object.values(need).reduce((a, b) => a + b, 0) };
}

/** Takes the prize crew `need` ({ dept: n }) out of the crew sim's counted crew (`sim.s.groups`, "<dept>|<section>"),
 *  each from the department's fullest section, and notes them away (`sim.s.away`, with `why`). All or nothing:
 *  { ok, took: [{ dept, section, n }], short: [dept…] }. */
export function takeCrew(sim, need, why = 'a prize crew') {
  const S = sim?.s;
  if (!S?.groups) return { ok: false, took: [], short: Object.keys(need) };
  const took = [], short = [];
  const plan = [];
  for (const [dept, n] of Object.entries(need)) {
    const groups = Object.entries(S.groups).filter(([k]) => k.startsWith(`${dept}|`)).sort((a, b) => b[1].n - a[1].n);
    let left = n;
    for (const [k, g] of groups) {
      const k2 = Math.min(left, Math.max(0, g.n - 1)); // never the last of a section
      if (k2 > 0) plan.push([k, g, k2]), (left -= k2);
      if (!left) break;
    }
    if (left) short.push(dept);
  }
  if (short.length) return { ok: false, took: [], short };
  for (const [k, g, n] of plan) {
    g.n -= n;
    took.push({ dept: k.split('|')[0], section: k.split('|')[1], n });
  }
  (S.away ??= []).push({ why, took });
  return { ok: true, took, short: [] };
}

/** The boarding fought cheaply (nobody of yours in it): `party` boarders against `foes` of her crew, on its own dice
 *  (`seed`). `state` is plain JSON (kept in the voyage, and handed to the real fight if you go into one of the party):
 *  { t, hits: [per boarder, hits taken], down: [per foe, hits taken], over: null | 'taken' | 'repelled' }. `k` scales
 *  the boarders' hit chance (their training). */
export class CheapBoarding {
  constructor({ party = 3, foes = 6, seed = 1, k = 1, kf = 1, state = null } = {}) {
    this.s = state ?? { t: 0, hits: new Array(party).fill(0), down: new Array(foes).fill(0), over: null, rs: seed | 0 };
    // The party's and her crew's odds against a cutter crew's: kept in the state when they are not 1, so a reload has them.
    if (!state && k !== 1) this.s.k = k;
    if (!state && kf !== 1) this.s.kf = kf;
    this.k = this.s.k ?? 1;
    this.kf = this.s.kf ?? 1;
  }

  /** Its own dice (mulberry32, as util.mjs's), the state kept in `s.rs` so a reload goes on where it left off. */
  rand() {
    const a = (this.s.rs = (this.s.rs + 0x6d2b79f5) | 0);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  get partyUp() {
    return this.s.hits.filter((h) => h < PRIZE.fight.partyHp).length;
  }

  get foesUp() {
    return this.s.down.filter((h) => h < PRIZE.fight.foeHp).length;
  }

  /** `dt` seconds of it (in whole seconds: a roll a second). Returns 'taken', 'repelled' or null. */
  step(dt) {
    const s = this.s, F = PRIZE.fight;
    if (s.over) return s.over;
    s.acc = (s.acc ?? 0) + dt;
    while (s.acc >= 1 && !s.over) {
      s.acc -= 1;
      s.t += 1;
      for (let i = 0; i < s.hits.length; i++) {
        if (s.hits[i] >= F.partyHp) continue;
        if (this.rand() >= F.party * this.k) continue;
        const up = s.down.map((h, j) => [h, j]).filter(([h]) => h < F.foeHp);
        if (up.length) s.down[up[0][1]]++;
      }
      for (let j = 0; j < s.down.length; j++) {
        if (s.down[j] >= F.foeHp) continue;
        if (this.rand() >= F.foes * this.kf) continue;
        const up = s.hits.map((h, i) => [h, i]).filter(([h]) => h < F.partyHp);
        if (up.length) s.hits[up[Math.floor(this.rand() * up.length)][1]]++;
      }
      if (!this.foesUp) s.over = 'taken';
      else if (!this.partyUp) s.over = 'repelled';
    }
    return s.over;
  }
}
