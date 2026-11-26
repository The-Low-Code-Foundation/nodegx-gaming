# Your own arms: forearms and hands in first person

Asked for on 25 November 2026, item 2 of "Next in this series" (ROADMAP.md, "The lived-in ship"), for a night shift with
nobody to ask. The aim: in first person you see your own forearms and hands, from the body and skin you chose on the
card (design/WHO-YOU-ARE.md), in what you are wearing, with your trade's colour where the clothes carry it. They do
what you are doing: a hand on the hold you are pulling on, hand over hand along a rail, reaching out for the next one,
hauling up a guide line; both hands on the helm's stick and throttle; both on the turret's spade grips. Walking where
there is weight they hang at your sides and swing a little (you see them when you look down); at the locker card and at
a use they are lowered out of the way.

## What is there today

- Who you are is `voyage.career.you` (`src/core/trade.mjs` `youOf`: `{ trade, body, skin, seed }`): the body is one of
  the six Rocketbox people, the skin a tone the wardrobe paints with `tone(body, target)` (`wardrobe.mjs`). The card
  (`you.mjs`) shows you whole, in the duty suit with your trade's collar (`crew.mjs` `crewMember(body, dept,
  { outfit: 'duty' })`).
- A dressed person (`crewMember`) is one skeleton (the Biped: `Bip01_L_UpperArm`, `_Forearm`, `_Hand`, three bones per
  finger, `Finger0` the thumb; no twist bones) under: the person's own body (hidden under borrowed clothes), their
  head and hair, and the grafts: the soldier's clothes (`Military_*.glb`, recoloured by the outfit) and the soldier's
  neck. The duty suit adds the collar on the neck bone. The soldier's hands are gloves, painted the boots' colour.
- What you wear is the ship's: `ship.suit` (in your duty suit, or out of it in the off-duty uniform: `integrity.mjs`
  `don()`, `change()`) and `ship.helmet` (the hood up and the visor shut: airless).
- The camera's near plane is 0.2 m (`render.mjs`); the camera is the walker's eye (`controllers/walk.mjs`: yaw, then
  pitch, `'YXZ'`), the helm's eye (`L.helm.eye`, fixed, level), or the turret's sight (`guns.seatP`, `seatQ`; the cab's
  yoke is placed on it every frame, `turret-cab.mjs`).
- Weightless (`weightless.mjs` `Floater`): `held` (`{ h, t, off }`: the hold, how far along it, your eye from your
  hand), `near` (the hold you would take), `swapT` (the beat of reaching from one hold to the next), `charge` (W held to
  push off). A hold is `a`→`b` in its deck's frame (`h.I.group`), `n` its surface's normal, `kind`, `free`.
- The guide line up to a berth's platform (`seats/walk.mjs` `startLine`, `lineFrame`): a drawn haul, each pull quick
  then a pause (`pulls`). The line itself is not drawn.
- The helm: on the carrier's bridge a couch behind a low desk; on the cutter's flight deck a couch behind a console with
  a throttle and side stick on the shelf's front corners, about a metre ahead of the eye: out of an arm's reach. The
  carrier's helm has no stick or throttle at all.
- The turret cab: the spade grips on a bar under the sight head, in the yoke (`buildYoke`: `±0.105, -0.19, -0.42` from
  the eye, upright, tilted back a quarter radian), hidden while zoomed (`show(on, seen)`).

## How: your own body, cut down to its arms, posed bone by bone

Not a separate model. `Arms` (`src/carrier/arms.mjs`, `G.arms`, `__carrier.arms`) loads you as the crew load:
`crewMember(you.body, trade.dept, { outfit })`, so the sleeves are the outfit's own cloth in its own colour (the
uniform's sleeves in your trade's department colour, the duty suit's slate), on your body's own proportions. Then:

1. **Cut down** (once per outfit): every mesh is hidden but two, and those two get a subset of their own triangles
   (the attributes shared, a new index): the clothes' triangles hung mostly from a forearm, or from an upper arm
   within 9 cm of the elbow (so the sleeve has no open end in view); and the person's own body's hands and fingers,
   with the wrist just under the cuff. With your helmet shut the hands are the clothes' gloves instead. A cuff ring on
   each wrist (the suit's glove ring, one merged mesh) covers the seam. About 1,500 triangles, three draw calls.
   This is `tools/slim-person.py`'s idea done at load, by bone rather than by material, so it works on any of the six
   bodies and any outfit without a new file in `assets/`.
2. **Skin**: the hands are your body's own texture, toned like your face on the card (`wardrobe.mjs` `tone`'s ratio,
   on a copy of the material, every texel of the hand: `wSkin` set to your skin over the body's own, `wMask` all skin).
3. **Placed on the eye**: the body hangs from the camera by its eye (the head bone's rest place plus an offset), its
   torso turned with your yaw but only `ARMS.torsoPitch` of your pitch: look down and you see your hands at your sides;
   look up and they stay where they are.
4. **Posed**: per hand a wrist target and a hand frame (where the fingers point and which way the palm faces), then a
   two-bone solve: the elbow on the circle the arm's lengths allow, toward a pole (down and out), the upper arm and
   forearm aimed with their hinge kept, a share of the hand's roll put into the forearm (`ARMS.twist`), the hand set to
   its frame, the fingers curled (`curl`, as `floating.mjs` keys them). Out of reach, the torso leans toward the
   target (`ARMS.lean`, the overreach of both hands summed and eased), and what is left the hand makes up as far as the
   arm goes along the line to its target. The lean is needed: weightless, the floater keeps your eye 0.7 m from the
   hand, further than a forearm and upper arm reach from the shoulder. Bone rotations are written straight into the skeleton: no mixer, no clips.
5. **A grip** is a bar: its point and its axis. The hand's frame comes from them: the thumb along the bar toward your
   middle (or up, on an upright bar), the palm onto the bar from your shoulder's side, a little from above, the wrist
   back from the bar by the palm's depth. The same rule serves a rail, a deck handle, a door's upright bar, the stick,
   the throttle and a spade grip.

## The poses, and what is drawn when

| You are | The left hand | The right hand |
|---|---|---|
| Walking where there is weight (the drums, a hub ring) | at your side, swinging a little with your step (`walker.bob`) | the other way |
| Standing at a use, a card up (the locker, the watch bill, the crew's orders), a fade | lowered, still | lowered, still |
| Weightless, holding | on the hold, if it is on your left; else floating free (the neutral body posture: forward, elbows bent) | the same, mirrored |
| Weightless, along a rail or onto the next hold (`pull`, `reachFor`) | hand over hand: the free hand takes the new grip, the other lets go and floats | |
| Weightless, adrift | floating free; the nearer one reaches toward the hold you would take, if it is within arm's length and a half | |
| Weightless, Space at a hold further off | the arm out straight toward it as you pull yourself in | |
| On a guide line (`startLine`) | hand over hand on the line, a pull each: it takes the line `line.ahead` in front and lets go once it has pulled it back past your eye | the other |
| At the helm, from the seat | on the throttle | on the stick |
| In a turret, seated, not looking through the optics | on the left spade grip | on the right, thumb on the trigger |
| Anywhere else | not drawn | |

Not drawn: the start screen and the card, the cutaway, a fighter's cockpit, the helm's outside view, a turret zoomed or
on the way in or out, a ladder, a lift, a swing at a hub, and whenever no part of either arm is in front of the camera
(the whole group off). A hand moving between targets goes over `ARMS.move` seconds on a small arc off the rail.

The helm needs something to hold within reach. Both bridges get **the couch's control arms**: on each armrest's front
end a short arm swung in over the lap, carrying the throttle (left) and the side stick (right) at
`HELM_GRIPS` from the helm's eye (`sets/parts.mjs` `helmGrips`, placed by `bridge.mjs` and `flight-deck.mjs`):
0.24 m out, 0.25 m down and 0.42 m ahead, high enough that both fists show at the bottom corners of the helm's level
view (a real side stick sits lower, by the hip; there you would never see your hands). The
cutter's console loses the stick and throttle on its shelf's corners (they move to the couch). Where they are goes in
`C.grips.helm` (deck frame) for the arms. No colliders: nothing walks there.

## Its cost per frame

While drawn: three draw calls (sleeves, hands, cuff rings), one skinned body of about 1,500 triangles, 80 bones
uploaded, two two-bone solves and 30 finger rotations (a few microseconds). Not drawn: one test of the mode and the
group off. Loading: one more dressed person per outfit you wear (the template is the crew's, cached), the first time
you wear it. It never reads or writes anything a system steps on: it reads the mode, the walker, the floater, the helm,
the turret, the cards, and writes only its own bones. No random numbers. So the scripted checks cannot move.

## The tasks, in order

1. **The rig** (`arms.mjs`): load, cut down, tone, cuff rings, hang it on the camera, the two-bone solve, a grip's hand
   frame, curl; the walking pose and the lowered pose; hidden where it should be. In `main.mjs`: made once the page is
   built, rebuilt when who you are or what you wear changes, its frame just before the draw.
2. **Weightless**: the hold you have, hand over hand, the reach for the next, the free hand, adrift and reaching, the
   catch from further off.
3. **The guide line**: hand over hand along it.
4. **The helm**: `helmGrips` on both bridges' couches, the cutter's console without its old ones, `C.grips.helm`, both
   hands on them.
5. **The turret**: the cab's `grips` (its spade grips' points and axes, in the yoke), both hands on them, hidden zoomed
   and on the way in and out.
6. **The checks**: in the pane (muted) at a hold, the helm and a turret, from two bodies and two skins; `runAll` keeps
   every baseline; `node tools/check.mjs` and `node tools/check.mjs cutter`.
7. **The docs**: CLAUDE.md (the code map, "Change your arms"), ROADMAP.md (what was built, what is left).

## Left for later (not tonight)

Hands on a ladder's rungs and a lift's rail; a hand flat on a wall as you push off it; the stick and throttle moving with
the helm's commands (the hands would follow by themselves); the trigger finger on a shot; a fighter's cockpit; holding a
thing from your locker, a tool, a torch; the welder in your hand at a repair; your legs and body when you look down.

## Decided overnight, for the player to overturn

- **Bare hands aboard, gloves only with the helmet shut.** The duty suit's gloves are off in air (the suit's wrist rings
  show where they lock on), so your skin shows; in vacuum (`ship.helmet`) you wear the suit's gloves. The crew keep the
  gloves they have, and your figure on the card keeps them too: one line in `ARMS` (`gloves`) to change.
- **Forearms and hands only**, never the upper arm or shoulder: the near plane is 0.2 m, and an upper arm that close is
  a wall of cloth.
- **The torso follows a quarter of your pitch** (`ARMS.torsoPitch`): your hands are seen when you look down, not glued
  to the view.
- **Hands lowered at every use**, even those you only stand at: the prompt and the thing are never behind a hand. Held
  on a weightless hold, the hold wins: you keep your hand on it while a use is in front of you.
- **The helm's stick and throttle are on the couch**, on control arms swung in over the lap, within reach of the eye
  the layout gives (`HELM_GRIPS`); the cutter's console no longer has them on its shelf. The carrier's helm gets them
  too (it had none).
- **No ladders tonight**: on a ladder, in a lift and at a hub ring the arms are not drawn.
- **The helm's grips are high**, at the bottom corners of the level view, so you see your hands on them; the stick is
  tilted back a little (`HELM_GRIPS.lean`).
- **The torso leans** toward a hold out of reach (up to `ARMS.lean`, 0.3 m), rather than the floater bringing you
  closer: the floater's numbers, and so the `float` check, stay as they were.
- **The guide line is still not drawn**; the hands take it where it would be (`ARMS.line.below` under your eye).
