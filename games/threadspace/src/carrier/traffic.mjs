// People going about the fixed hull (COMMAND.md phase 2, "A crew that lives"): the long weightless passages (the
// tunnel, the keel, the spine, the bow's and the engineering passage) are where the ship's people pass each other on
// their way somewhere, so each has a few, travelling the way the crew do weightless (floating.mjs: push off, glide,
// catch), on the right-hand side of the passage, now and then stopping at a panel on the wall or for a word.
//
// Each passer goes round a loop: along one side of the passage to its far end, across, and back along the other side,
// with a stop or two on the way. They are made at load, out of your sight (a deck is drawn only while you are on it),
// and tickCrew moves them only while their deck is drawn. Each draws on their own numbers (`m.rand`), never
// `Math.random`, and none of it adds a collider, a hold or a use. `?crew=0` makes none of it.

import * as THREE from 'three';
import { crewMember, DEPTS } from './crew.mjs';
import { floatIn } from './floating.mjs';
import { mulberry } from '../util.mjs';

/** Which passages, and how many in each: `per` metres of passage a person (at least `min`), `keel` the share of that in
 *  the keel and the bow's upper and lower runs (less used). `side` is how far off the centre line they keep, `ends`
 *  how far short of a passage's end they turn, `stop` the chance of a stop at a panel at each mid point, `secs` how long
 *  one takes. */
export const TRAFFIC = {
  rooms: ['tunnel', 'keel', 'spine', 'bow-passage', 'bow-upper', 'bow-lower', 'eng-passage'],
  per: 14, min: 1, quiet: { keel: 0.6, 'bow-upper': 0.6, 'bow-lower': 0.6 },
  side: 0.55, ends: 1.6, stop: 0.35, secs: [5, 11], mids: 22
};

export class Traffic {
  constructor(C, { crew = true } = {}) {
    this.C = C;
    this.crew = [];
    if (!crew) return;
    const depts = Object.keys(DEPTS);
    let k = 0;
    for (const id of TRAFFIC.rooms) {
      const room = C.rooms.get(id);
      if (!room || !room.float || room.vacuum || room.drum) continue;
      const along = room.z[1] - room.z[0] >= room.x[1] - room.x[0] ? 'z' : 'x';
      const len = room[along][1] - room[along][0];
      const n = Math.max(TRAFFIC.min, Math.round((len / TRAFFIC.per) * (TRAFFIC.quiet[id] ?? 1)));
      for (let i = 0; i < n; i++, k++) {
        const r = mulberry(0x3a11 + k * 131);
        this.pass(room, along, r, depts[Math.floor(r() * depts.length)], C.L.stations.length + 41 + k * 3, (i + r() * 0.8) / n, k);
      }
    }
  }

  /** One passer in `room` along axis `along`, starting `at` (0..1) of the way round their loop. */
  pass(room, along, r, dept, cast, at, k0) {
    const C = this.C, I = C.interiorOf(room), T = TRAFFIC;
    const cross = along === 'z' ? 'x' : 'z';
    const mid = (room[cross][0] + room[cross][1]) / 2, half = (room[cross][1] - room[cross][0]) / 2;
    const off = Math.min(T.side, half - 0.4);
    const a = room[along][0] + T.ends, b = room[along][1] - T.ends;
    const P = (u, s) => {
      const v = new THREE.Vector3(0, I.floorY, 0);
      v[along] = u;
      v[cross] = mid + s * off;
      return v;
    };
    // Out along one side with its mid points, across at the far end, back along the other.
    const n = Math.max(1, Math.floor((b - a) / T.mids));
    const pts = [], stops = [];
    const leg = (s, from, to) => {
      for (let j = 0; j <= n; j++) {
        const u = from + ((to - from) * j) / n;
        pts.push(P(u, s));
        if (j > 0 && j < n && r() < T.stop) stops[pts.length - 1] = { face: wallYaw(along, s), pose: r() < 0.7 ? 'workTable' : 'lookAround', secs: T.secs };
      }
    };
    leg(1, a, b);
    leg(-1, b, a);
    crewMember(cast, dept, { outfit: 'duty' }).then((m) => {
      const k = Math.floor(at * pts.length) % pts.length;
      m.root.position.copy(pts[k]);
      m.root.rotation.y = 0;
      I.group.add(m.root);
      if (C.clipPlanes) m.root.traverse((o) => o.material && [o.material].flat().forEach((x) => (x.clippingPlanes = C.clipPlanes)));
      m.deck = room.deck;
      m.rand = r;
      m.passKey = k0; // the roster's `passer:<k>` (roster.mjs), the same on every page
      floatIn(m, room);
      m.route = pts;
      m.stops = stops;
      m.leg = (k + 1) % pts.length;
      m.once = false;
      m.hurry = 0.9 + r() * 0.35;
      m.play('walk');
      this.crew.push(m);
    }, (e) => console.warn('a passer could not come aboard', e));
  }

  info() {
    return this.crew.map((m) => `${m.deck}:${m.room?.id} leg ${m.leg}/${m.route.length} ${m.go?.phase ?? ''}`);
  }
}

/** The yaw that faces the wall on side `s` of a passage along `along` (0 faces -z). */
function wallYaw(along, s) {
  if (along === 'z') return s > 0 ? -Math.PI / 2 : Math.PI / 2; // +x wall: face +x
  return s > 0 ? Math.PI : 0; // +z wall: face +z
}
