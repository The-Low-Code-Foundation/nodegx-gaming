// Shopping (round 21): what you can do in the shops of shops.mjs, and who else is there. `makeShopping(g)` is given what
// it needs from the page (`g`: getters and functions) and gives back what the page calls. Data first:
//   BAKERY      what the bakery sells: price in coins, and what happens (`bread`: taken home for the fridge; `eat`: an
//               offer of the bakery's chairs, eaten there)
//   SEEDS       the plant shop's seeds: price; grown in the flower beds at home (dressing.mjs `sownFlowers`)
//   SHELTER     the animals waiting for a home, one a basket
//   SHOPPERS    how many of the town's people are at the shops while someone from the household is
// The things in the Home Store and the plant shop are shop.mjs SHOP's; which stand where is shops.mjs.
import * as THREE from 'three';
import { SHOP, SHOP_KINDS, shopItem } from './shop.mjs';
import { PETS, ADOPT_FEE, MAX_PETS } from './pets.mjs';
import { YEARS } from './school/school.mjs';
import { makeKeepers, KEEPER_OFFERS } from './keepers.mjs';
import { shopAt, inside, insideOf, outsideOf, SHOPS, SHOPS_SIZE, FRONT, DEPTH } from '../shops.mjs';

export const BAKERY = [
  { id: 'loaf', icon: '🥖', price: 3, bread: 1 },
  { id: 'croissant', icon: '🥐', price: 2, eat: 'eatPastry' },
  { id: 'bun', icon: '🍫', price: 2, eat: 'eatPastry' },
  { id: 'cakeSlice', icon: '🍰', price: 4, eat: 'eatSlice' }
];
export const MAX_BREAD = 6;
export const COINS = [1, 2, 5, 10, 20];
export const SEEDS = [
  { id: 'sunflower', icon: '🌻', price: 6 },
  { id: 'tulip', icon: '🌷', price: 5 },
  { id: 'lavender', icon: '🪻', price: 5 },
  { id: 'poppy', icon: '🌺', price: 4 }
];
// Days for a bed to go from shoots to flowers.
export const GROWS = 3;
export const SHELTER = ['cat', 'dog', 'cat', 'dog'];
export const SHOPPERS = 5;
// How hard the sums are, from the school year: 0 (CP, CE1), 1 (CE2, CM1), 2 (above).
export const levelOf = (year) => Math.min(2, Math.max(0, Math.floor(YEARS.indexOf(year) / 2)));

export const SHOP_OFFERS = {
  toShops: [{ id: 'goShops', act: 'travel', travel: 'shops', minutes: 1, gives: {}, free: false, icon: '🛍️' }],
  wayHome: [
    { id: 'goHome', act: 'travel', travel: 'home', minutes: 1, gives: {}, free: false, icon: '🏠' },
    { id: 'goStreet', act: 'travel', travel: 'street', minutes: 1, gives: {}, free: false, icon: '🏘️' }
  ],
  // The animal rescue. `petClip`: what the animal does meanwhile (as pets.mjs).
  rescuePet: [
    { id: 'strokeAnimal', act: 'interact', clip: 'Kneel_Work', petClip: 'Stroked', minutes: 10, gives: { social: 40, fun: 45 }, moodlet: 'petCuddle', icon: '💕' },
    { id: 'chooseAnimal', act: 'interact', clip: 'Crouch_Idle_Loop', petClip: 'LookUp', minutes: 4, gives: {}, free: false, opens: 'adopt', icon: '🏡' }
  ],
  rescueDesk: [KEEPER_OFFERS.talk, { id: 'giveToRescue', act: 'interact', minutes: 4, cost: 5, gives: { fun: 30 }, moodlet: 'kind', free: false, icon: '💝' }],
  // The counters of the clothes shop and the plant shop.
  till: [KEEPER_OFFERS.talk, KEEPER_OFFERS.pay],
  clothesRail: [
    { id: 'pickClothes', act: 'interact', minutes: 5, gives: { fun: 30 }, then: { item: 'fitting', id: 'tryOn' }, free: false, icon: '👗' },
    { id: 'browseClothes', act: 'interact', minutes: 12, gives: { fun: 35 }, icon: '👀' }
  ],
  fitting: [{ id: 'tryOn', act: 'interact', clip: 'mc_breathe', minutes: 2, gives: { fun: 10 }, free: false, opens: 'tryOn', icon: '👗' }],
  // One of the things on show (`item.use.sells`): chosen, paid for at the counter (`toCounter`), and it waits at home (the
  // page's `storage`).
  forSale: [
    { id: 'buyThing', act: 'interact', minutes: 3, gives: {}, free: false, icon: '🛍️' },
    { id: 'browse', act: 'interact', clip: 'mc_breathe', minutes: 9, gives: { fun: 40 }, icon: '👀' }
  ],
  catalogue: [{ id: 'readCatalogue', act: 'interact', minutes: 3, gives: {}, free: false, opens: 'catalogue', icon: '📖' }, KEEPER_OFFERS.talk, KEEPER_OFFERS.pay],
  bakeryCounter: [
    { id: 'buyBread', act: 'interact', minutes: 3, gives: {}, free: false, opens: 'bakery', icon: '🥖' },
    KEEPER_OFFERS.talk,
    { id: 'smellBread', act: 'interact', clip: 'mc_breathe', minutes: 6, gives: { fun: 45 }, icon: '👃' }
  ],
  shopChair: [
    { id: 'sitDown', act: 'sit', minutes: 25, gives: { energy: 4, fun: 15 } },
    { id: 'eatPastry', act: 'sit', clip: 'mc_eat', hand: 'bread', minutes: 12, gives: { hunger: 120, fun: 50 }, moodlet: 'tasty', offered: false, icon: '🥐' },
    { id: 'eatSlice', act: 'sit', clip: 'mc_eat', hand: 'fork', table: 'cakePlate', minutes: 15, gives: { hunger: 110, fun: 60 }, moodlet: 'tasty', offered: false, icon: '🍰' }
  ],
  seedRack: [{ id: 'buySeeds', act: 'interact', minutes: 4, gives: {}, free: false, opens: 'seeds', icon: '🌱' }],
  // At the flower beds at home, with the seeds in hand (`seed`: only while the household has some).
  flowers: SEEDS.map((s) => ({ id: `sow_${s.id}`, seed: s.id, act: 'interact', clip: 'Kneel_Work', table: 'seeds', minutes: 20, gives: { fun: 45 }, moodlet: 'planted', free: false, icon: s.icon }))
};
export function addOffers(OFFERS, more) {
  for (const [key, list] of Object.entries(more)) OFFERS[key] = [...(OFFERS[key] ?? []), ...list];
}

const Q = Math.PI / 2;
export function makeShopping(g) {
  const { $, t, places, household, storage, openCard, closeCard, toast, milestone, save, offersFor } = g;
  const coin = (n) => t('ui.cost', { cost: n });
  const shops = () => places.shops;
  const closed = (id) => g.closed(id);
  const keepers = makeKeepers({
    t, toast, everyone: g.everyone, places, closed, fire: () => g.fire(), person: g.person, loadCast: g.loadCast, appear: g.appear, vanish: g.vanish,
    day: () => dayNow(), shopOf: (l) => at(l), get view() { return g.view; }, get sel() { return g.sel; }, get card() { return g.card; }
  });
  // To the counter of the shop they are in, to pay: `paid` runs there, once the coins are handed over.
  function toCounter(l, paid) {
    const id = at(l), counter = id && keepers.counterOf(id);
    if (!counter) return paid();
    l.paying = { id, paid };
    l.queue.unshift({ offer: KEEPER_OFFERS.pay, item: counter, by: 'you' });
  }
  const at = (l) => (l.present && l.place === shops() ? shopAt(l.sim.position)?.id ?? null : null);

  // ---- the ways in and out: the signposts at either end of your street and of the shops' ----
  const nearest = (items, l) => items.reduce((best, i) => (!best || (l && i.spot.distanceTo(l.sim.position) < best.spot.distanceTo(l.sim.position)) ? i : best), null);
  const endOf = (items, end) => items.find((i) => i.use.end === end) ?? items[0];
  const signs = g.street.items.filter((i) => i.use?.offers === 'toShops');
  function doorTo(items, l) {
    const door = nearest(items, l);
    if (l && door) l.wayEnd = door.use.end;
    return door;
  }
  const street = { to: (l) => doorTo(signs, l), from: (l) => endOf(signs, -(l?.wayEnd ?? -1)) };
  function ready(p) {
    const posts = p.items.filter((i) => i.use?.offers === 'wayHome');
    // Round 23: the town is along the road to the left.
    p.doorTo = (to, l) => (to === 'town' ? endOf(posts, -1) : doorTo(posts, l));
    p.doorFor = (from, l) => endOf(posts, from === g.street ? -(l?.wayEnd ?? 1) : -1);
    for (const h of p.items) if (h.use?.sells) h.use.label = t(`shop.${h.use.sells}`);
    drawShelter(p);
    keepers.load();
  }

  // ---- the animal rescue's animals ----
  const animals = [];
  const dayNow = () => Math.floor(g.minutes / 1440);
  async function drawShelter(p) {
    const beds = p.items.filter((i) => i.use?.offers === 'rescuePet').sort((a, b) => a.use.animal - b.use.animal);
    for (const [k, bed] of beds.entries()) {
      const kind = SHELTER[k % SHELTER.length], coats = Object.keys(PETS[kind].coats);
      const pet = { kind, coat: coats[(dayNow() + k) % coats.length], bed, shelter: true, events: [], bubble: {} };
      bed.animal = pet;
      await g.drawPet(pet);
      pet.mesh.position.copy(g.basketPoint(pet));
      pet.mesh.rotation.y = bed.facing + Math.PI;
      pet.mesh.visible = false;
      animals.push(pet);
    }
  }
  const REST = ['Sit', 'Idle', 'Lie', 'Groom', 'Beg', 'Sit', 'Sleep'];
  function drawAnimals(dt) {
    for (const [k, a] of animals.entries()) {
      a.mesh.visible = g.view === shops() && !a.gone;
      if (!a.mesh.visible) continue;
      a.mixer.update(dt);
      const who = g.everyone.find((l) => l.present && l.doing?.item === a.bed), near = g.everyone.find((l) => l.present && l.place === shops() && l.sim.position.distanceTo(a.mesh.position) < 2.4);
      const rest = REST[Math.floor(g.minutes / 14 + k * 3.3) % REST.length];
      g.petPlay(a, who?.doing.started ? who.doing.offer.petClip ?? 'LookUp' : near ? (k % 2 ? 'Sit' : 'LookUp') : rest);
      a.acts.Wag?.setEffectiveWeight(near ? 1 : 0);
      const stroked = !!who?.doing.started && who.doing.offer.petClip === 'Stroked';
      a.mesh.position.lerp(g.basketPoint(a, stroked), Math.min(1, dt * 4));
      g.strokeHands(a, stroked ? who : null);
    }
  }
  function adoptCard(l, item) {
    const a = item?.animal;
    if (!a || a.gone) return;
    const have = g.pets.length >= MAX_PETS, short = household.money < ADOPT_FEE;
    side(l, 'adopt', `<h2>${PETS[a.kind].icon} ${t(`shops.rescue.${a.kind}`)}</h2><p class="intro">${t(have ? 'shops.rescue.have' : 'shops.rescue.ask', { name: l.name })}</p>
      <div class="actions"><button id="card-close">${t('ui.card.notNow')}</button><button class="go" id="adopt-yes" ${have || short ? 'disabled' : ''}>${t('pet.adopt')} · ${coin(ADOPT_FEE)}</button></div>`);
    $('card-close').onclick = closeCard;
    $('adopt-yes').onclick = async () => {
      closeCard();
      a.gone = true;
      item.animal = null;
      item.use.act = null;
      keepers.thank('rescue');
      await g.adoptPet(a.kind, ADOPT_FEE, a.coat);
    };
  }

  // ---- buying ----
  // A thing from the Home Store or the plant shop: paid for, and waiting at home in the boxes.
  function buy(l, id) {
    const s = shopItem(id);
    if (!s || household.money < s.price) return toast(t('ui.money.short', { name: l.name, cost: s?.price ?? 0 })), false;
    household.money -= s.price;
    storage.push(id);
    l.count('buy');
    toast(t('shops.bought', { thing: t(`shop.${id}`) }));
    save();
    return true;
  }
  const onSale = (s) => (!s.skills || g.skillsOn) && (!s.christmas || g.xmas);
  let shelf = 'sleep';
  function catalogue(l) {
    const draw = () => {
      const tabs = SHOP_KINDS.map((k) => `<button data-kind="${k}" class="${k === shelf ? 'on' : ''}">${t(`shop.kind.${k}`)}</button>`).join('');
      const rows = SHOP.filter((s) => s.kind === shelf && onSale(s)).map((s) => `<div class="offer"><div class="big">${s.icon}</div><div><b>${t(`shop.${s.id}`)}</b><div>${t(`shop.${s.id}.does`)}</div></div><button class="go" data-buy="${s.id}" ${household.money < s.price ? 'disabled' : ''}>${coin(s.price)}</button></div>`).join('') + (shelf === 'lovely' && g.gardenTree ? g.gardenTree.row(coin) : '');
      openCard(l, 'catalogue', `<h2>📖 ${t('shops.catalogue')}</h2><p class="intro">${t('shops.catalogue.intro', { coins: household.money })}</p><div class="tabs">${tabs}</div><div class="rows">${rows}</div><div class="actions"><button id="card-close">${t('ui.shop.done')}</button></div>`);
      for (const b of $('card').querySelectorAll('[data-kind]')) b.onclick = () => ((shelf = b.dataset.kind), draw());
      for (const b of $('card').querySelectorAll('[data-buy]')) b.onclick = () => buy(l, b.dataset.buy) && ((l.owesThanks = true), draw());
      if ($('garden-tree')) $('garden-tree').onclick = () => (g.gardenTree.buy(), draw());
      $('card-close').onclick = () => (closeCard(), l.owesThanks && ((l.owesThanks = false), keepers.thank('homeStore')));
    };
    draw();
  }
  // Seeds: chosen at the rack, paid for at the counter.
  function seedCard(l) {
    const picked = {};
    const total = () => SEEDS.reduce((n, s) => n + s.price * (picked[s.id] ?? 0), 0);
    const draw = () => {
      const rows = SEEDS.map((s) => `<div class="offer"><div class="big">${s.icon}</div><div><b>${t(`seed.${s.id}`)}</b><div>${coin(s.price)} · ${t('seed.have', { n: household.seeds[s.id] ?? 0 })}</div></div><div class="count"><button data-less="${s.id}" ${picked[s.id] ? '' : 'disabled'} aria-label="${t('bakery.less')}">−</button><b>${picked[s.id] ?? 0}</b><button data-more="${s.id}" ${total() + s.price > household.money || picked[s.id] >= 5 ? 'disabled' : ''} aria-label="${t('bakery.more')}">+</button></div></div>`).join('');
      openCard(l, 'seeds', `<h2>🌱 ${t('seed.title')}</h2><p class="intro">${t('seed.intro')}</p><div class="rows">${rows}</div><div class="actions"><button id="card-close">${t('ui.card.notNow')}</button><button class="go" id="seeds-pay" ${total() ? '' : 'disabled'}>${t('seed.pay', { cost: total() })}</button></div>`);
      for (const [key, d] of [['less', -1], ['more', 1]]) for (const b of $('card').querySelectorAll(`[data-${key}]`)) b.onclick = () => ((picked[b.dataset[key]] = (picked[b.dataset[key]] ?? 0) + d), draw());
      $('seeds-pay').onclick = () => {
        closeCard();
        toCounter(l, () => {
          if (household.money < total()) return toast(t('ui.money.short', { name: l.name, cost: total() })), false;
          household.money -= total();
          for (const [id, n] of Object.entries(picked)) household.seeds[id] = (household.seeds[id] ?? 0) + n;
          l.count('buySeeds');
          save();
        });
      };
      $('card-close').onclick = closeCard;
    };
    draw();
  }
  // The bakery: choose, then count the coins out onto the counter. The younger years see the total and what is on the
  // counter so far; the middle ones add it up themselves; the older ones pay with as few coins as they can.
  function bakery(l) {
    const basket = {};
    const level = levelOf(g.yearOf(l));
    const total = () => BAKERY.reduce((n, b) => n + b.price * (basket[b.id] ?? 0), 0);
    const list = () => BAKERY.filter((b) => basket[b.id]).map((b) => `${b.icon}${basket[b.id] > 1 ? ` ×${basket[b.id]}` : ''}`).join('  ');
    const choose = () => {
      const rows = BAKERY.map((b) => {
        const full = b.bread && household.bread + (basket[b.id] ?? 0) >= MAX_BREAD;
        const many = (basket[b.id] ?? 0) >= 5, dear = total() + b.price > household.money;
        return `<div class="offer"><div class="big">${b.icon}</div><div><b>${t(`bakery.${b.id}`)}</b><div>${coin(b.price)}${b.bread ? ` · ${t('bakery.home')}` : ` · ${t('bakery.here')}`}</div></div><div class="count"><button data-less="${b.id}" ${basket[b.id] ? '' : 'disabled'} aria-label="${t('bakery.less')}">−</button><b>${basket[b.id] ?? 0}</b><button data-more="${b.id}" ${full || many || dear ? 'disabled' : ''} aria-label="${t('bakery.more')}">+</button></div></div>`;
      }).join('');
      side(l, 'bakery', `<h2>🥖 ${t('shops.bakery')}</h2><p class="intro">${t('bakery.ask')}</p><div class="rows">${rows}</div><div class="actions"><button id="card-close">${t('ui.card.notNow')}</button><button class="go" id="bakery-pay" ${total() ? '' : 'disabled'}>${t('bakery.pay')}</button></div>`);
      for (const [key, d] of [['less', -1], ['more', 1]]) for (const b of $('card').querySelectorAll(`[data-${key}]`)) b.onclick = () => ((basket[b.dataset[key]] = (basket[b.dataset[key]] ?? 0) + d), choose());
      $('card-close').onclick = closeCard;
      $('bakery-pay').onclick = () => pay();
    };
    const pay = (down = [], hint = '') => {
      const sum = down.reduce((a, b) => a + b, 0), cost = total();
      const lines = BAKERY.filter((b) => basket[b.id]).map((b) => `<li>${b.icon} ${basket[b.id]} × ${coin(b.price)}</li>`).join('');
      side(l, 'bakery', `<h2>🪙 ${t('bakery.payTitle')}</h2><ul class="receipt">${lines}${level === 0 ? `<li class="sum">${t('bakery.total', { n: cost })}</li>` : ''}</ul>
        <p class="intro">${t(['bakery.count', 'bakery.addUp', 'bakery.fewest'][level])}</p>
        <div class="counter">${down.length ? down.map((c, i) => `<button class="coin c${c}" data-off="${i}" title="${t('bakery.takeBack')}">${c}</button>`).join('') : `<span>${t('bakery.empty')}</span>`}</div>${level === 0 ? `<p class="lead">${t('bakery.sofar', { n: sum })}</p>` : ''}
        <p class="hint-line" role="status">${hint}</p>
        <div class="purse">${COINS.map((c) => `<button class="coin c${c}" data-on="${c}">${c}</button>`).join('')}</div>
        <div class="actions"><button id="card-back-to">${t('bakery.back')}</button><button class="go" id="bakery-done" ${down.length ? '' : 'disabled'}>${t('bakery.give')}</button></div>`);
      for (const b of $('card').querySelectorAll('[data-on]')) b.onclick = () => down.length < 14 && pay([...down, Number(b.dataset.on)].sort((x, y) => y - x));
      for (const b of $('card').querySelectorAll('[data-off]')) b.onclick = () => pay(down.filter((_, i) => i !== Number(b.dataset.off)));
      $('card-back-to').onclick = choose;
      $('bakery-done').onclick = () => {
        if (sum !== cost) return pay(down, t(sum > cost ? 'bakery.tooMuch' : 'bakery.tooLittle', { n: Math.abs(sum - cost) }));
        if (level === 2 && down.length > fewest(cost)) return pay(down, t('bakery.fewer', { n: fewest(cost) }));
        household.money -= cost;
        if (basket.loaf) household.bread = Math.min(MAX_BREAD, household.bread + basket.loaf);
        l.count('buyBread');
        const eat = BAKERY.filter((b) => b.eat && basket[b.id]);
        closeCard();
        if (!keepers.say('bakery', 'bakery.thanks', { things: list() })) toast(t('bakery.thanks', { things: list() }));
        const chair = shops().items.find((i) => i.use?.offers === 'shopChair' && !i.user && Math.abs(i.obj.position.x - 10) < 5);
        if (eat.length && chair) l.queue.unshift({ offer: offersFor(chair).find((o) => o.id === eat[0].eat), item: chair, by: 'you' });
        save();
      };
    };
    choose();
  }
  const fewest = (n) => [...COINS].reverse().reduce((k, c) => ((k += Math.floor(n / c)), (n %= c), k), 0);

  // A card at the side: the shop stays in view (closeCard puts it back: page.mjs).
  function side(l, kind, html) {
    openCard(l, kind, html);
    $('card').classList.add('side');
    $('card-back').classList.add('clear');
  }

  const CARDS = { adopt: adoptCard, tryOn: (l) => g.openLook(l, true), catalogue, bakery, seeds: seedCard };

  // ---- the flower beds at home: what was sown, growing a day at a time (dressing.mjs `sownFlowers`) ----
  let sown = [], sownFor = null, sownDay = null;
  function drawBeds(force = false) {
    const home = g.home, beds = home.yard?.beds;
    if (!beds || (!force && sownFor === home && sownDay === dayNow())) return;
    for (const s of sown) s.removeFromParent();
    (sownFor = home), (sownDay = dayNow());
    sown = household.beds.map((b) => {
      const bed = beds[b.bed % beds.length], age = Math.min(1, (dayNow() - b.day) / GROWS);
      const f = g.sownFlowers(b.kind, bed, age);
      home.group.add(f);
      return f;
    });
  }
  function sow(l, seed, item) {
    if (!(household.seeds[seed] > 0)) return;
    household.seeds[seed]--;
    const k = Math.max(0, g.home.items.filter((i) => i.name === 'FlowerBed').indexOf(item));
    household.beds = [...household.beds.filter((b) => b.bed !== k), { bed: k, kind: seed, day: dayNow() }];
    drawBeds(true);
    toast(t('seed.sown', { name: l.name, seeds: t(`seed.${seed}`).toLowerCase() }));
    save();
  }

  // ---- the town's people out shopping ----
  let shoppers = [], shopperDay = -1;
  function shoppersTick() {
    const p = shops();
    if (!p) return;
    const here = g.lives.some((l) => l.present && l.place === p);
    const free = (o) => !g.lives.includes(o) && !o.carer && !o.shift && !g.workDayNow(o) && !g.isGuest(o) && !g.busy(o) && (!o.present || o.place === p);
    const m = g.minutes % 1440, open = m >= 8 * 60 && m < 20.5 * 60;
    if (here && open && (!shoppers.length || shopperDay !== dayNow())) shopperDay = dayNow();
    // (One of them is left out of the shops when there are few: somebody has to walk the dog.)
    const about = here && open ? g.npcs().filter(free).sort((a, b) => ((a.who * 5 + shopperDay) % 11) - ((b.who * 5 + shopperDay) % 11)) : [], want = about.slice(0, Math.max(1, Math.min(SHOPPERS, about.length - 1)));
    for (const o of g.npcs()) if (!want.includes(o) && o.present && o.place === p && !o.doing?.other && !g.busy(o)) g.vanish(o);
    for (const [k, o] of want.entries()) {
      if (o.present && o.place === p) continue;
      g.appear(o, p, false);
      const s = SHOPS[(k * 2 + shopperDay) % SHOPS.length];
      const things = p.items.filter((i) => i.spot && !i.user && Math.abs(i.obj.position.x - s.x) < s.w / 2 && i.obj.position.z < FRONT && offersFor(i).some((f) => f.free !== false && f.offered !== false && !f.cost));
      const item = things[(k * 3 + shopperDay) % Math.max(1, things.length)];
      const v = k % 2 && item ? item.spot.clone() : outsideOf(s.id, 1.4 + k * 0.4);
      if (p.grid.free(v)) o.sim.position.copy(v).setY(0);
      if (item) o.queue.push({ offer: offersFor(item).find((f) => f.free !== false && f.offered !== false && !f.cost), item, by: 'self' });
    }
    shoppers = want;
  }

  // ---- the camera: close, once inside; back out again on the pavement ----
  const OUT = new THREE.Vector3(2.5, 5.2, 14.5), IN = new THREE.Vector3(1.6, 5.4, 7.2);
  let glide = null;
  const room = { w: 44.4, d: DEPTH.room + 0.4, x: 0, z: FRONT - DEPTH.room / 2 - 0.2 };
  function frame(dt) {
    const p = shops();
    if (p) drawAnimals(dt * g.speedOf());
    if (g.view === g.home) drawBeds();
    if (!p || g.view !== p) return;
    const id = g.sel.place === p ? at(g.sel) : null;
    keepers.frame(dt);
    if (inside(p, id)) {
      glide = { to: id ? IN : OUT, left: 0.9 };
      if (id) keepers.greet(id, g.sel);
    }
    if (glide && g.card?.kind !== 'look') {
      const { camera, controls } = g, k = Math.min(1, dt * 5);
      const now = camera.position.clone().sub(controls.target);
      camera.position.copy(controls.target).add(now.lerp(glide.to, k));
      if ((glide.left -= dt) <= 0) glide = null;
    }
  }

  return {
    SHOPS, street, ready, frame, keepers, toCounter, tick: () => (shoppersTick(), keepers.tick()), sow, drawBeds, buy, bakery, catalogue, animals, side,
    // A slice of cake at one of the bakery's tables, a present (scenes.mjs).
    eatCake(l) {
      const seat = shops().items.find((i) => !i.user && i.use?.offers === 'shopChair' && Math.abs(i.obj.position.x - SHOPS.find((s) => s.id === 'bakery').x) < 4), offer = SHOP_OFFERS.shopChair.find((o) => o.id === 'eatSlice');
      if (seat) l.command(offer, seat);
    },
    shopOf: at, room, size: SHOPS_SIZE,
    // A card someone is owed here (Life `card`); true when it was ours.
    open(l) {
      const fn = CARDS[l.card];
      if (!fn) return false;
      const item = l.cardItem;
      l.card = null;
      fn(l, item);
      return true;
    },
    // A click on a shop's front: in through its door.
    enter(l, id) {
      if (closed(id)) return toast(t(`shops.${id}.closed`));
      l.command({ id: 'goInShop', act: 'walk', minutes: 1, gives: {}, icon: '🛍️', free: false }, null, insideOf(id));
    },
    // Something here was done (Life `onDone`).
    done(l, o, item) {
      if (o.id === 'buyThing' && item?.use.sells) toCounter(l, () => buy(l, item.use.sells));
      if (o.id === 'payKeeper' && l.paying) {
        const { id, paid } = l.paying;
        l.paying = null;
        if (paid() !== false) keepers.thank(id);
      }
      if (o.id === 'giveToRescue') keepers.thank('rescue');
      if (o.id === 'talkKeeper' && g.lives.includes(l)) keepers.tell(at(l));
      if (o.seed) sow(l, o.seed, item);
    },
    // Why one of these can't be done now (page.mjs `offerWhy`), or null.
    why(l, o, item) {
      if (o.seed && !(household.seeds[o.seed] > 0)) return 'seed.none';
      if (item && l.place === shops() && item.obj?.position.z < FRONT) {
        const s = SHOPS.find((e) => Math.abs(item.obj.position.x - e.x) < e.w / 2);
        if (s && closed(s.id)) return `shops.${s.id}.closed`;
      }
      if (o.id === 'talkKeeper' && item && !keepers.here(shopAt(item.obj.position)?.id)) return 'keeper.away';
      if (o.id === 'buyThing' && item?.use.sells && household.money < shopItem(item.use.sells).price) return 'shops.short';
      return null;
    },
    // The head of a thing's menu: what it is and what it costs.
    head(item) {
      const s = item?.use?.sells && shopItem(item.use.sells);
      if (item?.use?.till) return keepers.head(shopAt(item.obj.position)?.id);
      return s ? `<div class="with">${s.icon} ${t(`shop.${s.id}`)}<small>${coin(s.price)} · ${t(`shop.${s.id}.does`)}</small></div>` : '';
    }
  };
}
