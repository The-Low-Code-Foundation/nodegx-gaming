// The crew as Sims, headless (design/COMMAND.md phase 6): runs src/core/crew/sim.mjs for four ship days from a fresh
// crew and prints the whole crew's needs each day, what the ship is short of, each department and a few named people.
// For balancing the needs (needs.mjs), the offers (offers.mjs) and the rooms you buy.
//
//   node tools/crew-sim.mjs                     the ship as she is
//   node tools/crew-sim.mjs meditation bar      the same, those rooms bought on day 1 (content/rooms/bought/ kinds)
import { readFileSync } from 'node:fs';
import { loadLayout } from '../src/core/ship.mjs';
import { CrewSim } from '../src/core/crew/sim.mjs';
import { loadKinds } from '../src/core/crew/bought.mjs';
const read = async (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url)));
const L = await loadLayout('ships/carrier', read);
const W = await read('ships/carrier/watches.json');
const D = await read('content/crew/index.json');
const kinds = await loadKinds(read);
const sim = new CrewSim(D, { W, L, kinds });
const buy = process.argv.slice(2);
let t = 86400 + 13 * 3600;
sim.step(t);
const show = (lbl) => {
  const a = sim.needsAll();
  console.log(lbl, Object.entries(a).map(([k, v]) => k + ' ' + v.toFixed(0)).join(' '), '| short:', sim.shortages().map((s) => `${s.offer} ${(s.share * 100).toFixed(0)}%`).join(', '));
};
for (let d = 0; d < 4; d++) {
  if (d === 1) for (const k of buy) console.log('buy', k, sim.buy(k, sim.spares()[0].id));
  for (let h = 0; h < 24; h += 6) { t += 6 * 3600; sim.step(t); }
  show('day ' + d);
}
for (const d of Object.keys(D.departments)) { const x = sim.dept(d); console.log(d, x.n, '/', x.complement, 'tired', x.tired.toFixed(0), 'happy', x.happy.toFixed(0), 'trained', x.trained.toFixed(0)); }
for (const id of ['captain', 'pilot-red-2', 'eow-blue', 'pti', 'toma']) { const p = sim.person(id); console.log(id, p.mood, p.happy.toFixed(0), p.doing, p.where, p.moodlets.map((m) => m.id).join(','), Object.entries(p.needs).map(([k, v]) => k[0] + v.toFixed(0)).join(' ')); }
console.log('aboard', sim.aboard);
