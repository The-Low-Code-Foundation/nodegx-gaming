// Mix and match (round 23): a Sim wears a top, bottoms and shoes, each from any of the twelve people's clothes, each in
// its own colour, the top plain or patterned. The wardrobe (../wardrobe.mjs, ../pieces.mjs) puts them on; this file is
// the bookkeeping: what a look is made of, what a Sim owns. Their names are in strings.mjs (`garment.<kind>.<n>`, n the
// person's place in the cast), their pictures in assets/wardrobe/clothes.jpg (tools/clothes-pictures.js draws it).
//
// A garment: { kind: 'top' | 'bottoms' | 'shoes', from: <person name>, colour: '#hex' | null (as made), pattern (tops) }.
export const KINDS = ['top', 'bottoms', 'shoes'];
export const PATTERNS = ['stripes', 'checks', 'spots'];
// What one costs in the clothes shop.
export const GARMENT_COST = { top: 8, bottoms: 8, shoes: 6 };

const PLACE = { top: 'from', bottoms: 'bottoms', shoes: 'shoes' };
// The three garments of an outfit (a look's `outfit`), on person `own`. In looks from before round 23 only `from` is
// there: all three were that person's.
export function garmentsOf(outfit, own) {
  const top = outfit?.from ?? own;
  return KINDS.map((kind, k) => ({
    kind, from: k ? outfit?.[kind] ?? top : top, colour: outfit?.colours?.[k] ?? null,
    ...(k ? {} : { pattern: PATTERNS.includes(outfit?.pattern) ? outfit.pattern : null })
  }));
}
// An outfit with one garment changed. Whatever else is worn is written down by name, so it stays as it is.
export function putOn(outfit, own, garment) {
  const worn = garmentsOf(outfit, own).map((g) => (g.kind === garment.kind ? { ...garment } : g));
  const next = { colours: worn.map((g) => g.colour ?? null), pattern: worn[0].pattern ?? null };
  for (const g of worn) next[PLACE[g.kind]] = g.from;
  return next;
}
export const sameGarment = (a, b) => a.kind === b.kind && a.from === b.from && (a.colour ?? null) === (b.colour ?? null) && (a.pattern ?? null) === (b.pattern ?? null);
// What is in their drawers: what they came in, what they bought (`closet`), and what they have on.
export function ownedGarments(closet, outfit, own) {
  const out = [];
  for (const g of [...garmentsOf(null, own), ...closetOf(closet, own), ...garmentsOf(outfit, own)]) if (!out.some((e) => sameGarment(e, g))) out.push({ ...g });
  return out;
}
// A closet as saved: garments; or, from before round 23, whole outfits ({ from, colours }), taken apart.
export const closetOf = (closet, own) => (closet ?? []).flatMap((e) => (e?.kind ? (KINDS.includes(e.kind) ? [e] : []) : e?.colours ? garmentsOf(e, own) : [])).map((g) => ({ ...g, from: g.from ?? own }));
// What the garments of `outfit` that are not theirs yet come to.
export const costOf = (outfit, own, owned) => garmentsOf(outfit, own).filter((g) => !owned.some((e) => sameGarment(e, g))).reduce((sum, g) => sum + GARMENT_COST[g.kind], 0);
