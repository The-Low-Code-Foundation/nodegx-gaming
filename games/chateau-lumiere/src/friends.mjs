// The castle's friends from round 2, drawn in code (SCOPE.md §8: "mini-games with funny castle characters"):
//   makeOwl()        Archivist Hoot, the Library's owl, in round spectacles (the reading nook)
//   makeFrog()       Maestro Fig, the Music Room's frog in a tailcoat, with a baton (the piano)
//   makeButterfly()  Madame Lune, the moonlight butterfly the Midnight Moth Queen turns back into (the ball)
// Each returns { group, update(dt, t), mood(name) }: `group` stands on its origin and faces +Z; `mood('happy')` makes
// it bounce (a right answer, a finished tune), `mood('think')` tilts its head, anything else is calm.
import * as THREE from 'three';
import { canvasTexture, glow } from './look.mjs';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
function sphere(r, mat, x = 0, y = 0, z = 0, parent, seg = 20) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent?.add(m);
  return m;
}
// An eye that looks about and blinks: a white ball, an iris, a pupil, a glint, and a lid that closes over it.
function eye(r, iris, parent, x, y, z, lidColour) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  sphere(r, std(0xffffff, { roughness: 0.25 }), 0, 0, 0, g);
  const look = new THREE.Group();
  g.add(look);
  const ir = sphere(r * 0.62, std(iris, { roughness: 0.3, emissive: iris, emissiveIntensity: 0.15 }), 0, 0, r * 0.52, look);
  ir.scale.z = 0.5;
  const pu = sphere(r * 0.34, std(0x120c10, { roughness: 0.2 }), 0, 0, r * 0.74, look);
  pu.scale.z = 0.5;
  sphere(r * 0.12, new THREE.MeshBasicMaterial({ color: 0xffffff }), r * 0.18, r * 0.2, r * 0.9, look, 8);
  const lid = new THREE.Mesh(new THREE.SphereGeometry(r * 1.06, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), std(lidColour));
  lid.rotation.x = -Math.PI / 2 + 0.2;
  lid.scale.setScalar(1);
  g.add(lid);
  return { g, look, lid };
}

// Blinking and glancing, shared by all three.
function blinker(eyes) {
  let next = 1.5, shut = 0, gaze = 0;
  return (dt, t) => {
    next -= dt;
    if (next < 0) {
      shut = 0.14;
      next = 2 + Math.random() * 3;
    }
    shut = Math.max(0, shut - dt);
    const closed = shut > 0 ? Math.sin((shut / 0.14) * Math.PI) : 0;
    gaze += dt;
    const gx = Math.sin(t * 0.7) * 0.25, gy = Math.sin(t * 0.45 + 1) * 0.12;
    for (const e of eyes) {
      e.lid.rotation.x = -Math.PI / 2 + 0.2 + closed * 1.9;
      e.look.rotation.set(gy, gx, 0);
    }
  };
}

// ── Archivist Hoot ────────────────────────────────────────────────────────────────────────────────────────────────
const featherTex = () =>
  canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#a07a58';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < 9; y++)
      for (let x = 0; x < 9; x++) {
        g.fillStyle = (x + y) % 2 ? '#8a6446' : '#b48c68';
        g.beginPath();
        g.arc(x * 16 + (y % 2) * 8, y * 16, 9, 0, Math.PI);
        g.fill();
      }
  });
export function makeOwl() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const brown = std(0xffffff, { map: featherTex(), roughness: 0.85 });
  const cream = std(0xf4e2c4, { roughness: 0.85 });
  const orange = std(0xf0a040, { roughness: 0.5 });
  const torso = sphere(0.17, brown, 0, 0.19, 0, body);
  torso.scale.set(1, 1.2, 0.95);
  const belly = sphere(0.13, cream, 0, 0.17, 0.07, body);
  belly.scale.set(1, 1.2, 0.6);
  const head = new THREE.Group();
  head.position.y = 0.4;
  body.add(head);
  const skull = sphere(0.15, brown, 0, 0, 0, head);
  skull.scale.set(1.12, 0.95, 0.95);
  for (const s of [-1, 1]) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), cream);
    disc.position.set(s * 0.062, 0.0, 0.135);
    disc.rotation.y = s * 0.25;
    head.add(disc);
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.11, 8), brown);
    tuft.position.set(s * 0.11, 0.15, 0);
    tuft.rotation.z = -s * 0.45;
    head.add(tuft);
    const wing = sphere(0.12, brown, s * 0.16, 0.2, -0.01, body);
    wing.scale.set(0.35, 1.1, 0.85);
    wing.name = s < 0 ? 'wingL' : 'wingR';
    for (const t of [-1, 0, 1]) {
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.04, 4, 6), orange);
      toe.rotation.x = Math.PI / 2;
      toe.position.set(s * 0.06 + t * 0.02, 0.012, 0.06);
      body.add(toe);
    }
  }
  const eyes = [-1, 1].map((s) => eye(0.045, 0xf2a019, head, s * 0.062, 0.005, 0.12, 0x9a7454));
  // Round gold spectacles: he is the archivist.
  const goldM = std(0xf3cf6b, { metalness: 0.85, roughness: 0.3 });
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.006, 6, 24), goldM);
    rim.position.set(s * 0.062, 0.005, 0.175);
    head.add(rim);
  }
  const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 6), goldM);
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, 0.02, 0.178);
  head.add(bridge);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.06, 8), orange);
  beak.rotation.x = Math.PI / 2 + 0.6;
  beak.position.set(0, -0.045, 0.16);
  head.add(beak);
  const wings = ['wingL', 'wingR'].map((n) => body.getObjectByName(n));
  const blink = blinker(eyes);
  let mood = 'calm', moodT = 0;
  return {
    group,
    mood(m) {
      mood = m;
      moodT = 0;
    },
    update(dt, t) {
      blink(dt, t);
      moodT += dt;
      const happy = mood === 'happy' && moodT < 1.6;
      body.position.y = happy ? Math.abs(Math.sin(moodT * 9)) * 0.06 : 0;
      for (const [i, w] of wings.entries()) w.rotation.z = (i ? -1 : 1) * (happy ? 0.3 + Math.sin(moodT * 22) * 0.5 : Math.sin(t * 1.3) * 0.03);
      // An owl turns its head about, now and then all the way to one side.
      head.rotation.z = mood === 'think' ? 0.35 : Math.sin(t * 0.6) * 0.08;
      head.rotation.y = Math.sin(t * 0.33) * 0.5 * Math.max(0, Math.sin(t * 0.21));
      body.scale.y = 1 + Math.sin(t * 2) * 0.012;
    }
  };
}

// ── Maestro Fig ───────────────────────────────────────────────────────────────────────────────────────────────────
export function makeFrog() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const green = std(0x6cc24a, { roughness: 0.45 });
  const pale = std(0xd8f0a0, { roughness: 0.5 });
  const black = std(0x1a1622, { roughness: 0.55 });
  const white = std(0xffffff, { roughness: 0.6 });
  const torso = sphere(0.13, green, 0, 0.13, 0, body);
  torso.scale.set(1.15, 1, 0.95);
  const tum = sphere(0.1, white, 0, 0.12, 0.05, body);
  tum.scale.set(0.8, 1, 0.6);
  // The tailcoat: a black shell round the back, its tails hanging behind him.
  const coat = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14, Math.PI * 0.25, Math.PI * 1.5), black);
  coat.position.y = 0.13;
  coat.scale.set(1.18, 1.03, 1);
  coat.rotation.y = Math.PI;
  body.add(coat);
  for (const s of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.015), black);
    tail.position.set(s * 0.04, 0.03, -0.13);
    tail.rotation.set(0.25, 0, s * 0.1);
    body.add(tail);
  }
  const head = new THREE.Group();
  head.position.y = 0.27;
  body.add(head);
  const skull = sphere(0.12, green, 0, 0, 0, head);
  skull.scale.set(1.3, 0.8, 1);
  const chin = sphere(0.1, pale, 0, -0.03, 0.04, head);
  chin.scale.set(1.3, 0.6, 0.9);
  const eyes = [-1, 1].map((s) => {
    const bulb = sphere(0.06, green, s * 0.085, 0.08, 0.02, head);
    return eye(0.048, 0xb88a2a, head, s * 0.085, 0.085, 0.045, 0x5aa83c);
  });
  // A wide smile.
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 6, 24, Math.PI * 0.8), std(0x2a4a20));
  smile.rotation.set(0, 0, Math.PI + Math.PI * 0.1);
  smile.position.set(0, 0.0, 0.105);
  smile.scale.y = 0.55;
  head.add(smile);
  // A red bow tie.
  const red = std(0xd8304a, { roughness: 0.45 });
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.05, 4), red);
    wing.rotation.z = s * Math.PI / 2;
    wing.position.set(s * 0.025, 0.205, 0.11);
    body.add(wing);
  }
  sphere(0.014, red, 0, 0.205, 0.115, body, 8);
  // Legs folded under him, an arm holding the baton up.
  for (const s of [-1, 1]) {
    const thigh = sphere(0.06, green, s * 0.11, 0.05, 0.03, body);
    thigh.scale.set(0.8, 0.6, 1.3);
    const foot = sphere(0.035, green, s * 0.13, 0.01, 0.12, body);
    foot.scale.set(1.3, 0.35, 1.2);
  }
  const arm = new THREE.Group();
  arm.position.set(0.13, 0.17, 0.03);
  body.add(arm);
  const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.08, 4, 8), black);
  fore.position.y = 0.05;
  arm.add(fore);
  sphere(0.025, green, 0, 0.11, 0, arm, 10);
  const baton = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.005, 0.16, 6), white);
  baton.position.set(0, 0.17, 0.03);
  baton.rotation.x = 0.4;
  arm.add(baton);
  const blink = blinker(eyes);
  let mood = 'calm', moodT = 0;
  return {
    group,
    mood(m) {
      mood = m;
      moodT = 0;
    },
    update(dt, t) {
      blink(dt, t);
      moodT += dt;
      const happy = mood === 'happy' && moodT < 1.8;
      // He conducts, all the time: a three-beat waltz with the baton.
      const beat = (t * 2.2) % 3;
      arm.rotation.z = -0.5 + Math.sin(t * 2.2 * Math.PI * (2 / 3)) * 0.35;
      arm.rotation.x = -0.2 + Math.cos(t * 2.2 * Math.PI * (2 / 3)) * 0.2;
      body.position.y = happy ? Math.abs(Math.sin(moodT * 8)) * 0.12 : beat < 0.15 ? 0.008 : 0;
      head.rotation.z = mood === 'think' ? -0.3 : Math.sin(t * 1.1) * 0.06;
      body.scale.set(1 + Math.sin(t * 3) * 0.015, 1 - Math.sin(t * 3) * 0.015, 1);
    }
  };
}

// ── Madame Lune ───────────────────────────────────────────────────────────────────────────────────────────────────
const wingTex = () =>
  canvasTexture(256, 256, (g, w, h) => {
    const grad = g.createRadialGradient(w * 0.15, h * 0.85, 10, w * 0.15, h * 0.85, w * 1.05);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, '#c8d8ff');
    grad.addColorStop(0.75, '#7a8af0');
    grad.addColorStop(1, '#2a2a80');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(w * 0.05, h * 0.95);
    g.bezierCurveTo(w * 0.1, h * 0.1, w * 0.9, -h * 0.05, w * 0.95, h * 0.35);
    g.bezierCurveTo(w, h * 0.7, w * 0.4, h * 0.85, w * 0.05, h * 0.95);
    g.fill();
    g.fillStyle = 'rgba(255, 245, 200, 0.95)';
    for (const [x, y, r] of [[0.62, 0.3, 14], [0.78, 0.42, 9], [0.45, 0.45, 7]]) {
      g.beginPath();
      g.arc(w * x, h * y, r, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    g.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.moveTo(w * 0.06, h * 0.94);
      g.lineTo(w * (0.4 + i * 0.12), h * (0.15 + i * 0.1));
      g.stroke();
    }
  });
export function makeButterfly() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.3;
  group.add(body);
  const tex = wingTex();
  const wm = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, roughness: 0.4, emissive: 0x8090ff, emissiveMap: tex, emissiveIntensity: 0.45 });
  const wings = [];
  for (const s of [-1, 1])
    for (const [up, size] of [[1, 0.5], [-1, 0.34]]) {
      const pivot = new THREE.Group();
      body.add(pivot);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size), wm);
      // The texture's root corner sits on the body; the wing spreads out to the side, up (fore) or down (hind).
      plane.position.set(s * size * 0.48, up * size * 0.45, 0);
      plane.scale.set(s, up, 1);
      pivot.add(plane);
      wings.push({ pivot, s });
    }
  const silver = std(0xdfe6ff, { metalness: 0.6, roughness: 0.3, emissive: 0x8fa0ff, emissiveIntensity: 0.3 });
  const thorax = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.22, 6, 10), silver);
  body.add(thorax);
  const headB = sphere(0.045, silver, 0, 0.17, 0, body, 14);
  const eyes = [-1, 1].map((s) => eye(0.022, 0x6a5adf, body, s * 0.03, 0.18, 0.03, 0xdfe6ff));
  for (const s of [-1, 1]) {
    const pts = [new THREE.Vector3(s * 0.01, 0.2, 0), new THREE.Vector3(s * 0.05, 0.3, 0.02), new THREE.Vector3(s * 0.1, 0.36, 0.0)];
    const ant = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.004, 5), silver);
    body.add(ant);
    sphere(0.012, std(0xfff0b0, { emissive: 0xffe08a, emissiveIntensity: 2.2 }), s * 0.1, 0.36, 0, body, 8);
  }
  void headB;
  const halo = glow(0xa8b8ff, 1.4, 1.1);
  body.add(halo);
  const blink = blinker(eyes);
  let mood = 'calm', moodT = 0;
  return {
    group,
    mood(m) {
      mood = m;
      moodT = 0;
    },
    update(dt, t) {
      blink(dt, t);
      moodT += dt;
      const happy = mood === 'happy' && moodT < 2;
      const flap = Math.sin(t * (happy ? 16 : 7));
      for (const { pivot, s } of wings) pivot.rotation.y = s * (0.2 + flap * 0.65);
      // She floats in a slow figure of eight, higher when happy.
      body.position.set(Math.sin(t * 0.5) * 0.25, 1.3 + Math.sin(t * 1.0) * 0.1 + (happy ? 0.25 : 0), Math.sin(t * 1.0) * 0.12);
      body.rotation.z = Math.sin(t * 0.5) * 0.15;
    }
  };
}

// ── Round 3: the Gardens and the first floor ─────────────────────────────────────────────────────────────────────
//   makeSoldier()  Captain Buttons, the Nursery's tin soldier (the Toy Box pairs)
//   makeDiary()    great-aunt's diary, freed in the Royal Bedchamber; it floats, open, and shows her star map
//   makeGnome()    Basile, the Rose Garden's gnome (the flower beds)
//   makePegasus()  Étoile, the Stables' pegasus (a CC0 horse model; loadPegasus() first): setLook(), mud spots to brush, eat(), fly()

// A bouncing body for the happy mood, shared by the small friends.
function moodBody() {
  let mood = 'calm', moodT = 0;
  return {
    set(m) {
      mood = m;
      moodT = 0;
    },
    tick(dt) {
      moodT += dt;
      return { happy: mood === 'happy' && moodT < 1.6, think: mood === 'think', t: moodT };
    }
  };
}

export function makeSoldier() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const red = std(0xd02a3a, { roughness: 0.35, metalness: 0.3 });
  const navy = std(0x1e2a6a, { roughness: 0.35, metalness: 0.3 });
  const gold = std(0xf3cf6b, { metalness: 0.85, roughness: 0.3 });
  const skin = std(0xffe0c8, { roughness: 0.45 });
  const black = std(0x15121a, { roughness: 0.3, metalness: 0.4 });
  const cyl = (rt, rb, h, m, x, y, z, parent = body) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 16), m);
    c.position.set(x, y, z);
    c.castShadow = true;
    parent.add(c);
    return c;
  };
  // Legs (navy with a gold stripe), a round red jacket with gold buttons and a white belt, the tall black hat.
  for (const s of [-1, 1]) {
    cyl(0.045, 0.045, 0.3, navy, s * 0.055, 0.17, 0);
    cyl(0.047, 0.047, 0.3, gold, s * 0.055 + s * 0.035, 0.17, 0).scale.set(0.12, 1, 0.3);
    cyl(0.05, 0.055, 0.04, black, s * 0.055, 0.02, 0.01);
  }
  cyl(0.11, 0.1, 0.26, red, 0, 0.45, 0);
  cyl(0.112, 0.112, 0.035, std(0xffffff, { roughness: 0.5 }), 0, 0.36, 0);
  for (let i = 0; i < 3; i++) sphere(0.012, gold, 0, 0.42 + i * 0.05, 0.105, body, 8);
  for (const s of [-1, 1]) {
    const ep = cyl(0.04, 0.04, 0.025, gold, s * 0.12, 0.57, 0);
    ep.rotation.z = s * 0.3;
  }
  const arms = [-1, 1].map((s) => {
    const a = new THREE.Group();
    a.position.set(s * 0.125, 0.56, 0);
    body.add(a);
    const sl = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.15, 4, 8), red);
    sl.position.y = -0.1;
    a.add(sl);
    sphere(0.032, std(0xffffff), 0, -0.2, 0, a, 10);
    return a;
  });
  const head = new THREE.Group();
  head.position.y = 0.66;
  body.add(head);
  sphere(0.085, skin, 0, 0, 0, head);
  for (const s of [-1, 1]) {
    const cheek = sphere(0.022, std(0xff8aa0, { roughness: 0.6 }), s * 0.05, -0.02, 0.07, head, 10);
    cheek.scale.z = 0.4;
  }
  const eyes = [-1, 1].map((s) => eye(0.018, 0x2a3a7a, head, s * 0.03, 0.01, 0.075, 0xffe0c8));
  const tache = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.007, 6, 12, Math.PI), black);
  tache.position.set(0, -0.03, 0.082);
  tache.rotation.z = Math.PI;
  head.add(tache);
  const hat = cyl(0.075, 0.085, 0.18, black, 0, 0.13, 0, head);
  void hat;
  cyl(0.088, 0.088, 0.02, gold, 0, 0.05, 0, head);
  sphere(0.02, gold, 0, 0.17, 0.075, head, 10);
  const plume = sphere(0.03, red, 0, 0.25, 0, head, 10);
  plume.scale.set(0.7, 1.5, 0.7);
  // His wind-up key, turning in his back.
  const key = new THREE.Group();
  key.position.set(0, 0.47, -0.11);
  body.add(key);
  cyl(0.008, 0.008, 0.06, gold, 0, 0, -0.03, key).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.007, 6, 14), gold);
    loop.position.set(s * 0.03, 0, -0.065);
    key.add(loop);
  }
  const blink = blinker(eyes);
  const m = moodBody();
  return {
    group,
    mood: (x) => m.set(x),
    update(dt, t) {
      blink(dt, t);
      const { happy, think, t: mt } = m.tick(dt);
      key.rotation.z = t * 2;
      // He stands to attention, swinging his arms as if marching on the spot; a salute when happy.
      arms[0].rotation.x = Math.sin(t * 3) * 0.3;
      arms[1].rotation.x = happy ? -2.6 : -Math.sin(t * 3) * 0.3;
      arms[1].rotation.z = happy ? 0.5 : 0;
      body.position.y = happy ? Math.abs(Math.sin(mt * 9)) * 0.05 : Math.abs(Math.sin(t * 3)) * 0.008;
      head.rotation.z = think ? 0.25 : 0;
    }
  };
}

// Great-aunt's diary: a red leather book, open, its pages turning slowly, a soft gold glow under it; it floats.
export function makeDiary() {
  const group = new THREE.Group();
  const book = new THREE.Group();
  book.position.y = 1.4;
  group.add(book);
  const leather = std(0x9a2438, { roughness: 0.5 });
  const gold = std(0xf3cf6b, { metalness: 0.85, roughness: 0.3, emissive: 0x6a4a10, emissiveIntensity: 0.3 });
  const paper = std(0xfbf2dc, { roughness: 0.9, side: THREE.DoubleSide });
  const writing = canvasTexture(128, 160, (g, w, h) => {
    g.fillStyle = '#fbf2dc';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90, 50, 40, 0.6)';
    g.lineWidth = 2;
    for (let y = 18; y < h - 10; y += 11) {
      g.beginPath();
      g.moveTo(12, y);
      for (let x = 12; x < w - 12; x += 6) g.lineTo(x, y + Math.sin(x * 0.7 + y) * 1.6);
      g.stroke();
    }
  });
  const page = new THREE.MeshStandardMaterial({ map: writing, roughness: 0.9, side: THREE.DoubleSide });
  const halves = [-1, 1].map((s) => {
    const half = new THREE.Group();
    book.add(half);
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 0.34), leather);
    cover.position.x = s * 0.13;
    half.add(cover);
    const stack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.32), paper);
    stack.position.set(s * 0.125, 0.02, 0);
    half.add(stack);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.32).rotateX(-Math.PI / 2), page);
    top.position.set(s * 0.125, 0.036, 0);
    half.add(top);
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.014, 0.04), gold);
    corner.position.set(s * 0.245, 0, 0.155);
    half.add(corner);
    half.rotation.z = s * -0.18;
    return half;
  });
  // A page that turns over and over, slowly.
  const turner = new THREE.Group();
  turner.position.y = 0.04;
  book.add(turner);
  const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.32).rotateX(-Math.PI / 2), page);
  leaf.position.x = 0.12;
  turner.add(leaf);
  const halo = glow(0xffd27a, 1.1, 1.0);
  book.add(halo);
  const sparkles = [];
  for (let i = 0; i < 8; i++) {
    const sp = sphere(0.008, new THREE.MeshBasicMaterial({ color: 0xfff0b0 }), 0, 0, 0, book, 6);
    sparkles.push(sp);
  }
  const m = moodBody();
  return {
    group,
    mood: (x) => m.set(x),
    update(dt, t) {
      const { happy, think } = m.tick(dt);
      book.position.y = 1.4 + Math.sin(t * 1.3) * 0.06 + (happy ? 0.15 : 0);
      book.rotation.y = Math.sin(t * 0.4) * 0.3;
      book.rotation.x = 0.5 + (think ? 0.25 : 0);
      turner.rotation.z = -((t * (happy ? 1.6 : 0.5)) % Math.PI);
      for (const [i, h] of halves.entries()) h.rotation.z = (i ? 1 : -1) * (0.18 + Math.sin(t * 1.3) * 0.05);
      sparkles.forEach((s, i) => {
        const a = t * 0.8 + (i / sparkles.length) * Math.PI * 2;
        s.position.set(Math.cos(a) * 0.3, Math.sin(t * 2 + i) * 0.08, Math.sin(a) * 0.3);
      });
    }
  };
}

// Basile the gnome: a tall red hat, a white beard, a round nose, a blue coat, little boots, a watering can.
export function makeGnome() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const blue = std(0x3a5ac8, { roughness: 0.6 });
  const red = std(0xd8303a, { roughness: 0.55 });
  const beard = std(0xf8f4ec, { roughness: 0.9 });
  const skin = std(0xffc8a8, { roughness: 0.5 });
  const brown = std(0x6a4024, { roughness: 0.7 });
  const coat = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.32, 20), blue);
  coat.position.y = 0.2;
  coat.castShadow = true;
  body.add(coat);
  sphere(0.06, brown, -0.07, 0.04, 0.03, body, 10).scale.set(1, 0.6, 1.4);
  sphere(0.06, brown, 0.07, 0.04, 0.03, body, 10).scale.set(1, 0.6, 1.4);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.014, 6, 24), brown);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.2;
  body.add(belt);
  const head = new THREE.Group();
  head.position.y = 0.42;
  body.add(head);
  sphere(0.085, skin, 0, 0, 0, head);
  const b = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 16), beard);
  b.rotation.x = Math.PI;
  b.position.set(0, -0.1, 0.04);
  head.add(b);
  sphere(0.032, std(0xff9a88, { roughness: 0.4 }), 0, -0.005, 0.085, head, 12);
  const eyes = [-1, 1].map((s) => eye(0.016, 0x3a6a3a, head, s * 0.035, 0.03, 0.07, 0xffc8a8));
  for (const s of [-1, 1]) {
    const brow = sphere(0.02, beard, s * 0.04, 0.06, 0.07, head, 8);
    brow.scale.set(1.4, 0.5, 0.6);
  }
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 20), red);
  hat.position.y = 0.2;
  hat.rotation.z = 0.15;
  head.add(hat);
  // The watering can in his right hand.
  const can = new THREE.Group();
  can.position.set(0.17, 0.2, 0.06);
  body.add(can);
  const tin = std(0x9ac8b8, { metalness: 0.6, roughness: 0.35 });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.09, 14), tin);
  can.add(pot);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.12, 8), tin);
  spout.position.set(0.06, 0.03, 0);
  spout.rotation.z = -1.0;
  can.add(spout);
  const blink = blinker(eyes);
  const m = moodBody();
  return {
    group,
    can,
    mood: (x) => m.set(x),
    update(dt, t) {
      blink(dt, t);
      const { happy, think, t: mt } = m.tick(dt);
      body.position.y = happy ? Math.abs(Math.sin(mt * 9)) * 0.08 : 0;
      head.rotation.z = think ? 0.3 : Math.sin(t * 0.9) * 0.06;
      hat.rotation.z = 0.15 + Math.sin(t * 1.7) * 0.06;
      can.rotation.z = happy ? -0.6 : Math.sin(t * 0.8) * 0.05;
    }
  };
}

// Étoile, the pegasus. Round 5: the drawn-in-code foal ("it looks ridiculous", 12-02) became Quaternius's White Horse
// (assets/animals/white-horse.glb, CC0, rigged, 13 animations), recoloured, with feathered wings, a ribbon, a blanket
// and the mud spots fixed to its bones so they move with it. loadPegasus() must have resolved first (main.mjs boot).
// For the grooming game: setLook({ mane, ribbon, blanket, hooves, sparkle }) colours (null = none), `mud` (meshes to
// tap; brush(mesh) clears one), eat() (head down to the bucket), fly() (a little flight, resolves on landing). For a
// fight: soar(true) gallops and flaps until soar(false). dispose() frees what is hers (the horse's mesh is shared).
let horse = null;
export async function loadPegasus() {
  if (horse) return horse;
  const [{ GLTFLoader }, SkeletonUtils] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/SkeletonUtils.js')]);
  const gltf = await new GLTFLoader().loadAsync('assets/animals/white-horse.glb');
  // The file has each clip twice ('Idle' and 'AnimalArmature|Idle'): keep the short names.
  horse = { gltf, clone: SkeletonUtils.clone, clips: Object.fromEntries(gltf.animations.filter((a) => !a.name.includes('|')).map((a) => [a.name, a])) };
  return horse;
}

const HORSE_SCALE = 0.28; // the model is 4.85 units tall: this makes her a 1.36 m foal (the Stables scale her up a little)
export function makePegasus() {
  if (!horse) throw new Error('makePegasus: call loadPegasus() first');
  const group = new THREE.Group();
  const body = new THREE.Group(); // lifted and spun for her flight
  group.add(body);
  const model = horse.clone(horse.gltf.scene);
  model.scale.setScalar(HORSE_SCALE);
  body.add(model);
  const own = []; // geometries and materials made here, for dispose()
  const mk = (m) => (own.push(m), m);
  // Her colours: the model's materials by name, cloned so each Étoile can be dressed on her own.
  const mats = {};
  const COLOURS = { Main: 0xfbf8ff, Main_Light: 0xfff0f6, Muzzle: 0xffc8da, Hair: 0xffa8d0, Hooves: 0xc8b0d8 };
  const meshes = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.frustumCulled = false; // a skinned mesh's box is its rest pose: in flight it would vanish at the screen's edge
    meshes.push(o);
    const name = o.material.name;
    mats[name] ??= mk(o.material.clone());
    o.material = mats[name];
    if (COLOURS[name] !== undefined) {
      mats[name].color.set(COLOURS[name]);
      mats[name].roughness = name === 'Hooves' ? 0.4 : 0.6;
      mats[name].metalness = name === 'Hooves' ? 0.2 : 0;
    }
  });
  const coat = mats.Main, maneM = mats.Hair, hoofM = mats.Hooves;
  if (coat) coat.emissive = new THREE.Color(0xfff0f8), (coat.emissiveIntensity = 0.06);
  const bones = {};
  model.traverse((o) => o.isBone && (bones[o.name] = o));
  group.updateMatrixWorld(true);
  // Where her coat is, in metres (group space), found by aiming at the rest pose: things sit on it, not in the air.
  const ray = new THREE.Raycaster();
  const surface = (from, dir) => {
    ray.set(from, dir.normalize());
    const hit = ray.intersectObjects(meshes, false)[0];
    return hit ? { point: hit.point.clone(), normal: hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : dir.clone().negate() } : null;
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // Fix an object (placed in group space) to a bone: it keeps where it is now and moves with the bone from then on.
  const pin = (bone, obj) => {
    body.add(obj);
    obj.updateMatrixWorld(true);
    (bones[bone] ?? model).attach(obj);
    return obj;
  };
  const top = (x, z) => surface(V(x, 3, z), V(0, -1, 0))?.point.y ?? 0.9;

  // Wings at the withers: feathers fanned from the shoulder, folded back along her sides at rest.
  const wingM = mk(std(0xffffff, { roughness: 0.45, emissive: 0xffe8f4, emissiveIntensity: 0.15, side: THREE.DoubleSide }));
  const tipM = mk(std(0xffc8e2, { roughness: 0.45, emissive: 0xffe8f4, emissiveIntensity: 0.12, side: THREE.DoubleSide }));
  const featherG = mk(new THREE.SphereGeometry(1, 14, 8));
  const withersZ = 0.3, withersY = top(0, withersZ);
  const wings = [-1, 1].map((s) => {
    const root = new THREE.Group();
    root.position.set(s * 0.1, withersY - 0.02, withersZ);
    pin('Torso3', root);
    const flap = new THREE.Group();
    root.add(flap);
    const feather = (len, wide, dist, ang, y, m) => {
      const f = new THREE.Mesh(featherG, m);
      const a = s > 0 ? ang : -ang;
      f.scale.set(len / 2, 0.012, wide / 2);
      f.rotation.y = a;
      f.position.set(s * Math.cos(ang) * (dist + len / 2), y, -Math.sin(ang) * (dist + len / 2));
      f.castShadow = true;
      flap.add(f);
    };
    // The long flight feathers, then a row of short ones over their roots.
    for (let i = 0; i < 7; i++) feather(0.46 - i * 0.035, 0.085, 0.06 + (6 - i) * 0.012, 0.15 + i * 0.2, -i * 0.004, i < 3 ? tipM : wingM);
    for (let i = 0; i < 5; i++) feather(0.2, 0.08, 0.02, 0.2 + i * 0.25, 0.012, wingM);
    return { flap, s };
  });

  // The mud: brown splotches on her left flank (-x), the side the Stables turn towards the camera.
  const mudM = mk(std(0x6a4a2a, { roughness: 1 }));
  const mudG = mk(new THREE.SphereGeometry(0.05, 10, 8));
  const mud = [];
  // Below where the folded wing lies, and on her neck, rump and legs. [bone, height, along her (+z is forwards)]; three
  // drops the dots from bone names, and her -x side is the model's right (R).
  const MUD = [['Neck2', 1.0, 0.55], ['Torso3', 0.62, 0.25], ['Torso2', 0.58, 0.02], ['Torso', 0.68, -0.22], ['Back', 0.82, -0.48], ['Back', 0.62, -0.52], ['FrontUpperLegR', 0.42, 0.33], ['BackUpperLegR', 0.45, -0.42]];
  for (const [bone, y, z] of MUD) {
    const hit = surface(V(-2, y, z), V(1, 0, 0));
    if (!hit) continue;
    const spot = new THREE.Mesh(mudG, mudM);
    spot.scale.set(1, 1, 0.35);
    spot.position.copy(hit.point);
    spot.lookAt(hit.point.clone().add(hit.normal));
    spot.userData.mud = true;
    mud.push(pin(bone, spot));
  }

  // A ribbon (a bow between her ears) and a blanket over her back: hidden until picked.
  const ribbonM = mk(std(0xff5f9e, { roughness: 0.5 }));
  const ribbon = new THREE.Group();
  const headTop = surface(V(0, 3, 0.66), V(0, -1, 0))?.point ?? V(0, 1.3, 0.66);
  ribbon.position.copy(headTop).add(V(0, 0.01, -0.02));
  const loopG = mk(new THREE.SphereGeometry(0.05, 10, 8));
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(loopG, ribbonM);
    loop.position.x = s * 0.05;
    loop.scale.set(1.1, 0.7, 0.4);
    ribbon.add(loop);
  }
  pin('Head', ribbon);
  // The blanket: an arc of cloth over her back, as wide as she is there.
  const blanketM = mk(std(0x7a5ad8, { roughness: 0.8, side: THREE.DoubleSide }));
  const bz = -0.02, axisY = 0.74;
  const half = Math.abs(surface(V(-2, axisY, bz), V(1, 0, 0))?.point.x ?? 0.2) + 0.02;
  const rise = top(0, bz) - axisY + 0.04; // her back is not round: a little more, so it never dips into her
  const blanket = new THREE.Group();
  blanket.position.set(0, axisY, bz);
  const cloth = new THREE.Mesh(mk(new THREE.CylinderGeometry(half, half, 0.42, 24, 1, true, -Math.PI * 0.55, Math.PI * 1.1)), blanketM);
  cloth.rotation.set(Math.PI / 2, Math.PI, 0); // the arc (centred on the cylinder's +z) turned to point up
  cloth.scale.set(1, 1, rise / half); // after the turn, the cylinder's local z is up
  blanket.add(cloth);
  const trimM = mk(std(0xf3cf6b, { metalness: 0.7, roughness: 0.3 }));
  for (const dz of [-0.21, 0.21]) {
    const trim = new THREE.Mesh(mk(new THREE.TorusGeometry(half, 0.012, 6, 30, Math.PI * 1.1)), trimM);
    trim.rotation.z = -Math.PI * 0.05;
    trim.scale.set(1, rise / half, 1);
    trim.position.z = dz;
    blanket.add(trim);
  }
  pin('Torso2', blanket);

  const sparkleM = mk(new THREE.MeshBasicMaterial({ color: 0xfff0b0 }));
  const sparkleG = mk(new THREE.SphereGeometry(0.012, 6, 4));
  const sparkle = new THREE.Group();
  for (let i = 0; i < 18; i++) {
    const p = new THREE.Mesh(sparkleG, sparkleM);
    p.position.set((Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2);
    sparkle.add(p);
  }
  body.add(sparkle);

  // Her animations: Idle, with Eating, Gallop (in the air) and a happy Gallop_Jump played over it.
  const mixer = new THREE.AnimationMixer(model);
  const act = (name) => mixer.clipAction(horse.clips[name]);
  let current = act('Idle');
  current.play();
  const to = (name, fade = 0.3, once = false) => {
    const next = act(name);
    if (next === current) return;
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.crossFadeFrom(current, fade, false).play();
    current = next;
  };
  const head = bones.Head;
  const m = moodBody();
  let eating = 0, flying = null, soaring = false, wasHappy = false;
  const api = {
    group,
    mud,
    mood: (x) => m.set(x),
    setLook({ mane = '#ffa8d0', ribbon: r = null, blanket: bl = null, hooves = '#c8b0d8', sparkle: sp = false } = {}) {
      maneM?.color.set(mane);
      ribbon.visible = !!r;
      if (r) ribbonM.color.set(r);
      blanket.visible = !!bl;
      if (bl) blanketM.color.set(bl);
      hoofM?.color.set(hooves);
      sparkle.visible = sp;
    },
    resetMud() {
      for (const s of mud) s.visible = true;
    },
    brush(spot) {
      if (!spot?.visible) return false;
      spot.visible = false;
      return true;
    },
    get mudLeft() {
      return mud.filter((s) => s.visible).length;
    },
    eat() {
      eating = 2.6;
      to('Eating', 0.4);
    },
    fly() {
      to('Gallop', 0.3);
      return new Promise((res) => (flying = { t: 0, res }));
    },
    soar(on = true) {
      soaring = on;
      to(on ? 'Gallop' : 'Idle', 0.3);
    },
    dispose() {
      mixer.stopAllAction();
      for (const x of own) x.dispose?.();
    },
    update(dt, t) {
      const { happy, think } = m.tick(dt);
      if (eating > 0 && (eating -= dt) <= 0) to('Idle', 0.5);
      if (happy && !wasHappy && !flying && !soaring && eating <= 0) {
        to('Gallop_Jump', 0.2, true);
        setTimeout(() => !flying && !soaring && eating <= 0 && to('Idle', 0.4), 1300);
      }
      wasHappy = happy;
      mixer.update(dt);
      if (think && head) head.rotation.z += 0.3;
      let lift = 0, flap = happy ? 0.6 : 0;
      if (flying) {
        flying.t += dt;
        const k = flying.t / 3.2;
        lift = Math.sin(Math.min(1, k) * Math.PI) * 1.4;
        flap = 1;
        body.rotation.y = k * Math.PI * 2;
        if (k >= 1) {
          body.rotation.y = 0;
          to('Idle', 0.4);
          const r = flying.res;
          flying = null;
          r();
        }
      }
      if (soaring) flap = 1;
      body.position.y = lift;
      // At rest the wings are half raised and swept back (flat along her sides, white on white, they vanished); flapping,
  // they open and beat.
      for (const { flap: w, s } of wings) {
        const beat = flap ? Math.sin(t * 14) * 0.8 * flap : Math.sin(t * 1.2) * 0.04;
        w.rotation.y = s * (flap ? 0.25 : 0.8);
        w.rotation.z = s * (flap ? 0.35 + beat : 0.6 + beat);
      }
      sparkle.rotation.y = t * 0.6;
    }
  };
  api.setLook();
  return api;
}

