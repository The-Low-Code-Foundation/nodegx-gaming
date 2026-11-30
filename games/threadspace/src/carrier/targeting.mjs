// Seeing the others from the seat you are in (design/PLAYABLE.md, "Seeing the others"): every ship about you marked on
// the HUD, a target you pick with a key, and whoever last hit you.
//
// What is marked comes from the fleet's own lists, nothing of its own: the foes (fleet.mjs `foes()`: the raider, its
// bandits, and any other enemy craft the fleet comes to know), ours (the fleet's flights, cutters and frigates that are
// out, the carrier when you are not in her, the host on a carried ship's page), and the mission's objectives
// (missions.mjs: a thing an open objective wants). A new kind of enemy shows up here as soon as `foes()` lists it.
// Torpedoes and missiles are left to the warnings that already draw them.
//
// The keys, in the fighter, at any helm (the carrier's, a frigate's, a cutter's) and in a manned turret:
//   T       the next foe, nearest first (Shift+T: back)
//   Y       the next of ours: your own flight first, then the rest by range (while the CIC's contact card offers
//           general quarters, Y still calls it: main.mjs)
//   B       whatever is nearest your nose (the design asked for R, but R is "rise" in the fighter and at every helm)
//   U       whoever last hit you
//   Esc     clear the target
//
// The marks (`draw`): ours green corner brackets with callsign and range, foes red diamonds, the objectives gold; past
// 10 km they shrink and fade. The nearest six off the view get an arrow on its edge. The target gets a whole box, its
// name, range, closing speed and hull (once scanned: two seconds as your target inside 10 km; ours and the objectives
// are known), and in the fighter the lead pip for her guns. Anything that hits you blinks for two seconds. `radar`
// plots them on the fighter's NAV screen.
//
// It reads and draws, and changes nothing the fight uses: no random numbers, no state of the weapons or the fleet, so
// the scripted checks keep their hashes. A hit on you is noticed by wrapping the weapons' `fighterHit` (it is passed on
// untouched) and by listening for the ship's `hit` on the bus.

import * as THREE from 'three';
import { intercept } from './weapons/shared.mjs';

const MUNITIONS = new Set(['torpedo', 'missile']);
const ZERO = new THREE.Vector3();
const FAR = 10000; // past this the marks shrink and fade
const RADAR = 20000; // the NAV screen's reach
const SCAN = { secs: 2, range: 10000 };
const BLINK = 2; // seconds a thing that hit you blinks
const ARROWS = 6; // the nearest off the view that get an arrow
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const km = (d) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(d < 10000 ? 2 : 1)} km`);
const SEATS = new Set(['fighter', 'helm', 'gun']);

export const PALETTE = { foe: '#ff6a55', ours: '#8dffb4', goal: '#ffd36a' };

export class Targeting {
  /** `G` the game in hand (main.mjs): `C`, `L`, `body`, `guns`, `fleet`, `fighter`, `missions`, `input`, `mode()`,
   *  `camera`, `host` ({ obj, name } on a carried ship's page). */
  constructor(G) {
    this.G = G;
    this.target = null; // a contact's `ref` (the thing itself), kept while it is there
    this.time = 0;
    this.blink = new Map(); // ref → time it stops blinking
    this.scanned = new WeakMap(); // ref → seconds looked at (SCAN.secs: known)
    this.hitBy = null; // { ref, t, on: 'fighter' | 'ship' }
    this.msg = null; // { text, t }
    this.list = [];
    this.listT = -1;
    this.wrap();
    G.C.bus?.on('hit', () => this.struck('ship', null, null));
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' || e.repeat || !this.seat() || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (this.target) this.clear();
    });
  }

  /** The weapons' `fighterHit`, passed on untouched: who it came from, by the way the round was going. */
  wrap() {
    const g = this.G.guns;
    if (!g?.fighterHit || g.fighterHit.tracked) return;
    const orig = g.fighterHit, T = this;
    const f = function (p, dmg, crash = 0, dir = null, blast = false) {
      if (!crash) T.struck('fighter', p, dir, blast);
      return orig.apply(this, arguments);
    };
    f.tracked = true;
    g.fighterHit = f;
  }

  /** The seat you are in, if it is one that targets: 'fighter' (flying), 'helm' or 'gun'; else null. */
  seat(mode = this.G.mode?.()) {
    if (!SEATS.has(mode)) return null;
    if (mode === 'fighter' && !this.G.fighter?.flying) return null;
    return mode;
  }

  /** Where you are, how you move and where your nose points, in seat `seat`. */
  me(seat = this.seat(), out = {}) {
    const { C, body, fighter, camera } = this.G;
    out.p ??= new THREE.Vector3();
    out.v ??= new THREE.Vector3();
    out.nose ??= new THREE.Vector3();
    if (seat === 'fighter' && fighter?.obj) {
      fighter.obj.getWorldPosition(out.p);
      out.v.copy(fighter.body.vel);
      out.nose.set(0, 0, -1).applyQuaternion(fighter.obj.getWorldQuaternion(_q));
    } else if (seat === 'gun' && camera) {
      out.p.copy(camera.position);
      out.v.copy(body.vel);
      camera.getWorldDirection(out.nose);
    } else {
      out.p.copy(C.obj.position);
      out.v.copy(body.vel);
      out.nose.set(0, 0, -1).applyQuaternion(C.obj.quaternion);
    }
    return out;
  }

  // --- what there is -------------------------------------------------------------------------------------------------

  /** Everything marked: `[{ ref, side: 'foe' | 'ours' | 'goal', kind, name, p, v, hull (0–1 or null), known, flight
   *  (your own flight), hits (a target sled) }]`, freshly each frame (`frame`). */
  contacts(seat = this.seat()) {
    const { G } = this, out = [];
    const F = G.fleet, g = G.guns, fi = G.fighter;
    // Foes: the fleet's list (any kind it knows), else the weapons' raider and bandits. Its `velOf` keeps a cache it
    // measures velocities with; read here, it is only read (the fleet's own frame keeps it), so nothing it does moves.
    let foes = [];
    if (F?.foes) {
      const own = F.velOf;
      F.velOf = (ref) => F.vel.get(ref)?.v ?? ZERO;
      try {
        foes = F.foes();
      } finally {
        F.velOf = own;
      }
    }
    for (const f of foes) {
      if (MUNITIONS.has(f.kind) || !f.ref) continue;
      out.push({ ref: f.ref, side: 'foe', kind: f.kind, name: f.name ?? f.kind, p: f.p, v: f.v, hull: f.hull ?? null, known: f.kind !== 'raider' || f.known !== false });
    }
    const R = g?.raider;
    if (!F && R && !R.gone && !R.dead && !R.target) out.push({ ref: R, side: 'foe', kind: 'raider', name: R.label ?? 'Raider', p: R.obj.position, v: _vel(R, G), hull: Math.max(0, R.hull / (R.K?.hull ?? 940)), known: !!R.known || /RAIDER|ROOK/i.test(R.label ?? '') });
    if (!F) for (const B of g?.bandits ?? []) if (!B.gone && !B.dead) out.push({ ref: B, side: 'foe', kind: 'bandit', name: B.label, p: B.obj.position, v: B.body?.vel ?? new THREE.Vector3(), hull: Math.max(0, B.hull / (g.W.bandit?.hull ?? 90)), known: true });
    // A target sled on a drill is the trainee's foe.
    if (R?.target && !R.gone) out.push({ ref: R, side: 'foe', kind: 'sled', name: R.label ?? 'TARGET', p: R.obj.position, v: _vel(R, G), hull: null, hits: R.hits ?? 0, known: true });
    // Ours: the fleet's craft that are out (a frigate at her mooring too), not the one you are in.
    const yours = seat === 'fighter' ? fi?.obj : null, isYours = (c) => !!yours && (c.real || c.mesh === yours);
    const mine = yours ? F?.groups?.find((gr) => gr.crafts.some(isYours)) ?? null : null;
    for (const gr of F?.groups ?? []) {
      for (const c of gr.crafts) {
        if (isYours(c) || c.state === 'lost') continue;
        if (c.state === 'parked' && c.kind !== 'frigate') continue; // aboard: in the hangar, a berth or a frigate's bay
        const p = (c.mid ?? c.pos).call(c, new THREE.Vector3());
        const v = c.state === 'out' && c.s ? c.s.v : G.body.vel;
        out.push({ ref: c, side: 'ours', kind: c.kind, name: c.name, p, v, hull: c.hullMax ? Math.max(0, c.hull / c.hullMax) : null, known: true, flight: gr === mine, slot: c.slot ?? 0 });
      }
    }
    // The ship this page is, when you are not at her helm or in her turret; the host on a carried ship's page.
    if (seat === 'fighter' && G.C?.obj) out.push({ ref: G.C, side: 'ours', kind: 'carrier', name: G.L.name ?? 'Carrier', p: G.C.obj.position, v: G.body.vel, hull: null, known: true });
    // The Kiln's ships on a carried page (ram.mjs `ships`: the carrier's page left them in the fleet note).
    if (!G.kiln?.units?.length) for (const k of G.ram?.ships ?? []) out.push({ ref: k, side: 'foe', kind: k.kind, name: k.name ?? k.kind, p: k.obj.position, v: k.v, hull: null, known: true });
    if (G.host?.obj) out.push({ ref: G.host, side: 'ours', kind: 'carrier', name: G.host.name ?? 'Carrier', p: G.host.obj.getWorldPosition(new THREE.Vector3()), v: new THREE.Vector3(), hull: null, known: true });
    // The mission's objectives: a thing an open objective wants.
    const M = G.missions, m = M?.m;
    for (const T of m?.M?.things ?? []) {
      if (!m.here(T.id)) continue;
      const mark = M.markOf?.(T.id);
      if (mark !== 'take' && mark !== 'scan' && mark !== 'ship') continue;
      const p = M.posOfThing(T.id);
      if (!p) continue;
      const st = m.s.things[T.id];
      out.push({ ref: `m:${T.id}`, side: 'goal', kind: T.kind, name: T.name ?? T.id, p, v: M.velOfThing(T.id), hull: st && T.hull ? Math.max(0, st.hull / T.hull) : null, known: true });
    }
    return out;
  }

  /** The contact for `ref` in this frame's list, or null. */
  find(ref) {
    return ref ? this.list.find((c) => c.ref === ref) ?? null : null;
  }

  // --- each frame ----------------------------------------------------------------------------------------------------

  frame(dt) {
    this.time += dt;
    if (this.msg && (this.msg.t -= dt) <= 0) this.msg = null;
    const seat = this.seat();
    if (!seat) return;
    this.list = this.contacts(seat);
    const me = this.me(seat, (this._me ??= {}));
    for (const c of this.list) (c.range = c.p.distanceTo(me.p)), (c.dir = _a.copy(c.p).sub(me.p).normalize().clone());
    // The target: gone, it is let go (said once).
    if (this.target && !this.find(this.target)) {
      const was = this.targetName;
      this.target = null;
      this.say(was ? `${was}: lost` : 'Target lost');
    }
    const t = this.find(this.target);
    if (t) {
      this.targetName = t.name;
      if (t.range < SCAN.range) this.scanned.set(t.ref, (this.scanned.get(t.ref) ?? 0) + dt);
    }
    for (const [ref, until] of this.blink) if (until < this.time) this.blink.delete(ref);
  }

  /** How much of `c` is known: 1 known (its hull shown), 0–1 the scan under way. */
  scan(c) {
    if (c.side !== 'foe' || c.kind === 'sled') return 1;
    if (!c.known) return 0;
    return Math.min(1, (this.scanned.get(c.ref) ?? 0) / SCAN.secs);
  }

  say(text, secs = 2.5) {
    this.msg = { text, t: secs };
    return true;
  }

  // --- the keys ------------------------------------------------------------------------------------------------------

  /** A key in a targeting seat: true when it was ours. */
  key(code, mode) {
    const seat = this.seat(mode);
    if (!seat) return false;
    const shift = this.G.input?.keys?.has('ShiftLeft') || this.G.input?.keys?.has('ShiftRight');
    if (code === 'KeyT') return this.cycle('foe', shift ? -1 : 1);
    if (code === 'KeyY') return this.cycle('ours', shift ? -1 : 1);
    if (code === 'KeyB') return this.nose();
    if (code === 'KeyU') return this.attacker();
    return false;
  }

  /** The next (`d` 1) or the last (-1) of `side`: foes nearest first; ours with your own flight first, then by range. */
  cycle(side, d = 1) {
    this.frame(0);
    const all = this.list.filter((c) => c.side === side);
    if (!all.length) return this.say(side === 'foe' ? 'No foes about' : 'None of ours out');
    all.sort(side === 'ours' ? (a, b) => (b.flight - a.flight) || (a.flight && b.flight ? a.slot - b.slot : 0) || a.range - b.range : (a, b) => a.range - b.range);
    const i = all.findIndex((c) => c.ref === this.target);
    const next = all[i < 0 ? (d > 0 ? 0 : all.length - 1) : (i + d + all.length) % all.length];
    return this.pick(next);
  }

  /** Whatever is nearest the nose: the smallest angle off it, anything in front. */
  nose() {
    this.frame(0);
    const me = this.me(this.seat(), (this._me ??= {}));
    let best = null, bc = 0;
    for (const c of this.list) {
      const k = c.dir.dot(me.nose);
      if (k > bc) (bc = k), (best = c);
    }
    if (!best) return this.say('Nothing ahead');
    return this.pick(best);
  }

  /** Whoever last hit you (in this seat: the fighter's hull, or the ship's). */
  attacker() {
    this.frame(0);
    const seat = this.seat(), H = this.hitBy;
    if (!H || H.on !== (seat === 'fighter' ? 'fighter' : 'ship')) return this.say('Nothing has hit you');
    const c = this.find(H.ref);
    if (!c) return this.say('What hit you is gone');
    return this.pick(c);
  }

  pick(c) {
    this.target = c.ref;
    this.targetName = c.name;
    this.say(`Target: ${c.name} · ${km(c.range)}`, 1.6);
    return true;
  }

  clear() {
    this.target = null;
    this.targetName = null;
    this.say('Target cleared', 1.2);
  }

  // --- hits on you ---------------------------------------------------------------------------------------------------

  /** You were hit (`on` the fighter or the ship): who did it, by the way the round was going (`dir`, relative to you,
   *  at `p`) when it is known, else the nearest foe in reach. It blinks for two seconds and U targets it. */
  struck(on, p, dir, blast = false) {
    const me = on === 'fighter' ? this.G.fighter?.obj?.getWorldPosition(_b) : this.G.C?.obj?.position;
    if (!me) return;
    const foes = this.contacts(on === 'fighter' ? 'fighter' : 'helm').filter((c) => c.side === 'foe' && c.kind !== 'sled');
    let best = null;
    if (dir && !blast && dir.lengthSq() > 1e-6) {
      // Back along the round's way from where it struck: the foe nearest that line.
      const back = _c.copy(dir).normalize().negate();
      let bk = 0.96;
      for (const f of foes) {
        const k = _d.copy(f.p).sub(p ?? me).normalize().dot(back);
        if (k > bk) (bk = k), (best = f);
      }
    }
    if (!best) {
      let bd = on === 'fighter' ? 8000 : 15000;
      for (const f of foes) {
        const d = f.p.distanceTo(me);
        if (d < bd) (bd = d), (best = f);
      }
    }
    if (!best) return;
    this.hitBy = { ref: best.ref, t: this.time, on, name: best.name };
    this.blink.set(best.ref, this.time + BLINK);
  }

  blinking(ref) {
    return (this.blink.get(ref) ?? -1) >= this.time;
  }

  // --- drawing -------------------------------------------------------------------------------------------------------

  /** The layer on a HUD canvas (`g`, `w` × `h` CSS pixels, already scaled), seen through `camera`. `o`: `seat`,
   *  `lead` ({ shell, range }: draw the guns' lead pip), `skip(c)` (a contact another layer already marks: no mark or
   *  arrow of ours, but it can still be the target), `margin` (the edge arrows' inset), `font(n, w)`, `glow` (shadow colours on). */
  draw(g, w, h, camera, o = {}) {
    const seat = o.seat ?? this.seat();
    if (!seat) return;
    const me = this.me(seat, (this._me ??= {}));
    const font = o.font ?? ((n, wt = 500) => `${wt} ${n}px ui-monospace, "SF Mono", Menlo, monospace`);
    const P = { ...PALETTE, ...(o.palette ?? {}) };
    const inv = camera.matrixWorldInverse, proj = camera.projectionMatrix;
    const m = o.margin ?? 30;
    const project = (p) => {
      const v = _a.copy(p).applyMatrix4(inv);
      const behind = v.z > -1;
      const q = _b.copy(v).applyMatrix4(proj);
      const x = (q.x * 0.5 + 0.5) * w, y = (-q.y * 0.5 + 0.5) * h;
      const off = behind || x < m || x > w - m || y < m || y > h - m;
      // Off the view: the way to turn, pinned to the edge.
      let ex = x, ey = y, ang = 0;
      if (off) {
        let dx = v.x, dy = -v.y;
        if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) dy = 1;
        const k = Math.min((w / 2 - m) / Math.max(Math.abs(dx), 1e-9), (h / 2 - m) / Math.max(Math.abs(dy), 1e-9));
        ex = w / 2 + dx * k;
        ey = h / 2 + dy * k;
        ang = Math.atan2(dy, dx);
      }
      return { x, y, off, ex, ey, ang };
    };
    const colour = (c) => P[c.side];
    const glow = (col) => {
      if (!o.glow) return;
      g.shadowColor = col;
      g.shadowBlur = 4;
    };
    g.save();
    g.lineWidth = 1.4;
    g.textBaseline = 'middle';
    const blinkOff = Math.floor(this.time * 6) % 2 === 1;
    const tgt = this.find(this.target);
    const offs = [];
    // Labels never sit on each other: one that would is moved down (or up, in the lower half) a line at a time.
    const placed = [];
    const label = (text, x, y, align) => {
      const tw = g.measureText(text).width, x0 = align === 'right' ? x - tw : x, dy = y > h * 0.75 ? -12 : 12;
      for (let i = 0; i < 12 && placed.some((r) => x0 < r[0] + r[2] && r[0] < x0 + tw && Math.abs(y - r[1]) < 11); i++) y += dy;
      placed.push([x0, y, tw]);
      g.textAlign = align;
      g.fillText(text, x, y);
    };
    // The target's block first, so the other labels keep off it: its box, its name and its numbers.
    let T = null;
    if (tgt) {
      const s = project(tgt.p), b = 18;
      const closing = -_c.copy(tgt.v).sub(me.v).dot(tgt.dir);
      const lines = [`${km(tgt.range)}  ${closing >= 0 ? 'closing' : 'opening'} ${Math.abs(closing).toFixed(0)} m/s`];
      if (tgt.hits != null) lines.push(`HITS ${tgt.hits}`);
      else if (tgt.hull != null) {
        const k = this.scan(tgt);
        lines.push(k >= 1 ? `HULL ${'▮'.repeat(Math.round(tgt.hull * 5)).padEnd(5, '▯')} ${Math.round(tgt.hull * 100)}%` : tgt.known ? `HULL scanning ${'▮'.repeat(Math.round(k * 5)).padEnd(5, '·')}` : 'HULL unknown');
      }
      const hit = this.blinking(tgt.ref);
      const name = `${s.off ? 'TGT ' : ''}${tgt.name.toUpperCase()}${hit ? ' · HIT YOU' : ''}`;
      let x, y, align;
      if (s.off) {
        align = s.ex > w / 2 ? 'right' : 'left';
        (x = s.ex + (align === 'right' ? -20 : 20)), (y = s.ey + (s.ey > h / 2 ? -34 : 18));
        lines.length = 1;
      } else {
        align = s.x < w - 230 ? 'left' : 'right';
        (x = align === 'left' ? s.x + b + 8 : s.x - b - 8), (y = s.y - b + 4);
        for (let yy = s.y - b; yy <= s.y + b; yy += 10) placed.push([s.x - b - 2, yy, 2 * b + 4]);
      }
      g.font = font(12, 600);
      const rows = [[name, font(12, 600)], ...lines.map((l) => [l, font(11)])];
      rows.forEach(([text, f], i) => {
        g.font = f;
        const tw = g.measureText(text).width;
        placed.push([align === 'right' ? x - tw : x, y + (i ? 1 + i * 15 : 0), tw]);
      });
      T = { s, b, hit, rows, x, y, align, col: colour(tgt) };
    }
    for (const c of this.list) {
      if (c === tgt) continue;
      if (o.skip?.(c)) continue;
      const s = project(c.p);
      if (s.off) {
        offs.push([c, s]);
        continue;
      }
      const hit = this.blinking(c.ref);
      if (hit && blinkOff) continue;
      const far = Math.max(0, c.range - FAR);
      const k = Math.max(0.55, 1 - far / 40000); // size
      const a = Math.max(0.3, 1 - far / 30000); // alpha
      const col = hit ? P.foe : colour(c);
      g.globalAlpha = a;
      g.strokeStyle = g.fillStyle = col;
      glow(col);
      g.lineWidth = hit ? 2.4 : 1.4;
      if (c.side === 'ours') brackets(g, s.x, s.y, 8 * k, 4 * k);
      else diamond(g, s.x, s.y, (c.side === 'goal' ? 8 : 6.5) * k, c.side === 'goal');
      g.lineWidth = 1.4;
      g.font = font(c.range > FAR ? 9 : 10);
      label(`${c.name.toUpperCase()} · ${km(c.range)}${hit ? ' · HIT YOU' : c.side === 'goal' ? ' · OBJECTIVE' : ''}`, s.x + 12 * k + 3, s.y + 1, 'left');
    }
    g.globalAlpha = 1;
    // The nearest six off the view: an arrow on the edge each.
    offs.sort((a, b) => a[0].range - b[0].range);
    for (const [c, s] of offs.slice(0, ARROWS)) {
      const hit = this.blinking(c.ref);
      if (hit && blinkOff) continue;
      const col = hit ? P.foe : colour(c);
      g.globalAlpha = c.range > FAR ? 0.6 : 0.9;
      g.fillStyle = col;
      glow(col);
      arrow(g, s.ex, s.ey, s.ang, 8);
      g.font = font(10);
      const right = s.ex > w / 2;
      label(`${c.name.toUpperCase()} ${km(c.range)}${hit ? ' · HIT YOU' : ''}`, s.ex + (right ? -14 : 14), s.ey + (s.ey > h / 2 ? -12 : 12), right ? 'right' : 'left');
    }
    g.globalAlpha = 1;
    // The target: its whole box, what it is, and (in the fighter) the lead.
    if (T) {
      const { s, b, hit, rows, x, y, align, col } = T;
      g.strokeStyle = g.fillStyle = col;
      glow(col);
      if (!(hit && blinkOff)) {
        if (s.off) arrow(g, s.ex, s.ey, s.ang, 12);
        else {
          g.lineWidth = hit ? 2.6 : 1.8;
          g.strokeRect(s.x - b, s.y - b, b * 2, b * 2);
          g.lineWidth = 1.4;
          if (tgt.side === 'ours') brackets(g, s.x, s.y, 6, 3);
          else diamond(g, s.x, s.y, tgt.side === 'goal' ? 6 : 5, tgt.side === 'goal');
        }
      }
      g.textAlign = align;
      rows.forEach(([text, f], i) => {
        g.font = f;
        g.fillText(text, x, y + (i ? 1 + i * 15 : 0));
      });
      // The lead: where to put her nose for her rounds to meet it.
      if (o.lead && tgt.side === 'foe') {
        const r = _c.copy(tgt.p).sub(me.p), v = _d.copy(tgt.v).sub(me.v);
        const tt = r.length() < o.lead.range * 1.5 ? intercept(r, v, o.lead.shell) : null;
        if (tt != null && tt < o.lead.range / o.lead.shell) {
          const lp = project(_c.copy(me.p).add(r).addScaledVector(v, tt));
          if (!lp.off) {
            g.strokeStyle = col;
            g.beginPath();
            g.arc(lp.x, lp.y, 8, 0, Math.PI * 2);
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.moveTo(lp.x + dx * 8, lp.y + dy * 8), g.lineTo(lp.x + dx * 13, lp.y + dy * 13);
            g.stroke();
          }
        }
      }
    }
    // What the keys just did, and with nothing targeted, the keys.
    g.shadowBlur = 0;
    g.textAlign = 'center';
    const y0 = o.lineY ?? h - 28;
    if (this.msg) {
      g.font = font(12, 600);
      g.fillStyle = P.ours;
      g.fillText(this.msg.text.toUpperCase(), w / 2, y0 - 18);
    }
    g.font = font(10);
    g.globalAlpha = 0.55;
    g.fillStyle = o.dim ?? P.ours;
    g.fillText(tgt ? 'T foe · Y ours · B nose · U attacker · Esc clear' : 'NO TARGET · T foe · Y ours · B nose · U attacker', w / 2, y0);
    g.restore();
  }

  /** The contacts on a NAV plot: `x` its 2D context, `pt(p)` a world point to [x, y] on it, `r` the plot's radius in
   *  pixels and `range` its reach in metres (past it, out to 20 km, a tick on the ring's edge). The target ringed. */
  radar(x, pt, ox, oy, r, range) {
    const tgt = this.find(this.target);
    for (const c of this.list) {
      if (c.range > RADAR) continue;
      let [px, py] = pt(c.p);
      const d = Math.hypot(px - ox, py - oy);
      const out = c.range > range || d > r;
      const col = this.blinking(c.ref) && Math.floor(this.time * 6) % 2 ? '#ffffff' : PALETTE[c.side];
      x.fillStyle = x.strokeStyle = col;
      if (out) {
        if (d < 1e-3) continue;
        const ux = (px - ox) / d, uy = (py - oy) / d;
        x.lineWidth = 3;
        x.beginPath();
        x.moveTo(ox + ux * (r - 6), oy + uy * (r - 6));
        x.lineTo(ox + ux * (r + 2), oy + uy * (r + 2));
        x.stroke();
        [px, py] = [ox + ux * r, oy + uy * r];
      } else if (c.side === 'ours') x.fillRect(px - 3, py - 3, 6, 6);
      else {
        x.beginPath();
        x.moveTo(px, py - 4), x.lineTo(px + 4, py), x.lineTo(px, py + 4), x.lineTo(px - 4, py), x.closePath();
        x.fill();
      }
      if (c === tgt) {
        x.lineWidth = 2;
        x.beginPath();
        x.arc(px, py, 9, 0, Math.PI * 2);
        x.stroke();
      }
    }
    x.lineWidth = 1;
    if (tgt) {
      x.fillStyle = PALETTE[tgt.side];
      x.font = '13px ui-monospace, Menlo, monospace';
      x.textAlign = 'left';
      x.fillText(`TGT ${tgt.name.toUpperCase().slice(0, 12)} ${km(tgt.range)}`, 10, 222);
    }
  }

  /** For the scripts and the console: what is marked and targeted. */
  info() {
    const t = this.find(this.target);
    return {
      seat: this.seat(), target: t ? { name: t.name, side: t.side, kind: t.kind, range: Math.round(t.range), scan: this.scan(t) } : null,
      contacts: this.list.map((c) => ({ name: c.name, side: c.side, kind: c.kind, range: Math.round(c.range ?? 0), flight: !!c.flight })),
      hitBy: this.hitBy ? { name: this.hitBy.name, on: this.hitBy.on, ago: +(this.time - this.hitBy.t).toFixed(1) } : null
    };
  }
}

/** A thing's velocity as the weapons keep it: a raider's own `v` is against the carrier (fighter-guns.mjs `foe`). */
function _vel(R, G) {
  if (R.body?.vel) return R.body.vel;
  return new THREE.Vector3().copy(R.v ?? new THREE.Vector3()).add(G.body.vel);
}

function diamond(g, x, y, r, ring) {
  g.beginPath();
  g.moveTo(x, y - r), g.lineTo(x + r, y), g.lineTo(x, y + r), g.lineTo(x - r, y), g.closePath();
  g.stroke();
  if (ring) {
    g.beginPath();
    g.arc(x, y, 1.6, 0, Math.PI * 2);
    g.fill();
  }
}

function brackets(g, x, y, b, l) {
  g.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.moveTo(x + sx * b, y + sy * (b - l)), g.lineTo(x + sx * b, y + sy * b), g.lineTo(x + sx * (b - l), y + sy * b);
  g.stroke();
}

function arrow(g, x, y, a, s) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  g.moveTo(s, 0);
  g.lineTo(-s * 0.6, -s * 0.7);
  g.lineTo(-s * 0.6, s * 0.7);
  g.closePath();
  g.fill();
  g.restore();
}
