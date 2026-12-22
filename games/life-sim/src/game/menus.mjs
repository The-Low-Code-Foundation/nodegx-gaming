// The menus (round 21). By default the screen shows only four small things: the strip (day, time, coins, speed) top
// right, your Sim's face bottom left with a ring for their mood, the needs that are low beside it, and one row of big
// buttons with words. A button opens its panel over the row; one panel at a time, closed by clicking the game, Escape,
// ✕ or the same button again. What goes in each panel is drawn by page.mjs (its render… functions) into the elements
// of index.html; this file opens and closes them, and draws the face.
import * as THREE from 'three';

export const SHEETS = [
  { id: 'me', icon: '🙂' },
  { id: 'out', icon: '🚶' },
  { id: 'home', icon: '🏠' },
  { id: 'dreams', icon: '⭐' },
  { id: 'more', icon: '☰' }
];
export const ME_TABS = ['how', 'job', 'skills', 'people', 'phone'];
// A need shows beside the face from here down.
export const LOW = 35;
const FACE_LAYER = 5;

export function makeMenus({ $, t, onOpen = () => {} }) {
  let open = null, tab = 'how';
  const sheet = $('sheet');
  $('dock').innerHTML = SHEETS.map((s) => `<button data-open="${s.id}"><span class="icon">${s.icon}</span><span>${t(`dock.${s.id}`)}</span></button>`).join('');
  $('me-tabs').innerHTML = ME_TABS.map((id) => `<button data-to="${id}">${t(`ui.me.${id}`)}</button>`).join('');
  const showTab = (id) => {
    tab = id;
    for (const b of $('me-tabs').children) b.classList.toggle('on', b.dataset.to === id);
    for (const el of sheet.querySelectorAll('[data-tab]')) el.hidden = el.dataset.tab !== id;
  };
  const show = (id) => {
    open = id;
    sheet.hidden = !id;
    for (const b of $('dock').children) b.classList.toggle('on', b.dataset.open === id);
    if (!id) return;
    $('sheet-title').textContent = t(`dock.${id}`);
    for (const el of sheet.querySelectorAll('[data-sheet]')) el.hidden = el.dataset.sheet !== id;
    sheet.scrollTop = 0;
    onOpen(id);
  };
  const menus = {
    get open() { return open; },
    get tab() { return tab; },
    show,
    close: () => show(null),
    toggle: (id) => show(open === id ? null : id),
    showTab
  };
  for (const b of $('dock').children) b.onclick = () => menus.toggle(b.dataset.open);
  for (const b of $('me-tabs').children) b.onclick = () => (showTab(b.dataset.to), onOpen('me'));
  $('sheet-close').onclick = menus.close;
  showTab('how');
  return menus;
}

// The face: the Sim's own head, drawn now and then by a camera of its own into a corner of the game's canvas just
// before the game draws over it, and copied to the button. `layers` keeps everything but the Sim (and the lights) out.
export function makeFace({ renderer, scene, canvas }) {
  const cam = new THREE.PerspectiveCamera(22, 1, 0.1, 6), at = new THREE.Vector3(), dir = new THREE.Vector3(), was = new THREE.Color();
  cam.layers.set(FACE_LAYER);
  const ctx = canvas.getContext('2d'), size = canvas.width;
  const lit = new THREE.HemisphereLight(0xffffff, 0xd8c8b8, 2.6);
  lit.layers.set(FACE_LAYER);
  scene.add(lit);
  let last = -1e9, who = null;
  return {
    // `now` in ms. Drawn when the Sim changes, and otherwise every second and a half.
    draw(sim, now) {
      if (sim === who && now - last < 1500) return;
      const head = sim.head;
      if (!head) return;
      (last = now), (who = sim);
      const shown = sim.group.visible, all = [];
      sim.group.visible = true;
      sim.group.updateMatrixWorld(true);
      sim.group.traverse((o) => {
        if (!o.isMesh || o.material?.visible === false) return;
        all.push([o, o.frustumCulled]);
        o.frustumCulled = false;
        o.layers.enable(FACE_LAYER);
      });
      head.getWorldPosition(at);
      at.y += 0.07;
      const r = sim.group.rotation.y;
      dir.set(Math.sin(r + 0.25), 0.05, Math.cos(r + 0.25));
      cam.position.copy(at).addScaledVector(dir, 1.05);
      cam.lookAt(at);
      cam.updateMatrixWorld(true);
      const shadows = renderer.shadowMap.autoUpdate, auto = renderer.autoClear, alpha = renderer.getClearAlpha(), fog = scene.fog, back = scene.background;
      renderer.getClearColor(was);
      renderer.shadowMap.autoUpdate = false;
      scene.fog = null;
      scene.background = null;
      const px = size / renderer.getPixelRatio();
      renderer.setClearColor(0xf3e7d2, 1);
      renderer.setViewport(0, 0, px, px);
      renderer.setScissor(0, 0, px, px);
      renderer.setScissorTest(true);
      renderer.clear();
      renderer.render(scene, cam);
      ctx.drawImage(renderer.domElement, 0, renderer.domElement.height - size, size, size, 0, 0, size, size);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, innerWidth, innerHeight);
      renderer.setClearColor(was, alpha);
      renderer.autoClear = auto;
      renderer.shadowMap.autoUpdate = shadows;
      scene.fog = fog;
      scene.background = back;
      for (const [o, cull] of all) (o.frustumCulled = cull), o.layers.disable(FACE_LAYER);
      sim.group.visible = shown;
    }
  };
}
