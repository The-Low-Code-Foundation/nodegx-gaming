// The shopkeepers (round 22): one behind the counter of each shop. They greet whoever you look after when they come in,
// turn to them, chat (`talkKeeper`), take the money (`payKeeper`) and say thank you.
//   model   their body, in assets/extras/ (Male_… or Female_…: which motion capture they move with)
//   lines   how many things they have to say: strings.mjs `keeper.<shop>.1` and so on, a different one each time
// Where they stand is ../shops.mjs `keeperSpot`. Their other words: `keeper.<shop>` (who they are), `.hello`, `.thanks`.
import * as THREE from 'three';
import { SHOPS, FRONT, shopAt, keeperSpot } from '../shops.mjs';

export const KEEPERS = {
  rescue: { model: 'Female_Medical_02', icon: '👩‍⚕️', lines: 3 },
  clothes: { model: 'Female_Adult_04', icon: '👗', lines: 3 },
  homeStore: { model: 'Male_Wood_01', icon: '🛋️', lines: 3 },
  bakery: { model: 'Female_Chef_01', icon: '👩‍🍳', lines: 3 },
  plants: { model: 'Male_Gardener_01', icon: '👨‍🌾', lines: 3 }
};
export const KEEPER_OFFERS = {
  talk: { id: 'talkKeeper', act: 'interact', clip: 'mc_talk', talk: true, minutes: 10, gives: { social: 60, fun: 10 }, icon: '💬' },
  pay: { id: 'payKeeper', act: 'interact', clip: 'Interact', minutes: 2, gives: {}, free: false, offered: false, icon: '🪙' }
};
// What they do between customers, one after another.
const IDLE = ['mc_breathe', 'mc_idle', 'mc_lookAround', 'mc_idle2'];
const NEAR = 5, TURN = 0.7; // how far away they notice someone, and how far round they turn from facing the shop

export function makeKeepers(g) {
  const { t, toast } = g;
  const shops = () => g.places.shops;
  const act = (clip, minutes, more = {}) => ({ id: 'keepShop', act: 'self', clip, minutes, gives: {}, free: false, ...more });
  const crew = new Map(); // shop → { id, life, spot, turn, said, idle }
  let cast = null;

  // Loaded one after another, once there is a street of shops.
  async function load() {
    const ids = Object.keys(KEEPERS);
    cast ??= g.loadCast(ids.map((id) => ({ name: KEEPERS[id].model, url: `assets/extras/${KEEPERS[id].model}.glb` })));
    for (const [n, id] of ids.entries()) {
      const life = await g.person(110 + n, t(`keeper.${id}`), await (await cast).spawn(n));
      life.keeper = id;
      crew.set(id, { id, life, ...keeperSpot(id), said: 0, idle: n });
    }
  }
  const counterOf = (id) => shops()?.items.find((i) => i.use?.till && shopAt(i.obj.position)?.id === id) ?? null;
  const here = (id) => {
    const k = crew.get(id);
    return k?.life.present && !g.closed(id) ? k : null;
  };
  // A new thing to do, now: what they were at (standing about) stops.
  function perform(k, offer) {
    if (k.life.doing) k.life.stop('away');
    k.life.queue = [{ offer, item: null, by: 'self' }];
  }
  function say(id, key, vars = {}) {
    const k = here(id);
    if (!k) return false;
    toast(`${KEEPERS[id].icon} ${k.life.name}: “${t(key, vars)}”`);
    perform(k, act('mc_talk', 6, { talk: true }));
    return true;
  }

  // In their places while the shops are on the screen. The baker is out on the pavement during the fire, and away for
  // the rest of that day (scenes.mjs).
  function tick() {
    const p = shops(), seen = p && g.view === p;
    for (const k of crew.values()) {
      const l = k.life, shut = g.closed(k.id), want = seen && (!shut || g.fire());
      if (!want) {
        if (l.present) g.vanish(l);
        k.out = false;
        continue;
      }
      if (!l.present || shut !== !!k.out) {
        g.appear(l, p, false);
        k.out = shut;
        l.sim.position.copy(shut ? new THREE.Vector3(k.spot.x - 6.6, 0, FRONT + 3.1) : k.spot);
        l.sim.group.rotation.y = shut ? Math.PI : k.turn;
      }
      if (!l.doing && !l.queue.length) l.queue.push({ offer: act(IDLE[k.idle++ % IDLE.length], 14), item: null, by: 'self' });
    }
  }
  function frame(dt) {
    const p = shops();
    if (!p || g.view !== p) return;
    for (const k of crew.values()) {
      const l = k.life;
      if (!l.present || k.out || g.closed(k.id)) continue;
      l.sim.position.copy(k.spot);
      // The world waits while a card is open; whoever serves you goes on breathing.
      if (g.card && g.shopOf(g.sel) === k.id) l.sim.mixer.update(dt);
      const who = g.everyone.filter((o) => o !== l && !o.keeper && o.present && o.place === p && shopAt(o.sim.position)?.id === k.id && o.sim.position.distanceTo(k.spot) < NEAR)
        .sort((a, b) => (b === g.sel) - (a === g.sel) || a.sim.position.distanceTo(k.spot) - b.sim.position.distanceTo(k.spot))[0];
      const to = who ? Math.atan2(who.sim.position.x - k.spot.x, who.sim.position.z - k.spot.z) - k.turn : 0;
      const want = k.turn + THREE.MathUtils.clamp(Math.atan2(Math.sin(to), Math.cos(to)), -TURN, TURN), d = want - l.sim.group.rotation.y;
      l.sim.group.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 3);
    }
  }

  return {
    load, tick, frame, say, counterOf, here,
    // Someone has come in: a wave, and once a day a few words.
    greet(id, l) {
      const k = here(id);
      if (!k) return;
      perform(k, act('mc_wave', 3));
      if (k.greeted === g.day()) return;
      k.greeted = g.day();
      toast(`${KEEPERS[id].icon} ${k.life.name}: “${t(`keeper.${id}.hello`, { name: l.name })}”`);
    },
    // After a chat: something they know.
    tell(id) {
      const k = here(id);
      if (k) say(id, `keeper.${id}.${(k.said++ % KEEPERS[id].lines) + 1}`);
    },
    thank: (id) => say(id, `keeper.${id}.thanks`),
    head: (id) => (here(id) ? `<div class="with">${KEEPERS[id].icon} ${t(`keeper.${id}`)}</div>` : '')
  };
}
