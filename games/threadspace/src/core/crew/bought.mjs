// The rooms you buy (design/COMMAND.md phase 6): the kinds a drum's spare room can be fitted out as
// (content/rooms/bought/<kind>.json), and turning a kind into a room brought to life for one spare room.
//
// A kind's spots are in drum terms ([x across, v in from the back wall], yaw as for a forward-row room); a drum room
// is in its segment's frame, with its back wall at its low z in the forward row and its high z in the after row
// (src/carrier/sets/drum-sets.mjs `drumFrame`). `instantiate` turns one into the other. No three.js, no DOM.

export const BOUGHT = 'content/rooms/bought';

/** The kinds, in the Rooms tab's order: a Map by kind id, each file as it is. */
export async function loadKinds(read, dir = BOUGHT) {
  const index = await read(`${dir}/index.json`);
  const all = await Promise.all(index.kinds.map((k) => read(`${dir}/${k}.json`)));
  return new Map(index.kinds.map((k, i) => [k, { ...all[i], kind: all[i].kind ?? k }]));
}

/** The drum's spare rooms, from the layout's `drum.rooms` (the first gets bought first). */
export const sparesOf = (L) => (L.drum?.rooms ?? []).filter((r) => r.use === 'spare');

/** A drum room's own frame from drum terms: `Z(v)` and `R(yaw)` (as sets/drum-sets.mjs `drumFrame`). */
export function frameOf(r) {
  const fore = r.row !== 'aft', [z1, z2] = r.z;
  return { fore, Z: (v) => (fore ? z1 + v : z2 - v), R: (y) => (fore ? y : Math.PI - y), D: z2 - z1 };
}

const r4 = (v) => Math.round(v * 1e4) / 1e4;

/** Kind `T` as the room brought to life for drum room `r` (a spare): `id` and `ship` set, every spot in `r`'s frame. */
export function instantiate(T, r, ship = 'carrier') {
  const { Z, R } = frameOf(r), cx = (r.x[0] + r.x[1]) / 2;
  const P = ([x, v]) => [r4(cx + x), r4(Z(v))];
  const out = structuredClone(T);
  out.id = r.id;
  out.ship = ship;
  out.bought = T.kind;
  if (out.keeper) for (const sp of Object.values(out.keeper.spots ?? {})) {
    sp.at = P(sp.at);
    if (sp.yaw != null) sp.yaw = r4(R(sp.yaw));
  }
  for (const t of Object.values(out.tasks ?? {})) t.at = P(t.at);
  return out;
}

/** What a bought room is called: the kind's name, numbered from the second of a kind ("Gym 2"). */
export function nameFor(T, n) {
  return n > 1 ? `${T.buy.name} ${n}` : T.buy.name;
}
