// Someone in the street needs a hand (round 21). About once a day, outside, a neighbour waves: go and see, or walk on.
// Most have a little game to play (minigames.mjs), some are only for fun. `SCENES` is the data; `makeScenes(g)` runs
// them for page.mjs; what they look like is ../stage.mjs.
//   id          its words: strings.mjs `scene.<id>.title`, `.wave` (the banner), `.story`, `.done`, `.again` (what they
//               say the next time you meet)
//   icon        for the banner, the cards and the life story
//   game        which of minigames.mjs GAMES (none: only for fun, with `fun`: what the Sim does)
//   at          where it can happen: place → [x, z] of the neighbour (the nearest free spot is used)
//   dry         not in rain or snow
//   gap         how far from the neighbour your Sim stands (1.1 m)
//   from, to    hours of the day (default SCENE.from, SCENE.to)
// To add one: an entry here, its words, and (only if something is to be seen) a `stage` in STAGES below.
import * as THREE from 'three';
import { GAMES, CAT_HIGH } from './minigames.mjs';
import { PETS } from './pets.mjs';
import { levelOf } from './shopping.mjs';
import { CROSSING, FRONT, ROAD_AT, SHOPS, insideOf } from '../shops.mjs';
import { longOf } from '../cars.mjs';
import { mindCars } from './driving.mjs';
import { shopsCars, smoke, jet, wetPatch, fireEngine, flatCar, shopping, bird, ladder, perch, LANES, ENGINE, END } from '../stage.mjs';

export const SCENES = [
  { id: 'cat', icon: '🐈', game: 'ladders', at: { shops: [-9.4, 11.4], park: 'tree' } },
  { id: 'dog', icon: '🐕', game: 'clues', at: { shops: [-3.4, 7.4] } },
  { id: 'tyre', icon: '🛞', game: 'order', at: { shops: [22.6, 8.6], street: 'car' } },
  { id: 'visitor', icon: '🗺️', game: 'route', at: { shops: [4.2, 7.6], street: [3, 3.3], park: [2.5, 2.5] }, stranger: true },
  { id: 'bag', icon: '🛍️', game: 'bag', at: { shops: [6.4, -2.4], street: [-3, 3.3] } },
  { id: 'pipe', icon: '💧', game: 'pipes', at: { shops: [-9.2, -2.2], street: [9, 3.3] } },
  { id: 'bird', icon: '🐦', game: 'care', at: { shops: [-15.2, -2.6] }, dry: true },
  { id: 'cross', icon: '👴', game: 'cross', at: { shops: [CROSSING.x + 0.45, CROSSING.from] }, old: true },
  { id: 'fire', icon: '🚒', game: 'route', at: { shops: [6.2, -2.2] }, to: 17 },
  { id: 'music', icon: '🎸', fun: [{ id: 'dance', icon: '💃', clip: 'mc_dance' }, { id: 'clap', icon: '👏', clip: 'mc_clap' }], at: { shops: [3.2, 8], street: [0, 3.2], park: [-2.5, 2.5] }, dry: true, gap: 1.6 },
  { id: 'photo', icon: '📷', fun: [{ id: 'photo', icon: '📷', clip: 'mc_photo', hand: 'camera' }], at: { shops: [2.6, 8.4], street: [6, 3.2], park: [3.5, 4.5] }, dry: true, gap: 1.7 }
];
// When: from `at` on (each day its own, by the day's dice), if they are free; at most one a day. `lasts`: how long the
// neighbour waits. `again`: how many others come first before the same one happens again.
export const SCENE = { from: 9, to: 19, first: 10 * 60, spread: 6 * 60, lasts: 120, stays: 35, again: 6, points: 10, friendship: 14, thanks: 4 };
const seededDay = (day) => {
  let x = (day + 11) * 2654435761 % 4294967296;
  return () => ((x = (x * 1664525 + 1013904223) % 4294967296) / 4294967296);
};
export const freshStreet = () => ({ day: -1, last: [], helped: {}, closed: -1, cake: -1 });

const STAND = (clip, more = {}) => ({ id: 'sceneWait', act: 'self', clip, minutes: 900, gives: {}, free: false, icon: '👋', ...more });
const WALK = { id: 'sceneWalk', act: 'walk', minutes: 1, gives: {}, free: false, icon: '👋' };
const V = (x, z) => new THREE.Vector3(x, 0, z);

// `g`: see makeScenes in page.mjs.
export function makeScenes(g) {
  const { $, t, household, closeCard, toast } = g;
  const dayNow = () => Math.floor(g.minutes / 1440), hour = () => (g.minutes % 1440) / 60;
  const state = household.street;
  const placeOf = (key) => (key === 'shops' ? g.places.shops : g[key]);
  const keyOf = (p) => ['shops', 'street', 'park'].find((k) => p && placeOf(k) === p) ?? null;
  const side = (l, kind, html) => g.shopping.side(l, kind, html);
  let now = null; // what is going on: { def, key, place, lead, state, until, helper, … }
  let forced = g.force ?? null;

  // ---- people who are only here for this: the older neighbour, the fire fighters, a visitor ----
  const EXTRAS = ['Male_Fire_01', 'Female_Fire_01', 'Male_Adult_03'];
  let cast = null;
  const extra = new Map();
  const loadExtra = (name) => {
    if (!extra.has(name)) extra.set(name, (async () => {
      cast ??= g.loadCast(EXTRAS.map((n) => ({ name: n, url: `assets/extras/${n}.glb` })));
      const n = EXTRAS.indexOf(name), body = await (await cast).spawn(n);
      return g.person(100 + n, name === 'Male_Adult_03' ? t('scene.oldName') : '', body);
    })());
    return extra.get(name);
  };
  let visitor = null;
  const loadVisitor = () => (visitor ??= g.stranger());

  // The nearest place someone can stand to (x, z).
  function freeNear(p, x, z, others = []) {
    for (let r = 0; r < 4; r += 0.4) for (let a = 0; a < 12; a++) {
      const v = V(x + Math.cos(a * 0.5236) * r, z + Math.sin(a * 0.5236) * r);
      if (p.grid.free(v) && others.every((o) => o.distanceTo(v) > 0.7)) return v;
      if (!r) break;
    }
    return V(x, z);
  }
  const front = (o, d) => V(o.sim.position.x + Math.sin(o.sim.group.rotation.y) * d, o.sim.position.z + Math.cos(o.sim.group.rotation.y) * d);
  const everyoneAt = (p) => g.everyone.filter((o) => o.present && o.place === p).map((o) => o.sim.position);

  // An animal needs somewhere to belong (page.mjs drawPet): nowhere in particular, here.
  const basket = () => ({ name: 'ScenePet', use: {}, obj: new THREE.Object3D(), spot: new THREE.Vector3(), facing: 0, user: null });

  // ---- what each looks like ----
  // `set(s)`: put it there (s.spot is where the neighbour stands; may move it and set `s.look`, a point they and the
  // camera care about). `solved(s)`: what is seen once it is put right (while the card is read). `clear(s)`: away again
  // (everything in `s.things` goes by itself). `tick(s, dt)`.
  const add = (s, thing) => (g.scene.add(thing.group), (s.things ??= []).push(thing), thing);
  const near = (s, dx, dz) => V(s.spot.x + dx, s.spot.z + dz);
  const STAGES = {
    cat: {
      // How it is looked at (`shot`): the camera's place from the middle of it ([along, height, towards us]), and how high it looks.
      shot: [1.4, 3.9, 9.4, 2.15],
      async set(s) {
        const trees = s.place.items.filter((i) => /CommonTree/.test(i.name ?? '') && i.instances).sort((a, b) => a.obj.position.distanceTo(V(s.key === 'shops' ? -11 : 0, s.key === 'shops' ? 12.9 : 3)) - b.obj.position.distanceTo(V(s.key === 'shops' ? -11 : 0, s.key === 'shops' ? 12.9 : 3)));
        // A tree they can stand next to, with a branch we can see.
        const near = trees.map((tree) => ({ tree, stand: freeNear(s.place, tree.obj.position.x + 1.5, tree.obj.position.z + 1.1) })).filter((n) => n.stand.distanceTo(V(n.tree.obj.position.x, n.tree.obj.position.z)) < 2.7);
        const seen = near.slice(0, 5).map((n) => ({ ...n, perch: perch(n.tree) })).filter((n) => n.perch).sort((a, b) => b.perch.score - a.perch.score)[0];
        if (!seen) return false;
        (s.perch = seen.perch), (s.tree = seen.tree);
        s.tree.keep = true; // drawn even when it stands between us and them (world.mjs)
        const c = s.tree.obj.position;
        s.spot = freeNear(s.place, c.x + 1.5, c.z + 1.1);
        s.look = c.clone().setY(1.2);
        s.cat = { kind: 'cat', coat: Object.keys(PETS.cat.coats)[dayNow() % Object.keys(PETS.cat.coats).length], name: '', bed: basket(), events: [], bubble: {} };
        await g.drawPet(s.cat);
        s.cat.mesh.position.copy(s.perch.at);
        s.cat.mesh.rotation.y = Math.atan2(s.perch.out.x, s.perch.out.z);
        g.petPlay(s.cat, 'Sit');
      },
      // Nobody is shown climbing: the ladder stands there, and the cat is down.
      solved(s) {
        const c = s.tree.obj.position, o = s.perch.out, l = add(s, ladder(CAT_HIGH / 100 + 0.45)), lean = Math.asin(1.05 / (CAT_HIGH / 100 + 0.45));
        l.group.position.set(c.x + o.x * 1.3, 0, c.z + o.z * 1.3);
        l.group.rotation.set(0, Math.atan2(-o.x, -o.z), 0), l.group.rotateX(lean);
        s.cat.mesh.position.copy(freeNear(s.place, s.lead.sim.position.x - 0.75, s.lead.sim.position.z + 0.15, [s.lead.sim.position, s.helper.sim.position])), (s.cat.mesh.rotation.y = 0.5);
        g.petPlay(s.cat, 'Sit');
      },
      tick: (s, dt) => s.cat?.mesh && ((s.cat.mesh.visible = g.view === s.place), s.cat.mixer.update(dt)),
      clear: (s) => (s.cat?.mesh?.removeFromParent(), s.tree && (s.tree.keep = false))
    },
    dog: {
      async set(s) {
        const coats = Object.keys(PETS.dog.coats);
        s.dog = { kind: 'dog', coat: coats[(dayNow() + 1) % coats.length], name: PETS.dog.names?.[dayNow() % PETS.dog.names.length] ?? 'Max', bed: basket(), events: [], bubble: {} };
        s.vars.dog = s.dog.name;
        await g.drawPet(s.dog);
        s.dog.mesh.visible = false;
      },
      solved(s) {
        const r = s.lead.sim.group.rotation.y;
        s.dogBack = true;
        s.dog.mesh.position.copy(s.lead.sim.position).add(V(Math.cos(r) * 0.6 + Math.sin(r) * 0.25, -Math.sin(r) * 0.6 + Math.cos(r) * 0.25));
        s.dog.mesh.rotation.y = r;
        g.petPlay(s.dog, 'Sit');
        s.dog.acts.Wag?.setEffectiveWeight(1);
      },
      tick: (s, dt) => s.dog?.mesh && ((s.dog.mesh.visible = !!s.dogBack && g.view === s.place), s.dog.mixer.update(dt)),
      clear: (s) => s.dog?.mesh?.removeFromParent()
    },
    tyre: {
      // In your own street the car is at the kerb and the people on the pavement: seen from the houses' side.
      shot: (s) => (s.key === 'street' ? [1.4, 2.7, -4.2, 0.8] : null),
      set(s) {
        let x = 24.4, z = ROAD_AT + 7.1;
        if (s.key === 'street') {
          // At the kerb, where nothing is parked.
          const free = [...Array(40).keys()].map((k) => s.mid + (k % 2 ? 1 : -1) * Math.ceil(k / 2)).find((v) => g.parkedCars().every((c) => Math.abs(c - v) > 5.4));
          if (free == null) return false;
          (x = free), (z = s.z0 + 5.2);
        }
        s.car = add(s, flatCar());
        s.car.group.position.set(x, 0, z), (s.car.group.rotation.y = Math.PI / 2);
        // Nobody walks through it.
        s.solid = { name: 'wall', footprint: new THREE.Box3(new THREE.Vector3(x - 2.2, 0, z - 0.95), new THREE.Vector3(x + 2.2, 1.4, z + 0.95)) };
        s.place.items.push(s.solid), s.place.grid.block(s.solid);
        s.spot = freeNear(s.place, x - 1.4, s.key === 'street' ? z - 1.5 : z + 1.5);
        s.look = V(x, z);
      },
      solved: (s) => s.car.mend(),
      clear(s) {
        if (!s.solid) return;
        s.place.items.splice(s.place.items.indexOf(s.solid), 1), s.place.grid.rebuild(s.place.items);
      }
    },
    bag: {
      set: (s) => ((s.food = add(s, shopping())), s.food.group.position.copy(near(s, 0.1, 0.75)), (s.look = near(s, 0.1, 0.75))),
      solved: (s) => s.food.packed()
    },
    pipe: {
      set(s) {
        const at = near(s, -1.3, 0.55);
        s.jet = add(s, jet()), s.jet.group.position.copy(at);
        s.jet.uniforms.uAmount.value = 1;
        s.wet = add(s, wetPatch()).group;
        s.wet.position.copy(at).setY(0.006), s.wet.scale.set(1, 1, 0.8);
        s.look = at;
      },
      solved: (s) => (s.dry = true),
      tick(s, dt) {
        if (!s.jet) return;
        s.jet.uniforms.uScale.value = g.pixels();
        if (s.dry) (s.jet.uniforms.uAmount.value = Math.max(0, s.jet.uniforms.uAmount.value - dt * 0.8)), (s.wet.material.opacity = Math.max(0, s.wet.material.opacity - dt * 0.012));
      }
    },
    bird: {
      set: (s) => ((s.bird = add(s, bird())), s.bird.group.position.copy(near(s, 0.15, 0.7)), (s.bird.group.rotation.y = 0.5), (s.look = near(s, 0.15, 0.7))),
      // In its box, on the floor of the animal rescue, for the rest of the day.
      solved(s) {
        s.bird.group.removeFromParent();
        const shop = SHOPS.find((e) => e.id === 'rescue');
        resting?.group.removeFromParent();
        resting = { ...bird({ boxed: true }), day: dayNow() };
        resting.group.position.set(shop.x + 2.4, 0, FRONT - 0.75), (resting.group.rotation.y = -0.4);
        s.place.group.add(resting.group);
        s.after = (l) => l.command({ id: 'goInShop', act: 'walk', minutes: 1, gives: {}, icon: '🐦', free: false }, null, insideOf('rescue'));
      }
    },
    cross: { shot: [2.4, 5.2, 10.5, 0.6], set: (s) => ((s.spot = V(CROSSING.x + 0.45, CROSSING.from)), (s.look = V(CROSSING.x, ROAD_AT + 3)), (s.stand = V(CROSSING.x - 0.4, CROSSING.from)), (s.facing = 0)) },
    fire: {
      shot: [0.5, 5.8, 14.5, 1.9],
      async set(s) {
        const shop = (s.shop = SHOPS.find((e) => e.id === 'bakery'));
        // Everyone is out before there is any smoke.
        const inside = () => g.everyone.filter((o) => o.present && o.place === s.place && g.shopping.shopOf(o) === 'bakery');
        if (inside().some((o) => g.lives.includes(o))) return false;
        for (const [k, o] of inside().entries()) {
          if (o.doing) o.stop('away');
          o.queue = [];
          o.sim.position.copy(freeNear(s.place, shop.x - 5.5 - k * 0.9, FRONT + 3.3, everyoneAt(s.place)));
        }
        household.street.closed = dayNow();
        s.smoke = add(s, smoke());
        s.smoke.group.position.set(shop.x, 1.7, FRONT - 0.1);
        s.look = V(shop.x, FRONT);
        if (cars) cars.closed = true;
        loadExtra('Male_Fire_01'), loadExtra('Female_Fire_01');
      },
      // The engine comes along the empty road and stops outside; the fire fighters get out, and the smoke thins.
      solved(s) {
        for (const c of cars?.cars ?? []) c.away = true;
        s.engine = add(s, fireEngine());
        s.engine.x = Math.max(ENGINE.from, s.shop.x - 42);
        s.engine.stop = s.shop.x - 1.5;
        s.engine.group.position.set(s.engine.x, 0, LANES[0]);
      },
      tick(s, dt) {
        if (!s.smoke) return;
        const u = s.smoke.uniforms, e = s.engine;
        u.uScale.value = g.pixels();
        u.uAmount.value = e?.out ? Math.max(0, u.uAmount.value - dt * 0.09) : Math.min(1, u.uAmount.value + dt * 0.5);
        if (!e || e.gone) return;
        if (!e.out) {
          const left = e.stop - e.x;
          e.x += Math.min(left, Math.max(0.6, Math.min(ENGINE.speed, left * 1.1)) * dt);
          if (left < 0.02) (e.out = g.minutes), crewOut(s);
        } else if (e.leaving) {
          e.v = Math.min(ENGINE.speed, (e.v ?? 0) + dt * 2.5), (e.x += e.v * dt);
          if (e.x > END) (e.gone = true), (e.group.visible = false), cars && (cars.closed = false);
        } else if (g.minutes - e.out > 26) crewIn(s);
        e.group.position.x = e.x;
      },
      clear(s) {
        for (const o of s.crew ?? []) if (o.present) g.vanish(o);
        if (cars) cars.closed = false;
      },
      // It is over when the engine has gone.
      over: (s) => !s.engine || s.engine.gone
    },
    music: { set: (s) => void (s.pose = STAND('mc_breathe', { hand: 'guitar', talk: true })) }
  };
  let resting = null; // the bird at the animal rescue
  async function crewOut(s) {
    const e = s.engine;
    s.crew = [await loadExtra('Male_Fire_01'), await loadExtra('Female_Fire_01')];
    if (now !== s) return;
    // Out of the cab on the pavement's side, and to the shop's door.
    s.crew.forEach((o, k) => {
      g.appear(o, s.place, false);
      o.sim.position.copy(freeNear(s.place, e.x + 2.2 + k * 0.9, ROAD_AT - 0.5));
      o.command({ ...WALK, walk: 'mc_walkFast' }, null, freeNear(s.place, s.shop.x - 0.5 + k * 1.3, FRONT + 1.2));
      o.command(STAND(k ? 'mc_lookAround' : 'mc_breathe'));
      o.faces = V(s.shop.x, FRONT - 2);
    });
  }
  function crewIn(s) {
    const e = s.engine;
    if (e.boarding) {
      if (s.crew.every((o) => !o.present)) (e.leaving = true), (e.blue = false);
      for (const o of s.crew) if (o.present && !o.doing && !o.queue.length) g.vanish(o);
      return;
    }
    e.boarding = true;
    s.crew.forEach((o, k) => {
      if (o.doing) o.stop('away');
      o.faces = null;
      o.queue = [];
      o.command(WALK, null, freeNear(s.place, e.x + 2.2 + k * 0.9, ROAD_AT - 0.5));
    });
  }

  // ---- the road at the shops, and looking both ways ----
  let cars = null, look = null;
  function carsFrame(dt) {
    const p = g.places.shops;
    if (!p) return;
    if (!cars) (cars = shopsCars()), p.group.add(cars.group);
    const people = g.everyone.filter((l) => l.present && l.place === p);
    // (Seen from elsewhere the cars stand still, and nobody waits for them.)
    if (g.view !== p) return void people.forEach((l) => (l.sim.wait = false));
    // They go on while the crossing's card (or the fire's) is open: that is the game.
    const live = g.card && now?.helper && ['cross', 'fire'].includes(now.def.id) ? dt : dt * g.speedOf();
    cars.tick(live, people.map((l) => ({ x: l.sim.position.x, z: l.sim.position.z, wait: l.sim.wait })).filter((v) => v.z > ROAD_AT - 0.3 && v.z < ROAD_AT + 6.3), 1 - g.daylight(hour()));
    // Round 24: nobody steps into one that is passing, nor into the fire engine.
    const moving = cars.cars.filter((c) => !c.away).map((c) => ({ x: c.x, z: LANES[c.lane], turn: c.lane ? -Math.PI / 2 : Math.PI / 2, v: c.v, long: longOf(c.kind) })), e = now?.engine;
    if (e && !e.gone) moving.push({ x: e.x, z: LANES[0], turn: Math.PI / 2, v: e.out && !e.leaving ? 0 : 6, long: 4.1 });
    mindCars(live, people, moving, p.grid);
  }
  // The camera at the kerb, beside them, turned along the road.
  function lookFrame(dt) {
    if (!look) return;
    const k = Math.min(1, dt * 4), { camera, controls } = g;
    if (look.back) {
      controls.target.lerp(look.target, k), camera.position.lerp(look.from, k);
      if (camera.position.distanceTo(look.from) < 0.05) look = null;
      return;
    }
    controls.target.lerp(look.aim, k), camera.position.lerp(look.eye, k);
  }
  function lookAt(eye, aim) {
    look ??= { from: g.camera.position.clone(), target: g.controls.target.clone() };
    Object.assign(look, { eye, aim, back: false });
  }
  // While the card is open: what has happened in the middle of what the card leaves free (it stands on the left).
  function frameScene(s) {
    // (A shot can be a function: the same thing in another place is seen from another side.)
    const shot = STAGES[s.def.id]?.shot, c = s.look ?? s.lead.sim.position, [dx, y, dz, up] = (typeof shot === 'function' ? shot(s) : shot) ?? [0.6, 2.9, 5.6, 0.8], free = innerWidth > 760 ? -0.2 * dz : 0;
    const both = s.lead.sim.position.clone().lerp(s.helper?.place === s.place ? s.helper.sim.position : s.lead.sim.position, 0.5), mid = s.look ? c.clone().lerp(both, 0.5) : both;
    lookAt(new THREE.Vector3(mid.x + dx + free, y, mid.z + dz), new THREE.Vector3(mid.x + free, up, mid.z));
  }
  const lookBack = () => look && (look.back = true);

  // ---- starting one ----
  const freeNpc = (o) => !g.lives.includes(o) && !o.carer && !o.shift && !g.workDayNow(o) && !g.isGuest(o) && !g.busy(o) && !o.doing?.other;
  const cardOpen = () => !!g.card || g.placing();
  function choose(key, home) {
    const wet = g.weather() !== 'sun', fits = (d) => d.at[key] && !(d.dry && wet) && hour() >= (d.from ?? SCENE.from) && hour() < (d.to ?? SCENE.to) && !(d.stranger && !g.hasStranger());
    const list = SCENES.filter((d) => fits(d) && !state.last.slice(-SCENE.again).includes(d.id));
    const pool = list.length ? list : SCENES.filter(fits);
    return pool.length ? pool[Math.floor(seededDay(dayNow() * 7 + (home ? 3 : key.length))() * pool.length)] : null;
  }
  async function start(def, key) {
    state.day = dayNow();
    state.last = [...state.last, def.id].slice(-SCENES.length);
    const s = (now = { def, key, state: 'waiting', until: g.minutes + SCENE.lasts, vars: {}, place: placeOf(key) ?? null });
    banner();
    if (g.sel.place === s.place) await stage(s);
  }
  // The neighbour and what has happened, put where it is.
  async function stage(s) {
    if (s.staged) return;
    s.staged = true;
    s.place = placeOf(s.key);
    const { def, place } = s;
    if (s.key === 'street') (s.z0 = -place.bounds.d / 2), (s.mid = place.street.fronts.reduce((a, f) => a + f.x, 0) / place.street.fronts.length);
    const at = def.at[s.key];
    s.spot = Array.isArray(at) ? freeNear(place, s.key === 'street' ? s.mid + at[0] : at[0], s.key === 'street' ? s.z0 + at[1] : at[1], everyoneAt(place)) : V(0, 0);
    const ok = await STAGES[def.id]?.set?.(s);
    if (now !== s) return clear(s);
    if (ok === false) return end();
    const lead = def.old ? await loadExtra('Male_Adult_03') : def.stranger ? await loadVisitor() : g.npcs().filter(freeNpc).sort((a, b) => (b.present && b.place === place) - (a.present && a.place === place) || ((a.who * 7 + dayNow() * 5) % 13) - ((b.who * 7 + dayNow() * 5) % 13)).find((o) => !o.present || o.place === place);
    if (now !== s) return clear(s);
    if (!lead) return end();
    s.lead = lead;
    s.vars.who = lead.name;
    if (!(lead.present && lead.place === place)) g.appear(lead, place, false), (s.came = true);
    if (lead.doing) lead.stop('away');
    lead.queue = [];
    if (s.came || lead.sim.position.distanceTo(s.spot) > 14) lead.sim.position.copy(s.spot);
    else lead.command(WALK, null, s.spot);
    lead.command(s.pose ?? STAND('mc_wave'));
    banner();
  }
  function clear(s) {
    STAGES[s.def.id]?.clear?.(s);
    for (const x of s.things ?? []) x.group.removeFromParent();
    if (s.lead?.present) {
      if (s.lead.doing?.offer.id.startsWith('scene')) s.lead.stop('away');
      s.lead.queue = [];
      if (s.came || s.lead.carer) g.vanish(s.lead);
    }
  }
  function end() {
    if (!now) return;
    const s = now;
    now = null;
    clear(s), lookBack(), banner();
  }

  // ---- the banner: go and see, or walk on ----
  function banner() {
    const box = $('help'), s = now, show = !!s && s.state === 'waiting' && !cardOpen();
    box.hidden = !show;
    if (!show) return (box.dataset.for = '');
    const vars = { ...s.vars, who: s.lead?.name || t('scene.someone'), place: t(`scene.at.${s.key}`) }, key = `${s.def.id}/${s.lead?.name ?? ''}/${g.sel.place === s.place}`;
    if (box.dataset.for === key) return;
    box.dataset.for = key;
    box.innerHTML = `<b>${s.def.icon} ${t(`scene.${s.def.id}.title`)}</b><span>${t(`scene.${s.def.id}.wave`, vars)}${g.sel.place === s.place ? '' : ` ${t('scene.where', vars)}`}</span>
      <div class="row"><button class="go" id="help-go">${t('scene.go')}</button><button id="help-no">${t('scene.no')}</button></div>`;
    $('help-go').onclick = go;
    $('help-no').onclick = () => (toast(t('scene.walkedOn', { name: g.sel.name })), leave());
  }
  // Walked on, or too late: nothing bad; the neighbour finds someone else to help.
  function leave() {
    if (!now) return;
    (now.state = 'after'), (now.until = g.minutes + 6);
    if (now.lead?.doing?.offer.id === 'sceneWait' && !now.pose) now.lead.stop('away'), now.lead.command(STAND('mc_phone'));
    if (now.def.id === 'fire') helpedAnyway(now);
    banner();
  }
  const helpedAnyway = (s) => s.staged && !s.engine && STAGES.fire.solved(s);
  async function go() {
    const s = now, l = g.sel;
    if (!s || s.state !== 'waiting') return;
    s.state = 'coming';
    s.helper = l;
    banner();
    if (l.place !== placeOf(s.key)) {
      if (s.key === 'shops') await g.shopsPlace();
      l.command({ id: { shops: 'goShops', street: 'goStreet', park: 'goPark' }[s.key], act: 'travel', travel: s.key, minutes: 1, gives: {}, icon: s.def.icon, free: false });
    } else walkOver(s);
  }
  function walkOver(s) {
    const l = s.helper, to = s.stand ?? standBy(s);
    s.stand = to;
    s.walked = true;
    if (l.doing && l.doing.by !== 'job') l.stop('you');
    l.command({ ...WALK, icon: s.def.icon }, null, to);
  }
  // Where the helper stands: beside the neighbour, not on what has happened.
  function standBy(s) {
    // Side by side as we see them, rather than one behind the other.
    const p = s.spot;
    for (const [dx, dz] of [[1.1, 0], [-1.1, 0], [0.95, -0.55], [-0.95, -0.55], [0.95, 0.55], [-0.95, 0.55], [0, -1.1]]) {
      const k = (s.def.gap ?? 1.1) / 1.1, v = V(p.x + dx * k, p.z + dz * k);
      if (s.place.grid.free(v) && !(s.look && v.distanceTo(V(s.look.x, s.look.z)) < 1.05) && everyoneAt(s.place).every((o) => o === s.helper.sim.position || o.distanceTo(v) > 0.55)) return v;
    }
    return freeNear(s.place, p.x + 1, p.z);
  }

  // ---- the card: what has happened, and the little game ----
  function open(s) {
    const l = s.helper, { def } = s, vars = { ...s.vars, name: l.name };
    s.state = 'playing';
    frameScene(s);
    l.command(STAND('mc_breathe'));
    if (!s.pose) s.lead.stop('away'), s.lead.command(STAND('mc_talk', { talk: true }));
    const head = `<h2>${def.icon} ${t(`scene.${def.id}.title`)}</h2><p class="intro">${t(`scene.${def.id}.story`, vars)}</p>`;
    if (def.fun) {
      side(l, 'scene', `${head}<div class="picks">${def.fun.map((f, k) => `<button data-fun="${k}">${f.icon} ${t(`scene.${def.id}.${f.id}`)}</button>`).join('')}</div><div class="actions"><button id="card-close">${t('scene.no')}</button></div>`);
      for (const b of $('card').querySelectorAll('[data-fun]')) b.onclick = () => {
        const f = def.fun[b.dataset.fun];
        closeCard(), lookBack();
        (s.state = 'fun'), (s.funOffer = { id: 'sceneFun', act: 'self', clip: f.clip, hand: f.hand, minutes: 14, gives: { fun: 140, social: 40 }, free: false, icon: f.icon });
        l.stop('you'), l.queue.unshift({ offer: s.funOffer, item: null, by: 'you' });
        if (def.id === 'photo') s.lead.stop('away'), s.lead.command(STAND('mc_wave'));
      };
    } else {
      side(l, 'scene', `${head}<div id="game"></div><div class="actions"><button id="card-close">${t('scene.notNow')}</button></div>`);
      const data = (s.data = { goal: def.id === 'fire' ? '🥐' : '🏛️', who: def.id === 'fire' ? '🚒' : '🚶', ask: `game.${def.id}.route`, french: def.id === 'visitor' });
      if (def.id === 'cross') Object.assign(data, {
        look(way) {
          // Facing the road, left is towards +x.
          const to = way < 0 ? 1 : -1;
          lookAt(new THREE.Vector3(CROSSING.x - to * 2.6, 2.3, CROSSING.from - 1.5), new THREE.Vector3(CROSSING.x + to * 9, 0.7, ROAD_AT + 2.6));
          return cars.coming(CROSSING.x, to) < 46;
        },
        clear: () => cars.coming(CROSSING.x) > 19,
        cross() {
          lookBack(), closeCard();
          s.state = 'crossing';
          for (const [o, dx] of [[l, -0.4], [s.lead, 0.45]]) o.stop('you'), (o.queue = []), o.command({ ...WALK, walk: 'mc_walkSlow' }, null, V(CROSSING.x + dx, CROSSING.to + 0.5));
        }
      });
      GAMES[def.game]($('game'), { t, level: levelOf(g.yearOf(l)), random: Math.random, data, vars, done: () => solved(s) });
    }
    $('card-close').onclick = () => (closeCard(), lookBack(), toast(t('scene.walkedOn', { name: l.name })), leave());
  }
  // Put right: thanks, and what it brought.
  function solved(s) {
    const l = s.helper, { def, lead } = s, vars = { ...s.vars, name: l.name };
    STAGES[def.id]?.solved?.(s);
    frameScene(s);
    lead.stop('away');
    if (!s.pose) lead.command(STAND(def.id === 'cross' ? 'mc_talkHappy' : 'mc_cheer', { minutes: 5 }));
    lead.command(s.pose ?? STAND('mc_talkHappy', { talk: true }));
    s.state = 'after', (s.until = g.minutes + SCENE.stays);
    if (lead.name) {
      g.befriend(l, lead, SCENE.friendship);
      if (!def.stranger) state.helped[lead.name] = { scene: def.id, day: dayNow(), by: l.name, left: false, dog: s.vars.dog };
    }
    l.addMoodlet(def.fun ? 'streetFun' : 'kind');
    g.happy(l, SCENE.points);
    l.count('helpNeighbour'), l.count(`help.${def.id}`);
    g.milestone(def.icon, `diary.scene.${def.id}`, { name: l.name, who: lead.name });
    if (def.id === 'fire') state.cake = dayNow();
    side(l, 'scene', `<h2>${def.icon} ${t('scene.thanks')}</h2><p class="intro">“${t(`scene.${def.id}.done`, vars)}”</p><p class="note">${t('scene.liked', vars)}${g.goalsOn ? ` · ${t('scene.points', { n: SCENE.points })}` : ''}</p><div class="actions"><button class="go" id="card-close">${t('event.ok')}</button></div>`);
    $('card-close').onclick = () => {
      closeCard(), lookBack();
      if (l.doing?.offer.id === 'sceneWait') l.stop('you');
      s.after?.(l);
      g.save();
    };
  }

  // ---- the next time you meet: they mention it ----
  function rememberTick() {
    for (const [name, h] of Object.entries(state.helped)) {
      const o = g.everyone.find((e) => e.name === name && !g.lives.includes(e));
      if (!o) continue;
      if (now?.lead === o) continue;
      if (!o.present || h.day < dayNow()) h.left = true;
      const l = h.left && g.lives.find((e) => e.present && o.present && e.place === o.place && ((e.doing?.other === o && e.doing.started) || (o.carer && e.sim.position.distanceTo(o.sim.position) < 3)));
      if (!l) continue;
      delete state.helped[name];
      toast(`💬 ${name}: “${t(`scene.${h.scene}.again`, { name: l.name, dog: h.dog ?? '' })}”`);
      o.think('💛', 'scene.thanks');
      g.befriend(l, o, SCENE.thanks);
      g.save();
    }
  }
  // The older neighbour, once you have helped, is out by the shops on other days: on the bench side of the square.
  let oldOut = null;
  async function oldTick() {
    const p = g.places.shops, name = t('scene.oldName'), h = state.helped[name], want = !!h && h.day < dayNow() && g.view === p && hour() > 9 && hour() < 18;
    if (oldOut === 'loading' || now?.def.old) return;
    if (!want && oldOut && (g.view !== p || h)) return g.vanish(oldOut), (oldOut = null);
    // Of his own accord, so that he has time to talk.
    if (want && oldOut && !oldOut.doing && !oldOut.queue.length) oldOut.queue.push({ offer: STAND('mc_breathe', { minutes: 60 }), item: null, by: 'self' });
    if (!want || oldOut) return;
    oldOut = 'loading';
    const o = await loadExtra('Male_Adult_03');
    oldOut = o;
    g.appear(o, p, false);
    o.sim.position.copy(freeNear(p, CROSSING.x + 2.2, FRONT + 2.6));
    o.queue.push({ offer: STAND('mc_wave', { minutes: 20 }), item: null, by: 'self' });
  }
  // The morning after the fire: the bakery is open, and there is a cake.
  function cakeTick() {
    const l = g.sel;
    if (state.cake < 0 || dayNow() <= state.cake || l.place !== g.places.shops || !l.present || l.doing?.offer.act === 'travel' || cardOpen() || hour() < 8) return;
    state.cake = -1;
    g.openCard(l, 'cake', `<h2>🍰 ${t('scene.cake.title')}</h2><p class="intro">${t('scene.cake.text', { name: l.name })}</p><div class="actions"><button id="card-close">${t('scene.cake.later')}</button><button class="go" id="cake-yes">${t('scene.cake.eat')}</button></div>`);
    const thanks = () => (closeCard(), g.save());
    // Kept for them: asked again another day.
    $('card-close').onclick = () => ((state.cake = dayNow()), toast(t('scene.cake.kept')), thanks());
    $('cake-yes').onclick = () => (thanks(), g.shopping.eatCake(l));
  }

  function faceEach(dt) {
    const s = now;
    for (const o of s?.crew ?? []) if (o.faces && o.doing?.offer.id === 'sceneWait') turn(o, o.faces, dt);
    if (!s?.lead || s.lead.place !== s.place) return;
    const l = s.helper, together = l && l.place === s.place && l.sim.position.distanceTo(s.lead.sim.position) < 3;
    const you = g.sel.place === s.place ? g.sel.sim.position : null;
    if (s.lead.doing?.offer.id === 'sceneWait') turn(s.lead, together && s.def.id !== 'cross' ? l.sim.position : s.def.id === 'cross' && s.state !== 'after' ? (together ? s.look : you) : you, dt);
    if (together && ['sceneWait', 'sceneFun'].includes(l.doing?.offer.id)) turn(l, s.def.id === 'cross' && s.state === 'playing' ? s.look : s.lead.sim.position, dt);
  }
  function turn(o, to, dt) {
    if (!to) return;
    const g0 = o.sim.group, d = Math.atan2(to.x - o.sim.position.x, to.z - o.sim.position.z) - g0.rotation.y;
    g0.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 5);
  }

  return {
    get now() { return now; }, get cars() { return cars; }, state,
    // Whoever is part of this: nobody else's to move (shopping.mjs, outside.mjs).
    busy: (o) => !!now && (now.lead === o || !!now.crew?.includes(o)),
    // The bakery, after the fire.
    closed: (id) => id === 'bakery' && state.closed === dayNow(),
    // A click on the one who waves is "go and see".
    click(o) {
      if (now?.lead !== o || now.state !== 'waiting' || !g.lives.includes(g.sel)) return false;
      go();
      return true;
    },
    begin: (id, key) => (end(), start(SCENES.find((d) => d.id === id), key)),
    end,
    look: (l) => (look = l),
    frame(dt) {
      carsFrame(dt);
      const s = now;
      if (s) {
        // The world waits while a card is open, but the two of them breathe and talk.
        const own = g.card?.kind === 'scene';
        STAGES[s.def.id]?.tick?.(s, own ? dt : dt * Math.min(g.speedOf(), 3));
        if (s.staged) for (const x of s.things ?? []) if (x.tick) x.tick(own ? dt : dt * g.speedOf());
        for (const x of s.things ?? []) x.group.visible = g.view === s.place && !x.gone;
        if (own) for (const o of [s.lead, s.helper]) o?.sim.mixer.update(dt);
        faceEach(dt);
      }
      lookFrame(dt);
    },
    tick() {
      rememberTick(), oldTick(), cakeTick();
      if (resting && resting.day !== dayNow()) resting.group.removeFromParent(), (resting = null);
      const s = now, l = g.sel;
      if (!s) {
        if (!g.on || cardOpen() || !g.ready() || !g.eventFree(l) || !l.present || g.shopping.shopOf(l)) return;
        const at = SCENE.first + seededDay(dayNow())() * SCENE.spread, m = g.minutes % 1440, key = keyOf(l.place) ?? (l.place === g.home ? 'street' : null);
        if (!key || (!forced && (state.day === dayNow() || m < at || hour() >= SCENE.to || hour() < SCENE.from))) return;
        // At home: in your street, or now and then at the shops.
        const where = l.place === g.home && seededDay(dayNow() + 99)() < 0.4 ? 'shops' : key;
        const def = forced ? SCENES.find((d) => d.id === forced) : choose(where, l.place === g.home);
        if (!def) return;
        const to = def.at[where] ? where : Object.keys(def.at)[0];
        forced = null;
        start(def, to);
        return;
      }
      banner();
      // Whoever goes there sees it.
      if (!s.staged && placeOf(s.key) && l.present && l.place === placeOf(s.key)) return void stage(s);
      if (!s.lead) {
        if (g.minutes > s.until && !s.staged) end();
        return;
      }
      const h = s.helper;
      if (s.state === 'waiting' && g.minutes > s.until) return leave();
      if (s.state === 'coming') {
        if (!h.present || (h.place !== s.place && h.doing?.offer.act !== 'travel' && !h.queue.length)) return (s.state = 'waiting'), (s.walked = false);
        if (h.place !== s.place) return;
        if (!s.walked) return h.doing?.offer.act === 'travel' ? undefined : walkOver(s);
        if (!h.doing && !h.queue.length) {
          // (The neighbour may still be on their way there too.)
          if (s.lead.sim.path.length && s.lead.sim.position.distanceTo(s.spot) > 0.8) return;
          if (h.sim.position.distanceTo(s.stand) < 1.3 && !cardOpen()) open(s);
          else if (g.minutes > (s.retry ?? 0)) (s.retry = g.minutes + 20), (s.state = 'waiting'), (s.walked = false);
        }
      }
      if (s.state === 'fun' && h.doing?.offer !== s.funOffer && !h.queue.some((q) => q.offer === s.funOffer) && !cardOpen()) solved(s);
      if (s.state === 'crossing' && [h, s.lead].every((o) => !o.doing && !o.queue.length) && !cardOpen()) solved(s);
      if (s.state === 'after' && !cardOpen() && (STAGES[s.def.id]?.over?.(s) ?? true) && g.minutes > s.until) end();
      // Gone home, or somewhere else entirely: over.
      if (s.state === 'after' && l.place !== s.place && !cardOpen()) end();
    }
  };
}
