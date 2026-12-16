# R18-01: A pot of flowers that has flowers

**Status:** done on branch `life-sim-r18`. The pot is made in code (`world.mjs` `MADE.FLOWER_POT`): a terracotta pot,
26 leaves and 14 flowers in five colours on an even spiral, four draw calls (the old plant was three). Seen in the
game at home, and the town houses that furnish with `flowerPot` get it too. The seasonal look (step 3) is not done.

## What is wrong today

The shop sells "A pot of flowers" (`shop.mjs`, id `flowerPot`, icon 🌺). Its model is Quaternius's `Houseplant_7`,
which is a black pot, brown soil and green leaves. The model has no flower colours at all: its only materials are
Black, Brown and Plant_Green. So the player buys flowers and gets a green plant.

## What to build

1. Make a pot with flowers on it. Either build it in code as `MADE.FLOWER_POT` in `world.mjs` (the planter and the
   easel are made this way, merged per material), or model it in Blender and export a GLB to `assets/furniture/`.
   Use the flower colours the garden already uses (`dressing.mjs`, the flower bed) so it matches.
2. Point the `flowerPot` shop entry at it. Keep its price, `fit`, `trim` and beauty.
3. A pot of flowers could take the season's look as the garden does (`seasonLook`): fewer flowers in winter. Do this
   only if it is a small change.

## How to check it

- Buy a pot of flowers and place it at home. It shows flowers of at least two colours, in daylight and at night.
- The shop's picture of it shows flowers too.
- Draw calls in a furnished home go up by no more than two.

## Out of scope

The other house plants. They are green plants and are sold as plants.

## Also fixed

(Add a line for each other fault found and fixed while doing this task.)
