// The helm's sight: what the helmsman sees drawn over the view from the bridge (or from behind her). Three things, all
// worked out from the physics, none of it a cheat:
//
// - The railgun (the first carrier). It lies along the keel and fires where the ship points, so the sight is a ring dead
//   ahead (the boresight) and a diamond where the raider will be when a slug gets there (weapons.mjs `railAim`). Turn
//   the whole ship until the ring sits on the diamond, and click. The bar under it is the capacitors charging.
// - The broadside (the spin-drum carrier): a plot of her from above with each side's arc off the beam and the raider's
//   bearing (`broadsidePlot`, weapons.mjs `broadsideAim`). Turn her side onto it, and click. Her two railguns fire
//   straight out along the beams: the line on each side, green when a slug would hit (`railSide`); Q fires it.
// - The nav plot (N). A waypoint 15 km off, off the bow, at rest. Getting there is the oldest problem in space
//   travel: burn toward it, then turn her round and burn the other way to stop. The plot shows the range, how fast you
//   are closing, and how far it would take to stop: the turn first (a 400 m ship takes the best part of a minute to
//   turn end for end, and coasts on all that time), then the burn at full drive. When that reaches the range, it calls
//   FLIP AND BURN.
//   The circle is where you are going (prograde), the crossed circle where you have come from (retrograde): to stop,
//   put the nose on the crossed circle and burn.
// - The plant: the heat in the sinks, the radiators, the reaction mass left (as Δv), and torpedoes in flight.
//
// - The contact layer (targeting.mjs): every ship about her marked, the target boxed (T Y B U, Esc). In a manned
//   turret this canvas carries only that layer, over the turret's own sight.
//
// It draws on its own canvas (`#c-hhud`) and changes nothing; `toggleNav()` and `say()` are its only verbs.

import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const GREEN = '#7dffb0', AMBER = '#ffc24a', RED = '#ff5a4a', BLUE = '#8fc4ff', TEXT = '#cfe8ff';
const cap = (s) => s[0] + s.slice(1).toLowerCase(); // TANGO → Tango, as the navigator says it
const km = (d) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(d < 10000 ? 2 : 1)} km`);

export class HelmSight {
  constructor(C, { body, helm, thrusters, rcs, guns, plant, ship, dc }) {
    Object.assign(this, { C, body, helm, thrusters, rcs, guns, plant, ship, dc });
    this.canvas = document.getElementById('c-hhud');
    this.g = this.canvas?.getContext('2d');
    this.nav = null; // { at: world point, name, t }
    this.msg = null;
    this.arrivals = 0;
    this.onArrive = null; // the career's hook
    this.aim = {};
    this.lightDelay = null; // main.mjs: seconds before the main drive would light if asked now
    this.dock = null; // main.mjs: the recovery lane of a ship out from a berth (recovery.mjs), which draws its display here
    this.pilot = null; // pilot.mjs: the crew's pilot, when the ship has one (the sight says who has the helm)
    this.contacts = null; // contacts.mjs: the CIC's track of a raid seen coming
  }

  /** Lays the waypoint in at the world point `at` (a career's or a mission's own point, not the navigator's pick). */
  layNav(at, name = 'TANGO') {
    this.nav = { at: at.clone(), name, t: 0, flipCalled: false };
    this.say(`Waypoint ${name} laid in: ${km(at.distanceTo(this.C.obj.position))}. Burn, flip, and burn to stop on it.`);
    this.C.bus?.emit('call', { id: 'nav-waypoint', name: cap(name) });
  }

  /** N at the helm: lay a waypoint (15 km out, 40° off the bow, at rest), or clear it. */
  toggleNav(dist = 15000, off = 40) {
    if (this.nav) {
      this.nav = null;
      return this.say('Nav plot cleared.');
    }
    const q = this.C.obj.quaternion;
    const side = Math.random() < 0.5 ? -1 : 1;
    const dir = _a.set(Math.sin((side * off * Math.PI) / 180), 0.15, -Math.cos((off * Math.PI) / 180)).normalize().applyQuaternion(q);
    const names = ['TANGO', 'SIERRA', 'ROMEO', 'KILO', 'VICTOR'];
    this.nav = { at: this.C.obj.position.clone().addScaledVector(dir, dist), name: names[this.arrivals % names.length], t: 0, flipCalled: false };
    this.say(`Waypoint ${this.nav.name} laid in: ${km(dist)}. Burn, flip, and burn to stop on it.`);
    this.C.bus?.emit('call', { id: 'nav-waypoint', name: cap(this.nav.name) });
  }

  say(text, secs = 4) {
    this.msg = { text, t: secs };
    return text;
  }

  /** How long she takes to turn through `angle` (radians), flat out on her manoeuvring thrusters and stopping the turn
   *  at the end (half the way speeding the turn up, half slowing it down), with a little slack for a human hand. */
  turnTime(angle) {
    const a = Math.max(1e-5, Math.min(this.rcs?.capOf(3, 1) ?? 0.004, this.rcs?.capOf(4, 1) ?? 0.004));
    return 1.25 * 2 * Math.sqrt(Math.max(0, angle) / a);
  }

  /** The most she can push toward her bow now, m/s² (the main drive as it is: hurt, hot or dry). */
  mainAcc() {
    let a = 0;
    for (const t of this.thrusters) if (t.kind === 'main') a += t.force * (t.health ?? 1);
    return a / this.body.mass;
  }

  frame(dt, mode, camera) {
    if (this.msg && (this.msg.t -= dt) <= 0) this.msg = null;
    this.navFrame(dt);
    const cv = this.canvas, g = this.g;
    if (!cv || !g) return;
    // In a turret, seated: only the contact layer (the turret's own sight is weapons/turrets.mjs's, on #c-ghud, under
    // this canvas; it marks the raider and its bandits itself, so they are left to it unless targeted).
    const gun = mode === 'gun' && !!this.guns.seated && !!this.targeting;
    if (mode !== 'helm' && !gun) {
      if (cv.dataset.on) (g.clearRect(0, 0, cv.width, cv.height), delete cv.dataset.on);
      return;
    }
    cv.dataset.on = '1';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) (cv.width = Math.round(w * dpr)), (cv.height = Math.round(h * dpr));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    if (gun) {
      const R = this.guns.raider;
      this.targeting.draw(g, w, h, camera, { seat: 'gun', skip: (c) => c.ref === R || c.kind === 'bandit', palette: { ours: GREEN, foe: RED, goal: '#ffd36a' }, margin: 40, lineY: h - 96 });
      return;
    }
    g.lineWidth = 1.5;
    g.font = '12px ui-monospace, Menlo, monospace';
    g.textAlign = 'left';
    const project = (p) => {
      const v = _c.copy(p).applyMatrix4(camera.matrixWorldInverse);
      if (v.z > -1) return null;
      v.applyMatrix4(camera.projectionMatrix);
      return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
    };
    const q = this.C.obj.quaternion, pos = this.C.obj.position;
    // The first carrier's railgun boresight: a point 20 km down the keel's line. (The spin-drum carrier: the broadside
    // plot instead, her railguns with it.)
    const rail = !!this.guns.W.railgun && !this.guns.railSides;
    const bore = rail ? project(_a.set(0, 0, -20000).applyQuaternion(q).add(pos)) : null;
    const R = rail ? this.guns.railAim(this.aim) : this.guns.broadsideAim(this.aim);
    if (!rail && this.guns.broad) this.broadsidePlot(g, w, h, R); // (a ship with neither has no plot)
    if (bore) {
      g.strokeStyle = R.ready ? GREEN : AMBER;
      g.beginPath();
      g.arc(bore.x, bore.y, 16, 0, Math.PI * 2);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.moveTo(bore.x + dx * 22, bore.y + dy * 22), g.lineTo(bore.x + dx * 30, bore.y + dy * 30);
      g.stroke();
      // The capacitors.
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(bore.x - 30, bore.y + 36, 60, 5);
      g.fillStyle = R.ready ? GREEN : AMBER;
      g.fillRect(bore.x - 30, bore.y + 36, 60 * R.charge, 5);
      g.textAlign = 'center';
      g.fillText(R.stock <= 0 ? 'NO SLUGS' : R.ready ? `RAILGUN READY · ${R.stock}` : this.plant?.hot ? 'RAILGUN: HEAT' : !this.ship.power ? 'RAILGUN: NO POWER' : `CHARGING · ${R.stock}`, bore.x, bore.y + 54);
      g.textAlign = 'left';
    }
    // The raider, and where to point her.
    if (R.target) {
      const p = project(R.target);
      if (p) {
        g.strokeStyle = RED;
        const b = 16;
        g.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.moveTo(p.x + sx * b, p.y + sy * (b - 6)), g.lineTo(p.x + sx * b, p.y + sy * b), g.lineTo(p.x + sx * (b - 6), p.y + sy * b);
        g.stroke();
        g.fillStyle = RED;
        // (Your target already has its name and numbers beside its box: targeting.mjs.)
        if (this.targeting?.target !== this.guns.raider) {
          const label = `${R.label} ${km(R.range)}${R.hull != null && R.label !== 'UNK DRIVE' ? ` · hull ${Math.round(R.hull * 100)}%` : ''}`; // nothing known of an unclassified contact's hull
          const lw = g.measureText(label).width;
          g.fillText(label, Math.max(8, Math.min(w - lw - 8, p.x + b + 6)), Math.max(16, Math.min(h - 8, p.y - 4)));
        }
      }
      const l = R.lead && project(R.lead);
      if (l) {
        g.strokeStyle = AMBER;
        g.beginPath();
        g.moveTo(l.x, l.y - 9), g.lineTo(l.x + 9, l.y), g.lineTo(l.x, l.y + 9), g.lineTo(l.x - 9, l.y), g.closePath();
        g.stroke();
        if (bore && Math.hypot(l.x - bore.x, l.y - bore.y) < 14) {
          g.fillStyle = GREEN;
          g.textAlign = 'center';
          g.fillText('ON', bore.x, bore.y - 22);
          g.textAlign = 'left';
        }
      }
    }
    // Torpedoes in flight: theirs red, ours blue.
    for (const t of this.guns.torps) {
      if (t.dead) continue;
      const p = project(t.pos);
      if (!p) continue;
      g.strokeStyle = g.fillStyle = t.side === 'theirs' ? RED : BLUE;
      g.beginPath();
      g.moveTo(p.x, p.y - 5), g.lineTo(p.x + 5, p.y), g.lineTo(p.x, p.y + 5), g.lineTo(p.x - 5, p.y), g.closePath();
      g.stroke();
    }
    // Prograde and retrograde, against rest.
    const v = _b.copy(this.body.vel).sub(this.helm.ref);
    const speed = v.length();
    if (speed > 1) {
      const pro = project(_a.copy(v).normalize().multiplyScalar(30000).add(pos));
      if (pro) {
        g.strokeStyle = GREEN;
        g.beginPath();
        g.arc(pro.x, pro.y, 8, 0, Math.PI * 2);
        g.moveTo(pro.x + 8, pro.y), g.lineTo(pro.x + 16, pro.y);
        g.moveTo(pro.x - 8, pro.y), g.lineTo(pro.x - 16, pro.y);
        g.moveTo(pro.x, pro.y - 8), g.lineTo(pro.x, pro.y - 14);
        g.stroke();
      }
      const retro = project(_a.copy(v).normalize().multiplyScalar(-30000).add(pos));
      if (retro) {
        g.strokeStyle = AMBER;
        g.beginPath();
        g.arc(retro.x, retro.y, 8, 0, Math.PI * 2);
        g.moveTo(retro.x - 5.6, retro.y - 5.6), g.lineTo(retro.x + 5.6, retro.y + 5.6);
        g.moveTo(retro.x + 5.6, retro.y - 5.6), g.lineTo(retro.x - 5.6, retro.y + 5.6);
        g.stroke();
      }
    }
    // The nav plot.
    const N = this.nav;
    let panel = [];
    if (N) {
      const p = project(N.at);
      if (p) {
        g.strokeStyle = g.fillStyle = BLUE;
        g.beginPath();
        g.moveTo(p.x, p.y - 12), g.lineTo(p.x + 12, p.y), g.lineTo(p.x, p.y + 12), g.lineTo(p.x - 12, p.y), g.closePath();
        g.moveTo(p.x, p.y - 4), g.lineTo(p.x, p.y + 4);
        g.stroke();
        g.fillText(`${N.name} ${km(N.range)}`, p.x + 16, p.y + 4);
      } else {
        // Behind or off the view: an arrow at the edge.
        const vv = _a.copy(N.at).applyMatrix4(camera.matrixWorldInverse);
        const ang = Math.atan2(-vv.y, vv.x);
        const ex = w / 2 + Math.cos(ang) * Math.min(w, h) * 0.42, ey = h / 2 + Math.sin(ang) * Math.min(w, h) * 0.42;
        g.fillStyle = BLUE;
        g.beginPath();
        g.moveTo(ex + Math.cos(ang) * 14, ey + Math.sin(ang) * 14);
        g.lineTo(ex + Math.cos(ang + 2.5) * 10, ey + Math.sin(ang + 2.5) * 10);
        g.lineTo(ex + Math.cos(ang - 2.5) * 10, ey + Math.sin(ang - 2.5) * 10);
        g.fill();
        g.fillText(`${N.name} ${km(N.range)}`, ex - 40, ey + (Math.sin(ang) > 0 ? -16 : 24));
      }
      const t = N.closing > 0.5 ? N.range / N.closing : null;
      panel = [
        [`NAV ${N.name}  ${km(N.range)}  closing ${N.closing.toFixed(0)} m/s`, BLUE],
        [`to stop: ${N.turn > 3 ? `turn ${Math.round(N.turn)} s, then ` : ''}burn, ${km(N.stop)} in all${t ? `  ·  there in ${Math.round(t)} s at this speed` : ''}`, N.call === 'flip' ? AMBER : TEXT]
      ];
      if (N.call === 'flip' && Math.floor(performance.now() / 400) % 2 === 0) {
        g.font = '600 15px ui-monospace, Menlo, monospace';
        g.textAlign = 'center';
        g.fillStyle = AMBER;
        g.fillText('FLIP AND BURN: nose onto ⊗, then hold W', w / 2, h * 0.24);
        g.textAlign = 'left';
        g.font = '12px ui-monospace, Menlo, monospace';
      } else if (N.call === 'brake') {
        g.font = '600 14px ui-monospace, Menlo, monospace';
        g.textAlign = 'center';
        g.fillStyle = GREEN;
        g.fillText('BRAKING: keep the drive burning', w / 2, h * 0.24);
        g.textAlign = 'left';
        g.font = '12px ui-monospace, Menlo, monospace';
      } else if (N.call === 'over') {
        g.font = '600 14px ui-monospace, Menlo, monospace';
        g.textAlign = 'center';
        g.fillStyle = RED;
        g.fillText('OVERSHOOTING: you cannot stop in time', w / 2, h * 0.24);
        g.textAlign = 'left';
        g.font = '12px ui-monospace, Menlo, monospace';
      }
    }
    // A raid seen coming (contacts.mjs): the CIC's numbers on the panel, and an arrow at the edge while it is off the
    // view (on it, the bracket above marks it).
    const T = this.contacts?.track;
    if (T) {
      const at = T.R.obj.position;
      if (!project(at)) {
        const vv = _a.copy(at).applyMatrix4(camera.matrixWorldInverse);
        const ang = Math.atan2(-vv.y, vv.x);
        const ex = w / 2 + Math.cos(ang) * Math.min(w, h) * 0.42, ey = h / 2 + Math.sin(ang) * Math.min(w, h) * 0.42;
        g.fillStyle = RED;
        g.beginPath();
        g.moveTo(ex + Math.cos(ang) * 14, ey + Math.sin(ang) * 14);
        g.lineTo(ex + Math.cos(ang + 2.5) * 10, ey + Math.sin(ang + 2.5) * 10);
        g.lineTo(ex + Math.cos(ang - 2.5) * 10, ey + Math.sin(ang - 2.5) * 10);
        g.fill();
        g.fillText(`${T.R.label} ${km(T.range)}`, ex - 40, ey + (Math.sin(ang) > 0 ? -16 : 24));
      }
      const eta = T.range <= (this.guns.W.raider.approach?.weapons ?? 0) ? 'IN WEAPONS RANGE' : T.eta != null ? `weapons range in ${Math.floor(T.eta / 60)}:${String(Math.floor(T.eta % 60)).padStart(2, '0')}` : 'weapons range: —';
      panel.unshift([`CIC ${T.R.label}  brg ${T.brg}  ${km(T.range)}  closing ${km(Math.abs(T.closing))}/s  ${T.doing}`, T.known ? RED : AMBER], [eta, T.eta != null && T.eta < 60 ? RED : AMBER]);
    }
    // Out from a berth: the docking display (recovery.mjs).
    if (this.dock) {
      this.dock.draw(g, w, h, project);
      g.lineWidth = 1.5;
      g.font = '12px ui-monospace, Menlo, monospace';
      g.textAlign = 'left';
    }
    // The crew's pilot has her (pilot.mjs): who, and what they are doing.
    if (this.pilot?.hasHelm) {
      const text = this.pilot.status().toUpperCase();
      g.font = '600 14px ui-monospace, Menlo, monospace';
      g.textAlign = 'center';
      const tw = g.measureText(text).width;
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.fillRect(w / 2 - tw / 2 - 10, h * 0.1 - 16, tw + 20, 23);
      g.fillStyle = AMBER;
      g.fillText(text, w / 2, h * 0.1);
      g.font = '12px ui-monospace, Menlo, monospace';
      g.textAlign = 'left';
    }
    // Everything about her (targeting.mjs): ours, foes, the objectives, the target boxed. The raider is bracketed above
    // (with its gun solution), so it gets no second mark unless it is the target.
    this.targeting?.draw(g, w, h, camera, { seat: 'helm', skip: (c) => c.ref === this.guns.raider && !!R.target, palette: { ours: GREEN, foe: RED, goal: '#ffd36a' }, margin: 40, lineY: h - 96 });
    g.lineWidth = 1.5;
    g.textBaseline = 'alphabetic';
    // The plant, and the panel.
    const P = this.plant;
    if (P) {
      const rad = P.radiators.reduce((s, r) => s + r.k, 0) / Math.max(1, P.radiators.length);
      panel.push([`heat ${Math.round(P.heat * 100)}%${P.hot ? '  FULL' : ''}  ·  radiators ${rad > 0.95 ? 'spread' : rad < 0.05 ? 'folded' : 'moving'} (G)`, P.hot ? RED : P.heat > 0.8 ? AMBER : TEXT]);
      panel.push([`reaction mass ${Math.round((P.prop / P.prop0) * 100)}%  ·  Δv ${(P.dv() / 1000).toFixed(1)} km/s${P.leaking ? '  LEAKING' : ''}`, P.leaking ? RED : TEXT]);
    }
    panel.push(this.guns.pdLine(RED));
    g.font = '12px ui-monospace, Menlo, monospace';
    const x0 = w - 18;
    g.textAlign = 'right';
    panel.forEach(([s, col], i) => {
      const y = h - 70 - (panel.length - 1 - i) * 18;
      g.fillStyle = 'rgba(0,0,0,0.5)';
      const tw = g.measureText(s).width;
      g.fillRect(x0 - tw - 6, y - 13, tw + 12, 17);
      g.fillStyle = col;
      g.fillText(s, x0, y);
    });
    g.textAlign = 'left';
    if (this.msg) {
      g.font = '13px ui-monospace, Menlo, monospace';
      g.textAlign = 'center';
      g.fillStyle = 'rgba(0,0,0,0.55)';
      const tw = g.measureText(this.msg.text).width;
      g.fillRect(w / 2 - tw / 2 - 8, h * 0.7 - 15, tw + 16, 21);
      g.fillStyle = TEXT;
      g.fillText(this.msg.text, w / 2, h * 0.7);
      g.textAlign = 'left';
    }
  }

  /** The broadside plot, bottom left: the ship from above (bow up), each side's arc off the beam, green when that side
   *  is ready, and the raider's bearing as a red dot (hollow when it is above or below her more than the arc allows).
   *  Turn her until the dot sits in a green arc, and click. */
  broadsidePlot(g, w, h, R) {
    const B = this.guns.W.broadside, cx = 150, cy = h - 200, r = 58, arc = (B.arc * Math.PI) / 180;
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.beginPath();
    g.arc(cx, cy, r + 14, 0, Math.PI * 2);
    g.fill();
    for (const s of R.sides) {
      const mid = s.k === 'port' ? Math.PI : 0; // screen angle of the beam: port to the left
      g.fillStyle = s.ready ? 'rgba(125,255,176,0.22)' : 'rgba(255,194,74,0.14)';
      g.strokeStyle = s.ready ? GREEN : AMBER;
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, r, mid - arc, mid + arc);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = !s.fed ? RED : s.ready ? GREEN : AMBER;
      g.textAlign = s.k === 'port' ? 'right' : 'left';
      const word = !s.fed ? 'MAG HIT' : s.stock <= 0 ? 'EMPTY' : s.ready ? `READY ${s.stock}` : `RELOAD ${Math.round(s.reload * 100)}%`;
      g.fillText(word, cx + (s.k === 'port' ? -r - 18 : r + 18), cy + 4);
    }
    // The broadside railguns: each a line straight out along its beam, and its charge under the side's torpedoes.
    for (const s of R.rails ?? []) {
      const sx = s.k === 'port' ? -1 : 1;
      g.strokeStyle = g.fillStyle = !s.ok ? RED : s.bears && s.ready ? GREEN : s.ready ? TEXT : AMBER;
      g.lineWidth = s.bears ? 3.5 : 2;
      g.beginPath();
      g.moveTo(cx + sx * 6, cy), g.lineTo(cx + sx * (r + 12), cy);
      g.moveTo(cx + sx * (r + 12), cy - 5), g.lineTo(cx + sx * (r + 12), cy + 5); // the muzzle
      g.stroke();
      g.lineWidth = 1;
      g.textAlign = s.k === 'port' ? 'right' : 'left';
      const word = !s.ok ? 'RAIL WRECKED' : s.stock <= 0 ? 'RAIL EMPTY' : s.ready ? `RAIL ${s.stock}` : `RAIL ${Math.round(s.charge * 100)}%`;
      g.fillText(word, cx + sx * (r + 18), cy + 20);
      // Off the line, under the plot: how far ahead or astern of the beam the raider will be, above or below it, and
      // the roll that fixes the height (the raider sweeps along its pass by itself; the roll is the helmsman's).
      if (s.miss != null && !s.bears) {
        const parts = [];
        if (Math.abs(s.ahead) >= 1) parts.push(`${Math.round(Math.abs(s.ahead))}° ${s.ahead > 0 ? 'ahead' : 'astern'}`);
        if (Math.abs(s.high) >= 1) parts.push(`${Math.round(Math.abs(s.high))}° ${s.high > 0 ? 'high' : 'low'}: roll ${s.k} ${s.high > 0 ? 'up' : 'down'}`);
        const line = `${s.k.toUpperCase()} RAIL ${parts.join(' · ') || `off ${Math.round(s.miss)} m`}`;
        g.textAlign = 'left';
        g.fillText(line, Math.max(8, cx - g.measureText(line).width / 2), cy + r + 46);
      }
    }
    // The ship: a long box, bow up.
    g.strokeStyle = TEXT;
    g.strokeRect(cx - 4, cy - 26, 8, 52);
    g.beginPath();
    g.moveTo(cx - 4, cy - 26), g.lineTo(cx, cy - 34), g.lineTo(cx + 4, cy - 26);
    g.stroke();
    if (R.dir) {
      const flat = Math.hypot(R.dir.x, R.dir.z), a = Math.atan2(R.dir.z, R.dir.x); // ship frame: -z is the bow (up)
      const px = cx + Math.cos(a) * r * 0.82, py = cy + Math.sin(a) * r * 0.82;
      g.strokeStyle = g.fillStyle = RED;
      g.beginPath();
      g.moveTo(cx, cy), g.lineTo(px, py);
      g.stroke();
      g.beginPath();
      g.arc(px, py, 5, 0, Math.PI * 2);
      if (flat > Math.cos(arc)) g.fill();
      else g.stroke();
    }
    g.textAlign = 'center';
    g.fillStyle = R.bears || R.railBears ? GREEN : TEXT;
    const calls = [R.bears && `${R.bears.toUpperCase()} BEARS: click`, R.railBears && `RAIL ON: Q`].filter(Boolean);
    g.fillText(calls.length ? calls.join(' · ') : R.target ? 'Turn her side onto the raider' : 'BROADSIDE', cx, cy + r + 30);
    g.textAlign = 'left';
  }

  /** The waypoint's numbers, every frame (whether you are at the helm or not): range, closing speed, the distance to
   *  stop, the call, and arriving. */
  navFrame(dt) {
    const N = this.nav;
    if (!N) return;
    N.t += dt;
    const to = _a.subVectors(N.at, this.C.obj.position);
    N.range = to.length();
    const v = _b.copy(this.body.vel).sub(this.helm.ref);
    N.closing = N.range > 1 ? v.dot(to) / N.range : 0;
    const a = Math.max(0.05, this.mainAcc());
    // To stop: turn the nose onto retrograde (coasting all the while), then burn.
    const fwd = _c.set(0, 0, -1).applyQuaternion(this.C.obj.quaternion);
    const off = N.closing > 0.5 ? Math.acos(Math.max(-1, Math.min(1, -fwd.dot(to) / N.range))) : 0;
    N.turn = this.turnTime(off);
    // A drive that has been cold a while is called before it lights (main.mjs, the spin-drum carrier): coasting then too.
    const light = this.lightDelay?.() ?? 0;
    N.stop = N.closing > 0 ? N.closing * (N.turn + light) + (N.closing * N.closing) / (2 * a) : 0;
    const was = N.call;
    N.call = N.closing > 3 && N.stop > N.range * 1.05 + 500 ? 'over' : N.closing > 3 && N.stop > N.range * 0.92 ? (off < 0.2 ? 'brake' : 'flip') : 'cruise';
    if (N.call === 'flip' && was !== 'flip' && !N.flipCalled) {
      N.flipCalled = true;
      this.C.bus?.emit('call', { id: 'nav-turnover' });
    }
    if (N.range < 2000 && v.length() < 20) {
      this.arrivals++;
      this.say(`On station at ${N.name}: ${km(N.range)} off, ${v.length().toFixed(1)} m/s. Well flown.`, 6);
      this.C.bus?.emit('call', { id: 'nav-on-station', name: cap(N.name) });
      const done = N;
      this.nav = null;
      this.onArrive?.(done);
    }
  }
}
