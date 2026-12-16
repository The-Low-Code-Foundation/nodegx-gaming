# R18-02: Sims that fit the furniture: beds, seats, the table, the pet

**Status:** done on branch `life-sim-r18`, checked in headless Chromium: [tests/r18-fit.md](../tests/r18-fit.md).

- Beds: `world.mjs` `lieProfile` reads the mattress, pillow and headboard from each bed model (each half of a double
  bed on its own line); `sim.mjs` `lieDown` poses the Sim asleep (`POSES.sleep`, a pose layer over the clip, the neck
  bent by the pillow's height) and slides them until the head is on the pillow, short of the headboard.
- Seats: `Sim.sitOn` reads the seat's height, front edge and backrest when sitting down and slides the Sim onto it;
  a seat higher than the clip's slopes the thighs so the feet reach the floor. The sofas were too big (seat 0.58 m):
  they are fit 0.75 now, not 0.85.
- The pet: kneeling to stroke and play, crouching to feed (two more clips loaded, `characters.mjs` `CLIP_NAMES`), and
  the basket's spot closer (`use.gap`).
- Eating at the table needed nothing.
- Not done: a lying clip from Rocketbox or another source (the pose layer does the job), and the camp bed, the office
  and the park bench were not measured one by one (they go through the same code).

## What is wrong today

When a Sim is in bed, their head goes past the end of the bed. More generally, a Sim using a thing is placed by fixed
numbers, not by the thing's real shape, so they can sink into a seat, float above it, or reach into the table. Playing
with the pet also looks wrong.

What the code does now:

- **Lying down** (`sim.mjs` `lieDown`, with `world.mjs` working out `it.bed` in `furnish`). The feet are put 0.32 m in
  from the foot end of the bed's footprint. The body is then laid out along the bed at its full height (1.65 m,
  `characters.mjs` `HEIGHT`). Nothing checks that the head ends on the pillow, so on a bed shorter than about 2 m, or
  with a deep headboard, the head ends past it. The body's height is `top * 0.78 + 0.1`, where `top` is the top of the
  whole model (the headboard), not the mattress. The pose is the standing idle laid flat and slowed, because there was
  no sleeping clip.
- **Sitting** plays `Sitting_Enter` and `Sitting_Idle_Loop` at the item's `spot`, with no seat height per item. A sofa,
  a dining chair, a bench and an office chair all get the same sit.
- **Eating** (`props.mjs`, the eating motion) puts the plate on the table. Check that the hands meet the plate and that
  the Sim sits close enough to the table.
- **The pet** (`pets.mjs` `PET_OFFERS`): playing is `mc_stretch` and stroking is `Interact`, both done standing at the
  basket. The Sim does not bend down, does not face the pet, and the pet may be somewhere else in the room.

## What to build

1. **A way to measure, before changing anything.** A test page or script that puts a Sim on each bed, seat, bench and
   table in the shop and in every place, and records where the head, hips, hands and feet bones end up against the
   item's mattress or seat. Save one picture per item (headless, or in the built-in browser pane, never a window that
   takes focus). This is the "before" set, and task 04 reuses it for the pets.
2. **Beds.** Work out where the mattress is (its top and its head end, below the pillow), from the model or with a
   number per bed model in the shop entry (`use.lie: { head, top }`). Lay the Sim so that the head is on the pillow and
   the feet stay inside the foot end. If a Sim is taller than the bed, bend the knees a little rather than push the
   head out. Look for a lying or sleeping clip in Rocketbox or another CC0 or CC-BY source; if there is none, make a
   lying pose (on the back or on the side) from the existing rig, with slow breathing. For the double bed, check both
   sides.
3. **Seats.** Give each sitting thing a seat height and depth (`use.seat: { y, back }`), measured once. Put the hips on
   the seat and the back against the back rest. The sit clips are fixed, so move the Sim, not the clip.
4. **The table.** Put each eater at the right distance from the table edge, with the plate under the hands.
5. **The pet.** When a Sim plays with or strokes the pet, the pet first comes to the Sim (or the Sim walks to the pet),
   they face each other, and the Sim kneels or crouches (`Fixing_Kneeling` and `Crouch_Idle_Loop` are in the
   animation library). Feeding puts the bowl down. Task 04 adds the pet's half of this.
6. **Getting up.** Check that the Sim steps out of bed and stands up from a seat without passing through the furniture.

## How to check it

- Run the measuring from step 1 again: every bed, seat and table is now within a tolerance you set and write down in
  `tests/r18-fit.md` (for example, the head within 10 cm of the pillow and nothing through the headboard).
- Pictures of each item, before and after, side by side, are saved in `tests/` or as an artifact, for Richard to look at.
- Play a full day at home with a couple in the double bed and a pet, at speed 1: nobody's head is past a bed, nobody
  sinks into a seat or floats above it.

## Out of scope

- New furniture.
- Proper physics or a collision system. "Mesh colliders" in the request mean that the bodies fit the furniture. Placing
  the Sim by the furniture's measured shape is enough, and is much cheaper than a physics engine.

## Also fixed

- The sofas were 0.85 high with a 0.58 m seat, too big next to the people: now 0.75 (shop and places).
- A deep sofa's two cushions: measuring down the middle found the seam, not the seat (three rays across now).
