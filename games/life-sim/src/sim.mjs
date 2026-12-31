// One Sim: a body from a character template, its animation mixer, walking a path, and using things in the flat.
// With `freeWill` on, an idle Sim picks something to do on its own after a few seconds (The Sims' "free will").
import * as THREE from 'three';
import { Face } from './face.mjs';

const TURN_SPEED = 8;
// Round 19: a clip that needs another played once before it loops (kneeling down first: characters.mjs).
// Round 24: a chair that slides out from under its table, and how fast (metres a second).
const CHAIR = /Chair|Stool/, SLIDE = 0.9;
const LEAD_IN = { Kneel_Work: 'Kneel_Down' };

// Round 18: a pose laid over the playing clip, joint by joint: [bone slot, axis, degrees]. The axis is in the Sim's
// own frame (x: their left, y: up their body, z: the way they face), or 'self' (a twist round the bone's own length).
// Each bone turns from where the clip and the bones before it left it, so a pose keeps the clip's breathing.
export const POSES = {
  // Asleep on their back: knees a little up, feet relaxed, one hand on the tummy, the head on the pillow, turned aside.
  sleep: [
    ['leftUpperLeg', [1, 0, 0], -14], ['rightUpperLeg', [1, 0, 0], -8], ['leftUpperLeg', [0, 0, 1], 5], ['rightUpperLeg', [0, 0, 1], -6],
    ['leftLowerLeg', [1, 0, 0], 22], ['rightLowerLeg', [1, 0, 0], 12],
    ['leftFoot', [1, 0, 0], 30], ['rightFoot', [1, 0, 0], 34],
    ['leftUpperArm', [1, 0, 0], -12], ['leftUpperArm', [0, 0, 1], 18], ['leftLowerArm', [1, 0, 0], -16],
    ['rightLowerArm', [1, 0, 0], -62], ['rightUpperArm', 'self', -80], ['rightUpperArm', [1, 0, 0], -8],
    ['neck', [1, 0, 0], 12], ['head', [1, 0, 0], 10], ['head', [0, 1, 0], 22]
  ]
};
// Asleep on a pillow `lift` metres above the mattress: the neck and head bend forward just enough to rest on it.
function sleepPose(lift, side) {
  const bend = THREE.MathUtils.clamp((Math.atan2(lift, 0.26) * 180) / Math.PI, 8, 40);
  const pose = POSES.sleep.map(([bone, axis, deg]) => [bone, axis, axis[0] === 1 && bone === 'neck' ? bend * 0.55 : axis[0] === 1 && bone === 'head' ? bend * 0.45 : deg]);
  return side ? mirrored(pose) : pose;
}
// The other side of a bed lies the other way round: left for right, and turns about up and forward reversed.
const mirrored = (pose) => pose.map(([bone, axis, deg]) => [
  bone.replace(/^left|^right/, (m) => (m === 'left' ? 'right' : 'left')),
  axis,
  axis === 'self' || axis[0] === 0 ? -deg : deg
]);
// How far the hips' bone sits above the mattress on their back, and the top of the head beyond the head's bone.
const HIP_LIFT = 0.1, CROWN = 0.21;
// The sit clips put the hips this far behind where the Sim stood, and the seat of the trousers this high.
// A seated thigh's length, from the hips' bone to just past the knee.
const SIT_HIPS = 0.29, SIT_BOTTOM = 0.41, SIT_KNEES = 0.38;
const RAY = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0);
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _g = new THREE.Quaternion();

// Round 19: turn bone `b` in the world so that its direction `from` points along `to` (both unit, world).
function aimBone(b, from, to) {
  const q = new THREE.Quaternion().setFromUnitVectors(from, to).multiply(b.getWorldQuaternion(new THREE.Quaternion()));
  b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
  b.updateMatrixWorld(true);
}
const at = (o) => o.getWorldPosition(new THREE.Vector3());
// Round 19: an arm reaching a point: shoulder, elbow and wrist as a triangle of the arm's own lengths, the elbow bent
// towards `pole` (world), then the upper arm and the forearm aimed along it.
function reach(up, low, hand, target, pole) {
  const S = at(up), E = at(low), a = S.distanceTo(E), b = E.distanceTo(at(hand));
  const toT = target.clone().sub(S), dir = toT.clone().normalize();
  const d = THREE.MathUtils.clamp(toT.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3);
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const cos = (a * a + d * d - b * b) / (2 * a * d), sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  const elbow = S.clone().addScaledVector(dir, a * cos).addScaledVector(side, a * sin);
  aimBone(up, E.sub(S).normalize(), elbow.clone().sub(S).normalize());
  aimBone(low, at(hand).sub(elbow).normalize(), target.clone().sub(elbow).normalize());
}
// A hand's finger chains (Rocketbox: Finger0 is the thumb, 1 to 4 the index to the little finger, three joints each).
function fingersOf(hand) {
  const chains = [];
  for (const base of hand.children.filter((c) => c.isBone)) {
    const chain = [];
    for (let b = base; b; b = b.children.find((c) => c.isBone)) chain.push(b);
    chains.push(chain);
  }
  return chains;
}
let nextId = 1;

// A soft dark disc under each Sim, instead of drawing every body again into the sun's shadow map.
let blobGeo, blobMat;
function blob() {
  if (!blobGeo) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 31);
    grad.addColorStop(0, 'rgba(0,0,0,0.45)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    blobGeo = new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2);
    blobMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  }
  const m = new THREE.Mesh(blobGeo, blobMat);
  m.matrixAutoUpdate = false;
  return m;
}

// Round 24: a chair drawn `out` metres back from where it stands (0: under its table). Returns how far out it is.
const _slid = new THREE.Matrix4();
function pull(item, out) {
  item.home ??= item.instances.map(([mesh, i]) => { const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); return m; });
  const dx = -Math.sin(item.facing) * out, dz = -Math.cos(item.facing) * out;
  item.instances.forEach(([mesh, i], k) => {
    _slid.copy(item.home[k]);
    (_slid.elements[12] += dx), (_slid.elements[14] += dz);
    mesh.setMatrixAt(i, _slid), (mesh.instanceMatrix.needsUpdate = true);
  });
  item.held?.position.copy(item.obj.position).add(new THREE.Vector3(dx, 0, dz));
  return (item.out = out);
}
// A hand on the top of its back, at the end nearer them (`s`: which side of it they stand).
function holdBack(item, s) {
  item.held ??= new THREE.Object3D();
  item.held.rotation.y = item.obj.rotation.y;
  pull(item, item.out ?? 0);
  return {
    object: item.held, states: ['acting'], fade: 0.3,
    hands: [{ side: s > 0 ? 'right' : 'left', at: [s * (item.half.x + 0.02), item.half.y * 2 + 0.035, -item.half.z + 0.03], pole: [s > 0 ? -0.5 : 0.5, -1, -0.5], fingers: [-s, -0.35, 0], palm: [-s * 0.35, -1, 0], curl: 48, thumb: 30 }]
  };
}

export class Sim {
  constructor(body, home, { shadowMap = false } = {}) {
    this.id = nextId++;
    this.body = body;
    this.home = home;
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.group.add(body.outer);
    body.outer.traverse((o) => {
      if (o.isMesh) o.castShadow = shadowMap;
    });
    this.blob = shadowMap ? null : blob();
    this.mixer = new THREE.AnimationMixer(body.outer);
    this.actions = Object.fromEntries(Object.entries(body.clips).map(([n, c]) => [n, this.mixer.clipAction(c)]));
    this.walkSpeed = body.clips.Walk_Loop.userData.speed || 1.1;
    // The walk to use (game/life.mjs: a slow one when tired or sad); its speed comes with it.
    this.walkClip = 'Walk_Loop';
    this.face = new Face(body.outer, body.faceTable);
    this.head = body.outer.getObjectByName('ls_head');
    // Set from the Faces panel for your Sim; otherwise the face follows what the Sim is doing.
    this.moodOverride = null;
    this.talkOverride = false;
    this.talkTimer = 0;
    this.state = 'idle';
    this.path = [];
    this.chair = null; // the chair pulled out for them (approach), and those on their way back in
    this.tidying = [];
    this.idleFor = 0;
    this.freeWill = false;
    this.current = null;
    this.onDone = null;
    this.mixer.addEventListener('finished', () => {
      const done = this.onDone;
      this.onDone = null;
      done?.();
    });
    this.play('Idle_Loop', { fade: 0 });
  }

  get position() {
    return this.group.position;
  }

  play(name, { once = false, fade = 0.25, timeScale = 1, then = null } = {}) {
    // A clip still loading (mocap.mjs loads most in the background): stand for a moment instead.
    if (!this.actions[name] && this.body.clips[name]) this.actions[name] = this.mixer.clipAction(this.body.clips[name]);
    if (!this.actions[name]) {
      this.play('Idle_Loop', { fade });
      this.onDone = null;
      this.standIn = once ? { left: 2, then } : null;
      return;
    }
    this.standIn = null;
    const next = this.actions[name];
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.timeScale = timeScale;
    next.enabled = true;
    if (this.current && this.current !== next && fade > 0) next.crossFadeFrom(this.current, fade, false).play();
    else {
      if (this.current && this.current !== next) this.current.stop();
      next.play();
    }
    this.current = next;
    this.onDone = then;
  }

  // Walk somewhere (getting up first if sitting or lying), then run `then`.
  goTo(point, then = null) {
    this.leave(() => this.walk(point, then));
  }

  walk(point, then) {
    this.path = this.home.grid.path(this.position, point);
    // Round 24: out from between a chair and its table by the side, not through either.
    const c = this.chair;
    if (c?.up && this.position.distanceTo(c.seat.stand) < 0.2 && point.distanceTo(c.seat.stand) > 0.2) {
      c.want = c.seat.back;
      this.path = [c.seat.side.clone(), ...this.home.grid.path(c.seat.side, point)];
    }
    this.afterWalk = then;
    this.state = 'walk';
    // Round 20: nobody runs for a few steps.
    const far = this.path.reduce((sum, p, i) => sum + p.distanceTo(i ? this.path[i - 1] : this.position), 0);
    const wants = this.walkClip === 'mc_jog' && far < 3.5 ? 'Walk_Loop' : this.walkClip;
    const clip = this.body.clips[wants] ? wants : 'Walk_Loop';
    this.walkSpeed = this.body.clips[clip].userData.speed || 1.1;
    this.stride = clip;
    this.held = false;
    this.play(clip, { fade: 0.2 });
  }

  // Reserve the thing now (so nobody else heads for it), get up from the last one, then go and use it.
  // `how` (game/life.mjs): the game directs it — `how.clip` plays until the game calls finish(), and `how.started()`
  // runs when the Sim gets there and begins. Without it, the spike's own timing and moods.
  use(item, how = null) {
    if (item.user && item.user !== this) return false;
    if (item === this.using && !how) return true;
    item.user = this;
    this.leave(() => {
      this.how = how;
      this.using = item;
      item.user = this;
      this.label = item.use.label;
      this.approach(item);
    });
    return true;
  }

  // To where a thing is used from, facing it, and begin. Round 24: a chair tucked in under a table (ground.mjs `seatOf`)
  // is pulled out from beside it, stepped in front of, and slid in again with them on it.
  approach(item) {
    // (Called away while the chair slid: nobody sits down on it.)
    const begin = () => this.using === item && this.perform(item), grid = this.home.grid;
    const seat = CHAIR.test(item.name) && item.instances && (this.how?.act ?? item.use.act) === 'sit' ? this.chair?.item === item ? this.chair.seat : grid.seatOf(item) : null;
    if (!seat) {
      const at = grid.standFor?.(item) ?? item;
      return this.walk(at.spot, () => this.turnTo(at.facing, begin));
    }
    const sitDown = () => this.turnTo(item.facing, () => ((this.state = 'acting'), this.slide(seat.d, false, begin)));
    // Up from it a moment ago, and sitting down again.
    if (this.chair?.item === item && this.position.distanceTo(seat.stand) < 0.2) return (this.chair.up = false), sitDown();
    const from = seat.pull ?? seat.side;
    this.walk(from, () => {
      this.tidy();
      item.mover = this;
      const c = (this.chair = { item, seat, want: 0, carry: false, then: null, up: false });
      this.turnTo(Math.atan2(seat.stand.x - seat.side.x, seat.stand.z - seat.side.z), () => {
        this.state = 'acting';
        if (seat.pull) this.grip(holdBack(item, seat.hand));
        const out = () => {
          this.ungrip();
          (this.path = [...(seat.pull ? [seat.side.clone()] : []), seat.stand.clone()]), (this.afterWalk = sitDown), (this.state = 'walk');
          this.play(this.stride ?? 'Walk_Loop', { fade: 0.15 });
        };
        // (A moment to take hold of it.)
        if (seat.pull) (c.wait = 0.35), (c.go = () => this.slide(seat.back, false, out));
        else this.slide(seat.back, false, out);
      });
    });
  }

  // The chair to `want` metres out from the table; `carry`: with them on it. `then` once it is there.
  slide(want, carry, then = null) {
    Object.assign(this.chair, { want, carry, then });
  }

  // Done with the chair: it goes back in under the table.
  tidy() {
    const item = this.chair?.item;
    this.chair = null;
    if (item && item.out && !this.tidying.includes(item)) this.tidying.push(item);
  }

  chairTick(dt) {
    for (const item of [...this.tidying]) {
      // (Someone else is pulling it out by now: it is theirs to move.)
      if (item.gone || item.mover !== this || !pull(item, Math.max(0, item.out - SLIDE * dt))) this.tidying.splice(this.tidying.indexOf(item), 1);
    }
    const c = this.chair;
    if (!c) return;
    const { item, seat } = c, seated = ['sit', 'standing-up'].includes(this.state), away = Math.hypot(this.position.x - seat.stand.x, this.position.z - seat.stand.z);
    if (item.gone || item.mover !== this) return void (this.chair = null);
    // Up without getting up (sent off somewhere, or called away): the chair is let go of.
    if (c.sat && !seated) {
      if (away < 0.9) this.position.addScaledVector(seat.fwd, item.out - seat.d);
      Object.assign(c, { sat: false, up: true, want: seat.d, carry: false, then: null });
    }
    // Sat down: in to the table with them on it.
    if (this.state === 'sit' && !c.sat && (c.settle = (c.settle ?? 0) + dt) > (this.body.clips.Sitting_Enter?.duration ?? 1)) (c.sat = true), this.slide(0, true);
    if (c.go && (c.wait -= dt) <= 0) {
      const go = c.go;
      c.go = null;
      if (this.state === 'acting') go();
    }
    if (item.out !== c.want) {
      const was = item.out ?? 0, now = was + THREE.MathUtils.clamp(c.want - was, -SLIDE * dt, SLIDE * dt);
      pull(item, now);
      if (c.carry) this.position.addScaledVector(seat.fwd, was - now);
    }
    if ((item.out ?? 0) === c.want && c.then) {
      const then = c.then;
      c.then = null;
      then();
    }
    // Called off on the way to it, or walked away from it.
    if (c.sat || seated || this.chair !== c) return;
    if (c.up ? away > 0.45 : this.using !== item && away > 0.45) this.tidy();
    else if (!c.up && this.using !== item) Object.assign(c, { up: true, want: Math.max(seat.d, item.out ?? 0), carry: false, then: null, settle: 0 });
  }

  // The face that goes with an activity: chores neutral, treats and dancing happy, a meeting means talking.
  feel(item) {
    const label = item?.use?.label ?? '';
    const r = Math.random();
    this.chatty = /Meeting|bench|Relax|Watch TV/.test(label);
    this.face.mood =
      item?.use?.act === 'sleep' ? 'asleep'
      : item?.use?.act === 'dance' || item?.use?.act === 'splash' || /flowers|ducks|snack|Eat/.test(label) ? 'happy'
      : /Work|papers|file/i.test(label) ? (r < 0.15 ? 'sleepy' : r < 0.25 ? 'angry' : 'neutral')
      : r < 0.45 ? 'happy' : r < 0.55 ? 'surprised' : r < 0.65 ? 'sad' : 'neutral';
  }

  perform(item) {
    const how = this.how;
    const act = how?.act ?? item.use.act;
    this.state = act;
    if (how) {
      if (act === 'sit') this.sitOn(item), this.play('Sitting_Enter', { once: true, fade: 0.15, then: () => this.play(how.clip ?? 'Sitting_Idle_Loop', { fade: 0.3 }) });
      else if (act === 'sleep') this.lieDown(item);
      else if (act === 'splash') this.splashAbout();
      else if (act === 'hop') this.hopAlong(item);
      else if (LEAD_IN[how.clip] && this.body.clips[LEAD_IN[how.clip]]) this.play(LEAD_IN[how.clip], { once: true, fade: 0.3, then: () => this.state === act && this.play(how.clip, { fade: 0.2 }) });
      else this.play(how.clip ?? (act === 'dance' ? 'Dance_Loop' : 'Interact'), { fade: 0.3 });
      how.started?.();
      return;
    }
    this.feel(item);
    if (act === 'sit') this.sitOn(item), this.play('Sitting_Enter', { once: true, fade: 0.15, then: () => this.play('Sitting_Idle_Loop', { fade: 0.3 }) });
    else if (act === 'sleep') this.lieDown(item);
    else if (act === 'dance') this.play('Dance_Loop', { fade: 0.3 });
    else if (act === 'splash') this.splashAbout();
    else if (act === 'hop') this.hopAlong(item);
    else if (act === 'pickup') this.play('PickUp_Table', { once: true, then: () => this.finish() });
    else this.play('Interact', { once: true, then: () => this.play('Interact', { once: true, fade: 0.1, then: () => this.finish() }) });
  }

  // Round 18: splashing in a puddle: a jump with both feet, again and again.
  // `splashes` counts the landings (the page throws up water at each one, page.mjs `splashTick`).
  splashAbout() {
    const jump = () => {
      if (this.state !== 'splash') return;
      this.play('Jump_Start', { once: true, fade: 0.12, timeScale: 1.2, then: () => {
        if (this.state !== 'splash') return;
        this.splashes = (this.splashes ?? 0) + 1;
        this.play('Jump_Land', { once: true, fade: 0.06, then: jump });
      } });
    };
    jump();
  }

  // Round 21: hopscotch (little.mjs `HOPS`, in the thing's `use.hops`): a jump from each row of squares to the next, up to the end, a turn, and back.
  // `hopping` is the jump under way, moved along in update().
  hopAlong(item) {
    const a = item.obj.rotation.y, front = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), mid = item.obj.position;
    const rows = item.use.hops.rows.length, at = (r) => mid.clone().addScaledVector(front, (rows / 2 - 0.5 - r) * item.use.hops.step).setY(0);
    let r = -1, way = 1;
    const next = () => {
      if (this.state !== 'hop') return;
      if (r + way < -1 || r + way > rows) {
        way = -way;
        this.play('Idle_Loop', { fade: 0.2 });
        this.hopping = { turn: Math.PI, t: 0, length: 0.7, then: next };
        return;
      }
      r += way;
      const from = this.group.position.clone(), to = at(r).setY(from.y), length = (this.body.clips.Jump_Start?.duration ?? 0.6) / 1.35;
      this.hopping = { from, to, t: 0, length };
      this.play('Jump_Start', { once: true, fade: 0.08, timeScale: 1.35, then: () => {
        if (this.state !== 'hop') return;
        this.group.position.copy(to), (this.hopping = null);
        this.hops = (this.hops ?? 0) + 1;
        this.play('Jump_Land', { once: true, fade: 0.06, timeScale: 1.6, then: next });
      } });
    };
    next();
  }

  // No sleeping clip in the free library: lie the standing idle down on the mattress, slowed to breathing.
  // The body's up runs to the headboard, its face to the ceiling. Round 18: posed asleep (POSES.sleep, the other way
  // round on a double bed's second side), and laid on the bed's measured mattress with the head on the pillow, short of
  // the headboard (world.mjs `lieProfile`); a bed with no measurements keeps the old fixed numbers.
  lieDown(item) {
    const { head, feet, top, lie } = item.bed;
    const faceUp = new THREE.Vector3(0, 1, 0);
    const left = new THREE.Vector3().crossVectors(head, faceUp);
    this.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(left, head, faceUp));
    this.group.position.copy(feet).setY(lie ? lie.mattress + HIP_LIFT : top * 0.78 + 0.1);
    this.play('Idle_Loop', { fade: 0, timeScale: 0.35 });
    this.hold(sleepPose(lie ? lie.pillow - lie.mattress : 0.1, item.side), 'sleep');
    if (lie) this.settleInBed(item.bed);
    this.settleHair();
  }

  // Round 18: sitting on what is really there. The sit clips sit down at a fixed height a fixed way behind the Sim, so a
  // deep sofa had them perched on its front edge above the cushion. Rays down onto the thing along the Sim's line find
  // the seat's height and its backrest; the Sim slides back and down onto it while sitting down, and out again while
  // getting up (update()).
  sitOn(item) {
    this.seat = null;
    const list = item.instances, meshes = list?.map(([m]) => m);
    if (!meshes?.length) return;
    const fwd = new THREE.Vector3(Math.sin(item.facing), 0, Math.cos(item.facing)), from = this.position.clone();
    // Round 26: how far before the seat's own spot they stand (ground.mjs `standFor`): slid back over with the rest.
    const lead = this.chair ? 0 : THREE.MathUtils.clamp(from.clone().sub(item.spot).dot(fwd), 0, 0.34);
    from.addScaledVector(fwd, -lead);
    const across = new THREE.Vector3(fwd.z, 0, -fwd.x);
    // The highest of three rays across the seat: one down the middle can fall into the seam between two cushions.
    const top = (along) => {
      let y = null;
      for (const side of [-0.15, 0, 0.15]) {
        RAY.set(from.clone().addScaledVector(fwd, along).addScaledVector(across, side).setY(3), DOWN);
        const hit = RAY.intersectObjects(meshes, false).find((h) => list.some(([m, i]) => m === h.object && i === h.instanceId));
        if (hit && (y === null || hit.point.y > y)) y = hit.point.y;
      }
      return y;
    };
    const seatY = top(-SIT_HIPS);
    if (seatY === null || seatY > 0.8) return;
    // The seat's front edge, and the backrest's face: going back from where the Sim stands, the first place with
    // something under it, and the first place well above the seat. Sit back until the knees are just over the front
    // edge (a deep sofa), but not into the backrest (a dining chair stays as it was).
    let front = null, back = null;
    for (let a = 0.1; a > -1.2 && back === null; a -= 0.025) {
      const y = top(a);
      if (front === null && y !== null) front = a;
      if (y !== null && y > seatY + 0.2) back = a;
    }
    const hips = Math.max((front ?? 0) - SIT_KNEES, back === null ? -SIT_HIPS : back + 0.15);
    const shift = THREE.MathUtils.clamp(hips + SIT_HIPS, -0.5, 0.05);
    const y = top(-SIT_HIPS + shift) ?? seatY;
    const dy = THREE.MathUtils.clamp(y + 0.008 - SIT_BOTTOM, -0.25, 0.25);
    const dur = this.body.clips.Sitting_Enter?.duration ?? 1;
    this.seat = { offset: fwd.multiplyScalar(shift - lead).setY(dy), k: 0, dir: 1, dur };
    // A seat higher than the clip's: the thighs slope down, the shins stay upright and the toes point, so the feet
    // still reach the floor. Faded in and out with the slide.
    if (dy > 0.02) {
      const t = (Math.asin(Math.min(dy, 0.18) / 0.45) * 180) / Math.PI;
      this.hold(['left', 'right'].flatMap((s) => [[`${s}UpperLeg`, [1, 0, 0], t], [`${s}LowerLeg`, [1, 0, 0], -t], [`${s}Foot`, [1, 0, 0], t * 0.9]]), ['sit', 'standing-up']);
      this.pose.weight = 0;
      this.pose.seat = true;
    }
  }

  // The Sim's bones by slot (`ls_head`…).
  slots() {
    if (!this.bones) {
      this.bones = {};
      this.body.outer.traverse((o) => o.isBone && o.name.startsWith('ls_') && (this.bones[o.name.slice(3)] = o));
    }
    return this.bones;
  }

  // Keep a pose while the Sim is in `state` (one or a list; update() lays it over the clip every frame); `null` lets go.
  // `pose.weight` (0 to 1) scales every turn in it.
  hold(pose, state) {
    this.unpose();
    if (!pose) return;
    const bones = this.slots();
    // `clean`: each bone as the clip left it, before the pose is laid over it, put back before the clip moves on. Not the
    // bones' rest: three.js's mixer writes a bone only when its value in the clip changes, so a leg held still by the
    // sitting clip would stay wherever it was put (round 20: everyone sat with their legs straight down through the seat).
    this.pose = { list: pose, states: [].concat(state), weight: 1, clean: new Map(pose.filter(([name]) => bones[name]).map(([name]) => [bones[name], bones[name].quaternion.clone()])) };
    this.mixer.update(0);
    this.applyPose();
  }

  unpose() {
    if (!this.pose) return;
    for (const [b, q] of this.pose.clean) b.quaternion.copy(q);
    this.pose = null;
  }

  applyPose() {
    for (const [b, q] of this.pose.clean) q.copy(b.quaternion);
    this.group.updateMatrixWorld(true);
    this.group.getWorldQuaternion(_g);
    for (const [name, axis, deg] of this.pose.list) {
      const b = this.bones[name];
      if (!b) continue;
      b.updateWorldMatrix(true, false);
      if (axis === 'self') {
        const child = b.children.find((c) => c.isBone);
        if (!child) continue;
        _a.copy(child.getWorldPosition(_v).sub(b.getWorldPosition(new THREE.Vector3()))).normalize();
      } else _a.set(axis[0], axis[1], axis[2]).applyQuaternion(_g);
      _q.setFromAxisAngle(_a, (deg * this.pose.weight * Math.PI) / 180).multiply(b.getWorldQuaternion(_p));
      b.quaternion.copy(b.parent.getWorldQuaternion(_p).invert().multiply(_q));
      b.updateMatrixWorld(true);
    }
  }

  // Round 19: hands on a thing held in front of the body (props.mjs `PLAYED`: the busker's guitar), while the Sim is in
  // one of `states`. `grip.object` is the thing. Each hand's `at` is the point in the thing's frame its wrist reaches
  // (the elbow bent towards `pole`, in the Sim's own frame); `fingers` and `palm` (the thing's frame) turn the hand;
  // `curl` bends the fingers (degrees a joint; `thumb` the thumb's); `move` sways `at` ([axis, metres, times a second,
  // and how long it stays at each end: 1 none, more is longer]: strumming). Laid over the clip every frame, after any pose, coming in over `fade` seconds after `delay`; `null`
  // lets go.
  grip(grip) {
    this.ungrip();
    if (!grip) return;
    const bones = this.slots(), rest = [];
    for (const h of grip.hands) {
      const s = h.side, hand = bones[`${s}Hand`];
      if (!hand || !bones[`${s}UpperArm`] || !bones[`${s}LowerArm`]) continue;
      for (const b of [bones[`${s}UpperArm`], bones[`${s}LowerArm`], hand, ...fingersOf(hand).flat()]) rest.push([b, b.quaternion.clone()]);
    }
    this.gripping = { ...grip, hands: grip.hands.filter((h) => bones[`${h.side}Hand`]).map((h) => ({ ...h, chains: fingersOf(bones[`${h.side}Hand`]) })), rest, t: 0 };
  }

  ungrip() {
    if (!this.gripping) return;
    for (const [b, q] of this.gripping.rest) b.quaternion.copy(q);
    this.gripping = null;
  }

  applyGrip(dt) {
    const g = this.gripping, bones = this.bones;
    for (const [b, q] of g.rest) q.copy(b.quaternion);
    g.t += dt;
    // In over `fade` seconds after `delay` (sitting down first), from where the clip has the arms.
    const w = THREE.MathUtils.clamp((g.t - (g.delay ?? 0)) / (g.fade ?? 0.5), 0, 1);
    if (!w) return;
    const clip = w < 1 ? g.rest.map(([b]) => b.quaternion.clone()) : null;
    g.object.updateWorldMatrix(true, false);
    this.group.updateMatrixWorld(true);
    const sim = this.group.getWorldQuaternion(new THREE.Quaternion()), thing = g.object.getWorldQuaternion(new THREE.Quaternion());
    const inThing = (v) => new THREE.Vector3(...v).applyQuaternion(thing).normalize();
    for (const h of g.hands) {
      const s = h.side, up = bones[`${s}UpperArm`], low = bones[`${s}LowerArm`], hand = bones[`${s}Hand`];
      if (!up || !low || !hand) continue;
      const point = new THREE.Vector3(...h.at);
      if (h.move) point.addScaledVector(new THREE.Vector3(...h.move[0]), h.move[1] * THREE.MathUtils.clamp((h.move[3] ?? 1) * Math.sin(g.t * Math.PI * 2 * h.move[2]), -1, 1));
      reach(up, low, hand, point.applyMatrix4(g.object.matrixWorld), new THREE.Vector3(...h.pole).applyQuaternion(sim).normalize());
      // The hand: its fingers (wrist to the middle finger) and its palm (across the index and little finger's roots)
      // turned to the ways asked.
      const chains = h.chains, mid = chains[2]?.[0], index = chains[1]?.[0], little = chains[4]?.[0];
      if (mid && index && little && h.fingers) {
        const f = at(mid).sub(at(hand)).normalize(), across = at(index).sub(at(little));
        const n = (s === 'left' ? f.clone().cross(across) : across.clone().cross(f)).normalize();
        const F = inThing(h.fingers), N = inThing(h.palm);
        N.addScaledVector(F, -N.dot(F)).normalize();
        const now = new THREE.Matrix4().makeBasis(f, n.addScaledVector(f, -n.dot(f)).normalize(), f.clone().cross(n));
        const want = new THREE.Matrix4().makeBasis(F, N, F.clone().cross(N));
        const turn = new THREE.Quaternion().setFromRotationMatrix(want.multiply(now.transpose()));
        const q = turn.multiply(hand.getWorldQuaternion(new THREE.Quaternion()));
        hand.quaternion.copy(hand.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
        hand.updateMatrixWorld(true);
        // Curl: each joint turns about the hand's side axis, towards the palm.
        const axis = F.clone().cross(N).normalize();
        chains.forEach((chain, i) => chain.forEach((b, j) => {
          const deg = i === 0 ? (h.thumb ?? 0) * (j === 0 ? 0.3 : 1) : (h.curl ?? 0) * ([0.8, 1, 0.7][j] ?? 0.7);
          if (!deg) return;
          const w = new THREE.Quaternion().setFromAxisAngle(axis, (deg * Math.PI) / 180).multiply(b.getWorldQuaternion(new THREE.Quaternion()));
          b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(w));
          b.updateMatrixWorld(true);
        }));
      }
    }
    if (clip) g.rest.forEach(([b], i) => b.quaternion.copy(clip[i].slerp(b.quaternion, w)));
  }

  // Slide the lying body along the bed until the top of the head is just short of the headboard, and down onto the
  // mattress by the hips. Sims are of different heights, so it is measured on the posed body, not assumed.
  settleInBed(bed) {
    const { lie, head } = bed, bones = this.slots();
    this.group.updateMatrixWorld(true);
    const crown = bones.head.getWorldPosition(new THREE.Vector3()).addScaledVector(head, CROWN);
    this.group.position.addScaledVector(head, lie.stop - 0.04 - crown.sub(lie.centre).dot(head));
    this.group.position.y += lie.mattress + HIP_LIFT - bones.hips.getWorldPosition(_v).y;
    this.group.updateMatrixWorld(true);
  }

  // Something done where the Sim stands (a phone call, a stretch): up from the last thing first. game/life.mjs ends
  // it with finish().
  doHere(clip, started) {
    this.leave(() => {
      this.state = 'self';
      this.play(clip, { fade: 0.3 });
      started?.();
    });
  }

  finish() {
    this.chatty = false;
    this.release();
    this.state = 'idle';
    this.idleFor = 0;
    this.play('Idle_Loop', { fade: 0.3 });
  }

  release() {
    if (this.using?.user === this) this.using.user = null;
    this.using = null;
    this.label = null;
    this.how = null;
  }

  // Get up from whatever the Sim is doing, then `then`.
  leave(then) {
    const was = this.state;
    if (was === 'sit') {
      this.state = 'standing-up';
      const c = this.chair, rise = () => {
        if (this.seat) this.seat.dir = -1;
        this.play('Sitting_Exit', { once: true, fade: 0.15, then: () => {
          if (c) Object.assign(c, { sat: false, up: true, settle: 0 });
          this.release(), then();
          for (const next of c?.after?.splice(0) ?? []) next();
        } });
      };
      // Round 24: back from the table first, on the chair.
      if (c && c.item === this.using && c.sat) this.slide(c.seat.d, true, rise);
      else rise();
    } else if (was === 'sleep') {
      this.unpose();
      this.group.rotation.set(0, this.using.facing, 0);
      this.group.position.copy((this.home.grid.standFor?.(this.using) ?? this.using).spot);
      this.settleHair();
      this.release();
      then();
    } else if (was === 'standing-up' && this.chair?.then) {
      (this.chair.after ??= []).push(then);
    } else if (was === 'standing-up') {
      const prev = this.onDone;
      this.onDone = () => (prev?.(), then());
    } else {
      this.release();
      then();
    }
  }

  // Takes the Sim out of the world. A clone frees its own (recoloured) materials; shared geometry stays with the base.
  dispose() {
    this.release();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.body.outer);
    this.group.removeFromParent();
    this.blob?.removeFromParent();
    for (const m of this.body.own ?? []) m.dispose();
  }

  // A VRM's hair is springs: after the body jumps (lying down, getting up) they whip unless reset where it landed.
  settleHair() {
    if (!this.body.vrm?.springBoneManager) return;
    this.group.updateMatrixWorld(true);
    this.body.vrm.springBoneManager.reset();
  }

  turnTo(angle, then) {
    this.state = 'turn';
    this.turnGoal = angle;
    this.afterTurn = then;
  }

  update(dt, sims) {
    // A held pose: its bones back as the clip found them, the clip, then the pose over it; let go once the Sim is
    // doing something else.
    // The grip first: it was laid over the pose.
    if (this.gripping) for (const [b, q] of this.gripping.rest) b.quaternion.copy(q);
    if (this.pose) for (const [b, q] of this.pose.clean) b.quaternion.copy(q);
    if (this.gripping && !this.gripping.states.includes(this.state)) this.gripping = null;
    if (this.pose && !this.pose.states.includes(this.state)) this.pose = null;
    this.mixer.update(dt);
    if (this.chair || this.tidying.length) this.chairTick(dt);
    if (this.pose) this.applyPose();
    if (this.gripping) this.applyGrip(dt);
    if (this.seat) {
      const seat = this.seat, k = THREE.MathUtils.clamp(seat.k + (seat.dir * dt) / seat.dur, 0, 1);
      const ease = (t) => t * t * (3 - 2 * t);
      this.position.addScaledVector(seat.offset, ease(k) - ease(seat.k));
      seat.k = k;
      if (this.pose?.seat) this.pose.weight = ease(k);
      if (seat.dir < 0 && k === 0) (this.seat = null), this.pose?.seat && this.unpose();
      else if (this.state !== 'sit' && this.state !== 'standing-up') (this.position.addScaledVector(seat.offset, -ease(k)), (this.seat = null));
    }
    // Round 21: hopscotch: along in the jump's middle (the feet leave the ground a little after it starts), or turning round.
    if (this.hopping && this.state !== 'hop') this.hopping = null;
    if (this.hopping) {
      const h = this.hopping, was = Math.min(1, h.t / h.length), k = Math.min(1, (h.t += dt) / h.length);
      if (h.turn) {
        this.group.rotation.y += h.turn * (k - was);
        if (k === 1) (this.hopping = null), h.then();
      } else this.group.position.lerpVectors(h.from, h.to, THREE.MathUtils.smoothstep(k, 0.3, 1));
    }
    if (this.standIn && (this.standIn.left -= dt) <= 0) {
      const then = this.standIn.then;
      this.standIn = null;
      then?.();
    }
    // (Round 25: crowd.mjs has moved whoever walks among others.)
    const stepped = this.stepped;
    this.stepped = false;
    if (this.state === 'walk') {
      if (!stepped) this.walkOn(dt);
    } else if (this.state === 'turn') {
      if (this.faceToward(this.turnGoal, dt)) {
        this.state = 'acting';
        const then = this.afterTurn;
        this.afterTurn = null;
        then?.();
      }
    } else if (this.state === 'idle' && this.freeWill) {
      this.idleFor += dt;
      if (this.idleFor > 2 + (this.id % 3)) this.wander(sims);
    } else if (this.freeWill && ['sit', 'dance', 'sleep'].includes(this.state)) {
      this.idleFor += dt;
      if (this.idleFor > 6 + (this.id % 4)) this.wander(sims);
    }
    this.body.vrm?.update(dt);
    // The face after vrm.update(): three-vrm resets the expression morphs it owns every frame.
    if (this.moodOverride) this.face.mood = this.moodOverride;
    if (this.talkOverride) this.face.talking = true;
    else if (this.chatty && this.state !== 'walk') {
      this.talkTimer -= dt;
      if (this.talkTimer <= 0) (this.face.talking = !this.face.talking), (this.talkTimer = 1.5 + Math.random() * 2.5);
    } else this.face.talking = false;
    this.face.update(dt);
    if (this.blob) {
      this.blob.visible = this.group.visible && this.state !== 'sleep';
      this.blob.position.set(this.position.x, 0.012, this.position.z);
      this.blob.updateMatrix();
    }
  }

  // `dt` further along the way. Round 25: `heading`: that way instead of straight at its next turn, round somebody
  // (crowd.mjs); `pace`: how much of their usual speed (0: they stand and wait).
  walkOn(dt, heading = null, pace = 1) {
    const target = this.path[0];
    if (!target) {
      this.state = 'arrived';
      this.play('Idle_Loop', { fade: 0.2 });
      const then = this.afterWalk;
      this.afterWalk = null;
      if (then) then();
      else this.state = 'idle';
      return;
    }
    // Round 23: a car going by (driving.mjs), or somebody in the way: they stand until it has.
    if (this.wait || pace === 0) {
      if (!this.held) (this.held = true), this.play('Idle_Loop', { fade: 0.2 });
      return;
    }
    if (this.held) (this.held = false), this.play(this.stride ?? 'Walk_Loop', { fade: 0.2 });
    if (this.current) this.current.timeScale = pace;
    const to = target.clone().sub(this.position).setY(0), dist = to.length(), step = this.walkSpeed * pace * dt;
    if (heading !== null) {
      this.faceToward(heading, dt);
      this.position.x += Math.sin(heading) * step;
      this.position.z += Math.cos(heading) * step;
      return;
    }
    this.faceToward(Math.atan2(to.x, to.z), dt);
    if (dist <= step) {
      this.position.copy(target).setY(0);
      this.path.shift();
    } else this.position.addScaledVector(to.normalize(), step);
  }

  // Free will, version zero: something nobody is using, or a free spot on the floor.
  wander() {
    this.idleFor = 0;
    const free = this.home.items.filter((i) => i.use && !i.user);
    if (free.length && Math.random() < 0.7) {
      this.use(free[Math.floor(Math.random() * free.length)]);
      return;
    }
    const { w, d } = this.home.bounds;
    for (let i = 0; i < 20; i++) {
      const p = new THREE.Vector3((Math.random() - 0.5) * (w - 1), 0, (Math.random() - 0.5) * (d - 1));
      if (this.home.grid.free(p)) return this.goTo(p, () => this.finish());
    }
  }

  // Turns toward `angle`; true once facing it.
  faceToward(angle, dt) {
    let d = angle - this.group.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const step = TURN_SPEED * dt;
    if (Math.abs(d) <= step) {
      this.group.rotation.y = angle;
      return true;
    }
    this.group.rotation.y += Math.sign(d) * step;
    return false;
  }
}
