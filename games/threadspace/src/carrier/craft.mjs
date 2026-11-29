// Which craft stands on a hangar pad, and the numbers that follow from it. Most pads hold a fighter (the layout's
// `fighter` entry); a pad with `craft` set holds that craft instead, whose spec is the layout entry of that name (the
// Skua: `craft: 'skua'`, the layout's `skua`, tools/skua.mjs). No three.js: tools/check.mjs can use it.

/** The spec of the craft on pad `i` (or the pad itself). */
export function padSpec(L, i) {
  const f = typeof i === 'number' ? L.fighters?.[i] : i;
  return (f?.craft && L[f.craft]) || L.fighter;
}

/** The spec of a hangar craft by her model (`obj.userData.craft`, set by layout.mjs and fighter-model.mjs). */
export function objSpec(L, obj) {
  const k = obj?.userData?.craft;
  return (k && k !== 'fighter' && L[k]) || L.fighter;
}

/** Whether the craft on pad `i` is a Skua. */
export const isSkua = (L, i) => padSpec(L, i)?.kind === 'skua';

/** A pad's numbers in the hangar's frame: `out` (-1 she launches to port, +1 to starboard), `ride` her height off the
 *  floor, `nose` and `tail` how far her ends reach from her middle along x, `half` her half width, and `frameX` the x of
 *  her grab frame (where you board, beside her cockpit). The fighter's numbers are those the hangar always had. */
export function padGeom(L, f) {
  const S = padSpec(L, f), out = f.yaw >= 0 ? -1 : 1;
  if (S === L.fighter) return { out, ride: 1.15, nose: 3, tail: 6, lane: 3, frameX: f.at[0] + 1, S };
  const len = S.size[2] / 2, eye = S.eye?.[2] ?? -0.32;
  // Her grab frame stands 1.3 m behind her pilot's eye, as the fighter's does (her eye is at z -0.32, the frame at +1).
  return { out, ride: S.ride ?? 1.15, nose: len + 0.1, tail: len + 0.1, lane: len, frameX: f.at[0] + out * (-eye - 1.32), S };
}
