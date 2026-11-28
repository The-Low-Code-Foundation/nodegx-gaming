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

### 1. Seen coming (independent, now) [play-test 4] — done 26 November 2026

A raid starts as a contact far out (the drive plume, picked up at 150 to 300 km), on the plot and called by the CIC.
The raider burns toward the carrier, flips, and brakes to match her speed. It is in gun range only after two to four
minutes. That time is yours to prepare: general quarters, radiators in, fighters launched to meet it, the broadside
turned to bear, cutters away. Its plan is real (the bandits' Newtonian pilot already exists), so a raider that brakes
late overshoots, and one you meet early is fighting while still braking. Includes: contacts with a classification
that firms up as they close (UNK DRIVE, then the class), ETA and closing speed on the nav plot and the CIC plot, the
CIC's calls (new contact, bearing, range, closing, time to weapons range), and time compression while nothing is in
range, so the wait is a choice and not a chore. The scripted checks' raids keep a `?near=1` start so their hashes
can stay as they are.

**Built** (CLAUDE.md, "A raid seen coming"): the raid starts 150 to 280 km out as a drive plume on the nav plot, the
helm's sight and the CIC's plot table, UNK DRIVE until classified RAIDER; it burns, coasts, flips and brakes to its
first pass point, reaching it about two and a half to three and a half minutes after it is seen, its bandits riding clamps until they
cast off; a quarter of raiders flip late and overshoot, brake off their overrun and start their passes from there.
The CIC calls new contact, classified, turned over, closing (time to weapons range at two minutes, one minute and thirty
seconds), overshot and in weapons range (subtitles; not recorded). Y is general quarters on your order (the captain
calls it a minute out otherwise); , and . step time compression up to ×20, which drops back by itself near weapons
range. `?near=1` is the old close start, which every scripted check but the new `approach` keeps. **Not yet**: cutters
away from the carrier's page (a cutter launches only from her own page: phase 4's one world), a raider matching a
carrier under way (it brakes to her frame, not to her course), the CIC's voice recorded.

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

### 3. God mode, first cut (independent, now) [1.1, 8] **Done, 26 November 2026**

Built as below, in `src/carrier/ship-view.mjs`, `roster.mjs` and `possess.mjs` (the code map in `../CLAUDE.md` says
what each does). What this first cut leaves for later:

- The drums' off-watch hands (`hands.mjs`) are not in the ship view: they are a crowd drawn only round you while you
  walk in a drum. They belong with phase 2's cheap crowd and phase 6's counted crew.
- A room's keeper is on the list once their room's segment has been built (you have been near it); the officers and
  the watch bill's posts are there from the start.
- Nobody aboard flies the fighters yet, so "in a fighter" is you: go into someone, walk to the hangar and climb in;
  the ship view shows them in her, and Tab comes back to the cockpit. A fighter that is flying can't be let go of.
- On the carrier the helm seat is the helmsman's; the turret seat is the cutter's gunner's (the carrier's turrets
  have no crew on the watch bill). A turret crew on the carrier is one `seat` more (roster.mjs).
- Let go of someone, and they go back to their own spot: walking over if it is in the same room and they walk, else
  as soon as you can't see them. They don't yet pick up the task you were in the middle of.


- **Retire the deck hand's career.** The game opens as the command, not as a new hand; `content/careers/service.json`
  stays on disk for the scripted check (`?career=service`), and the default is free roam with the views below.
  The "who you are" card goes, and the arms take the body and clothes of whoever you are in.
- **The ship view**: the cutaway with every crew member drawn and clickable. A card per person (name, job, where they
  are, what they are doing, their watch), a list by department, follow camera.
- **Possession**: from the card, "Go into them". You are in first person where they stand, doing what they were
  doing (at a gun, at the helm, walking). Let go and the routine picks them up again. The crew member you left keeps
  your place in their task.
- Tab between the views; one key back to the last person you were in.

### 4. The space map (after 1 and 3) **Done, 26 November 2026**

Lift `command.mjs` and `orders.mjs` onto this engine, with flip-and-burn plans drawn and timed. Orders for the
carrier, her fighters (as flights) and her cutters. The one-world-many-ships refactor above. Time compression on the
map. Possession from the map: click a fighter, then its pilot.

Built in `src/carrier/space-map.mjs` (the map), `fleet.mjs` (the ships on it and their orders) and `flightplan.mjs`
(the sums a move is flown and drawn by); the code map in `../CLAUDE.md` says what each does. Tab now goes
person → ship view → space map → person. What works, checked in the browser:

- The map shows the carrier, Red and Blue flights, both cutters, the raider and its bandits (and torpedoes and missiles
  in flight), range rings and her weapons range, the raid's track, its line in and the CIC's time to weapons range.
- Every order's plan is drawn and timed before and while it is flown: a fighter's 6 km move drawn at 41 s took 42 s;
  the carrier's 15 km move drawn at 4:56 took 5:00 and stopped on the point.
- Move, attack, escort, launch, recover, hold and a weapons state, for each flight and cutter; move and hold for the
  carrier, through the crew pilot at her helm; her weapons state is fire control's. A craft on her pad given a move,
  attack or escort launches first. Shift adds an order after the rest of the plan.
- A flight sent against the far raid met it and, with the carrier's guns, killed the raider; recovery lands each
  fighter in turn and shuts the bay behind them.
- Going into a fighter's pilot from the map, on her pad (into her cockpit) or out (the real fighter takes over at the
  cheap one's place and speed); Tab out and she flies on with her flight; Tab again and you are back in her; letting
  go leaves her flying with her flight. Going into a cutter's crew loads her page with her out where the map had her
  (`?out=`: place, velocity and attitude in the host's frame), in that person.

What I decided, and why:

- **The map opens paused**, and pauses while an order waits for its target: the planning is the game; P runs it, and
  `,` `.` step ×¼, ×½, ×1 and then the CIC's own time compression (held at ×1 while anything is in reach).
- **Two flights of three by bay side** (Red port, Blue starboard), because a fighter goes out and comes in only through
  her own side's door. The cutters are a flight of one each.
- **Points are in the world frame.** A move is to a place in space, not a place off the carrier, so ordering the carrier
  away does not drag her ships' orders with her. An escort follows the ship escorted.
- **Cheap means cheap**: a flight's lead flies the plan; the wingmen keep slots off her. The cheap fight rolls each
  burst on the map's own seeded numbers, put on the raider and bandits through the weapons' own `foeHit`; each foe fires
  back once a second at the nearest of ours (the raider's turrets hit a fighter a third as often as a ship). Landing is
  a path in from the gate to the pad, no lane flying.
- **The carrier is flown by a quiet "Helmsman"**: the cutter's crew pilot (pilot.mjs) at her helm, without the cutter
  commander's calls, with a weaker drive allowed (`minMain`) and planning a stretch again when she ends up on the jets
  far from the point (`replan`). Both are options, off by default, so the cutter's pilot is unchanged.
- **Weapons states use fire control's words**, HOLD, TIGHT (only at what it was told to attack), FREE, and AUTO for the
  carrier (fire control's own logic).
- **No 3D view behind the map**: it is a canvas over the view and the 3D view is not drawn while it is up, which is what
  makes time compression on the map cheap.
- **One world, only as much as this phase needs**: this page's ship is built in full; the fighters you are not in and
  the cutters out are a place, a velocity, a nose, hull, magazines and propellant (fleet.mjs). The fighter you fly is
  swapped between the cheap and the real model.

What is left:

- **A crossing loses the carrier's page.** Going into a cutter's crew loads her page; the carrier's raid, her flights out
  and their orders are not carried over (the voyage keeps only where the cutters are). The one world needs the voyage,
  or one page, to hold every ship's cheap state.
- The cheap craft fly in straight stretches: no height orders on the map (a move is to the plane at the point clicked),
  no keeping clear of her hull or each other, no combat manoeuvring (they stand off a foe and shoot).
- Cheap fighters carry missiles in their numbers but do not fire them; a cheap cutter's flares, tubes and close-in guns
  are not used. The damage the real fighter took is not put on the cheap hull when you leave her, nor her hull on the
  real one when you go into her.
- A fighter landed by the map is refuelled and rearmed on a timer (25 s), not by fighter-repair.mjs's crews, and her
  cheap hull is not mended.
- The map has no missions, waypoints for the raid, or patches of space (phase 7).

### 5. A bigger carrier (after 4: the map says what the fleet needs) **Done, 26 November 2026**

Grow her in `design/ship-designer.html` and regenerate (`tools/carrier-v2.mjs`, the Blender script). This is a step
up, not a jump: today she is 314 m long and 336 kt, with six fighters and two cutters. A hangar for twelve fighters and
four cutters; a dock or tow points for a frigate alongside; a second drum ring if the crew grows. Every system reads
the layout, so most of the code follows by itself. The scripted checks' baselines will all change, so measure them
again in the same session.

Built: `design/carrier-v2.design.json` (and the designer's preset) has the hangar section at 204 m (was 145) with
twelve fighters and four berths, and each engine at 160 MN (was 140). She is now 373 m and 381,706 t, still 0.13 g.
The hangar is 38 × 23 × 180 m inside, the bay doors 126 × 18 m; six pads a side (pads 0 to 5 port, 6 to 11 starboard)
and two berths a side behind them. Seven more rooms on the tunnel deck over the hangar. A frigate's mooring to
starboard, with two tow points on the hull (the Blender script builds them). The hull is rebuilt. What works, checked
in the browser on the new ship:

- The ship view shows twelve fighters and four cutters on their cradles; the outside view is the same ship, longer in
  the hangar section, with the longer doors.
- The space map lists nine ships (the carrier, Red, Blue, Gold and Green flights, four cutters) on keys 1 to 9, and
  draws the frigate's berth beside her when zoomed in.
- Gold, Green and both aft cutters launched on the map's orders through their side's door and were recovered onto
  their own pads and cradles within 40 s; the bays shut behind them.
- The real fighter on pad 11 (the last, starboard) launched, flew out 600 m and was brought home by flight control's
  path, round to the starboard gate and onto her pad, in 35 s.
- The cutter at `berth-port-aft` flew the recovery lane from 260 m: a clean capture, a wave-off at 2.5 m/s, then flight
  control's tug, through carrier-check.mjs's own `recover` scenario run on that berth's page.
- Possession works on hangar hands, deck crew and the rounds; the roster has 80 people. `node tools/check.mjs` passes:
  the career's, the watch bill's, the trades' and the rooms' spots are all inside their rooms.

What I decided, and why:

- **Six pads a side, then two berths a side behind them**, the same order as before (fighters forward, boats aft), so
  one long door a side serves all of them, and the gangway still runs down the middle. Pads 6⅓ m apart, as before.
  The aft berths are `berth-port-aft` and `berth-starboard-aft`, so every old id still means what it did.
- **The hangar grew, nothing else did.** The bow, drum sleeve, drums and stern keep their sizes, so she keeps her look
  and the drums' rooms keep their places. She grows from 314 to 373 m, not to the ~430 m a third cradle row would
  have needed.
- **No second drum ring.** The designer's crew for this ship is about 840, and the two rings already held a third
  spare: the extra berths, aircrew, officers, mess, gym, medical, ops, workshops and stores went into spare rooms
  (94 spares became 62). Before this the plan was rebuilt from scratch on every change, which moved the galley, the
  garden and the workshops and left the rooms brought to life pointing at the wrong rooms. Now the generator plans
  the old ship first (`PLAN_BASE`), keeps each of its rooms in its slot, and only places the new ones, in spare slots
  by the designer's own `PLACE` score (plus next to rooms of the same use). Named rooms keep their names; the new ones
  are numbered after them.
- **Hand-written spots moved by hand, once.** The ship's origin is her middle, so lengthening her moved everything
  forward of the hangar by −29.5 m and everything aft by +29.5 m. The career, the watch bill, the trades' muster and
  bunks and the rooms' tasks were shifted by their room's own move, as number edits in place. The scripts that had
  numbers in them (`brace` in carrier-check.mjs, the drum ring in frame-measure.mjs) now find them from the layout or
  were moved with it.
- **Flights of three by side**: Red and Gold port, Blue and Green starboard. A flight still launches and lands through
  one door, and three is what the old flights were.
- **More engine rather than a slower ship**: 160 MN an engine keeps her at 0.13 g, so her flight plans and the space
  map's timings feel the same.
- **The railgun's muzzle is forward of the bay doors** (`railZ`), as the longer doors would have put it abreast them.
  Firing it now turns her a little more (more lever arm); her jets hold it.
- **The hangar's three turret stations spread along it** evenly from its ends (they were 52 m apart, now 81.5 m), and
  the tunnel deck's rooms between them are cut three to a gap where a gap is over 70 m.
- **The frigate's mooring is to starboard abreast the drum sleeve**: the only stretch of the hull with nothing on its
  side (no mounts, jets, tubes or railgun), not abreast the bay doors, so the lanes stay clear. It is a box 80 × 16 ×
  14 m at 15 m off the sleeve, with tow points on the hull at each end. The generator refuses it if any of that stops
  being true. Port stays free for a second one later.
- **The hangar crews got three more jobs** (a check and a hose on each side's aft pads), so the longer deck is worked
  along its length.

What is left:

- **Nothing flies to the frigate's mooring.** There is no frigate yet; the map draws the berth and the hull has the
  tow points. A frigate is a new ship (designer, generator, page) and its approach and tow are new code. *(27 November
  2026: done. The Heron and the Shrike lie at two moorings, starboard and port, and the map flies them out and back:
  design/PLAYABLE.md, "The frigates".)*
- **The voice lines for the seven new rooms are not recorded.** No recorded line names a room that is gone (no room id
  was removed); 290 of 466 lines are recorded (was 290 of 459). To record, in the `ai`'s voice: "Second pilots' ready
  room.", "Boat crews' rest room.", "After repair locker.", "After fan room.", "Tunnel deck after stores.", "After
  washroom.", "After suit room." (`node tools/voices.mjs --list` shows them). The spare rooms were renumbered, but
  spares have no lines.
- Every scripted check's baseline is measured again on the new ship (`../CLAUDE.md`). They play the forward berths and
  the first pads; the aft berths and pads 3 to 5 and 9 to 11 were
  checked by hand (above), not by a hashed scenario.
- Older paragraphs in `../CLAUDE.md` and `SHIP-DESIGN.md` still give the 314 m ship's numbers in places ("The carrier
  now" in `../CLAUDE.md` is current).

### 6. The crew as Sims (after 3 and 5) [1.3, 7] **Done, 27 November 2026 (first cut)**

Lift from the Life Sim game (`games/life-sim/src/game/`): `needs.mjs` (needs and moodlets), the free will in
`life.mjs`, `actions.mjs` (what a thing offers), `traits.mjs`. Needs aboard: sleep, food, hygiene, company, fun,
fitness, stress, health. Each room offers some of them (the galley and messes food and company, berths sleep, the
heads hygiene), so a crew member's mood says which room the ship is short of. Recruits come aboard between missions;
the jobs board shows where the ship is short, and you assign them. **Rooms you buy**: the drums hold about 50 spare
rooms. Build a gym (fitness, stress), a meditation room (stress), a training room (skills: gunnery, piloting, damage
control, faster with an instructor), a chapel, a bar, a hydroponics bay (food, morale), a library. Each one is a room
brought to life (`content/rooms/`) with its keeper, its day and its tasks, like the galley. Resources pay for them.

**What was built.** The sim is `src/core/crew/` (no three.js, no DOM: `node tools/crew-sim.mjs` runs it headless, and
`tools/check.mjs` runs it for three ship days): `needs.mjs` (the eight needs, their decay on and off watch, the
moodlets, the emotions), `traits.mjs` (sixteen traits, three each), `offers.mjs` (what each room offers, by its use,
its id or the kind you bought), `sim.mjs` (`CrewSim`: free will, the watch bill, room, the counted crew, recruits,
rooms bought), `bought.mjs` (a kind of room as a room brought to life in a given spare room). The game's side is
`src/carrier/crew-life.mjs` (the sim on the routine's clock, kept in the voyage, the rooms fitted out, names on the
roster, your needs as the person you are in) and `crew-panel.mjs` (the crew panel and the card). The content is
`content/crew/index.json` (departments, the named crew, the recruits' pools) and `content/rooms/bought/` (seven kinds).

- **The crew**: 48 named (the 17 with person files, the cutter's three, the twelve fighter pilots, the nine who stand
  the quartermaster's, engineer of the watch's and torpedo watch's posts in each section, and the seven keepers of the
  rooms you can buy), each with needs, a mood, three traits, a skill and a history; 728 more counted in seven
  departments (command, flight, engineering, weapons, supply, medical, marines) by watch section: how many, how tired,
  how happy, how trained.
- **Free will** is the Life Sim's (score by urge now less urge after, times how much their traits like it; one of the
  best three, the best most often). The watch bill decides when they can choose: on watch (their section's, or day
  work 0800 to 1700), at general quarters or flying, their needs fall at the watch's rates and they choose nothing.
- **Room**: each room offers its needs to so many at once (`cap`). The counted crew off watch share their time out by
  the same scores; where more want an offer than the ship has room for, each gets that share of it. So a department's
  mood says which room the ship is short of, and the jobs board says so in words.
- **The ship view**: C opens the crew panel (Departments, Jobs, Recruits, Rooms); a named person's card has their mood,
  needs, moodlets, traits and history; a nameless one's, their department and section's numbers. R brings three
  recruits aboard; on the Recruits tab you give each a department, a job (a post on the watch bill, or general duties)
  and a section. On the Rooms tab you buy a kind into a spare room, from 1,500 resources.
- **A room you buy** is a drum spare room fitted out: its name, use and furniture (`sets/bought-sets.mjs`, through
  `drum.mjs`'s `C.furnish` as its segment is built, or at once with colliders if it is up), its keeper, day, tasks and
  events (life.mjs, from `content/rooms/bought/<kind>.json` turned into that room's frame), and its offers in the sim.
- **Going into someone** shows their needs (`#c-needs`); a drum room that offers something has a use for the best of it
  for them now (eat, sleep, shower, work out, chat…), ten seconds held for an hour of it; a bought room's tasks carry
  `gives` and `train` for the person you are in.

**Decided on the way** (nobody to ask; each the sensible default, kept easy to change):

- *Stress is shown as "Calm"*, where 100 is calm, so every bar reads full-is-good.
- *Who is named.* The people with files, the pilots, the posts' holders and the keepers: those the player meets.
  Anyone nameless you go into is named from then on (drawn from their group, which counts one fewer); a post's holder
  is named for that post in that section. The same body stays the same person while you are in it.
- *Named people with no body drawn* (the captain in free roam, the keepers of rooms not yet bought, posts' holders
  in the sections off watch) are on the list and have a card, but can't be gone into: the card says why.
- *A recruit given a post* names that post in that section; the nameless hand who stood it goes to general duties,
  and the recruit is one more in the department.
- *Kinds of room are templates* in drum terms (across, in from the back wall), instantiated for whichever spare room
  you choose; only the first room of a kind has the named keeper.
- *Keepers keep their room* 0800 to 1700 and through any period that `coach`es; a need at the bottom takes them off
  it. Keeping, they get a quarter of what the room gives, and company.
- *What a use is worth*: an hour of the offer (sleep: three hours), so a short hold matters without the person you are
  in becoming the best-kept person aboard.
- *Resources* start at 1,500, enough for three or four rooms; phase 7 pays them from missions.
- *The shortages* are judged over the last day or so (a running average of want and got); the jobs board shows the
  worst six, and what to buy for each.
- *Nothing random but the sim's own dice*, kept in its state; no colliders unless you buy a room; so the scripted checks
  keep their hashes (their pages start from a fresh voyage, nothing bought).

**What is left**:

- The sim's off-watch day is not drawn: a named person's body stays where the routine or the career puts it, and the
  drums' hands (`hands.mjs`) are seeded on their own. Next: hands.mjs draws a room's people from the sim's shares for
  it, and the named ones where the sim says they are.
- The furniture for the bar, library, chapel, meditation and training rooms is plain blocks over parts; the gym uses
  the existing gym fit. The keepers' lines are not recorded (subtitles only).
- ~~Training raises a group's or a person's `training`/`skill`, but nothing reads it yet~~: phase 7 feeds it into the
  guns, the helm, the pilots and damage control.
- ~~Recruits come only on R~~: phase 7 brings them on the long burn between missions, and resources from salvage.
- ~~Hits do not injure the counted crew yet~~: phase 7 has them hurt by a hit and treated in the sick bay.
- The rest of the drums' spares could take more kinds (a cinema, a laundry, a barber); each is a file in
  `content/rooms/bought/`, an entry in `offers.mjs` `BOUGHT`, and a set in `sets/bought-sets.mjs`.

### 7. Missions in patches of space (after 4) **Done, 27 November 2026 (first cut)**

A mission file per patch of space: what is there, the objectives, what comes in and when, the burn out. Resources
from salvage and objectives (Homeworld's RUs), spent on rooms, repairs, ammunition and recruits. Between missions the
long burn runs the ship's clock forward with the crew living through it. The first mission is the opening.

**What was built**:

- **The format** (`content/missions/<id>.json`, the rules in `src/core/missions.mjs`, no three.js): a patch of space's
  `things` (rock, rocks, station, derelict, wreck, crates, hauler, lifeboat, beacon: a place, a value, what can take it
  aboard and how long alongside, survivors, a path and speed for a ship under way, hidden until revealed),
  `objectives` in order (`possess`, `view`, `order`, `scan`, `salvage`, `rescue`, `escort`, `raid`; each `after`
  others, with a `reward`), `events` (`raid` from a side with escorts, `say`, `reveal`, `start`; at a time or after an
  objective), and the `burn` out (where to, how many days, the volunteers and what each costs). `index.json` gives the
  order and the `costs` (repairs a second of work, each kind of round, a fighter, a cutter). `tools/check.mjs` checks
  every file (kinds, ids, references, things clear of the carrier, the opening with no raid, every mission reached
  from the opening's burns) and **plays each one through headless** (`playThrough`: a fighter and a cutter sent to
  each job, raids seen off after a while), so a mission that cannot be finished fails the check.
- **Three missions**, so the loop goes round: *First light* (the opening, off the yard she left; no raid: go into
  someone, open the crew panel, open the map, survey an ice rock, salvage a cargo pod), *The Breakers* (a field of
  hulks: survey the derelict Meridian, salvage two of three, one of them a hulk only a cutter can take, and a raid with
  two escorts), *The Lantern* (a crippled hauler making for a jump buoy: take her lifeboat's six aboard a cutter, keep
  her alive to the buoy, two raids, the second from above with three escorts). The words are a working draft for the
  story pass.
- **In the game** (`src/carrier/missions.mjs`, `G.missions`, `__carrier.missions`): each thing is a mesh in the world
  (the station, a lumpy rock, a field of rocks, the Meridian, a darkened freighter for a hulk, pods for crates and a
  lifeboat, a freighter for the hauler, a beacon), with a marker that keeps its size on the screen (gold: wanted,
  cyan: to survey, green: a ship to see to, grey: done). The mission's clock is the game's: the paused map pauses it.
  Raids come through `integrity.attack(from, { escorts })`, so they are seen coming from far out (phase 1). With the
  campaign on, `ship.auto`'s random raids wait until the written missions are done.
- **On the map** (space-map.mjs, fleet.mjs): the things as rings with what is wanted of each; click one for its card
  (Send: any flight, a cutter or the carrier); right-click it with a ship picked for the obvious order. A new fleet
  step, `salvage` (`thing`, `why`: `take` or `scan`): out to it, alongside or standing off it, keeping station; once
  the thing is aboard, home by itself (`recover`). `escort` takes a mission's ship (`m:<id>`). The mission's name and
  the resources are on the map's bar, its things on the list card.
- **The tracker** (`#c-mission`): bottom left in the ship view and on the map (every objective, with progress), top
  left and smaller in the person view (only what is open). The briefing (`#c-brief`) at the start of each mission; the
  long burn's button once it is done.
- **Resources**: the crew sim's `resources` (1,500 to start). In: salvage brought home, objectives' rewards. Out: the
  rooms you buy (phase 6), each repair job as it starts (carrier-repair.mjs `stores`: `costs.repair` a second of its
  work, at least `repairMin`; a job the stores can't pay for waits, "waiting for stores"), rounds, lost craft
  replaced, volunteers.
- **The long burn** (`#c-burn`): her craft come home first (the button recalls them), no raid may be on. You tick what
  to pay for (repairs, rounds, replacements) and how many volunteers to take; it pays in that order as far as the
  resources go. The ship's clock runs forward `days`, the crew sim stepped a day at a time (they eat, sleep, train;
  the sick bay sees to the hurt), every repair paid for is finished, the volunteers and the rescued (free) come aboard
  as recruits for the crew panel, and she arrives at the next patch of space at the origin and at rest, for its
  briefing. The last mission's burn ends in free roam (the random raids come back).
- **Phase 6's loose ends**: training feeds the ship, read in steps of ten points from where each department began
  (`TRAIN_STEP`), so a fresh crew's factors are exactly 1 (sim.mjs `trainingOf`, crew-life.mjs `feel`): the weapons
  department narrows (or widens) the turret crews' laying spread (`guns.crewK`), engineering speeds damage control's
  parties and drones (`repair.crewK`), flight control turns a landed fighter round faster (`fleet.rearmK`), each
  fighter pilot's skill (and the weapons department's, for a cutter's gunner) sets her hit chance in the cheap fight
  (`fleet.pilotK`), and command sets the helmsman's hands (`helmSkill`). A hit injures counted crew in the room's
  department and section (and anyone named there: health down, the moodlet "Hurt in the fighting"); the hurt want the
  sick bay's TREAT, which returns them to duty as it has room. The crew panel shows the hurt by section and what each
  department's training does. R no longer brings recruits while a mission runs.
- **What is kept** (`voyage.mission`): the mission, its state, the phase (brief, on, burn, end) and the ship's clock;
  the resources and crew are the sim's own (`voyage.crew`). Both survive a page load and the crossing to a cutter and
  back (on the cutter's page the mission waits).

**What was decided, and why** (no one to ask overnight; the sensible default each time):

- *Coordinates*: a mission's places are metres from the carrier as she arrives, nose -z: she starts at the origin,
  unturned (checked), and the burn puts her back there at rest, so a reload and a burn place things the same way.
- *Off where it would change something checked*: on `hold=1` pages (the scripted checks), with `?mission=0`, with
  `?career=` (the deck hand's career is its own story), and off the carrier's page. `?mission=<id>` starts that one
  fresh. `?dc=0` keeps a mission's raids away (their objectives pass once their time has gone by).
- *Salvage counts when it is aboard*: a craft that takes a thing carries it (a fighter one load, a cutter three) and it
  is credited when she is back on her pad or cradle; a craft lost with a load loses it. The map's `salvage` order
  brings her home by itself once she has it.
- *Raids come one at a time*: a mission's raid waits while another is on; a raid is over when the raider is gone.
- *The view objectives count with the map paused* (it opens paused): the rules are stepped at no time gone by.
- *Injuries do not change how fast or how well anyone works*: that would touch the guns and the parties in the
  scripted runs; they show in the panels and want the sick bay.
- *Repairs are paid per job before it starts*, with the campaign on only; a burn finishes every job paid for.
  Ammunition is bought back at the burn, a round at a time by its kind's cost; the cheap fighters still rearm free on
  their pads (their rounds are the fleet's, not the magazines').
- *Recruits*: volunteers at the burn's `cost` each, as many as you take up to `come`; survivors free. R refuses while
  a mission runs, and works again in free roam.
- *Not kept across a page load*: her damage, rounds and a raid in progress (the carrier's never were). A reload in the
  middle of a mission starts her whole and full.
- *The Lantern's track* was first laid within 3 km of the carrier, and the raid on her sank the hauler with two
  flights on her; it now passes about 6 km out, with a 3 km threat radius. A first number, not balanced.

**What is left**:

- *Balance*: the rewards, costs and the Lantern's danger are first numbers. In the test play the Lantern came through
  untouched; the Breakers cost about 200 in repairs and 1,000 in rounds.
- *Things are not solid* and the cheap model flies through them; the hulk is a darkened freighter; a field of rocks is
  scaled from the first game's.
- *The hauler at the buoy* stays there: no jump, no leaving.
- *Damage, rounds and a raid in progress across a page load*: the carrier's state is still not saved.
- *The tracker* covers the cutaway's colour key on a small screen.
- *Recorded voices* for the mission's lines (subtitles only), and for the CIC's raid calls.
- *More missions*: a mission is one file (CLAUDE.md, "How to add a mission"); the burn's `to` chains them. A random
  patch of space (a seed) for after the written ones.

### 8. Space walks from the cutter (after 7) [9] **Done, 27 November 2026 (first cut)**

Out of the cutter's airlock in a heavy suit on a lanyard (`weightless.mjs` `tether()` is already the hangar's) with
the puffer, to grab salvage the ship can't take aboard: crates, a data core, a body, a sensor. Stowed in her hold and
counted in the mission's resources. The first game's `controllers/eva.mjs` is the starting point. Not from the
fighter.

**What was built** (`src/carrier/eva.mjs`, `G.eva`, `__carrier.eva`; the seat `eva`):

- **The lock**: her docking port's (the layout's `dock`). On her cradle E there is still "Go aboard the carrier"; out in
  space it is "Suit up and go out on the lanyard". The lock cycles (the `airlock` call, a hiss; yours is the fade, a
  hand's six seconds) and you are outside her door in the heavy suit (`vac`), clipped to a reel by the door, a hand on
  the door's rail. E at the door from outside goes back in (what you carry is stowed on the way). The bottle tops up
  from her line while you are at the lock (a cyan ring by the reel).
- **The lanyard** pays out from the reel to its set length (50 m; `[` `]` set 15 to 80 m in 5 m steps), and takes up
  its own slack, so it is always drawn taut, orange, from your chest to the reel. At its length it stops you (what you
  had outward is taken off, with a 10% spring back; it never hurts, as the hangar's wire). Space, with no rail in
  reach, runs the reel's motor: it hauls you in toward the lock at up to 1.5 m/s, slowing at the door.
- **The puffer** is the suit's (`walker.floater.gas`, the same bottle and the same 12 m/s of Δv as inside): W S A D R F
  puff along your look's axes (0.45 m/s², Shift 0.9), X brakes you against her. The mouse and the arrows turn you (her
  frame), Z C roll. Carrying something, every push does less: its mass against your 160 kg in the suit (`LOOT`: a data
  core 25 kg, a sensor pod 60, a body 140, a crate 220).
- **Her skin**: rails stood 12 cm off her real hull (found by probing it from the door, collide.mjs `Solids`: 26 on
  the cutter), the hangar's yellow: uprights either side of the door, a bar over it, a foot bar under it, and two runs
  along her flank fore and aft in 1.3 m lengths. Space takes the one in reach (or one you look at up to 2.6 m off); A D
  pull you along it hand over hand, onto the next at its end; W pushes off where you look (held for harder, up to
  1.8 m/s; never into her); Space lets go. Her hull is solid (the nearest point of her meshes, by their BVH): you meet
  it, slide along it, and a knock over 2.2 m/s hurts (the Floater's `hurt` and red flash, not `injure()`, which would
  call a bulkhead and a rescue party).
- **What is out there**: small things adrift (`lootMesh`: a data core's armoured case with its cyan strip, a sensor pod
  with its dish and a blinking lamp, a body in a white suit with a gold visor, a strapped crate), each with a ring that
  keeps its size on the screen. E within reach takes hold of it, it comes with you in front, G lets it go, E by the door
  stows it in her hold. `scatter()` puts a test set round her (the console and the scripted check).
- **Seen and heard out there**: first person, or V for a view from behind (your suit, the line); her hull, her rails,
  the stars and the carrier off her beam. In the helmet the suit's fans and your breathing (no boots), the puffer's
  valve hissing while it pushes, her machinery only through a hand on a rail or your body on her hull (ambience.mjs
  `outside`), and the airlock call. The HUD's line: what you are doing, the lanyard paid out of its length, the puffer,
  the distance to the lock, what you carry. The card `#c-eva`: the puffer and lanyard bars, what you carry, the four
  nearest things (and which are past the line), what is in her hold.
- **A hand instead of you** (crew-orders.mjs, **9** on the orders card): the engineer (or whoever is on repairs or
  standing by) suits up and goes out, takes the nearest thing the line reaches, brings it to the lock, stows it, and
  comes in when there is nothing more in reach (`brain`: pick, go, take, back, stow, home; over her back when a thing
  is on her far side). 9 again calls them in. Their body leaves their post (hidden, `m.outside`, which `tickCrew`
  skips) and goes back to it when they are in; their suit is drawn out there. The crew's line says what they are doing
  ("outside, going for the sensor pod").
- **Possession** (phase 3): the roster's seat for a hand outside is `eva`; going into them puts you in their suit where
  they are, with their walk yours; letting go there hands it back to them (they finish it by themselves) and the view
  goes to the ship view. If you are in a hand when you go out, you go out as them.
- **Counted in the mission** (phase 7), two ways. On the map: a thing whose `take` is `"eva"` wants a cutter (a fighter
  is refused: "it is a space walk"); she holds 30 m off it for its `secs` (90 by default) and still within 70 m and
  2 m/s of it, and then has it (her crew walked out for it, cheaply); her small things do not count against her hold
  of three. Across to her (the crossing): fleet.mjs `crossTo` hands her page every such thing within 400 m of her
  (`voyage.eva["<host>/<berth>"].things`, against the host), where they are adrift for a walk; what is stowed is noted
  in `voyage.eva[…].hold`, and the carrier's page puts it in her load at its next load (missions.mjs `fromHolds`,
  core/missions.mjs `walked`), credited when she is on her cradle, as any salvage.
- **The Breakers** gets four such things round the Meridian (her data core, 300; her navigator's body; a sensor pod
  off her mast, 200; loose cargo, 150) and two objectives: *Her data core* (200, a space walk) and, optional, *Bring
  her navigator home* (100).
- **The scripted check `eva`** (tools/carrier-check.mjs, the berth's page): launch and stop, out through the lock, the
  test set scattered, W off the door's rail toward the data core, X, E, Space home, E stows, E in; the engineer sent by
  O 9 brings in the other three by herself; a 15 m line holding a 3 m/s push.

**What was decided, and why** (no one to ask overnight; the sensible default each time):

- *Her docking port is her airlock*: the cutter has one lock, and it is the way in and out of her whether a ship or
  space is on the other side. On the cradle it goes aboard the carrier, out in space it is a walk.
- *Only out of a berth, on a host's page*: the walk needs her berth's voyage key to keep her hold for the carrier
  (`?ship=cutter` on her own has no walk). Not while she is burning (over 0.3 m/s²), not on the cradle, one person
  outside at a time.
- *The lanyard is always taut*, drawn straight from your chest to the reel, the reel taking up slack: no catenary or
  snagging on her structure to model, and it reads at a glance how far out you are. Its pull at the end never hurts.
- *The suit's bottle is the one you carry inside* (Δv, `HOLD.gas`), refilled at the lock: the limit on a walk is gas
  and line, not air. The first game's 180 s of O2 is not kept: a heavy suit holds hours.
- *Moving is weightless.mjs's way taken outside*: rails, hand over hand, push off, Space to take hold; the puffer is on
  from the start (outside it is how you move, not a stranded measure), and its numbers are a little under the first
  game's jetpack's so a walk stays slow.
- *State in the world frame, the look in hers*: whatever she does under you is felt (held to a rail you go with her;
  adrift, the line catches you). Her velocity at a point (`pointVel`) is her matrix's move over the last step (between
  frames, the step before: the HUD said "drifting 21 m/s" against a ship under way until that was fixed).
- *Nobody manoeuvres with someone on the line*: while anyone is outside or the lock is cycling, the hand on the helm
  holds her (`want()` gives `hold`), the helm orders but hold and as-needed are refused, and L at the helm is refused.
- *A knock on her hull hurts but never blacks you out into a rescue*: the injury is the Floater's own (it heals as
  inside); the rescue party's path assumes you are in a room.
- *Your arms are not drawn outside*: arms.mjs draws them only walking; the figure behind you (V) is the crew's vac suit
  in a float clip.
- *Nothing runs until someone goes out*, and the walk draws no random numbers (each thing's tumble is seeded by its id),
  so the other scripted checks are unchanged (see CLAUDE.md's baselines).
- *Crossing to her while she is still closing on a thing*: her page does not fly the map's salvage order; she keeps the
  velocity she had (in a test, 21 m/s and 76 to 114 m from the things), and you bring her alongside at the helm (or
  tell her helm to hold, O 6) before you go out.

**What is left**:

- *Things are not solid*: you pass through them, and they drift through her hull.
- *Your hands on the rails*: no arms outside, and the suit figure is not posed on a rail or round what it carries.
- *A walk across a page load*: nothing of a walk in progress is kept (a reload has everyone in; what was stowed stays
  stowed, what was carried is adrift where the crossing put it).
- *Her page and the map's orders*: after a crossing she does not hold station on the thing; a helm order to do so
  ("alongside it") would be the next step. The cheap walk carries no risk (a raid during a walk, a line parted).
- *Recorded voices* for the walk's lines; a suit radio's sound for a hand outside.
- *No lanyard*: a free walk with the puffer only, a second reel, a walk from the carrier's hangar airlock.

### 9. Boarding and prizes (after 4 and 8) [10] **Done, 27 November 2026 (first cut)**

From the lift table in `ROADMAP.md`: match velocity and dock port to port, the boarding fight (the first game's
`controllers/board.mjs`, taught to fight weightless), claim or scuttle. A prize is a layout folder like any ship, so
small ones go in a berth and big ones fly alongside on the map with a prize crew you sent across (taken out of the
carrier's departments).

**What was built**:

- **A ship to take** (`node tools/raider.mjs` writes `ships/raider/`; `--check` writes nothing): a 30 m raider, one
  deck of eight weightless rooms (flight deck, passage, crew space, airlock, mess nook, ops locker, hold, engine room),
  a docking port in her airlock to port, her own integrity, plant and damage numbers (the cutter's scaled down), no
  career, routine or voices. Her layout's `prize` entry says what taking her means: the prize crew a claim sends
  across by department (`crew`: flight 1, engineering 1, marines 2), what scuttling pays (`salvage`: 900) and the room
  whose helm you hold (`seize`: the flight deck). Six of her stations are `hostile`: her pilot and gunner strapped in
  on the flight deck, a hand in the mess nook, two in the hold, an engineer aft. She fits a cutter's berth (the tool
  checks it). `node tools/check.mjs raider` checks her.
- **The rules** (`src/core/prize.mjs`, headless): `dockPose` (the cutter's frame in hers when docked: her port on
  the prize's, doors facing, 0.8 m between the skins), `fits`, `placeFor` (where a claimed prize goes), `partyOf`
  (the boarding party: the cutter's crew who stand a post), `defendersOf`, `crewFor`, `takeCrew` (the prize crew out
  of the crew sim's counted departments, never the last of a section, all or nothing, noted `away`) and
  `CheapBoarding` (the fight in rolls of a second on its own dice, in plain JSON kept in the voyage). The numbers are
  `PRIZE`.
- **A mission ending in a boarding**: *The Quiet One* (`content/missions/the-prize.json`, after *The Lantern*): a
  raider adrift past the jump buoy, tumbling slowly, her crew aboard. Survey her, then *Take her* (the new objective
  kind `board`, with `want`: `claim`, `scuttle` or `either`), then a raid comes for whoever shot her up. The thing
  kind `prize` (`ship`, `crew`, `value`); `tools/check.mjs` plays it through (cheaply) and checks her folder has a
  dock, a `prize` entry and enough hostile stations.
- **On the map** (missions.mjs, fleet.mjs, space-map.mjs): she is her own layout built as a mesh (decks and machinery
  hidden), turning at her `spin`, marked gold while there is a boarding to do. A cutter picked and a right click on
  her: the fleet step `salvage` with `why: 'board'`, to the point off her where the cutter lies docked (`dockOff`).
  Within 60 m of it and under 1 m/s against her for 20 s, the rules dock her, and the cheap fight runs. Her card:
  where it stands (docking %, her crew down, boarders up), **Go into the fight** (her page, through the cutter docked
  to her: `goFight`), and once taken **Claim her** (the prize crew from the departments; refused, with the
  departments short, if they cannot spare them) or **Scuttle her** (+her value; blasts along her on the map). Claimed,
  she goes to a free berth she fits, else the frigate mooring to starboard (she is drawn there, and on the map), else
  alongside (`voyage.prizes`). Then the cutter comes home by herself.
- **Docking** (`src/carrier/docking.mjs`, on the cutter's page, with `voyage.prize`): the prize built beside her,
  tumbling. Within 2 km the helm's `ref` is the velocity of the point where the cutter would lie docked, so docking
  mode (K) and the instruments fly against her. The crew order **Dock** (0 on the orders card) has the hand on the
  helm fly her in by docking mode's own loop: round to her port side, out to a stand-off 20 m off her port, square,
  then in at a crawl. Whoever flies, inside the catch (2.5 m, 0.6 m/s, 10°, 1.5°/s) the collars meet and the clamps
  pull her home over 4 s; then she is rigid (main.mjs's tick holds her pose to the prize's). E at her docking port is
  "Go across" (the prize's page); 0 again casts off. From the map's crossing (fleet.mjs `crossTo`): to a cutter docked
  in the cheap model you arrive docked (`?docked=1`, her `out` the docked pose), to one still closing her pilot docks
  her (`?dock=1`).
- **The boarding fight** (`src/carrier/boarding.mjs`, on the prize's page: `?ship=raider&host=cutter&docked=1&board=`):
  lifted from the first game's `controllers/board.mjs` (its defenders' sight and hunt, your rifle, hold E to seize; that
  file is unchanged), weightless. The party (the cutter's commander, gunner and engineer, in vac suits with rifles) in
  her airlock; you in the commander. Her crew are unaware until they see one of you or hear a shot, then come room by
  room, door to door; everyone shoots from a hold, nobody while gliding. Your rifle: steady on a hold, wandering and
  kicking you back adrift. Possession works mid-fight (the roster has the party as `officer:<id>`); down while you are
  in one, you go into the next standing. Her crew all down, hold E at her helm 2 s: she is ours; 1 claims, 2 scuttles
  (the cutter casts off and the charges blow her 25 s later). E at her lock goes back to the cutter, docked. Every
  boarder down: repelled, hauled back across. The fight's state is kept as `CheapBoarding`'s, so the carrier's page
  goes on from it.
- **Back on the carrier** (`fromPrize`, at load): what the cutter's and the prize's pages did (`voyage.prize`) comes
  into the mission: docked, the fight as it stands, taken, repelled, claimed (the prize crew taken then) or scuttled.
- **The scripted check `board`** (tools/carrier-check.mjs, the raider's page): the party left to fight by themselves
  (in nobody), then into a boarder still up, E held at her helm, and claimed.

**What was decided, and why** (no one to ask overnight; the sensible default each time):

- *The fight is on the prize's own page*: her rooms, her crew and her helm are built the way any ship is, so nothing
  new had to be made to stand a second interior inside the cutter's page. Crossing is the airlock card, as between the
  carrier and the cutter.
- *Docked is rigid, and she is not solid to the cutter*: the clamps hold the cutter to the prize's pose every frame
  (no joint to simulate), and the prize is not added to the cutter's collisions (those are against her host only), so a
  bad approach passes through her rather than bouncing. The catch window is generous enough for the crew pilot.
- *0.8 m between the skins*: the collars' length, so the two folded radiators (0.25 m proud of each skin at the same
  height) clear.
- *Her crew are not alert until they see or hear you*: a ship adrift whose crew are waiting would be a different fight
  (and the party, three against six, would lose it most times). The two on the flight deck take longer to come out of
  their straps.
- *Cover is door to door*: they glide room to room and hold at a doorway; nobody fires gliding. That keeps the fight
  readable and gives a reason to take a hold before you shoot.
- *Sight and hits are worked in the deck's plane from the layout*, not by rays through meshes: one deck, rooms and
  doors known exactly, and it costs nothing.
- *The rifle is a mesh in front of the camera*; your arms are left as arms.mjs draws them.
- *She does not tumble on her own page*, and her helm is not flown: inside her, her tumble is only the view out of her
  windows, and a claimed prize is flown home by her prize crew on the map, not by you.
- *Repelled, the party is hauled back after 4 s*, and a fresh attempt starts with the party whole (the hurt stay aboard
  the cutter) while her crew already down stay down.
- *The claim's prize crew is taken on the carrier's page* (the crew sim lives there), from the departments' fullest
  sections, all or nothing.
- *Where a claimed prize goes*: all four berths hold cutters, so the raider goes to the frigate mooring; only where she
  is is noted (nothing is built into berths.mjs or flies to the mooring). She is drawn there and on the map.
- *The cheap model leaves her where the mission put her* (her drift is ignored; she turns, she does not move), so the
  dock offset is fixed.
- *The default possession on crossing is the commander*, and the map's "Go into the fight" goes through the cutter's
  berth key, so the fight's page knows where to send you back.
- *The scripted fight is repeatable*: the bodies load at their own pace, so at its start the fight deals each its own
  seeded dice, puts her crew in their stations' order and starts every clip and round of clips afresh.

**What is left**:

- *The prize is not solid* to the cutter, and the cutter's collisions do not know her; a docking camera (side-looking)
  for the helm.
- *A claimed prize does not fly*: nothing takes her into a free berth or tows her to the mooring; she appears there.
  Her own folder's damage and upkeep are not kept; she is not a unit on the map you can order.
- *The party's hurt is not carried back* to the cutter or the sick bay; the dead are not mourned in the crew sim (the
  cutter's three are named people with no sim record).
- *No voices*: the boarding's and docking's lines are subtitles.
- *The cheap fight ignores where the cutter really is* after a crossing (her page may leave her undocked; the map
  still counts her docked until the record says otherwise).
- *One prize at a time* (`voyage.prize` is one record) and one deck: a multi-deck prize would want sight across ladders.
- *Your own arms are not posed on the rifle*; no grenades, breaching charges, or doors to seal.

### 10. One outside view (28 November 2026: Richard chose this over linking the two; phases 1 to 3 and a first cut of 4 built, see "Built" at the end of this step)

From the play-test: "when you're looking at a cutaway of the carrier, you could conceivably tell it to move in space,
and vice versa when you're playing in 3D space and moving a frigate, why can't you focus on the frigate and do the
cutaway to see how the crew are doing?"

**What is there now.** The ship view (`cutaway.mjs` + `ship-view.mjs`) and the space map (`space-map.mjs`) already
draw the same world from two cameras: the cutaway's orbit camera, with the hull clipped at a deck and the crew's dots
over it, and the map's Homeworld camera, with icons, plans and orders over it. Tab goes person → ship view → map →
person. So the two are one scene with two sets of overlays and two cameras. The split costs a key press and a jump in
the camera each time, and each view lacks half the verbs.

**The proposal: one outside view, and the zoom decides what you see** (Homeworld's map and the Sims' house in one).

- *One camera.* The map's camera is the only outside camera. Tab goes person → outside → person.
- *Zoom in on one of ours and she opens.* Focus a ship (double-click, or F) and wheel in: under about two ship
  lengths her hull cuts open at a deck (the cutaway's clip planes, applied to whichever ship is focused). Her crew's
  dots and room cards come up, and the deck keys (PgUp/PgDn, the section, a drum's plan) work. Wheel out and she
  closes. The map's marks (icons, trails, plans) fade as she opens and come back as she closes.
- *Orders at any zoom.* Right-click into open space gives the focused ship a move order whether she is cut open or
  not. The order card sits in the same corner in both. The map's pause and time steps hold everywhere outside.
- *Other ships.* The carrier and anything moored in her (cutters, riders) are in this page's scene, so they open in
  place. A frigate out on her own has her interior on her own page (`fleet.mjs` `crossToFrigate`). Zoomed in on her,
  first cut: her hull stays shut and her card shows her crew as a list (names, posts, what they are doing, from the
  roster the map already reads), with "Go aboard". Later: build her interior into this scene when she is within a few
  km, as the carrier's is.

**Phases.**

1. *One camera.* The cutaway takes the map's camera and controls. Tab skips the ship view. The cutaway's keys work
   when you are zoomed in on the carrier. (Small: mostly main.mjs's `setMode` and the two classes' `enter`/`exit`.)
2. *Cut on zoom.* The clip planes follow the focused ship, open and close with distance, and the overlays cross-fade.
3. *Orders in the cutaway.* Right-click to move, the order card, and the pause all work while she is open.
4. *Frigates' crews from outside.* The crew card for a frigate that is out. Then, if it earns its place, her interior
   loaded into this scene.

**The alternative, if a merge feels too much:** keep the two views and link them. A "Look inside" button and the X
key on the map open the ship view centred on the picked ship. A small helm card on the ship view gives Move, Hold and
Come about, and those open the map with the order armed. Much less work than phases 1 to 3, but it keeps the jump
between the two views that the play-test pointed at.

**Built (28 November 2026).** The two cameras are handed over on the zoom, not merged into one class: what was a jump
between two views is now a zoom.

- *Zoom in on her and she opens.* On the map, with the view on her (following her, or nothing) and no order waiting,
  wheel in closer than 1.15 of her length (430 m for the carrier, 86 m for the Heron) and the ship view takes over from
  the map's camera where it is, cut at a deck: the one she was last opened at, else her middle one (the carrier's
  Spine deck). Wheel out of her past 1.5 of her length and the map takes the camera back, easing onto her. The gap
  keeps it from flicking. The section and a drum held still have fixed cameras and never close her
  (main.mjs `outside`, `OPEN`; cutaway.mjs `enter(pose)`, `reach`; space-map.mjs `enter(pose)`).
- *One lens*: the ship view's free camera is now 50°, the map's, so neither jumps.
- *Orders and time while she is open.* A right click (no drag) on space gives her a move order, as on the map (Ctrl:
  after the rest); a right drag still pans. Her plan and the order's ring are drawn over the cut, and the orders in
  force stay top right (`cutDraw`, `cutOrder`). The map's pace holds: Space pauses, the band shows, and the ship view
  goes on drawing while time is stopped (main.mjs `drawCut`, as `drawSpace`). Its line at the top gives the pace.
- *Tab* goes from the person you are in to outside, as you left it (her cut open, or the map), and back. With nobody
  taken yet it goes between the two.
- *A frigate*: wheel in close on one (under 1.15 of her length, following her) and her card opens on her crew, with a
  note that her decks are on her own page, each with "Take control" (`closeFrigate`). The carrier does not open while
  the view is on another ship, even one moored beside her.
- Fixed on the way: the map's lens (its near plane, up to 6 m at 12 km out) stayed on the camera when you went back to
  a person, so near things could be clipped. It is put back on leaving the map.

Not done: a frigate's own decks seen from outside (they would have to be built into this page); the map's card for
the carrier while she is open (her orders are the right click and the orders list); the cut deck follows the person
you are in only when you follow them (F), not on opening.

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
