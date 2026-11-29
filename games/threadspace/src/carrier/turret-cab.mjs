// The gunner's cab: what you see from inside a turret you man (seats/gun.mjs, weapons/turrets.mjs).
//
// Built in code, in metres, whatever the mount's size: a turret mount's `scale` makes its gunhouse smaller, never the
// gunner. `u` (0 at a quarter-scale mount, 1 at a full-size one) picks between a cramped cab you fill (a small ship's
// twin mount) and a roomy armoured one (a capital ship's three-gun turret): the same parts, different room, and `sc`
// (0.8 to 1.15) sizes the machinery in it to the calibre.
//
// Two groups:
//
// - `fixed`, a child of the turret's gunhouse, so it trains with the guns and rocks with their recoil:
//   - the armoured box: plates with rounded edges, quilted spall liner between the stiffeners, kick strips bolted
//     along the deck, padded sill rolls, the vision blocks (front, sides and overhead: the sight elevates to 80
//     degrees) in moulded, bolted frames with their glass set back in the armour, T-section roof beams, cable looms
//     (three sleeved cables in P-clips) along the roof and down the forward posts, a junction box, the caged dome lamp
//     and a hooded red flood in each forward corner;
//   - the breech of the gun (two on a big cab) along your left knee: the barrel coming in through a rubber gaiter on
//     its bolted flange, the cradle's lightened cheeks, the recoil cylinders, the breech ring and its sliding block,
//     all of which slam back with each round and run out again (the block drops while the gun is back); behind it the
//     loading tray (a channel with rollers), where the next round comes up out of the hoist casing as the barrel comes
//     ready and is rammed when you fire, the ready drum that turns a step a round, the green/amber/red ready lamp, the
//     taped guard rail, and the breech display (ready rack, magazine, hoist, each barrel's reload);
//   - the gunlayer's couch (a moulded shell, channel-stitched cushions and bolsters, a four-point harness, the
//     pedestal in its gaiter, the footrest), the console at your right knee (the GUNLAYER glass: the mount from above
//     with its firing cutout, train and elevation; the toggles, FIRE under its flip cover) and the hand wheels for
//     laying by hand (training on the right wall, elevating under the console), turning as the mount trains and
//     elevates;
//   - ready-use rounds (turned profiles: case, band, body, ogive, fuze) clamped in their racks (on the back wall of a
//     big cab, along the right wall aft of a small one), and an extinguisher in its bands on the left wall;
//   - the hatch in the floor behind the seat and the hoist trunk below it (`trunk`, `lid`, see `pose`).
// - `yoke`, in the scene, placed on the sight every frame: the sight head over your line of sight (twin eyepieces in
//   flared rubber cups, the brow pad, the knurled knobs, the periscope tube up through the roof), the frame of the
//   combiner glass you look through, the spade grips (moulded, finger-ridged, the firing button under the right
//   thumb) on their bar, and the fire control repeater (weapons state, the designated target, its range and closing
//   speed). Your sight moves as fast as your hands; the gunhouse follows at the turret's rate, so when you swing the
//   sight the cab comes round after it. Zoomed (Z or the wheel) you are looking through the sight's optics and see none
//   of this.
//
// Shapes: no raw boxes. `rboxGeo` is a box with every edge rounded and its normals exact; `latheGeo` turns a profile
// (every round part: cylinders, knobs, eyecups, rounds, the gaiter's bellows); `sweepGeo` runs a section along a curve
// (cables, rails, levers, straps: `nrm` holds a flat section's face to a surface); `loftGeo` joins superellipse rings
// (cushions, pads); `plateGeo` extrudes a shape with a bevel (frames with holes, the cradle's cheeks, the tray's
// channel).
//
// Surfaces: one canvas atlas (`atlas`), drawn once in code: the stencils and legends (`R`, used once each) and a row
// of tiles (`T`: plate with seams and screws, paint, quilted liner, channel-stitched pad, tread plate, brushed metal,
// cast, knurl, braid, webbing, grille, hazard stripes, rubber), each with a height drawn alongside it that becomes a
// normal map. Each part's material names its tile and how many metres a tile covers (`tm`); `relight` gives every
// vertex its uv in those (box-projected from the part's own frame, or along the part for a lathe, sweep or loft), the
// cell of the atlas (`cell`) and its sheen (`sh`: specular strength, shininess, relief depth).
//
// Light: still baked (`relight`): each part's colour times a few lamps that are not lights (the dome lamp aft of the
// overhead block, the red floods over the instruments, the glass displays' glow, daylight through the vision blocks, a
// dark floor) into its vertex colours, on one unlit material (`LIT`). That material is a MeshBasicMaterial with a few
// lines added (`shade`): it repeats the tile, bends the normal by the atlas's normal map (the tangent frame from screen
// derivatives, so no tangents), shades that relief against the same lamps, and adds their highlights per pixel, with
// the eye where it is. The lamps' places are uniforms, set each frame from the cab (`shadeFrame`). No real lights.
// Then everything still is merged (`merge`) into one mesh per material, and what moves (`live()`) into one mesh per
// material of its own group: a cab is about thirty draw calls.
//
// The glass displays (the breech display, the GUNLAYER glass on the console, the repeater on the yoke) are regions
// (`GL`) of one canvas per cab on one unlit material, redrawn about seven times a second, and only while you are in
// the turret (`frame`).
//
// The eye point (`t.eye`, in the gunhouse's frame) sits the cab on the gunhouse roof, clear of it by the cab's own
// floor; the model's own little cab and sight there (any roof fitting) are hidden while you are in it.
//
// `pose(p, …)` is the way in: p 0 at the foot of the trunk, 1 in the seat. The hatch's armoured lid drops and slides
// forward under the deck plate before your head reaches it and shuts behind you as you sit (`lidK`); out, the other
// way. While your eye is in the trunk, the trunk's walls are drawn over everything (no depth test, last of all) and the
// gunhouse's own meshes are hidden: the trunk runs down through the gunhouse and, on a small ship, her hull, and from
// inside it you see the shaft and, through the hatch, the cab, never what the shaft passes through.
// Looks only: no Math.random, no colliders, nothing to use: the scripted checks' hashes do not see it.

import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { const x = clamp(k, 0, 1); return x * x * (3 - 2 * x); };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const v3 = (p) => (p.isVector3 ? p.clone() : V3(p[0], p[1], p[2]));
const Y = V3(0, 1, 0), Z = V3(0, 0, 1);

/** How far the hatch's lid is open for the way in at `p`: open before your head gets there, shut once you sit. */
const lidK = (p) => smooth((p - 0.1) / 0.2) * (1 - smooth((p - 0.8) / 0.16));

// --- the atlas: stencils and legends above, the tiles below, each with its relief ----------------------------------

const AT = 1024, TPX = 128, GUT = 8, CELL = TPX + 2 * GUT, TROW = 384;
/** The stencils and legends: each one's [x, y, w, h] on the atlas, used once (no repeat). */
const R = {
  recoil: [0, 0, 256, 64], ready: [256, 0, 256, 64], hoist: [512, 0, 128, 64], hatch: [640, 0, 192, 64], ext: [832, 0, 192, 64],
  plate: [0, 64, 384, 64], panel: [384, 64, 256, 128]
};
/** The tiles, in the atlas's tile rows: each one's [x, y, w, h], repeated over a part every `tm` metres. */
const TILE_NAMES = ['flat', 'plate', 'paint', 'liner', 'pad', 'tread', 'metal', 'cast', 'knurl', 'braid', 'web', 'grille', 'hazard', 'rubber'];
const T = {};
TILE_NAMES.forEach((k, i) => (T[k] = [(i % 7) * CELL + GUT, TROW + Math.floor(i / 7) * CELL + GUT, TPX, TPX]));

function drawStencils(g) {
  g.fillStyle = '#2a2f33';
  g.fillRect(0, 0, AT, TROW);
  const font = (px, w = 700) => `${w} ${px}px ui-monospace, Menlo, monospace`;
  const stripe = ([x, y, w, h], words) => {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.fillStyle = '#d8b02a';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#16181a';
    for (let i = -h; i < w; i += 28) {
      g.beginPath();
      g.moveTo(x + i, y + h), g.lineTo(x + i + 14, y + h), g.lineTo(x + i + 14 + h, y), g.lineTo(x + i + h, y), g.closePath();
      g.fill();
    }
    g.fillStyle = '#16181a';
    g.fillRect(x + 40, y + 14, w - 80, h - 28);
    g.fillStyle = '#e8c23a';
    g.font = font(20, 800);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(words, x + w / 2, y + h / 2 + 1);
    g.restore();
  };
  stripe(R.recoil, 'DANGER  RECOIL');
  const stencil = ([x, y, w, h], lines, color = '#d9d4c2', bg = '#3a423c', px = 22) => {
    g.fillStyle = bg;
    g.fillRect(x, y, w, h);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    lines.forEach((s, i) => {
      g.font = font(i ? px * 0.62 : px, 800);
      g.fillText(s, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * px * 0.95);
    });
  };
  stencil(R.ready, ['READY USE', 'HE · KEEP RACKED'], '#e0dccb', '#2c3136');
  stencil(R.hoist, ['HOIST', 'NO HANDS'], '#e8c23a', '#202427', 20);
  stencil(R.hatch, ['TRUNK', 'SHUT TO FIRE'], '#e8c23a', '#202427', 20);
  stencil(R.ext, ['CO2', 'EXTINGUISHER · B/C'], '#f0ece0', '#8e1f18', 22);
  stencil(R.plate, ['GUNLAYER', 'MOUNT No. 1 · LAY BY HAND ONLY ON ORDER'], '#c8c2ae', '#262b2f', 22);
  // The console's legends: white on its dark plate, a toggle under each.
  {
    const [x, y, w, h] = R.panel;
    g.fillStyle = '#15191c';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#d6dde0';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    ['SIGHT', 'FAN', 'HOIST', 'FIRE'].forEach((s, i) => {
      const cx = x + w * (0.125 + i * 0.25);
      g.font = font(15, 700);
      g.fillStyle = i === 3 ? '#ff8a70' : '#d6dde0';
      g.fillText(s, cx, y + 18);
      g.font = font(11, 600);
      g.fillStyle = '#9fb0b6';
      g.fillText(i === 3 ? 'LIVE' : 'ON', cx, y + 38);
      g.fillText(i === 3 ? 'SAFE' : 'OFF', cx, y + h - 16);
      g.strokeStyle = '#3d474d';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(cx, y + h / 2 + 6, 15, 0, Math.PI * 2);
      g.stroke();
    });
    g.fillStyle = '#3d474d';
    for (let i = 1; i < 4; i++) g.fillRect(x + w * (i * 0.25) - 1, y + 8, 2, h - 16);
  }
}

// The tiles, as functions of (u, v) in [0, 1): [height (0.5 the face), colour (a grey multiplier about 1, or an
// albedo [r, g, b])]. Periodic, so they repeat without a seam; `s` is how steep their relief reads.
const fr = (x) => x - Math.floor(x);
const sstep = (a, b, x) => smooth((x - a) / (b - a));
const hash2 = (x, y, s) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const vnoise = (u, v, P, s) => {
  const x = u * P, y = v * P, ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy);
  const q = (i, j) => hash2(((i % P) + P) % P, ((j % P) + P) % P, s);
  return lerp(lerp(q(ix, iy), q(ix + 1, iy), fx), lerp(q(ix, iy + 1), q(ix + 1, iy + 1), fx), fy);
};
const fbm = (u, v, P, s) => vnoise(u, v, P, s) * 0.5 + vnoise(u, v, P * 2, s + 1) * 0.3 + vnoise(u, v, P * 4, s + 2) * 0.2;
const PX = 1 / TPX;
const TILE = {
  flat: { s: 0, f: () => [0.5, 1] },
  // Armour plate's inner face: a panel seam on two edges (so one at every tile edge), four screws, mottled paint.
  plate: {
    s: 2.6,
    f: (u, v) => {
      let h = 0.5 + (fbm(u, v, 4, 1) - 0.5) * 0.03, c = 1 + (fbm(u, v, 3, 2) - 0.5) * 0.1 + (hash2(u * TPX, v * TPX, 3) - 0.5) * 0.04;
      const e = Math.min(u, 1 - u, v, 1 - v) / PX;
      if (e < 2.5) (h = 0.5 - 0.34 * (1 - e / 2.5)), (c *= 0.5 + 0.5 * (e / 2.5));
      else if (e < 4) c *= 1.06;
      for (const [sx, sy] of [[0.07, 0.07], [0.93, 0.07], [0.07, 0.93], [0.93, 0.93]]) {
        const d = Math.hypot(u - sx, v - sy) / PX;
        if (d < 4.2) (h = d < 2.8 ? 0.6 - 0.025 * d : 0.42), (c *= d < 2.8 ? 1.15 : 0.62);
      }
      return [h, c];
    }
  },
  // Paint on a frame: orange peel and a little mottle.
  paint: { s: 1.3, f: (u, v) => [0.5 + (fbm(u, v, 16, 4) - 0.5) * 0.12, 1 + (fbm(u, v, 5, 5) - 0.5) * 0.12] },
  // Spall liner: quilted squares, stitched, a fine weave.
  liner: {
    s: 2.2,
    f: (u, v) => {
      const cu = fr(u * 2), cv = fr(v * 2), e = Math.min(cu, 1 - cu, cv, 1 - cv);
      const pil = Math.sqrt(Math.max(0, Math.sin(Math.PI * cu) * Math.sin(Math.PI * cv)));
      let h = 0.38 + 0.26 * pil, c = (0.86 + 0.16 * pil) * ((Math.floor(u * TPX) + Math.floor(v * TPX)) % 2 ? 1.035 : 0.965);
      if (e < 0.035) {
        (h -= 0.05), (c *= 0.72);
        if (e < 0.014 && fr((cu + cv) * 16) < 0.55) c *= 1.45; // the stitches
      }
      return [h, c * (1 + (fbm(u, v, 4, 6) - 0.5) * 0.08)];
    }
  },
  // A couch's cushion: two channels a tile, pillowed, stitched, a leather grain.
  pad: {
    s: 2.4,
    f: (u, v) => {
      const cu = fr(u * 2), e = Math.min(cu, 1 - cu);
      const pil = Math.pow(Math.max(0, Math.sin(Math.PI * cu)), 0.6), grain = fbm(u, v, 24, 7);
      let h = 0.38 + 0.24 * pil + (grain - 0.5) * 0.05, c = (0.84 + 0.2 * pil) * (1 + (grain - 0.5) * 0.12);
      if (e < 0.04) {
        (h -= 0.04), (c *= 0.7);
        if (e < 0.016 && fr(v * 9) < 0.55) c *= 1.5;
      }
      return [h, c];
    }
  },
  // Tread plate: raised lozenges in alternating pairs, the tops worn bright.
  tread: {
    s: 3,
    f: (u, v) => {
      const iu = Math.floor(u * 2), iv = Math.floor(v * 2), cu = fr(u * 2) - 0.5, cv = fr(v * 2) - 0.5, d0 = (iu + iv) % 2 ? 1 : -1;
      const a = (cu + d0 * cv) / Math.SQRT2, b = (cu - d0 * cv) / Math.SQRT2, d = Math.hypot(a / 0.34, b / 0.085);
      const bump = d < 1 ? Math.sqrt(1 - d * d) : 0;
      return [0.42 + 0.3 * bump, (0.86 + 0.3 * bump) * (1 + (fbm(u, v, 4, 8) - 0.5) * 0.18)];
    }
  },
  // Brushed metal: streaks along u.
  metal: {
    s: 0.8,
    f: (u, v) => {
      const row = hash2(0, v * TPX, 9) - 0.5, slow = vnoise(u, v, 4, 10) - 0.5;
      return [0.5 + row * 0.03, 1 + row * 0.08 + slow * 0.08];
    }
  },
  // Cast steel: a soft, uneven skin.
  cast: { s: 1.6, f: (u, v) => [0.5 + (fbm(u, v, 8, 11) - 0.5) * 0.3, 1 + (fbm(u, v, 6, 12) - 0.5) * 0.14] },
  // Diamond knurl.
  knurl: {
    s: 3,
    f: (u, v) => {
      const a = Math.abs(fr((u + v) * 4) - 0.5), b = Math.abs(fr((u - v) * 4) - 0.5), h = Math.min(a, b) * 2;
      return [0.3 + 0.5 * h, 0.7 + 0.45 * h];
    }
  },
  // A braided sleeve.
  braid: {
    s: 2.4,
    f: (u, v) => {
      const p = (u + v) * 3, q = (u - v) * 3, over = ((Math.floor(p) + Math.floor(q)) % 2 + 2) % 2 === 0;
      const t = over ? Math.sin(Math.PI * fr(p)) : Math.sin(Math.PI * fr(q));
      return [0.4 + 0.25 * t, 0.78 + 0.32 * t];
    }
  },
  // Webbing: fine ribs along a strap.
  web: { s: 1.4, f: (u, v) => { const t = 0.5 + 0.5 * Math.sin(v * Math.PI * 2 * 12); return [0.45 + 0.1 * t, 0.88 + 0.14 * t]; } },
  // A perforated grille: holes in offset rows.
  grille: {
    s: 2.2,
    f: (u, v) => {
      const rv = v * 4, ri = Math.floor(rv), cv = fr(rv) - 0.5, cu = fr(u * 4 + (ri % 2 ? 0.5 : 0)) - 0.5, d = Math.hypot(cu, cv);
      const k = sstep(0.27, 0.32, d);
      return [0.12 + 0.43 * k, 0.15 + 0.85 * k];
    }
  },
  // Hazard stripes, worn through in places (an albedo, not a multiplier).
  hazard: {
    s: 0.6,
    f: (u, v) => {
      const yel = fr((u + v) * 2) < 0.5, worn = sstep(0.62, 0.76, fbm(u, v, 8, 13)) * 0.55;
      const c = (yel ? [0.8, 0.55, 0.05] : [0.03, 0.03, 0.032]).map((x) => lerp(x, 0.22, worn));
      return [0.5 - worn * 0.04, c];
    }
  },
  rubber: { s: 1, f: (u, v) => [0.5 + (hash2(u * TPX, v * TPX, 14) - 0.5) * 0.08, 1 + (fbm(u, v, 8, 15) - 0.5) * 0.1] }
};

const toSrgb = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);

/** The atlas: the stencils, then each tile and its normal map (`normal`: flat but for the tiles). */
function buildAtlas() {
  const make = () => {
    const c = document.createElement('canvas');
    c.width = c.height = AT;
    return [c, c.getContext('2d', { willReadFrequently: true })];
  };
  const [dc, dg] = make(), [nc, ng] = make();
  dg.fillStyle = '#bcbcbc';
  dg.fillRect(0, 0, AT, AT);
  drawStencils(dg);
  ng.fillStyle = 'rgb(128,128,255)';
  ng.fillRect(0, 0, AT, AT);
  for (const k of TILE_NAMES) {
    const { s, f } = TILE[k], H = new Float32Array(TPX * TPX), C = new Float32Array(TPX * TPX * 3);
    for (let y = 0; y < TPX; y++) {
      for (let x = 0; x < TPX; x++) {
        const [h, c] = f((x + 0.5) / TPX, (y + 0.5) / TPX), i = y * TPX + x;
        H[i] = h;
        // a multiplier is stored at half (the shader doubles it); an albedo too, so the same doubling restores it
        const rgb = Array.isArray(c) ? c : [c * 0.5, c * 0.5, c * 0.5];
        for (let j = 0; j < 3; j++) C[i * 3 + j] = clamp(rgb[j] * (Array.isArray(c) ? 0.5 : 1), 0, 1);
      }
    }
    const N = new Float32Array(TPX * TPX * 3);
    for (let y = 0; y < TPX; y++) {
      const yu = ((y - 1 + TPX) % TPX) * TPX, yd = ((y + 1) % TPX) * TPX, yr = y * TPX;
      for (let x = 0; x < TPX; x++) {
        const xl = (x - 1 + TPX) % TPX, xr = (x + 1) % TPX;
        const dx = H[yu + xr] + 2 * H[yr + xr] + H[yd + xr] - H[yu + xl] - 2 * H[yr + xl] - H[yd + xl];
        const dy = H[yd + xl] + 2 * H[yd + x] + H[yd + xr] - H[yu + xl] - 2 * H[yu + x] - H[yu + xr];
        let nx = -dx * s, ny = dy * s, nz = 1;
        const l = Math.hypot(nx, ny, nz);
        N[(yr + x) * 3] = nx / l, N[(yr + x) * 3 + 1] = ny / l, N[(yr + x) * 3 + 2] = nz / l;
      }
    }
    const [x0, y0] = T[k], cx = x0 - GUT, cy = y0 - GUT;
    const di = dg.createImageData(CELL, CELL), ni = ng.createImageData(CELL, CELL);
    for (let gy = 0; gy < CELL; gy++) {
      for (let gx = 0; gx < CELL; gx++) {
        const i = ((gy - GUT + TPX) % TPX) * TPX + ((gx - GUT + TPX) % TPX), o = (gy * CELL + gx) * 4;
        for (let j = 0; j < 3; j++) {
          di.data[o + j] = Math.round(toSrgb(C[i * 3 + j]) * 255);
          ni.data[o + j] = Math.round((N[i * 3 + j] * 0.5 + 0.5) * 255);
        }
        di.data[o + 3] = ni.data[o + 3] = 255;
      }
    }
    dg.putImageData(di, cx, cy);
    ng.putImageData(ni, cx, cy);
  }
  const tex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { detail: tex(dc, true), normal: tex(nc, false) };
}

/** A faint sheen for the glass (drawn additively: black adds nothing). */
function sheenTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 128);
  const lg = g.createLinearGradient(0, 0, 128, 128);
  for (const [k, a] of [[0, 0], [0.22, 0], [0.3, 0.16], [0.36, 0], [0.46, 0], [0.5, 0.07], [0.54, 0], [1, 0]]) lg.addColorStop(k, `rgba(255,255,255,${a})`);
  g.fillStyle = lg;
  g.fillRect(0, 0, 128, 128);
  const edge = g.createRadialGradient(64, 64, 40, 64, 64, 92);
  edge.addColorStop(0, 'rgba(255,255,255,0)');
  edge.addColorStop(1, 'rgba(255,255,255,0.07)');
  g.fillStyle = edge;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The glass displays: regions of one canvas per cab.
const GW = 1024, GH = 640;
const GL = { mfd: [0, 0, 512, 320], counter: [512, 0, 512, 256], repeater: [0, 320, 480, 300] };
const MONO = 'ui-monospace, Menlo, monospace';

/** The cab's unlit material with its few lines more: the tile repeated, the normal map's relief shaded against the
 *  lamps, and their highlights, per pixel (see the top of the file). `U` its uniforms, shared. */
function shade(mat, U) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 cell;\nattribute vec3 sh;\nvarying vec4 vCell;\nvarying vec3 vSh;\nvarying vec2 vTuv;\nvarying vec3 vVP;\nvarying vec3 vNV;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCell = cell;\nvSh = sh;\nvTuv = uv;\nvVP = mvPosition.xyz;\nvNV = normalize( normalMatrix * normal );');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uDetail;
uniform sampler2D uNormal;
uniform vec3 uLampW[ 4 ];
uniform vec3 uLampC[ 4 ];
uniform float uLampR[ 4 ];
uniform vec3 uDayW;
uniform vec3 uDayC;
varying vec4 vCell;
varying vec3 vSh;
varying vec2 vTuv;
varying vec3 vVP;
varying vec3 vNV;`
      )
      .replace(
        '#include <opaque_fragment>',
        `{
  bool rep = vCell.z > 0.0;
  vec2 sz = abs( vCell.zw );
  vec2 tg = vTuv;
  vec2 auv = vCell.xy + ( rep ? fract( tg ) : clamp( tg, 0.0, 1.0 ) ) * sz;
  vec2 gx = dFdx( tg ) * sz, gy = dFdy( tg ) * sz;
  float lod = log2( max( max( length( gx ), length( gy ) ) * ${AT}.0, 1e-6 ) );
  if ( rep && lod > 3.0 ) { float k = exp2( 3.0 - lod ); gx *= k; gy *= k; }
  vec3 al = textureGrad( uDetail, auv, gx, gy ).rgb;
  vec3 tn = textureGrad( uNormal, auv, gx, gy ).xyz * 2.0 - 1.0;
  tn.xy *= vSh.z * ( rep ? 1.0 - smoothstep( 2.5, 4.0, lod ) : 1.0 );
  outgoingLight *= al * ( rep ? 2.0 : 1.0 );
  vec3 N = normalize( vNV ) * ( gl_FrontFacing ? 1.0 : -1.0 );
  vec3 q0 = dFdx( vVP ), q1 = dFdy( vVP );
  vec2 st0 = dFdx( tg ), st1 = dFdy( tg );
  vec3 q1p = cross( q1, N ), q0p = cross( N, q0 );
  vec3 Tt = q1p * st0.x + q0p * st1.x, Bt = q1p * st0.y + q0p * st1.y;
  float det = max( dot( Tt, Tt ), dot( Bt, Bt ) );
  float isc = det == 0.0 ? 0.0 : inversesqrt( det );
  vec3 P = normalize( Tt * ( tn.x * isc ) + Bt * ( tn.y * isc ) + N * tn.z );
  vec3 V = normalize( -vVP );
  float rel = 0.0;
  vec3 spec = vec3( 0.0 );
  for ( int i = 0; i < 4; i ++ ) {
    vec3 lp = ( viewMatrix * vec4( uLampW[ i ], 1.0 ) ).xyz - vVP;
    float d = length( lp );
    vec3 L = lp / max( d, 1e-4 );
    float q = d / uLampR[ i ];
    float a = 1.0 / ( 1.0 + q * q );
    float nl = dot( N, L );
    rel += a * ( uLampC[ i ].r + uLampC[ i ].g + uLampC[ i ].b ) * ( max( dot( P, L ), 0.0 ) - max( nl, 0.0 ) ) / 3.0;
    spec += uLampC[ i ] * ( a * step( 0.0, nl ) * pow( max( dot( P, normalize( L + V ) ), 0.0 ), vSh.y ) );
  }
  vec3 Ld = normalize( ( viewMatrix * vec4( uDayW, 0.0 ) ).xyz );
  rel += 0.35 * ( max( dot( P, Ld ), 0.0 ) - max( dot( N, Ld ), 0.0 ) );
  spec += uDayC * ( step( 0.0, dot( N, Ld ) ) * pow( max( dot( P, normalize( Ld + V ) ), 0.0 ), vSh.y ) );
  outgoingLight *= clamp( 1.0 + 1.6 * rel, 0.35, 1.8 );
  outgoingLight += spec * vSh.x * ( vSh.y + 8.0 ) / 25.13;
}
#include <opaque_fragment>`
      );
  };
  mat.customProgramCacheKey = () => 'turret-cab-shade-1';
  return mat;
}

let M = null;
/** The cab's own materials (never the hull's: the cutaway's planes and the hull's tints sit on those). The Lambert
 *  ones are only sources: `relight` reads their colour and `userData` (`tile`, `tm` metres a tile, `spec`, `shine`,
 *  `depth`, `glow` for a lamp's lens) and puts the part on `LIT`. */
function mats() {
  if (M) return M;
  const { detail, normal } = buildAtlas();
  const U = {
    uDetail: { value: detail }, uNormal: { value: normal },
    uLampW: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uLampC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
    uLampR: { value: [1, 1, 1, 1] }, uDayW: { value: new THREE.Vector3(0, 1, 0) }, uDayC: { value: new THREE.Vector3() }
  };
  const L = (color, o = {}, side = THREE.FrontSide) => {
    const m = new THREE.MeshLambertMaterial({ color, side });
    m.userData = { tile: 'paint', tm: 0.3, spec: 0.15, shine: 24, depth: 1, ...o };
    return m;
  };
  const glow = (color, k) => L(color, { tile: 'flat', glow: k, spec: 0.5, shine: 60 });
  const B = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  M = {
    U,
    armour: L('#5d666e', { tile: 'plate', tm: 0.6, spec: 0.12, shine: 18 }),
    liner: L('#64625b', { tile: 'liner', tm: 0.34, spec: 0.03, shine: 8, depth: 1.3 }),
    frame: L('#394047', { spec: 0.2, shine: 28 }),
    dark: L('#24282c', { spec: 0.22, shine: 30 }),
    panel: L('#2a2f34', { tile: 'metal', tm: 0.25, spec: 0.25, shine: 36, depth: 0.5 }),
    bezel: L('#1b1f22', { spec: 0.35, shine: 40, depth: 0.6 }),
    key: L('#30363b', { tile: 'rubber', tm: 0.04, spec: 0.1, shine: 12 }),
    floor: L('#464c51', { tile: 'tread', tm: 0.15, spec: 0.28, shine: 32, depth: 1.2 }),
    pad: L('#30353c', { tile: 'pad', tm: 0.16, spec: 0.12, shine: 14, depth: 1.4 }),
    shell: L('#2a2f35', { spec: 0.3, shine: 40, depth: 0.6 }),
    strap: L('#2f3a4a', { tile: 'web', tm: 0.04, spec: 0.06, shine: 10 }),
    orange: L('#c4561f', { spec: 0.3, shine: 34 }),
    yellow: L('#c9a227', { spec: 0.2, shine: 28 }),
    brass: L('#9a7834', { tile: 'metal', tm: 0.12, spec: 0.5, shine: 44, depth: 0.4 }),
    copper: L('#a5603a', { tile: 'metal', tm: 0.12, spec: 0.6, shine: 40, depth: 0.4 }),
    olive: L('#58614a', { spec: 0.18, shine: 22 }),
    tip: L('#2d3135', { tile: 'metal', tm: 0.08, spec: 0.5, shine: 40 }),
    hazard: L('#ffffff', { tile: 'hazard', tm: 0.11, spec: 0.18, shine: 26 }),
    steel: L('#727a81', { tile: 'metal', tm: 0.2, spec: 0.45, shine: 50, depth: 0.6 }),
    gunmetal: L('#4b5257', { tile: 'cast', tm: 0.14, spec: 0.42, shine: 38 }),
    bolt: L('#7b8389', { tile: 'metal', tm: 0.05, spec: 0.55, shine: 50, depth: 0.3 }),
    rubber: L('#1a1b1d', { tile: 'rubber', tm: 0.05, spec: 0.08, shine: 10 }),
    knurl: L('#2c3034', { tile: 'knurl', tm: 0.012, spec: 0.45, shine: 40, depth: 1.2 }),
    cable: L('#1d2023', { tile: 'braid', tm: 0.028, spec: 0.16, shine: 18 }),
    cableR: L('#7c2a21', { tile: 'flat', spec: 0.28, shine: 30 }),
    cableG: L('#5a6368', { tile: 'braid', tm: 0.028, spec: 0.2, shine: 20 }),
    redPaint: L('#a52a20', { spec: 0.35, shine: 40 }),
    grille: L('#3a4045', { tile: 'grille', tm: 0.05, spec: 0.2, shine: 24, depth: 1.4 }),
    trunk: L('#3c4347', { tile: 'plate', tm: 0.6, spec: 0.08, shine: 16 }, THREE.BackSide), // lit by its amber work lamp
    stencil: L('#ffffff', { tile: null, spec: 0.1, shine: 20, depth: 0 }), // painted on: its cell set per part
    lens: L('#0b151c', { tile: 'flat', spec: 0.22, shine: 90, depth: 0 }),
    lampW: glow('#ffe2b8', 2.4),
    floodLens: glow('#ff3a26', 2.2),
    ledAmber: glow('#ffa52e', 1.8),
    ledGreen: glow('#5dff9a', 1.6),
    btnRed: glow('#ff4a34', 1.2),
    btnAmber: glow('#ffb23a', 1.1),
    red: B('#ff3b2a'),
    amber: B('#ffb23a'),
    green: B('#5dff9a'),
    glass: new THREE.MeshBasicMaterial({ map: sheenTexture(), color: '#8fb8c4', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    LIT: shade(new THREE.MeshBasicMaterial({ vertexColors: true }), U)
  };
  return M;
}

// --- shapes ------------------------------------------------------------------------------------------------------------

/** A box w × h × d with every edge rounded by `r` (2·`s` facets round each edge), its normals exact. */
function rboxGeo(w, h, d, r, s = 2) {
  const H = [w / 2, h / 2, d / 2];
  r = Math.min(r, H[0], H[1], H[2]);
  if (r < 1e-4) return new THREE.BoxGeometry(w, h, d);
  const C = H.map((x) => x - r);
  const along = (i) => {
    const c = C[i], out = [];
    for (let k = s; k >= 1; k--) out.push(-(c + r * Math.tan((k / s) * (Math.PI / 4))));
    out.push(-c, c);
    for (let k = 1; k <= s; k++) out.push(c + r * Math.tan((k / s) * (Math.PI / 4)));
    return out;
  };
  // each face: its normal's axis and sign, then the axes (and signs) its grid runs along, so that U × V is the normal
  const FACES = [[0, 1, 2, -1, 1, 1], [0, -1, 2, 1, 1, 1], [1, 1, 0, 1, 2, -1], [1, -1, 0, 1, 2, 1], [2, 1, 0, 1, 1, 1], [2, -1, 0, -1, 1, 1]];
  const pos = [], nor = [], uv = [], idx = [], p = [0, 0, 0], q = [0, 0, 0];
  for (const [n, sg, ua, us, va, vs] of FACES) {
    const cu = along(ua), cv = along(va), base = pos.length / 3;
    for (let i = 0; i < cu.length; i++) {
      for (let j = 0; j < cv.length; j++) {
        p[ua] = us * cu[i], p[va] = vs * cv[j], p[n] = sg * H[n];
        for (let k = 0; k < 3; k++) q[k] = clamp(p[k], -C[k], C[k]);
        const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], l = Math.hypot(dx, dy, dz) || 1;
        pos.push(q[0] + (r * dx) / l, q[1] + (r * dy) / l, q[2] + (r * dz) / l);
        nor.push(dx / l, dy / l, dz / l);
        uv.push(cu[i], cv[j]);
      }
    }
    const nv = cv.length;
    for (let i = 0; i < cu.length - 1; i++) {
      for (let j = 0; j < nv - 1; j++) {
        const a = base + i * nv + j, b = a + nv, c = b + 1, dd = a + 1;
        idx.push(a, b, c, a, c, dd);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

/** A turned part: `prof` [r, y] from its foot up, round the y axis. Its uv runs round it and along the profile. */
function latheGeo(prof, seg = 20) {
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(Math.max(r, 0), y)), seg);
  let rm = 0, len = 0;
  prof.forEach(([r, y], i) => ((rm = Math.max(rm, r)), i && (len += Math.hypot(r - prof[i - 1][0], y - prof[i - 1][1]))));
  geo.userData.uvm = [Math.PI * 2 * rm, len];
  return geo;
}

/** A section for `sweepGeo`: a circle of radius r (n points), offset (ox, oy) from the curve. */
const circle = (r, n = 8, ox = 0, oy = 0) => Array.from({ length: n }, (_, k) => {
  const a = (k / n) * Math.PI * 2;
  return [ox + Math.cos(a) * r, oy + Math.sin(a) * r, Math.cos(a), Math.sin(a)];
});
/** A section for `sweepGeo`: a rounded rectangle w (across) × h (thick), corners of radius r. */
const rrect = (w, h, r, q = 3) => {
  r = Math.min(r, w / 2, h / 2);
  const out = [];
  for (const [cx, cy, a0] of [[w / 2 - r, h / 2 - r, 0], [-(w / 2 - r), h / 2 - r, Math.PI / 2], [-(w / 2 - r), -(h / 2 - r), Math.PI], [w / 2 - r, -(h / 2 - r), Math.PI * 1.5]]) {
    for (let k = 0; k <= q; k++) {
      const a = a0 + (k / q) * (Math.PI / 2);
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]);
    }
  }
  return out;
};

/** A section `sec` ([x, y, nx, ny] going round) swept along a smooth curve through `pts`, capped at its ends. `nrm`
 *  holds the section's y to that direction (a strap lying on a surface); otherwise the frames are carried along. Its
 *  uv is in metres: along it, and round it. */
function sweepGeo(pts, sec, { closed = false, caps = !closed, seg = null, nrm = null } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map(v3), closed, 'centripetal');
  const len = curve.getLength(), n = seg ?? Math.round(clamp(len / 0.012, 4, 80));
  const fr = curve.computeFrenetFrames(n, closed);
  if (nrm) {
    const up = v3(nrm).normalize();
    for (let i = 0; i <= n; i++) {
      const Tg = fr.tangents[i], Bn = fr.binormals[i].copy(up).addScaledVector(Tg, -Tg.dot(up)).normalize();
      fr.normals[i].crossVectors(Bn, Tg);
    }
  }
  const M = sec.length, pos = [], nor = [], uv = [], idx = [], p = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, p);
    const N = fr.normals[i], B = fr.binormals[i];
    let around = 0;
    for (let k = 0; k <= M; k++) {
      const s = sec[k % M];
      if (k) around += Math.hypot(s[0] - sec[k - 1][0], s[1] - sec[k - 1][1]);
      pos.push(p.x + N.x * s[0] + B.x * s[1], p.y + N.y * s[0] + B.y * s[1], p.z + N.z * s[0] + B.z * s[1]);
      nor.push(N.x * s[2] + B.x * s[3], N.y * s[2] + B.y * s[3], N.z * s[2] + B.z * s[3]);
      uv.push((i / n) * len, around);
    }
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < M; k++) {
      const a = i * (M + 1) + k, b = a + M + 1, c = b + 1, d = a + 1;
      idx.push(a, d, b, b, d, c);
    }
  }
  if (caps) {
    for (const end of [0, 1]) {
      const i = end ? n : 0, Tg = fr.tangents[i], sgn = end ? 1 : -1, ring = i * (M + 1), base = pos.length / 3;
      let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < M; k++) (cx += pos[(ring + k) * 3]), (cy += pos[(ring + k) * 3 + 1]), (cz += pos[(ring + k) * 3 + 2]);
      pos.push(cx / M, cy / M, cz / M);
      nor.push(Tg.x * sgn, Tg.y * sgn, Tg.z * sgn);
      uv.push(0, 0);
      for (let k = 0; k < M; k++) {
        pos.push(pos[(ring + k) * 3], pos[(ring + k) * 3 + 1], pos[(ring + k) * 3 + 2]);
        nor.push(Tg.x * sgn, Tg.y * sgn, Tg.z * sgn);
        uv.push(sec[k][0], sec[k][1]);
      }
      for (let k = 0; k < M; k++) {
        const a = base + 1 + k, b = base + 1 + ((k + 1) % M);
        if (end) idx.push(base, a, b);
        else idx.push(base, b, a);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.userData.uvm = [1, 1];
  return geo;
}

/** A cushion or pad: superellipse rings `{ c, a, b, e }` (centre, the two half-axes as vectors, the exponent: 2 an
 *  ellipse, 6 a cushion), joined in order and closed at each end to its centre. Smooth; uv in metres. */
function loftGeo(rings, n = 28, t0 = -Math.PI / 2) {
  const pos = [], uv = [], idx = [], P = new THREE.Vector3(), last = new THREE.Vector3();
  const at = (R0, k) => {
    const t = (k / n) * Math.PI * 2 + t0, ct = Math.cos(t), st = Math.sin(t);
    const X = Math.sign(ct) * Math.abs(ct) ** (2 / R0.e), Yy = Math.sign(st) * Math.abs(st) ** (2 / R0.e);
    return P.copy(R0.c).addScaledVector(R0.a, X).addScaledVector(R0.b, Yy);
  };
  // round every ring by the same measure (the widest one's), so stitching runs straight from ring to ring
  const ref = rings.reduce((a, b) => (b.a.length() + b.b.length() > a.a.length() + a.b.length() ? b : a)), U = [0];
  for (let k = 0; k <= n; k++) {
    at(ref, k);
    if (k) U.push(U[k - 1] + P.distanceTo(last));
    last.copy(P);
  }
  let along = 0;
  rings.forEach((R0, i) => {
    if (i) along += R0.c.distanceTo(rings[i - 1].c);
    for (let k = 0; k <= n; k++) {
      at(R0, k);
      pos.push(P.x, P.y, P.z);
      uv.push(U[k], along);
    }
  });
  const nr = rings.length, sgn = _v.subVectors(rings[1].c, rings[0].c).dot(_w.crossVectors(rings[0].a, rings[0].b)) >= 0;
  for (let i = 0; i < nr - 1; i++) {
    for (let k = 0; k < n; k++) {
      const a = i * (n + 1) + k, b = a + n + 1, c = b + 1, d = a + 1;
      if (sgn) idx.push(a, d, b, b, d, c);
      else idx.push(a, b, d, b, c, d);
    }
  }
  for (const end of [0, nr - 1]) {
    const base = pos.length / 3, c = rings[end].c;
    pos.push(c.x, c.y, c.z);
    uv.push(0, along * (end ? 1 : 0));
    for (let k = 0; k < n; k++) {
      const a = end * (n + 1) + k, b = a + 1;
      if (end === 0 === sgn) idx.push(base, b, a);
      else idx.push(base, a, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const nm = geo.attributes.normal;
  for (let i = 0; i < nr; i++) {
    const a = i * (n + 1), b = a + n;
    _v.fromBufferAttribute(nm, a).add(_w.fromBufferAttribute(nm, b)).normalize();
    nm.setXYZ(a, _v.x, _v.y, _v.z), nm.setXYZ(b, _v.x, _v.y, _v.z);
  }
  geo.userData.uvm = [1, 1];
  return geo;
}

const rrPath = (P, w, h, r) => {
  const x = w / 2, y = h / 2;
  r = Math.min(r, x, y);
  P.moveTo(-x + r, -y);
  P.lineTo(x - r, -y);
  P.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  P.lineTo(x, y - r);
  P.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  P.lineTo(-x + r, y);
  P.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  P.lineTo(-x, -y + r);
  P.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return P;
};
const circPath = (x, y, r) => {
  const p = new THREE.Path();
  p.absarc(x, y, r, 0, Math.PI * 2, true);
  return p;
};
/** A shape extruded `depth` along z (centred), its edges bevelled by `bev`, creased normals. */
function plateGeo(shape, depth, bev = 0.002) {
  const d = Math.max(depth - 2 * bev, depth * 0.2);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 6 });
  geo.translate(0, 0, -d / 2);
  return toCreasedNormals(geo, Math.PI / 3.2);
}
/** A moulded frame round an opening w × h (corners of radius `rIn`), `fw` wide and `depth` deep, facing +z. */
const ringGeo = (w, h, fw, rIn, depth, bev = 0.003) => {
  const s = rrPath(new THREE.Shape(), w + 2 * fw, h + 2 * fw, rIn + fw);
  s.holes.push(rrPath(new THREE.Path(), w, h, rIn));
  return plateGeo(s, depth, bev);
};
const BOLTS = new Map();
/** A hex head on its washer, `s` across, along +y. */
const boltGeo = (s) => {
  const k = s.toFixed(4);
  if (!BOLTS.has(k)) BOLTS.set(k, latheGeo([[0, 0], [s * 1.3, 0], [s * 1.3, s * 0.22], [s, s * 0.28], [s, s * 0.82], [s * 0.78, s], [0, s * 1.02]], 6));
  return BOLTS.get(k);
};
/** A domed fastener (a liner's quarter-turn stud). */
const studGeo = (s) => {
  const k = `d${s.toFixed(4)}`;
  if (!BOLTS.has(k)) BOLTS.set(k, latheGeo([[0, 0], [s, 0], [s * 0.92, s * 0.32], [s * 0.6, s * 0.58], [0, s * 0.68]], 10));
  return BOLTS.get(k);
};

// --- parts (everything frustum culling would get wrong at the gunhouse's scale is drawn regardless) ---------------------

const add = (g, o, x = 0, y = 0, z = 0) => {
  o.position.set(x, y, z);
  o.frustumCulled = false;
  g.add(o);
  return o;
};
const put = (g, geo, m, x = 0, y = 0, z = 0) => add(g, new THREE.Mesh(geo, m), x, y, z);
const bx = (g, w, h, d, m, x, y, z) => put(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
/** A rounded box. */
const rb = (g, w, h, d, r, m, x, y, z, s = 2) => put(g, rboxGeo(w, h, d, r, s), m, x, y, z);
/** Turns a part made along +y to lie along `axis` ('x', '-x', 'z', '-z', '-y'). */
const turn = (o, axis) => {
  if (axis === 'z') o.rotation.x = Math.PI / 2;
  else if (axis === '-z') o.rotation.x = -Math.PI / 2;
  else if (axis === 'x') o.rotation.z = -Math.PI / 2;
  else if (axis === '-x') o.rotation.z = Math.PI / 2;
  else if (axis === '-y') o.rotation.x = Math.PI;
  return o;
};
const lathe = (g, prof, m, x, y, z, axis = 'y', seg = 20) => turn(put(g, latheGeo(prof, seg), m, x, y, z), axis);
/** A cylinder of radius r (r2 at its far end) and length h, centred, along `axis`, its ends softly chamfered. */
const cyl = (g, r, h, m, x, y, z, axis = 'y', seg = 16, r2 = r) => {
  const c = Math.min(r, r2, h) * 0.14;
  return lathe(g, [[0, -h / 2], [r - c, -h / 2], [r, -h / 2 + c], [r2, h / 2 - c], [r2 - c, h / 2], [0, h / 2]], m, x, y, z, axis, seg);
};
const sweep = (g, pts, sec, m, o) => put(g, sweepGeo(pts, sec, o), m);
const tube = (g, pts, r, m, o = {}) => sweep(g, pts, circle(r, o.n ?? 8, o.off?.[0] ?? 0, o.off?.[1] ?? 0), m, o);
/** A strap: a flat ribbon lying on a surface whose normal is `nrm`. */
const strap = (g, pts, w, m, nrm) => sweep(g, pts, rrect(w, 0.004, 0.0016, 2), m, { nrm });
/** A quad showing `rect` of the atlas once, facing +z. */
const quad = (g, w, h, m, rect, x, y, z) => {
  const o = put(g, new THREE.PlaneGeometry(w, h), m, x, y, z);
  o.userData.cell = rect;
  return o;
};
const grp = (g, x = 0, y = 0, z = 0) => add(g, new THREE.Group(), x, y, z);
/** Marks a group that moves: the cab's merge leaves it be, and merges it on its own (`merge`). */
const live = (o) => {
  o.userData.live = o.userData.merge = true;
  return o;
};
/** A hex bolt head standing out of a surface whose normal is `n`. */
const bolt = (g, s, m, x, y, z, n = Y) => {
  const o = put(g, boltGeo(s), m, x, y, z);
  o.quaternion.setFromUnitVectors(Y, n);
  return o;
};
const stud = (g, s, m, x, y, z, n = Y) => {
  const o = put(g, studGeo(s), m, x, y, z);
  o.quaternion.setFromUnitVectors(Y, n);
  return o;
};
/** A row of `n` bolt heads from p0 to p1 on a surface facing `nrm`. */
const boltRow = (g, s, m, p0, p1, n, nrm) => {
  for (let i = 0; i < n; i++) {
    const k = n > 1 ? i / (n - 1) : 0.5;
    bolt(g, s, m, lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k), lerp(p0[2], p1[2], k), nrm);
  }
};
/** A round of ammunition standing on its base along +y: the case (rim, extractor groove), the driving band, the body
 *  and its ogive with the HE band, the fuze. `r` the case's radius. */
function roundOf(g, r, seg = 16) {
  const m = mats(), o = grp(g), P = (pts) => pts.map(([a, b]) => [a * r, b * r]);
  lathe(o, P([[0, 0], [0.94, 0], [1, 0.08], [1, 0.3], [0.88, 0.34], [0.88, 0.44], [1, 0.48], [0.985, 3.95], [0.96, 4.0]]), m.brass, 0, 0, 0, 'y', seg);
  lathe(o, P([[0.95, 3.94], [1.055, 4.0], [1.055, 4.3], [0.97, 4.36]]), m.copper, 0, 0, 0, 'y', seg);
  lathe(o, P([[0.96, 4.3], [0.975, 4.38], [0.975, 5.3], [0.94, 5.72], [0.84, 6.12], [0.68, 6.5], [0.5, 6.84], [0.37, 7.0]]), m.olive, 0, 0, 0, 'y', seg);
  lathe(o, P([[0.972, 4.86], [0.983, 4.88], [0.983, 5.04], [0.972, 5.06]]), m.yellow, 0, 0, 0, 'y', seg);
  lathe(o, P([[0.38, 6.98], [0.32, 7.2], [0.22, 7.45], [0.1, 7.6], [0, 7.63]]), m.tip, 0, 0, 0, 'y', seg);
  return o;
}

const _mm = new THREE.Matrix4(), _n3 = new THREE.Matrix3(), _p = new THREE.Vector3(), _n = new THREE.Vector3(), _d = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const KEEP = ['position', 'normal', 'uv', 'color', 'cell', 'sh'];
/** Merges every mesh under `group` (but those under another live group, or live themselves) into one mesh per
 *  material in `group`'s frame, keeping their vertex colours and detail (decor.mjs `bake` drops them). */
function merge(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const by = new Map(), dead = [];
  group.traverse((o) => {
    if (!o.isMesh || o.userData.live || Array.isArray(o.material)) return;
    for (let q = o.parent; q && q !== group; q = q.parent) if (q.userData.live) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (!KEEP.includes(k)) geo.deleteAttribute(k);
    geo.clearGroups();
    geo.applyMatrix4(_mm.multiplyMatrices(inv, o.matrixWorld));
    (by.get(o.material) ?? by.set(o.material, []).get(o.material)).push(geo);
    dead.push(o);
  });
  for (const o of dead) o.removeFromParent();
  for (const [mt, geos] of by) {
    const geo = mergeGeometries(geos, false);
    if (geo) add(group, new THREE.Mesh(geo, mt), 0, 0, 0);
    else console.warn('turret-cab: could not merge', mt, geos.map((x) => Object.keys(x.attributes)));
  }
}

/** Every triangle's uv from the part's own frame, `tm` metres a tile, on the plane it faces most. */
function boxUv(pos, uv, tm) {
  for (let i = 0; i < pos.count; i += 3) {
    _a.fromBufferAttribute(pos, i), _b.fromBufferAttribute(pos, i + 1), _c.fromBufferAttribute(pos, i + 2);
    _n.crossVectors(_b.sub(_a), _c.sub(_a));
    const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z), k = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
    for (let j = 0; j < 3; j++) {
      _p.fromBufferAttribute(pos, i + j);
      uv.setXY(i + j, (k === 0 ? _p.z : _p.x) / tm, (k === 1 ? _p.z : _p.y) / tm);
    }
  }
}

/** Bakes the cab's light into the vertex colours of every lit part under `root` (not the trunk's: `noLight`, unless
 *  `only`), in the frame of `frame` (the cab's: the eye at the origin), gives it its detail (`cell`, `sh`, its uv in
 *  tiles), and puts it on the unlit material (or `mat`, and `back` for a box seen from inside). `L` the lamps and the
 *  rest. */
function relight(root, frame, L, { only = false, mat = null, back = null } = {}) {
  const m = mats();
  frame.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(frame.matrixWorld).invert();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const src = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!src?.isMeshLambertMaterial) return;
    if (!only) for (let q = o; q; q = q.parent) if (q.userData.noLight) return;
    const U = src.userData, base = src.color, flip = src.side === THREE.BackSide ? -1 : 1, uvm = o.geometry.userData?.uvm;
    const geo = (o.geometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    _mm.multiplyMatrices(inv, o.matrixWorld);
    _n3.getNormalMatrix(_mm);
    const pos = geo.attributes.position, nor = geo.attributes.normal, N = pos.count;
    let uv = geo.attributes.uv;
    if (!uv) geo.setAttribute('uv', (uv = new THREE.BufferAttribute(new Float32Array(N * 2), 2)));
    const own = o.userData.cell, rect = own ?? T[U.tile ?? 'flat'] ?? T.flat;
    const cv = [rect[0] / AT, 1 - (rect[1] + rect[3]) / AT, (own ? -1 : 1) * (rect[2] / AT), rect[3] / AT];
    if (!own) {
      const tm = U.tm ?? 0.3;
      if (uvm) for (let i = 0; i < N; i++) uv.setXY(i, (uv.getX(i) * uvm[0]) / tm, (uv.getY(i) * uvm[1]) / tm);
      else boxUv(pos, uv, tm);
    }
    const col = new Float32Array(N * 3), cell = new Float32Array(N * 4), sh = new Float32Array(N * 3);
    const shv = U.glow ? [U.spec ?? 0.4, U.shine ?? 60, 0] : [U.spec ?? 0.15, U.shine ?? 24, U.depth ?? 1];
    for (let i = 0; i < N; i++) {
      cell.set(cv, i * 4);
      sh.set(shv, i * 3);
      if (U.glow) {
        col[i * 3] = base.r * U.glow, col[i * 3 + 1] = base.g * U.glow, col[i * 3 + 2] = base.b * U.glow;
        continue;
      }
      _p.fromBufferAttribute(pos, i).applyMatrix4(_mm);
      _n.fromBufferAttribute(nor, i).applyMatrix3(_n3).normalize().multiplyScalar(flip);
      let r = L.ambient[0], g = L.ambient[1], b = L.ambient[2];
      if (L.top) {
        const k = Math.exp(-Math.max(0, L.top.y - _p.y) / L.top.fall); // light down a shaft from its top
        r += L.top.c[0] * k, g += L.top.c[1] * k, b += L.top.c[2] * k;
      }
      const day = Math.max(0, _n.dot(L.dayDir)) * (0.35 + 0.65 * clamp((_p.y - L.floor) / (L.roof - L.floor), 0, 1));
      r += L.day[0] * day, g += L.day[1] * day, b += L.day[2] * day;
      for (const l of L.lamps) {
        _d.subVectors(l.p, _p);
        const dist = _d.length() || 1e-3, ndl = Math.max(0, _n.dot(_d) / dist), k = (l.k * ndl) / (1 + (dist / l.r) ** 2);
        r += l.c[0] * k, g += l.c[1] * k, b += l.c[2] * k;
      }
      const low = 0.7 + 0.3 * clamp((_p.y - L.floor) / 0.45, 0, 1); // the deck and the feet of things, darker
      col[i * 3] = base.r * r * low;
      col[i * 3 + 1] = base.g * g * low;
      col[i * 3 + 2] = base.b * b * low;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('cell', new THREE.BufferAttribute(cell, 4));
    geo.setAttribute('sh', new THREE.BufferAttribute(sh, 3));
    if (Array.isArray(o.material)) o.material = o.material.map((x) => (x.visible === false ? x : back));
    else o.material = mat ?? m.LIT;
  });
}

const _m = new THREE.Matrix4(), ORIGIN = new THREE.Vector3(0, 0, 0), UP = new THREE.Vector3(0, 1, 0);
/** Turns `o` (in a frame whose origin is your eye) so its +z face looks at you. */
const face = (o) => o.quaternion.setFromRotationMatrix(_m.lookAt(ORIGIN, o.position, UP));

/** A hand wheel of radius `r` in the xy plane (its axle along z): the rim, three curved spokes dished to the hub, the
 *  crank's handle. */
function handWheel(g, r, m) {
  const spin = grp(g);
  const s = r / 0.07;
  put(spin, new THREE.TorusGeometry(r, 0.0085 * s, 10, 36), m.gunmetal);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3, P = (k, da, z) => [Math.cos(a + da) * r * k, Math.sin(a + da) * r * k, z * s];
    tube(spin, [P(0.18, 0, 0.012), P(0.55, 0.14, 0.008), P(0.96, 0.2, 0)], 0.0055 * s, m.gunmetal, { n: 7 });
  }
  lathe(spin, [[0, -0.018 * s], [0.016 * s, -0.018 * s], [0.019 * s, -0.01 * s], [0.019 * s, 0.012 * s], [0.012 * s, 0.02 * s], [0, 0.021 * s]], m.steel, 0, 0, 0, 'z', 16); // the hub
  cyl(spin, 0.004 * s, 0.022 * s, m.steel, r * 0.95, 0, 0.011 * s, 'z', 8); // the crank's pin
  lathe(spin, [[0, 0], [0.008 * s, 0], [0.011 * s, 0.006 * s], [0.0115 * s, 0.04 * s], [0.009 * s, 0.047 * s], [0, 0.049 * s]], m.rubber, r * 0.95, 0, 0.02 * s, 'z', 14);
  return live(spin);
}

export class TurretCab {
  /** `t` a turret of `Weapons` (its `house`, `guns`, `s`), `scene` where the yoke goes. */
  constructor(t, scene) {
    this.t = t;
    const house = t.house, s = t.s;
    house.updateMatrixWorld(true);
    const k = (this.k = house.getWorldScale(new THREE.Vector3()).x || 1);
    const u = (this.u = clamp((k - 0.25) / 0.75, 0, 1));
    this.sc = lerp(0.8, 1.15, u);
    // Half width, front and back from the eye, roof above it, floor and sill below it, the posts' thickness.
    const D = (this.D = { W: lerp(0.55, 1.3, u), F: lerp(0.62, 0.9, u), B: lerp(1.15, 2.1, u), H: lerp(0.38, 0.6, u), D: lerp(0.8, 0.86, u), sill: lerp(0.3, 0.34, u), post: lerp(0.05, 0.11, u), big: u > 0.5 });

    // The gunhouse's roof, and what stands on it (the model's own cab and sight): hidden while you are in yours. All
    // its own meshes are hidden while your eye is in the trunk, which runs down through it.
    let top = 4.4, best = -1;
    const kids = [];
    for (const o of house.children) {
      if (o === t.guns || !o.isMesh) continue;
      o.updateMatrix();
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = new THREE.Box3().copy(o.geometry.boundingBox).applyMatrix4(o.matrix);
      const size = b.getSize(new THREE.Vector3()), vol = size.x * size.y * size.z;
      kids.push({ o, b });
      if (vol > best) (best = vol), (top = Math.max(s * b.min.y, s * b.max.y));
    }
    this.fittings = kids.filter(({ b }) => s * (b.min.y + b.max.y) * 0.5 > top - 0.4).map(({ o }) => o);
    this.houseMeshes = kids.map(({ o }) => o);
    t.eye = new THREE.Vector3(Math.max(0, Math.min(3, 5 - D.W / k)), s * (top + (D.D + 0.05) / k), -3.1 + D.F / k);

    const fixed = (this.fixed = new THREE.Group());
    fixed.name = 'gunner-cab';
    fixed.position.copy(t.eye);
    fixed.rotation.z = s < 0 ? Math.PI : 0; // a ventral turret: the same cab the other way up, not its mirror image
    fixed.scale.setScalar(1 / k);
    fixed.visible = false;
    house.add(fixed);
    const yoke = (this.yoke = new THREE.Group());
    yoke.name = 'gunner-yoke';
    yoke.visible = false;
    scene.add(yoke);
    this.on = false;
    this.inTrunk = false;
    this.lidAt = -1;
    this.shots = 0;
    this.ramT = 9;
    this.drawT = 0;
    // The glass displays' canvas (`GL`) and its material.
    const c = document.createElement('canvas');
    c.width = GW;
    c.height = GH;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.anisotropy = 4;
    this.glass = { c, x: c.getContext('2d'), tex };
    this.screenMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    this.build();
    this.buildYoke();
    // Lit, then merged: each moving group on its own (the innermost first), then the rest.
    const L = (this.L = this.lighting());
    relight(fixed, fixed, L);
    relight(yoke, yoke, L);
    // The trunk: its own copies of the unlit material (drawn over everything while you are in it: `setTrunk`), lit by
    // its work lamp and what comes down through the hatch.
    const tw = shade(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, transparent: true }), mats().U);
    const tr = shade(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true }), mats().U);
    relight(this.trunk, fixed, this.trunkLight, { only: true, mat: tr, back: tw });
    this.trunkMats = [tw, tr, this.trunkMats[2]];
    const groups = [];
    fixed.traverse((o) => {
      if (!o.userData.merge) return;
      let depth = 0;
      for (let q = o; q !== fixed; q = q.parent) depth++;
      groups.push([depth, o]);
    });
    for (const [, o] of groups.sort((a, b) => b[0] - a[0])) merge(o);
    merge(fixed);
    merge(yoke);
    this.setLid(0);
  }

  // --- building --------------------------------------------------------------------------------------------------------

  /** The cab's light (see `relight`), in its frame: a warm dome lamp aft of the overhead block, a red flood in each
   *  forward corner over the instruments, the displays' glow, daylight in through the vision blocks (from ahead and
   *  above), and a little fill. The first four lamps are also the shader's (`shadeFrame`). */
  lighting() {
    const { W, F, H, D, post, big } = this.D, V = (x, y, z) => new THREE.Vector3(x, y, z);
    return {
      floor: -D, roof: H,
      ambient: [0.27, 0.285, 0.32],
      day: [0.55, 0.62, 0.75], dayDir: V(0, 0.55, -0.83).normalize(),
      lamps: [
        { p: this.domeAt.clone(), c: [1.0, 0.84, 0.64], k: big ? 1.9 : 1.4, r: big ? 1.1 : 0.75 },
        ...[-1, 1].map((sx) => ({ p: V(sx * (W - post - 0.08), H - post - 0.08, -F + post + 0.1), c: [1.0, 0.24, 0.16], k: 0.9, r: 0.55 })),
        { p: this.mfdAt.clone(), c: [0.32, 0.78, 0.9], k: 0.5, r: 0.26 },
        { p: this.counterAt.clone(), c: [0.5, 0.85, 0.6], k: 0.35, r: 0.2 }
      ]
    };
  }

  /** The shader's lamps where the cab is now (they train with it). */
  shadeFrame() {
    const U = mats().U, L = this.L, mw = this.fixed.matrixWorld;
    for (let i = 0; i < 4; i++) {
      const l = L.lamps[i];
      U.uLampW.value[i].copy(l.p).applyMatrix4(mw);
      U.uLampC.value[i].set(l.c[0], l.c[1], l.c[2]).multiplyScalar(l.k * 0.6);
      U.uLampR.value[i] = l.r;
    }
    U.uDayW.value.copy(L.dayDir).transformDirection(mw);
    U.uDayC.value.set(L.day[0], L.day[1], L.day[2]).multiplyScalar(0.18);
  }

  build() {
    this.armour();
    this.breech();
    this.seatAndPanel();
    this.racks();
    this.hatch();
  }

  /** A vision block: the opening w × h centred at (x, y, z) on a wall's inner face, turned by (rx, ry) so its +z
   *  faces into the cab: a moulded frame (bolted round, if `bolted`), the glass set back in the armour. */
  visionBlock(w, h, x, y, z, rx, ry, fw, fd, th, bolted) {
    const m = mats(), o = grp(this.fixed, x, y, z);
    o.rotation.set(rx, ry, 0);
    put(o, ringGeo(w, h, fw, 0.02, fd, Math.min(0.004, fd * 0.12)), m.frame, 0, 0, fd / 2);
    put(o, new THREE.PlaneGeometry(w, h), m.glass, 0, 0, -th * 0.45);
    if (!bolted) return;
    const bs = fw * 0.2, e = fw / 2;
    for (const sy of [-1, 1]) boltRow(o, bs, m.bolt, [-w / 2 + 0.03, sy * (h / 2 + e), fd], [w / 2 - 0.03, sy * (h / 2 + e), fd], Math.max(2, Math.round(w / 0.1)), Z);
    for (const sx of [-1, 1]) boltRow(o, bs, m.bolt, [sx * (w / 2 + e), -h / 2 + 0.03, fd], [sx * (w / 2 + e), h / 2 - 0.03, fd], Math.max(2, Math.round(h / 0.1)), Z);
  }

  /** A loom of three sleeved cables along `pts`, in P-clips every `every` metres. */
  loom(pts, cr, every = 0.24) {
    const m = mats(), g = this.fixed;
    [m.cable, m.cableR, m.cableG].forEach((mt, i) => {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      tube(g, pts, cr * [1, 0.8, 0.9][i], mt, { n: 7, off: [Math.cos(a) * cr * 1.15, Math.sin(a) * cr * 1.15] });
    });
    const curve = new THREE.CatmullRomCurve3(pts.map(v3), false, 'centripetal'), len = curve.getLength();
    for (let s = 0.06; s < len - 0.03; s += every) {
      const p = curve.getPointAt(s / len), tg = curve.getTangentAt(s / len);
      put(g, new THREE.TorusGeometry(cr * 2.35, cr * 0.32, 5, 14), m.steel, p.x, p.y, p.z).quaternion.setFromUnitVectors(Z, tg);
    }
  }

  /** A glass display w × h in a bezel at (x, y, z) in `g` (turned to the eye if `faceIt`), showing region `r` of the
   *  cab's display canvas: the housing, the bezel and its soft keys. */
  display(g, w, h, r, x, y, z, faceIt = true) {
    const m = mats(), d = grp(g, x, y, z);
    if (faceIt) face(d);
    const fw = Math.min(0.012, h * 0.14);
    rb(d, w + 2 * fw + 0.008, h + 2 * fw + 0.008, 0.022, 0.006, m.dark, 0, 0, -0.013);
    put(d, ringGeo(w, h, fw, 0.003, 0.008, 0.0015), m.bezel, 0, 0, 0.002);
    const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv;
    const [rx, ry, rw, rh] = r, u0 = rx / GW, u1 = (rx + rw) / GW, v1 = 1 - ry / GH, v0 = 1 - (ry + rh) / GH;
    uv.setXY(0, u0, v1), uv.setXY(1, u1, v1), uv.setXY(2, u0, v0), uv.setXY(3, u1, v0);
    put(d, geo, this.screenMat, 0, 0, -0.0005);
    put(d, new THREE.PlaneGeometry(w, h), m.glass, 0, 0, 0.0005);
    const nk = Math.max(2, Math.round(w / 0.03));
    for (let i = 0; i < nk; i++) rb(d, Math.min(0.016, (w / nk) * 0.6), fw * 0.5, 0.004, 0.0012, m.key, -w / 2 + ((i + 0.5) * w) / nk, -h / 2 - fw / 2, 0.006, 1);
    return d;
  }

  /** The armoured box: plates, vision blocks, roof, stiffeners, liner, bolts, cable looms, lamps. */
  armour() {
    const m = mats(), g = this.fixed, { W, F, B, H, D, sill, post, big } = this.D, sc = this.sc, u = this.u;
    const fy = -D, ry = H, sy = -sill, th = 0.06, pr = 0.012, pp = post * 0.3;
    const zs = (this.zs = B * 0.5); // where the side windows end and the armour is solid to the back wall
    const wx = big ? 0.62 : 0.4, wy = ry - (big ? 0.1 : 0.07), zf = -F - th / 2;
    const fw = lerp(0.028, 0.042, u), fd = lerp(0.034, 0.05, u);
    // The front armour round the vision block (in a big cab, a quarter light each side of it as well).
    rb(g, 2 * W + 2 * th, sy - fy, th, pr, m.armour, 0, (sy + fy) / 2, zf);
    rb(g, 2 * W + 2 * th, ry - wy, th, pr, m.armour, 0, (ry + wy) / 2, zf);
    const pw = big ? 0.2 : W - wx; // the pillar beside the block
    for (const sx of [-1, 1]) rb(g, pw, wy - sy, th, pr, m.armour, sx * (wx + pw / 2), (wy + sy) / 2, zf);
    // The sides: armour below the sill, a window forward, solid armour aft; the back wall.
    for (const sx of [-1, 1]) {
      rb(g, th, sy - fy, F + zs, pr, m.armour, sx * (W + th / 2), (sy + fy) / 2, (zs - F) / 2);
      rb(g, th, ry - fy, B - zs, pr, m.armour, sx * (W + th / 2), (ry + fy) / 2, (B + zs) / 2);
      rb(g, post, ry - sy, post, pp, m.frame, sx * (W - post / 2), (ry + sy) / 2, -F + post / 2); // the corner posts
      rb(g, post, post, F + zs, pp, m.frame, sx * (W - post / 2), ry - post / 2, (zs - F) / 2); // the roof's side beams
      rb(g, post, ry - sy, post, pp, m.frame, sx * (W - post / 2), (ry + sy) / 2, zs + post / 2); // the window's after post
      if (big) rb(g, post * 0.7, ry - sy, post * 0.7, pp * 0.7, m.frame, sx * (W - post * 0.35), (ry + sy) / 2, (zs - F) / 2 - 0.1);
    }
    rb(g, 2 * W + 2 * th, ry - fy, th, pr, m.armour, 0, (ry + fy) / 2, B + th / 2);
    // The roof: armour, but for the overhead vision block over your head (the sight elevates to 80 degrees).
    const ox = big ? 0.5 : 0.34, oz0 = -F + 0.08, zr = big ? 0.42 : 0.27;
    rb(g, 2 * W + 2 * th, th, B - zr, pr, m.armour, 0, ry + th / 2, (B + zr) / 2);
    rb(g, 2 * ox, th, oz0 + F, pr, m.armour, 0, ry + th / 2, (oz0 - F) / 2);
    for (const sx of [-1, 1]) rb(g, W + th - ox, th, zr + F, pr, m.armour, (sx * (W + th + ox)) / 2, ry + th / 2, (zr - F) / 2);
    // The vision blocks: the front one bolted round, the quarter lights, the side windows, the overhead block.
    this.visionBlock(2 * wx, wy - sy, 0, (wy + sy) / 2, -F, 0, 0, fw, fd, th, true);
    if (big) for (const sx of [-1, 1]) {
      const x0 = wx + pw, x1 = W - post;
      this.visionBlock(x1 - x0, wy - sy, (sx * (x0 + x1)) / 2, (wy + sy) / 2, -F, 0, 0, fw * 0.8, fd, th, false);
    }
    for (const sx of [-1, 1]) this.visionBlock(zs + F - post, ry - post - sy, sx * W, (ry - post + sy) / 2, (zs - F + post) / 2, 0, (-sx * Math.PI) / 2, fw * 0.8, fd * 0.8, th, false);
    this.visionBlock(2 * ox, zr - oz0, 0, ry, (oz0 + zr) / 2, Math.PI / 2, 0, fw * 0.8, fd * 0.8, th, false);
    // Roof beams across, aft of the overhead block: T sections.
    for (let z = zr + 0.35; z < B - 0.1; z += big ? 0.55 : 0.4) {
      rb(g, 2 * W, post * 0.75, 0.016, 0.005, m.frame, 0, ry - post * 0.375, z);
      rb(g, 2 * W, 0.014, post * 0.7, 0.005, m.frame, 0, ry - post * 0.75, z);
    }

    // The stiffeners up the side walls (below the sill where there is a window over them, full height aft), and the
    // spall liner between them: quilted panels on studs, under the sill forward, full height aft, and on the back wall.
    const rd = 0.045 * sc, rt = 0.03 * sc, rr = Math.min(rd, rt) * 0.3, lt = (this.lt = 0.022), gap = 0.012, kick = 0.07;
    const panel = (x, y, z, wa, hy, onBack) => {
      if (wa < 0.08 || hy < 0.08) return;
      if (onBack) rb(g, wa, hy, lt, 0.011, m.liner, x, y, z);
      else rb(g, lt, hy, wa, 0.011, m.liner, x, y, z);
      const n = onBack ? V3(0, 0, -1) : V3(-Math.sign(x), 0, 0), e = 0.028;
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const ya = y + b * (hy / 2 - e), da = a * (wa / 2 - e);
        if (onBack) stud(g, 0.007, m.steel, x + da, ya, z - lt / 2, n);
        else stud(g, 0.007, m.steel, x - Math.sign(x) * (lt / 2), ya, z + da, n);
      }
    };
    for (const sx of [-1, 1]) {
      const ribs = [];
      for (let z = -F + 0.28; z < B - 0.12; z += big ? 0.42 : 0.3) {
        if (Math.abs(z - zs - post / 2) < 0.08) continue;
        const tall = z > zs + post, yt = tall ? ry - post : sy;
        ribs.push(z);
        rb(g, rd, yt - fy, rt, rr, m.frame, sx * (W - rd / 2), (yt + fy) / 2, z);
      }
      const fwd = [-F + post, ...ribs.filter((z) => z < zs), zs], aft = [zs + post, ...ribs.filter((z) => z > zs + post), B];
      for (const [edges, y0, y1] of [[fwd, fy + kick + 0.01, sy - 0.05], [aft, fy + kick + 0.01, ry - post - 0.03]]) {
        for (let i = 0; i < edges.length - 1; i++) {
          const z0 = edges[i] + (i ? rt / 2 : 0) + gap, z1 = edges[i + 1] - (i < edges.length - 2 ? rt / 2 : 0) - gap;
          panel(sx * (W - lt / 2), (y0 + y1) / 2, (z0 + z1) / 2, z1 - z0, y1 - y0, false);
        }
      }
      // The kick strip along the deck, bolted.
      rb(g, 0.02, kick, B + F, 0.006, m.frame, sx * (W - 0.01), fy + kick / 2, (B - F) / 2);
      boltRow(g, 0.006, m.bolt, [sx * (W - 0.02), fy + kick / 2, -F + 0.08], [sx * (W - 0.02), fy + kick / 2, B - 0.08], Math.max(2, Math.round((B + F) / 0.16)), V3(-sx, 0, 0));
      // The padded roll along the side window's sill.
      sweep(g, [[sx * (W - 0.028), sy - 0.012, -F + post + 0.01], [sx * (W - 0.028), sy - 0.012, zs - 0.01]], rrect(0.046, 0.042, 0.017, 3), m.pad, { seg: 6 });
    }
    for (const sx of [-1, 1]) rb(g, rt, ry - post - fy - kick, rd, rr, m.frame, sx * W * 0.62, (ry - post + fy + kick) / 2, B - rd / 2);
    for (const [x0, x1] of [[-W, -W * 0.62], [-W * 0.62, W * 0.62], [W * 0.62, W]]) {
      const a = x0 + (x0 > -W ? rt / 2 : 0) + gap, b = x1 - (x1 < W ? rt / 2 : 0) - gap;
      panel((a + b) / 2, (fy + kick + 0.01 + ry - post - 0.03) / 2, B - lt / 2, b - a, ry - post - 0.04 - fy - kick, true);
    }
    rb(g, 2 * W, kick, 0.02, 0.006, m.frame, 0, fy + kick / 2, B - 0.01);
    boltRow(g, 0.006, m.bolt, [-W + 0.08, fy + kick / 2, B - 0.02], [W - 0.08, fy + kick / 2, B - 0.02], Math.max(2, Math.round((2 * W) / 0.16)), V3(0, 0, -1));
    rb(g, 2 * W, rt, rd, rr, m.frame, 0, (sy + fy) / 2, -F + rd / 2);
    rb(g, 2 * W, kick, 0.02, 0.006, m.frame, 0, fy + kick / 2, -F + 0.01);

    // Cable looms: three cables in P-clips along each roof beam, dropping down the forward corner posts to the
    // counter (left) and the instrument panel (right); a red-sleeved feed along the deck to a junction box on the back
    // wall, and up from it.
    const cr = 0.0105 * sc;
    for (const sx of [-1, 1]) {
      const x = sx * (W - post - cr * 2.6), y = ry - post - cr * 2.2, z0 = -F + post + cr * 3;
      this.loom([[x, y, B - 0.15], [x, y, zs], [x, y, z0 + 0.12], [x, y - 0.025, z0 + 0.035], [x, y - 0.08, z0 + 0.008], [x, y - 0.16, z0], [x, sy + 0.1, z0], [x - sx * 0.015, sy + 0.035, z0 + 0.01]], cr);
    }
    const jx = W * 0.62 - 0.12 * sc, jz = B - lt - 0.032 * sc;
    tube(g, [[-W + 0.06, fy + 0.016, -F + 0.42], [-W + 0.06, fy + 0.016, B - 0.36], [-W + 0.1, fy + 0.016, B - 0.08], [-jx - 0.05, fy + 0.018, B - lt - 0.03], [-jx, fy + 0.1, jz], [-jx, sy + 0.08 * sc, jz]], cr * 1.3, m.cableR, { n: 8 });
    rb(g, 0.16 * sc, 0.12 * sc, 0.06 * sc, 0.008, m.dark, -jx, sy + 0.14 * sc, jz); // the junction box
    rb(g, 0.15 * sc, 0.11 * sc, 0.006, 0.004, m.panel, -jx, sy + 0.14 * sc, jz - 0.031 * sc); // its lid
    for (const dx of [-0.035, 0.035]) cyl(g, 0.012 * sc, 0.016 * sc, m.dark, -jx + dx * sc, sy + 0.2 * sc + 0.008 * sc, jz); // the glands
    lathe(g, [[0, 0], [0.005, 0], [0.005, 0.002], [0.003, 0.004], [0, 0.0045]], m.ledAmber, -jx + 0.05 * sc, sy + 0.17 * sc, jz - 0.034 * sc, 'z', 10);
    tube(g, [[-jx - 0.035 * sc, sy + 0.21 * sc, jz], [-jx - 0.035 * sc, ry - post - 0.08, jz], [-jx - 0.035 * sc + 0.02, ry - post - 0.03, jz - 0.06], [-jx + 0.06, ry - post - 0.02, B - 0.25]], cr * 1.2, m.cableR, { n: 8 });
    // The dome lamp in its cage, aft of the overhead block, and a hooded red flood over the instruments each side.
    const lz = zr + 0.3 * (B - zr), ls = big ? 1 : 0.8;
    const lamp = grp(g, 0, ry, lz);
    lathe(lamp, [[0, -0.078 * ls], [0.028 * ls, -0.075 * ls], [0.048 * ls, -0.064 * ls], [0.058 * ls, -0.05 * ls], [0.06 * ls, -0.04 * ls]], m.lampW, 0, 0, 0, 'y', 24);
    lathe(lamp, [[0.058 * ls, -0.044 * ls], [0.075 * ls, -0.04 * ls], [0.079 * ls, -0.026 * ls], [0.072 * ls, -0.006 * ls], [0.06 * ls, 0], [0, 0]], m.frame, 0, 0, 0, 'y', 24);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4, P = (r0, y0) => [Math.cos(a) * r0 * ls, y0 * ls, Math.sin(a) * r0 * ls];
      tube(lamp, [P(0.075, -0.034), P(0.07, -0.066), P(0.044, -0.09), P(0.005, -0.097)], 0.0032 * ls, m.steel, { n: 6 });
    }
    put(lamp, new THREE.TorusGeometry(0.066 * ls, 0.0032 * ls, 6, 28), m.steel, 0, -0.068 * ls, 0).rotation.x = Math.PI / 2;
    this.domeAt = V3(0, ry - 0.08 * ls, lz);
    for (const sx of [-1, 1]) {
      const f = grp(g, sx * (W - post - 0.06 * sc), ry - post - 0.03 * sc, -F + post + 0.06 * sc);
      f.quaternion.setFromUnitVectors(V3(0, -1, 0), V3(-sx * 0.35, -1, 0.45).normalize());
      lathe(f, [[0.03 * sc, -0.038 * sc], [0.034 * sc, -0.037 * sc], [0.032 * sc, -0.012 * sc], [0.022 * sc, 0.004 * sc], [0, 0.007 * sc]], m.dark, 0, 0, 0, 'y', 18);
      lathe(f, [[0, -0.032 * sc], [0.026 * sc, -0.031 * sc], [0.028 * sc, -0.029 * sc]], m.floodLens, 0, 0, 0, 'y', 18);
    }
  }

  /** The gun's breech along your left knee (a big cab sees the next gun's too), the tray and the hoist behind it. */
  breech() {
    const m = mats(), g = this.fixed, { W, F, D, sill, big } = this.D, sc = this.sc, u = this.u;
    const fy = -D, sy = -sill;
    const bw = 0.16 * sc, bh = 0.17 * sc, bl = 0.18 * sc; // the breech ring
    const gx = (this.gx = -(W * 0.55 + 0.04)), gy = sy - 0.025 - bh / 2;
    const bz0 = -F + 0.3 * sc, bz1 = bz0 + bl, tl = 0.26 * sc, tz1 = bz1 + tl;
    const rl = (this.rl = 0.12 * sc); // how far the gun runs back
    this.recoils = [];
    for (let n = 0; n < (big ? 2 : 1); n++) {
      const x = gx - n * 0.42;
      // Fixed: the flange on the front armour and the rubber gaiter the barrel comes through, the cradle (its bed and
      // lightened cheeks), the recoil cylinders.
      const gl = 0.12 * sc, bell = [];
      for (let i = 0; i <= 40; i++) bell.push([(0.064 + 0.008 * Math.cos((i / 40) * Math.PI * 10)) * sc, (i / 40) * gl]);
      bell.push([0.05 * sc, gl + 0.002], [0.047 * sc, gl + 0.002]);
      lathe(g, bell, m.rubber, x, gy, -F, 'z', 22);
      lathe(g, [[0.06 * sc, 0], [0.097 * sc, 0], [0.1 * sc, 0.004 * sc], [0.1 * sc, 0.014 * sc], [0.096 * sc, 0.018 * sc], [0.066 * sc, 0.018 * sc]], m.gunmetal, x, gy, -F, 'z', 24);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        bolt(g, 0.0065 * sc, m.bolt, x + Math.cos(a) * 0.084 * sc, gy + Math.sin(a) * 0.084 * sc, -F + 0.018 * sc, Z);
      }
      rb(g, bw * 0.9, 0.035 * sc, bz1 + F - 0.1 * sc, 0.008 * sc, m.frame, x, gy - bh / 2 - 0.02 * sc, (bz1 - F + 0.1 * sc) / 2);
      const cl = bz1 + F - 0.12 * sc, ch = bh * 0.75, cs = rrPath(new THREE.Shape(), cl, ch, 0.014 * sc);
      for (const k of [-0.24, 0.13]) cs.holes.push(circPath(k * cl, 0, ch * 0.23));
      for (const sx of [-1, 1]) put(g, plateGeo(cs, 0.012 * sc, 0.002 * sc), m.frame, x + sx * (bw * 0.5 + 0.01 * sc), gy - 0.02 * sc, (bz1 - F + 0.12 * sc) / 2).rotation.y = Math.PI / 2;
      const rcl = bz0 + F - 0.1 * sc, c = 0.026 * sc;
      for (const sx of [-1, 1]) {
        lathe(g, [[0, 0], [c * 0.9, 0], [c, 0.004 * sc], [c, rcl - 0.034 * sc], [c * 1.2, rcl - 0.031 * sc], [c * 1.2, rcl - 0.008 * sc], [c * 0.95, rcl], [0.013 * sc, rcl]], m.gunmetal, x + sx * 0.078 * sc, gy + 0.012 * sc, -F + 0.1 * sc, 'z', 18);
      }
      // What recoils: the barrel, the breech collar and ring, the recoil cylinders' piston rods, the hand lever, and
      // the block in the ring (which drops while the gun is back: `block`).
      const rec = grp(g, 0, 0, 0), jr = 0.045 * sc, lb = bz0 + F + 0.1;
      lathe(rec, [[0, 0], [jr, 0], [jr, lb - 0.15 * sc], [jr * 1.08, lb - 0.14 * sc], [jr * 1.08, lb - 0.11 * sc], [jr, lb - 0.1 * sc], [jr, lb], [0, lb]], m.gunmetal, x, gy, -F - 0.1, 'z', 22);
      const br = 0.056 * sc;
      lathe(rec, [[0, 0], [br * 0.9, 0], [br, 0.008 * sc], [br, 0.112 * sc], [br * 0.95, 0.12 * sc], [0, 0.12 * sc]], m.gunmetal, x, gy, bz0 - 0.12 * sc, 'z', 22);
      rb(rec, bw, bh, bl, 0.016 * sc, m.gunmetal, x, gy, (bz0 + bz1) / 2);
      rb(rec, bw * 0.5, 0.026 * sc, bl * 0.5, 0.009 * sc, m.gunmetal, x, gy + bh / 2 + 0.009 * sc, bz0 + bl * 0.3); // a lifting lug
      for (const sx of [-1, 1]) cyl(rec, 0.011 * sc, rl + 0.04 * sc, m.steel, x + sx * 0.078 * sc, gy + 0.012 * sc, bz0 - (rl + 0.04 * sc) / 2, 'z', 12);
      const lx = x + bw / 2 + 0.014 * sc, ky = gy + bh * 0.38, kz = bz1 + 0.045 * sc;
      tube(rec, [[lx - 0.004 * sc, gy + bh * 0.18, bz1 - 0.1 * sc], [lx, gy + bh * 0.27, bz1 - 0.02 * sc], [lx + 0.003 * sc, ky, kz - 0.012 * sc]], 0.0075 * sc, m.steel, { n: 8 });
      lathe(rec, [[0, -0.016 * sc], [0.01 * sc, -0.014 * sc], [0.015 * sc, -0.006 * sc], [0.015 * sc, 0.006 * sc], [0.01 * sc, 0.014 * sc], [0, 0.016 * sc]], m.orange, lx + 0.003 * sc, ky, kz, 'z', 14);
      const block = grp(rec, x, gy - bh * 0.08, bz1 - bl * 0.22);
      rb(block, bw * 0.66, bh * 0.62, bl * 0.46, 0.008 * sc, m.steel, 0, 0, 0);
      cyl(block, 0.013 * sc, 0.012 * sc, m.dark, 0, -bh * 0.1, bl * 0.23 + 0.006 * sc, 'z', 14); // the firing pin's housing
      live(block);
      live(rec);
      this.recoils.push({ rec, block, by: block.position.y });
      // A guard rail taped in hazard stripes between the gun and you, on the inboard side of the run-back, its sign.
      if (n === 0) {
        const gx1 = x + bw / 2 + 0.05 * sc, top = sy - 0.035, foot = gy - bh / 2, za = bz0 + 0.02, zb = tz1 - 0.02, k = 0.03 * sc;
        tube(g, [[gx1, foot, za], [gx1, top - k, za], [gx1, top, za + k], [gx1, top, zb - k], [gx1, top - k, zb], [gx1, foot, zb]], 0.011 * sc, m.hazard, { n: 10 });
        const sw = Math.min(0.22, bl + tl - 0.08), sgy = (top + foot) / 2 + 0.008;
        rb(g, 0.006, 0.058 * sc, sw + 0.012, 0.0025, m.frame, gx1 + 0.002, sgy, (bz0 + tz1) / 2);
        quad(g, sw, 0.05 * sc, m.stencil, R.recoil, gx1 + 0.0055, sgy, (bz0 + tz1) / 2).rotation.y = Math.PI / 2;
      }
    }
    // The hoist casing up from the deck, its grille, and the loading tray on it: a channel with rollers.
    const hx = gx, ty = gy - 0.045 * sc, hh = ty - 0.035 * sc - fy, hz = (bz1 + tz1) / 2 + 0.02;
    rb(g, 0.18 * sc, hh, tl + 0.04, 0.018 * sc, m.dark, hx, fy + hh / 2, hz);
    rb(g, 0.2 * sc, 0.022, tl + 0.06, 0.008, m.frame, hx, ty - 0.035 * sc, hz);
    rb(g, 0.006, hh * 0.42, tl - 0.06, 0.0025, m.grille, hx + 0.09 * sc + 0.002, fy + hh * 0.32, hz);
    quad(g, 0.1 * sc, 0.05 * sc, m.stencil, R.hoist, hx + 0.091 * sc + 0.0002, fy + hh * 0.72, hz).rotation.y = Math.PI / 2;
    const tw = 0.11 * sc, tt = 0.004 * sc, tH = 0.035 * sc;
    const ch = new THREE.Shape([[-tw / 2, -tH / 2], [tw / 2, -tH / 2], [tw / 2, tH / 2], [tw / 2 - tt, tH / 2], [tw / 2 - tt, -tH / 2 + tt], [-tw / 2 + tt, -tH / 2 + tt], [-tw / 2 + tt, tH / 2], [-tw / 2, tH / 2]].map(([a, b]) => new THREE.Vector2(a, b)));
    put(g, plateGeo(ch, tl, 0.0012 * sc), m.steel, hx, ty + tH / 2 - 0.006 * sc, (bz1 + tz1) / 2);
    for (let i = 0; i < 3; i++) cyl(g, 0.0065 * sc, tw - 2 * tt - 0.003, m.steel, hx, ty + 0.006 - 0.0065 * sc, bz1 + ((i + 0.5) * tl) / 3, 'x', 10);
    // The round on the tray, pointing forward.
    const r = 0.038 * sc;
    const sh = (this.shell = grp(g));
    const rd = roundOf(sh, r, 18);
    rd.rotation.x = -Math.PI / 2;
    rd.position.z = 0.125 * sc;
    this.shellAt = new THREE.Vector3(hx, ty + 0.006 + r, (bz1 + tz1) / 2);
    this.ramTo = bz1 - 0.15 * sc;
    this.shellDrop = 0.2 * sc;
    sh.position.copy(this.shellAt);
    live(sh);
    // The ready drum: a step a round, on the casing's after end.
    this.drum = grp(g, hx, ty - 0.02 * sc, tz1 + 0.075 * sc);
    lathe(this.drum, [[0, 0], [0.068 * sc, 0], [0.072 * sc, 0.004 * sc], [0.072 * sc, 0.046 * sc], [0.068 * sc, 0.05 * sc], [0.026 * sc, 0.05 * sc], [0.026 * sc, 0.04 * sc], [0, 0.04 * sc]], m.frame, 0, 0, 0, 'y', 28);
    cyl(this.drum, 0.02 * sc, 0.03 * sc, m.steel, 0, 0.06 * sc, 0);
    this.drumShells = [];
    const dr = 0.017 * sc, dl = 0.06 * sc;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this.drumShells.push(lathe(this.drum, [[0, 0], [dr * 0.95, 0], [dr, 0.004 * sc], [dr, dl * 0.6], [dr * 0.95, dl * 0.66], [dr * 0.8, dl * 0.78], [dr * 0.55, dl * 0.9], [dr * 0.25, dl * 0.98], [0, dl]], m.brass, Math.cos(a) * 0.046 * sc, 0.045 * sc, Math.sin(a) * 0.046 * sc, 'y', 12));
    }
    this.drum.userData.live = true;
    // The ready lamp: green, a round up and the barrel ready.
    const lp = [gx + bw / 2 + 0.02 * sc, gy - bh / 2 - 0.01, bz0 - 0.03 * sc];
    cyl(g, 0.018 * sc, 0.008 * sc, m.frame, lp[0], lp[1] - 0.004 * sc, lp[2], 'y', 16);
    this.lamp = lathe(g, [[0, 0], [0.013 * sc, 0], [0.013 * sc, 0.004 * sc], [0.009 * sc, 0.011 * sc], [0, 0.013 * sc]], m.green, lp[0], lp[1], lp[2], 'y', 14);
    this.lamp.userData.live = true;
    // The breech display, on a stalk off the cradle, turned to you.
    const cs = lerp(0.68, 1, u); // smaller where it is nearer
    const cx = gx + bw / 2 + 0.075 * cs + 0.03, cyy = sy + 0.02 + 0.04 * cs, cz = bz0 + 0.03;
    const disp = this.display(g, 0.15 * cs, 0.075 * cs, GL.counter, cx, cyy, cz, true);
    this.counterAt = disp.position.clone().multiplyScalar(0.85);
    tube(g, [[cx, cyy - 0.045 * cs, cz + 0.012], [cx - 0.006, (cyy + gy) / 2, cz + 0.02], [cx - 0.012, gy + 0.03, cz + 0.022], [cx - 0.03, gy + 0.02, cz + 0.02]], 0.008, m.frame, { n: 8 });
  }

  /** The gunlayer's couch, the console at your right knee and the hand wheels. */
  seatAndPanel() {
    const m = mats(), g = this.fixed, { W, F, D, sill } = this.D, sc = this.sc;
    const fy = -D, sy = -sill;
    // The couch: a moulded shell, pan and back, channel-stitched cushions with bolsters, a four-point harness with its
    // rotary buckle, the pedestal in its gaiter, the height lever, the footrest.
    const S = (x, y, z, hw, hh, e = 6) => ({ c: V3(x, y, z), a: V3(hw, 0, 0), b: V3(0, hh, 0), e });
    put(g, loftGeo([S(0, -0.648, -0.138, 0.2, 0.008, 8), S(0, -0.645, -0.126, 0.235, 0.022, 8), S(0, -0.645, 0.3, 0.24, 0.022, 8), S(0, -0.646, 0.36, 0.2, 0.008, 8)]), m.shell);
    put(g, loftGeo([S(0, -0.616, -0.118, 0.17, 0.008), S(0, -0.608, -0.105, 0.2, 0.028), S(0, -0.598, -0.075, 0.208, 0.036), S(0, -0.598, 0.27, 0.208, 0.036), S(0, -0.601, 0.315, 0.2, 0.03), S(0, -0.606, 0.335, 0.17, 0.008)]), m.pad);
    for (const sx of [-1, 1]) put(g, loftGeo([S(sx * 0.214, -0.6, -0.072, 0.022, 0.012, 4), S(sx * 0.214, -0.588, -0.056, 0.034, 0.046, 4), S(sx * 0.214, -0.585, 0.28, 0.034, 0.05, 4), S(sx * 0.214, -0.595, 0.305, 0.022, 0.014, 4)]), m.pad);
    const back = grp(g, 0, -0.38, 0.37);
    back.rotation.x = 0.1;
    const Bk = (x, y, z, hw, hh, e = 6) => ({ c: V3(x, y, z), a: V3(hw, 0, 0), b: V3(0, 0, hh), e });
    put(back, loftGeo([Bk(0, -0.248, 0.045, 0.2, 0.008, 8), Bk(0, -0.236, 0.045, 0.235, 0.02, 8), Bk(0, 0.226, 0.045, 0.232, 0.02, 8), Bk(0, 0.24, 0.045, 0.19, 0.008, 8)], 28, Math.PI / 2), m.shell);
    put(back, loftGeo([Bk(0, -0.216, 0, 0.17, 0.008), Bk(0, -0.2, -0.002, 0.19, 0.028), Bk(0, -0.1, -0.01, 0.195, 0.038), Bk(0, 0.06, -0.004, 0.19, 0.032), Bk(0, 0.19, 0, 0.182, 0.028), Bk(0, 0.21, 0, 0.15, 0.008)], 28, Math.PI / 2), m.pad);
    for (const sx of [-1, 1]) {
      put(back, loftGeo([Bk(sx * 0.205, -0.2, -0.01, 0.022, 0.014, 4), Bk(sx * 0.205, -0.185, -0.02, 0.034, 0.045, 4), Bk(sx * 0.205, 0.15, -0.02, 0.032, 0.042, 4), Bk(sx * 0.205, 0.172, -0.012, 0.022, 0.014, 4)], 28, Math.PI / 2), m.pad);
      strap(back, [[sx * 0.078, 0.2, -0.033], [sx * 0.082, 0.1, -0.041], [sx * 0.09, -0.02, -0.046], [sx * 0.1, -0.12, -0.05], [sx * 0.11, -0.2, -0.033]], 0.044, m.strap, [0, 0, -1]);
      strap(g, [[sx * 0.19, -0.559, 0.1], [sx * 0.12, -0.559, 0.0], [sx * 0.045, -0.559, -0.07]], 0.044, m.strap, [0, 1, 0]);
    }
    cyl(g, 0.03, 0.012, m.steel, 0, -0.556, -0.082, 'y', 24); // the buckle
    cyl(g, 0.013, 0.016, m.orange, 0, -0.552, -0.082, 'y', 16);
    const pb = -0.665, L = pb - fy, bel = [];
    for (let i = 0; i <= 16; i++) bel.push([0.05 + 0.006 * Math.cos((i / 16) * Math.PI * 8), L * (0.38 + (0.38 * i) / 16)]);
    lathe(g, [[0, 0], [0.12, 0], [0.122, 0.004], [0.118, 0.012], [0.07, 0.018], [0.05, 0.026], [0.05, L * 0.38], ...bel, [0.04, L * 0.8], [0.04, L - 0.012], [0.09, L - 0.01], [0.092, L - 0.004], [0.088, L], [0, L]], m.dark, 0, fy, 0.12, 'y', 28);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      bolt(g, 0.008, m.bolt, Math.cos(a) * 0.1, fy + 0.008, 0.12 + Math.sin(a) * 0.1, Y);
    }
    for (const sx of [-1, 1]) rb(g, 0.03, 0.018, 0.42, 0.006, m.steel, sx * 0.11, -0.663, 0.12);
    tube(g, [[0.2, -0.655, 0.06], [0.235, -0.662, 0.0], [0.245, -0.676, -0.06]], 0.007, m.steel, { n: 8 }); // the height lever
    lathe(g, [[0, 0], [0.011, 0], [0.014, 0.008], [0.014, 0.034], [0.011, 0.04], [0, 0.042]], m.orange, 0.245, -0.676, -0.058, '-z', 14);
    tube(g, [[-0.17, fy + 0.14, -0.32], [-0.08, fy + 0.135, -0.336], [0.08, fy + 0.135, -0.336], [0.17, fy + 0.14, -0.32]], 0.013, m.steel, { n: 10 }); // the footrest
    for (const sx of [-1, 1]) {
      rb(g, 0.09, 0.012, 0.045, 0.005, m.floor, sx * 0.07, fy + 0.152, -0.334);
      rb(g, 0.022, 0.14, 0.022, 0.007, m.frame, sx * 0.16, fy + 0.07, -0.32);
    }
    // The console at your right knee: the GUNLAYER glass (the mount from above, train and elevation: `drawMfd`) and
    // the toggles under the red flood, FIRE under its flip cover; the mount's plate under it.
    const px0 = 0.1, px1 = Math.min(W - 0.07, 0.75), pw = px1 - px0, py = sy - 0.1 * sc;
    const ip = grp(g, (px0 + px1) / 2, py, -F + 0.11);
    face(ip);
    const ph = 0.15 * sc;
    rb(ip, pw + 0.03, ph + 0.04, 0.07, 0.014, m.dark, 0, 0, -0.04);
    rb(ip, pw + 0.01, ph + 0.02, 0.006, 0.004, m.panel, 0, 0, -0.004);
    // the glass outboard, clear of your right hand and the repeater; the toggles inboard
    const mh = Math.min(ph - 0.012, (pw * 0.6) / 1.6), mw = mh * 1.6, mx = pw / 2 - mw / 2 - 0.012;
    this.display(ip, mw, mh, GL.mfd, mx, 0, 0.002, false);
    const sx0 = -pw / 2 + 0.008, sx1 = mx - mw / 2 - 0.022, sw = sx1 - sx0, lh = Math.min(ph - 0.006, sw * 0.5);
    quad(ip, sw, lh, m.stencil, R.panel, (sx0 + sx1) / 2, 0, 0.0006);
    for (let i = 0; i < 4; i++) {
      const x = sx0 + sw * (0.125 + i * 0.25), y = lh * 0.03;
      cyl(ip, 0.0055 * sc, 0.005, m.steel, x, y, 0.003, 'z', 12); // the nut
      lathe(ip, [[0, 0], [0.0028 * sc, 0], [0.002 * sc, 0.016 * sc], [0.0033 * sc, 0.019 * sc], [0, 0.0215 * sc]], m.steel, x, y, 0.005, 'y', 10).rotation.x = i === 3 ? Math.PI / 2 + 0.5 : Math.PI / 2 - 0.5;
      lathe(ip, [[0, 0], [0.0032, 0], [0.0032, 0.0012], [0.002, 0.0024], [0, 0.0028]], i < 3 ? m.ledGreen : m.ledAmber, x, lh / 2 - 0.006, 0.001, 'z', 8);
    }
    const fx = sx0 + sw * 0.875;
    rb(ip, 0.026 * sc, 0.032 * sc, 0.004, 0.0018, m.redPaint, fx, lh * 0.03 + 0.024 * sc, 0.016).rotation.x = -0.95; // FIRE's flip cover, up
    for (const s2 of [-1, 1]) rb(ip, 0.003, 0.03 * sc, 0.012, 0.0012, m.steel, fx + s2 * 0.015 * sc, lh * 0.03, 0.006); // its guard
    quad(g, Math.min(0.2, pw * 0.7), 0.05 * sc, m.stencil, R.plate, (px0 + px1) / 2 - pw * 0.15, py - ph - 0.06 * sc, -F + 0.003);
    rb(g, pw * 0.8, 0.02, 0.1, 0.006, m.frame, (px0 + px1) / 2, py - ph / 2 - 0.03, -F + 0.06); // its bracket off the armour
    ip.updateMatrix();
    this.mfdAt = V3(mx, 0, 0.06).applyMatrix4(ip.matrix);
    // The hand wheels, for laying her by hand: elevating under the panel (its axle toward you), training on the right
    // wall (its axle athwart).
    const wr = 0.07 * sc;
    const ew = grp(g, (px0 + px1) / 2 + pw * 0.22, py - ph / 2 - 0.13 * sc, -F + 0.2);
    rb(g, 0.032, 0.032, 0.17, 0.008, m.frame, ew.position.x, ew.position.y, -F + 0.095);
    cyl(g, 0.011, 0.03, m.steel, ew.position.x, ew.position.y, -F + 0.18, 'z', 12);
    this.elevWheel = handWheel(ew, wr, m);
    const tw = grp(g, W - 0.11 * sc, fy + 0.42 * sc + 0.05, -0.04);
    tw.rotation.y = -Math.PI / 2;
    rb(g, 0.1 * sc, 0.032, 0.032, 0.008, m.frame, W - 0.06 * sc, tw.position.y, tw.position.z);
    this.trainWheel = handWheel(tw, wr, m);
  }

  /** Ready-use rounds clamped upright: on the back wall either side of the hatch in a big cab, along the right wall
   *  aft in a small one; and a CO2 extinguisher in its bands on the left wall. */
  racks() {
    const m = mats(), g = this.fixed, { W, B, D, big } = this.D, sc = this.sc, lt = this.lt;
    const fy = -D, hw = big ? 0.36 : 0.3;
    const r = 0.04 * sc, L = 7.63 * r, base = fy + 0.04, top = base + L;
    const round = (x, z) => roundOf(g, r, 16).position.set(x, base, z);
    const clampAt = (x, y, z, rot) => put(g, new THREE.TorusGeometry(r * 1.06, 0.0035, 5, 12, Math.PI), m.steel, x, y, z).rotation.set(...rot);
    if (big) {
      const n = 7;
      for (const sx of [-1, 1]) {
        const x0 = hw + 0.12, x1 = W - 0.06, cx = (sx * (x0 + x1)) / 2, w = x1 - x0, z = B - 0.1;
        const xs = Array.from({ length: n }, (_, i) => sx * (x0 + ((i + 0.5) * w) / n));
        for (const x of xs) round(x, z);
        for (const y of [base - 0.012, base + L * 0.36]) {
          rb(g, w + 0.04, 0.026, 0.05, 0.008, m.frame, cx, y, z + 0.026);
          for (const x of xs) clampAt(x, y + 0.016, z, [Math.PI / 2, 0, 0]);
        }
        strap(g, [[cx - (w + 0.02) / 2, base + L * 0.6, z - r - 0.004], [cx, base + L * 0.6, z - r - 0.006], [cx + (w + 0.02) / 2, base + L * 0.6, z - r - 0.004]], 0.03, m.strap, [0, 0, -1]);
        rb(g, 0.03, 0.036, 0.008, 0.003, m.steel, cx, base + L * 0.6, z - r - 0.01);
        rb(g, Math.min(0.34, w * 0.62), 0.085, 0.006, 0.003, m.frame, cx, top + 0.08, B - lt - 0.003);
        quad(g, Math.min(0.32, w * 0.6), 0.075, m.stencil, R.ready, cx, top + 0.08, B - lt - 0.0065).rotation.y = Math.PI;
      }
    } else {
      const n = 6, z0 = 0.12, z1 = B - 0.12, x = W - 0.07;
      const zs = Array.from({ length: n }, (_, i) => z0 + ((i + 0.5) * (z1 - z0)) / n);
      for (const z of zs) round(x, z);
      for (const y of [base - 0.012, base + L * 0.36]) {
        rb(g, 0.05, 0.026, z1 - z0 + 0.04, 0.008, m.frame, x + 0.026, y, (z0 + z1) / 2);
        for (const z of zs) clampAt(x, y + 0.016, z, [Math.PI / 2, 0, -Math.PI / 2]);
      }
      strap(g, [[x - r - 0.004, base + L * 0.6, z0 - 0.01], [x - r - 0.006, base + L * 0.6, (z0 + z1) / 2], [x - r - 0.004, base + L * 0.6, z1 + 0.01]], 0.03, m.strap, [-1, 0, 0]);
      rb(g, 0.008, 0.036, 0.03, 0.003, m.steel, x - r - 0.01, base + L * 0.6, (z0 + z1) / 2);
      rb(g, 0.006, 0.07, 0.26, 0.003, m.frame, W - lt - 0.003, top + 0.07, (z0 + z1) / 2);
      quad(g, 0.24, 0.06, m.stencil, R.ready, W - lt - 0.0065, top + 0.07, (z0 + z1) / 2).rotation.y = -Math.PI / 2;
    }
    // The extinguisher, in its bands on the left wall aft: body, valve head and lever, hose and horn, its label.
    const er = 0.045 * sc, eh = 0.3 * sc, ex = -W + lt + er + 0.012, ez = big ? B - 0.5 : B - 0.3, eb = fy + 0.1 * sc;
    lathe(g, [[0, 0], [er * 0.9, 0], [er, 0.01 * sc], [er, eh * 0.85], [er * 0.82, eh * 0.95], [er * 0.4, eh], [er * 0.3, eh + 0.01 * sc], [0, eh + 0.01 * sc]], m.redPaint, ex, eb, ez, 'y', 20);
    rb(g, 0.03 * sc, 0.026 * sc, 0.024 * sc, 0.004 * sc, m.steel, ex, eb + eh + 0.022 * sc, ez);
    rb(g, 0.008 * sc, 0.006 * sc, 0.07 * sc, 0.002 * sc, m.steel, ex, eb + eh + 0.04 * sc, ez - 0.02 * sc).rotation.x = 0.25;
    tube(g, [[ex + 0.014 * sc, eb + eh + 0.02 * sc, ez + 0.012 * sc], [ex + er * 0.7, eb + eh * 0.85, ez + er + 0.008], [ex + er * 0.7, eb + eh * 0.35, ez + er + 0.012]], 0.0055 * sc, m.rubber, { n: 7 });
    lathe(g, [[0.006 * sc, 0], [0.008 * sc, 0], [0.018 * sc, 0.05 * sc], [0.016 * sc, 0.052 * sc]], m.rubber, ex + er * 0.7, eb + eh * 0.35, ez + er + 0.012, '-y', 14);
    for (const k of [0.3, 0.75]) put(g, new THREE.TorusGeometry(er + 0.003, 0.004, 6, 24), m.frame, ex, eb + eh * k, ez).rotation.x = Math.PI / 2;
    rb(g, 0.006, eh * 0.7, 0.05 * sc, 0.002, m.frame, -W + lt + 0.003, eb + eh * 0.52, ez);
    quad(g, 0.06 * sc, 0.03 * sc, m.stencil, R.ext, ex + er + 0.0015, eb + eh * 0.55, ez).rotation.y = Math.PI / 2;
  }

  /** The hatch in the floor behind the seat, its lid, and the hoist trunk under it. */
  hatch() {
    const m = mats(), g = this.fixed, { W, F, B, D, big } = this.D, lt = this.lt;
    const fy = -D, th = 0.06;
    const hw = (this.hw = big ? 0.36 : 0.3), hz1 = B - 0.14, hz0 = hz1 - (big ? 0.7 : 0.58), hzc = (this.hz = (hz0 + hz1) / 2);
    this.hzs = [hz0, hz1];
    // The deck of tread plate, round the hole; the coaming, striped.
    rb(g, 2 * W, th, hz0 + F, 0.008, m.floor, 0, fy - th / 2, (hz0 - F) / 2);
    rb(g, 2 * W, th, B - hz1, 0.008, m.floor, 0, fy - th / 2, (B + hz1) / 2);
    for (const sx of [-1, 1]) {
      rb(g, W - hw, th, hz1 - hz0, 0.008, m.floor, (sx * (W + hw)) / 2, fy - th / 2, hzc);
      rb(g, 0.04, 0.03, hz1 - hz0 + 0.08, 0.01, m.hazard, sx * (hw + 0.02), fy + 0.015, hzc);
    }
    rb(g, 2 * hw + 0.08, 0.03, 0.04, 0.01, m.hazard, 0, fy + 0.015, hz0 - 0.02);
    rb(g, 2 * hw + 0.08, 0.03, 0.04, 0.01, m.hazard, 0, fy + 0.015, hz1 + 0.02);
    rb(g, 2 * hw * 0.72, 0.075, 0.006, 0.003, m.frame, 0, fy + 0.11, B - lt - 0.003);
    quad(g, 2 * hw * 0.7, 0.07, m.stencil, R.hatch, 0, fy + 0.11, B - lt - 0.0065).rotation.y = Math.PI;
    // The collar under the deck plate the lid slides along (open forward, where the lid goes).
    const yT = (this.yT = fy - th - 0.06); // the trunk's top
    for (const sx of [-1, 1]) rb(g, 0.02, fy - th - yT, hz1 - hz0 + 0.04, 0.004, m.frame, sx * (hw + 0.01), (fy - th + yT) / 2, hzc);
    rb(g, 2 * hw + 0.04, fy - th - yT, 0.02, 0.004, m.frame, 0, (fy - th + yT) / 2, hz1 + 0.01);
    // The lid: an armoured plate of tread flush with the deck when shut, its ribs under it, a bail handle lying flat on
    // top. Opening, it drops into the collar and slides forward under the deck plate (`setLid`).
    const lid = (this.lid = grp(g, 0, fy - 0.025, hzc));
    const lw = 2 * hw - 0.01, ll = hz1 - hz0 - 0.01;
    rb(lid, lw, 0.05, ll, 0.008, m.floor, 0, 0, 0);
    for (const sx of [-1, 1]) rb(lid, 0.04, 0.035, ll - 0.04, 0.006, m.frame, sx * hw * 0.45, -0.042, 0);
    rb(lid, lw - 0.04, 0.035, 0.04, 0.006, m.frame, 0, -0.042, 0);
    tube(lid, [[-0.06, 0.029, ll * 0.3 - 0.022], [-0.06, 0.029, ll * 0.3], [0.06, 0.029, ll * 0.3], [0.06, 0.029, ll * 0.3 - 0.022]], 0.0055, m.steel, { n: 8 });
    for (const sz of [-1, 1]) rb(lid, lw - 0.01, 0.004, 0.03, 0.0015, m.hazard, 0, 0.026, sz * (ll / 2 - 0.02));
    for (const sx of [-1, 1]) boltRow(lid, 0.008, m.bolt, [sx * (lw / 2 - 0.03), 0.025, -ll / 2 + 0.06], [sx * (lw / 2 - 0.03), 0.025, ll / 2 - 0.06], 5, Y);
    live(lid);
    this.lidHome = lid.position.clone();
    this.lidSlide = hz1 - hz0 + 0.005;
    this.lidDrop = th + 0.005;
    // The trunk: a square shaft down from under the collar, open at the top, rungs up its after side, a work lamp. Its
    // own materials: while your eye is in it they are drawn over everything (`setTrunk`).
    const TL = (this.trunkL = 3.2);
    const tr = (this.trunk = grp(g));
    tr.userData.noLight = true;
    const wall = m.trunk.clone(), none = new THREE.MeshBasicMaterial({ visible: false });
    add(tr, new THREE.Mesh(new THREE.BoxGeometry(2 * hw, TL, hz1 - hz0, 2, 16, 2), [wall, wall, none, wall, wall, wall]), 0, yT - TL / 2, hzc);
    const rungs = grp(tr);
    // Its frames (drawn first: the rungs go over them, and nothing in here is depth tested while you climb).
    for (let y = yT - 0.5; y > yT - TL + 0.2; y -= 0.8) {
      for (const sx of [-1, 1]) rb(rungs, 0.03, 0.05, hz1 - hz0, 0.006, m.frame, sx * (hw - 0.015), y, hzc, 1);
      rb(rungs, 2 * hw, 0.05, 0.03, 0.006, m.frame, 0, y, hz0 + 0.015, 1);
    }
    for (let i = 0; i < 10; i++) cyl(rungs, 0.0125, 0.34, m.steel, 0, yT - 0.12 - i * 0.3, hz1 - 0.05, 'x', 10);
    for (const sx of [-1, 1]) cyl(rungs, 0.011, TL - 0.1, m.steel, sx * 0.18, yT - TL / 2, hz1 - 0.04, 'y', 10);
    live(rungs);
    const lampMat = m.amber.clone();
    lampMat.transparent = true;
    bx(tr, 0.1, 0.05, 0.02, lampMat, 0, yT - 1.0, hz0 + 0.012);
    tr.userData.live = true;
    this.trunkMats = [wall, null, lampMat]; // (the walls' and rungs' are made when it is lit)
    this.trunkLight = {
      floor: yT - TL, roof: yT, ambient: [0.22, 0.22, 0.24], day: [0, 0, 0], dayDir: new THREE.Vector3(0, 1, 0),
      top: { y: yT, fall: 0.7, c: [0.9, 0.85, 0.8] },
      lamps: [{ p: new THREE.Vector3(0, yT - 1.0, hz0 + 0.05), c: [1.0, 0.62, 0.28], k: 1.6, r: 0.55 }]
    };
  }

  buildYoke() {
    const m = mats(), y = this.yoke;
    // The sight head over your line of sight: its housing and front shroud, the periscope tube up through the roof, the
    // twin eyepieces in their flared rubber cups (you lean into them to look through the optics: Z), the brow pad, the
    // magnification and graticule knobs.
    rb(y, 0.2, 0.085, 0.16, 0.02, m.dark, 0, 0.165, -0.47);
    rb(y, 0.22, 0.1, 0.03, 0.014, m.frame, 0, 0.17, -0.56);
    rb(y, 0.16, 0.02, 0.12, 0.008, m.frame, 0, 0.215, -0.47);
    lathe(y, [[0.034, 0], [0.036, 0.004], [0.036, 0.356], [0.034, 0.36]], m.frame, 0, 0.21, -0.5, 'y', 22);
    for (const yy of [0.215, 0.41]) lathe(y, [[0.036, 0], [0.046, 0], [0.048, 0.004], [0.048, 0.016], [0.046, 0.02], [0.036, 0.02]], m.steel, 0, yy, -0.5, 'y', 22);
    for (const sx of [-1, 1]) {
      cyl(y, 0.022, 0.06, m.dark, sx * 0.034, 0.122, -0.41, 'z', 18);
      lathe(y, [[0.019, 0], [0.023, 0], [0.025, 0.008], [0.03, 0.02], [0.031, 0.026], [0.029, 0.029], [0.024, 0.024], [0.019, 0.012]], m.rubber, sx * 0.034, 0.122, -0.39, 'z', 22);
      lathe(y, [[0, 0], [0.0175, 0], [0.0175, 0.0015], [0, 0.004]], m.lens, sx * 0.034, 0.122, -0.372, 'z', 18);
      lathe(y, [[0, 0], [0.017, 0], [0.019, 0.003], [0.019, 0.022], [0.017, 0.026], [0, 0.027]], m.knurl, sx * 0.1, 0.17, -0.47, sx > 0 ? 'x' : '-x', 20);
    }
    put(y, loftGeo([{ c: V3(-0.079, 0.168, -0.39), a: V3(0, 0.006, 0), b: V3(0, 0, 0.008), e: 4 }, { c: V3(-0.07, 0.168, -0.39), a: V3(0, 0.014, 0), b: V3(0, 0, 0.02), e: 4 }, { c: V3(0.07, 0.168, -0.39), a: V3(0, 0.014, 0), b: V3(0, 0, 0.02), e: 4 }, { c: V3(0.079, 0.168, -0.39), a: V3(0, 0.006, 0), b: V3(0, 0, 0.008), e: 4 }], 20), m.pad);
    // The frame of the combiner glass you look through.
    sweep(y, [[-0.085, 0.125, -0.5], [-0.085, -0.035, -0.5], [-0.079, -0.056, -0.5], [-0.06, -0.06, -0.5], [0.06, -0.06, -0.5], [0.079, -0.056, -0.5], [0.085, -0.035, -0.5], [0.085, 0.125, -0.5]], rrect(0.012, 0.014, 0.004), m.frame, { nrm: [0, 0, 1] });
    put(y, new THREE.PlaneGeometry(0.158, 0.172), m.glass, 0, 0.034, -0.5);
    // The spade grips on their bar: moulded, ridged for your fingers, a cap with the firing button under the right
    // thumb and the safety under the left, a trigger bar in front of each.
    rb(y, 0.05, 0.3, 0.05, 0.016, m.dark, 0, -0.4, -0.41);
    tube(y, [[-0.105, -0.252, -0.405], [-0.06, -0.246, -0.43], [0, -0.244, -0.438], [0.06, -0.246, -0.43], [0.105, -0.252, -0.405]], 0.013, m.frame, { n: 10 });
    rb(y, 0.06, 0.042, 0.052, 0.014, m.dark, 0, -0.248, -0.432);
    // Where your hands take them (arms.mjs): each grip's middle and its axis, in the yoke's frame, left then right.
    this.grips = [];
    for (const sx of [-1, 1]) {
      const gp = grp(y, sx * 0.105, -0.19, -0.42);
      gp.rotation.x = -0.25;
      const prof = [[0, -0.062], [0.016, -0.062], [0.02, -0.056]];
      for (let i = 0; i <= 14; i++) {
        const k = i / 14;
        prof.push([0.0195 + 0.0028 * Math.sin(k * Math.PI * 4 - Math.PI / 2) * (k < 0.8 ? 1 : 0) + 0.002 * k, -0.05 + k * 0.1]);
      }
      prof.push([0.022, 0.054], [0.02, 0.06]);
      lathe(gp, prof, m.rubber, 0, 0, 0, 'y', 20);
      lathe(gp, [[0.02, 0], [0.023, 0.002], [0.023, 0.01], [0.018, 0.018], [0, 0.021]], m.dark, 0, 0.058, 0, 'y', 20);
      lathe(gp, [[0, 0], [0.008, 0], [0.008, 0.003], [0.005, 0.006], [0, 0.007]], sx > 0 ? m.btnRed : m.btnAmber, 0, 0.076, -0.004, 'y', 12);
      rb(gp, 0.012, 0.034, 0.012, 0.005, m.steel, 0, 0.022, -0.026);
      this.grips.push({ p: gp.position.clone(), axis: new THREE.Vector3(0, 1, 0).applyEuler(gp.rotation), r: 0.02 });
      cyl(y, 0.024, 0.014, m.frame, sx * 0.105, -0.25, -0.405, 'y', 18);
    }
    // The fire control repeater, on an arm to your right.
    this.display(y, 0.135, 0.085, GL.repeater, 0.215, -0.2, -0.5, true);
    tube(y, [[0.02, -0.258, -0.43], [0.1, -0.262, -0.452], [0.175, -0.25, -0.488]], 0.0095, m.frame, { n: 8 });
  }

  // --- showing ---------------------------------------------------------------------------------------------------------

  /** In the cab (`on`), and whether you see it (`seen`: not when you are looking through the sight's optics). */
  show(on, seen = on) {
    if (this.on !== on) {
      this.on = on;
      if (!on) this.setTrunk(false), this.setLid(0);
      for (const o of this.fittings) o.visible = !on;
    }
    this.fixed.visible = on && seen;
    this.yoke.visible = on && seen;
  }

  /** The hatch's lid `k` open (0 shut, 1 open): it drops into its collar, then slides forward under the deck. */
  setLid(k) {
    if (Math.abs(k - this.lidAt) < 1e-4) return;
    this.lidAt = k;
    this.lid.position.copy(this.lidHome);
    this.lid.position.y -= this.lidDrop * smooth(k / 0.3);
    this.lid.position.z -= this.lidSlide * smooth((k - 0.25) / 0.75);
    this.trunk.visible = k > 0.001 || this.inTrunk; // shut, it hides the trunk: nothing to draw
  }

  /** Your eye is in the trunk (`on`): its walls are drawn last, over everything, and the gunhouse's meshes and whatever
   *  else of the ship the trunk runs down through (`inTheWay`) are hidden: from in here you see the shaft and, up
   *  through the hatch, the cab. */
  setTrunk(on) {
    if (this.inTrunk === on) return;
    this.inTrunk = on;
    if (on) for (const o of (this.hidden = this.inTheWay())) o.visible = false;
    else for (const o of this.hidden ?? []) o.visible = true;
    if (!on) this.hidden = null;
    // No depth test, and drawn after everything, the stars and sparks too (they are in the transparent list, which is
    // drawn after the opaque one whatever its order: so are the trunk's materials, at opacity 1).
    for (const mt of this.trunkMats) mt.depthTest = !on;
    this.trunk.traverse((o) => o.isMesh && (o.renderOrder = on ? (Array.isArray(o.material) ? 1000 : 1001) : 0));
    for (const o of this.houseMeshes) o.visible = !on && !(this.on && this.fittings.includes(o));
    if (on) this.trunk.visible = true;
  }

  /** The ship's meshes (not the cab's) whose boxes reach into the trunk: on a small ship her hull and its fittings,
   *  which the trunk runs down through, and any in the gunhouse. */
  inTheWay() {
    let root = this.t.house;
    while (root.parent && !root.parent.isScene) root = root.parent;
    root.updateMatrixWorld(true);
    const walls = this.trunk.children.find((o) => Array.isArray(o.material));
    const T0 = new THREE.Box3().setFromObject(walls), b = new THREE.Box3(), out = [];
    root.traverseVisible((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      for (let q = o; q; q = q.parent) if (q === this.fixed) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).intersectsBox(T0)) out.push(o);
    });
    return out;
  }

  /** The camera `p` of the way in (0 the foot of the trunk, 1 seated), given the seat's own pose (`seatP`, `seatQ`:
   *  world). Up the rungs looking up the shaft, head through the hatch (its lid sliding clear first), over the seat's
   *  back and down into it, the lid shutting behind you. Called every frame in the gun seat; at 1 it only shuts up. */
  pose(p, camera, seatP, seatQ) {
    this.setLid(lidK(p));
    if (p >= 1) return void this.setTrunk(false);
    const { D } = this.D, hz = this.hz;
    const a = clamp(p / 0.56, 0, 1), b = smooth((p - 0.56) / 0.24), c = smooth((p - 0.8) / 0.2);
    // The climb: hand over hand, a rung at a time.
    const climb = a - 0.035 * Math.sin(a * Math.PI * 2 * 5) * (1 - a);
    _v.set(0.05 * Math.sin(a * Math.PI * 5) * (1 - a), lerp(-D - 2.5, -0.12, climb), hz);
    _v.lerp(_w.set(0, 0.1, 0.42), b).lerp(_w.set(0, 0, 0), c);
    this.setTrunk(_v.y < this.yT + 0.02);
    this.fixed.localToWorld(_v);
    camera.position.copy(_v);
    // Looking up the shaft, then level as your head comes through, then onto the sight.
    this.fixed.getWorldQuaternion(_q);
    _q.multiply(_q2.setFromEuler(_e.set(lerp(1.05, 0.0, smooth((a - 0.45) / 0.55)) - 0.25 * b * (1 - c), 0, 0)));
    camera.quaternion.copy(_q).slerp(seatQ, smooth((p - 0.62) / 0.38));
  }

  // --- each frame ------------------------------------------------------------------------------------------------------

  /** `guns` the ship's `Weapons`; `seatP`, `seatQ` where the sight is (world). */
  frame(dt, guns, seatP, seatQ) {
    const t = this.t, G = guns.W.gun, m = mats();
    this.yoke.position.copy(seatP);
    this.yoke.quaternion.copy(seatQ);
    this.shadeFrame();
    // The gun follows the turret's own run-back (weapons/turrets.mjs): back in a twentieth of a second, out over one,
    // the block dropping while it is back.
    const rt = t.recoilT ?? 9;
    const run = rt < 0.05 ? rt / 0.05 : Math.exp(-(rt - 0.05) * 3.2) * (1 + (rt - 0.05) * 3.2);
    for (const r of this.recoils) {
      r.rec.position.z = this.rl * run;
      r.block.position.y = r.by - 0.07 * this.sc * clamp(run * 1.8, 0, 1);
    }
    if (t.ready < (this.lastReady ?? t.ready)) (this.shots += this.lastReady - t.ready), (this.ramT = 0); // a round went
    this.lastReady = t.ready;
    this.ramT += dt;
    // The round on the tray: rammed as you fire, the next one up out of the hoist as the barrel comes ready.
    const cool = Math.max(0, t.cool[t.barrel]);
    const up = 1 - clamp(cool / (G.reload * 0.7), 0, 1);
    const sh = this.shell;
    if (this.ramT < 0.14) {
      sh.visible = true;
      sh.position.copy(this.shellAt).z = lerp(this.shellAt.z, this.ramTo, this.ramT / 0.14);
    } else {
      sh.visible = t.ready > 0 && up > 0.02;
      sh.position.copy(this.shellAt).y -= this.shellDrop * (1 - smooth(up));
    }
    this.lamp.material = t.out || t.ready <= 0 ? m.red : cool > 0 ? m.amber : m.green;
    const want = this.shots * (Math.PI / 3);
    this.drum.rotation.y += (want - this.drum.rotation.y) * Math.min(1, dt * 9);
    this.drumShells.forEach((o, i) => (o.visible = i < t.ready));
    // The hand wheels follow the mount.
    this.trainWheel.rotation.z = t.train * 8;
    this.elevWheel.rotation.z = t.elev * 14;
    if ((this.drawT -= dt) <= 0) {
      this.drawT = 0.15;
      this.drawGlass(guns);
    }
  }

  /** Every glass display, into its region of the cab's canvas. */
  drawGlass(guns) {
    const { x: g, tex } = this.glass;
    const region = (r, draw) => {
      g.save();
      g.translate(r[0], r[1]);
      g.beginPath();
      g.rect(0, 0, r[2], r[3]);
      g.clip();
      draw(g, r[2], r[3]);
      // the glass's own sheen, and its edge
      const s = g.createLinearGradient(0, 0, r[2] * 0.7, r[3]);
      s.addColorStop(0, 'rgba(255,255,255,0.07)');
      s.addColorStop(0.45, 'rgba(255,255,255,0.015)');
      s.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = s;
      g.fillRect(0, 0, r[2], r[3]);
      g.restore();
    };
    region(GL.mfd, (x, w, h) => this.drawMfd(x, w, h, guns));
    region(GL.counter, (x, w, h) => this.drawCounter(x, w, h, guns));
    region(GL.repeater, (x, w, h) => this.drawRepeater(x, w, h, guns));
    tex.needsUpdate = true;
  }

  /** The GUNLAYER glass: the mount from above (the ship bow up, the firing cutout red, the guns' line and the sight's),
   *  the train and elevation, the elevation's scale between its stops, the ready rounds. */
  drawMfd(x, w, h, guns) {
    const t = this.t, G = guns.W.gun, DEG = Math.PI / 180;
    const cyan = '#5fe3ff', pale = '#bfeaf2', green = '#6dffb0', amber = '#ffc24a', red = '#ff5a4a', dim = 'rgba(95,227,255,0.35)';
    x.fillStyle = '#02080b';
    x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(70,160,180,0.06)';
    x.lineWidth = 1;
    x.beginPath();
    for (let i = 32; i < w; i += 32) x.moveTo(i, 0), x.lineTo(i, h);
    for (let i = 32; i < h; i += 32) x.moveTo(0, i), x.lineTo(w, i);
    x.stroke();
    x.textBaseline = 'middle';
    x.font = `600 17px ${MONO}`;
    x.textAlign = 'left';
    x.fillStyle = pale;
    x.fillText(`GUNLAYER · ${t.name.toUpperCase()}`, 14, 18);
    const rate = t.rate ?? 1;
    x.textAlign = 'right';
    x.fillStyle = t.out ? red : rate <= 0 ? red : rate < 1 ? amber : green;
    x.fillText(t.out ? 'OUT OF ACTION' : rate <= 0 ? 'JAMMED' : rate < 1 ? `SLOW ${Math.round(rate * 100)}%` : 'IN ACTION', w - 14, 18);
    x.fillStyle = 'rgba(95,227,255,0.28)';
    x.fillRect(10, 34, w - 20, 1.5);
    // The rose.
    const cx = 150, cy = 182, r = 112, flip = t.s, ang = (a) => -a * flip - Math.PI / 2;
    x.strokeStyle = dim;
    x.lineWidth = 1.5;
    x.beginPath();
    x.arc(cx, cy, r, 0, Math.PI * 2);
    x.stroke();
    for (let d = 0; d < 360; d += 10) {
      const a = d * DEG - Math.PI / 2, big = d % 30 === 0;
      x.strokeStyle = big ? 'rgba(160,235,255,0.75)' : dim;
      x.lineWidth = big ? 2 : 1;
      x.beginPath();
      x.moveTo(cx + Math.cos(a) * (r - (big ? 12 : 6)), cy + Math.sin(a) * (r - (big ? 12 : 6)));
      x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      x.stroke();
    }
    x.font = `600 13px ${MONO}`;
    x.textAlign = 'center';
    x.fillStyle = pale;
    x.fillText('BOW', cx, cy - r - 12);
    x.fillText(flip > 0 ? 'S' : 'P', cx + r + 14, cy);
    x.fillText(flip > 0 ? 'P' : 'S', cx - r - 14, cy);
    const A = t.arcs;
    if (A?.blocked) {
      x.strokeStyle = 'rgba(255,90,74,0.85)';
      x.lineWidth = 7;
      for (let i = 0; i < 72; i++) {
        if (!A.blocked[i]) continue;
        const a0 = ang((i - 0.5) * 5 * DEG), a1 = ang((i + 0.5) * 5 * DEG);
        x.beginPath();
        x.arc(cx, cy, r - 4, Math.min(a0, a1), Math.max(a0, a1));
        x.stroke();
      }
    }
    x.fillStyle = 'rgba(160,235,255,0.22)';
    x.strokeStyle = 'rgba(160,235,255,0.6)';
    x.lineWidth = 1.5;
    x.beginPath();
    x.moveTo(cx, cy - 46), x.lineTo(cx + 12, cy - 20), x.lineTo(cx + 12, cy + 40), x.lineTo(cx - 12, cy + 40), x.lineTo(cx - 12, cy - 20), x.closePath();
    x.fill();
    x.stroke();
    const ray = (a, r0, r1, col, wd, dash = []) => {
      const q = ang(a);
      x.setLineDash(dash);
      x.strokeStyle = col;
      x.lineWidth = wd;
      x.beginPath();
      x.moveTo(cx + Math.cos(q) * r0, cy + Math.sin(q) * r0), x.lineTo(cx + Math.cos(q) * r1, cy + Math.sin(q) * r1);
      x.stroke();
      x.setLineDash([]);
    };
    ray(t.wantTrain ?? t.train, 14, r - 2, 'rgba(230,245,255,0.85)', 1.5, [6, 5]);
    ray(t.train, 0, r + 6, t.fouled ? red : t.out ? red : cyan, 4);
    // The numbers.
    const deg = (a) => Math.round(((a / DEG) % 360 + 360) % 360) % 360;
    x.textAlign = 'left';
    x.font = `600 15px ${MONO}`;
    x.fillStyle = dim;
    x.fillText('TRAIN', 296, 66);
    x.fillText('ELEV', 296, 148);
    x.font = `700 46px ${MONO}`;
    x.fillStyle = t.fouled ? red : cyan;
    x.fillText(`${String(deg(-t.train * t.s)).padStart(3, '0')}°`, 292, 104);
    const el = Math.round(t.elev / DEG);
    x.fillStyle = cyan;
    x.fillText(`${el >= 0 ? '+' : '-'}${String(Math.abs(el)).padStart(2, '0')}°`, 292, 186);
    x.font = `600 15px ${MONO}`;
    x.fillStyle = t.fouled ? red : t.slewing ? amber : green;
    x.fillText(t.fouled ? 'CUTOUT' : t.slewing ? 'TRAINING' : 'ON', 296, 220);
    x.fillStyle = t.ready <= 0 ? red : pale;
    x.fillText(`RDY ${t.ready}/${G.rack}  MAG ${t.stock}`, 296, h - 22);
    // The elevation scale between its stops.
    const [e0, e1] = G.elevation, ex = w - 40, ey0 = 56, ey1 = h - 52, ye = (e) => ey1 - ((e - e0) / (e1 - e0)) * (ey1 - ey0);
    x.strokeStyle = dim;
    x.lineWidth = 1.5;
    x.beginPath();
    x.moveTo(ex, ey0), x.lineTo(ex, ey1);
    for (let e = Math.ceil(e0 / 10) * 10; e <= e1; e += 10) x.moveTo(ex - (e % 30 ? 6 : 12), ye(e)), x.lineTo(ex, ye(e));
    x.moveTo(ex - 16, ey0), x.lineTo(ex + 6, ey0), x.moveTo(ex - 16, ey1), x.lineTo(ex + 6, ey1);
    x.stroke();
    x.font = `500 11px ${MONO}`;
    x.fillStyle = dim;
    x.textAlign = 'right';
    for (let e = Math.ceil(e0 / 30) * 30; e <= e1; e += 30) x.fillText(String(e), ex - 16, ye(e));
    const pin = (e, col, wd) => {
      const yy = ye(clamp(e, e0, e1));
      x.fillStyle = col;
      x.beginPath();
      x.moveTo(ex + 3, yy), x.lineTo(ex + 3 + wd, yy - 7), x.lineTo(ex + 3 + wd, yy + 7), x.closePath();
      x.fill();
    };
    pin((t.wantElev ?? t.elev) / DEG, 'rgba(230,245,255,0.8)', 10);
    pin(t.elev / DEG, cyan, 16);
  }

  /** The breech display: the ready rounds, the magazine, the hoist, each barrel's reload. */
  drawCounter(x, w, h, guns) {
    const t = this.t, G = guns.W.gun;
    x.fillStyle = '#03090a';
    x.fillRect(0, 0, w, h);
    const bad = t.hoist.startsWith('stopped') || t.out;
    x.textBaseline = 'middle';
    x.textAlign = 'left';
    x.fillStyle = t.ready <= 0 ? '#ff5a4a' : '#ffc24a';
    x.font = `700 120px ${MONO}`;
    x.fillText(String(t.ready).padStart(2, '0'), 18, 86);
    x.font = `600 30px ${MONO}`;
    x.fillStyle = '#8fd8b0';
    x.fillText(`/${G.rack} READY`, 196, 54);
    x.fillText(`MAG ${t.stock}`, 196, 104);
    x.fillStyle = bad ? '#ff5a4a' : t.hoist === 'running' ? '#7dffb0' : '#8fd8b0';
    x.font = `600 26px ${MONO}`;
    x.fillText(`HOIST ${(t.hoist.split(':')[0] || '').toUpperCase()}`, 22, 168);
    const reload = Math.max(G.reload, G.crewReload ?? G.reload);
    for (let i = 0; i < 2; i++) {
      const c = Math.max(0, t.cool[i] ?? 0), k = 1 - clamp(c / reload, 0, 1), y0 = 200 + i * 26, x0 = 112, bw = w - x0 - 22;
      x.font = `600 18px ${MONO}`;
      x.fillStyle = '#6fa888';
      x.fillText(`BRL ${'AB'[i]}`, 22, y0 + 8);
      x.fillStyle = 'rgba(120,220,160,0.15)';
      x.fillRect(x0, y0, bw, 16);
      x.fillStyle = c > 0 ? '#ffc24a' : t.ready > 0 ? '#7dffb0' : '#ff5a4a';
      x.fillRect(x0, y0, bw * k, 16);
    }
  }

  /** The fire control repeater: the weapons state, the designated target and its numbers. */
  drawRepeater(x, w, h, guns) {
    const I = guns.gunner;
    x.fillStyle = '#050b10';
    x.fillRect(0, 0, w, h);
    if (!I) return;
    const col = { hold: '#ff5a4a', tight: '#ffc24a', free: '#7dffb0' }[I.state];
    x.textBaseline = 'middle';
    x.fillStyle = col;
    x.fillRect(0, 0, w, 84);
    x.fillStyle = '#04080a';
    x.font = `700 50px ${MONO}`;
    x.textAlign = 'center';
    x.fillText(I.stateName, w / 2, 45);
    x.textAlign = 'left';
    x.font = `500 34px ${MONO}`;
    x.fillStyle = I.target ? '#e8f4ff' : '#6c7c88';
    x.fillText(I.target ? `TGT ${I.target}` : 'NO TARGET', 18, 126);
    if (I.target) {
      x.fillStyle = '#8fc4ff';
      x.fillText(`RNG ${I.rangeText}`, 18, 174);
      x.fillText(`CLS ${I.closing >= 0 ? '+' : '-'}${Math.abs(Math.round(I.closing))} m/s`, 18, 220);
      x.fillText(`BRG ${String(I.bearing).padStart(3, '0')}  EL ${I.elevation >= 0 ? '+' : '-'}${Math.abs(I.elevation)}`, 18, 266);
    }
  }
}
