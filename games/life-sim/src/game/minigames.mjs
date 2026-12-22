// The little games in the street's events (round 21; scenes.mjs says which event has which). Two halves: `make…`
// makes a puzzle as plain data for a level (0: CP and CE1, 1: CE2 and CM1, 2: CM2, 6e and 5e; shopping.mjs `levelOf`),
// with `random` the dice, so a test can make hundreds; and `GAMES` draws one and lets it be played.
// A game is `(box, { t, level, random, data, done, vars })`: `box` the element to draw in, `done()` when it is solved.
// A wrong answer never ends one: it says something that helps, and they try again.
const pick = (list, random) => list[Math.floor(random() * list.length)];
const shuffled = (list, random) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const row = (buttons) => `<div class="answers">${buttons.join('')}</div>`;

// ---- questions with buttons: one after another ----
// `steps`: [{ ask, picture?, options: [{ label, right?, hint? }] }]. Labels, hints and questions are ready to show.
function questions(box, { t, data, done }) {
  let k = 0;
  const draw = (hint = '') => {
    const q = data.steps[k];
    box.innerHTML = `${q.picture ? `<div class="picture">${q.picture}</div>` : ''}<p class="ask">${q.ask}</p>${row(q.options.map((o, i) => `<button data-i="${i}">${o.label}</button>`))}<p class="hint-line" role="status">${hint}</p>`;
    for (const b of box.querySelectorAll('[data-i]')) b.onclick = () => {
      const o = q.options[b.dataset.i];
      if (!o.right) return draw(o.hint ?? t('game.again'));
      if (++k < data.steps.length) return draw();
      done();
    };
  };
  draw();
}

// ---- the cat: a ladder longer than the tree is high up ----
export const CAT_HIGH = 340; // centimetres: where the cat sits
export function makeLadders(level, random) {
  // Too short twice, long enough once; as they would write the lengths at that age.
  const short = shuffled(level === 0 ? [200, 250, 300] : level === 1 ? [250, 290, 320, 330] : [304, 325, 334, 338], random).slice(0, 2);
  const long = pick(level === 0 ? [400, 450] : level === 1 ? [350, 375, 400] : [342, 345, 351], random);
  return shuffled([...short, long], random).map((cm) => ({ cm, right: cm >= CAT_HIGH }));
}
const metres = (cm) => (cm % 100 ? `${Math.floor(cm / 100)} m ${cm % 100} cm` : `${cm / 100} m`);
export const lengthText = (cm, style) => (style === 'cm' ? `${cm} cm` : style === 'dec' ? `${(cm / 100).toFixed(2).replace(/0$/, '')} m` : metres(cm));
function ladders(box, { t, level, random, done }) {
  const list = makeLadders(level, random);
  const style = (k) => (level === 2 ? ['dec', 'cm', 'mix'][k % 3] : 'mix');
  const high = level === 1 ? lengthText(CAT_HIGH, 'cm') : level === 2 ? lengthText(CAT_HIGH, 'dec') : lengthText(CAT_HIGH);
  const steps = [{
    ask: t('game.cat.ask', { high }),
    options: list.map((l, k) => ({ label: `🪜 ${lengthText(l.cm, style(k))}`, right: l.right, hint: t('game.cat.hint', { long: lengthText(l.cm, style(k)), high }) }))
  }];
  questions(box, { t, data: { steps }, done });
}

// ---- change from a bag of shopping ----
export function makeChange(level, random) {
  const n = (a, b) => a + Math.floor(random() * (b - a + 1));
  let items, paid;
  if (level === 0) (items = [[1, n(2, 5)], [1, n(2, 6)]]), (paid = 20);
  else if (level === 1) (items = [[1, n(4, 9)], [2, n(3, 6)], [1, n(3, 9)]]), (paid = 50);
  else (items = [[3, n(3, 6)], [2, n(4, 9)], [4, n(2, 4)]]), (paid = 100);
  const cost = items.reduce((s, [k, p]) => s + k * p, 0);
  if (cost < 50 && random() < 0.5) paid = 50;
  const change = paid - cost;
  const wrong = new Set();
  for (const d of [10, 1, -1, 2, -2, 5, -10]) if (change + d > 0 && wrong.size < 2 && (level > 0 || Math.abs(d) < 5)) wrong.add(change + d);
  return { items, cost, paid, change, options: shuffled([change, ...wrong], random) };
}
const FOOD = ['🥖', '🍎', '🥕', '🧀', '🥛', '🍐'];
function bag(box, { t, level, random, done }) {
  const left = new Set(FOOD.map((_, k) => k)), spots = FOOD.map((_, k) => [8 + (k % 3) * 32 + random() * 12, 6 + Math.floor(k / 3) * 46 + random() * 14]);
  const change = () => {
    const c = makeChange(level, random), icons = ['🥖', '🍎', '🧀'];
    const lines = c.items.map(([k, p], i) => `<li>${icons[i]} ${k > 1 ? `${k} × ` : ''}${p} 🪙</li>`).join('');
    const steps = [{
      picture: `<ul class="receipt">${lines}${level === 0 ? `<li class="sum">${t('bakery.total', { n: c.cost })}</li>` : ''}<li>${t('game.bag.paid', { n: c.paid })}</li></ul>`,
      ask: t('game.bag.change'),
      options: c.options.map((v) => ({ label: `${v} 🪙`, right: v === c.change, hint: t(v > c.change ? 'game.bag.less' : 'game.bag.more', { cost: c.cost, paid: c.paid }) }))
    }];
    questions(box, { t, data: { steps }, done });
  };
  const draw = () => {
    box.innerHTML = `<p class="ask">${t('game.bag.pick')}</p><div class="ground">${[...left].map((k) => `<button data-k="${k}" style="left:${spots[k][0]}%;top:${spots[k][1]}%" aria-label="${t('game.bag.item')}">${FOOD[k]}</button>`).join('')}</div>`;
    for (const b of box.querySelectorAll('[data-k]')) b.onclick = () => (left.delete(Number(b.dataset.k)), left.size ? draw() : change());
  };
  draw();
}

// ---- steps in order (changing a wheel) ----
export const WHEEL = ['stop', 'loosen', 'lift', 'off', 'on', 'lower'];
export const wheelSteps = (level) => (level === 0 ? ['stop', 'lift', 'off', 'on'] : level === 1 ? ['stop', 'lift', 'off', 'on', 'lower'] : WHEEL);
function order(box, { t, level, random, done }) {
  const want = wheelSteps(level), put = [];
  let shown = shuffled(want, random);
  if (shown.every((s, k) => s === want[k])) shown = [...shown.slice(1), shown[0]];
  const draw = (hint = '') => {
    box.innerHTML = `<p class="ask">${t('game.tyre.ask')}</p><ol class="steps">${put.map((s) => `<li>${t(`game.tyre.${s}`)}</li>`).join('')}</ol>${row(shown.filter((s) => !put.includes(s)).map((s) => `<button data-s="${s}">${t(`game.tyre.${s}`)}</button>`))}<p class="hint-line" role="status">${hint}</p>`;
    for (const b of box.querySelectorAll('[data-s]')) b.onclick = () => {
      if (b.dataset.s !== want[put.length]) return draw(t(`game.tyre.hint.${want[put.length]}`));
      put.push(b.dataset.s);
      if (put.length === want.length) return done();
      draw();
    };
  };
  draw();
}

// ---- the way on a map: left, right, straight on ----
// Crossroads on a grid; `roads` the open ones. The traveller faces a way (0 up, 1 right, 2 down, 3 left).
const WAYS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const TURNS = { left: 3, right: 1, straight: 0 };
const key = (a, b) => [a, b].map((p) => p.join()).sort().join('|');
export function reachable(m) {
  // Every crossroads that joins up with the goal, and how many streets away (breadth first).
  const from = m.goal, far = new Map([[from.join(), 0]]), todo = [from];
  while (todo.length) {
    const p = todo.shift();
    for (const [dx, dy] of WAYS) {
      const q = [p[0] + dx, p[1] + dy];
      if (!m.roads.has(key(p, q)) || far.has(q.join())) continue;
      far.set(q.join(), far.get(p.join()) + 1), todo.push(q);
    }
  }
  return far;
}
// Going on without turning round: can they still get there from here, facing this way? (Steps, by crossroads and way.)
export function stepsLeft(m, at, way) {
  const seen = new Set([`${at}|${way}`]);
  let now = [[at, way]], n = 0;
  while (now.length) {
    const next = [];
    for (const [p, w] of now) {
      if (p.join() === m.goal.join()) return n;
      for (const t of Object.values(TURNS)) {
        const v = (w + t) % 4, q = [p[0] + WAYS[v][0], p[1] + WAYS[v][1]];
        if (!m.roads.has(key(p, q)) || seen.has(`${q}|${v}`)) continue;
        seen.add(`${q}|${v}`), next.push([q, v]);
      }
    }
    (now = next), n++;
  }
  return Infinity;
}
export function makeMap(level, random) {
  const n = 3 + level;
  for (let tries = 0; tries < 200; tries++) {
    const roads = new Set();
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
      if (x + 1 < n && random() > [0, 0.16, 0.24][level]) roads.add(key([x, y], [x + 1, y]));
      if (y + 1 < n && random() > [0, 0.16, 0.24][level]) roads.add(key([x, y], [x, y + 1]));
    }
    const start = [Math.floor(random() * n), Math.floor(random() * n)], goal = [Math.floor(random() * n), Math.floor(random() * n)];
    const way = level === 0 && random() < 0.6 ? 0 : Math.floor(random() * 4), m = { n, roads, start, goal, way };
    const left = stepsLeft(m, start, way);
    // One town: every street joins up. Far enough to be a journey, with a turn in it.
    if (reachable(m).size < n * n) continue;
    if (left < 2 + level || left > 5 + level * 2 || start[0] === goal[0] || start[1] === goal[1]) continue;
    return m;
  }
  return { n: 3, roads: new Set([key([0, 0], [1, 0]), key([1, 0], [2, 0]), key([0, 1], [1, 1]), key([1, 1], [2, 1]), key([0, 2], [1, 2]), key([1, 2], [2, 2]), key([0, 0], [0, 1]), key([0, 1], [0, 2]), key([2, 0], [2, 1]), key([2, 1], [2, 2]), key([1, 0], [1, 1]), key([1, 1], [1, 2])]), start: [0, 2], goal: [2, 0], way: 0 };
}
export function go(m, at, way, turn) {
  const v = (way + TURNS[turn]) % 4, q = [at[0] + WAYS[v][0], at[1] + WAYS[v][1]];
  return m.roads.has(key(at, q)) ? { at: q, way: v } : null;
}
function route(box, { t, level, random, data, done }) {
  const m = (data.map ??= makeMap(level, random)), S = 300, pad = 34, gap = (S - 2 * pad) / (m.n - 1), xy = ([x, y]) => [pad + x * gap, pad + y * gap];
  let at = m.start, way = m.way, french = false, moving = false, trail = [m.start], turnShown = m.way * 90;
  const words = (id) => t(`game.route.${french ? 'fr.' : ''}${id}`);
  const lines = [...m.roads].map((k) => k.split('|').map((p) => xy(p.split(',').map(Number)))).map(([a, b]) => `M${a}L${b}`).join('');
  box.innerHTML = `<p class="ask">${t(data.ask)}</p>
    <svg class="map" viewBox="0 0 ${S} ${S}" role="img" aria-label="${t('game.route.map')}">
      <rect width="${S}" height="${S}" rx="14" fill="#cfe3bd"/>
      ${Array.from({ length: (m.n - 1) ** 2 }, (_, k) => { const [x, y] = xy([k % (m.n - 1), Math.floor(k / (m.n - 1))]); return `<rect x="${x + 15}" y="${y + 15}" width="${gap - 30}" height="${gap - 30}" rx="6" fill="${['#e6d3b5', '#d9c6d6', '#c8d6de', '#e2cdb9'][k % 4]}"/>`; }).join('')}
      <path d="${lines}" stroke="#6d7278" stroke-width="24" stroke-linecap="round" fill="none"/><path d="${lines}" stroke="#f4f1e6" stroke-width="1.6" stroke-dasharray="7 7" fill="none"/>
      <path class="trail" stroke="#1f7ae0" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="0.7"/>
      <text x="${xy(m.goal)[0]}" y="${xy(m.goal)[1]}" font-size="30" text-anchor="middle" dominant-baseline="central">${data.goal}</text>
      <g class="mover"><circle r="17" fill="#fff" stroke="#c8344a" stroke-width="3"/><path d="M0 -27L9 -14L-9 -14Z" fill="#c8344a"/><g class="face"><text font-size="20" text-anchor="middle" dominant-baseline="central">${data.who}</text></g></g>
    </svg>
    <div class="answers turns"><button data-go="left"></button><button data-go="straight"></button><button data-go="right"></button></div>
    <p class="hint-line" role="status"></p>${data.french ? `<div class="chips"><button data-fr>🇫🇷 ${t('game.route.inFrench')}</button></div>` : ''}`;
  const mover = box.querySelector('.mover'), hint = (s) => (box.querySelector('.hint-line').textContent = s);
  const show = () => {
    const [x, y] = xy(at);
    mover.style.transform = `translate(${x}px, ${y}px) rotate(${turnShown}deg)`;
    box.querySelector('.face').style.transform = `rotate(${-turnShown}deg)`;
    box.querySelector('.trail').setAttribute('d', `M${trail.map(xy).join('L')}`);
    for (const b of box.querySelectorAll('[data-go]')) b.textContent = `${{ left: '⬅️', straight: '⬆️', right: '➡️' }[b.dataset.go]} ${words(b.dataset.go)}`;
  };
  for (const b of box.querySelectorAll('[data-go]')) b.onclick = () => {
    if (moving) return;
    const next = go(m, at, way, b.dataset.go), was = stepsLeft(m, at, way);
    if (!next) return hint(t('game.route.noRoad', { turn: words(b.dataset.go).toLowerCase() }));
    turnShown += { left: -90, right: 90, straight: 0 }[b.dataset.go];
    (at = next.at), (way = next.way), trail.push(at);
    show();
    const left = stepsLeft(m, at, way);
    if (left === 0) return (moving = true), hint(t('game.route.there')), setTimeout(done, 900);
    if (left === Infinity) {
      // A dead end: they turn round.
      way = (way + 2) % 4, (turnShown += 180), setTimeout(show, 500);
      return hint(t('game.route.deadEnd'));
    }
    hint(left < was ? t('game.route.good') : t('game.route.away'));
  };
  const fr = box.querySelector('[data-fr]');
  if (fr) fr.onclick = () => ((french = !french), fr.classList.toggle('on', french), show());
  show();
}

// ---- three clues: where is the dog? ----
// What is true of each place on the shopping street.
export const PLACES = {
  fountain: { icon: '⛲', shopSide: false, water: true, smell: false, colours: false, numbers: false },
  bakery: { icon: '🥐', shopSide: true, water: false, smell: true, colours: false, numbers: false },
  plants: { icon: '🌷', shopSide: true, water: false, smell: true, colours: true, numbers: false },
  hopscotch: { icon: '🔢', shopSide: true, water: false, smell: false, colours: true, numbers: true },
  bins: { icon: '♻️', shopSide: false, water: false, smell: true, colours: true, numbers: false },
  books: { icon: '📚', shopSide: false, water: false, smell: false, colours: true, numbers: false }
};
export function makeClues(level, random) {
  const ids = Object.keys(PLACES), facts = ['shopSide', 'water', 'smell', 'colours', 'numbers'];
  const target = pick(ids, random);
  // Three clues that leave one place only; none of them settles it alone unless they are the youngest.
  const sets = [];
  for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) {
    const chosen = [facts[a], facts[b], facts[c]], left = ids.filter((id) => chosen.every((f) => PLACES[id][f] === PLACES[target][f]));
    if (left.length !== 1) continue;
    const alone = chosen.some((f) => ids.filter((id) => PLACES[id][f] === PLACES[target][f]).length === 1), yes = chosen.filter((f) => PLACES[target][f]).length;
    sets.push({ chosen, alone, yes });
  }
  const liked = sets.filter((s) => (level === 0 ? s.yes === Math.max(...sets.map((e) => e.yes)) : !s.alone));
  const set = pick(liked.length ? liked : sets, random);
  return { target, clues: shuffled(set.chosen, random).map((f) => ({ fact: f, is: PLACES[target][f] })) };
}
function clues(box, { t, level, random, data, done }) {
  const c = makeClues(level, random), heard = new Set(), who = ['👩‍🦰', '👴', '🧑'], out = new Set();
  data.found = c.target; // where the dog was, for the page
  const draw = (hint = '') => {
    box.innerHTML = `<p class="ask">${t(heard.size < 3 ? 'game.dog.ask' : 'game.dog.where')}</p>
      <div class="clues">${c.clues.map((q, k) => (heard.has(k) ? `<p><span>${who[k]}</span>“${t(`game.dog.${q.fact}.${q.is ? 'yes' : 'no'}`)}”</p>` : `<button data-clue="${k}">${who[k]} ${t('game.dog.askThem')}</button>`)).join('')}</div>
      ${heard.size === 3 ? row(Object.entries(PLACES).map(([id, p]) => `<button data-place="${id}" ${out.has(id) ? 'disabled' : ''}>${p.icon} ${t(`game.dog.place.${id}`)}</button>`)) : ''}<p class="hint-line" role="status">${hint}</p>`;
    for (const b of box.querySelectorAll('[data-clue]')) b.onclick = () => (heard.add(Number(b.dataset.clue)), draw());
    for (const b of box.querySelectorAll('[data-place]')) b.onclick = () => {
      const id = b.dataset.place;
      if (id === c.target) return done();
      out.add(id);
      const k = c.clues.findIndex((q) => PLACES[id][q.fact] !== q.is);
      draw(t('game.dog.hint', { place: t(`game.dog.place.${id}`), clue: t(`game.dog.${c.clues[k].fact}.${c.clues[k].is ? 'yes' : 'no'}`) }));
    };
  };
  draw();
}

// ---- the pipes ----
// Each piece's open sides as a set of ways (0 up, 1 right, 2 down, 3 left); a click turns it a quarter.
const SHAPES = { line: [0, 2], bend: [0, 1] };
export const openings = (p) => SHAPES[p.shape].map((s) => (s + p.turn) % 4);
export function makePipes(level, random) {
  const w = 3 + (level > 0), h = 3 + (level > 1), at = (x, y) => y * w + x;
  // A way for the water: in at the left of the top row, out at the right of the bottom one.
  let path;
  do {
    path = [[0, 0]];
    const seen = new Set(['0,0']);
    while (path.at(-1).join() !== [w - 1, h - 1].join()) {
      const [x, y] = path.at(-1), next = WAYS.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => a >= 0 && b >= 0 && a < w && b < h && !seen.has(`${a},${b}`));
      if (!next.length) break;
      const q = pick(next, random);
      seen.add(q.join()), path.push(q);
    }
  } while (path.at(-1).join() !== [w - 1, h - 1].join() || path.length < w + h + (level > 0));
  const cells = Array.from({ length: w * h }, () => ({ shape: random() < 0.5 ? 'line' : 'bend', turn: Math.floor(random() * 4) }));
  const wayTo = (a, b) => WAYS.findIndex(([dx, dy]) => a[0] + dx === b[0] && a[1] + dy === b[1]);
  path.forEach((p, k) => {
    const into = k ? wayTo(p, path[k - 1]) : 3, out = k + 1 < path.length ? wayTo(p, path[k + 1]) : 1;
    cells[at(...p)] = { shape: (into + 2) % 4 === out ? 'line' : 'bend', turn: Math.floor(random() * 4) };
  });
  const m = { w, h, cells, path };
  if (flow(m).out) cells[0].turn = (cells[0].turn + 1) % 4;
  return m;
}
export function flow(m) {
  const wet = new Set();
  let x = 0, y = 0, from = 3;
  for (;;) {
    const i = y * m.w + x, o = openings(m.cells[i]);
    if (!o.includes(from) || wet.has(i)) return { wet, out: false };
    wet.add(i);
    const to = o.find((s) => s !== from);
    if (x === m.w - 1 && y === m.h - 1 && to === 1) return { wet, out: true };
    (x += WAYS[to][0]), (y += WAYS[to][1]), (from = (to + 2) % 4);
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return { wet, out: false };
  }
}
function pipes(box, { t, level, random, data, done }) {
  const m = (data.pipes = makePipes(level, random)), turns = m.cells.map((c) => c.turn), S = 72;
  box.innerHTML = `<p class="ask">${t('game.pipe.ask')}</p><div class="pipes" style="--w:${m.w}"><i class="in">🚰</i>${m.cells.map((c, i) => `<button data-i="${i}" aria-label="${t('game.pipe.turn')}"><svg viewBox="0 0 ${S} ${S}"><g><path d="${c.shape === 'line' ? `M36 0V72` : 'M36 0V36H72'}" class="wall"/><path d="${c.shape === 'line' ? `M36 0V72` : 'M36 0V36H72'}" class="water"/></g></svg></button>`).join('')}<i class="out">🏠</i></div><p class="hint-line" role="status">${t('game.pipe.hint')}</p>`;
  let over = false;
  const show = () => {
    const f = flow(m);
    box.querySelectorAll('[data-i]').forEach((b, i) => (b.classList.toggle('wet', f.wet.has(i)), (b.querySelector('g').style.transform = `rotate(${turns[i] * 90}deg)`)));
    if (f.out && !over) (over = true), (box.querySelector('.hint-line').textContent = t('game.pipe.done')), setTimeout(done, 1000);
  };
  for (const b of box.querySelectorAll('[data-i]')) b.onclick = () => {
    if (over) return;
    m.cells[b.dataset.i].turn = ++turns[b.dataset.i] % 4;
    show();
  };
  show();
}

// ---- looking both ways ----
// The road is the real one in the game: `data.look(-1 | 1)` turns the camera, `data.clear()` says how the cars stand
// ('ok' or 'car'), `data.cross()` takes them over and calls `done`.
function cross(box, { t, data, done }) {
  const seen = new Set();
  let told = '', going = false;
  const draw = () => {
    box.innerHTML = `<p class="ask">${t('game.cross.ask')}</p><div class="answers two"><button data-look="-1">👈 ${t('game.cross.left')}</button><button data-look="1">${t('game.cross.right')} 👉</button></div>
      <div class="answers"><button class="go" data-cross>🚶 ${t('game.cross.go')}</button></div><p class="hint-line" role="status">${told}</p>`;
    for (const b of box.querySelectorAll('[data-look]')) b.onclick = () => {
      if (going) return;
      seen.add(b.dataset.look);
      told = t(data.look(Number(b.dataset.look)) ? 'game.cross.car' : 'game.cross.noCar');
      draw();
    };
    box.querySelector('[data-cross]').onclick = () => {
      if (going) return;
      if (seen.size < 2) return (told = t('game.cross.both')), draw();
      if (!data.clear()) return (told = t('game.cross.wait')), seen.clear(), draw();
      going = true;
      told = t('game.cross.now');
      draw();
      data.cross(done);
    };
  };
  draw();
}

// ---- the bird: what helps, in three questions ----
function care(box, { t, level, random, done }) {
  const ids = ['first', 'box', 'who'].concat(level > 0 ? ['quiet'] : []);
  const steps = ids.map((q) => ({ ask: t(`game.bird.${q}`), options: shuffled(['yes', 'a', 'b'], random).map((o) => ({ label: t(`game.bird.${q}.${o}`), right: o === 'yes', hint: t(`game.bird.${q}.hint`) })) }));
  questions(box, { t, data: { steps }, done });
}

export const GAMES = { ladders, bag, order, route, clues, pipes, cross, care };
