// The frigates that lie beside a ship, seen from aboard her: the Heron and the Shrike at the carrier's two frigate
// moorings (tools/carrier-v2.mjs `moorings`, each naming its `ship`; tools/heron.mjs, tools/shrike.mjs). The other half
// of the frigate's own page with `?host=carrier&mooring=<id>` (main.mjs), which is the same mooring seen from aboard her.
//
// A mooring: { id, for: 'frigate', ship, side ('e' | 'w'), out (+1 starboard, -1 port), box (what she must fit, in this
// ship's frame), at [x, y, z] (where her layout origin lies, in this ship's frame), yaw, tow (the plates on the hull her
// lines run to) }. Each moored ship is built from her own layout with `buildCarrier` (moored: pods stowed, collar and
// booms in), her decks, machinery and cutaway overlay hidden, and stood in this ship's frame, so she moves with her.
// The space map's fleet flies her from there (fleet.mjs, `kind: 'frigate'`) and brings her back to it.
//
// Built with the page's `Math.random` set aside for a seeded one of its own: the scripted checks' numbers are drawn
// from the page's, and a moored ship's furniture must not take any of them (tools/carrier-check.mjs).

import * as THREE from 'three';
import { buildCarrier } from './layout.mjs';
import { buildThrusterMeshes, thrustersFromLayout } from './newton.mjs';
import { loadLayout, fetchJson } from '../core/ship.mjs';

const mulberry = (a) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** `fn()` with `Math.random` a seeded generator of its own, put back after (synchronous only). */
function ownDice(seed, fn) {
  const was = Math.random;
  Math.random = mulberry(seed);
  try {
    return fn();
  } finally {
    Math.random = was;
  }
}

export class Moorings {
  /** `G`: the game in hand (main.mjs). */
  constructor(G) {
    this.G = G;
    this.ships = []; // { spec, P (the built ship), group, thr }
  }

  /** Builds every moored ship. Async only for the layouts, all fetched before anything is built. */
  async build() {
    const { L, C } = this.G;
    const specs = (L.moorings ?? []).filter((m) => m.ship);
    const layouts = new Map();
    for (const s of specs) if (!layouts.has(s.ship)) layouts.set(s.ship, await loadLayout(`ships/${s.ship}`, fetchJson).catch((e) => (console.warn(`no ${s.ship}`, e), null)));
    specs.forEach((spec, k) => {
      const SL = layouts.get(spec.ship);
      if (!SL) return;
      const { P, thr } = ownDice(9001 + k, () => {
        const P = buildCarrier(SL, { moored: true });
        const thr = thrustersFromLayout(SL); // kept: the fleet lights them as she flies (fleet.mjs `drives`)
        buildThrusterMeshes(P.frame, thr);
        return { P, thr };
      });
      for (const I of P.decks.values()) I.group.visible = false;
      P.machinery.visible = false;
      P.overlay.visible = false;
      const group = new THREE.Group();
      group.name = `moored-${spec.id}`;
      group.position.set(...spec.at);
      group.rotation.y = spec.yaw ?? 0;
      P.obj.position.set(...SL.com);
      group.add(P.obj);
      group.userData.live = true;
      C.frame.add(group);
      this.ships.push({ spec, P, group, thr });
    });
    return this;
  }

  /** The moored (or flying) ship at mooring `id`. */
  at(id) {
    return this.ships.find((s) => s.spec.id === id) ?? null;
  }

  /** Each frame: their fittings (the Heron's pods spinning up or down, fittings.mjs). */
  frame(dt) {
    for (const s of this.ships) s.P.fittings?.frame(dt);
  }
}
