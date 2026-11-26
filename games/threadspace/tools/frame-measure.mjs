// How long a frame aboard takes to draw, and how many people are in view: the way CLAUDE.md's "Frame rate" says to
// measure (stub nothing, sync with gl.readPixels after the composer's render, renderer.info with autoReset off).
//
// From carrier.html (open it with `&pr=1` so the pixel ratio stays put, and keep the pane the same size between runs):
//   M = await import('./tools/frame-measure.mjs')
//   await M.at('hangar-gangway')          // one of PLACES: puts you there, waits for the people to come, measures
//   await M.all()                         // every place in PLACES, in turn
//   M.measure('here')                     // wherever you are now
//
// `drawn` is every crew member whose figure is in the scene and visible (in the full look or the crowd's, crowd.mjs), `inView` those of them inside the camera's view and within 80 m, `near` / `far` the inView ones
// drawn as full people and as the crowd. `med` and `p90` are milliseconds per frame (the composer's whole chain).

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Where to measure: a room to go to (`go`), or a place (`place`: deck, x, z, yaw, seg), a time of day, and a look. */
export const PLACES = {
  'hangar-gangway': { go: 'hangar', time: '10:00', look: { yaw: 0, pitch: -0.08 } },
  'hangar-aft': { go: 'hangar', time: '10:00', look: { yaw: Math.PI, pitch: -0.08 } },
  'drum-ring': { place: ['drum-a-o', 0, -103.5, Math.PI / 2, 8], time: '12:15' }, // the forward drum's ring corridor (z -74 on the 314 m carrier)
  'mess-noon': { go: 'mess', time: '12:15' },
  tunnel: { go: 'tunnel', time: '10:00', look: { yaw: 0, pitch: -0.05 } },
  bridge: { go: 'bridge', time: '10:00' },
  'flight-ops': { go: 'flight-ops', time: '10:00' }
};

function people(c) {
  const lists = [c.crew, c.hands?.crew, c.life?.crew, c.repairs?.crew, c.hullRepair?.crew, c.repair?.crew, c.hangarCrew?.crew, c.traffic?.crew,
    [...(c.career?.people?.values?.() ?? [])].map((p) => p.m).filter(Boolean)];
  const out = new Set();
  for (const L of lists) for (const m of L ?? []) if (m) out.add(m);
  return [...out];
}

function shown(o) {
  for (let q = o; q; q = q.parent) {
    if (!q.visible) return false;
    if (q.isScene) return true;
  }
  return false;
}

/** The numbers for the view as it is now. */
export function measure(label = 'here', n = 60) {
  const c = window.__carrier, r = c.renderer, gl = r.getContext(), px = new Uint8Array(4), cam = c.camera;
  cam.updateMatrixWorld();
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  const eye = cam.getWorldPosition(cam.position.clone());
  const ty = Math.tan((cam.fov * Math.PI) / 360), tx = ty * cam.aspect;
  let drawn = 0, inView = 0, near = 0, far = 0;
  const seeOne = (root, crowd) => {
    const p = root.getWorldPosition(eye.clone());
    p.y += 1;
    const d = p.distanceTo(eye);
    p.applyMatrix4(cam.matrixWorldInverse);
    if (p.z > -0.3 || d > 80 || Math.abs(p.x) > -p.z * tx || Math.abs(p.y) > -p.z * ty) return;
    inView++;
    crowd ? far++ : near++;
  };
  for (const m of people(c)) {
    if (!shown(m.root)) continue;
    drawn++;
    seeOne(m.root, m.look === 'crowd'); // crowd.mjs: the crowd's look, or the full one
  }
  r.info.autoReset = false;
  r.info.reset();
  c.composer.render();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const calls = r.info.render.calls, tris = r.info.render.triangles;
  r.info.autoReset = true;
  for (let i = 0; i < 5; i++) c.composer.render(), gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const ts = [];
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    c.composer.render();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    ts.push(performance.now() - t0);
  }
  ts.sort((a, b) => a - b);
  return { label, drawn, inView, near, far, calls, tris, med: +ts[n >> 1].toFixed(2), p90: +ts[Math.floor(n * 0.9)].toFixed(2), pr: r.getPixelRatio(), size: [r.domElement.width, r.domElement.height] };
}

/** Goes to `PLACES[name]`, lets the people come (`settle` ms), and measures. */
export async function at(name, settle = 6000) {
  const c = window.__carrier, P = PLACES[name];
  try { c.sfx.ctx?.suspend(); } catch {}
  if (P.time) c.time(P.time);
  if (P.go) c.go(P.go);
  if (P.place) c.place(...P.place);
  await wait(300);
  if (P.look) Object.assign(c.walker, { yaw: P.look.yaw, pitch: P.look.pitch ?? 0 });
  await wait(settle);
  return measure(name);
}

export async function all(settle) {
  const out = [];
  for (const k of Object.keys(PLACES)) out.push(await at(k, settle));
  console.table(out);
  return out;
}
