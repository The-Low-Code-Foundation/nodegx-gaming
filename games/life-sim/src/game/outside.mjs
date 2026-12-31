// Out and about (round 21): what the small things outside do. The fountain's wish, the hopscotch, the book cupboard,
// the litter and its bins, the ice cream van, and neighbours out walking their dogs. The models and where they stand
// are ../little.mjs; what each lets a Sim do is `LITTLE_OFFERS` here; `makeOutside(g)` runs them for page.mjs.
import * as THREE from 'three';
import { LITTER, BINS, SPOTS, KITS, litterModel, vanModel } from '../little.mjs';
import { PETS } from './pets.mjs';
import { trot, heelOf, makeWay } from './paws.mjs';

export const LITTLE_OFFERS = {
  fountain: [
    { id: 'makeWish', act: 'interact', clip: 'mc_breathe', minutes: 1, gives: { fun: 30 }, free: false, opens: 'wish', icon: '⛲' },
    { id: 'throwCoin', act: 'interact', clip: 'Interact', minutes: 4, cost: 1, gives: { fun: 120 }, moodlet: 'wished', offered: false, free: false, icon: '🪙' },
    { id: 'watchFountain', act: 'interact', clip: 'mc_breathe', minutes: 10, gives: { fun: 45 }, icon: '⛲' }
  ],
  hopscotch: [{ id: 'hopSquares', act: 'hop', minutes: 28, gives: { fun: 95, energy: -8 }, moodlet: 'hopped', icon: '🔢' }],
  bookCupboard: [
    { id: 'swapBook', act: 'interact', clip: 'Interact', minutes: 2, gives: { fun: 20 }, free: false, opens: 'books', icon: '📚' },
    { id: 'readSwapped', act: 'interact', clip: 'mc_phone', hand: 'book', minutes: 30, gives: { fun: 80 }, moodlet: 'goodBook', offered: false, free: false, icon: '📖' }
  ],
  litter: [{ id: 'pickLitter', act: 'interact', clip: 'Kneel_Work', minutes: 3, gives: { fun: 10 }, free: false, icon: '🗑️' }],
  bins: [{ id: 'sortLitter', act: 'interact', clip: 'mc_breathe', minutes: 1, gives: {}, free: false, opens: 'bins', icon: '♻️' }],
  iceCreamVan: [{ id: 'vanIceCream', act: 'interact', clip: 'mc_breathe', hand: 'iceCream', minutes: 15, cost: 3, gives: { fun: 80, hunger: 40 }, moodlet: 'iceCream', free: false, icon: '🍦' }],
  neighbourDog: [{ id: 'strokeDog', act: 'interact', clip: 'Kneel_Work', petClip: 'Stroked', minutes: 10, gives: { social: 40, fun: 50 }, moodlet: 'petCuddle', free: false, icon: '💕' }]
};
// The wishes at the fountain. One in two comes true the next morning (`true`, run by the page).
export const WISHES = [{ id: 'friend', icon: '🤝' }, { id: 'surprise', icon: '🎁' }, { id: 'sun', icon: '☀️' }, { id: 'luck', icon: '🍀' }];
export const BOOKS = [
  { id: 'whales', icon: '🐋' }, { id: 'castle', icon: '🏰' }, { id: 'planets', icon: '🪐' }, { id: 'detective', icon: '🔎' },
  { id: 'dragons', icon: '🐉' }, { id: 'cooking', icon: '🍲' }, { id: 'jokes', icon: '😄' }, { id: 'inventors', icon: '💡' }
];
const LITTER_ICONS = { newspaper: '📰', can: '🥫', glassBottle: '🍾', appleCore: '🍎', cardBox: '📦', waterBottle: '🧴', jamJar: '🫙', bananaSkin: '🍌' };
// The van: from noon to six, on a sunny day in spring or summer, in the park one day and by the shops the next.
export const VAN = { from: 12, to: 18, seasons: ['spring', 'summer'], places: ['park', 'shops'] };
const POINTS = 5;

export function makeOutside(g) {
  const { $, t, household, openCard, closeCard, toast } = g;
  const dayNow = () => Math.floor(g.minutes / 1440), hour = () => (g.minutes % 1440) / 60;
  const placeOf = { park: () => g.park, street: () => g.street, shops: () => g.places.shops };
  const nameOf = (p) => Object.keys(placeOf).find((k) => p && placeOf[k]() === p) ?? null;
  const offer = (list, id) => LITTLE_OFFERS[list].find((o) => o.id === id);
  const side = (l, kind, html) => g.shopping.side(l, kind, html);

  // ---- the fountain ----
  function wishCard(l, item) {
    side(l, 'wish', `<h2>⛲ ${t('wish.title')}</h2><p class="intro">${t('wish.intro')}</p><div class="picks">${WISHES.map((w) => `<button data-wish="${w.id}">${w.icon} ${t(`wish.${w.id}`)}</button>`).join('')}</div>
      <div class="actions"><button id="card-close">${t('ui.card.notNow')}</button></div>`);
    $('card-close').onclick = closeCard;
    for (const b of $('card').querySelectorAll('[data-wish]')) b.onclick = () => {
      household.wish = { id: b.dataset.wish, day: dayNow(), who: l.name };
      closeCard();
      l.queue.unshift({ offer: offer('fountain', 'throwCoin'), item, by: 'you' });
    };
  }
  // The coin: from the hand, over the edge and into the water (a little splash).
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 14), new THREE.MeshStandardMaterial({ color: 0xf2c94c, metalness: 0.4, roughness: 0.3 }));
  coin.visible = false;
  g.scene.add(coin);
  let flying = null, thrown = null;
  function coinFrame(dt) {
    const l = g.everyone.find((o) => o.present && o.place === g.view && o.doing?.offer.id === 'throwCoin' && o.doing.started);
    if (l && thrown !== l.doing) {
      thrown = l.doing;
      const hand = l.sim.body.outer.getObjectByName('ls_rightHand'), a = l.sim.group.rotation.y;
      flying = { t: -0.55, hand, to: l.sim.position.clone().add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.95)).setY(0.36), from: null };
    }
    if (!flying) return;
    flying.t += dt;
    if (flying.t < 0) return;
    flying.from ??= flying.hand?.getWorldPosition(new THREE.Vector3()) ?? flying.to.clone().setY(1.2);
    const k = flying.t / 0.7;
    if (k >= 1) return (coin.visible = false), g.splash(flying.to), (flying = null);
    coin.visible = true;
    coin.position.lerpVectors(flying.from, flying.to, k).y += Math.sin(k * Math.PI) * 0.45;
    coin.rotation.set(k * 14, 0, k * 3);
  }
  // The morning after: one wish in two comes true.
  function wishTick() {
    const w = household.wish;
    if (!w || dayNow() <= w.day || hour() < 9) return;
    household.wish = null;
    if (Math.random() < 0.5) return;
    const l = g.lives.find((o) => o.name === w.who) ?? g.lives[0];
    if (w.id === 'friend') {
      const o = g.npcs()[Math.floor(Math.random() * g.npcs().length)];
      if (!o) return;
      g.befriend(l, o, 12);
      toast(t('wish.friend.true', { name: l.name, other: o.name }));
    } else if (w.id === 'surprise') (household.money += 15), toast(t('wish.surprise.true', { name: l.name }));
    else if (w.id === 'sun') g.sunToday() && toast(t('wish.sun.true', { name: l.name }));
    else g.happy(l, 10), toast(t('wish.luck.true', { name: l.name }));
    l.addMoodlet('wishTrue');
    g.save();
  }

  // ---- the book cupboard ----
  function booksCard(l, item) {
    const k = (dayNow() * 3) % BOOKS.length, here = [0, 1, 2, 3].map((n) => BOOKS[(k + n * (n > 1 ? 1 : 1)) % BOOKS.length]);
    side(l, 'books', `<h2>📚 ${t('books.title')}</h2><p class="intro">${t('books.intro', { name: l.name })}</p><div class="picks">${here.map((b) => `<button data-book="${b.id}">${b.icon} ${t(`book.${b.id}`)}</button>`).join('')}</div>
      <div class="actions"><button id="card-close">${t('ui.card.notNow')}</button></div>`);
    $('card-close').onclick = closeCard;
    for (const b of $('card').querySelectorAll('[data-book]')) b.onclick = () => {
      closeCard();
      l.queue.unshift({ offer: offer('bookCupboard', 'readSwapped'), item, by: 'you' });
      l.count('swapBook');
      toast(t('books.took', { name: l.name, book: t(`book.${b.dataset.book}`) }));
    };
  }

  // ---- litter, and the bins it goes in ----
  const litter = {}; // place → { day, items }
  async function litterTick() {
    const key = nameOf(g.view), p = g.view;
    if (!key || !g.lives.some((l) => l.present && l.place === p) || litter[key]?.day === dayNow() || litter[key]?.busy) return;
    const old = litter[key], spots = SPOTS[key].litter, n = Math.min(3, spots.length);
    for (const it of old?.items ?? []) if (!it.gone && !it.user) p.remove(it);
    const mine = (litter[key] = { day: dayNow(), items: [], busy: true });
    const seed = dayNow() * 5 + key.length;
    mine.items = await p.add([...Array(n).keys()].map((k) => {
      const kind = LITTER[(seed + k * 3) % LITTER.length], [x, z] = spots[(seed + k * 2) % spots.length];
      return [litterModel(KITS.kit, kind.id), x, z, (seed + k) % 6, null, { act: 'interact', label: 'Litter', offers: 'litter', litter: kind.id, walkable: true, gap: 0.3 }, 0.003];
    }));
    mine.busy = false;
  }
  function binsCard(l) {
    const left = [...(l.litter ?? [])], n = left.length;
    if (!n) return;
    const draw = (hint = '', good = false) => {
      const now = left[0];
      side(l, 'bins', `<h2>♻️ ${t('bins.title')}</h2><p class="intro">${t('bins.ask')}</p>
        <div class="bigthing">${LITTER_ICONS[now]}<b>${t(`litter.${now}`)}</b></div>
        <div class="bins">${BINS.map((b) => `<button data-bin="${b.id}" style="--bin:#${b.colour.toString(16).padStart(6, '0')}">${b.icon}<span>${t(`bin.${b.id}`)}</span></button>`).join('')}</div>
        <p class="hint-line ${good ? 'good' : ''}" role="status">${hint}</p><p class="note">${t('bins.left', { n: left.length })}</p>`);
      for (const b of $('card').querySelectorAll('[data-bin]')) b.onclick = () => {
        const right = LITTER.find((e) => e.id === now).bin;
        if (b.dataset.bin !== right) return draw(t(`bins.hint.${right}`));
        left.shift();
        l.litter = [...left];
        if (left.length) return draw(t('bins.right'), true);
        closeCard();
        l.addMoodlet('kind');
        l.count('sortLitter');
        g.happy(l, POINTS);
        toast(t('bins.done', { name: l.name }));
        g.save();
      };
    };
    draw();
  }

  // ---- the ice cream van ----
  let van = null, vanBusy = false;
  const vanDue = () => (VAN.seasons.includes(g.season()) && g.weather() === 'sun' && hour() >= VAN.from && hour() < VAN.to ? VAN.places[dayNow() % VAN.places.length] : null);
  async function vanTick() {
    if (vanBusy) return;
    const due = vanDue();
    if (van && van.key !== due) {
      if (g.everyone.some((l) => l.doing?.item === van.item)) return;
      van.place.remove(van.item);
      van = null;
    }
    const p = !van && due && placeOf[due]();
    if (!p) return;
    const [x, z, turn] = SPOTS[due].van;
    if (g.everyone.some((l) => l.present && l.place === p && Math.hypot(l.sim.position.x - x, l.sim.position.z - z) < 3.2)) return;
    vanBusy = true;
    const [item] = await p.add([[vanModel(KITS.kit), x, z, turn, null, { act: 'interact', label: 'Ice cream', offers: 'iceCreamVan', gap: 0.35 }]]);
    (van = { key: due, place: p, item }), (vanBusy = false);
    if (g.view === p) toast(t('van.here'));
  }

  // ---- a neighbour out with their dog ----
  // One at a time, wherever outdoors the household is: they stroll up and down, their dog beside them. Clicking the dog
  // (or choosing to stroke it) stops them both until it is done.
  const WAIT = { id: 'dogWait', act: 'self', clip: 'mc_breathe', minutes: 60, gives: {}, free: false, icon: '🐕' };
  const STROLL = { id: 'dogStroll', act: 'walk', minutes: 1, gives: {}, free: false, icon: '🐕' };
  const dogs = new Map(); // the neighbour's number → their dog
  let walk = null, making = false;
  const heel = new THREE.Vector3(), dir = new THREE.Vector3();
  const free = (o) => !g.lives.includes(o) && !g.busy(o) && !o.carer && !o.shift && !o.present && !g.workDayNow(o) && !g.isGuest(o);
  async function dogOf(o) {
    if (dogs.has(o.who)) return dogs.get(o.who);
    const coats = Object.keys(PETS.dog.coats), item = { name: 'NeighbourDog', use: { act: 'interact', label: 'Dog', offers: 'neighbourDog' }, obj: new THREE.Object3D(), spot: new THREE.Vector3(), facing: 0, user: null };
    const names = PETS.dog.names ?? ['Max'];
    const dog = { kind: 'dog', coat: coats[o.who % coats.length], name: names[(o.who * 5 + 2) % names.length], bed: item, events: [], bubble: {} };
    item.dog = dog;
    await g.drawPet(dog);
    dog.mesh.visible = false;
    dogs.set(o.who, dog);
    return dog;
  }
  function endWalk() {
    if (!walk) return;
    walk.dog.mesh.visible = false;
    if (walk.o.present && !walk.o.doing?.other) g.vanish(walk.o);
    walk = null;
  }
  async function dogWalkTick() {
    const p = g.view, key = nameOf(p), here = key && g.lives.some((l) => l.present && l.place === p), open = hour() >= 8 && hour() < 20 && g.weather() !== 'rain';
    if (walk && (walk.place !== p || !here || !open || !walk.o.present || walk.o.place !== walk.place || g.minutes > walk.until) && !stopped()) endWalk();
    if (walk || making || !here || !open || g.minutes < (dogWalkTick.next ?? 0)) return;
    const list = g.npcs().filter(free), o = list[(dayNow() * 7 + Math.floor(hour() / 2)) % Math.max(1, list.length)];
    if (!o) return;
    making = true;
    const dog = await dogOf(o);
    making = false;
    if (g.view !== p || !free(o)) return;
    g.appear(o, p, false);
    dog.mesh.position.copy(o.sim.position);
    walk = { o, dog, place: p, z: o.sim.position.z, until: g.minutes + 150 };
    dogWalkTick.next = g.minutes + 200;
  }
  const stopped = () => !!walk && ((g.menuItem === walk.dog.bed && !$('menu').hidden) || g.everyone.some((l) => l !== walk.o && l.doing?.item === walk.dog.bed));
  function dogFrame(dt) {
    if (!walk) return;
    const { o, dog, place } = walk, m = dog.mesh, item = dog.bed;
    m.visible = g.view === place && o.present;
    if (!m.visible) return;
    dog.mixer.update(dt);
    const by = g.everyone.find((l) => l !== o && l.doing?.item === item), still = stopped();
    if (still) {
      if (o.doing?.offer.id !== 'dogWait') o.command(WAIT);
      if (by?.doing.started) m.rotation.y = turnTo(m.rotation.y, Math.atan2(by.sim.position.x - m.position.x, by.sim.position.z - m.position.z), dt * 5);
      g.petPlay(dog, by?.doing.started ? 'Stroked' : by ? 'LookUp' : 'Sit');
      dog.acts.Wag?.setEffectiveWeight(1);
      g.strokeHands(dog, by?.doing.started ? by : null);
      return;
    }
    g.strokeHands(dog, null);
    if (o.doing?.offer.id === 'dogWait') o.stop('away');
    if (!o.doing && !o.queue.length && o.ready()) {
      // On to somewhere further along.
      for (let k = 0; k < 12; k++) {
        const v = new THREE.Vector3((Math.random() - 0.5) * place.bounds.w * 0.8, 0, walk.z + (Math.random() - 0.5) * 1.6);
        if (v.distanceTo(o.sim.position) < 5 || !place.grid.free(v)) continue;
        o.command(STROLL, null, v);
        break;
      }
    }
    // Beside its walker and a little ahead (not in anyone's way), trotting to keep up; round things and people (paws.mjs).
    const r = o.sim.group.rotation.y, people = g.everyone.filter((l) => l.present && l.place === place).map((l) => l.sim.position);
    makeWay(m, place.grid, dt, people);
    heel.copy(heelOf(m, o.sim, place.grid, people, 0.35));
    const d = dir.copy(heel).sub(m.position).setY(0).length(), def = PETS.dog;
    if (d > 6) m.position.copy(heel);
    else if (d > 0.12) {
      const v = Math.min(3.2, Math.max(def.speed, d * 2.2)), went = trot(m, heel, place.grid, dt, v, people);
      if (went.moved > 0.001) m.rotation.y = turnTo(m.rotation.y, Math.atan2(went.x, went.z), dt * 8);
      g.petPlay(dog, went.moved > 0.001 ? 'Walk' : 'Sit', went.moved > 0.001 ? Math.min(3, v / def.pace) : 1);
    } else (m.rotation.y = turnTo(m.rotation.y, r, dt * 4)), g.petPlay(dog, 'Sit');
    // Where someone kneels to stroke it: before its nose, turned to it.
    const a = m.rotation.y;
    item.obj.position.copy(m.position);
    let best = a;
    for (const off of [0, 0.7, -0.7, 1.5, -1.5, 3.1]) if (place.grid.free(new THREE.Vector3(Math.sin(a + off), 0, Math.cos(a + off)).multiplyScalar(0.6).add(m.position))) { best = a + off; break; }
    item.spot.set(Math.sin(best), 0, Math.cos(best)).multiplyScalar(0.6).add(m.position).setY(0);
    item.facing = best + Math.PI;
  }
  const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, k);

  const CARDS = { wish: wishCard, books: booksCard, bins: binsCard };
  return {
    open(l) {
      const fn = CARDS[l.card];
      if (!fn) return false;
      const item = l.cardItem;
      l.card = null;
      fn(l, item);
      return true;
    },
    done(l, o, item) {
      if (o.id === 'pickLitter' && item && !item.gone) {
        l.litter = [...(l.litter ?? []), item.use.litter];
        l.place.remove(item);
        if (g.lives.includes(l)) toast(t('litter.picked', { name: l.name, thing: t(`litter.${item.use.litter}`).toLowerCase(), n: l.litter.length }));
      }
      if (o.id === 'throwCoin') toast(t('wish.made', { name: l.name }));
      if (o.id === 'strokeDog' && walk) g.befriend(l, walk.o, 3), toast(t('dog.stroked', { name: l.name, dog: walk.dog.name, owner: walk.o.name }));
    },
    why: (l, o) => (o.id === 'sortLitter' && !l.litter?.length ? 'bins.none' : null),
    head: (item) => (item?.dog && walk?.dog === item.dog ? `<div class="with">🐕 ${item.dog.name}<small>${t('dog.of', { name: walk.o.name })}</small></div>` : item?.use?.litter ? `<div class="with">${LITTER_ICONS[item.use.litter]} ${t(`litter.${item.use.litter}`)}</div>` : ''),
    proxies: () => (walk?.dog.mesh?.visible ? [walk.dog.proxy] : []),
    frame(dt) {
      coinFrame(dt);
      dogFrame(dt * g.speedOf());
    },
    tick() {
      wishTick();
      litterTick();
      vanTick();
      dogWalkTick();
    },
    busyWith: (o) => walk?.o === o,
    get walk() { return walk; }, get van() { return van; }, litter
  };
}
