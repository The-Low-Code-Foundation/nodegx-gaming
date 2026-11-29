// The fighter seat: into one of the hangar's fighters, launched down the lane, flown, and back aboard (fighter.mjs
// flies her, approach.mjs is the lane home, cockpit.mjs her screens). Here: getting in and out, her keys, and her
// instruments each frame (the HUD and the screens, the prompt, and the panel from the chase view).

import * as THREE from 'three';

const PROMPTS = {
  launch: { key: '', label: 'Launching: the lane runs you out through the bay' },
  landing: { key: '', label: 'Flight control has you: bringing you in' },
  turn: { key: '', label: 'On the pad: turning you round for the next launch' },
  wrecked: { key: '', label: 'She is breaking up' }
};
// A frigate's fighter (rider.mjs): out of her bay under the frigate's belly, and back up into it.
const RIDER = {
  launch: { key: '', label: 'The clamps are off: dropping clear of the bay' },
  landing: { key: '', label: 'Her bay crew have you: bringing you up into the bay' }
};
const _p = new THREE.Vector3();
const _f = new THREE.Vector3();
const RESCUE = {}; // the rescue craft on her way (rescue.mjs `mark`)
/** Low enough on the drive's propellant or the jets' gas to want a rescue craft: under a fifth of either. */
const low = (fl) => fl.prop.main < fl.S.tank.main * 0.2 || fl.prop.rcs < fl.S.tank.rcs * 0.2;
const range = (d) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(2)} km`);

/** How a landing you flew yourself went: speed and how far off the line when flight control caught you. */
function grade(l) {
  const word = l.speed < 6 && l.off < 1.5 ? 'Textbook.' : l.speed < 9 && l.off < 3 ? 'Good landing.' : 'Firm, but down.';
  return `Landed: ${l.speed.toFixed(1)} m/s, ${l.off.toFixed(1)} m off the line. ${word}`;
}

export class FighterSeat {
  constructor(G) {
    this.G = G;
  }

  /** Into fighter `i`: her lane, her screens, and flight control opens the bay for a pilot in a seat. With `rider`
   *  (fleet.mjs `riderOf`), a frigate's fighter in her bay instead: no lane, no doors. */
  board(i, rider = null) {
    const { fighter, approach, cockpit, setMode, doors } = this.G;
    fighter.board(i, rider);
    this.G.guns.fdmg?.attach(fighter.obj); // her own damage, clean or not (fighter-damage.mjs)
    if (!rider) approach.setPad(fighter.home.pos.z, fighter.out);
    cockpit.attach(fighter.obj);
    setMode('fighter');
    if (!rider) doors.setBay(1);
  }

  /** Out of her on the pad, beside her: in the airless hangar, at her grab frame on the end of her spur of the gangway,
   *  facing her (the Floater takes the frame's bar for you). */
  leave() {
    const { fighter, cockpit, setMode, walk, deckOf } = this.G;
    const rider = fighter.rider;
    if (rider) {
      // Up through the hatch over her canopy, into her frigate (fleet.mjs `climbUp`: across to the frigate's page).
      const why = rider.why();
      if (why) return this.G.say?.(`The hatch stays shut while ${why}.`);
      return this.G.fleet?.climbUp(rider.craft);
    }
    cockpit.detach();
    this.G.skua?.reset(); // a Skua: back to her pilot's seat next time (skua-crew.mjs)
    const s = fighter.leave();
    setMode('walk');
    walk.goDeck(deckOf('hangar') ?? 3, s.x, s.z, s.yaw);
  }

  key(code) {
    const { fighter, body, doors } = this.G;
    if (code === 'KeyV') fighter.view = fighter.view === 'cockpit' ? 'chase' : 'cockpit';
    else if (code === 'KeyM') fighter.toggleMouse();
    else if (code === 'KeyK') fighter.debugRefill(); // (with ?debug: T, Y, B and U are the target's now: targeting.mjs)
    else if (code === 'KeyQ' && fighter.flying && fighter.skua) this.G.skua?.gunner ? this.G.say?.('The Mattocks are the pilot\'s: Tab forward to her seat.', 3) : this.G.guns.fireMattock(); // a Mattock at the locked part
    else if (code === 'KeyQ' && fighter.flying) this.G.guns.fireMissile(); // a heat-seeker off the rail
    else if (code === 'KeyG' && fighter.flying) this.G.guns.dropFlares(); // a pair of flares
    else if (code === 'Digit1' && fighter.flying) this.G.rescue?.call('tanker'); // run dry: the tanker comes to you
    else if (code === 'Digit2' && fighter.flying) this.G.rescue?.call('tug'); // or the tug tows you home
    else if (code === 'KeyE') {
      if (fighter.phase === 'seated' && fighter.rider) this.leave(); // across to her frigate's page
      else if (fighter.phase === 'seated') this.G.fadeThen(() => this.leave());
      else if (fighter.canLand(body.vel) && !fighter.towed) {
        if (!fighter.rider) doors.setBay(1);
        fighter.land();
      }
    }
  }

  /** The camera and her instruments. */
  frame(dt) {
    const crew = this.G.skua;
    if (crew?.gunner) {
      // A Skua's gunner: the ball's cab and its sight (skua-crew.mjs); her pilot's screens are his.
      crew.placeCamera(this.G.camera, dt);
      this.G.camera.updateMatrixWorld();
      crew.drawSight(this.G.camera);
      return this.gunnerLine();
    }
    crew?.drawSight(null);
    this.G.fighter.placeCamera(this.G.camera, dt);
    this.instruments(dt);
  }

  /** In a Skua's turret: the line at the top and the prompt. */
  gunnerLine() {
    const { fighter, hud, cockpit, body } = this.G, crew = this.G.skua;
    cockpit.hide();
    hud.mode('fighter', 'skuaGunner');
    hud.helmEl.hidden = true;
    hud.where(`Skua · gunner · ${fighter.flying ? `the mouse lays the guns, click fires · pilot: ${crew.note || 'flying'}` : 'on the pad'} · Tab: the pilot's seat`);
    if (fighter.phase === 'seated') hud.use({ key: 'Tab', label: 'Forward to the pilot\'s seat to launch' });
    else if (fighter.flying && crew.note === 'coming home' && fighter.canLand(body.vel)) hud.use({ key: '', label: 'Your pilot is handing over to flight control' });
    else hud.use(null);
  }

  instruments(dt) {
    const { L, C, fighter, hud, body, approach, cockpit, guns, camera, doors, blenderFighters } = this.G;
    const ph = fighter.phase;
    hud.mode(fighter.flying ? 'fighter' : 'pad', fighter.skua ? (fighter.flying ? 'skua' : 'skuaPad') : undefined);
    // From the cockpit the HUD and the screens carry it all; from behind her, the panel at the side does.
    hud.helmEl.hidden = !(fighter.flying && (fighter.view === 'chase' || !blenderFighters));
    const fl = fighter.flight, R = fighter.rider;
    const kind = fighter.skua ? 'Skua' : 'Fighter';
    hud.where(fighter.flying ? `${kind} · ${fl.assistOn ? 'attitude hold: the mouse moves the aim' : 'hold off: your hand on the valves'} · mouse ${fighter.mouseMode}` : ph === 'landing' ? (R ? `Fighter · rising into the ${R.name}'s bay` : `${kind} · on approach`) : ph === 'wrecked' ? `${kind} · breaking up` : R ? `Fighter · in the ${R.name}'s bay` : `${kind} · in the hangar`);
    const ref = R ? R.vel() : body.vel; // what "matched" means: her frigate's velocity, or the carrier's
    if (ph === 'seated' && R) {
      const why = R.why();
      hud.use(fighter.refuelT > 0 ? { key: '', label: `The ${R.name}'s crew are topping up your tanks` } : !fl.online ? { key: '', label: 'The drive is spinning up' } : why ? { key: '', label: `Clamped in: ${why}` } : { key: 'W', label: 'Drop clear of the bay (hold) · E: up through the hatch' });
    } else if (R && RIDER[ph]) hud.use(RIDER[ph]);
    else if (ph === 'flying' && R) hud.use(this.G.rescue?.prompt() ?? (fighter.canLand(body.vel) ? { label: `Hand over: the ${R.name} brings you up into her bay` } : low(fl) ? { key: '1 / 2', label: `${fl.dryMain ? 'Fuel dry' : 'Fuel low'}: 1 calls the tanker, 2 a tug to tow you home` } : null));
    else if (ph === 'seated' && fighter.held) hud.use({ key: '', label: `Under repair, no launch: ${fighter.held}` });
    else if (ph === 'seated') hud.use(fighter.refuelT > 0 ? { key: '', label: 'The deck crew are topping up your tanks' } : !fl.online ? { key: '', label: 'The drive is spinning up' } : doors.openOn(L.fighters[fighter.index]?.side) ? { key: 'W', label: 'Launch (hold)' } : doors.sides?.[L.fighters[fighter.index]?.side === 'starboard' ? 'e' : 'w']?.jammed ? { key: '', label: 'The bay door on your side is jammed: the damage control party is on it' } : { key: '', label: 'Flight control is opening the bay doors' });
    else if (ph === 'flying' && fighter.skua && guns.mlock?.locked && guns.railsOf?.(fighter.obj)?.rails?.some(Boolean)) hud.use({ key: 'Q', label: `Fire a Mattock at the ${guns.mlock.part?.name?.toLowerCase() ?? guns.mlock.foe?.name ?? 'target'}` });
    else if (ph === 'flying') hud.use(this.G.rescue?.prompt() ?? (fighter.canLand(body.vel) && !approach.state.inLane ? { label: 'Hand over: flight control brings you in' } : low(fl) ? { key: '1 / 2', label: `${fl.dryMain ? 'Fuel dry' : 'Fuel low'}: 1 calls the tanker, 2 a tug to tow you home` } : null));
    else if (ph === 'turn' && fighter.lastLanding?.manual) hud.use({ key: '', label: grade(fighter.lastLanding) });
    else hud.use(PROMPTS[ph] ?? null);
    const lane = approach.state;
    const gate = fighter.gateWorld(_p);
    const rel = _f.copy(fighter.body.vel).sub(ref);
    const to = gate.clone().sub(fighter.obj.getWorldPosition(new THREE.Vector3()));
    const dist = to.length();
    const closing = dist > 0.1 ? rel.dot(to) / dist : 0;
    if (fighter.flying) hud.helm(fl, { dist, closing, ref });
    if (!fighter.obj) return cockpit.hide();
    // Where to fly: down the lane once you are on it, to its far ring until then.
    const entry = approach.pointAt(approach.len);
    const entryDist = entry.distanceTo(fighter.obj.getWorldPosition(new THREE.Vector3()));
    // A frigate's fighter flies to the gate under her bay: no lane.
    const aim = R ? { point: gate, label: `${R.name.toUpperCase()} ${range(dist)}` } : lane.inLane ? { point: approach.pointAt(Math.max(0, lane.along - 80)), label: `BAY ${range(dist)}` } : { point: entry, label: `LANE ${range(entryDist)}` };
    cockpit.frame(dt, {
      fighter, carrier: R ? { vel: ref } : body, C, lane: R ? null : lane, approach: R ? null : approach, camera, aim, bayDist: dist, closing, entryDist, rider: R ? { name: R.name, why: R.why() } : null,
      cockpit: fighter.view === 'cockpit', bayOpen: R ? true : doors.openOn(L.fighters[fighter.index]?.side), pad: fighter.index + 1,
      tg: fighter.flying ? this.G.targeting : null, armed: fighter.flying && !!this.G.targeting?.list.some((c) => c.side === 'foe' && c.range < 6000), rounds: guns.rounds, roundsMax: L.weapons.fighter?.rounds,
      missiles: fighter.skua ? null : guns.rails, flares: guns.myFlares, lock: fighter.flying && !fighter.skua ? guns.lock : null,
      mattock: fighter.skua ? { lock: fighter.flying ? guns.mlock : null, K: fighter.S.mattock, ...guns.railsOf(fighter.obj) } : null, lockName: guns.lockName(), seeing: guns.seeing, warn: fighter.flying ? guns.warn : null,
      hull: guns.fhull != null ? guns.fhull / (guns.fdmg?.hull ?? L.weapons.fighter.hull) : 1, damage: guns.fdmg, jammed: guns.time - (guns.jammedT ?? -9) < 0.6,
      rescue: fighter.flying ? this.G.rescue?.mark(RESCUE) : null
    });
  }
}
