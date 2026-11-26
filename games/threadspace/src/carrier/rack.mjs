// Your berth (design/WHO-YOU-ARE.md, tasks 3 and 4): of the racks in your quarters, the one at your bunk's spot
// (watches.json `you.bunk`, from your trade: src/core/trade.mjs) is yours, and so is the locker beside it. Everyone's
// rack carries a little of whoever sleeps in it (sets/parts.mjs `rack`, `lived`, baked with the room); yours is dressed
// on top of that, live, so it follows a change of trade on the card: your trade and rack on a plate (you have no name),
// your own blanket, a reading lamp you switch (E), and a shelf with whatever you have put out on it. The curtain of a
// back-wall rack's bottom berth is half drawn (sets/drum-sets.mjs).
//
// Your locker (E to open) is the card `#c-locker`: what is in it, what you carry (the duty suit's pockets and a thigh
// pouch), your shelf, and the photo and postcard taped inside the door; damage control's kit (damage.mjs `dc.carry`)
// is listed with what you carry. Take and stow by clicking, or with the keys: ← → a thing, Enter takes or stows it,
// S puts it on the shelf or takes it off, E or Esc shuts the locker. Where everything is lives in the voyage
// (src/core/things.mjs), so it survives a reload and goes with you to the cutter, where your stowage is at the fourth
// bunk in her crew space (sets/cutter.mjs `crewSpace` marks it: `C.stowAt`).

import * as THREE from 'three';
import { box, cyl, at, mat, glow, mulberry } from '../util.mjs';
import { berthOf } from '../core/trade.mjs';
import { PLACE_NAMES } from '../core/things.mjs';

const RL = 2.1, RD = 0.86, LOW = 0.22; // a rack's length and depth, and its bottom berth's pan (sets/parts.mjs `rack`)
const BLANKETS = [['#7a2e2e', '#c8a040'], ['#2e5a3a', '#d8c8a0'], ['#2e4a7a', '#c03a2a'], ['#6a4a7a', '#e0d0b0'], ['#8a6a2a', '#2a2a2a']];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** A thing drawn as its `look` says (content/things.json): standing on y = 0. */
function thingMesh(look) {
  const [a, b, c] = look.size;
  return look.shape === 'cyl' ? at(cyl(a, a, b, look.color, 12), 0, b / 2, 0) : at(box(a, b, c, look.color), 0, b / 2, 0);
}

/** A blanket in two colours, checked, as a small canvas texture. */
function blanketMat([base, line]) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 64);
  g.globalAlpha = 0.55;
  g.fillStyle = line;
  for (const p of [8, 40]) g.fillRect(p, 0, 5, 64), g.fillRect(0, p, 64, 5);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1.4);
  return new THREE.MeshLambertMaterial({ map: t });
}

/** The pool of light a reading lamp throws on the mattress (no lamp of its own: the light pool is fixed). */
function poolMat() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,226,170,0.55)');
  gr.addColorStop(1, 'rgba(255,226,170,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
}

export class YourRack {
  /** `things` (src/core/things.mjs), `dc` (damage control: its kit carried), `input` (to free the mouse while the
   *  card is up), `tell(text)`. */
  constructor(C, { things, dc = null, input = null, tell = () => {} }) {
    Object.assign(this, { C, things, dc, input, tell });
    this.el = $('c-locker');
    this.open = null; // the places the card is showing, while it is up
    this.lamp = false;
    this.sel = 0;
    this.made = []; // [{ I, group, uses }] to take away on a change of trade
    this.onKey = (e) => this.key(e);
    this.el.addEventListener('click', (e) => this.click(e));
    C.bus?.on('things', () => (this.drawShelf(), this.open && this.render()));
  }

  /** Puts your berth where your trade's bunk is (`bunk`: { room, at }), with `trade` (its title on the plate) and
   *  `you` (its seed picks your blanket). Aboard a ship without drums, your stowage at `C.stowAt` instead. */
  place({ bunk, trade, you }) {
    this.clear();
    this.trade = trade;
    if (this.C.stowAt) return this.stowage();
    const room = bunk && this.C.rooms.get(bunk.room), B = room?.drum && berthOf(room, bunk.at);
    if (!B) return;
    const I = this.C.interiorOf(room, room.seg), { rack, locker } = B;
    const g = new THREE.Group();
    g.position.set(rack.x, I.floorY, rack.z);
    g.rotation.y = rack.ry;
    const r = mulberry((you?.seed ?? 1) * 101 + 3);
    // Your own blanket, over the issue one.
    g.add(at(new THREE.Mesh(new THREE.BoxGeometry(RL * 0.66, 0.04, RD - 0.05), blanketMat(BLANKETS[Math.floor(r() * BLANKETS.length)])), 0.25, LOW + 0.245, 0));
    // The plate on the frame over your berth: your trade and your rack (you have no name).
    const plate = this.C.atlas.plane(0.34, 0.09, (cg, pw, ph) => {
      cg.fillStyle = '#c9ccd0';
      cg.fillRect(0, 0, pw, ph);
      cg.fillStyle = '#16181b';
      cg.textAlign = 'center';
      cg.font = `700 ${Math.round(ph * 0.4)}px ui-monospace, Menlo, monospace`;
      cg.fillText(trade.title.toUpperCase(), pw / 2, ph * 0.46);
      cg.font = `500 ${Math.round(ph * 0.3)}px ui-monospace, Menlo, monospace`;
      cg.fillText(`RACK ${rack.k + 1} · LOWER`, pw / 2, ph * 0.86);
    }, 600);
    g.add(at(plate, -RL / 2 + 0.3, 0.86, RD / 2 + 0.035));
    // The reading lamp at the head, and the light it throws.
    this.lampOn = glow('#ffe6b0');
    this.lampOff = mat('#3a3428');
    this.bulb = at(box(0.14, 0.04, 0.08, this.lampOff), -RL / 2 + 0.22, 0.89, -RD / 2 + 0.16);
    this.pool = at(new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.75), poolMat()), -RL / 2 + 0.6, LOW + 0.275, 0, -Math.PI / 2, 0, 0);
    this.pool.renderOrder = 2;
    g.add(at(box(0.16, 0.06, 0.1, mat('#2a2e34')), -RL / 2 + 0.22, 0.92, -RD / 2 + 0.16), this.bulb, this.pool);
    // The shelf at the foot, against the back, and what is on it (`drawShelf`).
    g.add(at(box(0.56, 0.02, 0.15, mat('#5a5f66')), RL / 2 - 0.42, 0.66, -RD / 2 + 0.1));
    this.shelfAt = new THREE.Group();
    this.shelfAt.position.set(RL / 2 - 0.62, 0.67, -RD / 2 + 0.1);
    g.add(this.shelfAt);
    if (this.C.clipPlanes) g.traverse((o) => o.material && [o.material].flat().forEach((m) => (m.clippingPlanes = this.C.clipPlanes)));
    I.group.add(g);
    const lampAt = new THREE.Vector3(-RL / 2 + 0.25, 0, 0.3).applyAxisAngle(new THREE.Vector3(0, 1, 0), rack.ry);
    const uses = [
      I.use('rack-lamp', 'Switch your reading lamp on', rack.x + lampAt.x, rack.z + lampAt.z, () => this.switchLamp(), { r: 1.6, y: I.floorY + 0.8 }),
      I.use('rack-locker', 'Open your locker', locker.use[0], locker.use[1], () => this.show('locker'), { r: 1.6, y: I.floorY + 1.3 })
    ];
    Object.defineProperty(uses[0], 'label', { get: () => `Switch your reading lamp ${this.lamp ? 'off' : 'on'}` });
    this.made.push({ I, group: g, uses });
    this.at = { room: room.id, deck: room.deck, seg: room.seg, x: locker.use[0], z: locker.use[1] }; // where the career's stow order points
    this.setLamp(this.lamp);
    this.drawShelf();
  }

  /** Aboard the cutter: your stowage, a net bag at the fourth bunk in her crew space. */
  stowage() {
    const S = this.C.stowAt, room = this.C.rooms.get(S.room);
    if (!room) return;
    const I = this.C.interiorOf(room);
    const g = new THREE.Group();
    g.position.set(S.x, I.floorY, S.z);
    g.rotation.y = S.ry;
    g.add(at(box(0.5, 0.36, 0.14, mat('#3b4a35')), 0.15, 0.62, 0.2), at(box(0.52, 0.02, 0.02, mat('#c8a030')), 0.15, 0.8, 0.28));
    I.group.add(g);
    const p = new THREE.Vector3(0, 0, 0.7).applyAxisAngle(new THREE.Vector3(0, 1, 0), S.ry);
    const uses = [I.use('rack-stowage', 'Open your stowage', S.x + p.x, S.z + p.z, () => this.show('cutter'), { r: 1.8 })];
    this.made.push({ I, group: g, uses });
    this.at = { room: room.id, deck: room.deck, x: S.x + p.x, z: S.z + p.z };
  }

  clear() {
    for (const { I, group, uses } of this.made) {
      group.removeFromParent();
      I.interactables = I.interactables.filter((u) => !uses.includes(u));
    }
    this.made = [];
    this.shelfAt = this.bulb = this.pool = null;
    this.at = null;
  }

  switchLamp() {
    this.setLamp(!this.lamp);
  }

  setLamp(on) {
    this.lamp = on;
    if (this.bulb) this.bulb.material = on ? this.lampOn : this.lampOff;
    if (this.pool) this.pool.visible = on;
  }

  /** What you have put out on your shelf, drawn on it in a row. */
  drawShelf() {
    if (!this.shelfAt) return;
    this.shelfAt.clear();
    let x = 0;
    for (const id of this.things.in('shelf')) {
      const th = this.things.thing(id);
      if (!th) continue;
      const m = thingMesh(th.look), w = th.look.shape === 'cyl' ? th.look.size[0] * 2 : th.look.size[0];
      m.position.x = x + w / 2;
      this.shelfAt.add(m);
      x += w + 0.05;
    }
  }

  // --- the card ---

  /** Opens the card on `where`: 'locker' (your locker, what you carry and your shelf) or 'cutter' (your stowage). */
  show(where) {
    this.open = where === 'cutter' ? ['cutter', 'on'] : ['locker', 'on', 'shelf'];
    this.sel = 0;
    this.el.hidden = false;
    this.input?.unlock();
    addEventListener('keydown', this.onKey, true);
    this.C.bus?.emit('locker-open', { where });
    this.render();
  }

  close() {
    if (!this.open) return;
    this.open = null;
    this.el.hidden = true;
    removeEventListener('keydown', this.onKey, true);
    this.input?.lock();
  }

  /** Every thing on the card, in the order the keys step through them: [{ id, place }]. */
  list() {
    return this.open.flatMap((p) => this.things.in(p).map((id) => ({ id, place: p })));
  }

  /** Where thing `id` in `place` goes with Enter: taken out to you, or stowed in the locker or the stowage. */
  other(place) {
    return place === 'on' ? this.open[0] : 'on';
  }

  render() {
    const T = this.things, list = this.list();
    this.sel = Math.min(this.sel, Math.max(0, list.length - 1));
    const sel = list[this.sel];
    const sec = (p) => {
      const n = T.TH.slots[p], ids = T.in(p), cells = [];
      for (let i = 0; i < n; i++) {
        const id = ids[i];
        if (!id) {
          cells.push(`<div class="l-slot"><small>${p === 'on' ? ['left pocket', 'right pocket', 'chest pocket', 'thigh pouch'][i] ?? 'empty' : 'empty'}</small></div>`);
          continue;
        }
        const th = T.thing(id), on = sel?.id === id;
        const acts = [];
        if (p === 'on') acts.push(`<button data-id="${id}" data-to="${this.open[0]}">Stow</button>`);
        else acts.push(`<button data-id="${id}" data-to="on">Take</button>`);
        if (this.open.includes('shelf') && th.shelf) acts.push(p === 'shelf' ? `<button data-id="${id}" data-to="locker">Off shelf</button>` : `<button data-id="${id}" data-to="shelf">Shelf</button>`);
        cells.push(`<div class="l-slot full${on ? ' sel' : ''}" data-id="${id}"><span><i class="l-sw" style="--c:${th.look.color}"></i>${esc(th.name)}</span><div class="l-acts">${acts.join('')}</div></div>`);
      }
      return `<div class="l-sec"><i>${PLACE_NAMES[p]}</i><div class="l-grid">${cells.join('')}</div></div>`;
    };
    const kit = [...(this.dc?.carry ?? [])].map(([k]) => this.dc.D.kits[k]?.label ?? k);
    const door = this.open[0] === 'locker' ? `<div class="l-sec"><i>Inside the door</i><div class="l-door">${T.door.map((id) => `<span>${esc(T.thing(id)?.name ?? id)}</span>`).join('')}</div></div>` : '';
    const title = this.open[0] === 'locker' ? 'YOUR LOCKER' : 'YOUR STOWAGE';
    const where = this.open[0] === 'locker' ? `${this.trade?.title ?? ''}` : 'The cutter, crew space, fourth bunk';
    this.el.innerHTML = `<div class="l-head"><b>${title}</b><span>${esc(where)}</span></div>${this.open.map(sec).join('')}${door}
      <div class="l-sec l-kit"><i>Damage control kit</i>${kit.length ? esc(kit.join(', ')) : 'None carried (the lockers and racks in the passages hold it).'}</div>
      <div class="l-blurb">${sel ? `<b>${esc(T.thing(sel.id).name)}.</b> ${esc(T.thing(sel.id).blurb)}` : ''}</div>
      <div class="l-keys"><b>← →</b> a thing · <b>Enter</b> take or stow · <b>S</b> shelf · <b>E</b> or <b>Esc</b> shut it</div>`;
  }

  /** Moves `id` to `to`, saying why not if it cannot. */
  move(id, to) {
    const why = this.things.move(id, to);
    if (why) this.tell(why);
    this.render();
    return !why;
  }

  click(e) {
    const b = e.target.closest('button[data-to]');
    if (b) return this.move(b.dataset.id, b.dataset.to);
    const s = e.target.closest('.l-slot[data-id]');
    if (s) (this.sel = this.list().findIndex((x) => x.id === s.dataset.id)), this.render();
  }

  key(e) {
    if (!this.open) return;
    const k = e.code, list = this.list(), it = list[this.sel];
    const take = () => (e.preventDefault(), e.stopPropagation());
    if (k === 'KeyE' || k === 'Escape') take(), this.close();
    else if (k === 'ArrowLeft' || k === 'ArrowUp') take(), (this.sel = Math.max(0, this.sel - 1)), this.render();
    else if (k === 'ArrowRight' || k === 'ArrowDown') take(), (this.sel = Math.min(list.length - 1, this.sel + 1)), this.render();
    else if (k === 'Enter' && it) take(), this.move(it.id, it.place === 'shelf' ? 'on' : this.other(it.place));
    else if (k === 'KeyS' && it && this.open.includes('shelf')) take(), this.move(it.id, it.place === 'shelf' ? 'locker' : 'shelf');
    else if (['KeyW', 'KeyA', 'KeyD', 'Space', 'Tab', 'KeyB'].includes(k)) take(); // nothing else while the locker is open
  }
}
