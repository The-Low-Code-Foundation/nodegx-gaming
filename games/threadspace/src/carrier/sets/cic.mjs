// The combat information centre, built as a set (sets.mjs `SETS`).

import * as THREE from 'three';
import { box, at, glow } from '../../util.mjs';
import { P, G, couch, desk, place } from './parts.mjs';
import { poster, wallScreen } from './paper.mjs';
import { gimbal } from '../floating.mjs';
import { bake } from '../../decor.mjs';

export function cic(C, I, c, hooks = {}) {
  const [x1, x2] = c.x, [z1, z2] = c.z, y = I.floorY;
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  // The plot: a dark table with a lit chart in its top, and the picture standing over it (setsFrame turns it).
  const tx = cx + 0.6, tw = 2.6, td = 5.4;
  const plot = G(at(box(tw, 0.86, td, P.dark), 0, 0.43, 0), at(box(tw + 0.16, 0.06, td + 0.16, P.black), 0, 0.89, 0));
  // Weightless, the plotters stand round it, feet under a rail at its foot on every side.
  plot.userData.foot = [{ x: 0, z: td / 2 + 0.3, w: tw - 0.3 }, { x: 0, z: -td / 2 - 0.3, w: tw - 0.3 }, { x: tw / 2 + 0.3, z: 0, w: td - 0.4, along: 'z' }, { x: -tw / 2 - 0.3, z: 0, w: td - 0.4, along: 'z' }];
  place(I, plot, tx, cz);
  const chart = C.atlas.plane(tw - 0.2, td - 0.2, (g, pw, ph) => {
    g.fillStyle = '#031018';
    g.fillRect(0, 0, pw, ph);
    g.strokeStyle = 'rgba(80,170,255,0.35)';
    g.lineWidth = 1;
    for (let x = 0; x < pw; x += pw / 10) (g.beginPath(), g.moveTo(x, 0), g.lineTo(x, ph), g.stroke());
    for (let yy = 0; yy < ph; yy += pw / 10) (g.beginPath(), g.moveTo(0, yy), g.lineTo(pw, yy), g.stroke());
    g.strokeStyle = 'rgba(120,200,255,0.8)';
    g.lineWidth = 2;
    for (const k of [0.15, 0.3, 0.45]) (g.beginPath(), g.arc(pw / 2, ph / 2, pw * k, 0, Math.PI * 2), g.stroke());
    g.fillStyle = '#ff6a50';
    for (const [u, v] of [[0.2, 0.15], [0.8, 0.3], [0.7, 0.8]]) g.fillRect(u * pw - 4, v * ph - 4, 8, 8);
    g.fillStyle = '#39d27a';
    g.fillRect(pw / 2 - 5, ph / 2 - 10, 10, 20);
  }, 90);
  I.group.add(at(chart, tx, y + 0.925, cz, -Math.PI / 2, 0, 0));
  // Over it, the live plot (`livePlot`): what the CIC is tracking, drawn while somebody is in the room to see it.
  const plotCv = document.createElement('canvas');
  plotCv.width = 480;
  plotCv.height = 1040;
  const tex = new THREE.CanvasTexture(plotCv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const live = new THREE.Mesh(new THREE.PlaneGeometry(tw - 0.2, td - 0.2), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  live.name = 'cic-plot';
  I.group.add(at(live, tx, y + 0.93, cz, -Math.PI / 2, 0, 0));
  livePlot(plotCv, null);
  tex.needsUpdate = true;
  let plotT = 0;
  (C.anim ??= []).push((dt) => {
    if ((plotT -= dt) > 0) return;
    plotT = 0.25;
    const G = hooks.game?.();
    if (!G || G.walk?.roomNow?.() !== c.id) return;
    livePlot(plotCv, G);
    tex.needsUpdate = true;
  });
  const holo = new THREE.Group();
  holo.userData.live = true;
  const lm = new THREE.LineBasicMaterial({ color: '#4fb8ff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  holo.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.9, 1)), lm));
  const ring = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.TorusGeometry(1.1, 0.002, 2, 48)), lm);
  ring.rotation.x = Math.PI / 2;
  holo.add(ring);
  const dot = (color, x, yy, z, s = 0.06) => holo.add(at(new THREE.Mesh(new THREE.OctahedronGeometry(s), glow(color)), x, yy, z));
  dot('#39d27a', 0, 0, 0, 0.09);
  dot('#ff6a50', 0.7, 0.3, -0.4);
  dot('#ff6a50', -0.5, -0.2, 0.6);
  dot('#ffb347', 0.2, 0.6, 0.5, 0.05);
  holo.position.set(tx, y + 1.85, cz);
  I.group.add(holo);
  (C.anim ??= []).push((dt) => (holo.rotation.y += dt * 0.15));
  // Consoles round the walls with couches, clear of the doors and the plotter's place.
  place(I, desk(2.0, '#58b0ff', ['radar', 'target']), x1 + 0.5, z1 + 2.2, { ry: Math.PI / 2 });
  gimbal(C, place(I, couch(P.pad, { low: true }), x1 + 1.45, z1 + 2.2, { ry: Math.PI / 2 }), bake); // they swing to face the bow for a burn
  place(I, desk(2.0, '#58b0ff', ['nav', 'status']), x1 + 0.5, z2 - 2.2, { ry: Math.PI / 2 });
  gimbal(C, place(I, couch(P.pad, { low: true }), x1 + 1.45, z2 - 2.2, { ry: Math.PI / 2 }), bake);
  place(I, desk(1.8, '#ff6a50', ['target', 'status']), x2 - 0.5, z1 + 2.6, { ry: -Math.PI / 2 });
  place(I, desk(1.8, '#ffb347', ['status', 'radar']), x2 - 0.5, z2 - 2.0, { ry: -Math.PI / 2 });
  // The forward bulkhead: the tactical picture, beside the door.
  wallScreen(I, 'radar', x1 + 1.9, 1.9, z1 + 0.14, 0, '#58b0ff', 2.6, 1.4);
  I.group.add(at(box(2.8, 1.6, 0.06, P.black), x1 + 1.9, y + 1.9, z1 + 0.11));
  for (const z of [cz - 2.5, cz + 2.5]) wallScreen(I, 'map', x1 + 0.15, 2.2, z, Math.PI / 2, '#58b0ff', 1.6, 0.6);
  poster(C, I, 'loose', 0.8, 0.5, x2 - 0.12, 1.7, cz - 1.6, -Math.PI / 2);
}

// --- the live plot ---------------------------------------------------------------------------------------------------

const km = (m) => (m >= 10000 ? `${Math.round(m / 1000)} km` : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();

/** The CIC's plot table (contacts.mjs): her from above, bow up the table, range rings to fit the track, the track's
 *  trail and where it is going, weapons range, and the track's numbers along the foot of the table. With nothing to
 *  track, the rings and NO CONTACTS. */
function livePlot(cv, G) {
  const g = cv.getContext('2d'), w = cv.width, h = cv.height;
  g.fillStyle = '#031018';
  g.fillRect(0, 0, w, h);
  const T = G?.contacts?.track, R = T?.R, C = G?.C;
  const cx = w / 2, cy = 400, R0 = 210;
  const weapons = G?.guns?.W?.raider?.approach?.weapons ?? 9000;
  const scale = T ? [20000, 50000, 100000, 200000, 300000].find((s) => s >= T.range * 1.08) ?? T.range * 1.1 : 20000;
  const k = R0 / scale;
  g.strokeStyle = 'rgba(80,170,255,0.22)';
  g.lineWidth = 2;
  for (let x = 0; x <= w; x += w / 8) (g.beginPath(), g.moveTo(x, 0), g.lineTo(x, 800), g.stroke());
  for (let yy = 0; yy <= 800; yy += w / 8) (g.beginPath(), g.moveTo(0, yy), g.lineTo(w, yy), g.stroke());
  g.strokeStyle = 'rgba(120,200,255,0.85)';
  g.fillStyle = 'rgba(150,215,255,0.95)';
  g.lineWidth = 4;
  g.font = '700 26px ui-monospace, Menlo, monospace';
  g.textAlign = 'left';
  for (const f of [1 / 3, 2 / 3, 1]) {
    g.beginPath();
    g.arc(cx, cy, R0 * f, 0, Math.PI * 2);
    g.stroke();
    g.fillText(km(scale * f), cx + 8, cy - R0 * f + 28);
  }
  // Weapons range.
  if (weapons * k > 6) {
    g.strokeStyle = 'rgba(255,90,70,0.95)';
    g.lineWidth = 4;
    g.setLineDash([12, 8]);
    g.beginPath();
    g.arc(cx, cy, weapons * k, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
  }
  // Her, bow up.
  g.fillStyle = '#39d27a';
  g.beginPath();
  g.moveTo(cx, cy - 22);
  g.lineTo(cx - 13, cy + 16);
  g.lineTo(cx + 13, cy + 16);
  g.fill();
  g.font = '700 22px ui-monospace, Menlo, monospace';
  if (!T) {
    g.fillStyle = 'rgba(120,200,255,0.8)';
    g.textAlign = 'center';
    g.fillText('NO CONTACTS', cx, 860);
    return;
  }
  const col = T.known ? '#ff6a50' : '#ffc24a';
  // The trail, older dots fainter.
  T.trail.forEach((p, i) => {
    g.fillStyle = `rgba(255,${T.known ? 106 : 194},${T.known ? 80 : 74},${0.15 + (0.6 * i) / T.trail.length})`;
    g.fillRect(cx + p.x * k - 4, cy + p.z * k - 4, 8, 8);
  });
  // Where it is, and where it is going in the next minute at the speed it has past her.
  const x = Math.max(12, Math.min(w - 12, cx + T.local.x * k)), y = Math.max(12, Math.min(788, cy + T.local.z * k));
  const vel = _v.copy(R.rel).applyQuaternion(_q.copy(C.obj.quaternion).invert());
  g.strokeStyle = col;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + vel.x * 60 * k, y + vel.z * 60 * k);
  g.stroke();
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(x, y - 20), g.lineTo(x + 20, y), g.lineTo(x, y + 20), g.lineTo(x - 20, y), g.closePath();
  g.stroke();
  g.fillStyle = col;
  g.textAlign = x > cx ? 'right' : 'left';
  g.font = '800 28px ui-monospace, Menlo, monospace';
  g.fillText(R.label, x + (x > cx ? -26 : 26), y - 22);
  // The numbers along the foot of the table.
  const rows = [
    [`TRACK ${String(T.n).padStart(2, '0')}`, T.known ? 'RAIDER · ROOK' : 'UNK DRIVE', col],
    ['BEARING', `${T.brg}${Math.abs(T.elev) > 8 ? (T.elev > 0 ? ' HIGH' : ' LOW') : ''}`, '#cfe8ff'],
    ['RANGE', km(T.range), '#cfe8ff'],
    ['CLOSING', `${km(Math.abs(T.closing))}/s`, '#cfe8ff'],
    ['DOING', T.doing.toUpperCase(), '#cfe8ff'],
    ['WPNS RANGE', T.range <= weapons ? 'IN RANGE' : T.eta != null ? `${Math.floor(T.eta / 60)}:${String(Math.floor(T.eta % 60)).padStart(2, '0')}` : '—', T.range <= weapons || (T.eta ?? 99) < 60 ? '#ff6a50' : '#ffc24a'],
    ['STATE', G.ship?.stations ? 'GENERAL QUARTERS' : 'NOT AT GQ', G.ship?.stations ? '#ff6a50' : '#8fa6b8']
  ];
  g.font = '700 22px ui-monospace, Menlo, monospace';
  rows.forEach(([a, b, c2], i) => {
    const yy = 840 + i * 28;
    g.textAlign = 'left';
    g.fillStyle = '#8fa6b8';
    g.fillText(a, 24, yy);
    g.textAlign = 'right';
    g.fillStyle = c2;
    g.fillText(b, w - 24, yy);
  });
}
