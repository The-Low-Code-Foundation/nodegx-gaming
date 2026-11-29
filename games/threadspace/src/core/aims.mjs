// Aim points: the parts of a ship a guided torpedo can be locked on, and what hits on them do (design D5, 28 November
// 2026: a Mattock locks the part under the pip and flies to it). Any ship's layout can declare them, as `aims`:
//
//   { disable: 2, points: [ { id, name, short, does, at: [x, y, z], r, hits, index?, sinks? }, … ] }
//
// `at` is in the ship's own frame (x starboard, y up, -z the bow), `r` metres: the pip finds a point within that of its
// line, and a warhead within twice that of it is a hit on it. `hits` is how many put it out. `does` says what it is,
// which the code that flies the ship reads (weapons/mattocks.mjs for the raider): `drive` (out: dead in space),
// `turret` (`index` which), `tubes`, `bridge`, `pdc`, `racks`, `hull` (her keel or spine). With `disable` parts out
// (a `hull` part not counted) she is disabled: a prize to board and keep. A part with `sinks` put out breaks her up.
// A frigate might be `drive` hits 1; a carrier's spine `hull` hits 6 with `sinks`.
//
// No three.js: plain numbers, so tools/check.mjs and the headless tools can use it. Vectors are [x, y, z] arrays.

/** The state of one ship's aim points: the spec and each point's hits. */
export class Aims {
  constructor(spec) {
    this.spec = spec;
    this.points = spec.points.map((p) => ({ ...p, got: 0, out: false }));
    this.by = Object.fromEntries(this.points.map((p) => [p.id, p]));
    this.log = [];
  }

  /** Whether a part that `does` that is out (any of them, or the one with `index`). */
  isOut(does, index = null) {
    return this.points.some((p) => p.does === does && p.out && (index === null || p.index === index));
  }

  /** How many parts are out (her keel or spine not counted). */
  get downCount() {
    return this.points.filter((p) => p.out && p.does !== 'hull').length;
  }

  /** Disabled: enough parts out that she strikes (a prize). */
  get disabled() {
    return this.downCount >= (this.spec.disable ?? 2);
  }

  /** Broken up: a part with `sinks` put out. */
  get sunk() {
    return this.points.some((p) => p.sinks && p.out);
  }

  /** `n` hits on part `id`. Returns { part, out (put out by these), was (already out) }. */
  hit(id, n = 1, t = 0) {
    const p = this.by[id];
    if (!p) return null;
    const was = p.out;
    p.got += n;
    if (!p.out && p.got >= (p.hits ?? 1)) p.out = true;
    this.log.push({ t, id, got: p.got, out: p.out });
    return { part: p, out: p.out && !was, was };
  }

  /** The part a warhead at `local` (her frame) is on: the nearest within twice its `r`, or null. */
  partAt(local) {
    let best = null, bd = Infinity;
    for (const p of this.points) {
      const d = dist(p.at, local) / (2 * (p.r ?? 3));
      if (d < 1 && d < bd) (best = p), (bd = d);
    }
    return best;
  }

  /** The part under a sight: `o` the eye and `d` the unit line of sight, both in her frame. The point whose angle off
   *  the line, less the angle its radius makes from there, is least; inside `pip` radians it is the one, and with none
   *  that near the nearest of all (so a lock always has a part). Returns { part, off } (off: radians off the line). */
  pick(o, d, pip = 0.05) {
    let best = null, bo = Infinity;
    for (const p of this.points) {
      const r = [p.at[0] - o[0], p.at[1] - o[1], p.at[2] - o[2]];
      const len = Math.hypot(...r) || 1;
      const cos = (r[0] * d[0] + r[1] * d[1] + r[2] * d[2]) / len;
      const off = Math.max(0, Math.acos(Math.max(-1, Math.min(1, cos))) - Math.atan((p.r ?? 3) / len));
      // Within the pip, the smaller part wins a tie (a turret on a hull you are also pointing at).
      const score = off < pip ? off - (p.does === 'hull' ? 0 : 1e-3) : off + 1;
      if (score < bo) (bo = score), (best = { part: p, off });
    }
    return best;
  }

  /** For a card: each part's state. */
  rows() {
    return this.points.map((p) => ({ id: p.id, short: p.short ?? p.id, name: p.name ?? p.id, got: p.got, hits: p.hits ?? 1, out: p.out }));
  }
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Checks an `aims` spec; returns a list of problems (tools/check.mjs). */
export function checkAims(spec, where = 'aims') {
  const out = [];
  if (!spec || !Array.isArray(spec.points) || !spec.points.length) return [`${where}: no points`];
  const ids = new Set();
  for (const p of spec.points) {
    if (!p.id) out.push(`${where}: a point with no id`);
    if (ids.has(p.id)) out.push(`${where}: ${p.id} twice`);
    ids.add(p.id);
    if (!Array.isArray(p.at) || p.at.length !== 3 || p.at.some((v) => !Number.isFinite(v))) out.push(`${where}.${p.id}: at is not [x, y, z]`);
    if (!(p.r > 0)) out.push(`${where}.${p.id}: r must be over 0`);
    if (!((p.hits ?? 1) >= 1)) out.push(`${where}.${p.id}: hits must be 1 or more`);
    if (!['drive', 'turret', 'tubes', 'bridge', 'pdc', 'racks', 'hull'].includes(p.does)) out.push(`${where}.${p.id}: does '${p.does}' is not a kind the code knows`);
  }
  return out;
}
