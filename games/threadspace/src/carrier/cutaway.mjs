// The cutaway: the ship seen from outside with its top sliced off at a deck, or split down its length, every
// compartment coloured by what it is for, the sealed machinery spaces shown, and a pin where you are standing.
//
// The cut is a clipping plane in the SHIP's frame, moved into the world every frame from the ship's own matrix, so it
// stays on the deck while the ship turns and flies. (The shipyard's cut is a fixed world plane, which only works for a
// ship parked level at the origin.) Each of the ship's materials carries the planes from the start; "no cut" moves
// them a kilometre away rather than taking them off, so no material ever recompiles.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SYSTEMS } from './layout.mjs';

const FAR = 1e6;
const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _ndc = new THREE.Vector2();
/** The free camera (design/PLAYABLE.md: Homeworld's camera, not a turntable round her middle). */
const CAM = { pan: 0.9, glide: 0.6, maxFar: 6000, fov: 50 }; // (the map's lens, so zooming between the two never jumps: design/COMMAND.md step 10)
/** Side on (the section): a long lens, so she reads near enough as a flat plan, her length `fill` of the width. */
const SIDE = { fov: 14, fill: 0.86 };
/** A drum held still: the lens the dim drum behind the plan is seen through. */
const WHEEL = { fov: 40 };

export class Cutaway {
  constructor(C, camera, canvas, labelsEl) {
    this.C = C;
    this.camera = camera;
    this.controls = new OrbitControls(camera, canvas);
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    // The camera's distances are the carrier's (288 m long), scaled to the ship's length.
    this.k = C.L.length / 288;
    this.controls.maxDistance = CAM.maxFar * this.k;
    this.controls.minDistance = 8 * this.k;
    this.controls.zoomToCursor = true; // the wheel goes in toward what is under the mouse
    this.ray = new THREE.Raycaster();
    this.glide = null; // { from, fromCam, dist, t }: easing onto something double-clicked
    // Double-click anything (her hull, a station, a ship, a rock): the camera glides to it and keeps it in the middle.
    canvas.addEventListener('dblclick', (e) => this.on && this.focusAt(e.clientX, e.clientY, canvas));
    // Panning (right-drag, or Shift-drag) lets go of whatever it was keeping in the middle, so the camera is yours.
    canvas.addEventListener('pointerdown', (e) => this.on && (e.button === 2 || e.shiftKey) && this.unfollow());
    this.levels = [
      { id: 'full', name: 'Whole ship' },
      ...C.L.decks.map((d) => ({ id: `deck-${d.id}`, name: d.name, cut: d.floor + 2.6, deck: d.id })),
      { id: 'section', name: 'Side on, cut lengthwise', section: true, key: 'M' },
      // The drums, each held still as a floor plan (wheel.mjs), the real drum turning dimly behind (`endOn`).
      ...(C.L.drum?.halves ?? []).map((h) => ({ id: `drum-${h.id}`, name: `${h.name}, held still`, drum: h.id, key: 'K' }))
    ];
    this.levels.forEach((l, i) => (l.key ??= i < 9 ? String(i + 1) : null));
    this.level = 0; // the whole ship, uncut: a deck is cut only when you pick it
    this.before = 0; // the level the section or a drum was opened from (Esc goes back to it)
    this.fov = CAM.fov; // main.mjs sets the camera's lens from this in the ship view: narrow side on, so she reads as a plan
    this.lens = null; // 'side' (the section, side on) or 'wheel' (a drum held still), or null: the free camera
    this.swing = null; // easing the camera to a fixed view, in her frame: { p0, t0, p1, t1, t, secs }
    this.tiles = null; // the section's room tiles for the half shown (`buildTiles`), made the first time it is shown
    this.tilesBy = {}; // each half's tiles, by `side`
    // Side on, which half: 1 her port half seen from starboard, -1 her starboard half seen from port (M flips it).
    // The cut runs just inside the rooms off the centreline passages (`sectionAt`), not down her middle: a cut down
    // the middle opened only the passages, and the rooms either side stood behind their walls (Richard, 28 November
    // 2026: "the rooms on the far side of the cutaway aren't visible").
    this.side = 1;
    this.sectionAt = sectionCuts(C.L);
    this.onRoom = null; // (room id, x, y): a room clicked in the section (ship-view.mjs `showRoom`)
    this.onLevel = null; // (level): the level changed (main.mjs: the wheel)
    // A click (a press and a release without moving): a room in the section, or a drum to look into from outside.
    let down = null, wait = null;
    canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY, b: e.button }));
    canvas.addEventListener('pointerup', (e) => {
      const d = down;
      down = null;
      if (!this.on || !d || d.b !== 0 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return;
      clearTimeout(wait);
      // A double-click is "look at" (`focusAt`): the drum opens only on a click with no second one after it.
      const x = e.clientX, y = e.clientY;
      wait = setTimeout(() => this.click(x, y, canvas), e.detail > 1 ? 0 : 260);
      if (e.detail > 1) clearTimeout(wait);
    });
    this.localH = new THREE.Plane(new THREE.Vector3(0, -1, 0), FAR);
    this.localS = new THREE.Plane(new THREE.Vector3(-1, 0, 0), FAR);
    this.planes = [new THREE.Plane(), new THREE.Plane()];
    C.clipPlanes = this.planes; // for what comes aboard later (crew.mjs)
    const seen = new Set();
    C.obj.traverse((o) => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (seen.has(m)) continue;
        seen.add(m);
        // `uncut`: drawn whole through a deck's cut (damage.mjs's marker; the drums' outside, so the wheels show at
        // every deck). The drums' outside (`sectionCut`) is still cut by the lengthwise section, so the spine and the
        // hub rings inside them show side on.
        if (m.userData.uncut) m.userData.sectionCut && (m.clippingPlanes = [this.planes[1]]);
        else m.clippingPlanes = this.planes;
      }
    });
    this.updatePlanes();
    // The labels: one tag per compartment, shown for the compartments the cut passes through.
    this.labelsEl = labelsEl;
    this.tags = C.labels.map((l) => {
      const el = document.createElement('div');
      el.className = 'c-tag' + (l.c.access === 'sealed' ? ' sealed' : '');
      el.textContent = l.c.name;
      el.style.setProperty('--c', colourOf(l.c));
      labelsEl.appendChild(el);
      return { ...l, el };
    });
    this.pin = makePin();
    C.frame.add(this.pin);
    this.pin.visible = false;
    this.on = false;
    this.follow = null; // a function giving the world point the camera follows (ship-view.mjs), or null
    this.followBy = null; // who set it: 'ship' (ship-view.mjs, a person) or 'cam' (a double-click here)
    this.closing = false;
  }

  /** Opens her up. `pose` { pos, target } (world): the camera as the map had it, zoomed in on her (main.mjs
   *  `outside`), so the view goes on from where it was; without one, from above her starboard quarter. */
  enter(pose = null) {
    const C = this.C;
    this.on = true;
    C.obj.updateMatrixWorld(true);
    const at = C.obj.getWorldPosition(new THREE.Vector3());
    this.last = at.clone();
    if (pose) {
      this.camera.position.copy(pose.pos);
      this.camera.up.set(0, 1, 0);
      this.controls.target.copy(pose.target);
    } else {
      // Start above the starboard quarter, looking down at the ship.
      const off = new THREE.Vector3(170, 210, 170).multiplyScalar(this.k).applyQuaternion(C.obj.quaternion);
      this.camera.position.copy(at).add(off);
      this.camera.up.set(0, 1, 0).applyQuaternion(C.obj.quaternion);
      this.controls.target.copy(at);
    }
    this.controls.enabled = true;
    this.controls.update();
    for (const m of C.hull) (m.material.side = THREE.DoubleSide), (m.material.needsUpdate = true);
    C.overlay.visible = true;
    this.labelsEl.hidden = false;
    this.pin.visible = true;
    this.setLevel(this.level);
  }

  /** How far the camera is from the middle of the view (main.mjs closes her up past a distance), or null while the
   *  section or a drum's fixed view is up, or the camera is swinging or gliding. */
  get reach() {
    if (!this.on || this.lens || this.swing || this.glide) return null;
    return this.camera.position.distanceTo(this.controls.target);
  }

  /** The next frame that follows someone (`follow`, a function giving their world point) comes in close to them. */
  closeIn() {
    this.closing = true;
  }

  exit() {
    this.on = false;
    this.follow = null;
    this.free();
    this.controls.enabled = false;
    this.localH.constant = this.localS.constant = FAR;
    this.updatePlanes();
    for (const m of this.C.hull) (m.material.side = THREE.FrontSide), (m.material.needsUpdate = true);
    this.C.overlay.visible = false;
    this.labelsEl.hidden = true;
    this.pin.visible = false;
    this.camera.up.set(0, 1, 0);
  }

  setLevel(i) {
    const was = this.levels[this.level];
    this.level = Math.max(0, Math.min(this.levels.length - 1, i));
    const lv = this.levels[this.level];
    // Where Esc (and M, K again) goes back to from the section or a drum: the level you came from.
    if (was && !was.section && !was.drum) this.before = this.levels.indexOf(was);
    this.localH.constant = lv.cut ?? FAR;
    this.localS.normal.set(-this.side, 0, 0);
    this.localS.constant = lv.section ? -Math.abs(this.cutX) : FAR;
    this.updatePlanes();
    if (this.on) {
      // The section and the drums each have a fixed view the camera swings to; anything else gives the camera back,
      // where it is.
      if (lv.section) this.sideOn();
      else if (lv.drum) this.endOn(lv.drum);
      else if (was?.section || was?.drum) this.free();
      for (const [k, g] of Object.entries(this.tilesBy)) g.visible = !!lv.section && Number(k) === this.side;
    }
    this.onLevel?.(lv);
    return lv;
  }

  /** The level with id `id`'s index, or -1. */
  levelOf(id) {
    return this.levels.findIndex((l) => l.id === id);
  }

  /** Side on, cut lengthwise (PLAYABLE.md step 4): the camera swings to her starboard beam looking at the cut, a narrow
   *  lens so she reads as a plan, the whole of her across the screen; drag and the keys pan, the wheel zooms. Her
   *  rooms on the cut are tiles tinted by what they are for (`buildTiles`). */
  sideOn() {
    const C = this.C, cam = this.camera;
    this.lens = 'side';
    this.fov = SIDE.fov;
    this.unfollow();
    this.tiles = this.tilesBy[this.side] ??= this.buildTiles(this.side);
    for (const g of Object.values(this.tilesBy)) g.visible = g === this.tiles;
    const c = this.controls;
    c.enabled = true;
    c.enableRotate = false;
    c.mouseButtons.LEFT = THREE.MOUSE.PAN;
    // Far enough that her length fills SIDE.fill of the screen's width.
    const v = THREE.MathUtils.degToRad(SIDE.fov), aspect = cam.aspect || 16 / 9;
    const hw = Math.atan(Math.tan(v / 2) * aspect);
    const dist = (C.L.length / SIDE.fill / 2) / Math.tan(hw);
    const y = this.tiles.userData.mid ?? 0, x = this.cutX;
    this.aim(new THREE.Vector3(x + this.side * dist, y, 0), new THREE.Vector3(x, y, 0));
  }

  /** Where the section's cut is now, across her (m, her frame). */
  get cutX() {
    return this.side > 0 ? this.sectionAt.port : this.sectionAt.stbd;
  }

  /** Side on: over to her other half (M in the section). */
  flip() {
    this.side = -this.side;
    this.setLevel(this.level);
  }

  /** A drum held still (wheel.mjs draws the plan): the camera looks down her axis from off the bow, the rest of her
   *  hidden (main.mjs), so behind the plan's scrim only that drum turns, dimly. Nothing to move: the plan is still. */
  endOn(hid) {
    const h = this.C.L.drum?.halves.find((x) => x.id === hid);
    if (!h) return;
    this.lens = 'wheel';
    this.fov = WHEEL.fov;
    this.unfollow();
    this.controls.enabled = false;
    const zc = (h.z[0] + h.z[1]) / 2, r = this.C.L.drum.belt.to;
    const dist = (r * 1.25) / Math.tan(THREE.MathUtils.degToRad(WHEEL.fov) / 2);
    this.aim(new THREE.Vector3(0, 0, zc - dist), new THREE.Vector3(0, 0, zc));
  }

  /** The free camera again, where it is (out of the section or a drum). */
  free() {
    if (!this.lens) return;
    this.lens = null;
    this.fov = CAM.fov;
    this.swing = null;
    const c = this.controls;
    c.enabled = this.on;
    c.enableRotate = true;
    c.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    if (this.tiles) this.tiles.visible = false;
    // Back out to a distance that suits the wider lens, on the same line.
    const d = this.camera.position.distanceTo(c.target), want = d * Math.tan(THREE.MathUtils.degToRad(SIDE.fov) / 2) / Math.tan(THREE.MathUtils.degToRad(CAM.fov / 2));
    if (want < d) this.camera.position.sub(c.target).setLength(Math.max(want, c.minDistance * 2)).add(c.target);
  }

  /** Eases the camera to `pos` looking at `target` (both in her frame) over `secs`. */
  aim(pos, target, secs = 0.9) {
    const f = this.C.frame;
    f.updateMatrixWorld(true);
    this.swing = { p0: f.worldToLocal(this.camera.position.clone()), t0: f.worldToLocal(this.controls.target.clone()), p1: pos, t1: target, t: 0, secs };
    this.held = { p: pos.clone(), t: target.clone() };
  }

  /** A click at screen point (x, y): in the section, the room under it (`onRoom`); elsewhere, a drum seen from
   *  outside opens her plan. */
  click(x, y, canvas) {
    if (!this.on || this.lens === 'wheel') return;
    const r = canvas.getBoundingClientRect();
    _ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(_ndc, this.camera);
    if (this.lens === 'side') {
      const hit = this.ray.intersectObjects(this.tiles.children.filter((o) => o.isMesh), false)[0];
      this.pick(hit?.object.userData.room ?? null);
      this.onRoom?.(hit?.object.userData.room ?? null, x, y);
      return;
    }
    const halves = this.C.drums?.halves;
    if (!halves) return;
    const planes = this.planes.filter((pl) => Math.abs(pl.constant) < FAR / 2);
    // The nearest thing under the mouse must be a drum's outside, not her hull in front of it.
    let root = this.C.obj;
    while (root.parent) root = root.parent;
    const hit = this.ray.intersectObject(root, true).find((h) => h.object.visible && h.object.type === 'Mesh' && !h.object.userData.noFocus && planes.every((pl) => h.object.material?.userData?.uncut || pl.distanceToPoint(h.point) >= 0));
    let hid = null;
    for (let o = hit?.object; o; o = o.parent) if (o.userData.drum) hid = o.userData.drum;
    if (hid) this.setLevel(this.levelOf(`drum-${hid}`));
  }

  /** Brightens the section's tile for room `id` (its card is open), and lets the last one go back. */
  pick(id) {
    for (const o of this.tiles?.children ?? []) if (o.isMesh) o.material.opacity = o.userData.room === id ? 0.42 : o.userData.base;
  }

  /** The section's tiles: each walkable or sealed compartment the cut shows (the cut passes through it, or nothing
   *  nearer the cut covers it), a flat pane on the cut tinted by what it is for, with a bright edge, as FTL draws its
   *  rooms. Click one for its card. Drum rooms are not here: the drums have their own plan (wheel.mjs). */
  buildTiles(side = 1) {
    const C = this.C, g = new THREE.Group(), cx = side > 0 ? this.sectionAt.port : this.sectionAt.stbd;
    g.name = `section-tiles-${side > 0 ? 'port' : 'starboard'}`;
    // The rooms on the half kept, nearest the cut first.
    const cand = C.labels.filter((l) => !l.c.drum && l.c.x && l.c.z && (side > 0 ? l.c.x[0] < cx : l.c.x[1] > cx) && l.y1 > l.y0).sort((a, b) => (side > 0 ? b.c.x[1] - a.c.x[1] : a.c.x[0] - b.c.x[0]));
    const taken = [];
    const area = (a) => (a.z[1] - a.z[0]) * (a.y[1] - a.y[0]);
    const over = (a, b) => Math.max(0, Math.min(a.z[1], b.z[1]) - Math.max(a.z[0], b.z[0])) * Math.max(0, Math.min(a.y[1], b.y[1]) - Math.max(a.y[0], b.y[0]));
    let ys = 0, n = 0;
    for (const l of cand) {
      const box = { z: l.c.z, y: [l.y0, l.y1] };
      if (taken.reduce((s, t) => s + over(box, t), 0) > area(box) * 0.5) continue;
      taken.push(box);
      const w = l.c.z[1] - l.c.z[0], h = l.y1 - l.y0;
      const color = SYSTEMS[l.c.system]?.[0] ?? '#ffffff';
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY((side * Math.PI) / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: l.c.access === 'sealed' ? 0.1 : 0.16, depthWrite: false, toneMapped: false }));
      pane.position.set(cx + side * 0.06, (l.y0 + l.y1) / 2, (l.c.z[0] + l.c.z[1]) / 2);
      pane.userData.room = l.c.id;
      pane.userData.base = pane.material.opacity;
      pane.renderOrder = 2;
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w - 0.15, h - 0.15).rotateY((side * Math.PI) / 2)), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.75, toneMapped: false }));
      edge.position.copy(pane.position).setX(cx + side * 0.08);
      edge.userData.noFocus = true;
      g.add(pane, edge);
      ys += (l.y0 + l.y1) / 2;
      n++;
    }
    g.userData.mid = n ? ys / n : 0;
    g.visible = false;
    C.frame.add(g);
    return g;
  }

  updatePlanes() {
    const f = this.C.frame;
    f.updateMatrixWorld(true);
    this.planes[0].copy(this.localH).applyMatrix4(f.matrixWorld);
    this.planes[1].copy(this.localS).applyMatrix4(f.matrixWorld);
  }

  /** Stops keeping anything in the middle: the camera stays where it is, and is yours to move. */
  unfollow() {
    this.follow = null;
    this.followBy = null;
    this.glide = null;
  }

  /** Double-click at screen point (x, y): what is under it becomes the middle of the view, followed as it moves. On her,
   *  the point clicked (it moves with her); on anything else, that thing. The camera glides there over `CAM.glide` s,
   *  closing to a distance that suits its size. */
  focusAt(x, y, canvas) {
    const r = canvas.getBoundingClientRect();
    _ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(_ndc, this.camera);
    let root = this.C.obj;
    while (root.parent) root = root.parent;
    const planes = this.planes.filter((pl) => Math.abs(pl.constant) < FAR / 2);
    const hit = this.ray.intersectObject(root, true).find((h) => h.object.visible && !h.object.userData.noFocus && h.object.type !== 'Points' && h.object.type !== 'Sprite' && planes.every((pl) => pl.distanceToPoint(h.point) >= 0));
    if (!hit) return false;
    // Hers, or which thing of the world: the child of the scene (or of its world group) it belongs to.
    let o = hit.object, mine = false;
    for (let q = o; q; q = q.parent) if (q === this.C.obj) mine = true;
    let size;
    if (mine) {
      const local = this.C.frame.worldToLocal(hit.point.clone());
      this.follow = () => this.C.frame.localToWorld(_f.copy(local));
      size = 40 * this.k;
    } else {
      while (o.parent && o.parent !== root && !o.parent.userData.world && o.parent.name !== 'world') o = o.parent;
      const sphere = new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere());
      const off = hit.point.clone().sub(o.getWorldPosition(_r));
      const thing = o;
      this.follow = () => thing.getWorldPosition(_f).add(off.length() < sphere.radius * 0.5 ? off : _r.set(0, 0, 0));
      size = Math.max(15, Math.min(sphere.radius * 3, 2000));
    }
    this.followBy = 'cam';
    this.glide = { from: this.controls.target.clone(), dist0: this.camera.position.distanceTo(this.controls.target), dist: Math.max(this.controls.minDistance * 1.5, size), t: 0 };
    return true;
  }

  /** The keys held (`input.keys`): W A S D or the arrows move the middle of the view across the screen, faster the
   *  further out you are; Q and E move it down and up. Moving it lets go of anything followed. */
  move(dt, keys) {
    if (!keys?.size) return;
    const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
    const fwd = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), side = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), up = k('KeyE', 'PageUp') - k('KeyQ', 'PageDown');
    if (!fwd && !side && !up) return;
    if (this.lens === 'wheel') return; // the plan stands still
    this.unfollow();
    this.swing = null;
    const cam = this.camera, U = cam.up;
    if (this.lens === 'side') {
      // Side on, W and S move the view up and down her (not into her), A and D along her, Q and E in and out.
      cam.getWorldDirection(_f);
      _r.crossVectors(_f, U).normalize();
      const d = cam.position.distanceTo(this.controls.target), v = d * Math.tan(THREE.MathUtils.degToRad(SIDE.fov) / 2) * 1.6 * Math.min(dt, 0.1);
      _p.set(0, 0, 0).addScaledVector(U, fwd * v).addScaledVector(_r, side * v);
      cam.position.add(_p);
      this.controls.target.add(_p);
      if (up) cam.position.sub(this.controls.target).multiplyScalar(1 - up * Math.min(dt, 0.1) * 1.2).add(this.controls.target);
      return;
    }
    cam.getWorldDirection(_f);
    _f.addScaledVector(U, -_f.dot(U));
    if (_f.lengthSq() < 1e-6) _f.set(0, 0, -1).applyQuaternion(cam.quaternion).addScaledVector(U, -_f.dot(U));
    _f.normalize();
    _r.crossVectors(_f, U).normalize();
    const v = cam.position.distanceTo(this.controls.target) * CAM.pan * Math.min(dt, 0.1);
    _p.set(0, 0, 0).addScaledVector(_f, fwd * v).addScaledVector(_r, side * v).addScaledVector(U, up * v);
    cam.position.add(_p);
    this.controls.target.add(_p);
  }

  /** Follows the ship (the camera and its target move with her, so she stays where you put her), re-cuts, re-labels.
   *  `you` is where you stand, in the ship's frame; `keys` the keys held (the free camera's W A S D). */
  frame(dt, you, keys = null) {
    const C = this.C;
    C.obj.updateMatrixWorld(true);
    const at = C.obj.getWorldPosition(_p);
    const d = at.clone().sub(this.last);
    this.camera.position.add(d);
    this.controls.target.add(d);
    this.last.copy(at);
    this.move(dt, keys);
    // Following someone (ship-view.mjs) or something double-clicked: the target on them, the camera kept where it was
    // against them; a double-click glides there first, closing to its distance.
    const f = this.follow?.();
    if (this.swing) {
      // Swinging to the section's or a drum's fixed view, in her frame (so she can turn and fly meanwhile).
      const s = this.swing, fr = C.frame;
      s.t = Math.min(1, s.t + dt / s.secs);
      const e = s.t * s.t * (3 - 2 * s.t);
      fr.updateMatrixWorld(true);
      this.camera.position.copy(fr.localToWorld(_p.lerpVectors(s.p0, s.p1, e)));
      this.controls.target.copy(fr.localToWorld(_r.lerpVectors(s.t0, s.t1, e)));
      this.camera.up.set(0, 1, 0).applyQuaternion(C.obj.quaternion);
      this.camera.lookAt(this.controls.target);
      if (s.t >= 1) this.swing = null;
    } else if (this.lens === 'wheel' && this.held) {
      // Held off her bow on the drum's axis, in her frame, however she moves.
      C.frame.updateMatrixWorld(true);
      this.camera.position.copy(C.frame.localToWorld(_p.copy(this.held.p)));
      this.controls.target.copy(C.frame.localToWorld(_r.copy(this.held.t)));
      this.camera.up.set(0, 1, 0).applyQuaternion(C.obj.quaternion);
    } else if (f && this.glide) {
      const g = this.glide;
      g.t = Math.min(1, g.t + dt / CAM.glide);
      const e = g.t * g.t * (3 - 2 * g.t);
      const dir = _r.copy(this.camera.position).sub(this.controls.target).normalize();
      this.controls.target.lerpVectors(g.from, f, e);
      this.camera.position.copy(this.controls.target).addScaledVector(dir, g.dist0 + (g.dist - g.dist0) * e);
      if (g.t >= 1) this.glide = null;
    } else if (f) {
      if (this.closing) {
        // Coming in close the first time: the same bearing, 28 m off (scaled to the ship).
        const dir = this.camera.position.clone().sub(this.controls.target).normalize();
        this.camera.position.copy(f).addScaledVector(dir, Math.max(10, 28 * this.k));
        this.closing = false;
      } else this.camera.position.add(_p.copy(f).sub(this.controls.target));
      this.controls.target.copy(f);
    }
    // The controls hold the camera where they put it; held still for a drum, or while it swings, they keep out.
    if (!this.swing && this.lens !== 'wheel') this.controls.update();
    else this.camera.lookAt(this.controls.target);
    this.updatePlanes();
    if (you) this.pin.position.copy(you);
    this.pin.rotation.y += dt * 1.5;
    // The pin keeps the same size on screen however far out you zoom.
    this.pin.scale.setScalar(Math.max(Math.min(1, this.k * 3), this.camera.position.distanceTo(this.controls.target) / 70)); // (a smaller pin aboard a small ship)
    this.camera.updateMatrixWorld();
    const lv = this.levels[this.level];
    const w = this.labelsEl.clientWidth, h = this.labelsEl.clientHeight;
    for (const t of this.tags) {
      let show = false;
      if (lv.cut !== undefined) show = t.y0 <= lv.cut && t.y1 >= lv.cut - 0.5;
      // Side on (the section) shows no names: the tiles are tinted by what each room is for, and a click gives its card.
      if (show) {
        _p.copy(t.at);
        if (lv.section) _p.x = Math.min(_p.x, 0);
        C.frame.localToWorld(_p).project(this.camera);
        show = _p.z < 1 && Math.abs(_p.x) < 1.05 && Math.abs(_p.y) < 1.05;
        if (show) t.el.style.transform = `translate(${((_p.x + 1) / 2) * w}px, ${((1 - _p.y) / 2) * h}px) translate(-50%, -50%)`;
      }
      t.el.hidden = !show;
    }
  }
}

/** Where the section cuts her, each side (m across, her frame): just inside the rooms off her centreline (the nearest
 *  room edge either side of the middle, beyond the passages, and 0.2 m in, through the wall, its skirting and coving,
 *  so that wall goes with the cut). A ship with nothing off the middle is cut down it. */
function sectionCuts(L) {
  let port = -Infinity, stbd = Infinity;
  for (const c of L.compartments ?? []) {
    if (c.drum || !c.x) continue;
    if (c.x[1] < -0.5) port = Math.max(port, c.x[1]);
    if (c.x[0] > 0.5) stbd = Math.min(stbd, c.x[0]);
  }
  return { port: Number.isFinite(port) ? port - 0.2 : 0, stbd: Number.isFinite(stbd) ? stbd + 0.2 : 0 };
}

function colourOf(c) {
  return SYSTEMS[c.system]?.[0] ?? '#ffffff';
}

/** "You are here": a glowing pin standing on the deck, tall enough to see from a kilometre off. */
function makePin() {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.5, 4), m);
  cone.rotation.x = Math.PI;
  cone.position.y = 5;
  g.add(cone);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.2, 6), m);
  stem.position.y = 1.6;
  g.add(stem);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.12, 6, 20), m);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.1;
  g.add(ring);
  return g;
}
