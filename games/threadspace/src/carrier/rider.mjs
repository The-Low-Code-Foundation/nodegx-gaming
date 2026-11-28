// A frigate's fighter (design/PLAYABLE.md, "The frigates' fighters"): one of the carrier's own fighters, carried in a
// shallow bay under the frigate's belly, radiators spread flat, her canopy up in the bay, held by two clamp arms on her
// back. The layout's `rider` says where (tools/heron.mjs, tools/shrike.mjs): `at` her origin in the frigate's frame,
// `yaw`, `roof` (the bay's roof, where the arms come from), `clamps` (the arms' z), `drop` (how far she falls clear on
// her jets before her drive lights), `number` (her side number).
//
// `buildRider(P)` hangs her under a built frigate (`buildCarrier`, on the carrier's page through moorings.mjs or on the
// frigate's own page) and returns { obj, arms, spec, set(k) }: `set(k)` closes the arms (1) or draws them up into the
// bay (0). The space map's fleet flies her (fleet.mjs, a `rider` flight of one: launch drops her, recover brings her up
// into the bay). Looks only: no colliders, no uses, no random numbers, so the scripted checks cannot move.

import * as THREE from 'three';
import { loadFighterModel, hasFighterModel, makeFighter, setGear } from './fighter-model.mjs';
import { fighter as codeFighter, foldWings } from '../ships.mjs';

const BACK = 1.3; // her back's height over her origin, where an arm's pad sits (fighter.glb's body top is 1.4)
const ARM = { w: 0.34, d: 0.5, pad: 0.12, lift: 0.55 }; // an arm's section, its pad's thickness, how far it draws up
const steel = new THREE.MeshStandardMaterial({ color: '#3a3f47', roughness: 0.65, metalness: 0.35 });
const padMat = new THREE.MeshStandardMaterial({ color: '#c9a43a', roughness: 0.8, metalness: 0.1 });
const bayMat = new THREE.MeshStandardMaterial({ color: '#1c2026', roughness: 0.95, metalness: 0.1 });

/** Hangs her fighter under frigate `P` (a built ship with `L.rider`); null if she has none. */
export async function buildRider(P) {
  const R = P.L.rider;
  if (!R) return null;
  if (!hasFighterModel()) await loadFighterModel();
  const w = hasFighterModel() ? makeFighter(R.number ?? 13) : codeFighter({ paint: '#c9c4b6' });
  w.name = `rider-${(P.L.name ?? 'frigate').toLowerCase()}`;
  foldWings(w, 0); // radiators spread: the bay is as wide as she is
  setGear(w, 0);
  for (const p of [...(w.userData.plumes ?? []), ...(w.userData.halos ?? [])]) p.visible = false;
  w.position.set(...R.at);
  w.rotation.y = R.yaw ?? 0;
  w.userData.live = true; // her canopy hinge and radiators move: never baked
  P.frame.add(w);

  // The bay's roof, a dark plate just under the hull's belly over her, and the two arms down from it onto her back.
  const g = new THREE.Group();
  g.name = 'rider-bay';
  const top = R.at[1] + BACK, len = Math.max(0.2, R.roof - top);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 11.2), bayMat);
  plate.position.set(R.at[0], R.roof - 0.04, R.at[2] - 0.7);
  g.add(plate);
  const arms = R.clamps.map((z) => {
    const a = new THREE.Group();
    const strut = new THREE.Mesh(new THREE.BoxGeometry(ARM.w, len, ARM.d), steel);
    strut.position.y = -len / 2;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.1, ARM.pad, ARM.d + 0.1), padMat);
    pad.position.y = -len + ARM.pad / 2;
    a.add(strut, pad);
    a.position.set(R.at[0], R.roof, z);
    g.add(a);
    return a;
  });
  P.frame.add(g);
  const set = (k) => {
    for (const a of arms) a.position.y = R.roof + (1 - k) * Math.min(ARM.lift, len * 0.9);
  };
  set(1);
  return { obj: w, bay: g, arms, spec: R, set };
}
