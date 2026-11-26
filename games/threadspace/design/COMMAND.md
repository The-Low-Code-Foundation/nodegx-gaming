# Command: the carrier as a fleet you run, and a crew you look after

Written on 26 November 2026 after the fourth play-test. This replaces "The new course (21 November 2026)" in
[`ROADMAP.md`](ROADMAP.md) as where the game is going. What the old course built is kept and reused. What changes is
the player's place in it.

## What the play-test found

- **Free roam is the fun part.** With nobody giving orders, the carrier is a playground: every seat, every system,
  every room. Playing the career is the boring part: talk to someone, put on a suit, then wait while a careful crew
  pilot takes about ten minutes to dock the cutter.
- **The trouble is the job, not the missions.** A deck hand doesn't get to decide much, and that is true to life,
  which is why it plays badly. Starting as the captain is no answer either: the player hasn't earned it.
- **Raids appear out of nowhere.** A raider turns up already in gun range. Under real physics (no drag, flip and
  burn) it would be seen burning in from a long way off, minutes before it could shoot.
- **The ship feels empty.** There are too few people, and too many of them stand still. In the hangar, suited crew
  stand on the gangways doing nothing.
- **Smaller things:** dark round decals at every doorway (fixed, below); a knock leaves the red edge up with nothing
  to heal it, so the next bump puts you in the sick bay (fixed, below); the first-person arms ended in mid-air short
  of the screen edge (fixed, below).

## The pitch

**You are the ship's command, not one of her crew.** You get the same three views Homeworld and The Sims give you,
over one simulation:

| View | What you see | What you do |
|---|---|---|
| **Space** (the Homeworld map) | The patch of space you are in: your carrier and everything she has launched, contacts burning toward you, wrecks, rocks, objectives. Paused or slowed while you plan. | Give orders: move (the flight planner works out the turn, burn, coast, flip and brake), attack, escort, launch, recover, salvage, board. Set each ship's weapons state. Fast forward a long approach. |
| **Ship** (the Sims view) | The carrier opened up deck by deck in the cutaway, with every crew member drawn where they are and what they are doing. Each room shows its job, who is in it, and whether it is working. | Look after the crew: put a recruit in a job where one is short, move a tired gunner off the watch, watch moods and needs, build a gym, a training room or a meditation room in an empty room. |
| **Person** (first person) | Through the eyes of any crew member you pick. | Take over what they are doing: fly the cutter that is launching, lay a turret, walk to the galley. Let go, and they carry on by themselves. |

Possession answers the "earned it" problem without a career. You aren't promoted into the pilot's couch, you ride
along with the pilot and take the controls, the way Homeworld's player is the fleet itself. The game rewards you for
choosing where to be, not for climbing a ladder of chores.

**The single-player game is a run of missions, Homeworld style.** Each mission is a new patch of space the carrier has
burned into, with things to do there (salvage a derelict, see off a raid, take a ship, find what a signal was). When
they are done, she burns for the next one. The long burns between missions are where the Sims side of the game lives:
the crew rest, train, fall out, recover from the last fight, and new recruits come aboard.

## My view of it

The pitch fixes the boredom problem, and it puts most of what already exists to work. The cutaway is already a
dollhouse view of every deck. The watch bill already says who stands where and when. `content/rooms/` already gives
rooms keepers and days. The crew pilot (`pilot.mjs`) already plans flip-and-burn moves. The first game's command map
(`command.mjs`) and orders (`orders.mjs`) were already marked to lift. Rooms brought to life, the arms, the surfaces,
the sound and the damage all keep their place: you now see them through many people's eyes instead of one hand's.

Three things to be careful about:

1. **One world, one ship in detail.** Today each ship is its own page, and changing ship loads the other ship's page.
   Possession needs to jump from the carrier's bridge to a cutter's gunner, or to a frigate alongside, in a moment.
   The architecture this needs: every ship in the patch of space exists cheaply (place, velocity, hull, magazines,
   crew as a summary), and only the ship you are looking into is built in full. Switching ships builds her interior
   in the same page and drops the last one's. This is the hardest refactor in the plan (`main.mjs` assumes one ship).
   It belongs with the space map, not before it. Until then, possession works across ships through the existing
   airlock crossing (a page load behind the airlock card), which is fine for the cutter.
2. **About 730 people aboard.** Full Sims-style needs for all of them is too much to manage and too much to simulate.
   I suggest about 40 named people (officers, pilots, gunners, the chiefs, the keepers of rooms brought to life), each
   with needs, moods, traits and a history. Everyone else is counted per department and watch section: how many,
   how tired, how happy, how trained. Recruits join as named people or as numbers, by role.
3. **Realism on the map.** Homeworld ships turn and stop on a coin. Ours can't, and that is the game's character. Orders
   on the map show the plan as it really will be flown: the burn, the flip, the arrival time. An enemy's approach is
   a line you can read minutes ahead. This makes the map more interesting, not less.

## The phases

Each is one to three sessions. 1, 2 and 3 can run side by side now. The rest wait for them.

### 1. Seen coming (independent, now) [play-test 4]

A raid starts as a contact far out (the drive plume, picked up at 150 to 300 km), on the plot and called by the CIC.
The raider burns toward the carrier, flips, and brakes to match her speed. It is in gun range only after two to four
minutes. That time is yours to prepare: general quarters, radiators in, fighters launched to meet it, the broadside
turned to bear, cutters away. Its plan is real (the bandits' Newtonian pilot already exists), so a raider that brakes
late overshoots, and one you meet early is fighting while still braking. Includes: contacts with a classification
that firms up as they close (UNK DRIVE, then the class), ETA and closing speed on the nav plot and the CIC plot, the
CIC's calls (new contact, bearing, range, closing, time to weapons range), and time compression while nothing is in
range, so the wait is a choice and not a chore. The scripted checks' raids keep a `?near=1` start so their hashes
can stay as they are.

### 2. A crew that lives (independent, now, art heavy) [play-test 3] — done 26 November 2026

Two or three times the people aboard, and every one of them doing something. Two tiers. Near you, the full Rocketbox
people (the current count is the budget). Further off, a cheap crowd: slimmed models (`tools/slim-person.py`: one
material, small textures) or, if needed, instanced crowds with baked animation textures. In the hangar, suited crew
who work: towing crates along the gangway, checking a fighter, hauling a hose, drifting between tethers, not standing
on a spur. Better weightless motion (`floating.mjs`): push, glide, catch, and turning to face the work. New character
models that the Life Sim game can use too.

**Done (26 November 2026).** What was built:

- **Two tiers** (`src/carrier/crowd.mjs`): every crew member has a full look and a crowd look on the same skeleton.
  The crowd look is the dressed person baked into one skinned mesh, with vertex colours and one shared material, so
  it costs one draw call and no textures. The nearest 12 within 13 m get the full look. Instancing was not needed.
- **More people.** The cast is 12 (six more Rocketbox adults). The drums draw up to 30 off-watch hands, up from 12. A
  room's people do a round of clips for what they are there for (eating, resting, chatting, the gym, a bench, a
  console). Some walkers in the ring corridor stroll, and groups of two or three stand talking at its walls. People
  pass along the fixed hull's long passages (`traffic.mjs`). Station crew at a console or bench do a round of work.
- **The airless hangar** (`hangar-crew.mjs`): eleven suited crew at work. Two tow crates on lines, three check
  fighters (out along a spur, along her flank, round to her nose), two haul hoses from reels, and three drift between
  holds in the forward bay on lanyards. The routine's hangar posts are taken into these jobs. The repair hands drift
  about near their posts between jobs and are off their plates (fighter-repair.mjs `wander`). Nobody stands idle on a
  spur.
- **Weightless motion** (`floating.mjs`): attitude on a spring, so a catch swings past upright and back, a slow roll
  in a long glide, a pace of each person's own, work stops on the way (turned to the work, doing it), and a
  one-push crossing for drifters.
- **The numbers** (same pane, pixel ratio 1, the base commit against this one, `tools/frame-measure.mjs`):

  | Place | Before: in view / drawn | After: in view / drawn | Before ms | After ms |
  |---|---|---|---|---|
  | Hangar, down the gangway | 4 / 6 | 14 / 14 | 14.3 | 15.0–16.0 |
  | Crew tunnel | 3 / 9 | 8 / 22 | 10.5 | 11.3 |
  | Ring corridor, seg 8 | 9 / 12 | 9 / 23 | 10.1 | 10.8 |

  The frame times are within the pane's noise. Hiding the eleven hangar workers in the same page changed nothing
  measurable (about 15 ms either way). The ring's count in view depends on the hour and where you stand: it showed 10
  to 14 at other times.

**For the Life Sim game** (`games/life-sim`, not changed here). It already has all twelve adults and the new clips,
because they came from it. The crouch came from the Triage game. What it could take from here:

- `src/carrier/crowd.mjs`: the baked crowd look (bake, `crowdMesh`, `lodFrame`). Life Sim dresses its people with
  the same wardrobe, so the bake's colour pass (the wardrobe's recolour worked out on the CPU) should fit as it is. It
  would let a street or a party draw many more people.
- The soldiers (`assets/people/Military_*.glb`, slimmed by `tools/slim-person.py`) as lenders of work clothes and
  uniforms.
- The Triage game's `Medical_*` people (`games/triage/assets/people/`).
- `ACTS` in `crew.mjs`: rounds of clips by activity, which a Sim's free will could pick.

### 3. God mode, first cut (independent, now) [1.1, 8]

- **Retire the deck hand's career.** The game opens as the command, not as a new hand; `content/careers/service.json`
  stays on disk for the scripted check (`?career=service`), and the default is free roam with the views below.
  The "who you are" card goes, and the arms take the body and clothes of whoever you are in.
- **The ship view**: the cutaway with every crew member drawn and clickable. A card per person (name, job, where they
  are, what they are doing, their watch), a list by department, follow camera.
- **Possession**: from the card, "Go into them". You are in first person where they stand, doing what they were
  doing (at a gun, at the helm, walking). Let go and the routine picks them up again. The crew member you left keeps
  your place in their task.
- Tab between the views; one key back to the last person you were in.

### 4. The space map (after 1 and 3)

Lift `command.mjs` and `orders.mjs` onto this engine, with flip-and-burn plans drawn and timed. Orders for the
carrier, her fighters (as flights) and her cutters. The one-world-many-ships refactor above. Time compression on the
map. Possession from the map: click a fighter, then its pilot.

### 5. A bigger carrier (after 4: the map says what the fleet needs)

Grow her in `design/ship-designer.html` and regenerate (`tools/carrier-v2.mjs`, the Blender script). This is a step
up, not a jump: today she is 314 m long and 336 kt, with six fighters and two cutters. A hangar for twelve fighters and
four cutters; a dock or tow points for a frigate alongside; a second drum ring if the crew grows. Every system reads
the layout, so most of the code follows by itself. The scripted checks' baselines will all change, so measure them
again in the same session.

### 6. The crew as Sims (after 3 and 5) [1.3, 7]

Lift from the Life Sim game (`games/life-sim/src/game/`): `needs.mjs` (needs and moodlets), the free will in
`life.mjs`, `actions.mjs` (what a thing offers), `traits.mjs`. Needs aboard: sleep, food, hygiene, company, fun,
fitness, stress, health. Each room offers some of them (the galley and messes food and company, berths sleep, the
heads hygiene), so a crew member's mood says which room the ship is short of. Recruits come aboard between missions;
the jobs board shows where the ship is short, and you assign them. **Rooms you buy**: the drums hold about 50 spare
rooms. Build a gym (fitness, stress), a meditation room (stress), a training room (skills: gunnery, piloting, damage
control, faster with an instructor), a chapel, a bar, a hydroponics bay (food, morale), a library. Each one is a room
brought to life (`content/rooms/`) with its keeper, its day and its tasks, like the galley. Resources pay for them.

### 7. Missions in patches of space (after 4)

A mission file per patch of space: what is there, the objectives, what comes in and when, the burn out. Resources
from salvage and objectives (Homeworld's RUs), spent on rooms, repairs, ammunition and recruits. Between missions the
long burn runs the ship's clock forward with the crew living through it. The first mission is the opening.

### 8. Space walks from the cutter (after 7) [9]

Out of the cutter's airlock in a heavy suit on a lanyard (`weightless.mjs` `tether()` is already the hangar's) with
the puffer, to grab salvage the ship can't take aboard: crates, a data core, a body, a sensor. Stowed in her hold and
counted in the mission's resources. The first game's `controllers/eva.mjs` is the starting point. Not from the
fighter.

### 9. Boarding and prizes (after 4 and 8) [10]

From the lift table in `ROADMAP.md`: match velocity and dock port to port, the boarding fight (the first game's
`controllers/board.mjs`, taught to fight weightless), claim or scuttle. A prize is a layout folder like any ship, so
small ones go in a berth and big ones fly alongside on the map with a prize crew you sent across (taken out of the
carrier's departments).

## Fixed on 26 November 2026

- **The dark circles at doorways.** The round wear decals (thresholds, boot marks, tracked dirt, worn spots by seats)
  are parked: `PARKED` in `src/carrier/sets/wear.mjs`. The long worn lanes and trails, hand smudges behind rails,
  and the galley's and machinery spaces' grime stay.
- **Healing.** A first aid box (white, green cross) over every puffer refill point in the fixed hull, and on a drum's
  ring corridor every fourth segment: E patches you up, the injury and the red edge gone
  (`src/carrier/weightless.mjs` `firstAid`, `Floater.patch`). Injuries heal by themselves at 0.5 a minute (was 0.15:
  a bad knock kept the red edge up for six minutes), and at 6 a minute in the sick bay (`ward`).
- **The arms.** Your first-person body is now the whole outfit but the head and neck (it was the forearms and 9 cm
  above the elbow). A reaching arm runs from the hand off the edge of the screen, and looking down you see your own
  jacket and shoulders. It is all out of view at any look short of steeply down. The legs keep their rest pose
  (`src/carrier/arms.mjs` `build`).
