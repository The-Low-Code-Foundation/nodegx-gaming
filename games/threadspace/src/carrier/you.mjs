// Who you are (design/WHO-YOU-ARE.md, task 2): the card a fresh career opens over the start screen (carrier.html
// `#c-you`). Your trade (content/professions/, src/core/trade.mjs), your face (one of the six people, three women and
// three men: assets/people/) and your skin tone, shown live on a turning figure in the duty suit, in your trade's
// collar colour. You have no name: the recorded voices say "hand" or your rank, and your rack's plate says your trade.
// Keyboard and mouse: ↑ ↓ the trade, ← → the face, [ ] the skin, Enter to report aboard, Esc back.
//
// The figure has a renderer of its own, drawing only while the card is up. The skin is the wardrobe's `tone`, on this
// figure alone: the crew keep the faces they have.

import * as THREE from 'three';
import { crewMember } from './crew.mjs';
import { tone } from './wardrobe.mjs';
import { BODIES, SKINS, youOf } from '../core/trade.mjs';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const FACES = { f: BODIES.filter((b) => b.startsWith('Female')), m: BODIES.filter((b) => b.startsWith('Male')) };
const genderOf = (b) => (b.startsWith('Female') ? 'f' : 'm');

export class WhoYouAre {
  /** `T` the trades (trade.mjs `loadTrades`), `TH` content/things.json, `roomName(id)`. `done(you)` when you report
   *  aboard, `back()` when you step back to the start screen. */
  constructor({ T, TH, roomName, done, back }) {
    Object.assign(this, { T, TH, roomName, done, back });
    this.el = $('c-you');
    this.you = youOf(null, T);
    this.touchedSkin = false;
    this.fig = null;
    this.token = 0;
    this.spin = 0;
    this.drag = null;
    this.build();
  }

  build() {
    const T = this.T, things = this.TH.things;
    $('c-you-trades').innerHTML = T.list
      .map((t, i) => {
        const where = t.rooms.map((r) => this.roomName(r) ?? r);
        const holds = t.items.map((id) => (things[id]?.name ?? id).replace(/^an? /i, '').replace(/^./, (c) => c.toLowerCase()));
        return `<button class="y-trade" data-i="${i}" role="option"><b>${esc(t.title)}</b><span class="y-pitch">${esc(t.pitch)}</span>
          <span class="y-where">${esc(where.join(' · '))}</span><span class="y-holds">Locker: ${esc(holds.join(', '))}, and your own things</span></button>`;
      })
      .join('');
    $('c-you-trades').onclick = (e) => {
      const b = e.target.closest('.y-trade');
      if (b) this.pick({ trade: T.list[+b.dataset.i].id });
    };
    $('c-you-gender').innerHTML = `<button data-g="f">Woman</button><button data-g="m">Man</button>`;
    $('c-you-gender').onclick = (e) => {
      const g = e.target.closest('button')?.dataset.g;
      if (g && g !== genderOf(this.you.body)) this.pick({ body: FACES[g][0] });
    };
    $('c-you-skins').innerHTML = SKINS.map((s, i) => `<button class="y-skin" data-i="${i}" style="--s:${s}" aria-label="Skin tone ${i + 1} of ${SKINS.length}"></button>`).join('');
    $('c-you-skins').onclick = (e) => {
      const b = e.target.closest('.y-skin');
      if (b) (this.touchedSkin = true), this.pick({ skin: SKINS[+b.dataset.i] });
    };
    $('c-you-faces').onclick = (e) => {
      const b = e.target.closest('button');
      if (b) this.pick({ body: b.dataset.b });
    };
    $('c-you-go').onclick = () => this.finish();
    $('c-you-back').onclick = () => this.cancel();
    // The figure: drag to turn it.
    const cv = $('c-you-view');
    cv.addEventListener('pointerdown', (e) => (this.drag = e.clientX));
    addEventListener('pointerup', () => (this.drag = null));
    addEventListener('pointermove', (e) => {
      if (this.drag == null || !this.isOpen) return;
      this.spin += (e.clientX - this.drag) * 0.012;
      this.drag = e.clientX;
    });
    this.onKey = (e) => this.key(e);
  }

  get isOpen() {
    return !this.el.hidden;
  }

  /** Puts the card up with `you` (a saved you, or none: the default) chosen. */
  open(you = null) {
    this.you = youOf(you, this.T);
    this.touchedSkin = you?.skin != null;
    this.el.hidden = false;
    addEventListener('keydown', this.onKey, true);
    this.view();
    this.show();
    this.load();
    this.loop();
  }

  close() {
    this.el.hidden = true;
    removeEventListener('keydown', this.onKey, true);
    cancelAnimationFrame(this.raf);
  }

  finish() {
    this.close();
    this.done?.({ ...this.you });
  }

  cancel() {
    this.close();
    this.back?.();
  }

  key(e) {
    if (!this.isOpen) return;
    const T = this.T.list, ti = T.findIndex((t) => t.id === this.you.trade), bi = BODIES.indexOf(this.you.body), si = Math.max(0, SKINS.indexOf(this.you.skin));
    const k = e.code;
    const take = () => (e.preventDefault(), e.stopPropagation());
    if (k === 'ArrowUp' || k === 'ArrowDown') take(), this.pick({ trade: T[(ti + (k === 'ArrowUp' ? -1 : 1) + T.length) % T.length].id });
    else if (k === 'ArrowLeft' || k === 'ArrowRight') take(), this.pick({ body: BODIES[(bi + (k === 'ArrowLeft' ? -1 : 1) + BODIES.length) % BODIES.length] });
    else if (k === 'BracketLeft' || k === 'BracketRight') take(), (this.touchedSkin = true), this.pick({ skin: SKINS[Math.min(SKINS.length - 1, Math.max(0, si + (k === 'BracketLeft' ? -1 : 1)))] });
    else if (k === 'Enter' && !(e.target instanceof HTMLButtonElement && e.target.id === 'c-you-back')) take(), this.finish();
    else if (k === 'Escape') take(), this.cancel();
  }

  /** Changes part of who you are and shows it. */
  pick(change) {
    const body = this.you.body, trade = this.you.trade;
    Object.assign(this.you, change);
    if (change.body && change.body !== body && !this.touchedSkin) this.you.skin = null; // their own, until the figure says what it is
    this.show();
    if (this.you.body !== body || this.you.trade !== trade) this.load();
    else this.paint();
  }

  /** The card's words and highlights from `this.you`. */
  show() {
    const t = this.T.byId.get(this.you.trade), g = genderOf(this.you.body);
    for (const b of $('c-you-trades').children) b.classList.toggle('on', this.T.list[+b.dataset.i].id === t.id);
    $('c-you-trades').querySelector('.on')?.scrollIntoView?.({ block: 'nearest' });
    for (const b of $('c-you-gender').children) b.classList.toggle('on', b.dataset.g === g);
    $('c-you-faces').innerHTML = FACES[g].map((b, i) => `<button data-b="${b}" class="${b === this.you.body ? 'on' : ''}">Face ${i + 1}</button>`).join('');
    for (const b of $('c-you-skins').children) b.classList.toggle('on', SKINS[+b.dataset.i] === this.you.skin);
    $('c-you-blurb').innerHTML = `<b>${esc(t.title)}</b> · ${esc(t.part)} · ${esc(t.blurb)}`;
  }

  // --- the turning figure ---

  view() {
    if (this.renderer) return;
    const cv = $('c-you-view');
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    const s = (this.scene = new THREE.Scene());
    s.add(new THREE.HemisphereLight(0xdfe6ef, 0x3a3630, 1.3));
    const key = new THREE.DirectionalLight(0xfff2e0, 2.2);
    key.position.set(2, 4, 5);
    const rim = new THREE.DirectionalLight(0x9fb8d8, 1.1);
    rim.position.set(-3, 3, -4);
    s.add(key, rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.7, 32), new THREE.MeshPhongMaterial({ color: 0x2a2d31 }));
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.05, 50);
    this.camera.position.set(0, 1.3, 3.7);
    this.camera.lookAt(0, 0.98, 0);
    this.clock = new THREE.Clock();
  }

  /** Loads the figure for the face and trade chosen (the duty suit, the trade's collar), then its skin. */
  async load() {
    const my = ++this.token, t = this.T.byId.get(this.you.trade);
    this.view(); // a pick before the card is open (a script) still has a scene to put the figure in
    $('c-you-view').classList.add('loading');
    let m;
    try {
      m = await crewMember(this.you.body, t.dept, { outfit: 'duty', lod: false });
    } catch (e) {
      console.warn('who you are: the figure did not load', e);
      return;
    }
    if (my !== this.token) return;
    this.fig?.root.removeFromParent();
    this.fig = m;
    m.root.rotation.y = Math.PI;
    this.scene.add(m.root);
    m.play('idle', 0);
    $('c-you-view').classList.remove('loading');
    this.paint();
  }

  /** The skin on the figure. Until you choose one, the swatch nearest the face's own skin is chosen for you. */
  paint() {
    if (!this.fig) return;
    const own = tone(this.fig.body, this.you.skin);
    if (this.you.skin == null) {
      const c = new THREE.Color(), d = (h) => (c.set(h), Math.hypot(c.r - own.r, c.g - own.g, c.b - own.b));
      this.you.skin = SKINS.reduce((a, h) => (d(h) < d(a) ? h : a));
      tone(this.fig.body, this.you.skin);
      this.show();
    }
  }

  loop() {
    cancelAnimationFrame(this.raf);
    const step = () => {
      if (!this.isOpen) return;
      const cv = $('c-you-view'), w = cv.clientWidth, h = cv.clientHeight;
      if (w && h && (cv.width !== Math.round(w * this.renderer.getPixelRatio()) || cv.height !== Math.round(h * this.renderer.getPixelRatio()))) {
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
      }
      const dt = Math.min(0.05, this.clock.getDelta());
      if (this.drag == null) this.spin += dt * 0.35;
      if (this.fig) {
        this.fig.root.rotation.y = Math.PI + this.spin;
        this.fig.update(dt);
      }
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
}
