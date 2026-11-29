// Where the Kiln Compact's fleets lie, as plain data with no three.js (design/HOT-WORK.md), so the mission rules and
// tools/check.mjs can read them. src/carrier/kiln.mjs builds and flies them; a mission names one by `kiln` (its key
// here) and its `kiln` things name a ship of it by `unit`.

/** How many are aboard each kind: `wardens` (the ones who fight) and `hands` (cutters, riggers, cooks). */
export const KILN_CREW = {
  crucible: { wardens: 28, hands: 132 },
  cleaver: { wardens: 6, hands: 16 },
  spark: { wardens: 1, hands: 0 },
  clinker: { wardens: 0, hands: 2 }
};

const round = (a) => a.map((n) => Math.round(n));
const add = (p, d, k) => p.map((v, i) => v + d[i] * k);

/** The Hot Work layout, world metres with the carrier at the origin, nose −z: Hesper's Rock 42 km off at bearing 020
 *  to starboard; the Ember Wife moored to it, Cleaver A on picket 6 km toward us, Cleaver B at the hulk, two Sparks on
 *  patrol. `ships`: { kind, id, name, at, nose, state }. */
export const HOT_WORK = (() => {
  const rock = [Math.sin(0.35) * 42000, 0, -Math.cos(0.35) * 42000];
  const L = Math.hypot(...rock);
  const toUs = rock.map((v) => -v / L), away = toUs.map((v) => -v), side = [-away[2], 0, away[0]];
  return {
    rock: round(rock),
    jump: 100000,
    ships: [
      { kind: 'crucible', id: 'ember-wife', name: 'Ember Wife', at: round(add(rock, side, 180)), nose: round(away.map((v) => v * 1000)), state: 'moored' },
      { kind: 'cleaver', id: 'cleaver-a', name: 'Cleaver A', at: round(add(rock, toUs, 6000)), nose: round(toUs.map((v) => v * 1000)), state: 'picket' },
      { kind: 'cleaver', id: 'cleaver-b', name: 'Cleaver B', at: round(add(add(rock, side, -600), toUs, 400)), nose: round(side.map((v) => v * 1000)), state: 'cutting' },
      { kind: 'spark', id: 'spark-p1', name: 'Spark 1', at: round(add(rock, side, 8000)), state: 'patrol' },
      { kind: 'spark', id: 'spark-p2', name: 'Spark 2', at: round(add(rock, side, -8000)), state: 'patrol' }
    ]
  };
})();

/** The layouts a mission's `kiln` may name. */
export const KILN_LAYOUTS = { 'hot-work': HOT_WORK };
