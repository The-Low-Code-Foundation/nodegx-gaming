// The CIC's picture of a raid seen coming (design/COMMAND.md phase 1, "Seen coming"), and the time it gives you.
//
// A raid starts a long way out (weapons/raid.mjs `farOff`): a drive plume picked up 150 to 280 km off, already
// closing. From then on this file is the combat information centre watching it:
//
// - The track: its bearing (from her bow, round to starboard, in her own frame), elevation, range, closing speed, what
//   it is doing (burning, coasting, turning over, braking), and the time to weapons range (`approach.weapons`, the
//   longest reach either side has), reckoned as if it flies the usual plan from here (raid.mjs `approachEta`: a raider
//   that flips late beats the reckoning). A trail of where it has been, for the plots.
// - Its classification firms up as it closes: UNK DRIVE, then (inside `approach.classify`, or after `classifyT`
//   seconds of track) RAIDER, a Rook-class corvette. The raider's `label` follows it, so fire control, the helm's
//   sight and the plots say what the CIC knows.
// - The calls (content/announcements/contact-*.json, the bridge's talker on the command's nets): the new contact, its
//   classification, its turnover, the time to weapons range as it passes each of `approach.calls`, an overshoot, and
//   in weapons range. Subtitles only until they are recorded.
// - General quarters: Y, yours to call any time a contact is up (integrity.mjs `quarters`). With nobody having called
//   it, the captain does `approach.gq` seconds out.
// - Time compression: `.` faster and `,` slower, through `WARP.levels`, while nothing is in weapons range: no foe
//   inside it, nothing in flight, and the reckoned time to weapons range more than `WARP.clear` seconds. It drops back
//   to 1× by itself, and says why. main.mjs runs the extra time as more steps of the simulation (`steps()`), drawn once.
//
// A raid started near (`?near=1`, the scripted checks) has no approach: none of this runs, so those raids say and do
// exactly what they did. Nothing here draws a random number. `__carrier.contacts` (`info()`).

import * as THREE from 'three';

/** Time compression: the levels; the longest step of the simulation (s); the most steps a frame; and how near (in
 *  seconds of the reckoned approach) a contact may come before it stops. */
export const WARP = { levels: [1, 2, 5, 10, 20], step: 0.1, steps: 8, clear: 30 };

const CLASS = { raider: 'Rook-class corvette' };
const _l = new THREE.Vector3(), _q = new THREE.Quaternion();

/** "212 kilometres", "8.5 kilometres", "900 metres". */
export const spokenRange = (m) => (m >= 20000 ? `${Math.round(m / 1000)} kilometres` : m >= 1000 ? `${(m / 1000).toFixed(1).replace(/\.0$/, '')} kilometres` : `${Math.round(m / 50) * 50} metres`);
/** "1.4 kilometres a second", "600 metres a second". */
export const spokenSpeed = (v) => (Math.abs(v) >= 1000 ? `${(Math.abs(v) / 1000).toFixed(1).replace(/\.0$/, '')} kilometres a second` : `${Math.round(Math.abs(v) / 10) * 10} metres a second`);
/** "3 minutes", "2 minutes 30 seconds", "40 seconds". */
export function spokenTime(s) {
  if (s < 60) return `${Math.max(5, Math.round(s / 5) * 5)} seconds`;
  const r = Math.round(s / 10) * 10, m = Math.floor(r / 60), k = r % 60;
  return `${m} minute${m > 1 ? 's' : ''}${k ? ` ${k} seconds` : ''}`;
}
const clock = (s) => (s == null ? '—' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);
const km = (m) => (m >= 10000 ? `${Math.round(m / 1000)} km` : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);

export class Contacts {
  /** `G` the game in hand (main.mjs), `guns` the weapons (the raider), `ship` the integrity (general quarters), `dc`
   *  the card's lines, `el` the contact card's element. */
  constructor(G, { guns, ship, dc, el = null }) {
    Object.assign(this, { G, guns, ship, dc, el });
    this.C = guns.C;
    this.bus = this.C.bus;
    this.track = null; // the raid being watched
    this.tracks = 0; // how many this page has had (its track number)
    this.warp = 1; // the time compression asked for
    this.why = null; // why it is held at 1× now, or null
    this.drawT = 0;
    this.bus?.on('raider-turnover', () => this.turnover());
    this.bus?.on('raider-overshoot', (e) => this.overshoot(e));
    this.bus?.on('raider-arrived', () => this.track && (this.track.arrived = true));
  }

  get K() {
    return this.guns.W.raider?.approach;
  }

  // --- each frame (simulation time) ---------------------------------------------------------------------------------

  frame(dt) {
    const R = this.guns.raider, K = this.K;
    const live = R && !R.gone && !R.dead && !R.target;
    if (live && R !== this.track?.R && R.approach) this.begin(R);
    const T = this.track;
    if (T && T.R !== R) this.end();
    else if (T && !live) this.end();
    if (this.track) this.watch(dt, K);
    this.warpFrame();
    if ((this.drawT -= dt) <= 0) (this.drawT = 0.25), this.draw();
  }

  /** A new contact: the CIC has it. */
  begin(R) {
    this.tracks++;
    this.track = { R, n: this.tracks, t: 0, known: false, said: new Set(), trail: [], trailT: 0, rangeWas: null, closing: 0, eta: null, etaT: 0, arrived: false, inRange: false, gq: false };
    this.measure(this.track, 0);
    this.say('contact-new', `New contact, bearing ${this.track.brg}: ${km(this.track.range)}, closing ${km(this.track.closing)}/s. Unknown drive.`);
  }

  end() {
    const T = this.track;
    this.track = null;
    if (T && !T.R.dead && T.R.approach && T.R.gone) this.dc?.say(null, 'The contact is gone from the plot.', 0, 4);
  }

  /** Where the track is now, from her: bearing, elevation, range, closing speed. */
  measure(T, dt) {
    const R = T.R, C = this.C;
    const local = _l.subVectors(R.obj.position, C.obj.position).applyQuaternion(_q.copy(C.obj.quaternion).invert());
    T.local = local.clone();
    T.range = local.length();
    T.brgDeg = (Math.atan2(local.x, -local.z) * (180 / Math.PI) + 360) % 360;
    T.brg = String(Math.round(T.brgDeg) % 360).padStart(3, '0');
    T.elev = Math.atan2(local.y, Math.hypot(local.x, local.z)) * (180 / Math.PI);
    // Closing: the range's rate, smoothed (what the CIC measures; the raider's own velocity is not given to it).
    if (T.rangeWas != null && dt > 0) T.closing += ((T.rangeWas - T.range) / dt - T.closing) * Math.min(1, dt * 2);
    else T.closing = -R.rel.dot(_l.subVectors(R.obj.position, C.obj.position).normalize()); // first sight: its Doppler
    T.rangeWas = T.range;
  }

  watch(dt, K) {
    const T = this.track, R = T.R, A = R.approach;
    T.t += dt;
    this.measure(T, dt);
    // The trail: where it has been, every few seconds, in her frame.
    if ((T.trailT -= dt) <= 0) {
      T.trailT = 3;
      T.trail.push(T.local.clone());
      if (T.trail.length > 80) T.trail.shift();
    }
    // What it is doing, as the CIC sees it.
    T.doing = !A ? 'on its passes' : { burn: 'burning', coast: 'coasting', flip: 'turning over', brake: 'braking', over: 'braking, past us' }[A.ph];
    // The time to weapons range, reckoned twice a second.
    if ((T.etaT -= dt) <= 0) {
      T.etaT = 0.5;
      T.eta = this.guns.approachEta(R, K.weapons).weapons;
    }
    // Classified as it closes.
    if (!T.known && (T.range < K.classify || T.t > K.classifyT)) {
      T.known = true;
      R.label = 'RAIDER';
      this.say('contact-classified', `Contact classified: raider, a ${CLASS.raider}. Weapons range in ${T.eta != null ? clock(T.eta) : '—'}.`, { cls: `a ${CLASS.raider}` });
    }
    // The time to weapons range, called as it passes each mark.
    if (T.known && T.eta != null) for (const s of K.calls) if (T.eta <= s && T.eta > s - 15 && !T.said.has(`eta${s}`)) {
      T.said.add(`eta${s}`);
      this.say('contact-closing', `Raider bearing ${T.brg}, ${km(T.range)}, closing ${km(Math.abs(T.closing))}/s: weapons range in ${spokenTime(T.eta)}.`, {}, true);
    }
    // In weapons range.
    if (!T.inRange && T.range <= K.weapons) {
      T.inRange = true;
      this.say('contact-weapons', 'Raider in weapons range.');
    }
    // General quarters: the captain calls it if nobody has.
    if (!this.ship.stations && !T.gq && (T.inRange || (T.eta != null && T.eta <= K.gq))) {
      T.gq = true;
      if (this.ship.quarters('captain')) this.dc?.say(null, 'The captain has called general quarters.', 0, 5);
    }
  }

  turnover() {
    const T = this.track;
    if (!T) return;
    if (!T.known) return; // the CIC sees a drive go out and come back, not yet what it is
    T.eta = this.guns.approachEta(T.R, this.K.weapons).weapons;
    this.say('contact-turnover', `The raider has turned over and is braking. Weapons range in ${T.eta != null ? clock(T.eta) : '—'}.`);
  }

  overshoot({ speed }) {
    const T = this.track;
    if (!T) return;
    this.say('contact-overshoot', `The ${T.known ? 'raider' : 'contact'} has overshot: past us at ${km(speed)}/s, braking to come back.`, { speed: spokenSpeed(speed), what: T.known ? 'raider' : 'contact' });
  }

  /** A call with the track's numbers in its slots, and the card's line. `again`: the same call may be made more than
   *  once a track. */
  say(id, card, more = {}, again = false) {
    const T = this.track;
    if (!T || (!again && T.said.has(id))) return;
    T.said.add(id);
    this.bus?.emit('call', {
      id, bearing: `bearing ${T.brg}`, range: spokenRange(T.range), closing: spokenSpeed(T.closing),
      eta: T.eta != null ? spokenTime(T.eta) : 'unknown', ...more
    });
    this.dc?.say(null, card, 0, 6);
  }

  // --- general quarters -------------------------------------------------------------------------------------------

  /** Y: general quarters, on your order. */
  quarters() {
    if (this.ship.stations) return this.dc?.say(null, 'The ship is at general quarters already.', 0, 3);
    if (!this.track) return this.dc?.say(null, 'No contact: nothing to go to general quarters for.', 0, 3);
    this.track.gq = true;
    this.ship.quarters('you');
  }

  // --- time compression -------------------------------------------------------------------------------------------

  /** Why time may not run faster now (a reason, for the card), or null. */
  hold() {
    const g = this.guns, K = this.K, c = this.C.obj.position;
    if (this.G.fading) return 'changing seat';
    const reach = K?.weapons ?? 9000;
    for (const F of g.foes()) if (F.obj.position.distanceTo(c) < reach * 1.2) return `${F.label.toLowerCase()} inside weapons range`;
    if (this.track?.eta != null && this.track.eta < WARP.clear) return 'the raider is nearly in weapons range';
    if (this.G.kiln?.alert && this.G.kiln.live().some((u) => u.kind === 'cleaver' && u.state === 'attack' && u.obj.position.distanceTo(c) < 30000)) return 'a Cleaver is coming about for us'; // kiln.mjs
    if (g.torps.some((t) => !t.dead) || g.missiles.some((m) => !m.dead)) return 'weapons in flight';
    const fi = g.fighter;
    if (fi?.flying && g.foes().some((F) => F.obj.position.distanceTo(fi.obj.position) < (g.W.bandit?.engage ?? 6000))) return 'your fighter is in a fight';
    return null;
  }

  warpFrame() {
    this.why = this.warp > 1 ? this.hold() : null;
    if (this.why) {
      this.dc?.say(null, `Time compression off: ${this.why}.`, 0, 4);
      this.warp = 1;
    }
  }

  /** `.` and `,`: time faster or slower. */
  key(code) {
    const L = WARP.levels, i = L.indexOf(this.warp);
    if (code === 'Period') {
      const why = this.hold();
      if (why) return this.dc?.say(null, `No time compression: ${why}.`, 0, 3);
      this.warp = L[Math.min(L.length - 1, i + 1)];
    } else if (code === 'Comma') this.warp = L[Math.max(0, i - 1)];
    else if (code === 'KeyY') return this.quarters();
    this.drawT = 0;
  }

  /** The steps to run this frame for `real` seconds of wall clock: [dt, …]. The last one is drawn. */
  steps(real) {
    if (this.warp <= 1) return [real];
    const total = real * this.warp, n = Math.min(WARP.steps, Math.ceil(total / WARP.step));
    return new Array(n).fill(total / n);
  }

  // --- the card -----------------------------------------------------------------------------------------------------

  /** The contact card (`#c-contact`): the track's numbers and what you can do about it; and the time compression. */
  draw() {
    const el = this.el;
    if (!el) return;
    const T = this.track;
    if (!T && this.warp <= 1) return void (el.hidden = true);
    el.hidden = false;
    const time = `<div class="k-time${this.warp > 1 ? ' on' : ''}">TIME ×${this.warp} <span><kbd>,</kbd> <kbd>.</kbd></span></div>`;
    if (!T) return void (el.innerHTML = time);
    const R = T.R, cls = T.known ? `RAIDER · ${CLASS.raider.toUpperCase()}` : 'UNK DRIVE';
    const elev = Math.abs(T.elev) > 8 ? ` · ${T.elev > 0 ? 'high' : 'low'} ${Math.round(Math.abs(T.elev))}°` : '';
    const gq = this.ship.stations ? '<b class="k-gq on">GENERAL QUARTERS</b>' : '<span class="k-gq"><kbd>Y</kbd> general quarters</span>';
    const eta = T.range <= this.K.weapons ? '<b class="bad">IN WEAPONS RANGE</b>' : `weapons range in <b>${clock(T.eta)}</b>`;
    el.innerHTML = `<div class="k-head">CIC · TRACK ${String(T.n).padStart(2, '0')} · <b class="${T.known ? 'bad' : 'warn'}">${cls}</b></div>
      <div>brg <b>${T.brg}</b>${elev} · <b>${km(T.range)}</b> · closing <b>${km(T.closing)}/s</b> · ${T.doing}</div>
      <div>${eta}${R.castOff ? ' · bandits off it' : ''}</div>
      <div class="k-row">${gq}</div>${time}`;
  }

  info() {
    const T = this.track;
    return {
      warp: this.warp, why: this.why,
      track: T && { n: T.n, known: T.known, brg: T.brg, range: Math.round(T.range), closing: Math.round(T.closing), eta: T.eta && Math.round(T.eta), doing: T.doing, said: [...T.said], ph: T.R.approach?.ph ?? 'passes', late: T.R.approach?.late }
    };
  }
}
