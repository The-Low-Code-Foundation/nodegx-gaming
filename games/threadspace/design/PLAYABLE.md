# Playable: Homeworld to look at, FTL to run

Written 27 November 2026, after Richard played the overnight build (the nine COMMAND.md phases, tip `threadspace/boarding`).
The mechanics are there. What he sees is not the game he described.

## What the play found

| Where | What's wrong | Why it happened |
|---|---|---|
| **Outside the carrier** | The drums look like solid octagonal blocks. No spokes, no lift shafts, no sense of two wheels turning. | The spokes and lifts are built (`drum.mjs` `drumOutside`), but they sit inside the fixed armoured sleeve, so you only see them through its open ends. |
| **Space map** | A flat chart: thin rings, labels, black. Nothing like Homeworld's zoom-and-pan world. | Phase 4 drew it as a 2D canvas over the view and switched the 3D scene off, so time compression would be cheap. |
| **Ship view** | Panels everywhere (deck list, crew list, status board, mission log, help line). You can't see the ship. | Each phase added its own panel. Nobody took one away. |
| **No cutaway** | The first carrier's ship view sliced the roof off a flat deck so you could see every room at once, the view Richard said could one day be an FTL-style game. It's gone. | Drum rooms sit round a circle, so a flat slice through a drum cuts nothing useful. The view stayed the same while the ship changed shape. |
| **Orders** | Click "go" and nothing happens until you unpause, so you can't tell whether the order took. | The map opens paused and waits on a target (phase 4 decision). Nothing answers back when an order is given. |
| **Following ships** | Once ships launch you can't zoom in on one, follow it, or orbit it to watch what it's doing. | The map is 2D and the 3D view is off while it's open. |

The common cause: every phase kept the carrier experiments' scaffolding and added panels on top. This plan takes it away.

## The rules from here

1. **The screen belongs to the world.** At most four things on screen at once: a thin top bar (time, speed ×, paused,
   resources), a card for what's selected (bottom left, only when something is), the orders for it (a short strip
   along the bottom), and up to three lines of mission objectives (top left, can be folded away). Everything else
   (status board, crew list, recruits, rooms, help) opens on a key or an icon and is closed by default.
2. **One camera, one world.** There is no separate chart. The space map is the 3D scene zoomed out. The mouse wheel
   goes in one continuous move from a fighter's tail to the whole patch of space, Homeworld style. Past a certain
   distance a ship gets an icon and a name alongside its model.
3. **Anything you do answers at once.** An order draws its path, the ship acknowledges it on the radio ("Red flight,
   moving to the ice rock, forty seconds"), and its card shows the queued orders, even while paused.
4. **Look in, don't read.** The ship view is a picture of the ship with its people in it, not a list of them.

## The work, in order (each step playable when it's done)

### 1. Clear the screen (quick win) — built 27 November 2026
- One HUD shell: the top bar, the selection card, the orders strip and the objectives. Status, Crew, Rooms, Recruits
  and Help go into drawers behind icons on the top bar (keys: I status, C crew, H help). All closed at start.
- The control help shows once for each view, then folds to a "?".
- Check at 1280×720: at least 70% of the screen is the world.

### 2. Orders that answer back — built 27 November 2026 (replies are subtitles; recording them is open)
- The game runs in real time when you open the map. Space is a tactical pause, shown by a clear PAUSED band along the
  top edge.
- An order given while paused is drawn solid in the flight's colour with its ETA and marked QUEUED on the card. When
  you unpause, the first leg lights up and the radio acknowledges it.
- Every order gets a radio acknowledgement: lines pre-rendered with Gemini TTS, the radio effect added in Web Audio,
  subtitles meanwhile.
- Auto time compression stays (×1 while anything is in reach) and shows in the top bar.

### 3. One camera: the Homeworld map (the big one) — built 27 November 2026 (see the end)
- The 3D scene stays on. Lift `space-map.mjs`'s drawing (rings, tracks, plans) into 3D lines and sprites in the
  scene. The cheap ships from `fleet.mjs` get real models, built once and instanced: the fighter, cutter and raider
  `.glb` files.
- Camera: drag to orbit the focus, right-drag to pan, wheel to zoom from 30 m to 60 km on a curve. Double-click a ship
  (or press F) to focus on her: the camera eases over and then follows her. Torpedoes and enemies can be focused
  too. Backspace goes back to the last focus.
- Move orders use Homeworld's disc: a faint plane appears under the selected ship, click to place the point, Shift
  and drag to set the height (so height orders arrive at last).
- Background: the sector's nebula skybox (`space.mjs` `SKIES`). The grid and range rings show only while you're
  giving an order.
- Level of detail: within about 3 km you see the model, beyond that the model plus an icon with a name, and beyond
  about 20 km just the icon with a short trail. That way time compression stays cheap.
- The cheap/real swap for possession stays as it is. Focusing a ship builds nothing; going into a pilot does.

### 4. The cutaway, reborn FTL style — built 28 November 2026 (see "Step 4, built" at the end)
- **The whole ship, side on.** Hold C or zoom right in on the carrier: the camera swings to a fixed side-on view and the
  hull is cut lengthwise (`cutaway.mjs` already has the lengthwise section). You see the spine, the hangar with its
  fighters, the bridge tower and the engine rooms as one floor plan. Rooms are tinted by what they're for, crew are
  small figures walking about, each with a need bubble over their head (Sims style) when something's wrong.
- **The drums as wheels, held still.** Richard (27 November): a camera on a spinning ring would make you sick, and dots
  whizzing past are useless. So the drum's plan is drawn **de-spun**: click a drum and the view looks down its axis,
  cut across, in the drum's own turning frame. The wheel holds still on screen, like a floor plan: the ring of rooms
  round the rim, both decks, the spokes and lift cars, people walking about. Only the faint stars and the fixed spine
  behind it turn, slowly (a turn every 16 s), and they are dimmed. The camera never spins with anything you look at
  closely. (The fallback, if the still circle still reads badly: the ring unrolled into a flat FTL strip of 40 rooms.)
  From outside, at the whole-ship level, the wheels are shown as they are, turning (step 5).
- Click a room: a small card next to it (who's there, what it gives, what's short). Click a person: their card, and
  "Go into them". No lists unless you open the Crew drawer.
- Damage shows here as FTL does: rooms flash red, breaches vent, and damage control teams can be seen running.

### 5. The wheels outside — built 27 November 2026 (lift cars not moving yet)
- The armoured sleeve becomes an open frame: armour bands at each end, then longerons with gaps between them, so from
  outside you see the two wheels counter-rotating inside, the spokes, and the lit lift cars going up and down. Rebuilt
  in `tools/blender/carrier_v2_build.py` (the hull) and `drum.mjs` (`drumOutside`, moving lift cars).
- The `ship-designer.html` design (`twin-drum`) gets a "sleeve: open frame" option so later ships can choose.

## Where it's built

A new branch, `threadspace/playable`, cut from the `threadspace/boarding` tip so the crew sim, missions, EVA and
boarding all come along. `main` stays where it is until Richard plays this. Steps 1 and 2 are a session together,
then one session each for 3, 4 and 5. Steps 4 and 5 can run side by side once 3 is in, because they touch different
files.

## Decisions (recommended answer first)

1. **Sleeve**: an open frame so the wheels show from outside (recommended), or keep the solid armour and show the
   wheels only in the cutaway.
2. **Drums in the ship view**: an end-on wheel cutaway (recommended), or unrolled into a flat strip of rooms.
3. **Pause**: the map runs live and Space pauses it (recommended), or it opens paused with a clear queued state.
4. **Base**: build on top of the overnight branches (recommended), or start from `main` and take only the phases worth
   keeping.

## Built so far

Steps 1 and 2, on `threadspace/playable` (27 November 2026), checked in the browser at 1280×720:

- **The screen**: `src/carrier/screen.mjs` and the "screen belongs to the world" section at the end of `carrier.css`.
  The ship view at start shows the ship, the top bar, the mission's current objective, the clock, four drawer buttons
  and one level chip. The crew list (N), the status board (I, also on the map now) and the keys (?) are drawers,
  closed at start; each view's keys show by themselves for 9 s the first time.
- **The map**: runs when opened; Space (or P) pauses, with a striped PAUSED band across the top; arming an order no
  longer pauses. Each order rings its target, says QUEUED on the card while paused, and gets a reply line ("Blue lead:
  Copy, move to a point 3.2 km from the carrier. Queued: we go when you run time."). With nothing picked the fleet is a
  strip of chips along the bottom; the picked ship's card is bottom left, her pilots and crew folded.

Left from these two steps: the replies are not voiced (Gemini lines to record), the drawers do not remember their
state across page loads, and the help text still lives in `hud.mjs` `KEYS` as one long line per view.

Then, the same day, from Richard's second look:

- **The ship view opens on the whole ship, uncut** (`cutaway.mjs` `level = 0`); a deck is cut only when you pick one.
- **A free camera in the ship view** (`cutaway.mjs` `CAM`, `move`, `focusAt`, `unfollow`): W A S D or the arrows move
  the middle of the view across the screen (Q E down and up), faster the further out; right-drag (or Shift-drag) pans;
  the wheel zooms toward the mouse; double-click anything (her hull, a station, a ship) and the camera glides to it and
  keeps it in the middle as it moves. Moving lets go of anything followed, a person followed from the ship view too.
- **The open sleeve** (step 5): `tools/blender/carrier_v2_build.py` builds it as eight longerons on the octagon's
  corners, eight lighter ribs along its flats and a hoop round each wheel, between the heavy end rings and the ring
  between the halves; the plating, its inner skin, the inner frames and the hatches are gone. The ship view's whole-ship
  level shows the drums' real outside (`drum.mjs` `drumOutside`) instead of the room blocks, and their belts are marked
  so you see them turn: a pale panel every fifth segment, an amber band over each spoke, two rows of lamps.
  Not changed, so out of step with the picture: `integrity.mjs` still treats the sleeve as armour a shell meets
  (`meets`), and the drums are still not solid to a fighter, who can now fly in through the frame's gaps.
- **"Go into them" is now "Take control"** everywhere the player reads it, "Let go" is "Hand back", and the ship view's
  line says "controlling Lt Varga".

Then, from Richard's third look (sending the cutter out for the cargo pod):

- **The orders pane** (`space-map.mjs` `drawOrders`, `#c-mapnow`, top right on the map): every ship that has orders or
  is out, one line each: her state now (GETTING READY, LAUNCHING, OUT, COMING ABOARD) and the order she's on ("launch,
  then salvage the cargo pod"), marked QUEUED while time is stopped. Ships aboard with no orders share one line. Click a
  line to pick her.
- **Folded lists stay open**: the map's card is drawn afresh whenever a number on it changes, which closed any list you
  had opened ("Her crew"). It now remembers which ones you opened, by their titles.
- **A cutter leaves at flight control's speed**: the cheap cutter on the map has her real drive (thrust over mass, at
  three quarters), but she went straight to her 220 m/s cruise off the cradle, while flown for real she keeps to 20 m/s
  inside 900 m of the carrier. The map's cutter now does the same (`fleet.mjs` `NEAR`), opening up over the next
  kilometre (the mover's coast burns again when its limit rises: `flightplan.mjs`).
- **Going into her gunner keeps her mission**: crossing to a cutter (`fleet.mjs` `crossTo`) now carries the map's
  order (`orderFor`: home, hold, fight, or goto a point, a move's or alongside a mission's thing), and her helm flies it
  whoever you went into (`crew-orders.mjs` `fromMap`). Before, her helm only knew "as needed", so she drifted on at
  cruise speed into the carrier. Her pilot first brings her to rest (`pilot.mjs` `fly_stop`: tail first, the drive
  throttled back as she slows, the jets for the last metre a second), and any stretch that starts already too fast to
  stop turns over and brakes before anything else. Checked: handed over 1.5 km out and 145 m/s inbound, she stopped
  650 m off the hull, flew to the holding point and came down the lane.
  Left: a salvage order crossed over flies her alongside the thing and holds; taking it aboard happens only on the map.
  And coming back to the map from her page starts her afresh where her page left her, without the map's plan.

## Step 3, built (27 November 2026)

- **One camera**: the map is the 3D world. `space-map.mjs` keeps its own camera (orbit round the focus, under her as
  well as over, pan, an eased zoom from 30 m to 400 km) and main.mjs `drawSpace` renders the scene from it every frame,
  paused or not, with the fighter's tone mapping and bloom. The map's canvas is clear and draws only the overlay.
- **What you see, by distance**: close in, a ship is her model with her name under it; past `MODEL_PX` (9 px on
  screen) she is her icon and her name, as Homeworld's tactical overlay. Her numbers show when she is picked or under
  the mouse. Names that would land on another are left out until hovered. Each ship leaves a short fading trail (two
  dozen points, one every half second); a cheap ship's tail glows while her drive burns. White brackets, sized to her,
  round the one picked; faint ones round the one under the mouse. A scale bar bottom right.
- **Focus and follow**: double-click a ship, a contact or a mission's thing (or F for the one picked, C for the
  carrier): the camera glides over to her, closes in to see her if it was far out, and keeps her in the middle.
- **The move disc**: M, then a ring round her at her own level out to the cursor, the spoke to the point, its plan
  and time. Hold Shift and move the mouse up or down: the point rises above her or sinks below on a stalk ("above her
  68 m"); let go and it stays at that height. "After the rest of her plan" moved from Shift to Ctrl (or ⌘).
- **Grid only when ordering**: range rings and bearings show while an order is being given; the weapons range while a
  raid is about.
- **Round her, not through her**: on the 2D chart the cheap ships flew straight through the carrier's hull and nobody
  could tell. `fleet.mjs` `roundHer` now gives them the real pilot's route (pilot.mjs `route` round her hull's boxes):
  out of the bay side, then over, under or round her, re-worked once a second of game time; the mover plans afresh at
  each new point.

Then, from Richard's look at step 3:

- **A map cutter flies like a ship**: she used to keep her nose where it was and slide to the point. Her flight spec
  now has `face: true` (flightplan.mjs: on a jets hop longer than four times her tolerance she turns to face where she
  is going), and `fleet.mjs` `drives()` works out each frame what her drive and jets must be doing from the change in
  her velocity and spin (main throttle from the push along her nose, jets from the rest) and lights her own plumes and
  puffs with newton.mjs `updatePlumes`, as when you fly her. The map's own tail glow is skipped for a ship that has
  real plumes. Her brackets and name sit on her centre of mass (`Craft.mid`), not her layout's origin.
- **The drums at every cut level**: picking a deck in the ship view used to show the drums as solid blocks; now
  the outside of the drums (sleeve, rings, spokes) shows at every level, as in "Whole ship", and is never clipped
  (`drum.mjs` marks its materials `uncut`).
- **Frigates**: three concepts (Heron escort with counter-spinning crew pods, Marten spinal-gun gunship, Shrike
  boarding frigate) were mocked up; Richard picked the Heron and the Shrike, and both are built (below).

## The frigates (27 November 2026)

Two new ships between the cutter and the carrier, in the starting fleet:

- **The Heron** (`node tools/heron.mjs`, `ships/heron/`): an escort frigate, 75 m, 3,100 t. One weightless deck down her
  spine, bridge to engineering, with the captain's cabin, airlock, workshop, stores and wardroom off it; two turrets
  (dorsal and ventral), chin and aft close-in guns, two forward tubes, folding radiators. Her crew live in four pods on
  two collars round her neck, which turn opposite ways: out, the arms run the pods to 18 m and spin them up to 4 rpm
  (about a third of a g); stowed, they stop level and run in to lie along her neck. Six posts: captain, gunner,
  navigator, engineer, bosun, steward.
- **The Shrike** (`node tools/shrike.mjs`, `ships/shrike/`): a boarding frigate, 70 m, 3,400 t, two weightless decks:
  bridge, quarters, prize berths, workshop and winch room above; the marines' assault lock behind a breaching collar in
  her bow, armoury, brig, sick bay, galley and mess below. One turret, three close-in guns, two tubes, tow booms aft.
  Ten posts, a marine sergeant and two marines among them.
- Both generators share `tools/frigate-kit.mjs` (the mooring's box, the hull and overlap checks, writing the folder).
  `carrier.html?ship=heron` and `?ship=shrike` run either alone; her start card says what she is (`blurb`).
- **Their moving parts** (`src/carrier/fittings.mjs`, built into any ship whose layout has `pods`, `collar` or `tow`):
  the Heron's pods (reel out, spin up; spin down, level, reel in), the Shrike's collar (runs out) and booms (lift).
  Looks only.
- **The carrier's two moorings** (`tools/carrier-v2.mjs`): the Heron to starboard (`frigate-stbd`), the Shrike to port
  (`frigate-port`), abreast the drum sleeve, each naming its `ship`. `src/carrier/moorings.mjs` builds each moored
  frigate in the carrier's frame (pods stowed), with its own seeded dice so the scripted checks' numbers stay put;
  she is solid to the fighter you fly.
- **On the map** (`fleet.mjs`, `kind: 'frigate'`, units `frigate-heron` and `frigate-shrike`, keys 0 and −): Cast off
  (her lines let go and she slides out on her jets, then the Heron's pods go out and spin up), Move, Attack, Escort,
  Hold, and Moor (to the point off her mooring, the pods stowed first, then alongside). Heavier and slower to turn
  than a cutter; her guns are a turret's, times her turrets. Her card lists her posts with **Take control**.
- **Across to her** (`fleet.mjs` `crossToFrigate`): her page with `?host=carrier&mooring=<id>`, at her mooring, or
  with `&out=` where the map had her, her orders (`&order=`) flown by the hand at her helm in the carrier's frame. At
  her mooring, E at her boarding port is **Cross to the carrier** (`?at=mooring:<id>`: the start card, then Take
  command).
- A claimed prize no longer goes to a mooring a frigate holds (missions.mjs `claim`).

Walking in the Heron's pods (27 November 2026, `src/carrier/pods.mjs`):

- Each of her four pods is a room you walk in: two crew quarters (six berths and lockers each), the galley and mess,
  the sickbay and gym. Each room turns with its pod at the end of its arm, at a third of a g (the HUD says how far
  from her axis and how fast), with windows either side where the stars wheel past.
- The way in is a lift in the spine passage under each collar, one per pod ("Lift out along the arm to …"). It runs only
  while the pods are out and turning, and says why when it won't. The way back is E at the lift trunk's door in the
  middle of the room. Both rides are a fade.
- If the pods are called in while you are in one (the map's Moor, or a recovery), the lift takes you up to the spine first.
- Every scripted check kept its hash (the pods are built only on the Heron's own page). `bump` had already moved with
  the open sleeve (82dbe9cd; the old hull.glb still gives 77d8b58e), now recorded in CLAUDE.md.

Fixed after a play (28 November 2026): the way into the Heron's pods and her rooms was blocked in three places, each
a set laid out for the carrier's big rooms landing in her small ones: a yellow repair locker in front of the aft lift
(damage.mjs `dressKits` now keeps the passage wall clear 1.6 m either side of a pod lift), the engineering control set's
gimbal couch standing in the after passage (sets/eng-control.mjs: the dais, desk and couch need 8 m of room from the
window, so a 4 m deep room gets only the bank, and the engineer stands at it), and the bridge's command couch 1.3 m
inside the bridge door (sets/bridge.mjs: the command step keeps 2 m off the after bulkhead; the carrier's is exactly 2 m
off, so hers is unchanged). The captain's post on both frigates is now that couch. On the cutter, the hatch up into the
dorsal turret was drawn over the crew space's doorway; it is now on the other side of the passage
(tools/cutter.mjs, the turret's `from`).

### The frigates' fighters (28 November 2026)

Mocked up first (an artifact, for approval), then built with the three answers: the frigate refuels her and reloads her
guns and flares, missiles and real repairs only from the carrier; on the map she is launched from her frigate's card and
then flies as a unit of her own on the frigate's key with a dot; her pilot is one of the frigate's posts, on repairs
until she flies.

- **Where she rides** (`rider` in the Heron's and the Shrike's layouts, tools/heron.mjs and tools/shrike.mjs): one of
  the carrier's own fighters (side numbers 13 and 14), radiators spread flat, under the belly with her canopy up in the
  hull, held by two clamp arms on her back. The Heron's is under the spine passage by the airlock (z −18), the Shrike's
  aft under the lower passage's end (z 8).
- **Built** by `src/carrier/rider.mjs` (`buildRider(P)`: the fighter, a dark bay roof, the arms, `set(k)` to close or
  draw them up) on the carrier's page for each moored frigate (after they are made solid, so the collision hashes stay)
  and on a frigate's own page (`G.rider`, part of her outside). Looks only: no colliders, uses or random numbers.
- **Her pilot**: a post on each frigate, "Fighter pilot" (Heron: the ops locker; Shrike: the mess), whose job is
  repairs, so they work about the ship until she flies (crew-orders.mjs gives anyone not at the helm or a gun repairs).
- **On the map** (fleet.mjs `makeRider`, a `rider` flight of one, units `rider-heron` and `rider-shrike`): the
  frigate's card has **Launch fighter** (and her fighter's state); the fighter's card has Drop, Move, Attack, Escort,
  Hold and **Back to her bay**. The frigate's key picks the frigate, pressed again her fighter (her chip reads `0·` or
  `-·`). Launch: the arms open, she falls 16 m on her jets, and is out with her frigate's velocity and 3 m/s ahead.
  Recover: to a point 30 m under the drop, matched to her frigate's velocity, then up into the bay and clamped,
  moored or under way. She won't launch or come in while her frigate is casting off or coming alongside. In the bay her
  fuel and rounds are topped up after `REARM`; her missiles and her hull only while her frigate is at her mooring. A
  frigate lost takes her fighter with her if she is in the bay. Nothing runs until an order is given.

**Flying her yourself (28 November 2026, the same day):**

- **From the map**: her card's **Fly her** (and the ship view's roster: "Heron's fighter", fighter pilot, the Heron)
  puts you in her cockpit (fleet.mjs `board`: the real fighter takes her with `fighter.board(-1, rider)`, where
  `fleet.riderOf(c)` hands over her bay, her home in the frigate's frame and the frigate's velocity). In the bay: W
  (held) draws the arms up and drops her 16 m clear in 4.3 s, then she is yours with the frigate's velocity and 3 m/s
  down. Out where she flies: the real fighter takes her where the cheap model had her, as a carrier fighter's pilot does.
  Tab out of her flying and she flies on with her orders (`swapOut`); let go of her in the bay and she stays clamped.
- **Bringing her home**: no lane. The gate is 30 m under where she drops to; within 250 m of it and under 15 m/s against
  her frigate (the frigate not casting off or coming alongside), E hands her to the bay crew (fighter.mjs `landRider`):
  down under the keel if she is over it, up under the bay, in, and the arms close. The screens say so: the APP screen
  reads "<FRIGATE> BAY CREW", the gate's range, and "under 15 m/s: hand over"; the HUD's speeds are against the frigate.
  Her tanks are topped up in the bay.
- **The pilot's way in**: a floor hatch over her canopy (the layout's `rider.hatch`: the Heron's in the spine passage by
  the airlock, z −18.6; the Shrike's at the aft end of the lower passage, z 6.6, short of the aft ladder), drawn on the
  frigate's own page with a yellow rim. Weightless, you take hold beside it (Space), then E "Down into her fighter":
  across to the carrier's page (`?at=rider:<mooring id>`), seated in her in the bay. Only while the frigate lies at her
  mooring, as her boarding port; under way it stays shut and says her fighter is flown from the host's map.
- **And out**: E in the bay climbs up through the hatch (fleet.mjs `climbUp`): across to the frigate's page as her
  fighter pilot (`possess=post:<k>`, the "Fighter pilot" post), moored or under way.

Not done: the canopy well (you go through the hatch with a fade, not a climb you see), and the fighter seen at work from
the frigate's own page (there she stays clamped); a recess cut into the frigates' lofted hulls (the canopy sits up
inside the hull); the bay's mouth as solid to anything; the rescue tug's tow ends in `land()`, which for her is the bay
crew's path from wherever the tug lets go.

Not done: crew in the pods (the rooms are empty; off-watch hands at the tables and in the berths are next); a lift
ride you see (it is a fade); the pods' weight on things you drop. The
Shrike's collar and booms worked by anything (the boarding and the tow are still the cutter's); coming alongside her
mooring from her own page (the map does it; at her helm you can fly to the point off it, and cross when you are within
150 m and under 2 m/s); Blender hulls for either (they use the lofted hull); the carrier's `hull.glb` rebuilt with the
port mooring's tow plates (it would move the collision hashes); voices for their crews.

Not done from the plan: models are the cheap meshes the fleet already had (no new instancing), no "back to the last
focus" key (Backspace stays "the last one you controlled"), the drag-box select (both built 28 November 2026, evening: B and
Shift-drag, below), and voiced replies.

## Step 4, built (28 November 2026)

- **Side on** (M, or the level chip's "Side on, cut lengthwise"): the camera swings to her starboard beam and looks at the
  lengthwise cut through a long lens (14°), her whole length across the screen (`cutaway.mjs` `sideOn`). Drag and
  W A S D pan (W S up and down her, not into her), the wheel and Q E zoom; she cannot be turned round. The compartments
  the cut shows are tiles on it, tinted by what they are for with a bright edge (`buildTiles`); no name tags. The
  moored frigates are hidden while it is up (they lie across her beam), and the drums' outside is cut too
  (`sectionCut` on its materials), so the spine and hub rings show. Only the crew on the near side of the cut get dots.
- **The drums held still** (K, again for the other drum, or click a drum from outside; Esc goes back): `wheel.mjs`, an
  SVG plan over a dark scrim, two wheels side by side, the fore row of rooms and the aft row. From the rim in: the belt,
  the outer deck, the inner deck, the spokes with their lift cars, the hub ring and the spine. Each room a cell tinted
  by its use, marked (B berths, M marines, ME mess…). The decks are stretched (20 px a metre), so the crew are figures
  standing on the deck, feet to the rim, put into the half's own turning frame (de-spun): the plan never moves. Behind
  the scrim the camera looks down that drum's axis (`endOn`) and only she is drawn, turning dimly at her real rate.
  Arrows round the rim say which way she turns; the title says how fast and what g.
- **Cards**: click a room (side on, or on a plan) for its card next to it (`ship-view.mjs` `showRoom`): what it is and
  where, what it gives the crew (offers.mjs, with how many at once), what is short (holed and venting, thin air,
  damaged, or crowded: the sim's `shortages()` for what it offers), and who is in it (click a name for their card).
  Click a figure for the person's card, as a dot.
- **Needs**: a named person whose lowest need is under 30 has a bubble with its icon over their dot or figure (Sims
  style).
- **Damage on the plan**, FTL style: a room venting flashes red, thin air is blue, a hurt room orange, damage
  control's job (a fire) flickers orange, and each open hole is a red burst on the rim. The side-on tiles leave damage to
  the cutaway's existing tints (integrity.mjs `overlayFrame`).
- Reads only: no random numbers, no colliders, nothing aboard changed. `cutter` (0a74c059) and `raid` (d5b8c156) kept
  their hashes.

The counted crew (28 November 2026, later): the 728 nameless are drawn too. The sim says where they are by room
(sim.mjs `placed`, read only, no dice): a section on watch at its department's workplaces, shared evenly (berths left
out); off watch, each group's time shared out as `groupShares` has it, over the rooms that give each thing by their
places, those past the places waiting in them; the hurt in the sick bay. On the plan (wheel.mjs `crowdFrame`, once a
second) each room has that many small figures in their collar's colour, dimmer than the named and not pickable: those
asleep lying in bunks, tier on tier; the rest standing on the floor; past what the cell holds, "+N". The room's card
says "12 of the crew, 4 asleep, 2 waiting for room". At 13:00 the berths stand nearly empty and the workshops and
messes full; at 03:00 about 270 are asleep. Also fixed: the space map's strip of ships stayed over the ship view after
a visit to the map (`#c-mapcard.strip` beat `[hidden]`).

Not done: the damage control parties are timed, so they appear at the job rather than being seen running there. The lift cars stand
at the spokes' feet. Side on, the tiles cover the fixed hull only; there are no per-room tiles at a deck's level. The
"hold C" of the plan became M, since C is the crew panel.

Also seen while testing, and not from this step: with the voyage saved on the dev origin, the carrier's page logs
"THREE.Object3D.add: object not an instance of THREE.Object3D" at load (the committed code does too; a fresh voyage
does not), so something in the saved crew state adds a missing object.


## Play-test fixes (28 November 2026, later)

- **A frigate's fighter slid about the map with nothing alight.** The fleet's fighters (the carrier's flights and the
  frigates' riders) now carry their layout's thrusters as bare points on the model (`fleet.mjs` `fighterJets`), so
  `drives()` lights them as it does a cutter's: the main drive on the burn and the brake, the reaction jets on the turn,
  the flip and the small corrections at the end.
- **The stern gun pointed through the bridge.** Weapons.json now has `rest` (the bearing a gun goes back to with nothing
  to shoot at) and `stops` (a band of bearings it will not train through). The stern turret rests at 180°, aft, with
  stops at ±40° over the bow, so it never swings into the tower: an order inside the band goes to the nearer stop, and
  a slew whose short way crosses the band goes round the long way (`weapons/turrets.mjs`). This moved the raid, helm,
  bandits and missiles hashes (CLAUDE.md has the new ones; each goes back to the old one with `rest` and `stops` out).
- **The Heron's lifts.** The lift trunk in each pod is thinner (0.55 m from 0.9), and the mess's tables are against the
  side walls, so you can walk past the lift to the galley.
- **The Heron's collars, felt.** At each collar the spine passage opens into a well (`pods.mjs` `well`): end walls with
  the passage's mouth through them, a catwalk with rails, and round it the collar's race, turning at her 4 rpm, with rows
  of handholds and the two lift hatches, signed with the pod each goes to. Float to the catwalk and wait: when a hatch
  comes round in front of you, within reach and not under the catwalk (`inFront`, for 2 to 3 s of the 7.5 between
  hatches), the hint says "Jump in: lift to …" and E leaps you up into its mouth (`walk.mjs` `leapIn`: the camera goes
  straight there, easing into the race's turn), and its lift takes you out to the pod. Coming back, you drop out of
  the hatch onto the catwalk, floating (`leapOut`). You never ride round with the race. (The first cut had you catch a
  handhold and turn with it: the view spun and swung you through the catwalk, and E did nothing at the hatch. Richard,
  28 November 2026.)
- **Walls that flickered.** Two rooms built wall to wall (the frigates' are) each drew a 0.2 m wall slab centred on
  the shared line, so two differently tiled faces sat in one plane and fought for the depth buffer, flickering as you
  moved. Each room now draws only the inside half of its walls (layout.mjs `room`: the inner face where it was, the
  outer face on the line), so neighbours meet back to back. On the Heron, standing still, 3 to 10% of the screen
  changed from one frame to the next; now under 2%, and that is the screens and the crew.

- **The map from another ship's page.** Going into one of the Heron's crew loads her own page, and its map had only
  her in it, to move or hold. Now, on a carried ship's page (a frigate at her mooring, a cutter in her berth), zooming
  out to the map (or Tab to it) goes back to the host's page with the map open on her (main.mjs `toHostMap`,
  `?view=space&from=<unit>`): every ship and every order is there again. She comes back where she was, with her
  speed, attitude and her helm's order (fleet.mjs `arrive`: home, hold, fight or a move), or lying at her mooring or
  on her cradle; Tab goes back across to the person you were in (`G.returnTo`).
- **The rest of the fleet keeps what it was doing.** Each page built its fleet fresh, so after any crossing the
  carrier's flights, cutters and frigates were back on their pads, cradles and moorings. Now going aboard another
  ship from the carrier's page notes the whole fleet in the voyage (voyage.mjs `onLeave`, fleet.mjs `save`): each
  group's plan and weapons, and each craft's state, stores and, out, her place, velocity and attitude against the
  carrier. Her page puts it back as it loads (`load`), all but the ship you went across in and her fighter, whose
  own way back says where they are. Time stands still for them while you are away. A craft mid-launch comes back on
  her pad with the launch still to come; one landing, on her pad and rearming. A note older than two hours is
  ignored (a new sitting), and a scripted check's page (`hold=1`) never reads one.
- **The host's fighters, seen from a cutter.** The carrier built round a cutter's page had the old code-built
  fighters on her pads; now they are the Blender ones, as on her own page (`swapFighters(H)`).
- **Side on, both halves.** The section cut down her centreline, which only opened the passages: the rooms either
  side stood behind the passage walls, and every crew dot was drawn, in front of the cut or behind a wall. Now it cuts
  just inside the rooms off the centreline (cutaway.mjs `sectionCuts`, 2.1 m out on the carrier), so her port half's
  rooms are open with their tiles; M again turns to her starboard half from the port side, and again back. Only the
  people in the half shown get a dot. The passages themselves are not in either half.

Not done: **the carrier's hub, given the same treatment** (the spine opening at the hub ring, the turning base of the
spokes in view, and a handhold to catch). It is the same build on `hub.mjs` (`hubHatch`, `startSwing`), and it waits
on how the Heron's version plays. **Map and cutaway as one view**: built the same day, design/COMMAND.md step 10.

## The map across crossings, made whole (28 November 2026, evening)

Worked from the known list in the last handoff (Richard had not played it since; he chose the list).

- **The fleet flies on while you are away** (Richard's call, 28 November 2026: "catch up on return"). Measured first:
  44 s away (about 30 s on a cutter's page, the rest loading) left Red flight, coasting out at 452 m/s, 19.4 km short
  of where it should have been. Now each carried page adds its game time to the voyage's fleet note as you leave it
  (main.mjs, `onLeave` on any page with a host: `spent`), and the carrier's page flies the fleet through it once the
  missions and the ship you came back in are in place (fleet.mjs `catchUp`, `CATCH_UP`: quarter-second steps, at most
  10 minutes; every group's plan, launches, landings and rearming, with the bay doors and the moored frigates' fittings
  stepped too; no fighting, as the raids stood still with you). Checked: 32 s caught up took Red from 9.3 km to 24.6 km
  and into her flip for the 30 km point; 10 minutes costs 17 ms at load; a recovery during it opens the doors, lands
  both ships, rearms and shuts the doors. The load time itself (several seconds a crossing) is not caught up.
- **Orders kept across a crossing.** The map's whole plan for the ship you go aboard stays in the note (`pending`), with
  what her page was sent (`sent`, `orderFor`). Back on the map (`arrive`), if her page left that order alone, the plan
  is put back whole: an escort stays an escort, a salvage a salvage, an attack keeps its target, and steps queued after
  it are still there; the log says "escort, as before". An order changed aboard her wins (checked: told to hold on the
  cutter's page, she came back holding, her two queued moves dropped). An attack whose target did not live through the
  crossing (raids are not kept across pages) still falls back to the nearest raider or bandit.
- **The frigate's fighter is carried.** She was dropped from the note while her frigate was away, and came back clamped
  in her bay wherever she had been. Now she is kept like any craft (out where she was, flying on through `catchUp`), and
  `crossToFrigate` adds `?rider=out` when she is not in her bay: the frigate's own page shows the bay empty, the arms
  drawn up, and the hatch over her canopy says she is out. Checked on the Heron: her fighter at 3.67 km before, 3.69 km
  after, holding.
- **Drag-box select** (design/PLAYABLE.md step 3): Shift and a left drag draws a box; every ship of ours drawn in it is
  picked (the carrier only if nothing else is in it). Shift-click adds or drops one. A plain left drag still turns the
  view, and Shift with a move armed is still the disc's height. Every order then goes to all of them (`orderAll`):
  right click, M K J, L R H, weapons, Delete; a move spreads them 400 m abreast across the screen (`SPREAD`), and one
  reply names the rest ("Copy, move to a point 2.9 km from the carrier, there in 35 s. With Blue, Gold."). The card
  is the first ship's, under a line naming the others; the orders pane and the brackets mark them all.
- **Back to the last focus: B** on the map (`remember`, `focusBack`): each focus (double-click, F, C, a ship's key)
  notes where the view was, and B walks back through them, a panned view included. Backspace stays "the last one you
  controlled".
- **Zooming out on a prize's page** (was unchecked): it opened a map of its own with only the prize in it, as the Heron's
  page used to. Now it saves the fight into the voyage's prize record and goes to the carrier's map (main.mjs
  `prizeToMap`, boarding.mjs `cutterOut`, lifted out of `back`), the cutter docked to her put back where she lies, on
  her boarding plan (`order=keep`). From a cutter clamped to a prize (`docking.rigid`), the same `keep`: before, her
  page sent "hold" and the boarding plan was lost. Checked both on *The Quiet One*: the cutter back within 7 m of where
  she lay docked, "board the Quiet One" still her plan, the boarding still taken, Tab back to her commander.
- **Not reproduced:** the "THREE.Object3D.add: object not an instance of THREE.Object3D" error with a saved voyage. The
  dev origin's voyage was cleared during this session's testing, and no load since logged it. If it comes back, it
  needs the saved crew state that causes it.

## Formations (28 November 2026, late)

Richard asked for it for fun: ships picked together and moved should get into formation the way Homeworld's do, fly
in it and stop in it, not each fly her own plan to her own point (a frigate is far slower than a flight, so the 400 m
abreast spread arrived strung out over minutes).

- **A move for two or more of ours picked together forms them up** (fleet.mjs `formUp`, space-map.mjs `moveAll`).
  Each gets a slot round the point, facing the way they go (level, from where they are to the point), spaced by the
  room each takes (`formRoom`: a flight 110 m either side, her wingmen included; a cutter 30; a frigate 70; a
  frigate's fighter 15) and `FORM.gap` (140 m) between. Their move is still a `move` step, to her slot at the point,
  carrying the formation's id (`form`).
- **How it flies.** A formation has a guide, a point with the slowest one's sums (`formMover`: the weakest drive, the
  slowest turn and jets, the lowest top speed; `slowest` names her for the card and the reply). The guide starts once
  the first of them is out on the move (`formStart`: the middle of those out, moved clear of the carrier's hull along
  the way to the point if a slot would be inside her). Forming up, it drifts as they were going while each flies to her
  slot off it on her own sums (a moving target, so the Mover's usual plan) and is held there once within 30 m and
  3 m/s of it (`locked`). When all are in, it goes: the guide flies the plan (round the carrier, at a cutter's pace
  near her, as each would alone) and every ship in her slot rides it, nose and all, so they burn, flip and brake
  together. Stopped at the point, each is there; the formation stays (its card line says "formed up") until they are
  given other orders. It waits up to `FORM.wait` (90 s) for stragglers, who catch up under way, but up to
  `FORM.slowWait` (6 minutes) for the one whose pace it keeps, since she never could.
- **Out of it.** Any order given to one of them now without the others (a move alone, an attack, an escort, hold,
  recover) takes her out; under two left, the formation is over and the last one's move is a plain move to her slot.
  One lost, or gone, and the pace is the slowest of the rest.
- **V** cycles the shape: a wedge (the first picked at the point, the rest down each arm in turn), line abreast,
  column. With the ships of one formation picked it changes that formation there and then: each to her new slot,
  under way or stopped (a stopped one forms up again at its point). Otherwise it sets the shape of the next move.
  V was free on the map (it is in `ACTIONS` for the helm's outlook, which the map never sees).
- **The carrier picked with them** makes for the point herself, by her helmsman, and the formation stops `FORM.astern`
  (300 m) behind her there, past her stern and its own reach.
- **On the map.** While a move is armed with several picked, the slots are drawn at the point (`drawSlots`: a dashed
  ring each in her colour, the room she takes, her name) with an arrow the way it will face, the path at the slowest
  one's pace, and a line "in a wedge, at the Heron's pace · V: another shape". While one of a formation under way is
  picked, its slots at its point, faintly. Each ship's drawn plan is the formation's path moved out to her slot
  (`formPlan`, `formPlanOf`), with the times written once. Her card says "In formation (a wedge) with …", how it goes
  (getting out, forming up 2 of 3 in their slots, under way as one at the Heron's pace, formed up at the point) and V's
  next shape; the reply says "move in a wedge to a point 12 km from the carrier, at the Heron's pace. With Green,
  Heron, Cutter 2." The keys help has V.
- **Across a crossing.** `save` keeps each formation (shape, ships, point, facing, phase, guide) and each group's
  `form` and `locked`; `load` lays its slots out again. The ship you go across in keeps her place in it while she is
  away (her page flies her to her slot's point, `orderFor`); back with that order unchanged (`arrive`'s `same`), her
  plan is put back with the formation's id and she flies back into her slot, never snapped into it; changed aboard
  her, she is out of it. `catchUp` steps the formations before the ships.
- **Checked by script** in the browser pane: Red, Blue and Cutter 1 from their pads to 7.8 km (launch, form up clear of
  her, the cutter last, then burn, flip and brake as one, stopped within a metre of their slots, all at 0 m/s); V there
  to line abreast (re-formed and stopped again); the slots and path drawn while a move was armed; Gold, the Heron and
  Cutter 2 to 9.8 km at the Heron's pace (she cast off and came round the carrier, and they waited for her); a crossing
  to Cutter 2 under way and back by the zoom out ("move, as before", catching up her slot, the others still in theirs,
  21 s caught up); `catchUp(60, [])` (6 ms); Gold ordered alone (out of it, the other two flying on); the Heron told to
  hold (the formation over, the cutter on to her slot); the carrier with Red and Blue (she takes the point, they stop
  776 m astern). Not played by hand.
- **Not done.** Attack and escort are as they were (each her own). A straggler chasing a slot that is braking hard
  gains on it slowly (her Mover plans for a target at a steady speed). A formation does not keep station on the move
  of a ship it escorts; Homeworld's formation tactics (aggressive, passive) are not here.

## Seeing the others (28 November 2026, after the play-test)

The play-test found that in a fighter you could not tell your own ships from the enemy's, or find either. Decision D1
(Richard, 28 November 2026): marks on the HUD for everything round you, and four keys to pick a target. Built on
branch `threadspace/targeting`, in the HUD and helm files only; nothing in it moves a ship or draws a random number.

- **One contact layer** (`src/carrier/targeting.mjs`, `Targeting`, `G.targeting`, `__carrier.G.targeting`), fed from
  the generic lists only: `fleet.foes()` for the enemy (any kind the fleet lists shows up, Kiln or otherwise), the
  fleet's groups for ours, the bandits and raider only on a page with no fleet, the drill's sled, this page's own ship
  and its host, and the mission's things that want something done (take, scan, ship: `Missions.markOf`). It reads only:
  `fleet.foes()`'s velocity cache is swapped for a pure read while it is asked.
- **The marks** (`draw`): ours green corner brackets with callsign and range, foes red diamonds, objectives gold
  diamonds with a dot. Past 10 km they shrink (to 55%) and fade (to 30%); labels that would overlap step down out of
  each other's way. The nearest six off screen get an arrow on the HUD's edge with the name and range.
- **The target** gets a box (an arrow at the edge when it is off screen) and its name, range, closing or opening
  speed, and hull once scanned (2 s inside 10 km: bars and a percent; an unclassified raider "HULL unknown"; the drill's
  sled "HITS n"); ours and objectives are always known. In the fighter, the lead pip for the cannon (`intercept`, from
  the layout's shell speed). A target lost or destroyed is dropped with "X: lost".
- **The keys** (one set for the fighter, the frigate's and cutter's helm, the carrier's helm and a manned turret):
  T the next foe, nearest first (Shift T back); Y the next of ours, your own flight first (Red 2, Red 3), then the rest
  by range; B the one nearest the nose; U whoever last hit you; Esc clears. Anything that hits you (a round, flak, a
  missile on the fighter; a hit on the ship at the helm or a gun) blinks for 2 s and becomes U's answer.
- **The NAV screen** (cockpit, centre) is a radar plot: everything within 20 km, squares for ours, diamonds for the
  rest, ticks at the ring's edge beyond its range, the target ringed and named under it; its range opens to take the
  target in.
- **At a helm** the layer is drawn under the plant panel (the helm's own raider bracket steps aside when the raider is
  the target). V now cycles bridge → outside → outside on the target → bridge (it was V and a T toggle). **In a turret**
  the sight already marks the raider, its bandits and torpedoes, so the layer adds the rest (ours, objectives, other
  foes) and the target's box.

**The keys checked in every seat**, and the clashes found:
- **R was asked for the nose but is held "rise"** (slide up) in the fighter, at every helm and in EVA. Nose is **B**
  instead (free in every targeting seat; B is the walk's watch bill and the map's focus back, neither a targeting
  seat).
- **Y is general quarters** (contacts.mjs). In a targeting seat Y is "ours", except while the CIC's contact card
  offers general quarters (a raid tracked, not yet at stations), when Y still calls it. Off those seats Y is as before.
- **T was the fighter's debug refill** (with `?debug`): moved to **K**. At the helm T was the outside view's "keep the
  contact in view", now folded into V's cycle.
- **Shift is the fighter's hard burn**: Shift T is only read at the moment T goes down, so it does not fight it.
- **U was free** (added to `ACTIONS` in `input.mjs`). **Esc** is read by its own keydown listener, since the browser
  takes the first Esc to release the pointer lock; whether a second one is needed in the fighter under lock was not
  checked by hand.
- **A bug found on the way**: the fighter's old "X: next contact" never fired, since `KeyX` is a held key (all stop and
  brake) and not in `ACTIONS`. T replaces it.

**Files**: `targeting.mjs` (new), `cockpit.mjs` (the layer and the radar on its screens; the old `foe` and `marks`
drawing gone), `seats/fighter.mjs`, `helmsight.mjs`, `seats/helm.mjs`, `main.mjs` (made, stepped and routed),
`input.mjs` (U), `hud.mjs` (the keys help).

**Checked** in the browser pane (muted), by script: the carrier's page in Red 1 with Red and Blue out and a raid on
(T, Shift T, Y, B, U, Esc; a hit on the ship and one on the fighter each put on the right bandit, which blinked and U
took), screenshots of the cockpit (the box, edge arrows, the radar), the carrier's helm (chase on the target, ours and
an objective), a turret, the Heron's page moored (the raider and the carrier), the cutter's helm. `node tools/check.mjs`
and `node tools/check.mjs cutter` print "No problems."
The scripted checks (`runAll`, browser pane hidden, about 25 minutes): approach, raid, hull, helm, landing, repair,
collide, bandits, missiles, walk, float, service, cutter, berth, recover, bump, eva and board match CLAUDE.md; pilot
threw the known `ready()` race in `runAll` and gave 2ad28144 run by hand on its page; brace fails on its parked
straps as before. career gave 0e859ace (CLAUDE.md 74ca183d): the base commit run alone gives 74ca183d, and the two
outputs differ only in "3 sleep: … clock 63001" against 63000, every later step and the end state the same. The bunk
wakes you on wall-clock timers (main.mjs `onTurnIn`: 500 ms, then 2400 ms) that the script waits 3600 ms for, and a
hidden pane throttles them, so the wake landed one tick later; nothing of targeting runs on that walk.

**Not done**: attacker attribution is a guess (the foe nearest the line the hit came along, else the nearest within
8 km; for the ship, the nearest within 15 km). Nothing is targeted on the space map or in EVA. Not played by hand.

## The Skua (28 November 2026, design review D4 and D5)

Gold flight is now three Skuas: two-seat torpedo bombers. That makes nine fighters and three bombers. Bombers are
there to disable a ship so she can be boarded and kept, not to sink her.

**Her.**
- 15 m long, 4.4 m wide with her radiators folded. 20 t empty, 26 t with four 1.5 t Mattocks on belly rails.
- A 480 kN drive: 1.9 g loaded, 2.5 g empty (measured: 1.88 g, then 2.45 g after four releases). 3,600 kg of jet gas.
- Her hull is 2.2× the fighter's. The cockpit and the turret are armoured. The rails are a weak spot while loaded,
  and wrecked release gear cannot drop a Mattock.
- The pilot sits forward. The gunner sits aft in a ball turret with twin light cannon over the rear half of the sky.
  She has no forward guns.
- Written by `tools/skua.mjs` (the layout's `skua`, `ships/carrier/skua.json`). Her model is
  `tools/blender/skua_build.py` → `assets/carrier/skua.glb`. Her flight spec and damage parts are in the same entry.
  `src/carrier/craft.mjs` says which pad holds which craft. Gold's pads (port, the three aft: 3 to 5) are painted to
  her length and she fits them.
- **Her turn, measured:** a half turn on the keys takes 6.55 s. Flown on the aim (the attitude hold) it takes 8.3 s,
  against 4.7 s for the fighter measured the same way. That is about 1.8× the fighter, not the 4.5 s against 2 s the
  review asked for; the fighter itself turns slower than that "2 s". The gap is the ratio asked for, so her jets were
  left as they are.

**Two seats.** Tab swaps seats while you fly her (`src/carrier/skua-crew.mjs`, `G.skua`, `__carrier.skua`). In the
gunner's seat the cab is `turret-cab.mjs` at scale 0.2 on a proxy gunhouse, and the sight is drawn on `#c-ghud`. The
mouse lays the guns and a click fires. Your pilot (an AI, through `fighter.ai`) flies the flight's orders:
- hold where she is;
- strike, standing off and holding her nose on the part, then firing when locked;
- move;
- home, handing over to flight control.

On the pad, Tab forward is the launch. In the pilot's seat the AI gunner covers the rear.

**How the AI gunner picks targets** (the review's question):
- **What it considers:** only what is behind her beam, within 1,800 m, and inside the ball's train and elevation arcs.
- **Urgency:** a target's weight / (1 + the seconds until it is within 400 m at its closing speed, taken as at least
  5 m/s).
  - A missile homing on her weighs 10.
  - A bandit weighs 1, or 1/0.45 when its nose is within 0.2 rad of her (lined up for a gun run).
  - The raider weighs 0.05, and is fired on only when the flight's weapons are FREE.
- **Switching:** it changes target only for one 1.6× as urgent, and takes 0.6 s to react to a new one.
- **Firing:** bursts of 1.4 s with 0.5 s pauses, only while the guns are laid within 0.03 rad of the lead point (an
  intercept at 1,050 m/s). Under the flight's HOLD it does not fire.
- Its rounds can take a missile homing on her, as the point defence's do (`weapons/projectiles.mjs`).

So it shoots what will reach her soonest, missiles first, and does not chase what is crossing or going away.

**The Mattock** (`src/carrier/weapons/mattocks.mjs`, `guns.mlock`, `guns.mattockLog`).
- **Locking:** hold her nose on a ship within 6 km for 3 s and it locks the aim point under the pip. The cockpit draws
  the pip, a lock ring that closes as it builds, LOCKED and the part's name. Q fires.
- **Flight:** it drops off the rail, lights, flies by proportional navigation to the part and weaves in its last
  1,300 m.
- **Point defence:** it can be shot down only inside 1,000 m. A round must strike its body to take it: `pdHit` 0.06
  of a torpedo's kill radius, 0.24 m. Holed inside `carry` (150 m) of its point, it still lands, because 1.5 t at
  600 m/s carries its pieces into the part.
  - Why: at first every Mattock died, whatever the kill radius, because in its last hundred metres the raider's guns
    cannot miss.
  - Measured: six singles from 4.5 km, from six directions, at her forward turret: three shot down, three holed and
    carried on into it.
  - Earlier, with 0.12 and no carry: four fired 0.8 s apart at her drive, two shot down and two hit, and she was
    adrift.
- **A hit:** one hit on the part it was locked on, and `hull` on her hull.
- **Aim points:** generic, in `src/core/aims.mjs`. A layout declares `aims: { disable, points: [{ id, name, short,
  does, at, r, hits, index?, sinks? }] }`. The raider's are at `weapons.raider.aims`: drive, both turrets, bridge
  tower, torpedo room and keel (keel: hull, 3 hits, sinks). With two parts out (the keel not counted) she is disabled.
  `tools/check.mjs` checks every `aims`.
- **Other ships:** another ship becomes a target by pushing onto `guns.aimTargets`. The format is in the head of
  `weapons/mattocks.mjs` and in the side-session note for the Kiln Compact.

**The hangar.** The deck crew top her tanks up in 6 s, then hang one Mattock a rail every 12 s (`rearm`): 54 s from
empty, against the fighter's 4 s. A cheap Skua (one the fleet flies) takes 70 s on the pad against a fighter's 25 s.
Her repair times are her own (`skua.repair`).

**The map.** Gold shows as "Gold bombers", and its card has a **Strike** button (T). To strike:
1. Pick Gold, then press T and click the ship.
2. Pick the part: its button on Gold's card, or its number.

Or start from the ship: her card has "Strike with: Gold", then the part. The pilot answers ("Copy, strike the raider's
forward turret, there in 34 s").

How the strike runs (`fleet.mjs`, the step `{ move: 'strike', foe, part }`):
- The flight stands off the part at 0.8 of the Mattock's reach. Each Skua within reach and not opening on her faster
  than 40 m/s holds her nose for the lock, and they release in turn 1.2 s apart.
- They keep the part's hits plus two in the air at once: three for a one-hit part. Her point defence takes one dart
  at a time, so a lone Mattock seldom gets through and a salvo does (first run: three released singly, all three shot
  down). One shot down is made good.
- Then on to the next strike in the plan, or home if the part is out, the rails are empty or the ship is gone.
- With you in one of them, your AI pilot flies the same strike when you are in the gunner's seat.
- Mattocks count in the craft rows.

**Tested** in the browser pane, by script, muted (`?voice=0`, `__carrier.sfx.ctx.suspend()`), seed 7:
- Pad 3 boarded and launched. She flew, and the gunner's seat came up with the cab and the sight.
- Hand fire worked, and the AI gunner fired in bursts on a bandit once it came aft, and hit it.
- A lock on the raider's drive in 3 s, and the salvo above.
- A Strike given from the map's buttons: "Strike with: Gold" on the raider's card, then 2 for the forward turret.
- In the first run the carrier's own guns sank the raider before Gold arrived, so they turned for home ("target
  gone").
- Then, with her fire control on HOLD, a plan of two strikes for Gold: her forward turret, then her drive.
  - Each Skua released one at the turret 1.2 s apart. All three were holed and carried on, and the turret went out.
  - On to the drive: three more released. One was shot down, one put the drive out, and she struck.
  - Gold turned for home with two Mattocks each, about 45 s after the first release.
- Before the salvo and the carry: ten released singly, and all ten were shot down.

Not played by hand.

**Readings** (seed 7, browser pane hidden):
- `node tools/check.mjs`: "No problems."
- The scripted checks against CLAUDE.md: every hash held but bump, now 7f1dd8cc. The Skuas on pads 3 to 5 are solid
  in the hangar the cutter scrapes in; with those pads set back to fighters it gives 82dbe9cd again.
- collide gave f6f02615 twice, each time straight after a long run, and dc6e8043 three times when run alone. It seems
  to depend on load, not on this change.
- brace fails as before, on its parked straps.
- pilot gives 2ad28144, run by hand once the cutter's page had set `bump`.

**Not done.**
- The Skua's own voice lines (subtitles only).
- A bomber escort order that keeps fighters on the bombers through the strike (escort works, but it is the general
  one).
- A carrier-sized target's aim points: the Kiln Compact's ships declare their own.
- Her gunner seat has no zoom.

## Next (handoff, 28 November 2026, evening, the commit after `e125943`)

**Where it stands.** `threadspace/playable`, local only, not pushed; `main` waits until Richard has played it. This
session's work is one commit on top of `e125943`, tested by scripting the pages in the browser pane. None of it has
been played by hand.

Readings, 28 November 2026, on this session's tree (the commit after `e125943`), browser pane hidden:
- `node tools/check.mjs` prints "No problems."
- All 16 scripted scenarios match the hashes in CLAUDE.md: approach, raid, helm, bandits, missiles, walk, float,
  service, career, cutter, berth, recover, bump, pilot, eva, and board (run because the prize page's way back was
  refactored). The run took 5 minutes from `/game.json`. hull, landing, repair and collide were not run.
- Browser tests, by script (above): the catch-up, kept orders (escort, two queued moves, an order changed aboard),
  the Heron's fighter across, the Shift box, Shift-click, a move for three, B through four focuses, and both ways out
  of a prize to the map.

Formations (the section above) are one more commit on top, tested the same way. Its readings, browser pane hidden:
`node tools/check.mjs` prints "No problems."; approach eb5d359c, raid 7d6a3f56, cutter 0a74c059, berth b9ac3154,
board d0370b47 and pilot 2ad28144 match CLAUDE.md (no scripted page gives a fleet order). `pilot` threw from
`runAll` twice ("Cannot read properties of undefined (reading 'stats')"): `ready()` waits for the guns and the
officers but not for `__carrier.bump`, which a cutter's page sets after an `await` at the end of its setup, and with
`crew=0` and a hidden pane the scenario got there first. Run by hand on its page once `bump` was there, it gave its
hash. Making `ready()` wait for it on a carried ship's page would end the race.

**Next, an agent can do alone (in this order).**
1. Ask Richard what in the map still feels unplayable after he has played this, and fix that first (formations too:
   the shapes, the spacing, how long they wait for each other).
2. Unbuilt from COMMAND.md step 10: the carrier's card on the map while she is open, and the cut deck following the
   person you are in without F.
3. The voiced replies: the map's radio lines are subtitles only (Gemini lines to record, with the radio effect in Web
   Audio, PLAYABLE.md step 2).
4. A fight across a crossing: the raid is not kept across pages, so a flight sent to attack comes back with nothing to
   fight. Keeping the raid (the raider's and bandits' places and state in the fleet note) would let an attack keep its
   target, and the catch-up could then run the cheap fight too.
5. The load time of a crossing is not caught up (a few seconds each way): if it shows, add the wall clock between
   `onLeave` and the next page's `catchUp` for anything still under way.

**Needs Richard.**
- Play the map loop: order the fleet (try the Shift box and B; box a few ships and move them, V for the shape), go into someone on the Heron and in a cutter, change or
  keep their orders there, zoom back out, Tab back. And a boarding: zoom out from the prize mid-fight.
- Is Shift and a left drag right for the box, or should a plain left drag be the box and the view turn on the right
  button (Homeworld's way, which changes the camera everyone has learned)?
- When should `threadspace/playable` be pushed, and merged to `main`?

**How to test.**
- Serve the game with the `threadspace-boarding` dev server (`preview_start`, port 8811). Mute the audio
  (`__carrier.sfx.ctx.suspend()`, `?voice=0`).
- Drive the page through `__carrier.fleet`: `order(id, step, { then })`, `crossTo(fleet.unit('cutter-berth-port'),
  null)`, `crossToFrigate(fleet.unit('frigate-heron'), null)`, `info()`, `catchUp(secs, skip)`, `log`. On a carried
  page `__carrier.setMode('space')` is the zoom out. The map is `__carrier.space` (`picked()`, `boxPick({x0,y0,x1,y1})`,
  `toggle(id)`, `key('KeyB')`, `moveAll(at)`, `key('KeyV')`; formations are `fleet.forms`, each with `phase`, `guide`
  and `slots`, and a group's `form` and `locked`); a Shift box can be driven with `PointerEvent`s on `space.canvas` (`shiftKey: true`).
- A prize: `carrier.html?mission=the-prize`, `missions.go()`, then `fleet.order(id, missions.orderFor(unit,
  'raider'))` twice (survey, then board), at ×20 (`contacts.key('Period')`); `missions.goFight('raider')` goes in.
- Run the scripted checks from a bare page of the site (`/game.json`) with
  `(await import('/tools/carrier-check.mjs')).runAll([...])`, started in the background into a global and polled with
  waits of 25 s or less: the browser tool gives up after 45 s, and the whole run takes about 10 minutes.

## Gas for a whole fight (28 November 2026, night)

The design review after the play (its "Puffer gas" section): a fighter's 1.2 t of jet gas was gone after one skirmish,
and a squadron dry of gas tumbled helplessly. Decided there: **D2 = A**, three times the gas and a crossfeed reserve;
**D3**, the two rescue tankers become units on the map.

- **The tanks** (`tools/carrier-v2.mjs`, so `ships/carrier/fighter.json`): jet gas 3,600 kg (was 1,200), the
  starboard bottle at three times the pressure. She is 14.4 t full (was 12), so the drive's 360 kN gives 2.6 g (was
  3.1), and her inertia grows by that gas in its tank (a cylinder in her frame, about her centre of mass): 125,300,
  159,600, 47,200 kg m² (was 116,000, 146,000, 42,000). Her centre of mass is left where it was (the two tanks now weigh
  3.0 and 3.6 t, so the true one is 6 cm to starboard of it).
- **The crossfeed** (flight.mjs): dry of gas, the jets draw on the drive's propellant at `cross` (3) times the mass
  they would have used (`crossing`, `crossFlow`). She is helpless (`dryRcs`) only when both tanks are dry. Seen: the
  jets burn orange, longer and quicker (puff.mjs `JET.hot`, gas.mjs's glints). Heard: a harsher, lower, crackling jet
  design (flight-audio.mjs `CROSS`, dsp.js's `rasp`), a relay and a valve and two low beeps as it opens. Read: the HUD's
  RCS line says CROSSFEED in orange, the centre line says the jets burn drive propellant ×3 and what she has left, and
  the THR screen's jet row and nozzles go orange with "CROSSFEED ×3". The ship's voice says `fighter-crossfeed`.
- **Bingo** at a third of her gas (`flight.bingo`, `Flight.bingo`): the HUD's RCS line goes amber with BINGO, the THR
  screen says BINGO GAS, the ship's voice says `fighter-bingo` (subtitles: the two calls are not recorded yet). On the
  map a cheap fighter burns gas too (tankers.mjs `GAS`: 4 kg/s fighting, a foe within 3 km or her attack's target; a
  little turning, flipping and hopping; almost nothing coasting), and dry of gas burns her propellant at three times
  that, as the real one does. At bingo the flight's lead calls it on the radio, her blip and card go amber ("BINGO"),
  and a flight under the map's orders breaks off to the nearest tanker out within 15 km with gas to give (a `refuel`
  step put in front of her plan, so she goes back to it after), else she recovers home. A flight you lead yourself only
  calls it. Each flight's card shows every fighter's propellant and gas (`gas N%`, amber at bingo, orange CROSSFEED at 0).
- **The tankers as units** (`src/carrier/tankers.mjs`; fleet.mjs only hooks it in): Tanker 1 and Tanker 2, the
  hangar's two, are on the map with Launch, Move, Escort, Hold and Recover (no Attack, no weapons). Off her stand, down
  the hangar and out of her door, and home again, she flies the rescue code's own legs (a `Rescue` of her own); out,
  the fleet's cheap mover. Escorting, she hangs 2 km behind the flight or formation member she escorts. She carries 12 t
  of propellant and 9 t of gas (`rescue.kinds.tanker.load`); her card says what is left and what she is doing. A bingo
  flight comes to her, waits 120 m off, and each fighter in turn takes the hose under her (6 s to hook on, then the
  flow): from a third to full in about 25 s. Topped up, the flight goes back to its plan ("Topped up. Rejoining …").
  Low on her load, she says so and goes home, where she is filled again in 90 s.
- **1 from the cockpit** still calls a tanker: if one of the map's is out within 15 km with gas to give, she is lent
  ("Tanker 1 is out near you"), fills you from her load, and goes back to her orders; otherwise the stand's tanker
  launches as before.

**Checked by script** in the browser pane (muted: `?voice=0`, the context suspended):
- The new `dogfight` scenario (tools/carrier-check.mjs): out 4 km off her port beam, alone, her nose thrown 30° to 90°
  onto a new bearing every 6 to 12 s and her drive lit for 2 s every other turn, until both tanks are dry. Now: 80
  turns, 6.2 kg/s of gas; bingo at 6.2 minutes, crossfeed at 9.6 minutes (2,152 kg of propellant left), helpless at
  11.5 minutes. The same script on `threadspace/playable` (1.2 t, no crossfeed, 12 t): 6.0 kg/s, bingo at 2.3 minutes, helpless at 3.3 minutes with 2,701 kg of propellant still aboard. So her gas lasts 2.9 times as long, and with the crossfeed she is in the fight 3.5 times as long; the last two minutes cost her drive's propellant, so she must call a tanker or go home. A frantic fight
  (`run('dogfight', { every: 2, turn: [40, 120], burn: 1, burnEvery: 3 })`) burns 16 kg/s: bingo at 2.5 minutes,
  crossfeed at 3.7, helpless at 4.7.
- The map (carrier.html, `at=bridge`, seed 7): Red launched and moved out; Tanker 1 launched off her stand, out the port
  door and held 2 km behind Red; a raid, Red attacked and killed the raider (gas burned at about 3.2 kg/s on the cheap
  model while engaged). Red's gas set to 34% and a move given: "Red lead: Bingo, bingo. Going to Tanker 1, 1.8 km"; the
  hose on 28 s later; each fighter from 33% to full in about 25 s; "Topped up". Tanker 1's load went from 12,000/9,000
  to 9,459/1,722.
- 1 from the cockpit (carrier.html, `at=fighter`): Tanker 1 sent 3 km out on a move, the fighter's tanks set to
  500 kg and 300 kg, 1 pressed: she was lent from 4.6 km ("gone to your fighter"), took 20 s to come alongside, hooked
  on, filled the fighter to 3,000 and 3,600 kg out of her load (12,000/9,000 to 9,500/5,700), and went back to her
  orders ("Hose away. Back to holding."). 1 pressed again while she was on her way recalls her to her orders, as it
  recalls the hangar's tanker.
- `node tools/check.mjs`: no problems. `node tools/carrier-v2.mjs --check`: no problems.
- The scripted checks, all of them (`runAll`, then `pilot` by hand on its page, as `runAll` loses its race with
  `__carrier.bump`): every page that flies a fighter moved (approach, raid, helm, landing, repair, collide, bandits,
  missiles, career: her new mass and inertia, and the bandits fly the same layout); the rest kept theirs. The new
  hashes and the old are in CLAUDE.md's baselines paragraph. `career` on `threadspace/playable` gave e909eb69, not the
  74ca183d CLAUDE.md had, before this change.
- Not checked: the map card and the cockpit's orange and amber by eye (the browser pane was hidden for the whole
  session, so no screenshots); the sound by ear.

**Not done.** A cheap fighter with both tanks dry still moves on the map (her mover does not know she is helpless);
the tug is not a map unit; the two new calls are not recorded; a tanker escorting a formation follows the member she
was told to, not the formation's guide; no tanker refuels the frigates' fighters or a cutter. Not played by hand.
