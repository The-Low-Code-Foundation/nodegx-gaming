// Pip's cauldron (the Alchemy Lab, round 4): brewing potions for the bag from petals grown in Basile's flower beds.
// A play-tester, 12-02: the mini-games were "inconsequential one-shot games you'd never come back to". This one makes
// two of them matter: the flower beds give the petals, the potions go to the fights.
//
// She picks a recipe (RECIPES in data.mjs: what one potion needs), says how many to brew (as many as her petals and her
// bag allow, three at most), then works out how much of each petal goes in for that many (2 rose petals each, 3
// potions: 6), and brews. Wrong: Pip counts it out with her. The potions land in her bag.
//
// open(api) resolves when she closes it. api: { save, persist, sfx(name), cheer(), pip(mood), pot } where `pot` is the
// 3D cauldron (castle.mjs furnishLab: bubble(colour)). While open, `window.__game.mini` is
// { kind: 'cauldron', step, recipe, pick(id), count(n), answer(n), right(), brew() } for the drives.
import { RECIPES, ITEMS, PETALS } from './data.mjs';
import { icon } from './flowers.mjs';

const NAMES = { rose: 'rose', daisy: 'daisy', tulip: 'tulip', bluebell: 'bluebell', sunflower: 'sunflower' };
const COLOURS = { heart: 0xff6f9a, star: 0x6a9aff, wise: 0xfff2c0, sparks: 0xffa53a };
const plural = (n, w) => `${n} ${w} petal${n === 1 ? '' : 's'}`;

let el = null;
function ensure() {
  if (el) return el;
  el = document.createElement('section');
  el.id = 'cauldron';
  el.hidden = true;
  el.innerHTML = `
    <div class="win side-panel cauldron-panel">
      <h2>Pip’s Cauldron</h2>
      <div id="cd-basket"></div>
      <div class="row" id="cd-recipes"></div>
      <p class="say" id="cd-say"></p>
      <div id="cd-work"></div>
      <p class="small"><button class="link" id="cd-done">Thank Pip and go</button></p>
    </div>`;
  document.body.appendChild(el);
  return el;
}

export function open(api) {
  const { save, persist, sfx } = api;
  save.petals ??= {};
  ensure();
  el.hidden = false;
  const $ = (s) => el.querySelector(s);
  let recipe = null, step = 'pick', n = 0, todo = [], busy = false, wrong = 0;
  const say = (text, mood) => {
    $('#cd-say').innerHTML = `<b>Pip:</b> ${text}`;
    if (mood) api.pip?.(mood);
  };
  const button = (html, cls, fn) => {
    const b = document.createElement('button');
    b.innerHTML = html;
    if (cls) b.className = cls;
    b.onclick = () => (sfx('click'), fn());
    return b;
  };
  const have = (p) => save.petals[p] ?? 0;
  // How many of this recipe she could brew: her petals, the room in her bag, three at a time.
  const canMake = (r) => Math.min(3, ITEMS[r.item].max - (save.bag[r.item] ?? 0), ...Object.entries(r.needs).map(([p, k]) => Math.floor(have(p) / k)));
  const renderBasket = () => {
    $('#cd-basket').innerHTML = `<div class="basket">${PETALS.map((p) => `<span class="petal" title="${NAMES[p]} petals">${icon(p)}<b>${have(p)}</b></span>`).join('')}</div>`;
  };
  const renderRecipes = () => {
    $('#cd-recipes').replaceChildren(...RECIPES.map((r) => {
      const it = ITEMS[r.item];
      const needs = Object.entries(r.needs).map(([p, k]) => `${k}<span class="mini-ic">${icon(p)}</span>`).join(' ');
      return button(`${it.icon} ${r.name}<small>${needs} · bag ${save.bag[r.item] ?? 0}/${it.max}</small>`, `chip recipe${recipe === r ? ' on' : ''}`, () => pick(r.id));
    }));
  };
  const renderWork = () => {
    const w = $('#cd-work');
    w.replaceChildren();
    if (step === 'count') {
      const k = canMake(recipe);
      if (k <= 0) {
        const full = (save.bag[recipe.item] ?? 0) >= ITEMS[recipe.item].max;
        say(full ? `Your bag already holds all the ${ITEMS[recipe.item].name}s it can carry! Use some in a fight, then come back.` : `Not enough petals for that one. Basile’s flower beds in the Rose Garden give petals: grow a bed or two and bring them here!`, 'think');
        return;
      }
      const p = document.createElement('p');
      p.className = 'small';
      p.textContent = 'How many will you brew?';
      const row = document.createElement('div');
      row.className = 'row';
      for (let i = 1; i <= k; i++) row.append(button(`${i}`, 'big', () => count(i)));
      w.append(p, row);
    } else if (step === 'measure') {
      const [p, per] = todo[0];
      const right = per * n;
      const opts = [...new Set([right, right + per, Math.max(1, right - per), per + n, n * per + 1].filter((x) => x > 0))].slice(0, 4).sort((a, b) => a - b);
      if (!opts.includes(right)) opts[0] = right;
      const q = document.createElement('p');
      q.className = 'measure';
      q.innerHTML = `<span class="mini-ic">${icon(p)}</span> One ${recipe.name} needs <b>${plural(per, NAMES[p])}</b>. For <b>${n}</b>, how many?`;
      const row = document.createElement('div');
      row.className = 'row';
      for (const o of opts) row.append(button(`${o}`, 'big', () => answer(o)));
      w.append(q, row);
    } else if (step === 'brew') {
      w.append(button('✨ Stir and brew! ✨', 'big primary', brew));
    }
  };
  function pick(id) {
    if (busy) return;
    recipe = RECIPES.find((r) => r.id === id);
    step = 'count';
    wrong = 0;
    say(recipe.say, 'happy');
    renderRecipes();
    renderWork();
  }
  function count(k) {
    if (busy || step !== 'count') return;
    n = k;
    todo = Object.entries(recipe.needs);
    step = 'measure';
    say(n === 1 ? 'Just one? Then we follow the recipe exactly.' : `${n} potions! Then we need ${n} times as much of everything.`, 'happy');
    renderWork();
  }
  function answer(x) {
    if (busy || step !== 'measure') return;
    const [p, per] = todo[0];
    const right = per * n;
    if (x !== right) {
      sfx('wrong');
      wrong++;
      const sums = Array.from({ length: n }, () => per).join(' + ');
      return say(`Hmm, not quite. ${per} for each potion, and ${n} potions: ${sums} = ?`, 'think');
    }
    sfx('potion');
    save.petals[p] = have(p) - right;
    api.pot?.bubble(COLOURS[recipe.id]);
    renderBasket();
    todo.shift();
    if (todo.length) {
      say(`${right} ${NAMES[p]} petals, plop! Now the next one…`, 'happy');
      return renderWork();
    }
    step = 'brew';
    say(`${right} ${NAMES[p]} petals, plop! Everything’s in. Give it a good stir!`, 'happy');
    renderWork();
  }
  async function brew() {
    if (busy || step !== 'brew') return;
    busy = true;
    $('#cd-work').replaceChildren();
    sfx('cast');
    for (let i = 0; i < 3; i++) {
      api.pot?.bubble(COLOURS[recipe.id], true);
      await new Promise((r) => setTimeout(r, 380));
      if (el.hidden) return;
    }
    sfx('win');
    api.cheer?.();
    const it = ITEMS[recipe.item];
    save.bag[recipe.item] = Math.min(it.max, (save.bag[recipe.item] ?? 0) + n);
    save.brewed = (save.brewed ?? 0) + n;
    persist();
    busy = false;
    step = 'pick';
    say(`${n === 1 ? `A ${it.name}` : `${n} ${it.name}s`}, into your bag! ${it.text} Brew something else?`, 'happy');
    renderRecipes();
    renderWork();
  }
  const handle = {
    kind: 'cauldron',
    get step() {
      return step;
    },
    get recipe() {
      return recipe?.id ?? null;
    },
    pick, count, answer, brew,
    right: () => (todo[0] ? todo[0][1] * n : null),
    can: (id) => canMake(RECIPES.find((r) => r.id === id))
  };
  if (window.__game) window.__game.mini = handle;
  renderBasket();
  renderRecipes();
  $('#cd-work').replaceChildren();
  const total = PETALS.reduce((a, p) => a + have(p), 0);
  say(total ? 'Ah, petals! Pick a recipe from the book, and we’ll brew.' : 'No petals yet? Basile’s flower beds in the Rose Garden give petals. Grow a bed and come back!', 'happy');
  return new Promise((resolve) => {
    $('#cd-done').onclick = () => {
      sfx('click');
      el.hidden = true;
      api.pip?.('calm');
      if (window.__game?.mini === handle) window.__game.mini = null;
      resolve();
    };
  });
}
