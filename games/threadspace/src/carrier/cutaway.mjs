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
const CAM = { pan: 0.9, glide: 0.6, maxFar: 6000 };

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
      { id: 'section', name: 'Lengthwise section', section: true }
    ];
    this.level = 0; // the whole ship, uncut: a deck is cut only when you pick it
    this.localH = new THREE.Plane(new THREE.Vector3(0, -1, 0), FAR);
    this.localS = new THREE.Plane(new THREE.Vector3(-1, 0, 0), FAR);
    this.planes = [new THREE.Plane(), new THREE.Plane()];
    C.clipPlanes = this.planes; // for what comes aboard later (crew.mjs)
    const seen = new Set();
    C.obj.traverse((o) => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (seen.has(m) || m.userData.uncut) continue; // `uncut`: drawn whole through the cut (damage.mjs's marker)
        seen.add(m);
        m.clippingPlanes = this.planes;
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

  enter() {
    const C = this.C;
    this.on = true;
    C.obj.updateMatrixWorld(true);
    const at = C.obj.getWorldPosition(new THREE.Vector3());
    this.last = at.clone();
    // Start above the starboard quarter, looking down at the ship.
    const off = new THREE.Vector3(170, 210, 170).multiplyScalar(this.k).applyQuaternion(C.obj.quaternion);
    this.camera.position.copy(at).add(off);
    this.camera.up.set(0, 1, 0).applyQuaternion(C.obj.quaternion);
    this.controls.target.copy(at);
    this.controls.enabled = true;
    this.controls.update();
    for (const m of C.hull) (m.material.side = THREE.DoubleSide), (m.material.needsUpdate = true);
    C.overlay.visible = true;
    this.labelsEl.hidden = false;
    this.pin.visible = true;
    this.setLevel(this.level);
  }

  /** The next frame that follows someone (`follow`, a function giving their world point) comes in close to them. */
  closeIn() {
    this.closing = true;
  }

  exit() {
    this.on = false;
    this.follow = null;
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
    this.level = Math.max(0, Math.min(this.levels.length - 1, i));
    const lv = this.levels[this.level];
    this.localH.constant = lv.cut ?? FAR;
    this.localS.constant = lv.section ? 0 : FAR;
    this.updatePlanes();
    return lv;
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
    this.unfollow();
    const cam = this.camera, U = cam.up;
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
    if (f && this.glide) {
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
    this.controls.update();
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
      else if (lv.section) show = t.c.access === 'sealed' || t.c.system === 'hangar' || t.c.id === 'bridge' || t.c.id === 'eng-control';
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
