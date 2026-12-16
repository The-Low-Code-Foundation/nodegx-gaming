# R18-03: Puddles you can see and splash in

**Status:** done on branch `life-sim-r18`, checked in headless Chromium: [tests/r18-fit.md](../tests/r18-fit.md)
(the puddles section).

- `world.mjs` `PUDDLE`: a flat pool made in code, its rain rings drawn by its material. Four on the park's paths, one
  by every other garden hedge on Sunny Lane's front pavement. They are things in the place (`use.puddle`, offers
  `puddle`), off the walk grid, drawn only while wet (`wetPuddles`, from page.mjs `puddlesTick`: full after two game
  hours of rain, dry three hours after it).
- Clicking a puddle offers "Splash in the puddles" in the rain. On the street, that works from indoors too: they go out
  of the front door first (`GO_STREET`). The offer is gone from the park's dance floor.
- `act: 'splash'`: two-footed jumps (`Jump_Start`, `Jump_Land`, now loaded; sim.mjs `splashAbout`), with a burst of
  drops at each landing (dressing.mjs `splashLook`, one draw call for all of them). A happy face.
- Free will leans toward it for sporty, cheerful, joker and messy Sims and away for neat ones (traits.mjs `likes`); the
  `puddles` wish the same way.
- Not done: wellies (step 5).

## What is wrong today

Splashing in puddles is already in the game, but a player is unlikely to find it, and it does not look like splashing:

- The offer is `splashPuddles` in `actions.mjs`, under `parkDance`. It shows only when it rains (`weather: 'rain'`),
  only in the park's dancing spot menu, and nowhere else.
- No puddles are drawn. The rain look (`dressing.mjs` `weatherLook`) is falling drops and a grey sky.
- The Sim plays the dance clip (`act: 'dance'`), so it looks like dancing in the rain, not splashing.
- There is a wish for it (`wants.mjs` `puddles`), so a player can be asked to splash and then not find where.

## What to build

1. **Puddles that show.** When it rains, puddles appear on the street, in the garden and in the park: flat shapes on
   the ground with a darker, shiny surface and rings where drops land. Make them in `dressing.mjs`, so they are only
   looked at and stay off the walk grid. They grow while it rains and dry up over a few game hours after the rain stops.
2. **Click a puddle to splash.** Each puddle (or a few chosen ones) carries the `splashPuddles` offer, so a player clicks
   the puddle itself. Remove the offer from the park's dancing spot. A Sim at home can go out to the garden puddle, or
   the street one, without a trip to the park.
3. **A splash that looks like one.** Jumping with both feet (`Jump_Start`, `Jump_Loop`, `Jump_Land` are in the animation
   library), with a burst of water drops on each landing. A cheerful face (`face.mjs`). The Sim's hygiene goes down,
   as now.
4. **Free will and the wish.** Free will may pick it when it rains, as now, for a playful Sim (sporty, cheerful, joker)
   more than a neat one. The `puddles` wish points at a puddle the Sim can reach.
5. **Optional:** wellies (boots) as a look for a rainy day, if the wardrobe has something close. Leave it out if not.

## How to check it

- `?weather=rain`: puddles show in the garden, the street and the park. Clicking one offers "Splash in the puddles".
  The Sim walks there, jumps with splashes, and gets the `splashy` moodlet.
- `?weather=sun`: no puddles, no offer.
- After the rain stops, the puddles shrink and are gone within a few game hours.
- The frame time in the park when it rains goes up by less than 1 ms on the Mac.

## Out of scope

Wet clothes, umbrellas, and a weather system change. Puddles follow the weather that is already rolled each morning.

## Also fixed

(Add a line for each other fault found and fixed while doing this task.)
