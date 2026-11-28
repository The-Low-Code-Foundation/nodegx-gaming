// Possession (design/COMMAND.md phase 3): you are the ship's command, and you go into any of her crew. From their card
// in the ship view (ship-view.mjs), "Go into them" puts you in first person where they are, doing what they were
// doing: on their feet or floating where they stood, at the helm if the helm is theirs, in the turret if they are on
// the gun. Their body is hidden while you are in it (you are them), your arms take their body, department and clothes
// (arms.mjs `wear`, through `look()`), and the system that drew them keeps them as theirs (watch.mjs and life.mjs
// leave a possessed person alone: `m.possessed`).
//
// Letting go hands them back where you stand: their body shows again there, and they go back to their own spot by
// themselves, walking over if it is in the same room and they walk, else as soon as you cannot see them (the routine's
// own rule: nobody changes in front of you). Out of a seat first: the turret's hatch, beside the helm, beside her
// fighter's pad. A fighter that is flying can't be let go of: bring her in first.
//
// Tab between the ship view and the person you are in; Backspace back to the last person you were in. Someone aboard
// another ship is reached through the crossing (main.mjs `cross`, the airlock card): her page loads with
// `?possess=<key>`, and `arrive()` there goes into them once they are aboard.
//
// A fighter pilot of the space map's flights (fleet.mjs, `e.craft`) has no body to stand in: going into them is into
// her cockpit, on her pad or out where she flies (the real fighter takes her over from the cheap model). Out of her
// while she flies (Tab to a view, or let go) hands her back to her flight's orders; Tab comes back into her.
//
// A hand of a small ship out on a space walk (eva.mjs, design/COMMAND.md phase 8: the roster's seat `eva`) is gone
// into in their suit, where they are out there; letting go of them there hands them back to their own walk (they bring
// in what they were after and come in by themselves), and the view goes to the ship view.
//
// It draws no random numbers and does nothing until you go into someone, so the scripted checks do not move.

import * as THREE from 'three';
import { floatIn } from './floating.mjs';

const SEEN = 28; // metres: as the routine's (watch.mjs), someone this close on your deck is in your sight
const WALK_BACK = 14; // metres: within this, in the same room, they walk back to their spot
const _to = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0); // a body's middle, over its feet (world up: near enough for a marker)
/** The views over everyone (the ship view, the space map): not a seat of anyone's. */
export const overview = (mode) => mode === 'cutaway' || mode === 'space';

export class Possession {
  /** `G` the game in hand (main.mjs). `ctx`: `roster` (roster.mjs), `seats` ({ walk, helm, gun, fighter }),
   *  `cross(entry)` (to another ship), `say(text)`. */
  constructor(G, { roster, seats, cross, say }) {
    Object.assign(this, { G, roster, seats, cross, say });
    this.cur = null; // { key, e, m, home, mode }: who you are in, where they came from, the seat you were in
    this.last = null; // the key of the last person you were in before (or, let go, the one you let go of)
    this.away = []; // people let go away from their spot: { m, home, I }
  }

  /** Who you are in, or null. */
  get who() {
    return this.cur?.e ?? null;
  }

  /** Into entry `e` (roster.mjs). `now`: without the fade (a page that has just loaded). */
  into(e, { now = false } = {}) {
    const { G } = this;
    if (!e) return false;
    if (e.ship) return this.cross(e), true;
    if (e.bodiless) return this.say(`${e.name} is not drawn aboard just now (${e.doing ?? 'off watch'}): pick someone you can see.`), false;
    if (this.cur?.key === e.key) {
      if (overview(G.mode())) this.resume();
      return true;
    }
    if (e.craft) {
      const why = G.fleet?.canBoard(G.fleet.craft(e.craft));
      if (why !== null) return this.say(why ?? 'No such craft.'), false;
    } else if (!e.m?.root.parent) return this.say(`${e.name ?? e.job} is not aboard yet.`), false;
    if (G.fighter?.flying && this.cur?.mode === 'fighter' && !G.fleet) return this.say('She is flying: bring her in before you take control of someone else.'), false;
    const go = () => {
      if (this.cur) this.release();
      this.take(e);
    };
    if (now || G.fading) go();
    else G.fadeThen(go);
    return true;
  }

  /** Back into the one you are in, from a view (Tab): their seat as it was. A fighter that flew on without you while
   *  you looked (fleet.mjs `swapOut`) is taken back. */
  resume() {
    const { G } = this, c = this.cur;
    if (!c) return false;
    if (c.mode === 'fighter' && !G.fighter?.obj) {
      const craft = c.e.craft ? G.fleet?.craft(c.e.craft) : G.fleet?.yours;
      const why = craft ? G.fleet.board(craft) : 'Her fighter is not there.';
      if (why) return this.say(why), false;
      return true;
    }
    G.setMode(c.mode);
    return true;
  }

  /** Back to the last person you were in (Backspace). */
  back() {
    if (!this.last) return this.say('Nobody to go back to yet: take control of someone from the ship view (Tab).'), false;
    if (this.cur?.key === this.last) return this.into(this.cur.e);
    const e = this.roster.find(this.last);
    if (!e) return this.say('They are not aboard now.'), false;
    return this.into(e);
  }

  /** Lets go of whoever you are in: they carry on by themselves. Returns false if you can't let go here. */
  letGo() {
    if (!this.cur) return false;
    if (this.G.fighter?.flying && this.cur.mode === 'fighter' && !this.G.fleet) return this.say('She is flying: bring her in (E near the bay) before you hand her back.'), false;
    const name = this.cur.e.name ?? this.cur.e.job;
    this.release();
    this.say(`You let go of ${name}: they carry on by themselves.`);
    return true;
  }

  // --- going in ---

  take(e) {
    const { G } = this, m = e.m;
    if (e.craft) {
      // A fighter's pilot: into her cockpit (fleet.mjs `board`), on her pad or out where she flies.
      this.cur = { key: e.key, e, m: null, home: null, mode: 'fighter' };
      const why = G.fleet.board(G.fleet.craft(e.craft));
      if (why) return (this.cur = null), this.say(why);
      this.say(`You are ${e.name}, ${e.job.toLowerCase()}. Tab: the ship view, then the space map · Backspace: the last person you were in.`);
      return;
    }
    // Their own spot: `g` the group they stand in (a deck's, a drum segment's), and how they stood there. (Let go and
    // not back there yet: the spot they were on their way to.)
    const walkHome = e.seat === 'eva' && G.eva?.w?.home; // outside: their post is where they left it, not where they float
    const home = this.away.find((a) => a.m === m)?.home ?? (walkHome ? { g: walkHome.g, pos: walkHome.pos.clone(), yaw: walkHome.rot, pose: walkHome.pose, deck: m.deck, room: m.room } : null) ?? {
      g: m.root.parent, pos: m.root.position.clone(), yaw: m.root.rotation.y, pose: m.pose, deck: m.deck, room: m.room,
      route: m.route, leg: m.leg, once: m.once
    };
    this.cur = { key: e.key, e, m, home, mode: 'walk' };
    m.possessed = true;
    m.root.visible = false;
    this.away = this.away.filter((a) => a.m !== m);
    // What they wear is what you wear: the uniform, the duty suit, or the heavy suit in the airless hangar.
    if (G.ship) G.ship.suit = m.outfit !== 'uniform';
    const seat = e.seat;
    if (seat === 'eva') {
      // Out on a space walk (eva.mjs): into their suit, out there.
      this.cur.mode = 'eva';
      G.eva.takeOver();
    } else if (seat === 'helm') {
      G.walk.goDeck(G.helmDeck, G.L.helm.at[0], G.L.helm.at[1], 0);
      // Riding along with the crew's pilot, you take the controls (pilot.mjs): her plan ends, yours begins.
      if (G.pilot?.busy) G.pilot.abort('taken over');
      this.cur.mode = 'helm';
      G.setMode('helm');
    } else if (seat === 'gun') {
      const t = G.guns.turrets[0], fr = t.spec.from;
      G.walk.goDeck(fr.deck, fr.at[0], fr.at[1], fr.yaw ?? 0, fr.seg);
      this.cur.mode = 'gun';
      this.seats.gun.man(t);
    } else {
      const seg = G.C.isDrum?.(m.deck) ? (e.seg ?? m.room?.seg ?? 0) : undefined;
      G.walk.goDeck(m.deck, m.root.position.x, m.root.position.z, m.root.rotation.y, seg);
      G.walker.floater?.reset?.();
      G.setMode('walk');
    }
    this.say(`You are ${e.name ?? `the ${e.job.toLowerCase()}`}${e.name ? `, ${e.job.toLowerCase()}` : ''}. Tab: the ship view · Backspace: the last person you were in.`);
  }

  // --- letting go ---

  /** Out of the seat you are in, without changing the view (you may be looking at the ship view). */
  outOfSeat() {
    const { G } = this, mode = overview(G.mode()) ? this.cur.mode : G.mode();
    if (mode === 'eva') {
      this.G.eva?.handBack(); // they carry on out there by themselves (eva.mjs)
    } else if (mode === 'gun') {
      const gs = this.seats.gun;
      gs.cancelExit?.();
      gs.entering = null;
      const s = G.guns.leave();
      if (s) G.walk.goDeck(s.deck, s.at[0], s.at[1], s.yaw ?? G.walker.yaw, s.seg);
    } else if (mode === 'helm') {
      G.walk.goDeck(G.helmDeck, G.L.helm.at[0], G.L.helm.at[1] + 1.4, 0);
    } else if (mode === 'fighter' && G.fighter?.flying && G.fleet) {
      G.fleet.swapOut(); // she flies on, her flight's orders (fleet.mjs)
    } else if (mode === 'fighter' && G.fighter?.obj && !G.fighter.flying) {
      G.cockpit?.detach();
      const s = G.fighter.leave(); // null out of a frigate's fighter in her bay: her pilot has no body on this ship
      if (s) G.walk.goDeck(G.deckOf('hangar'), s.x, s.z, s.yaw);
    }
    return mode;
  }

  /** Hands the one you are in back: their body where you stand (or at their own spot, if you left them in a seat that
   *  is theirs), and the view stays as it is (ship view) or goes to walking. */
  release() {
    const { G } = this, c = this.cur;
    if (!c) return;
    const was = this.outOfSeat();
    const m = c.m, h = c.home;
    this.cur = null;
    this.last = c.key; // Backspace (and Tab from the ship view) comes back to them
    if (!m) {
      // A pilot: nobody to stand anywhere. Out of the cockpit to the space map (or the view you are in).
      if (!overview(G.mode())) G.setMode(G.fleet ? 'space' : 'cutaway');
      return;
    }
    m.possessed = false;
    if (was === 'eva' && G.eva?.w?.m === m) {
      // Left out there on their walk: their body stays hidden (their suit is what is drawn) until they come in.
      if (!overview(G.mode())) G.setMode('cutaway');
      else G.setBefore('walk');
      return;
    }
    m.root.visible = true;
    if (!overview(G.mode())) G.setMode('walk');
    else G.setBefore('walk');
    if (!m.root.parent) return; // taken off by their own system while you were in them
    const { walk, walker } = G;
    const I = walk.drumNow?.I ?? walker.interior;
    const strange = walk.hubNow || walk.swing || walk.ride || walk.climb;
    // Their own seat (the helmsman at the helm, the gunner on the gun): back at their own spot.
    if (strange || !I || (c.e.seat && c.e.seat === was) || (I.group === h.g && walker.pos.distanceTo(h.pos) < 0.6)) return this.home(m, h);
    // Where you stand.
    I.group.add(m.root);
    m.root.position.set(walker.pos.x, I.floorY, walker.pos.z);
    m.root.rotation.y = walker.yaw;
    m.deck = walk.placeNow();
    floatIn(m, G.C.rooms.get(walk.roomNow()) ?? h.room);
    Object.assign(m, { route: null, once: false, arrived: false });
    m.play('idle');
    const a = { m, home: h, I };
    // In the same room, on their feet: they walk back over (`frame`), and settle into their pose there.
    if (I.group === h.g && !m.float && !h.route && walker.pos.distanceTo(h.pos) < WALK_BACK && walk.roomNow() === h.room?.id) {
      m.play('walk');
      a.walking = true;
    }
    this.away.push(a);
  }

  /** Puts `m` back at their own spot `h`. */
  home(m, h) {
    if (!h.g) return;
    h.g.add(m.root);
    m.root.position.copy(h.pos);
    m.root.rotation.y = h.yaw;
    m.deck = h.deck;
    floatIn(m, h.room);
    Object.assign(m, { route: h.route, leg: h.leg ?? 1, once: h.once ?? false, arrived: false });
    m.play(h.route ? 'walk' : h.pose ?? 'idle');
  }

  // --- each frame ---

  /** Every frame: the seat you are in (so Tab comes back to it), and the people let go going back to their spots. */
  frame(dt) {
    const { G } = this, mode = G.mode();
    if (this.cur && !overview(mode)) this.cur.mode = mode;
    if (!this.away.length) return;
    const you = { deck: mode === 'walk' ? G.walk.placeNow() : null, p: G.walker.pos };
    for (const a of [...this.away]) {
      const m = a.m;
      // Someone else has moved them (their routine, a room's day) or taken them off: theirs again.
      if (m.possessed || m.root.parent !== a.I.group) {
        this.away.splice(this.away.indexOf(a), 1);
        continue;
      }
      const seen = (mode === 'walk' && you.deck === m.deck && m.root.position.distanceTo(you.p) < SEEN) || G.shipView?.following === m;
      if (a.walking) {
        // On their way while they are drawn; not drawn (a drum seen from the ship view), they are simply back as soon
        // as you can't see them. (Their clips are played by their own system: crew.mjs `tickCrew`, career.mjs.)
        const drawn = G.C.isDrum?.(m.deck) ? mode === 'walk' && G.walk.drumNow?.I.deck.id === m.deck : !!G.C.decks.get(m.deck)?.group.visible;
        if (drawn && this.walkBack(m, a.home.pos, dt)) {
          this.home(m, a.home);
          this.away.splice(this.away.indexOf(a), 1);
        } else if (!drawn && !seen) {
          this.home(m, a.home);
          this.away.splice(this.away.indexOf(a), 1);
        }
        continue;
      }
      if (seen) continue;
      this.home(m, a.home);
      this.away.splice(this.away.indexOf(a), 1);
    }
  }

  /** One step of `m` walking to `to` (in their group's frame), turning to face it first as the crew do (crew.mjs
   *  `tickCrew`). True once there. */
  walkBack(m, to, dt) {
    const d = _to.copy(to).sub(m.root.position).setY(0), len = d.length();
    if (len < 0.15) return true;
    let turn = Math.atan2(-d.x, -d.z) - m.root.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    m.root.rotation.y += Math.sign(turn) * Math.min(Math.abs(turn), dt * 2.5);
    if (Math.abs(turn) < 0.5) m.root.position.addScaledVector(d.normalize(), Math.min(len, m.speed() * dt));
    return false;
  }

  /** What your arms wear (arms.mjs `wear`) while you are in someone: their body and department, in what you wear now. */
  look() {
    const m = this.cur?.m;
    if (!m) return null;
    const { ship } = this.G;
    if (this.G.mode() === 'eva') return { you: { body: m.name, skin: null }, dept: m.dept ?? 'crew', outfit: 'vac', helmet: true };
    return { you: { body: m.name, skin: null }, dept: m.dept ?? 'crew', outfit: ship?.suit === false ? 'uniform' : 'duty', helmet: !!ship?.helmet };
  }

  /** Where entry `e` is in the world: their body, or for the one you are in, where you are (in her fighter, she). */
  worldOf(e, out = new THREE.Vector3()) {
    const { G } = this;
    if (e.craft) return G.fleet?.craft(e.craft)?.pos(out) ?? null;
    if (this.cur?.key === e.key) {
      if (this.cur.mode === 'fighter' && G.fighter?.obj) return G.fighter.obj.getWorldPosition(out);
      if (this.cur.mode === 'eva' && G.eva?.w) return G.eva.worldPos(out);
      const I = G.walk.drumNow?.I ?? G.walker.interior;
      return I ? I.group.localToWorld(out.copy(G.walker.pos).setY(I.floorY + 1)) : null;
    }
    return e.m?.root.parent ? e.m.root.getWorldPosition(out).add(UP) : null;
  }

  info() {
    return { in: this.cur?.key ?? null, mode: this.cur?.mode ?? null, last: this.last, away: this.away.length };
  }
}
