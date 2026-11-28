// What the frigates' generators share (tools/heron.mjs, tools/shrike.mjs): the hull's loft as a test of "inside her",
// the envelope she has to fit (the carrier's frigate moorings, ships/carrier/mounts.json `moorings`: 80 m long, 16 m
// beam, 14 m high), the checks every small ship's generator runs (tools/cutter.mjs has the same ones written out), and
// writing her folder. A frigate is a layout folder like the cutter: the game runs her as the ship you are aboard
// (carrier.html?ship=<id>) and draws her moored beside the carrier.
//
// Frame: metres, x starboard, y up, -z the bow, as every ship here.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { loadLayout, splitLayout } from '../src/core/ship.mjs';
import { check } from './check.mjs';

export const here = (p) => new URL('../' + p, import.meta.url);
export const CHECK_ONLY = process.argv.includes('--check');
export const read = async (p) => JSON.parse(readFileSync(p));
export const r1 = (v) => Math.round(v * 10) / 10;
export const r3 = (v) => Math.round(v * 1000) / 1000;
/** The mooring she must fold into (tools/carrier-v2.mjs `FRIGATE`). */
export const MOORING = { L: 80, beam: 16, h: 14 };

export const loadShip = (id) => loadLayout(here(`ships/${id}`).pathname, read);

/** The loft's half-sizes and chamfer at `z`, `inset` metres in from the skin; null off her ends. */
export function sectionAt(hull, z, inset = 0.3) {
  const S = hull.main;
  if (z < S[0].z || z > S[S.length - 1].z) return null;
  let i = 0;
  while (S[i + 1].z < z) i++;
  const t = (z - S[i].z) / (S[i + 1].z - S[i].z || 1);
  const lerp = (k, d = 0) => (S[i][k] ?? d) + ((S[i + 1][k] ?? d) - (S[i][k] ?? d)) * t;
  const a = lerp('w') / 2 - inset, b = lerp('h') / 2 - inset;
  return { a, b, c: Math.min(a, b) * lerp('c', 0.32), y: lerp('y') };
}
export function inHull(hull, x, y, z, inset = 0.3) {
  const s = sectionAt(hull, z, inset);
  if (!s) return false;
  const px = Math.abs(x), py = Math.abs(y - s.y);
  return px <= s.a && py <= s.b && px + py <= s.a + s.b - s.c;
}

/** Doors from each walkable room onto the passage it touches (the middle of the wall they share), as the cutter's. */
export function doorsOnto(comps, passageIds, w = 1.2) {
  const doors = [];
  for (const pid of passageIds) {
    const p = comps.find((c) => c.id === pid);
    for (const r of comps.filter((c) => c.access === 'walk' && c.deck === p.deck && !passageIds.includes(c.id))) {
      const ox = Math.min(r.x[1], p.x[1]) - Math.max(r.x[0], p.x[0]), oz = Math.min(r.z[1], p.z[1]) - Math.max(r.z[0], p.z[0]);
      const touchX = Math.abs(r.x[0] - p.x[1]) < 0.01 || Math.abs(r.x[1] - p.x[0]) < 0.01; // side by side
      const touchZ = Math.abs(r.z[0] - p.z[1]) < 0.01 || Math.abs(r.z[1] - p.z[0]) < 0.01; // end on
      if (touchX && oz > w + 0.4) doors.push({ between: [pid, r.id], at: r1((Math.max(r.z[0], p.z[0]) + Math.min(r.z[1], p.z[1])) / 2), w });
      else if (touchZ && ox > w + 0.4) doors.push({ between: [pid, r.id], at: r1((Math.max(r.x[0], p.x[0]) + Math.min(r.x[1], p.x[1])) / 2), w });
    }
  }
  return doors;
}

/** Her outside with the radiators folded (and anything `extra` adds), as tools/cutter.mjs works it out. */
export function envelopeOf(L, extra = []) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const grow = (p) => p.forEach((v, i) => ((lo[i] = Math.min(lo[i], v)), (hi[i] = Math.max(hi[i], v))));
  for (const s of L.hull.main) grow([-s.w / 2, (s.y ?? 0) - s.h / 2, s.z]), grow([s.w / 2, (s.y ?? 0) + s.h / 2, s.z]);
  for (const t of L.thrusters.main) grow([t.at[0], t.at[1], t.at[2] + t.r * 1.8]);
  for (const m of L.mounts) {
    const k = m.scale ?? 1;
    if (m.kind === 'turret') grow([m.at[0], m.at[1] + m.up[1] * 6.6 * k, m.at[2] - 27.5 * k]), grow([m.at[0] - 4.5 * k, m.at[1], m.at[2] + 5.5 * k]), grow([m.at[0] + 4.5 * k, m.at[1], m.at[2]]);
    if (m.kind === 'pdc') grow(m.at.map((v, i) => v + m.up[i] * 3.9 * k)), grow([m.at[0], m.at[1], m.at[2] - 3.9 * k]);
    if (m.kind === 'radiator') grow([Math.sign(m.x[0]) * (Math.min(...m.x.map(Math.abs)) + 0.25), m.y, m.z[0]]);
  }
  for (const c of L.thrusters.rcs) grow(c.at.map((v, i) => v + Math.sign(v - L.com[i]) * 0.8 * L.thrusters.rcsScale * (i < 2 ? 1 : 0)));
  for (const p of extra) grow(p);
  return { about: 'Her outside with the radiators folded, the guns trained fore and aft and anything that runs in run in (a frigate\'s spin pods, her collar), in the ship\'s frame: `min` and `max` corners, and `size` [beam, height, length]. It has to fit a frigate mooring (ships/carrier/mounts.json `moorings`).', min: lo.map(r1), max: hi.map(r1), size: hi.map((v, i) => r1(v - lo[i])) };
}

/** The checks every small ship's generator runs. `floors`: deck id → floor y; `roomH` the default room height. */
export function checks(L, { floors, roomH = 3, skip = () => false }) {
  const problems = [];
  const comps = L.compartments;
  const [beam, height, length] = L.envelope.size;
  if (length > MOORING.L || beam > MOORING.beam || height > MOORING.h) problems.push(`envelope ${beam} × ${height} × ${length} m is over the mooring's ${MOORING.beam} × ${MOORING.h} × ${MOORING.L}`);
  const ids = new Set();
  for (const c of comps) { if (ids.has(c.id)) problems.push(`duplicate id ${c.id}`); ids.add(c.id); }
  const walkIds = new Set(comps.filter((c) => c.access === 'walk').map((c) => c.id));
  const yOf = (c) => c.y ?? [floors[c.deck], floors[c.deck] + (c.h ?? roomH)];
  for (let i = 0; i < comps.length; i++) for (let k = i + 1; k < comps.length; k++) {
    const a = comps[i], b = comps[k], o = (p, q) => Math.min(p[1], q[1]) - Math.max(p[0], q[0]);
    if (skip(a) || skip(b)) continue;
    if (o(a.x, b.x) > 0.01 && o(yOf(a), yOf(b)) > 0.01 && o(a.z, b.z) > 0.01) problems.push(`${a.id} overlaps ${b.id}`);
  }
  for (const c of comps) {
    if (skip(c)) continue;
    let out = false;
    for (const x of c.x) for (const y of yOf(c)) for (const z of c.z) if (!out && !inHull(L.hull, x, y, z)) (out = true), problems.push(`${c.id} pokes through the hull at (${x}, ${r1(y)}, ${z})`);
  }
  for (const d of L.doors) for (const r of d.between) if (!walkIds.has(r)) problems.push(`door to unknown room ${r}`);
  const roomAt = ([x, z], deck) => comps.find((c) => c.access === 'walk' && (deck == null || c.deck === deck) && x >= c.x[0] && x <= c.x[1] && z >= c.z[0] && z <= c.z[1]);
  const inRoom = (id, [x, z], pad = 0) => { const c = comps.find((q) => q.id === id); return !!c && (c.pod || (x >= c.x[0] - pad && x <= c.x[1] + pad && z >= c.z[0] - pad && z <= c.z[1] + pad)); };
  for (const c of comps.filter((c) => c.access === 'walk')) {
    if (!L.doors.some((d) => d.between.includes(c.id)) && !L.ladders.some((l) => roomAt(l.a.at, l.a.deck)?.id === c.id || roomAt(l.b.at, l.b.deck)?.id === c.id)) problems.push(`${c.id} has no door`);
    if (!c.float) problems.push(`${c.id} is not weightless`);
  }
  for (const l of L.ladders) for (const e of [l.a, l.b]) if (!roomAt(e.at, e.deck)) problems.push(`ladder ${l.id}: its foot on deck ${e.deck} is not in a room`);
  for (const t of L.weapons.turrets) if (!roomAt(t.from.at, t.from.deck)) problems.push(`${t.name}'s hatch is not in a room`);
  if (!roomAt(L.spawn.at, L.spawn.deck)) problems.push('spawn is not in a room');
  if (!inRoom(L.helm.room, L.helm.at)) problems.push(`the helm is not in ${L.helm.room}`);
  for (const [k, at] of Object.entries(L.couches ?? {})) if (!inRoom(L.helm.room, at)) problems.push(`the ${k}'s couch is not in ${L.helm.room}`);
  const D = L.dock;
  if (!inRoom(D.room, [D.at[0] - D.out[0] * 0.1, D.at[2] - D.out[2] * 0.1])) problems.push('the dock port is not in the airlock\'s wall');
  for (const s of L.stations) if (!inRoom(s.room, s.at)) problems.push(`station ${s.post ?? s.pose} is not in ${s.room}`);
  for (const m of L.mounts) if (m.kind === 'turret' && !(m.up[0] === 0 && m.up[2] === 0 && Math.abs(m.up[1]) === 1)) problems.push(`${m.id}: a turret must stand on top or underneath`);
  for (const m of L.mounts.filter((m) => m.at)) if (!inHull(L.hull, m.at[0] * 0.97, m.at[1] * 0.97, m.at[2], -0.3) || inHull(L.hull, m.at[0] * 1.12, m.at[1] * 1.12, m.at[2], 0)) problems.push(`mount ${m.id} is not on the hull's skin`);
  for (const c of L.thrusters.rcs) if (!inHull(L.hull, c.at[0] * 0.97, c.at[1] * 0.97, c.at[2], -0.3)) problems.push(`manoeuvring cluster at ${c.at} is off the hull`);
  const refs = [...(L.plant?.propellant?.tanks ?? []).map((t) => ['tank', t]), ['drone rack', L.integrity?.drones?.from], ...L.weapons.turrets.flatMap((t) => [['barbette', t.barbette], ['magazine', t.magazine]]), ...L.damage.switchboards.map((r) => ['switchboard', r])];
  for (const [what, id] of refs) if (id && !ids.has(id)) problems.push(`${what} names ${id}, which is not a room`);
  return problems;
}

/** What she can do, printed for the record. */
export function summary(L, Z0, Z1) {
  const M = L.mass, prop = L.plant.propellant.mass, [beam, height, length] = L.envelope.size;
  const Iy = (M * (L.hull.main.reduce((a, s) => Math.max(a, s.w), 0) ** 2 + (Z1 - Z0) ** 2)) / 12;
  const arms = L.thrusters.rcs.flatMap((c) => [Math.abs(c.at[2] - L.com[2]), Math.abs(c.at[0])]);
  const alpha = (L.thrusters.rcsForce * arms.reduce((a, r) => a + (r * r) / Math.max(...arms), 0)) / 2 / Iy;
  const F = L.thrusters.main.reduce((a, t) => a + t.force, 0);
  console.log(`${L.name}: ${Z1 - Z0} m hull, envelope ${beam} × ${height} × ${length} m (beam × height × length, folded), ${M / 1000} t (${prop / 1000} t reaction mass), centre of mass z ${L.com[2]}`);
  console.log(`Main drive ${F / 1e6} MN: ${r1(F / M)} m/s² loaded, ${r1(F / (M - prop))} dry; Δv ${Math.round(L.plant.propellant.isp * 9.81 * Math.log(M / (M - prop)) / 1000)} km/s`);
  console.log(`Manoeuvring: ${L.thrusters.rcs.length} clusters of ${L.thrusters.rcsForce / 1000} kN a nozzle; yaw about ${r3(alpha)} rad/s², a 180° turn in about ${r1(2 * Math.sqrt(Math.PI / alpha))} s`);
  const C = L.compartments;
  console.log(`${C.filter((c) => c.access === 'walk').length} walkable rooms, ${C.filter((c) => c.access === 'sealed').length} sealed, ${L.doors.length} doors, ${L.ladders.length} ladders; ${L.stations.length} crew posts`);
}

/** Writes her folder (index.json and the files it names) and runs tools/check.mjs over it. */
export async function writeShip(id, L, index, problems) {
  if (problems.length) { console.log(`\n${problems.length} problem${problems.length > 1 ? 's' : ''}:\n  ${problems.join('\n  ')}`); process.exitCode = 1; }
  else console.log('\nChecks: inside the mooring, no overlaps, everything inside the hull, every room has a door, every mount on the skin.');
  if (!CHECK_ONLY && !problems.length) {
    mkdirSync(here(`ships/${id}`), { recursive: true });
    const files = splitLayout(L, index);
    writeFileSync(here(`ships/${id}/index.json`), JSON.stringify(index, null, 1) + '\n');
    for (const [f, part] of Object.entries(files)) writeFileSync(here(`ships/${id}/${f}.json`), JSON.stringify(part, null, 1) + '\n');
    console.log(`Wrote ships/${id}/: index.json, ${Object.keys(files).map((f) => f + '.json').join(', ')}`);
  }
  try {
    const { problems: content } = await check({ ship: id });
    if (content.length) {
      console.log(`\ntools/check.mjs: ${content.length} problem${content.length > 1 ? 's' : ''}${CHECK_ONLY ? ' (in the layout on disk; this run wrote nothing)' : ''}:\n  ${content.join('\n  ')}`);
      process.exitCode = 1;
    } else console.log('tools/check.mjs: no problems.');
  } catch (e) {
    console.log(`tools/check.mjs could not run on ships/${id}: ${e.message}`);
  }
}

/** The index both frigates use: the cutter's files, plus `pods` for a ship that has them. */
export function indexFor(name, about, more = {}) {
  return {
    about: `The ${name}: a frigate. Her layout is split into the files named in \`layout\` (each holds the top-level entries listed), joined at load in this order (src/core/ship.mjs \`loadLayout\`). ${about} Do not edit them by hand.`,
    layout: {
      ship: ['about', 'name', 'class', 'version', 'length', 'mass', 'com', 'envelope', 'sections', 'hull', 'helm', 'couches', 'dock', 'spawn', 'thrusters', ...(more.ship ?? [])],
      decks: ['decks', 'compartments', 'doors', 'ladders'],
      mounts: ['mounts'],
      stations: ['stations', 'routes'],
      damage: ['damage'],
      weapons: ['weapons'],
      integrity: ['integrity'],
      plant: ['plant'],
      ...(more.files ?? {}),
    },
  };
}
