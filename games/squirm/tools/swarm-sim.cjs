// Squirm balance harness: plays The Swarm (stage 3) headless, many times, with a bot, and prints how often it wins.
// No browser: a stub DOM, the game's own scripts loaded in order, stage 3 ticked at 30 fps of game time.
//
//   node tools/swarm-sim.cjs . rush 12                  # spam the war cry and clutches
//   node tools/swarm-sim.cjs . smart 12                 # feed with scents, dodge the bird, attack only when ahead
//   node tools/swarm-sim.cjs . steady 12                # clutches, a war cry once a minute after two minutes
//   node tools/swarm-sim.cjs . idle 8                   # do nothing
//   node tools/swarm-sim.cjs . rush 12 predator,hunter  # with other traits carried from stages 1 and 2
//   TRACE=1 node tools/swarm-sim.cjs . rush 1           # one game, a line every 20 s
//
//   PLAN=snail RIVAL=crawler node tools/swarm-sim.cjs . smart 30   # one body-plan matchup
//
// Measured after body plans (12 games each, smart bot; your plan v rival's: wins-losses-timeouts): crawler v crawler
// 6-5-1, v flatworm 7-2-3, v snail 2-5-5; flatworm v crawler 7-3-2, v flatworm 10-1-1, v snail 6-6-0; snail v crawler
// 1-7-4, v flatworm 5-3-4, v snail 4-1-7. Rush won 4, 2 and 3 of 12 as crawler, flatworm, snail. Noisy: the edge
// (S.EDGE) tilts a fight, it does not decide it.
//
// Measured when the Swarm was rebalanced: rush won 17 of 42 (it won 11 of 12, in about a minute, before), smart 21 of
// 42, idle 0 of 8. A game that runs past 15 minutes counts as a timeout.
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = process.argv[2], strategy = process.argv[3] || 'rush', runs = +(process.argv[4] || 10);
const traits = (process.argv[5] || 'omnivore,diplomat').split(',').filter(Boolean);

function makeCtx() {
  return new Proxy({}, { get(t, k) {
    if (k === 'measureText') return () => ({ width: 10 });
    if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop() {} });
    if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
    if (k === 'createPattern') return () => ({});
    if (k in t) return t[k];
    return () => {};
  }, set(t, k, v) { t[k] = v; return true; } });
}
function el(id) {
  const e = { id, style: {}, dataset: {}, children: [], hidden: false, textContent: '', innerHTML: '', classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, appendChild(c) { return c; }, remove() {}, focus() {}, querySelector() { return el('q'); }, querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 1100, height: 760 }; }, getContext() { return makeCtx(); }, setPointerCapture() {}, closest() { return null; },
    clientWidth: 284, clientHeight: 150, width: 0, height: 0, parentNode: null };
  e.parentNode = { classList: e.classList };
  return e;
}
const els = {};
const document = { getElementById: (id) => els[id] || (els[id] = el(id)), createElement: () => el('new'), addEventListener() {}, querySelector: () => el('q') };
const store = {};
const ctx = {
  document, console, Math, JSON, Date, Object, Array, Float32Array, Int32Array, Uint8Array, Uint8ClampedArray, Proxy, setTimeout: () => 0, clearTimeout() {},
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
  performance: { now: () => simNow * 1000 }, requestAnimationFrame: () => 0, addEventListener() {}, devicePixelRatio: 1
};
let simNow = 0;
ctx.window = ctx; vm.createContext(ctx);
for (const f of ['engine', 'gloss', 'connectome', 'core', 'creature', 'hud', 'play', 'notes', 'editor', 'stage1', 'stage2', 'stage3']) {
  const p = path.join(dir, 'src', f + '.js'); if (!fs.existsSync(p)) continue;
  vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: f });
}
const extra = process.argv.slice(6);
for (const f of extra) vm.runInContext(fs.readFileSync(path.join(dir, 'src', f), 'utf8'), ctx, { filename: f });
const S = ctx.SQ;
S.sfx.play = () => {}; S.W = 1100; S.H = 760;
let ended = null;
S.endStage = (o) => { ended = o; };

function jump() {
  S.newRun(); const G = S.game, g = G.genome;
  g.parts = ['jaws', 'eye', 'cilia', 'spines', 'legs', 'song'];
  g.parts.forEach((p) => S.addCell(g, S.PARTS[p].name, S.PARTS[p].cell));
  g.segs = 9; g.girth = 6; g.gen = 4; g.pattern = 'stripes'; g.name = S.speciesName(g);
  // body plans: PLAN=crawler|snail|flatworm for yours, RIVAL=… for theirs (default: one other than yours, at random)
  if (process.env.PLAN) S.setPlan(g, process.env.PLAN);
  G.eggs = 3; G.dna = 40; G.traits = traits.slice();
  G.species = process.env.RIVAL ? [{ status: 'wild', g: S.randomGenome({ stage: 2, plan: process.env.RIVAL, parts: 3, segs: 7, girth: 5 }) }] : null;
  G.stage = 3; S.stageNow = S.stage3; S.stage3.enter();
}

const res = [];
for (let r = 0; r < runs; r++) {
  ended = null; simNow = 0; jump();
  const st = S.stage3, dt = 1 / 30;
  let tt = 0, cries = 0;
  while (!ended && tt < 900) {
    simNow += dt; tt += dt;
    if (strategy === 'rush') { st.act('war'); if (S.game.dna >= 25) st.act('clutch'); }
    if (strategy === 'steady') { if (S.game.dna >= 25) st.act('clutch'); if (tt > 120 && Math.floor(tt) % 60 === 0 && Math.floor(tt - dt) % 60 !== 0) st.act('war'); }
    if (strategy === 'smart' && st.world) {
      const W = st.world(), mine = W.all.filter((c) => c.team === 1 && !c.dead), theirs = W.all.filter((c) => c.team === 2 && !c.dead);
      if (S.game.dna >= 25) st.act('clutch');
      if (Math.floor(tt / 7) !== Math.floor((tt - dt) / 7)) {
        let best = null, bn = -1;
        for (const p of W.patches) { if (p.x > 1900) continue; const n = W.food.filter((f) => Math.hypot(f.x - p.x, f.y - p.y) < p.r).length; if (n > bn) { bn = n; best = p; } }
        if (best) st.scent(best.x, best.y, false);
      }
      if (W.bird && !W.bird.warn && Math.floor(tt) !== Math.floor(tt - dt)) st.scent(W.bird.x + W.bird.vx * 0.6, W.bird.y + W.bird.vy * 0.6, true);
      const fed = mine.length ? mine.reduce((a, c) => a + c.energy, 0) / mine.length : 0;
      if (W.warCd <= 0 && mine.length >= 28 && mine.length >= theirs.length + 8 && fed >= 0.55) st.act('war');
    }
    st.update(dt); S.updateFx(dt); S.endFrame();
    if (process.env.TRACE && Math.floor(tt/20)!==Math.floor((tt-dt)/20)) { const W=st.world(); const e=(k)=>{const a=W.all.filter(c=>c.team===k&&!c.dead);return a.length?(a.reduce((x,c)=>x+c.energy,0)/a.length).toFixed(2):'-'}; console.log(Math.round(tt), 'pop', W.teams.map(x=>x.pop).join('/'), 'nest', W.teams.map(x=>Math.round(x.nest.hp)).join('/'), 'born', W.teams.map(x=>x.born).join('/'), 'kills', W.teams.map(x=>x.kills).join('/'), 'E', e(1), e(2), 'why', JSON.stringify(W.teams.map(x=>x.why||{})), 'bite', W.teams.map(x=>x.founder.parts.join('+')).join(' | ')); }
  }
  const pk = st.peek();
  res.push({ won: ended ? !ended.retry : null, t: Math.round(tt), pop: pk.pop, nest: pk.nest, why: JSON.stringify(pk.why) });
}
const wins = res.filter((x) => x.won === true), losses = res.filter((x) => x.won === false), timeouts = res.filter((x) => x.won === null);
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
console.log(strategy, traits.join('+'), '| wins', wins.length, 'losses', losses.length, 'timeouts', timeouts.length,
  '| median win s', med(wins.map((x) => x.t)), '| median loss s', med(losses.map((x) => x.t)));
if (process.env.V) for (const x of res) console.log(JSON.stringify(x));
