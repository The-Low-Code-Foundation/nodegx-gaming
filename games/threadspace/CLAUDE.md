# ThreadSpace: notes for an AI coder

A three.js space game in plain ES modules. No build step, no npm install: `index.html` loads `src/main.mjs` through an
import map that points `three` at `./vendor/three/three.module.js` and `three/addons/` at `./vendor/three-addons/`.
`shipyard.html` is a second page (the ship editor) that loads `src/shipyard.mjs`.

## Run it

```bash
npx serve .                 # or python3 -m http.server 8000; a file:// open will not work (ES modules)
```

- `?mission=<seed>` starts a drop-in mission directly (same seed, same mission).
- `?cine=0` skips the animations between seats (airlock, bay launch, landing).
- `?design=default` ignores any saved Kestrel design.
- `?llm=on` lets a local model voice the drop-in mission's other captains. Off by default. It needs
  `node tools/llm-server.mjs` (serves this folder and passes `/api/llm` to Ollama on 127.0.0.1:11434) and the model
  `gemma4:e4b-it-qat` pulled in Ollama (`?model=<tag>` picks another). Any plain static server plays the whole game with
  scripted voices; never make the game depend on the model.
- In the browser console, `__game` is the running game and `__game.debug` has shortcuts (`go('station')`,
  `credits(5000)`, `killHostiles()`, `phase('helm')`).

Every page carries `<html data-static>`: saves, shipyard designs and the "wire" (`net.mjs`) live in `localStorage`.

## Code map (`src/`)

| file | what it is |
|---|---|
| `main.mjs` | Entry: makes the `Game`, wires the title buttons, reads `?mission=` / `?llm=`, the `__game.debug` shortcuts. |
| `game.mjs` | The game: state, the seats (`setPhase`), the frame loop, docking, jumping, missions (`offers`, `accept`, `progress`, `checkMissions`, `turnIn`), trade, the yard, crew, fleet, save/load. The biggest file. |
| `data.mjs` | **The universe as data**: `FACTIONS`, `GOODS`, `STATIONS`, `SECTORS`, `SHIPS`, `UPGRADES`, `PAINTS`, `STATS`, `POSTS`, `CREW`, `HIRE`, `MISSIONS`, `FLEET_JOBS`. Start here. |
| `world.mjs` | `Entity` (anything with a place, a hull and a side) and `World.load(sectorId)`, which lays a sector out from `SECTORS`. |
| `mission.mjs` | Drop-in missions: `rollMission(seed)` deals the sheet (plain data), `Mission` runs the rules, the clock, the endings and the score. One template: the standoff. |
| `comms.mjs` | The other captains' voices: `Voices` (the optional local model) and `LINES`, the scripted lines per party and move. |
| `panel.mjs` | The right-hand panel: one method per tab (`tab_trade`, `contacts`, `threadMap`…). Reads state, calls the game's verbs, never touches three.js. |
| `hud.mjs` | The 2D canvas over the view: brackets, target card, bars. |
| `command.mjs` | The paused command map (Tab). |
| `orders.mjs` | Plans of chained orders for your ships, with a weapons stance per step. |
| `ai.mjs` | Pirates, turrets, the hauler, your crew at the helm and turret, fleet ships. |
| `combat.mjs` | Bolts, bursts, hit tests. |
| `ships.mjs` | Every hull except the Kestrel: `fighter` (Wren and Rook raider), `corvette`, `freighter`, `gate`, `pod`, plus the shape helpers (`loft`, `wing`, `engine`, `windows`). |
| `models/model.mjs` | What a "model" is: named parts plus settings (type, default, range, unit), and the helpers `resolve`, `changesOf`, `legal`. |
| `models/kestrel.mjs` | The Kestrel as a model: `model` (28 parts, 79 settings), `build(values)`, `checks()`. The game and the shipyard both call `build`. |
| `models/designs.mjs` | Loads the saved Kestrel design once at start (`saved.kestrel`). |
| `models/store.mjs` | Where designs live: `localStorage` first, then `ships/<id>.json`. |
| `shipyard.mjs` | The ship editor, built only from `model.settings` / `model.parts`. Save, undo, handles, cutaway, checks, Download. |
| `interiors.mjs` | Walkable rooms: the Kestrel's decks, the station concourse, the pirate corvette and the hauler. |
| `decor.mjs` | Wall, deck and console textures, signs, and `bake` (merges a room's still meshes). `SignAtlas(size, { material })`: `material(tex)` makes its pages' material (default unlit; the stencils' is lit). |
| `scenery.mjs` | Stations, asteroid fields (`PALETTES` per sector), the derelict Meridian. |
| `space.mjs` | The sky: `SKIES` per sector (nebula colours, sun), stars. |
| `people.mjs` | Blocky people, poses, the rifle and the first-person viewmodel. |
| `cinematics.mjs`, `sequence.mjs` | The animations between seats (airlock, bay launch, landing) and the timeline that runs them. |
| `lights.mjs` | A fixed pool of point lights shared by the rooms. |
| `sfx.mjs` | Synthesised sound effects (Web Audio, no files). |
| `input.mjs` | Keys and mouse. |
| `net.mjs` | The "wire" (news, sector claims), kept in `localStorage`; the seam for asynchronous multiplayer. |
| `util.mjs` | Maths, seeded random (`mulberry`), small DOM helper `el`. |
| `controllers/` | One per seat: `walk` (with a weightless `float` mode: momentum, hand over hand, Shift kicks off), `fly` (helm, Wren, autopilot), `turret`, `eva` (space walk), `board` (boarding firefight). |

`ships/kestrel.json` is the Kestrel's shipped design (only the values that differ from the model's defaults).
`tools/llm-server.mjs` is the optional AI-voice server.

## How to add things

### A mission offer at a station (data only)

The kinds that already have rules are `bounty`, `courier`, `salvage`, `capture`, `raid`. A new offer of one of those
kinds is one entry in `MISSIONS` in `src/data.mjs`. The key's trailing digits are dropped to get the kind, so
`courier3` is a courier:

```js
courier3: { title: 'Courier: parts to Haven', giver: 'guild', at: 'hollow', to: 'haven', cargo: { parts: 3 },
            reward: 800, standing: { guild: 4 }, blurb: 'Three crates of parts, delivered intact.' },
```

`at` is where the board offers it (a `STATIONS` id), `to` where a courier ends, `sector` where a bounty counts kills,
`count` how many, `standing` the change per faction when it is turned in.

### A new mission kind (code)

1. Add the offer to `MISSIONS` in `src/data.mjs` with a new key, e.g. `escort`.
2. In `src/game.mjs`, teach the four places that switch on `m.tpl.kind`:
   `progress(kind, e)` (count something as it happens) or `checkMissions()` (test a condition each frame),
   `missionTargets()` (what to mark on the HUD), and `missionStatus(m)` (the line on the Missions tab).
3. If it needs a once-only flag (like `salvageDone`), set it in `turnIn(m)` and filter it in `offers()`.
4. Spawn whatever it needs in `World.load` (`src/world.mjs`), gated on a sector flag or the active mission.

### A sector (mostly data)

1. `SECTORS` in `src/data.mjs`: id, name, `seed`, `threads` (and add this id to the `threads` of each neighbour, so the
   gate exists from both sides), `station` (a `STATIONS` id or `null`), `pirates`, `asteroids`, and the flags
   `derelict` / `corvette` / `freighter`.
2. A station, if any: an entry in `STATIONS` (faction, prices, what it sells, greeting).
3. `src/panel.mjs` `threadMap()`: add the sector's `[x, y]` to `pos`, or the Nav tab's map throws.
4. Optional look: a sky in `SKIES` (`src/space.mjs`) and a rock palette in `PALETTES` (`src/scenery.mjs`); both fall
   back to Haven's.

### Crew, goods, upgrades (data only)

- A hire: an entry in `HIRE` (`stats` 1–10 for `pilot`, `gunnery`, `engineering`, `combat`; `cost`; `at` station; `look`).
- Goods: `GOODS`, then a price factor in each station's `prices` and its `sells` list.
- An upgrade: `UPGRADES` with an `apply(ship)` that changes a ship stat (`shieldsMax`, `speedMax`, `turretDamage`…).

### A drop-in mission template (code)

`rollMission(seed)` in `src/mission.mjs` returns `template: 'standoff'`; the `Mission` class hard-codes its three
parties (`rook`, `master`, `concord`) and their moves. To add a second template:

1. Split `rollMission` into one roller per template and pick by seed (`const r = mulberry(seed …)`).
2. Lift the party sheet (who wants what, which moves are open) out of `Mission` into data the template declares.
3. Add the scripted lines for each new party and move to `LINES` in `src/comms.mjs`; the script must cover every move,
   because the model is off by default.
4. Spawn the template's ships in `Game.startMission` (`src/game.mjs`).

### A ship

- A new enemy or traffic hull: a builder in `src/ships.mjs` (copy `freighter()`: lofted sections, `engine`, `windows`),
  a class in `SHIPS` (`src/data.mjs`: hull, shields, speed range, turn, radius, `half` extents), a spawn in
  `World.load`, and a brain in `src/ai.mjs`.
- A new setting on the Kestrel: one entry in `model.settings` in `src/models/kestrel.mjs` (type, default, min, max,
  group, the `parts` it shapes), then read it in `build(v)`. The shipyard panel picks it up by itself.
- A second editable ship (e.g. the Wren as a model): copy `models/kestrel.mjs`'s shape (`model`, `build`, `checks`),
  load it in `models/designs.mjs`, and give the shipyard a model picker (it currently imports the Kestrel directly).

## Designing ships (`design/`)

`design/ship-designer.html` is the ship designer: a ship as sections bow to stern, with spin gravity, mass, crew and rooms,
getting about, armour and recoil worked out live. `design/SHIP-DESIGN.md` is what we learned (spin rules, protecting a
drum, rooms and crew, lifts and ladders, recoil, torpedoes) and how to use and extend the tool; read it before designing
a ship. `design/carrier-v2.design.json` is the chosen spin-gravity carrier, and `design/CARRIER-REBUILD.md` the plan for
building it into `carrier.html`. The designer is a tool for us, not part of the game: nothing in `src/` loads it.

`design/ROADMAP.md` is what comes next, in phases: play-test fixes, the code's structure, announcements, living
weightless, suits and uniforms, collisions, cockpit weapons, and talking to the crew, with where `OPENING.md` fits.
Read it before starting carrier work. `design/WHO-YOU-ARE.md` is the next piece, as tasks: choosing your trade, body
and skin on a fresh career, and a berth of your own with a locker you stow in and take from. `design/OPENING.md` is the opening, as tasks: the game opening on a station dock, the carrier
hiring you, and the ship's consoles (navigation, sensors, comms, tactical, operations, engineering, flight control)
that you learn aboard and use later on your own ship.

`node tools/carrier-v2.mjs` builds the carrier's layout, `ships/carrier/`, from that design (the drum's
rooms come from the designer's own room plan) and checks it: no overlaps, nothing through the hull or into a drum,
every room reachable, every id the career and watch bill name resolves. Don't edit that file by hand; change the design
or the generator and run it again. `src/carrier/drum.mjs` builds the spinning drums, and
`blender -b --factory-startup --python tools/blender/carrier_v2_build.py` the hull, `assets/carrier/hull.glb`.

The first carrier (400 m, three decks, gravity only under thrust) is archived in `archive/carrier-v1/`: her layout,
career, watch bill, hull and Blender script, and how to bring her back. `tools/carrier-v2.mjs` still reads her layout
(the weapons, damage, integrity and plant numbers start from hers), so keep it. The code still handles a layout without
drums (plain decks) or with a railgun along the keel (hers; v2's railguns fire out of the hangar walls).

**Places in a drum.** A drum room or a deck's ring corridor (`ring-<half>-<deck>`, e.g. `ring-a-o`) is in `C.rooms` like
any room, but its `deck` is a drum key (`drum-a-o`: half a, outer deck), it has `seg` (which of the 40 segments) and
its x/z are in that segment's own frame. Anything that names a spot in one (the career's `people`, `start`, `resume`,
the watch bill's `bunk`) gives `room` and `seg` as well as `at`. Use `C.interiorOf(room, seg)` for its Interior,
`C.toShip(deck, seg, x, y, z)` for where it is in the ship right now (it turns), `C.drumAt(p)` for the drum place at
a ship point, `C.deckName(deck)` for "Forward drum, outer deck". `__carrier.place('drum-a-o', x, z, yaw, seg)`
stands you there. The drums are air nodes too (`integrity.mjs` `buildDrum`): see `design/CARRIER-REBUILD.md` phase 5.

The new carrier's fixed hull is weightless. Its layout adds three things the game reads: `vacuum: true` on a compartment
(the hangar: always 0 kPa, open to space, `integrity.mjs`), `airlock: true` (the hangar airlock: E at its door onto the
vacuum cycles it, `cycle()` and `airlockFrame()`, suit required), and `float: true` (every walkable room of the fixed
hull, the airless hangar too: `tools/carrier-v2.mjs` `W()` sets it; `seats/walk.mjs` sets `walker.float`, and
`weightless.mjs` moves you by the handholds it puts in those rooms). The airless hangar gets none of `dressHolds`'s
handholds: you cross it by its gangway (`sets/hangar.mjs` `gangway()`), a lattice from the airlock's door aft down the
middle with a spur to each fighter. Its rails are the holds, and each fighter's ladder is a frame of grab bars at the
end of her spur (`grabFrame()` in `layout.mjs`, "Pull yourself up into the cockpit"; climbing out puts you back there).
Over the gangway runs an orange safety wire (`I.tethers`): in a room with one you are clipped on, and the Floater
keeps you within `HOLD.tether` of it and draws your lanyard (`weightless.mjs` `tether()`): push off the wrong way and it
stops you a few metres out, and Space hauls you back. The spurs, the grab frames and the boarding use stand half way
between two parked fighters (`C.boardAt`, set in `layout.mjs`), and in the airless hangar a parked fighter's collider is
only ±1.9 m long (`z`), so neither her collider nor the next one's reaches the spur. The hangar's crews are in heavy
suits, weightless; the ones at a repair stand in foot restraints (`footRestraint()`, floating.mjs); the rest work about the hangar (`hangar-crew.mjs`), and the repair hands drift about near their posts between jobs (fighter-repair.mjs `wander`, `IDLE`). The archived first carrier's layout has none of them. (The boarding tubes from the crew tunnel down
to the fighters were taken out in phase 5: the hangar is reached through its airlock.)

## Where the game is going (read first)

**`design/PLAYABLE.md` (27 November 2026) comes first now**: the overnight phases below built the mechanics, but the
play-test found them hidden behind panels, a flat chart for a map and no cutaway. Its rules: the screen belongs to the
world (no new panel without a drawer to put it in), one camera, anything you do answers at once, look in rather than
read. Steps 1 and 2 are built (branch `threadspace/playable`): `src/carrier/screen.mjs` (`G.screen`,
`__carrier.screen`) puts body classes (`d-roster`, `d-status`, `d-help`, `help-flash`, `v-<view>`, `overview`) that
`carrier.css` ("The screen belongs to the world") reads to hide the crew list (N), the status board (I) and the keys
(?) until their drawer button top right is pressed; a view's keys show by themselves for 9 s the first time. The
ship view's levels are one chip bottom left (hover for the rest), the person's card is bottom left, the mission shows
its current objective under the top bar. On the map nothing picked is a strip of chips along the bottom; the picked
ship's card is bottom left with her pilots and crew folded. The map runs when opened, Space pauses (a striped band
across the top, `#c-paused`), arming an order no longer pauses, and every order answers at once: a ring at its target
(`pings`), QUEUED on the card while paused, and the pilot's reply (`screen.radio`, `#c-ack`, subtitles only: the
replies are not recorded). Later the same day: the ship view opens on the whole ship uncut, has a free camera
(W A S D, Q E, right-drag, zoom toward the mouse, double-click to glide to anything and keep it in the middle:
`cutaway.mjs` `CAM`), the sleeve is an open frame (`carrier_v2_build.py`, so `hull.glb` was rebuilt) with the drums'
real outside shown there, and "Go into them" reads "Take control". Step 3 (the 3D map) is built. Step 4 (28 November
2026): side on (M: `cutaway.mjs` `sideOn`, a 14° lens on her starboard beam looking at her port half, M again her starboard half from port (`side`, `flip`), cut just inside the rooms off the centreline (`sectionCuts`), tiles on the cut by what each room is for,
`buildTiles`; the moored frigates hidden), the drums held still (K, or click a drum; Esc back: `wheel.mjs`, an SVG plan
of one half's two rows of rooms with the crew as figures in the half's own turning frame, damage FTL style, the real drum
turning dimly behind, `endOn`), a room's card (`ship-view.mjs` `showRoom`) and need bubbles (`lowNeed`), and the 728 counted crew drawn on
the plans by room (sim.mjs `placed`, crew-life.mjs `placed`, wheel.mjs `crowdFrame`: asleep in bunks, awake on the
floor; read only, so every hash holds). The cutaway's
levels carry a `key` and a `lens` ('side', 'wheel' or null) the camera's `fov` follows (main.mjs). PLAYABLE.md says what
is out of step (the sleeve is still armour to `integrity.mjs`).

**`design/HOT-WORK.md` (28 November 2026) is the next piece**: the play-test's four asks (targets from a cockpit, jet
gas and tankers, the Skua bomber, one real mission) as decisions and a build order. Built so far (branch
`threadspace/kiln`): **the Kiln Compact**, an enemy fleet with places, states and minds of their own
(`src/carrier/kiln.mjs`, `G.kiln`, `guns.kiln`, `__carrier.kiln`; their looks are `kiln-ships.mjs`): the Crucible
carrier *Ember Wife* (spinning hab cans, two rack beams of craft), two Cleaver frigates (a spinal mass driver aimed by
turning), Sparks and Clinker bombers. Quiet until they see you (`raise`: 15 km, a hit, or her drive flare inside 25 km),
then the racks launch, the Cleavers come about, the Clinkers strike with the weapons' torpedoes, and the carrier runs
for a jump point. Every hit lands on a part (`PARTS`; `torpedoHit(u, part)` for a locked torpedo), and her crew are
wardens and hands. They are in the fleet's cheap fight (fleet.mjs `foes`, `fight`: `kiln.hit`), the weapons' foes and
heat sources (bandits.mjs `foes`/`foeHit`, missiles.mjs), the fighter's sight and the map's cards. Nothing runs until a
fleet is spawned (`?kiln=1`, or `kiln.spawn(spec)`, or a mission's `kiln`), so no scripted page sees it (missions are
off on `hold=1` pages); it rolls its own dice and steps after `G.fleet.frame` in `tick`.

**Hot Work, the breach and the debrief** (29 November 2026, design/HOT-WORK.md "The breach and the mission"): the game
opens on *Hot Work* (`content/missions/hot-work.json`, first in the missions' `order`). A mission names a Kiln fleet by
`kiln` (`src/core/kiln-layout.mjs` `KILN_LAYOUTS`, plain data) and its ships as things of kind `kiln` with a `unit`; the
rules follow them (`world.kiln(unit)`, `st.ks`), keep the fleet in the mission's save (`st.kiln`), and take a board
objective by a claim. Boarding a Kiln ship adrift: the Shrike breaches her on the map (`BREACH` in prize.mjs: 12
marines, the cheap fight at their odds; missions.mjs `kilnOrder`, `kilnRows`, space-map.mjs `boardWith`), or by hand on
her own page (`src/carrier/ram.mjs`: the Kiln adrift come across in the fleet note, kiln.mjs `near`; the collar runs
out near them; `BREACH.ram` judges the speed she hits at; E goes into a Cleaver's fight). "Go into the fight" on a
Cleaver's card (missions.mjs `kilnFight`) is her page, `ships/cleaver/` (`node tools/cleaver.mjs`), with the Shrike's
collar at her lock (prize.mjs `breachPose`, `&breach=1`): boarding.mjs with `rec.kiln` brings the marines four at a
time (`FIGHT.stack`, `marinesOf`), arms her Wardens (`WARDEN`; every other one holds his room), has her hands
(`surrender` stations) give up when seen, sees between rooms only through doors (`clear`, `doorAt`, Kiln ships only, so
the raider's fight keeps its hash), and goes back to the carrier's map (`mapParams`), where `fromPrize` takes the
fight in. A Kiln ship taken writes the debrief (core missions.mjs `debrief`, prize.mjs `debriefOf`; the card
`#c-debrief`, words in `content/kiln/debrief.json`): the wardens to the brig (`s.brig`), her hands who sign on
(`s.joined`, recruits on the burn), fewer the harder the fight. Claimed, a prize crew goes (`kilnCrew`). The Ember Wife
is fought only as the cheap fight; the brig is a count.

**`design/TACTICS.md` (29 November 2026): how the map fights**, after the play-test against the Kiln. An attack is a
chase flown afresh every step, never a move to where the foe was (`src/carrier/tactics.mjs`, used by both sides: `chase`,
`dogfight`, `thrust`, `stopSpeed`, `leadPoint`, `underGun`, `hitChance`). Fighters fly the standard moves: set up the
pass, gun run, pass and reverse, jink, break. Gunships keep station on the target's aft quarter. Our gunners shoot a big
Kiln ship's drive from astern, so she goes adrift to be boarded. Formations turn on a course and flip one ship after
another (fleet.mjs `wingmen`, `WING`). A unit whose target is down takes the next one (`attackTarget`). An idle,
holding or escorting unit engages what comes near (`autoEngage`, `ENGAGE`). TIGHT includes self-defence. The carrier's
turrets, flak and close-in guns take Kiln ships (turrets.mjs `kilnPick`, pdc.mjs `kilnOf`). The cheap fight is seen:
`src/carrier/skirmish.mjs` (`G.skirmish`: `shot`, `aim`, `boom`, `hit`; tracers led from the guns' muzzles, turrets
that train, explosions that read from kilometres off; the map's `drawFight` overlay further out). Kiln-only or behind an
order: no scripted page sees it.

**`design/COMMAND.md` (26 November 2026) is the plan now**: the player is the ship's command, not a deck hand, with
three views over one simulation (the space map, Homeworld style; the ship opened up with its crew, Sims style; first
person through any crew member's eyes, taking over what they do), missions in patches of space, and a crew you look
after. Its phases say what runs now and what waits. What follows describes the course before it, which built the
engine it reuses.

**Phase 3, god mode first cut, is built** (26 November 2026): the game opens as the command. "Take command" on the start
screen opens the ship view (Tab: the cutaway with every crew member as a dot in their department's colour, a list by
department, a card per person, a follow camera: `ship-view.mjs`, from `roster.mjs`), and "Go into them" puts you in
first person in that person, doing what they were doing (`possess.mjs`): at the helm, in the turret, on their feet or
floating, with your arms in their body and clothes. Let go (L in the ship view) and they go back to their own spot.
Tab is the ship view and back to the person you are in; Backspace the last person you were in. Someone aboard the
other ship is reached through the crossing (the airlock card, `?possess=<key>` on her page). The deck hand's career is
no longer the start: it runs only with `?career=service` (or `?career=ship`, the carrier's first week), and the "who
you are" card (`you.mjs`) only opens from it. Without `?career=`, the player's career is still loaded for its people
(the officers stand where it puts them), but never begun.

**Phase 4, the space map, is built** (26 November 2026): Tab from the ship view opens the space map (`space-map.mjs`),
the patch of space round the carrier from above and at an angle: the carrier, her fighters as two flights of three (Red
from the port bay, Blue from the starboard), both cutters, the raider, its bandits, torpedoes and missiles, the raid's
track and its time to weapons range. Pick a ship (click, or 1 to 5) and give it orders: move (right click on the plane),
attack (right click a contact), escort (right click one of ours), launch, recover, hold, and a weapons state (HOLD,
TIGHT, FREE; the carrier's is fire control's, or AUTO). Every plan is drawn as it will be flown, turn, burn, coast,
flip, brake, with its time (`flightplan.mjs` `Mover`, the crew pilot's sums on a point). The carrier moves only by a
plan the crew pilot at her helm flies (`G.crewPilot()`, a quiet "Helmsman"). The ships the player is not in are cheap
(`fleet.mjs`: a place, a velocity, a nose, hull, magazines, propellant; a cheap fight on its own seeded numbers through
the weapons' `foeHit`). The map runs as it opens; Space (or P) pauses it (design/PLAYABLE.md step 2), `,` `.` step ×¼ to the CIC's ×20. A flight's card lists her
pilots and a cutter's her crew, each with "Go into them": a pilot swaps the real fighter in at the cheap one's place and
speed (`fleet.board`, `swapOut` on Tab), a cutter's crew loads her page with her out (`?out=`, berth.mjs `startOut`).
Tab is now person → ship view → space map → person. On the map (design/PLAYABLE.md, 28 November 2026): Shift and a left drag is a box that picks every ship of ours in it (the carrier only if alone), Shift-click adds or drops one (`many`, `picked()`, `boxPick`, `toggle`); every order then goes to all of them (`orderAll`; one reply names the rest); a move for two or more of ours but the carrier forms them up Homeworld style (design/PLAYABLE.md, "Formations"; space-map.mjs `moveAll`, fleet.mjs `formUp`, `formsFrame`, `FORM`): slots round the point facing the way they go, spaced by each one's room, a guide flown on the slowest one's sums that the ships in their slots ride (`locked`), so they go and stop together; V cycles the shape (wedge, line abreast, column; `reshape` on a formation picked whole), the slots are drawn at the point while a move is armed (`drawSlots`), an order to one alone takes her out, and `save`/`load` keep it across a crossing (one ship, or one with the carrier: `spread`, `SPREAD` m abreast); and B goes back to the last focus (`backs`, `remember`, `focusBack`). Nothing in it runs until an order is given: the scripted checks
never open it. `__carrier.fleet` (`info()`, `order(id, step)`), `__carrier.space`. What is left is in COMMAND.md phase 4.

**The Skua** (design/PLAYABLE.md, "The Skua", 28 November 2026): Gold flight (port pads 3 to 5) is three two-seat
torpedo bombers.
- **Her data and model.** `tools/skua.mjs` writes the layout's `skua` (`ships/carrier/skua.json`; run
  `node tools/carrier-v2.mjs`). Her model is `tools/blender/skua_build.py` → `assets/carrier/skua.glb`.
  `src/carrier/craft.mjs` (`padSpec`, `isSkua`, `objSpec`) says which pad holds which craft. `fighter.mjs` flies her as
  it flies a fighter (`fighter.skua`).
- **Two seats.** Tab swaps seats (`src/carrier/skua-crew.mjs`, `G.skua`, `__carrier.skua`). In the gunner's seat the
  ball turret uses `turret-cab.mjs` at scale 0.2 and the sight is on `#c-ghud`. While you are there an AI pilot flies
  her through `fighter.ai` (a hook from a control frame to a control frame), and in the pilot's seat an AI gunner
  covers the rear.
- **The Mattock.** `src/carrier/weapons/mattocks.mjs`: Q fires once locked. It locks onto a part of a ship from
  `src/core/aims.mjs`. A layout declares `aims` (the raider's are at `weapons.raider.aims`), and other ships join
  through `guns.aimTargets`.
- **The map.** The Strike order is T on the map, the step `{ move: 'strike', foe, part }` (`fleet.mjs` `strikeFire`,
  `goalFor`).
- **Point defence.** A Skua's turret rounds can take missiles (`weapons/projectiles.mjs`). The raider's point defence
  needs `pdHit` × its kill radius to take a Mattock (`weapons/broadside.mjs` `torpHit`). One holed inside `carry` of
  its point still lands (`killTorp`).
- **Keys.** Flying a Skua, Tab swaps seats. Backquote (`) does what Tab does everywhere else (the ship view and the
  map) and works on every page.

**Phase 6, the crew as Sims, is built** (27 November 2026, first cut): 48 named crew with needs, moods, traits and a
history, and 728 more counted by department and watch section (how many, how tired, how happy, how trained), lifted
from the Life Sim game's needs, free will, actions and traits into `src/core/crew/` (no three.js: `node
tools/crew-sim.mjs` runs it headless). Free will chooses off watch only; each room offers its needs to so many at once,
so a short room shows in the crew's mood and on the jobs board. In the ship view, **C** is the crew panel
(`crew-panel.mjs`: Departments, Jobs, Recruits, Rooms) and a person's card shows their needs; **R** brings three
recruits aboard, to be given a department, a job and a section. You buy rooms into the drums' spare rooms (gym,
meditation room, training room, bar, hydroponics bay, library, chapel: `content/rooms/bought/`), each a room brought
to life with its keeper, from resources (1,500 to start; phase 7 pays them). Going into a named person shows their needs
(`#c-needs`) and every drum room offers them a use. `__carrier.sims` (`info()`, `sim`, `buy(kind, room)`),
`__carrier.crewPanel`. The decisions and what is left are in COMMAND.md phase 6.

**Phase 7, missions in patches of space, is built** (27 November 2026, first cut): the game starts in a mission. Each is
a file, `content/missions/<id>.json` (what is out there, the objectives, the raids and lines that come in and when,
the long burn out to the next), run by `src/core/missions.mjs` (headless; `tools/check.mjs` plays each one through)
and put aboard by `src/carrier/missions.mjs` (the things as meshes with markers, the rules stepped on the game's time,
the tracker card `#c-mission`, the briefing `#c-brief`, the burn `#c-burn`). Three missions go round: *First light*
(the opening: the three views, a survey, a salvage), *The Breakers* (salvage, a survey, a raid), *The Lantern* (a
rescue, an escort, two raids), then free roam. On the map, right-click a thing with a ship picked: she salvages it
(`salvage`, a new fleet step, then home by herself), surveys it, or escorts it. **Resources** (the crew sim's, 1,500 to
start) come from salvage brought home and objectives, and pay for rooms, each repair job as it starts, rounds, lost
craft and volunteers. **The long burn**: the craft home, what to pay for, the ship's clock run forward with the crew
living the days through, recruits aboard (volunteers and the rescued), and the next mission. Phase 6's loose ends:
training feeds the guns' spread, damage control's speed, the deck crew's turn-round, the pilots' aim and the helmsman
(in steps of ten points, so a fresh crew is exactly as before); a hit hurts the crew in that room, and the sick bay
treats them. `voyage.mission` keeps it across a page load and the cutter crossing. Off on `hold=1` pages, with
`?mission=0` or `?career=`; `?mission=<id>` starts one. `__carrier.missions` (`info()`, `toBurn()`, `light()`). The
decisions and what is left are in COMMAND.md phase 7.

**Phase 8, space walks from the cutter, is built** (27 November 2026, first cut): out in space, E at her docking port
is "Suit up and go out on the lanyard" (`src/carrier/eva.mjs`, the seat `eva`): out of her lock in the heavy suit,
clipped to a reel that pays the line out to its set length (`[` `]`, 15 to 80 m) and hauls you in (Space), moving by the
suit's puffer (W S A D R F, X brakes) and by rails stood off her real hull (Space takes one, A D along it, W pushes
off). Small things adrift (a data core, a sensor pod, a body, loose cargo: `take: "eva"` in a mission's file) are taken
(E), carried back to the lock and stowed (E) in her hold (`voyage.eva`), and credited to the mission when she is home
on the carrier's page (missions.mjs `fromHolds`). A hand can go instead (crew orders, **9**), and you can go into them
out there (possess.mjs, seat `eva`). On the map, such a thing wants a cutter, which holds 30 m off it while her crew
walk out for it; the crossing to her page (fleet.mjs `crossTo`) hands her the things near her. *The Breakers* has
four. While anyone is outside, her helm only holds her. `__carrier.eva` (`info()`, `scatter()`, `goOut()`). The
decisions and what is left are in COMMAND.md phase 8.

**Phase 9, boarding and prizes, is built** (27 November 2026, first cut): a prize is a layout folder like any ship
(`node tools/raider.mjs` writes `ships/raider/`: a 30 m raider, her `prize` entry, six `hostile` stations for her
crew). The rules are `src/core/prize.mjs` (headless: `dockPose`, `placeFor`, `takeCrew`, `CheapBoarding`). *The Quiet
One* (`content/missions/the-prize.json`) leaves her adrift: on the map a cutter sent to her (right click) docks with
her port and the cheap fight runs; her card has **Go into the fight**, then **Claim her** (a prize crew from the
departments; she goes to a free berth she fits, else the frigate mooring, `voyage.prizes`) or **Scuttle her** (her
value). On the cutter's page (`src/carrier/docking.mjs`) she is built beside you, the helm's `ref` is hers within 2 km,
the crew order **Dock** (0) flies the cutter in, and the clamps hold her rigid; E at the port goes across. On the
prize's page (`?ship=raider&host=cutter&docked=1&board=<id>`, `src/carrier/boarding.mjs`, lifted from the first game's
`controllers/board.mjs`) the party fights her crew weightless with rifles; possession works mid-fight; hold E at her
helm to take her, 1 claims, 2 scuttles. `voyage.prize` carries it across the pages, and the carrier's page takes it
into the mission at load (missions.mjs `fromPrize`). `?prize=1` on a berth's page puts a test prize 250 m off.
`__carrier.G.docking`, `__carrier.G.boarding` (`info()`). The decisions and what is left are in COMMAND.md phase 9.

`design/ROADMAP.md`, section **"The new course (21 November 2026)"**, was the plan: the carrier is home port, the
player serves on a medium ship she carries (the **cutter**), and the first game's threads, pirates and boarding come
over onto this engine. It lists phases 10 to 16, what is built, and a lift-or-rewrite table for the first game's code.
New work goes there, not into the first game (`index.html`, `game.mjs`), which is kept only until phase 15 has taken
what it needs.

## Any ship, and going between ships

The engine under `src/carrier/` runs **the ship you are aboard**, whichever she is (the folder and `carrier.html` keep
their names for now):

- `carrier.html?ship=<id>` builds `ships/<id>/` (default `carrier`), her hull from `assets/<id>/hull.glb` if it is
  there (the code-lofted hull from `hull.main` if not). `main.mjs` works out `HAS` (drums, fighters, broadside,
  railguns, spinal, career, routine) from the layout and the folder, and makes each system by that, never by the
  ship's name. `__carrier.HAS` and `__carrier.ship_id` show it.
- **A ship folder may leave out**: the files `career.json`, `watches.json`, `voices.json` (she is then free roam, with
  a plain clock, `watch.mjs` `NoRoutine`, and subtitles only); the layout entries `drum`, `fighters` / `fighter`,
  `hull.island`, `integrity.parts`, bay doors; and in `weapons`: `broadside`, `railgun`, `flak`, `bandit`, `missile`,
  `flares`, `heat`.
- **A ship's own flares** (`weapons.flares.ship`, the cutter's; weapons/missiles.mjs `shipFlares`, `shipFlaresFrame`,
  `torpLure`): M at the helm throws a salvo, half out of each side (G there is the radiators). With nobody of yours at
  the helm (`guns.helmFires` false) her crew throw one at a torpedo in its last stretch. A torpedo in its last
  stretch judges each of her flares near its aim once: `lure` of the time it goes for the flare (`t.decoy`), is no
  longer a brace threat, and goes off on it (`killTorp(t, 'flare')`). The count is full again each page load (the
  voyage save does not keep it). The carrier has no `ship` entry: her flares stay the CIC's, against missiles only.
- **Layout entries a small ship uses**: `helm.room` (the room the helm is in; the carrier's is `bridge`), `couches`,
  `dock` (her docking and boarding port: room, side, door centre, the skin's x), `envelope` (her outside with radiators
  folded: what a berth must clear), `class`, `thrusters.rcsScale`, `scale` on a turret or pdc mount, `fold: true` on a
  radiator mount.
- **Room ids are global set keys** (`sets.mjs`): a small ship must not call a room `bridge`, `mess`, `galley`, `cic`,
  `medbay`, `eng-control` or `quarters-a/b/c`, or it gets the carrier-sized set. The cutter's sets are in
  `sets/cutter.mjs`, for `flight-deck`, `crew-space`, `mess-nook`, `eng-room`.
- **The cutter's flight deck** (`sets/flight-deck.mjs`, from `sets/cutter.mjs`): a small warship's bridge with live
  screens and working switches. The pilot's console under the windows (FLIGHT: heading tape, attitude, speed against
  the host in her own axes, the host's range, the drive and power; a NAV repeater; standby dials; the glareshield's
  annunciators: MASTER CAUTION, HEAT HIGH, RADS FOLDED, PROP LOW, EMERG PWR, AIR LOW, HULL BREACH, WPNS), DRIVE and
  SYSTEMS switches on the shelf, and the overhead panel; the throttle and the side stick are on the couch's control
  arms, in reach (`sets/parts.mjs` `helmGrips`, `placeHelmGrips`: the carrier's bridge has them too). The gunner's station
  (WEAPONS: the fire control state and who gave it, the designated target, each turret's ready rounds, magazine,
  hoist and crew, the PDCs and tubes; a FIRE CONTROL selector that turns to the state). The commander's (NAV PLOT:
  her contacts from above, bow up, and the waypoint's range, closing speed, distance to stop and the call; CREW: each
  hand's job and what they are doing, the helm's order). The after bulkhead: DAMAGE CONTROL (every compartment in
  plan by health, hatched where it has no air, crossed where holed; life support, holes, the lowest air, the worst
  six) and ENGINEERING (PLANT: heat sinks, radiators, propellant and Δv, reactor, drive; the radiator switch, whose
  lever shows the order; the main bus).
  The uses call the systems' own verbs and keep nothing: E at the radiator switch is plant.mjs `toggleRadiators()`
  (the helm's G); at the plot, helmsight.mjs `toggleNav()` (the helm's N, so it needs the career's `helm`); at the
  crew screen, crew-orders.mjs `key('KeyO')`; at the gunner's selector, fire control round AUTO, HOLD, TIGHT (the
  raider designated), FREE (`order(state, { by: 'you' })`, `auto()`), only with the career's `firecontrol` unlock,
  else its refusal. The labels say what the next press does. The live numbers come through `hooks.game()` (main.mjs
  `G`); a ship built without it (carried, seen from her host) shows the screens on standby.
  Cheap by design: every screen is a region (`S`) of one 1024 px canvas on one unlit material, redrawn four times a
  second and only while you are in the room or at her helm (`C.anim`); every engraved legend is packed on a second
  canvas, drawn once, on one lit material; each is a single merged mesh. `switchPanel()` lays out a plate, its
  legends and its switches together, so a new panel is one call. No lights.
- **Damage jobs on a small ship**: give `damage.kinds.*.rooms` as explicit lists; the rules that pick "a room over
  30 m²" or "a passage over 14 m" find nothing on her.
- **The cutter** is written by `node tools/cutter.mjs` (`--check` writes nothing) into `ships/cutter/`: 34 m hull,
  10 m beam, 420 t (120 t of it reaction mass), one 4.2 MN drive (about 1 g), eight jet clusters (a half turn in about
  9 s), eight weightless rooms on one deck, a dorsal turret, two close-in guns, four forward tubes, two folding
  radiators, a docking port to starboard, three crew stations. Her weapons, integrity, plant and damage numbers are
  the carrier's scaled down, not balanced. Do not edit `ships/cutter/` by hand. `node tools/check.mjs cutter` checks
  her; `node tools/check.mjs` the carrier.
- **A second ship in the page**: `?host=<id>` builds another layout with `buildCarrier` (no hooks, no systems) and puts
  it in the `world` group, seen from outside (`__carrier.host`). What a host does not have: point defence guns (those
  meshes are made by `Weapons`), a plant (so `HEAT_GLOW` is the one ship's), a place in the cutaway (the cutaway's
  planes sit on materials both ships share, so the host is hidden there).
- **Carried in a berth** (`src/carrier/berth.mjs`, `?ship=cutter&host=carrier&berth=<berth id or 1>`): she starts on a
  cradle in the host's hangar, the hangar deck drawn round her and the host's bay doors worked from this page
  (`hostDoors`, a `Doors` on the host). While `berth.carried`, `tick` gives her place from the berth and the helm's
  hands do nothing. `&out=<p, v, q>` (ten numbers in the host's frame: the space map's crossing, fleet.mjs `crossTo`) starts her
  out there instead (`berth.startOut`), the bay shut behind her. **L at the helm** launches (door up, the cradle pushes her out sideways to the berth's `clear`,
  then a hand-over with the velocity she really has) and, out, asks flight control to bring her in (inside 900 m of
  the gate off her door and under 20 m/s against the host): a tug comes out of the hangar for her (tow.mjs; phase
  `tug`, she holds where she is, hands off, her drift taken off at `HOLD`), clamps onto her flank and brings her down
  the path (phase `recover`, now by length along it, `getPointAt`) to the cradle's arms off the door, where it lets go;
  `lastRecovery` is `{ manual: false, tug: true }`. With no tug on a stand she is brought in by the path alone. The helm's speeds are against the host (`helm.ref`). The
  berth is the host layout's `berths` entry; a host with a hangar but none gets `standIn()`. `__carrier.berth`
  (`phase`, `key()`, `status()`).
- **The voyage** (`src/core/voyage.mjs`, localStorage `threadspace.voyage`): what survives a change of ship: which ship
  you are aboard and where each carried ship is; `career.you` (who you are: trade, face, skin, seed) and `things` (where
  each of your things is, `src/core/things.mjs`). `goAboard(id, params)` loads the other ship's page; the cutter's
  docking port (E, on the cradle) uses it to go back aboard the carrier. `onLeave(fn)` runs as a page goes aboard
  another: the carrier's page writes `fleet` there (fleet.mjs `save`, `awayFor`: every group's plan and every craft out,
  in her frame, less the one you went across in), and reads it back and deletes it as it loads (`load`, main.mjs
  `FLEET_KEEP`; never with `hold=1`). Each carried page you pass through adds its game time to the note (`spent`), and
  the carrier's page flies the fleet through it once the missions and the returning ship are in place (fleet.mjs
  `catchUp`, `CATCH_UP`: quarter-second steps, at most 10 minutes; no fighting). The note also keeps the map's plan for
  the ship you went in (`pending`) and what her page was sent (`sent`): `arrive` puts the plan back whole (escort,
  salvage, an attack's target, queued steps) when she comes back with that order unchanged, or with `order=keep` (a
  cutter clamped to a prize, or zooming out on the prize's own page: main.mjs `prizeToMap`, boarding.mjs
  `cutterOut`). A frigate's fighter is kept in the note like any craft; `?rider=out` empties the frigate's bay on her
  own page. The career's save is still its own key.
- **The cutter's hull** is `assets/cutter/hull.glb`, from `blender -b --factory-startup --python
  tools/blender/cutter_build.py` (`-- --where` prints which part reaches furthest each way; the script asserts she is
  inside `L.envelope`). Nodes: `hull` (opened by the cutaway), `fittings`, `turret-dorsal`, `turret-dorsal-guns`,
  `radiator-port`, `radiator-stbd`. The turret's gunhouse and guns are modelled in the code turret's units and carry
  the mount's `scale` (0.15) on the node, so the game's local points land on either hull. Radiators are exported run
  in, so a berthed cutter (no plant) lies folded; a carried ship's plant keeps them folded until the hand-over
  (`carriedRads` in `main.mjs`). Emissive strengths stay at 2 to 4 (bloom). `NUMBER` at the top is her hull number.
- **Turrets from inside** (`src/carrier/turret-cab.mjs`, `seats/gun.mjs`): `man(t)` plays a climb up the trunk into a
  cab built in code and sized by the mount's world scale (cramped under 0.25, a full armoured cab at 1); it trains
  with the gunhouse, its hoist and breech follow the guns, and `guns.gunner` feeds the sight (`turrets.mjs` `hud()`).
  E leaves by `startExit()` (0.8 s, wall clock); `leave()` is the immediate one for scripts. Zoomed, the cab is hidden
  and the view masked to the eyepiece.
  The cab is an armoured gun house: the breech of each gun (the barrel through a rubber gaiter on its bolted flange,
  the cradle's lightened cheeks, recoil cylinders, a recoiling ring and a block that drops while the gun is back, the
  tray with rollers and the round on it), the hoist casing with its grille and a drum of ready rounds, the taped guard
  rail, the ready racks (turned rounds in clamps and a strap), an extinguisher, the gunlayer's couch (moulded shell,
  channel-stitched cushions and bolsters, a four-point harness, the pedestal in its gaiter) with its elevating and
  training hand wheels (they turn as the gun lays), the console (the GUNLAYER glass outboard, toggles, FIRE under a
  flip cover), the sight head with eyepieces in rubber cups, the combiner glass's frame and the spade grips on the yoke
  (`grips`: each one's point and axis in the yoke, for your hands, arms.mjs, unchanged), plate with rounded edges,
  quilted spall liner on studs between the stiffeners, moulded bolted window frames with glass set back, T-section
  roof beams, three-cable looms in P-clips, a caged dome lamp, hooded red floods, and stencils on an atlas.
  No raw boxes: `rboxGeo` (every edge rounded, exact normals), `latheGeo`, `sweepGeo` (a section along a curve; `nrm`
  holds a strap flat), `loftGeo` (superellipse rings: cushions; one measure round every ring so stitching runs
  straight, `t0` puts the uv seam on the hidden side), `plateGeo`/`ringGeo` (bevelled extrusions with holes).
  Surfaces: one canvas atlas made once in code (`R` stencils; `T` tiles: plate, paint, liner, pad, tread, metal, cast,
  knurl, braid, web, grille, hazard, rubber, each a height turned into a normal map). A part's Lambert source material
  names its tile, `tm` (metres a tile), `spec`, `shine`, `depth`, or `glow` for a lens; `relight` gives each vertex
  its tile uv (box-projected, or along a lathe/sweep/loft), `cell` and `sh`. Its light is still baked: vertex colours
  (ambient, the daylight through the vision blocks, the dome lamp, the floods, the displays' glow) on one unlit
  material, so it reads in any interior light and adds no lamp; `shade()` adds a few lines to that MeshBasicMaterial
  (onBeforeCompile): the tile repeated, the normal map's relief and highlights against the same four lamps per pixel
  (tangents from screen derivatives), the lamps' places set each frame (`shadeFrame`). The glass displays (breech
  display, GUNLAYER: the mount from above with its cutout, train and elevation; the repeater) are regions (`GL`) of
  one canvas per cab, redrawn every 0.15 s only while seated. `merge()` (not decor.mjs `bake`, which drops colour and
  the detail attributes) makes it about 25 to 35 meshes, the moving parts (`live()`) apart. Sizes go by `D` and `sc`
  from the mount's scale, so the cutter's 0.15 mount gets a cramped cab and the carrier's a roomy one. Looks only: no
  `Math.random`, no colliders or uses, so the scripted checks keep their hashes.
  The hatch: the climb comes up an open-topped trunk under a lid in the cab's deck (`lidK(p)`): the lid drops and
  slides under the deck plate before your head reaches it and shuts behind you as you sit (`setLid`); on the way out
  it opens first. While your eye is in the trunk (`setTrunk`) its walls are drawn last and over everything
  (transparent materials, depth test off, renderOrder 1000), and the gunhouse's meshes and whatever of the ship the
  trunk runs down through (`inTheWay()`: on the cutter her hull and fittings) are hidden, so the camera never shows
  closed geometry from inside. `pose(p)` runs every frame, seated too.
- **A raid seen coming** (design/COMMAND.md phase 1; `weapons.raider.approach` in the layout, `src/carrier/contacts.mjs`):
  on the carrier's page a raid (`integrity.attack(from)`, `guns.raid`) starts 150 to 280 km out (`raid.mjs` `farOff`:
  on the line to its first pass point, a little off that bearing, closing at `v0`), hidden but for its drive, a point
  of light (`plumeFrame`, `plumePoint`: brightest braking, when its plume points at her; nothing while it coasts). It
  flies a real plan (`approachFrame`, phases `burn`, `coast`, `flip`, `brake`, `over`): the drive pushes only along the
  nose, which turns at `turn`; it flips when its stopping distance reaches the range, a raider dealt a `late` factor
  flips late and overshoots (`raider-overshoot`, `over`: brakes hard; inside `rejoin` of the point it starts its passes
  from there, else plans again). Arrived at the point at the passes' speed (`raider-arrived`), the old passes take over
  (`passFrame`, unchanged). `approachEta(R, range)` is the CIC's reckoning (on time: it cannot know it will flip late).
  The bandits ride clamps on its flanks (`weapons.bandit.clamps`, bandits.mjs `clampOn`, `ride`) and cast off at the
  handover, at `castOff` m from her, or when your fighter comes within `engage` (`bandits-launch`). `Contacts`
  (`G.contacts`, `__carrier.contacts`) keeps the track: bearing (from the bow round to starboard, in her frame),
  elevation, range, closing, what it is doing, the time to weapons range (`K.weapons`); UNK DRIVE until `classify` m
  or `classifyT` s of track, then RAIDER; the CIC's calls (`contact-new`, `-classified`, `-turnover`, `-closing` at
  each of `calls` s, `-overshoot`, `-weapons`, all `who: ship`, subtitles only); the card `#c-contact` (top centre).
  **Y** is general quarters on your order (`integrity.quarters()`); with nobody having called it the captain does at
  `gq` s out (the far raid no longer calls it at once, `attack()`'s far branch, `ship.inbound`). **,** and **.** step
  time compression (`WARP.levels`, ×1 to ×20) while nothing is within `WARP.clear` s of weapons range: `main.mjs`
  `frame()` runs `tick` in up to `WARP.steps` steps of at most `WARP.step` s (`contacts.steps(real)`), drawing only the
  last, and drops back to ×1 by itself (`hold()` says why). The nav plot (sets/flight-deck.mjs, out to 300 km), the
  helm's sight (helmsight.mjs: the track's lines and an edge arrow) and the CIC's plot table (sets/cic.mjs `livePlot`,
  a canvas redrawn four times a second while you are in the CIC) show the track. Nothing in it is random but the
  raid's own dice at `farOff`. **`?near=1`** starts a raid as before (at its first pass point, GQ at once): every
  scripted check but `approach` runs with it. Not yet: a raider that brakes to match a carrier under way, the CIC's own voice recorded.
- **Fire control** (`src/carrier/firecontrol.mjs`, `guns.fireControl`, also `C.fireControl`): the weapons state (HOLD,
  TIGHT, FREE) and the designated target. By default it follows the raid (hold until a contact is identified and in
  range, tight on the raider, free while torpedoes or bandits are up). `order(state, { by, target })`,
  `designate(ref, …)` and `auto()` are how a captain or a mission drives it; it says `weapons-state` and `designate`
  on the bus. The turret crews obey it only once something has given an order (`ordered`), so the default raid fights
  as it did. Your own rounds against orders count (`violations`, `roundsOff`) and draw the `check-fire` call. Numbers:
  `FIRE_CONTROL` in the module, or a layout's `weapons.fireControl`.
- **Jets and muzzle blasts** (`src/carrier/puff.mjs`, `__carrier.puffs`): one instanced, shader-run particle system, no
  library. `jet(key, p, dir, k, dt, s)` every frame per nozzle, `muzzle(p, d, size, opts)` per shot; in `tick` all the
  jets, then `puffs.frame(dt)`, the guns, then `puffs.flush()` before the draw. Tune `JET` and `MUZZLE` at the top of
  the module and `NOZZLE` in `newton.mjs`; per-gun sizes are at the call sites. It uses its own random numbers, never
  the seeded ones.
- **Getting about weightless**: door handles are on the jambs, in the doorway, as free bars (`weightless.mjs`
  `dressHolds`); coming off a fixed-hull ladder you swing to its side nearest the way out and face it (`seats/walk.mjs`
  `wayOut`); `walk.startLine(to, yaw)` is a drawn haul along a guide line, used by `berths.mjs` between the gangway
  and each berth's platform. Kit racks in a room too small for them beside its door go on the wall facing it
  (`damage.mjs` `rack`).
- **Doorways weightless** (`weightless.mjs`): a door is a line you go through, not two jambs to bounce between.
  `doorsOn(deck)` is each doorway with its axis (`ax`), the middle of its wall gap (`p`), its middle across (`c`) and
  half width (`hw`); `doorAhead(eye, dir)` the door a way leads into; a push off (a hold, a wall, a jamb) whose way is
  within `HOLD.aim` of a door's line goes straight through its middle under the lintel (`aimDoor`); drifting at a door
  on a near miss (where the drift meets its wall within `hw + 0.45`) eases you onto its middle (`funnel`, `HOLD.funnel`);
  and in a doorway and 0.6 m either side your body's radius is `HOLD.doorR` (0.22, else 0.38), since the cutter's
  doors are 1.2 m. Your eye keeps `HOLD.floor` (0.95 m) off the deck and `HOLD.head` (0.45 m) off the deckhead, holding
  a deck handle too, so you crawl along the deck rather than scrape it.
- **The way to your order** (`src/carrier/guide.mjs`, `__carrier.guide`, `?guide=0` off): a gold diamond at the next
  door, ladder, spine hatch or drum lift on the way to the career's `target()`, and at the place itself in its room
  (gone within `GUIDE.near`); off screen, an arrow at the screen's edge with what it is and how far. The fixed hull's
  walk is `wayfinding.mjs` `toward(C, portals, roomId)` (the floor lines' own costs, factored out of `plan`); in a drum
  it goes round the ring corridor, out through a room's doorway, to the nearest spoke's ladder or lift. A target may
  carry `label`; the `suit` step points at the SUIT AIR locker itself (`kitIn(C, kit, room)`).
- **Ladder uses** sit at the hatch they go through (up: by the deckhead, down: by the deck), labelled ▲ or ▼, so where
  ladders stand side by side looking up or down picks one. An up ladder has no hazard plate at its foot when a ladder
  down has its hatch within 2.4 m (the plate lay over that hatch). The carrier's forward trunk (deck 4) has its three
  apart: up at `hz0 + 0.9`, the two down side by side at `hz0 + 2`, x ±0.76 (`tools/carrier-v2.mjs`).
- **Door signs** (`layout.mjs`, `drawBlade`): a door in a passage's side wall gets a blade, a block standing out
  square from the wall over its head on an arm (`BLADE_GAP`, 0.3 m, clear of the wall's panels), the room's name on
  both faces (a ladder room's decks on a second line), so it reads as you come along looking ahead. A door you face as
  you come to it (a passage's end wall, or from a room: the cutter's flight deck) gets the sign flat over it.
- **Brace straps are parked**: `BRACE_STRAPS` in `weightless.mjs` (false). True puts them back with their uses and
  colliders; the `brace` check needs them.
- **A berthed ship is always on her cradle on her host's page** (`berths.mjs` `build`): nothing but you flies her, and
  you are on this page, so a voyage still saying she is `out` (a page shut in flight, or a page opened by hand) is put
  right there. A fresh career (`beginVoyage(true)`) also sets `aboard` to where it starts and clears every `out`. (Both
  cutters were missing from the hangar after a play that left the voyage saying you were aboard one, out.)
- **Keys**: a key handled through `input.onAction` must be in `ACTIONS` in `src/input.mjs`, or it never arrives.
- **Flying her home** (`src/carrier/recovery.mjs`, `berth.lane`, `helmSight.dock`): a lane in the host's frame, straight
  out along her beam through the berth: gates in the shape of the carried ship's side profile from a holding point
  260 m out to the hand-over point, each asking a closing speed (`wantAt`: 6 m/s out there, 0.5 at the last). Out and
  in its catchment, **L** requests recovery (door up, lane lit); **L** again, or from outside it, is `berth.takeIn()`,
  flight control's tug bringing her in (tow.mjs). Through the last gate inside `LANE.catch` (speed, offset, alignment, drift) the cradle
  takes her (`Berth.capture`, phase `capture`) with a grade kept in `berth.lastRecovery`; outside it is a wave-off and
  she backs out past `LANE.arm`. `Recovery.draw` is the docking display at the helm. **K** is docking mode
  (`Helm.dockMode`, `newton.mjs`: taps set small velocities against `helm.ref`, jets only, `Thrusters.allocate(u,
  jets)`), **H** holds the berth's heading. Easier or harder is `LANE.catch`, `LANE.tol`, `LANE.want`. The fighter's
  lane (`approach.mjs`) shares only `COLOR`, `laneMat()` and `lightLane()`.
- **Solid to each other** (`src/carrier/collide.mjs`): `Solids` (what is solid about one built ship: outside meshes by
  BVH, the hangar as a hollow box with door openings, cradles, parked fighters, and `addShip()` for a ship on a
  cradle), `Collider` (the shared sweep and impulse), `Collisions` (the fighter against her own ship, as before) and
  `ShipCollisions` (the ship you fly against her host, `__carrier.bump`). Her own shape is `shipBalls(L)`: about a
  hundred balls from her hull sections, envelope, mounts and radiators. Contacts give a linear and angular impulse;
  the host does not move (`pushBack` is the hook). By felt speed (`SHIP_COLLIDE`, or a layout's `collide`): a clang
  under 4 m/s, a dent to 8, a compartment holed through her own `Integrity.arrive` above that, a wreck at 30 or with
  her hull under 0.3. A wreck whites out and takes you to the carrier's sick bay (`?at=sickbay&wreck=<berth>&speed=`),
  the voyage noting her `rebuilt`. Nothing runs while `berth.carried`. `src/carrier/berthed.mjs` builds the other
  berths' ships on a host seen from the cutter's page. Bus: `ship-contact`, `ship-wrecked`; call `collision`.
- **The crossing**: `goAboard(id, params, { line, secs })` puts up the airlock's card (`#c-lock` in `carrier.html`)
  while the lock cycles and loads the other ship's page, which keeps it up until she is built (`arrived()`).
- **The career is the player's** (`content/careers/service.json`, the default on either ship's page; `career.mjs`
  `loadCareer`): each step names its `ship`, and a step for the other ship shows on the duty card as where to go and
  completes nothing here. `?career=ship` runs the ship's own `career.json` instead (the carrier's old first week,
  under its own save key: the `career` and `cutter` checks use it), `?career=<id>` another file in `content/careers/`.
  The save is `voyage.career` (step, rank, quals, per-ship unlocks such as `cutter:helm`, flags, the book, the clock);
  `voyage.roam` marks free roam so a crossing stays free roam. Ranks (`ranks`) are titles; qualifications (`quals`:
  `dc`, `turret`, `sensors`, `helm`) open seats through `unlocks`. People carry a `ship`; one with no `room` stands at
  the layout station that names them (`stations[].person`; `crew.mjs` `boardCrew` then leaves that station to them).
  Step kinds added for a carried ship: `pilot` (the crew pilot flies `plan`; done on `pilot-done` or when leg `until`
  begins; with no pilot the order becomes yours), `obey` (the sled under weapons hold, then tight: a round against
  orders goes in the book and restarts the step), and `launch`, `transit` (with `at`, a point in the host's frame) and
  `land` (a capture you flew, graded `grade` or better). `run` restarts a tagged run of steps from its first on
  resume; `skipTo` moves the carrier's clock. To add an order: the step in `service.json` with its `ship`; a new kind
  is a `case` in `check()`, a place in `target()`, an entry in `STEPS_SERVICE` in `tools/check.mjs`, and a case in the
  `service` script. All its text is a working draft for the story pass (plain, glossary wording). The cutter's crew
  are `content/people/cutter-cdr.json`, `cutter-gunner.json`, `cutter-eng.json` (placeholder names) and her speakers
  `ships/cutter/voices.json` (hand-kept beside the generated files); nothing of theirs is recorded yet.
- **The crew's pilot** (`src/carrier/pilot.mjs`, `G.pilot`, `__carrier.pilot`, on a carried ship's page): flies the real
  helm (`Helm.frame` takes `f.u`, six commands, and `f.jets`), so the jets and drive that fire are hers.
  `pilot.fly(plan, { who, skill })` with legs `launch`, `goto` (`at` in the host's frame, `speed`, `stop`), `hold`,
  `turn`, `recover`; `busy`, `hasHelm`, `abort()`, `log`. Long legs are turn, burn, coast, flip, brake; short ones
  jets only; routes keep `margin` clear of keep-out boxes made from the host's hull sections (`keepOut`, `route`).
  Recovery flies the lane by the player's rules, backs out of a wave-off and after two hands her to flight control.
  `skill` (0..1, or 1..10; `?skill=`) changes its inputs, never the physics. Bus: `pilot-leg`, `pilot-done`, and
  `berth-phase` from every `Berth.set`. **J** at the helm has the commander fly a circuit; J again gives her back.
  It assumes a host that holds still, avoids no other ship, and has no combat flying. Options for the carrier's
  helmsman (`main.mjs` `crewPilot`, the space map): `calls: false` (none of the cutter commander's calls), `minMain`
  (the weakest drive she still burns on, 1 m/s² by default) and `replan` (on the jets far from the point, plan the
  stretch again); the defaults leave the cutter's pilot as it was.
- **A small ship's crew at work** (made in `main.mjs` when she has no fighters): `pilot` on any such ship (with no
  host it flies in the world, `worldFrame()`), `mend` (`src/carrier/mend.mjs`, when the layout has `integrity.mend`)
  and `orders` (`src/carrier/crew-orders.mjs`). The crew are the stations naming a `person` and a `post`; their jobs
  `helm`, `gun`, `repair`, `standby`, given with **O** (the card `#c-orders`; the line `#c-crew`). The hand on the
  helm flies `orders.helmOrder` while you are not at the helm and her berth is not carrying her: `fight` / `evade`
  are the pilot's `fight` leg (`fightAim`: the contact `el` above her deck on the shorter beam; `evade` slides her
  across its line), `hold`, `home` (`recover`), `auto` (fight a live raider, else nothing). `orders.frame` runs just
  before `pilot.frame` in `tick`; a plan it did not start is never touched. Nobody on the gun sets the turret's
  `unmanned` (no crew laying). `mend.jobs()` is the work, most urgent first (the damage control job, then each
  compartment under `works` for its system in `order`, then the rest to whole); hands go to it after `travel` and put
  back `rate` a second; `dc.help()` is a hand working a damage control job. A raider whose `weapons.raider.fixed` is
  set lays its passes in the attitude she had when it came (`raid.mjs` `wpWorld`). The helm's outside view
  (`seats/helm.mjs` `CHASE`, `orbit`): the right mouse button turns it (`Input` gives `odx`, `ody`, `owheel`); V
  again keeps the target (targeting.mjs) or the contact in view.
- **Her upkeep** (`src/carrier/upkeep.mjs`): `Upkeep` keeps a carried ship's state in the voyage
  (`ships[berthKey].hurt`: `{ nodes: { compartment: health }, prop, stock: [per turret], scars: [compartment…] }`,
  `setHurt`; `setShip` keeps it). Aboard her (`G.upkeep`, made with her berth, `live: { ship, plant, guns }`) it is
  put on her at load and saved every `UPKEEP.save` seconds and on `pagehide`; from the carrier (`berths.mjs`, one per
  berthed ship) the record is her state. `frame(dt, { working, you })`: the hangar crew on `hurt()[0]` (working first
  in `integrity.mend` `order`/`works`, then whole), refuelling and rearming, at `UPKEEP` rates. `held()` is why she
  may not launch (reactor, power or drive under `works`, tanks under `UPKEEP.low`): `Berth` takes it as its `held`
  hook (L refused) and `pilot.mjs` fails a `launch` leg on it. `UpkeepLook` (carrier side) puts a scorch on her skin
  over each scar (raycast from her nearest side onto her drawn hull), a plate once it works, weld sparks on the job,
  and a canvas board on her platform; `Berths.frame` runs them and the use at the board (hold E with the tool kit:
  `UPKEEP.you` more). `hurtOf` turns a `rebuilt` wreck into a record at `UPKEEP.wreck`. The pilot's `hold` leg takes
  `until: "told"` (ends on `pilot.release()`, or a new plan); `Berth` takes a `crew` hook and marks `lastRecovery.crew` with who
  flew it.
- **Not built yet**: the hangar crew drawn at work on her; the host under
  way and taking a push; the drums as solids; the cradle's arms drawn; a side-looking docking camera; recorded
  voices for her crew; the player giving fire-control orders (`firecontrol` is an unlock with nothing behind it).

- **The carrier's berths** (`berths` in her layout, written by `tools/carrier-v2.mjs` from the cutter's own folder and
  checked by `tools/check.mjs`: 3 m clear all round, a 44 × 11 m door): `{ id, ship, side, door, at, yaw, out, port,
  sill, skin, box, clear }`. `at` is where the carried ship's layout origin sits, `port` her docking port's door
  centre, `box` her envelope, all in the carrier's frame. `src/carrier/berths.mjs` builds each berthed ship on her
  cradle (no systems, decks hidden, solid to you by her envelope) and puts **E, "Go aboard the cutter"**, at her port;
  `carrier.html?at=berth:<id>` is how you arrive from her, suited, on her platform. `sets/hangar.mjs` has the cradles
  (`cradle()`, `cradleBox()`), the ramps and platforms (`berthSpurs()`) and the rescue craft's stands (rescue-craft.mjs
  `parkCraft`); a cradle is solid to a flown fighter
  (`collide.mjs`), a berthed cutter is not yet.

**The scripted checks' baselines** (seed 7, 26 November 2026, the 373 m carrier of design/COMMAND.md phase 5, measured
once with the browser pane hidden): approach 4bbe41b7, raid a91f7e1c, hull 770c538e, helm 424c2356, landing 0b6fbf81,
repair 03c85f6d, collide 34e43b37, bandits 03ac3053 (28 November 2026, three times the jet gas: see below; was 0974511c. Before that, 28 November 2026: the stern turret rests aft and has training stops, so it no longer swings through the tower; was f8e88841, which taking its `rest` and `stops` out still gives. Before that, 27 November 2026, the open sleeve: the bandits' runs and rounds meet the hull's new shape, gaps and all; was 490bede8; checked against the old hull.glb, which still gives 490bede8), missiles b8ce9ae4, dogfight ef9065d1, walk 5d7c4eee, float 69ebef46, brace: still
fails while the straps are parked, career 2465782d (28 November 2026, the jet gas: see below; was e909eb69 on `threadspace/playable` at 301e049, measured the same night, not the 74ca183d written here before. Before that, 28 November 2026: first run since the stern turret's `rest` and `stops`, and the same with this round's wall change taken out, so most likely the turret, which moved the raid it plays; not isolated further; was daf1506c), service 25acdda0, cutter 0a74c059 (28 November 2026: the hatch up into her dorsal turret moved off the crew space's doorway, so
her turret climb starts from the other side of the passage; was b0943d0b; berth, recover, bump, pilot and eva kept
theirs), berth b9ac3154, recover 704b044e, bump 7f1dd8cc (28 November 2026, the Skua: Gold's pads 3 to 5 hold Skuas, whose longer bodies and own balls are solid in the hangar her scrapes are played in; with those pads set back to fighters it gives 82dbe9cd again. Before that, 27 November 2026, the open sleeve: the cutter's scrapes meet the hull's new shape; was 77d8b58e, which the old hull.glb still gives), pilot 2ad28144. The Kiln Compact (28 November 2026, design/HOT-WORK.md) left every hash as it was; its run found the `pilot` script racing the page (it read `__carrier.bump` before the other berths' ships were built, which a slow hidden pane loses), so it now waits for `bump` too, which cannot change what it measures. The stern turret's `rest` and `stops` (28 November 2026) moved raid (was d5b8c156), helm (was a74f02f0), bandits and missiles (was a12d25c3); each goes back to its old hash with them taken out; approach, walk, float and cutter kept theirs. The Skua (28 November 2026, design/PLAYABLE.md "The Skua") moved only bump (above) and left every other hash as it was: approach, raid, hull, helm, landing, repair, collide, bandits, missiles, walk, float, career, service, cutter, berth, recover, eva, board and pilot (run by hand on its page once `__carrier.bump` was set: from `runAll` it loses the race to it). collide gave f6f02615 twice, each time straight after a long run in the hidden pane, and dc6e8043 three times when run alone, so it seems to depend on load. **Gas for a whole fight** (28 November 2026, design/PLAYABLE.md: the fighter 14.4 t with 3.6 t of jet gas, a new inertia, the crossfeed and bingo) moved every page that flies a fighter, yours or the raid's bandits (they fly the same layout): approach (was eb5d359c), raid (was 7d6a3f56), helm (was f8f9648d), landing (was 230b97fd), repair (was 328214f7), collide (was dc6e8043), bandits (was 0974511c), missiles (was f1a55d3f) and career; hull, walk, float, service, cutter, berth, recover, bump, pilot, eva and board kept theirs (the tankers on the map run only on an order). It added `dogfight` (her nose thrown about alone until both tanks are dry: bingo at 6.2 minutes, crossfeed at 9.6, helpless at 11.5; the same script on the 1.2 t fighter: bingo at 2.3, helpless at 3.3). Flying the frigates' fighters yourself (28 November 2026: `fighter.rider`, the hatch) left approach, raid, helm, landing, repair, collide, bandits, missiles, walk, float, service and cutter as they were. Why they all moved: she is 59 m longer and
her origin is her middle, so every place in her frame forward of the hangar is 29.5 m further forward and everything
aft 29.5 m further aft (where you start, the rooms, the doors, the spots); her mass, centre of mass and thrust are
new (so every burn, turn and hit plays out differently); the hangar has twelve pads and four berths behind longer
doors (so the voyage's berths, the launch and the lanes are new); the turrets and the railgun's muzzle moved; and the
drums gained rooms. The 3D map (PLAYABLE.md step 3: the scene drawn from the map's camera, the overlay, the move disc's height, the cheap ships routed round her hull) and the orders pane, the cutter's speed near the carrier and the map's orders carried across to her page (PLAYABLE.md, 27 November 2026) left approach, raid, hull, collide, bandits, pilot, recover, berth, eva and board as they were: no scripted page gives a fleet order or crosses with `?order=`, and the pilot's new turn-over only starts a stretch already closing too fast to stop. The merge of the phases 1 to 4 branches, before her growth, left every hash below as it was.
The career's "21 land: … refused" and the service's "L as a passenger: … refused" are scripted, not failures.
Space walks (design/COMMAND.md phase 8, 27 November 2026) left every hash above as it was and added eva 73c88da3
(the berth's page: out the lock on the lanyard, the core taken and stowed, back in; then a hand sent out with 9, and the
line held at 15 m). Boarding and prizes (design/COMMAND.md phase 9, 27 November 2026) left every hash above as it
was (brace still fails on its parked straps) and added board d0370b47 (the raider's page, docked to the cutter: the
party left to fight her crew by themselves, taken in 37 s with one boarder down, then into one still up, E held at
her helm, and claimed). Nothing of it runs on the other pages: no prize is in their voyage, and `?board=` is only on
hers. The fight is repeatable only because boarding.mjs deals its bodies seeded dice, sorts her crew by station and
restarts their poses and clips when it starts (they load in any order). One trap found on the way: the page's `Math.random` is seeded for these runs, and the career's
seed (`you.seed`) is drawn from it, so any new draw before the career starts moves `service` (it did, to d1a95e92,
when the puffer's hiss took its loop offset from `Math.random`). New sound layers roll ambience.mjs's own dice (`D`).
The hashes before her growth, kept as the record of what changed them:

**The 314 m carrier's baselines** (seed 7, 22 November 2026; since 26 November 2026 every page but `approach`'s is opened with `&near=1`, the raid starting at its first pass point as it always did): approach 64d273df (26 November 2026, new: a raid seen coming, from 205 km, classified at 41 s, general quarters at 100 s, in weapons range at 158 s, at its first pass point at 174 s), raid 68f11b3f (22 November 2026, the weightless floor padding moves where you float on the bridge; was ad2a8406), hull 20ef1760, helm
4b766a23, landing 53faa5da, repair 5b8b23e6, collide 028d255d, bandits 6de728ae, missiles 39d01e76, walk f3e01b2b (22 November 2026, the ladders and doorways; was 0bc2cf45; measured once, with the browser pane hidden),
float a6ba3b3a (22 November 2026, the padding and the doorway funnel; was 2eb50df7), brace: fails while the straps are parked (`BRACE_STRAPS`; was b68467c9), career d747c09c (unchanged by the trades: the damage control trade is the old watch-bill line), cutter b0943d0b (22 November 2026, her flares; was 9756121a), berth 81c97485, recover ccc1c700 (22 November 2026, flight control's tug brings her in; were 52032305, 306d2c1c), bump 5be73cad, pilot 89570b6f (22 November 2026, its recovery marked `crew`; was 58d76b28), service 820011ab (25 November 2026, "Who you are": the new first order `stow`, so 22 steps; the card on a fresh career, which the script answers with the default trade; and the career's seed drawn from `Math.random` when you report aboard; was a140cbdf; measured once, with the browser pane hidden; 26 November 2026: its start page is now `?career=service`, as the game opens as the command and offers the career only when asked; the hash is unchanged) (three pages: carrier, cutter, carrier; `runAll` follows a scenario's `next` into a fresh page with the same voyage). Your own arms (25 November 2026) left every hash as it was: they only read. The rooms brought to life (25 November 2026) left every hash as it was: they draw no random numbers and add no colliders, and with `?crew=0` no keeper is drawn. The deeper surfaces (26 November 2026) left every hash as it was: decals and stencils are still meshes, with no colliders, holds, spots or uses, and no random numbers. The ship view and possession (26 November 2026) left every hash as it was: nobody is taken in a scripted run, and the roster only reads. The space map (26 November 2026) left every hash as it was (brace still fails on its parked straps): the fleet does nothing until an order is given, draws on its own seeded numbers, and the carrier's helmsman pilot is made only when the map first wants it; the pilot's new options are off by default. A crew that lives (26 November 2026, COMMAND.md phase 2: the crowd look, the hangar's crews, the passages' traffic, more drum hands) left every hash as it was: with `?crew=0` none of them is made, the officers who still come aboard draw their random numbers as before, and the new people draw on their own (`m.rand`). The crew as Sims (27 November 2026, COMMAND.md phase 6) left every hash as it was (brace still fails on its parked straps): the sim draws only its own dice (kept in its state), touches nothing aboard but its own uses (hidden until you are in a named person), and adds furniture and colliders only for a room you buy, which no scripted page does (each starts from a fresh voyage). Missions (27 November 2026, COMMAND.md phase 7) left every hash as it was (brace still fails on its parked straps): no mission runs on a `hold=1` page, and the training it feeds into the ship is read in steps of ten points, so a fresh crew's factors are exactly 1; the hurt a hit does is the sim's alone. The whole run takes about nine minutes. `runAll` starts every page from a fresh voyage (which berths are full is part of what is solid); `recover` flies the lane to a capture, a wave-off and flight control's recovery; `bump` plays scrapes, a holing, a swing, the bay door open and shut, and a wreck. A change that should not change how
a ship behaves must leave every one as it is. `cutter` plays her rooms, the helm, a burn and a half turn, the turret,
the cutaway and a raid; `berth` plays the launch from the carrier's hangar, a refusal when too fast, and the recovery.
Run `walk` with nothing else loading the machine (it waits in real time); `brace` is pinned in the spine 34.8 m aft of its forward end (it was z −50 on the 314 m ship). The
scripts find their places from the layout (`spots(c)`), so they follow the ship when she is regenerated.

**The carrier now** (26 November 2026, design/COMMAND.md phase 5; older paragraphs below may still give the 288 m or
314 m ship's numbers): 373 m, 381,706 t, centre of mass z −7.5, main drive 0.13 g (each engine 160 MN, was 140); hangar
38 × 23 × 180 m inside (z −66.5 to 113.5) with one bay door a side, 126 × 18 m (z −28.5 to 97.5); twelve fighters
(pads 0 to 5 port, 6 to 11 starboard, 6⅓ m apart, z −25.3 to 6.3) and four berths, two a side (`berth-port`,
`berth-starboard`, then `berth-port-aft`, `berth-starboard-aft` behind them). The tunnel deck over them has the five
boat rooms (`boat-crews`, `boat-stores`, `boat-ops`, `boat-gear`, `boat-shop`) and seven more (`pilots-ready-2`,
`boat-rest`, `repair-aft`, `fan-aft`, `aft-stores`, `heads-aft`, `gear-aft`). Two frigates' moorings lie abreast the drum
sleeve (`L.moorings`: `frigate-stbd`, the Heron's, an 80 m box at x 83 to 99, and `frigate-port`, the Shrike's, x −99
to −83, each with two tow points on the hull; the port plates are not in `hull.glb` yet). The fleet has four flights
of three by side (Red and Gold port, Blue and Green starboard), four cutters and the two frigates: the map's 1 to 9, 0
and −. **The frigates** (design/PLAYABLE.md, "The frigates"): `tools/heron.mjs` and `tools/shrike.mjs` (sharing
`tools/frigate-kit.mjs`) write `ships/heron/` and `ships/shrike/` (layout `class: 'frigate'`, `blurb` for the start
card; the Heron's `pods`, the Shrike's `collar` and `tow`); `src/carrier/fittings.mjs` (`C.fittings`) moves those
parts; `src/carrier/moorings.mjs` (`G.moorings`, `__carrier.moorings`) builds each at her mooring on the carrier's page
(her own seeded `Math.random` while it builds); `fleet.mjs` flies them (`kind: 'frigate'`: cast off, moor with the
pods stowed first, `crossToFrigate`); on her own page `?host=carrier&mooring=<id>[&out=…]` stands the carrier so she
lies at it (or where the map had her), her pilot flies in the carrier's frame, and E at her boarding port, moored, is
`?at=mooring:<id>` back. Her map is the host's: zooming out to it on her page (or a cutter's) goes back to the host's page with it open on her (main.mjs `toHostMap`, `?view=space&from=<unit>&out=&order=&back=`; fleet.mjs `arrive` puts her out there with her order, or the map's whole plan for her if her page left it alone; the rest of the fleet comes back as it was, from the voyage's `fleet` note, `save`/`load`, and flies on through the time you were away, `catchUp`). A prize's page does the same, to the carrier two hosts up, with the cutter docked to her (`prizeToMap`). Her hands are her posts (`crew-orders.mjs`: a frigate's stations need no `person`). On the Heron's page `src/carrier/pods.mjs` (`G.pods`, `__carrier.pods`) builds a room in each pod (`C.podRooms`, an `Interior` per pod whose matrix is copied from the pod every frame), and at each collar a **well** (`pods.well` in her layout, `tools/heron.mjs` `WELLS`): the spine passage opens through gaps (`gaps`, `ceilGaps` in layout.mjs) into a drum where the collar's race turns round you, with handholds and a lift hatch to each pod at k·π (`Pods.well`). A hatch that comes round in front of you, within reach (`Pods.inFront`, `JUMP`), is the hint "Jump in": E is `seats/walk.mjs` `leapIn` (`leap`, `leapFrame`: the camera to the hatch's mouth, then `pods.down`), and the lift back up drops you out of the hatch onto the catwalk (`leapOut`); you never turn with the race; `seats/walk.mjs` keeps `podNow` beside `drumNow` (`enterPod`), and a pod's room is not in `C.rooms`. Each frigate carries a fighter under her belly (her layout's `rider`; `src/carrier/rider.mjs` `buildRider`, on the carrier's page for each moored frigate and on her own as `G.rider`), flown from the map as a flight of one (`fleet.mjs` `makeRider`: `rider: true`, its `mother` the frigate's group, which `carries` it; units `rider-heron`, `rider-shrike`, on the frigate's key pressed twice); her pilot is the frigate's "Fighter pilot" post (design/PLAYABLE.md, "The frigates' fighters"). The real fighter flies her too: `fighter.board(-1, rider)` with `fleet.riderOf(c)` (her bay, her home in the frigate's frame, `vel()` the frigate's velocity, `ok()`/`why()`), set as `fighter.rider`; then the launch is the drop (`RIDE` in fighter.mjs), `canLand` and `gateWorld` are the frigate's, `land()` is `landRider`, and main.mjs keeps the approach lane and `capture` off. Her pilot is on the roster (`pilot:rider-heron`); `?at=rider:<mooring id>` seats you in her (the frigate's floor hatch, `rider.hatch`, main.mjs), and E in her bay is `fleet.climbUp` (across to the frigate as her pilot). The drums are the same two rings; the bigger crew's rooms went
into spares, and every named room kept its place (`PLAN_BASE` in tools/carrier-v2.mjs). Her origin is her middle, so
lengthening her moved every z: everything forward of the hangar by −29.5 m, everything aft by +29.5 m.
`cutaway.mjs` and `seats/helm.mjs` scale camera distances by `L.length / 288`: 288 is the reference size, not her
length.

## The carrier prototype (`carrier.html`)

This page is separate from the main game: it imports `interiors.mjs`, `ships.mjs`, `walk.mjs`, `space.mjs`,
`lights.mjs` and `input.mjs`, but `game.mjs` knows nothing about it. One folder is the ship:
**`ships/carrier/`**. Her layout is split into files there (`index.json` names them and which entries each holds) and
joined at load into one object, `L`, in metres, in the ship's frame (x starboard, y up, -z the bow, the same as every
other ship here). The game (`src/core/ship.mjs` `loadLayout`), the node tools and the Blender scripts (`shipkit.py`
`load_layout`) all join it the same way. Beside the layout are the ship's career, routine and cast.

| file | what it is |
|---|---|
| `ships/carrier/index.json` | The ship's files: `layout` maps each layout file to the entries it holds (`ship`: name, mass, sections, hull, helm, spawn, thrusters; `decks`: decks, compartments, doors, ladders; `drum`; `mounts`; `fighter`: the pads and how one flies; `stations`: the crew posts and floor lines; `damage`; `weapons`; `integrity`; `plant`). `tools/carrier-v2.mjs` writes those files (`splitLayout`); never edit them by hand. A new top-level entry goes in this map, or the generator says no file takes it. |
| `src/core/ship.mjs` | `loadLayout(dir, read)` joins a ship's layout from its folder (throws if an entry is in two files); `splitLayout(L, index)` cuts one into its files; `fetchJson` reads in the browser. |
| `src/carrier/main.mjs` | Entry point: makes everything, wires it, and runs the frame (`tick`; the carrier's parts step after the plant, her repairs after the fighters'). The layout's `hooks` (what a use asks for: a ladder, the helm, the bay switch, a fighter, a kit, the drums), `setMode` and `fadeThen`, the keys (`input.onAction` hands them to the seat you are in), what is drawn from where (`seesOut()`, the decks, `C.exterior`, the drums: see "Frame rate"), the shake of a hit, the sound, the routine and the career's frame, `?at=` (`fighter` starts you in one, `gun` / `gun-ventral` in a turret) / `?view=` / `?hull=code` / `?crew=0` / `?dc=0` (no raids) / `?voice=0` / `?seed=N&hold=1` (tools/carrier-check.mjs) / `?career=` (the start screen offers the deck hand's career only with it) / `?possess=<key>` (come across into someone: possess.mjs), the start screen ("Take command": `G.command`, the ship view, nobody taken yet), Tab and Backspace (the ship view, the person you are in, the last person), `cross(entry)` (to someone aboard another ship), and the debug handle `__carrier`: `ABOARD`, `ambience`, `go(roomId)`, `place(deck, x, z, yaw, seg)`, `drum()`, `tick(n)`, `info()`, `bayNow()`, `fighter`, `dc`, `ship`, `guns`, `plant`, `helmSight`, `G`, `seats`, `drive`, `doors`, `repairs`, `parts`, `hullRepair`. `G` is the game in hand, which the seats read. **The order of the steps in `tick` is checked**: change it and the scripted play-throughs' numbers change. |
| `src/core/events.mjs` | `Bus`, the ship's event bus (`C.bus`): a system says what happened (`job`, `job-end`, `raid`, `condition`, `hit`, `breach`, `fire`, `fighter-down`, `fighter-wrecked`, `fighter-wreck-over`, `fighter-contact`, `launch`, `landed`, `talk`; the file lists who says each and what it carries) and whoever cares listens, in the order they started listening. Requests that want an answer stay hooks. Add an event's name to the list when you add one. |
| `src/carrier/seats/walk.mjs` | `WalkSeat`: you on your feet or floating. Where you are (`deckNow`, `drumNow`, `ride`, `hubNow`, `swing`, `climb`, `catwalk`), `goDeck`, the drums (`enterDrum`, `drumStep`, the lifts `startRide` / `rideFrame`), the hub rings (`enterHub`, `startSwing` / `swingFrame`: catching one from the spine's hatch, pushing off it into the spine), the ladders, climbed with the camera rather than faded (`startClimb` for the fixed hull, `startDrumClimb` between a drum's decks, `startRungs` for the hangar catwalk; `ladderTrunk()` draws the trunk), `move(f, dt)` early in the frame, `feel(push, dt)` (the drive's push carries you aft, `walker.shove`; round a drum the Coriolis nudge, `walker.heavy`: spinward heavier), and `frame(dt, drive)`: the camera and the line that says where you are (in a drum down leans aft by atan(a / spin g), about 8° at full drive, more in a lift near the hub; in the weightless fixed hull you brace a few degrees; v1 keeps its tilt by atan(a / g) everywhere). |
| `src/carrier/seats/helm.mjs`, `fighter.mjs`, `gun.mjs`, `cutaway.mjs` | The other four seats, each with `key(code)` and `frame(dt)`. Helm: `leave()`, `fire(f)` (a click: the broadside that bears; on v1 the railgun), Q the broadside railgun on the side facing the raider, G radiators, N nav plot, V `outlook` (bridge or chase), the lurch back into the seat as she lights. Fighter: `board(i)` (her own damage attached), `leave()` (out to her grab frame), the launch prompt refused with the reason while she is under repair, 1 / 2 the tanker or the tug (`G.rescue`; the prompt offers them when either tank is under 20%), her instruments and screen markers (`instruments`, the old `fighterHud`, and the rescue craft's marker). Gun: `man(t)`, `leave()`, Z zoom. Cutaway: 1–9 a level, M the whole ship. |
| `src/carrier/weightless.mjs` | Living weightless (ROADMAP phase 4). `dressHolds(C, I, c, open)` (layout.mjs `buildDeck`, for each `float` room, after its furniture): rails along every wall at one height (1.1 m), short lengths (at most 1.5 m) about every 3.2 m rather than a continuous run, broken at doors, windows and furniture against the wall (`runs()` clamps each gap to the wall, so nothing runs past a room's end); upright handles either side of each door; short handles across the deck and the deckhead (a grid every 4.5 m in a room, 5 m in a passage, and none on the deck of a passage under 4.5 m wide), clear of furniture and ladder openings; a handle by each use in the room (not the refill points); and a foot rail wherever a piece of furniture asks for one (`userData.foot`: every `desk()`, a mess table without stools, a workshop bench, the CIC's plot table, a briefing room's stand bars), which your feet can take as well as your hands (`find(..., body)`: standing in one, you stay upright over it). Low on every wall, where nothing stands in front of it, a dim lit strip: lamps all round. `net(w, h)` (a cargo net, one shared alpha-tested material) and `strap(w)` are for dressing. Each is a hold in `I.holds` (`a`→`b` in the deck's frame, `n` its surface's normal, `kind`). `Floater` (`walker.floater`, made in `main.mjs`; `Walker.frame` hands it the frame while `float`): holding (`held`), you are still, whatever the drive does; A D S pull you hand over hand along it (`pull()`: `HOLD.pull`, `HOLD.gangway` on the gangway) and, at its end or where it runs across your way, reach for the next hold ahead (`reachFor()`: the nearest within reach that is ahead of you, preferring one that runs your way, after a `swap` beat). Holding, W pushes off where you look when you let it go (`HOLD.push`: a tap is a good push, held harder, full after `charge` s; Shift+W a big push, `hard`; clipped on, never more than `leash`: `charging()`, `pushOff()`), and A D S pull you along the hold (S back the way you came). A free-standing bar (`free`: the gangway's rails and grab frames, `hold(..., draw=false)`) lets you push off any way; a wall's hold never into the wall. Drifting, you keep your course until a wall stops you (what you had into it is gone, and you keep `scrape` of the rest, sliding along it) or you take a hold: nothing is taken for you: Space takes the one in reach (`find()`: the nearest within `reach`, favouring the one you look at; the point taken is where your look meets it), or one you look at up to `catch` off, which you reach for and pull yourself in to; with none, clipped on, it hauls you in on your lanyard (`haul`). By a wall, the deck, the deckhead or a piece of furniture (`touching()`, within `surface` of your eye) W pushes you off it as off a hold, no hold needed (holding W there, your hand slows you). The suit's puffer is off until you switch it on (P, `togglePuffer()`): for when you are stranded; on, WASD puff you gently and Space brakes. Off, in air, WASD swim, slowly (`swim`). Off a ladder into a float room (`arrive()`, from `seats/walk.mjs`) you turn round and take the nearest hold. The puffer's gas (`gas`, m/s of Δv, used only while it is on) tops up wherever there is weight (`idle()`) and at a refill point (`refillPoint()`: a panel with a cyan ring, a hose and a PUFFER GAS label, the use `refill`, in `I.refills`; `dressHolds` puts one beside a door in every float room, none within 9 m of another, and `sets/hangar.mjs` one by the airlock and one half way out each spur). Under 35% every ring pulses (`glow()`) and the HUD line says how far the nearest is. Out of gas, in air, you swim very slowly. A safety net in `move()`: a step that leaves every room, other than through a door's gap (`inDoor()`), is undone. You move in 3D: the walls meet you at your eye's height (`slide`), the deck and deckhead bound your eye, and you go through a door only below its lintel (`HOLD.door`). A soft glow (a fuzzy additive sprite, `softDot()`) marks the hold in reach a little ahead of you along your look, pulsing, and fades while you hold it, so it reads as a hint and not a thing. All the numbers are `HOLD`. In a room with safety wires (`I.tethers`, the airless hangar's gangway) you are clipped on: `tether()` keeps your eye within `HOLD.tether` of the nearest wire (going out against it, the lanyard takes your speed off it, with a little spring back, and never hurts) and draws the lanyard from your chest. `status()` and `prompt()` are the HUD's line and prompt. Brace for impact: `dressHolds` also puts a brace strap (`braceStrap()`: a padded back, a harness, an amber lamp) in a free stretch of wall at least 1.2 m long, about one every 9 m, never within 4 m of another, 2.2 m of another use or 3.2 m of a ladder's foot (so E at a ladder, a seat or a fighter's frame never finds a strap instead); each is solid (a collider from the wall 0.2 m out, 2 m high); each is a use (`id: 'brace'`) shown only at action stations, when the ship calls brace (`guns.brace`), or while you are in it (`offer()`), and is in `I.braces` (`eye`, where your eye is strapped in, and `n`). `strap(b)` straps you in facing out (held there, whatever the drive or a hit does) or lets you go. `jolt()` answers the bus's `jolt` (integrity.mjs `impact`): a kick of `weapons.brace.kick` m/s at a torpedo's hit (`shell`, `glance`), less with distance (`fade`); holding, you keep your hold below `grip` (`feet` in a foot rail) and lose it above; loose, the ship moves under you and you meet a wall. `injure(into)`: meeting a wall faster than `hurt` m/s adds `per` an injury each m/s over (a red edge, `#c-hurt`, and a line from damage control); a whole one blacks you out and the damage control party carries you to the sick bay (`ship.rescue(n, want)`). It heals at `heal` a minute, at `ward` a minute in the sick bay, and at once at a first aid box (`firstAid`: one over every puffer refill point, and on a drum's ring corridor every fourth segment, `damage.mjs` `drumLockers`; E, `Floater.patch()`). `tick(dt, mode)` (every frame, `main.mjs`) heals it and draws the countdown, `#c-brace`. |
| `src/carrier/drive.mjs` | `Drive`: what the main drive's push feels like aboard. On v2, from cold (off over `COLD`, 20 s) the drive is held for a `WARN` (3 s) stand-by the ship calls and the helm counts down (`hold`, `standBy`; the nav plot counts it, `delay()` as `helmSight.lightDelay`); `frame(dt)` gives the push (m/s²), `burnTilt`, `lurch`, and calls the burn. `spool()` is what her turbopumps are doing for the sound (`target` spin: up through the stand-by's countdown, then three quarters and the rest with the throttle; `lit`), `frac` the push as a share of flat out, `asked` the helm asking for it. |
| `src/carrier/doors.mjs` | `Doors`: the bay doors (`setBay`, `bayNow`, `open`; six seconds), each side's own (`sides`, `kOf(side)`, `openOn(side)`: a fighter goes out and comes in only through her pad's side's door; `jam(side, on)` leaves a hit door where it stands; `place()` puts both where `k` says at once), the ladders' hatch lids (`C.lids`: a climb opens its own and shuts them behind you), frame by frame. |
| `src/carrier/render.mjs` | `View`: the renderer, the depth buffer (reversed where supported, `?depth=log`), scene, camera, fill and sun, light pool, bloom and space, the frame budget (`budget.mjs`, `?pr=`); `light(…)` and `draw(…)` end the frame. Aboard (walking, at a gun, or at the helm on the bridge) the frame goes through the same bloom and tone mapping as the fighter, set by `ABOARD` (fill, sun, exposure, bloom); a room's look can set its own `fill` and `sun`. `?post=0` renders aboard without it, for a slow machine. The sky is space.mjs's `deep` (faint clouds, a hard small sun, the forest moon a far world; `?sky=haven` brings back the near moon). Outside, `OUTSIDE` sets the fill and the sky's light on metal near home and out in the deep (`deep`, from deep.mjs): the side of a hull away from the sun goes black out there. `sag` (aboard.mjs) dips the lamps aboard. The windows' panes (interiors.mjs `glass`) are set near clear here: a tinted pane read as dusk under the tone mapping. |
| `src/carrier/deep.mjs` | `Deep` (`__carrier.deep`, `G.deep`): how far from home you are and what that does. `k` is 0 inside `RANGE.near` (800 m) of home and 1 past `RANGE.far` (6 km); home is the host (from the cutter) or the ship you are aboard (from her fighter), measured from the camera. It sets the dust (space.mjs `dustLevel`: the motes are the carrier's halo, gone by 2.2 km), the outside light (render.mjs `deep`) and the crew's murmur (ambience.mjs `deep`). While you are out (the cutter off her cradle, a fighter flying) past `RANGE.events` with no raid on, the deep's events come every minute or two (`EVENTS`): `debris` (a dark wreck fragment, 30 to 45 m, tumbling past a few hundred metres off the bow on the line the sun lights best, on the plot as UNK then DEBRIS), `drive` (a far drive flare crawling across the sky above her bow, then gone dark; UNK DRIVE on the plot), `ghost` (a blinking return far out on the plot that comes to nothing), `ping` (grit on the hull, ambience.mjs `ping`). `event(kind)` forces one. The crew talk (`talk(when)`): exchanges from `content/deep/talk.json` by `when` (quiet, far, deep, home, and each event), each said once a page, through the announcer's `line` (a clip plays if one is recorded). Flight control's voice from home comes through static past `RANGE.radio` (the announcer's `onStart` hook, ambience.mjs `radioStatic`) and loses words from its subtitle. `contacts()` is what the nav plot (sets/flight-deck.mjs) shows. It rolls its own dice, never the page's seeded Math.random, so the scripted runs are untouched. `?deep=0` turns it all off. `info()` for the console. |
| `src/carrier/beacons.mjs` | `Beacons`: a ship's running lights and the sun's glint on her, seen from far off (`__carrier.beacons`, `hostBeacons`). Placed on the real hull by rays (`place()`): red to port and green to starboard at her widest section, white astern, white strobes above and below that double-flash every 1.4 s, a red beacon pulsing on her back; a ship over 100 m also has lamps and strobes at bow and stern. One point draw per ship, sized in screen pixels (`MIN_PX`), as bright as a lamp of that kind would look from there (`KIND.reach`: a strobe reads for many kilometres, a steady lamp only near); past `FAR` (15 km) drawn on the line of sight inside the far plane. The glint (sun-coloured, bright with the sun behind you, a rim when she is between you and it) takes over as she shrinks under about ten pixels, and fades as she goes under two. `on` false while she is on her cradle. |
| `src/carrier/aboard.mjs` | `Aboard` (`__carrier.aboard`): the ship you are in working. The plating ticks as the sun's heat moves over her: turning her builds `stress` (`STRESS`), which eases over 20 s and makes runs of ticks (ambience.mjs `tick`). The frames groan as the drive lights and tick as it stops (`groan`). The lamps dip as the drive lights and, less, as a gun fires, and flicker back (`dip(k)`; render.mjs `sag`, and the light pool's lamps in `lamps()`); a ship over 5,000 t barely notices. |

| `tools/carrier-check.mjs` | The scripted play-throughs: a raid, the helm (a burn, the radiators, a raid with the railguns), a launch and landing, the fighter against the ship (`collide`: a bump, a crash, 150 m/s, a glancing pass, into the open bay over a parked fighter, a shut bay door, the turning bow swinging into her, a crash that holes her), a raid with its bandits (`bandits`: their strafing runs, the point defence on them, one coming for your fighter; `parts`, which of her parts were hit), heat-seekers both ways (`missiles`: you fire at the bandit fighting you and flare against its missiles), a damaged fighter mended on her pad (`repair`: hits in flight, she lands, the drones and crew mend her while she is held, she launches), the carrier's own parts hit and mended (`hull`: a thruster cluster, a radiator, a turret, the port bay door jammed open while the bay shuts, a drum bearing, a tank leaking and pushing her; the drones and parties by priority, you helping at the turret), the ladders, drums and lifts, moving weightless by the handholds (`float`), brace for impact (`brace`: the straps, a kick strapped, holding and loose, a blackout to the sick bay, and a real torpedo's countdown), and the whole first-week career, and a raid seen coming (`approach`: its page is opened with `near=0`, which comes before the `near=1` every page gets, so it wins: where it was seen, when it was classified, general quarters, weapons range, its phases and the CIC's calls). With `?hold=1&seed=N` two runs give the same numbers to the millimetre, so a refactor that should change nothing is checked by comparing them. From any page of the site: `(await import('./tools/carrier-check.mjs')).runAll()` gives `{ raid: { hash, … }, … }` (about 40 s with the browser in view; a hidden tab's timers are slowed, so it takes far longer). Run it before and after, and compare the hashes. |
| `tools/raid-sim.mjs` | Headless raids for balancing the guns: `sims(n, seed0, { tweak })` runs `n` raids from port and starboard in turn, each in a fresh page (an iframe) seeded `seed0 + i`, nobody at a gun and your fighter on its pad, and returns `{ summary, runs }` (also `window.__sims` as it goes). See "Tune the fighting". |
| `ships/carrier/career.json` | The career, as data: where a new hand starts, the officers (`people`), what is refused until unlocked (`refuse`), and the orders (`steps`). Its `about` says what each field is. |
| `src/carrier/career.mjs` | `Career`: your first week aboard. Puts the officers at their posts (with a "Talk to" use each), runs the steps in order (`check()`: talk, go, read, sleep, muster, rounds, drill, suit (`ship.donned` going up), man, shoot, raid, board, launch, land, helm, turn, transit), promotes you and unlocks parts of the ship (`allows()`, `refuse()`), at action stations sends you to your station by rank (`stations`, `closeUp()`: closed up, or adrift in the book after `close` seconds), draws the duty card (`#c-duty`), the gold chevron over the officer you want and the gold marker in the cutaway, and saves progress in localStorage (`begin()`, `free()`) with the ship's clock and the times you were adrift (`book`). A save made against a different number of steps is not picked up again, and each ship saves under its own key (`Career.key`). `main.mjs` gates the helm, the fighters and the turret hatches on it, and raids come by themselves only once `raids` is unlocked. `__carrier.career`: `i` (the step), `complete()`, `talked(id)`. |
| `content/professions/`, `src/core/trade.mjs` | **Your trade** (design/WHO-YOU-ARE.md): one file per trade (`index.json` lists them in the card's order, `default` first: `dc`, `deck`, `stores`, `galley`, `mech`, `garden`, `air`). `loadTrades(read)`, `youOf(saved, T)` (who you are: `{ trade, body, skin, seed }`, anything unknown the default), `BODIES` (the six faces), `SKINS` (eight tones, light to dark), `quartersPlan(c)` (a drum berths room's racks and lockers, which `sets/drum-sets.mjs` `drumQuarters` builds from), `berthOf(c, at)` (your rack and locker from your bunk's spot), `applyTrade(K, W, t, …)` (the trade into the career and the routine, in place, from the originals kept the first time), `tradeWords` and `fillTrade` (the career's `{start}`, `{trade}`, `{part}`, `{muster}`, `{bunk}`, `{leading}`), `leadingHands(T)`. No three.js: `tools/check.mjs` imports it. See "How to add a trade". |
| `content/things.json`, `src/core/things.mjs` | **Your things**: what there is (`things`, each `name`, `blurb`, `kind`, `shelf`, `look`), the places' sizes (`slots`: `on`, `locker`, `shelf`, `cutter`), the `pool` of personal things and how many you get. `Things` (`__carrier.things`): where each of yours is, saved in `voyage.things` so it crosses to the cutter and survives a reload; `move(id, to)` (says `things` on the bus), `cannot(id, to)`, `in(place)`, `set(trade, seed, fresh)`. Damage control's kit (`dc.carry`) stays apart. |
| `src/carrier/you.mjs` | `WhoYouAre` (`__carrier.whoCard`): the card a fresh career opens (`#c-you`; since phase 3 of design/COMMAND.md only with `?career=`, as the game opens as the command): the trade, woman or man and one of three faces, the skin; a turning figure in the duty suit with the trade's collar, on a renderer of its own while the card is up. Keys ↑ ↓, ← →, [ ], Enter, Esc. No name: the plate and the lines say your trade, the voices "hand". |
| `src/carrier/arms.mjs` | **Your own arms** in first person (design/ARMS.md; `Arms`, `G.arms`, `__carrier.arms`): your body from the card (`career.you`) dressed as the crew are (`crew.mjs` `crewMember`) in what you wear (`ship.suit`: the duty suit or the uniform; gloves only with `ship.helmet` shut), cut down at load to the whole outfit but the head and neck, so a reaching arm runs off the screen's edge and looking down you see your own jacket (`subset`, by the bone each triangle hangs from; it was the forearms only until 26 November 2026), the hands toned to your skin (`tone`), a cuff ring on the duty suit's wrists. Hung on the camera by its eye (`ARMS.eye`), the torso following `torsoPitch` of your look; each arm a two-bone solve to a wrist and a hand frame (`gripFrame` for any bar: its point, axis and radius), fingers curled. `main.mjs` gives it `state()` (the mode, the walker and floater, the cards, a use, `helmGrips` from `C.grips.helm`, the turret's `cab.grips`) and calls `wear()` and `frame()` just before the draw. `doing()` says what the hands are for or why they are hidden; `info()` for the console. It reads, and writes only its own bones: no random numbers, so the scripted checks cannot move. All the numbers are `ARMS` and `POSE`. |
| `src/carrier/rack.mjs` | `YourRack` (`__carrier.rack`, `G.rack`): your rack, live over the baked set: the plate (TRADE / RACK n · LOWER), your blanket (by your seed), a reading lamp (E; an additive pool, no light) and the shelf with what you put out; the use "Open your locker" at your locker. Aboard the cutter, your stowage (a net bag at her fourth bunk, `C.stowAt`). The locker card `#c-locker`: take, stow, shelf (mouse, or ← → Enter S, E or Esc to shut); the walk stops while it is up. `at` is where the career's `stow` order points. |
| `content/rooms/`, `src/core/life.mjs` | **The rooms brought to life** (design/ROOMS.md): one file per room (`index.json` lists them; each its `ship`): its `job`, `kind` (which props it has), `trade`, `keeper` (a person, a body and named spots), its `day` of periods by the ship's clock (each: what is `doing`, the keeper's spot, the `hands` drawn, the props it `show`s, the keeper's lines, the `tasks` open, the `menu`), the event-only `periods`, its `tasks` (a use held for `secs`, for a trade or `all`, maybe needing a thing you carry) and `events` (`stations`, `fire-here`, `breach-here`, `fire`, `breach`, `stand-down`: a period, how long, a line, whether everyone leaves). The galley holds the `menus` (a meal a day in turn); a mess names it in `meals`. `core/life.mjs`: `loadRooms`, `periodAt`, `dayOf`, `menuOf`, `fill`, `PROPS` (each kind's props), `EVENTS`, `WORDS` and the check's helpers. |
| `src/carrier/life.mjs`, `sets/life-props.mjs` | `RoomLife` (`G.life`, `__carrier.life`): every half second each room's period (or its event's), its props shown, its keeper placed (out of your sight, or walking there round the furniture while you watch: `pathIn`, a grid path; at the spot a round of clips for its pose, `roundOf`: a bench's work, a standing shift about, a conversation; not drawn while the routine's muster is in the room), the "Talk to" use (to the room's own trade: the task still to do; else the period's lines in turn), the tasks' uses (the label counts down; walk off and it stops; done is kept in the voyage's `rooms.done` for that period of that day), and the events off `ship.stations`, damage control's fire job and the bus's `breach`. It tells hands.mjs the room's hands (`handsOf`), the spots to keep off (`kept`, `inWay`) and when to clear a room (`hands.clearRoom`). Lines are subtitles by name (`#c-sub b.room`). `life-props.mjs` `lifeProps(kind, …)`: the props laid on the room's set frame (`drumFrame`), each baked; the steam one `Points`; the mess's menu board one canvas. `__carrier.life.info()`, `.period('galley')`. |
| `ships/carrier/watches.json` | The ship's routine, as data: the clock's `rate` and start, the seven `watches`, the three watch `sections` (and which keeps day 1's middle watch, `first`), your line on the bill (`you`: section, part of ship, muster room and spot, bunk, `shake`), the `muster` (when the section falls in, where they stand, the way they march off), `night`, and the `pipes` (the words). Its `about` says what each field is. |
| `src/carrier/watch.mjs` | `Routine`: the ship's clock (`t`, ship seconds from day 1 00:00; `rate` of them a real second), the watch and section at any time (`watchAt`, `nextOwn`, `onWatch`), the bell each half hour (`bells()`, the last dog watch's 1-2-3-8) and the pipes at the change of watch and at night, the crew at their posts by watch (`wanted()`, `man()`: a face changes only out of your sight, `seen()`), the muster (`fallIn()`, the roll at the bell, `onMuster`, the march off), the watch bill's board and panel (`board()`, `openBill()`), your bunk (`bunk()`, `cantSleep()`, `sleep()`), the clock in the top right (`#c-clock`), and night lighting (`light()`, after `LightPool.update`). `__carrier.routine`; `__carrier.time('17:45')` sets the clock. |
| `src/core/announcer.mjs` | `Announcer`: every call the ship makes, and who hears it. A system says `C.bus.emit('call', { id, room, … })`; the call's file (`content/announcements/<id>.json`; the format is at the top of this file) says who speaks, the words as pieces, the subtitle, who it is for and by what (`to`: `{ audience: channel }`; audiences `all`, `you`, `zone`, `drums` and the departments; channels `tannoy`, `headset`, `radio`), `priority` (1–5: a higher call cuts off a lower one, the queue goes highest first, routine calls go stale), `delay`, `again` (say it once: the same words are not said again within it) and `alarm` (its sound, `near` for heard only in its room and fainter in its zone). `you()` (set in `main.mjs`) is where you are and which nets you are on: your rank's `depts` (`career.json` `stations.ranks`; free roam is on every net) and the seat you are in. The tannoy is heard where there is air, or in a sealed helmet; the headset anywhere aboard; the radio in the fighter and flight control. A heard call plays its clips and shows `#c-sub` (who, coloured by channel, then the words); one with no clip is a subtitle with no sound. The ship's automated voice (`ai`) names any room piece by piece (`spokenRoom`, `spokenDeck`, `spokenSection`; `shipWords(L)` is every one, which `tools/voices.mjs` records). `log` is the last fifty calls and how each reached you (`null`: not at all). `line(who, text, { label, pri, by })` says a person's line without a call file (deep.mjs's talk); `busy` is whether a call is playing or queued; `onStart(item, read)` may return the subtitle's words (deep.mjs breaks up flight control's radio there). `__carrier.announcer`. |
| `content/announcements/` | One file per call (42), and `index.json` listing them. Who says what: `ai` (the ship's automated voice) for alarms, fire detection, hits, venting, the airlock, torpedo warnings; `captain` for general quarters, condition one and securing; `engineer` for the drive, heat, radiators, propellant; `medical` for casualties; `ship` (the bridge's talker) for the navigator, the CIC's fire orders, the raid's end and the pipes; `flight` on the radio. |
| `content/glossary.json` | The words the crew use and avoid (real modern joint service: general quarters, man your battle stations, now relieve the watch, reveille, taps, on report, birds away, splash…). `tools/check.mjs` fails on a spoken line that says an `avoid` word. |
| `src/carrier/voice.mjs` | `Voices`: plays the recordings. `say(speaker, text)` plays a person's recorded clip for that exact line (`assets/voice/index.json`, keyed `speaker|line`), or a run of clips when the line is several recorded lines end to end (the muster's roll and the order after it); a line with no clip is not spoken (no browser speech). `piecesOf(speaker, words)` is the files for a call's pieces; `play(channel, files, done)` plays them on `broadcast` (the announcer's) or `person`, cutting off what was playing, and returns a handle to `stop()`. `?voice=0` turns it all off (subtitles still show). `__carrier.voices`. |
| `ships/carrier/voices.json` | The two voices that are not people (`speakers.ai`, the ship's automated system; `speakers.ship`, the bridge's talker), the TTS `model`, and `nets` (the rooms where a department's net is on the speaker). A speaker's cast is the saved Gemini voice (`voiceId`), the description it was designed from (`design`, `gender`, `language`), the short acting note sent with each line (`style`), `label` (the subtitle's name), `tannoy` (through a speaker), `sample` (the audition line); everyone else's cast is in their own file in `content/people/`. |
| `content/people/<id>.json`, `src/core/people.mjs` | People, one file each (`content/README.md`): `name`, `dept` and `cast` (the recorded voice). The ship's files name them by `id` where they stand (the career's `people`, each section's `leader`), and `main.mjs` joins the two at load (`loadPeople`, `joinPeople`), so `career.mjs` and `watch.mjs` see a whole person. |
| `tools/check.mjs` | `node tools/check.mjs`: the one check over the content. The ship's folder against its `index.json`; every room the layout, the career and the routine name; each career step's kind, officer, drill and unlocks; every spot inside its room; every person's file; the cast and the clip index. Exit 1 on a problem. `tools/carrier-v2.mjs` runs it after writing, `tools/voices.mjs` before recording; run it after any change to content. Its geometry (overlaps, the hull) stays `carrier-v2.mjs`'s. A new kind of content gets a section in it. |
| `tools/voices.mjs` | Records the lines with Gemini TTS into `assets/voice/` (see "Voices" below). |
| `src/carrier/layout.mjs` | `buildCarrier(L, hooks)`. One `Interior` per deck; rooms (`room()`: each draws only the inside half of its walls, so two rooms wall to wall meet back to back rather than fighting in one plane), doors between facing walls, windows, ladders; `furnish()` per room id, or `fit()` by the room's `fit` kind; a sign over every door; `machine()` per system for sealed spaces, with work lamps on their deckheads; `lightViewed()`, real lights in the sealed spaces a walkable room's window looks into, and `machineryFrame()`, the reactor's plasma and those lights following the power; outside fittings (each turret's gunhouse and guns are named nodes); the cutaway overlay. `buildHull()` is the lofted hull (`?hull=code`, or when `hull.glb` is missing): with drums, the bow and the stern are lofts of their own and the drum section an open sleeve, outside and in (`turnFaces()` turns a loft's faces inward), with flat rings at its ends. `loadHull()` swaps it for `assets/carrier/hull.glb`. A ladder goes through real holes in the floor and deckhead it passes (`ladderHoles()`, `room(..., holes)`: the slab is built round the hole, and no deckhead beam crosses it), each with a hazard-striped lid (`hatches()`, in `C.lids` and `C.hatchLids` by ladder) that slides away from the nearer wall while you climb. The hangar's bay doors are leaves that stack upward (each `bay-leafN`, behind the one before), so an open door leaves the whole opening clear under the roof; `C.bayDoor.set(k)` moves them all. |
| `src/carrier/sets.mjs`, `sets/` | The rooms dressed as places. `sets.mjs` is the front door (what layout.mjs, drum.mjs and the rest import, and `SETS`, `drumSet`, `setsFrame`); the work is in `sets/`, a file per thing: `surfaces.mjs` (textures, `LOOK`, `ROOM`), `lamps.mjs` (`LAMPS`), `parts.mjs` (the palette `P`, `place`, desks, couches, racks…), `paper.mjs` (`POSTERS`, `poster`, `wallScreen`), `structure.mjs` (`dressRoom`, `SERVICES`), one file per room set (`bridge.mjs`, `cic.mjs`, `mess.mjs`, `galley.mjs`, `quarters.mjs`, `medbay.mjs`, `eng-control.mjs`, `hangar.mjs`), and `drum-sets.mjs`. `roomSurfaces(c)`: the walls, deck and deckhead per kind of room (`LOOK`, picked by `lookKey(c)`: by system, `ROOM` overrides by id), five wall finishes and three decks drawn on canvases, tinted, with grime low down. `roomLights(I, c)`: the lamps, coloured and as bright as the look's `k`; `LAMPS` puts them over what a room is for. `dressRoom()`: in every room that is not a passage or the hangar, a frame up the long walls every 3 m (never across a door, a window or anything `mark()`ed on a wall), the cable tray and pipes along the deckhead (`SERVICES` picks the wall, `null` for none), and lit coves. `SETS`: the rooms built as sets of their own (bridge, CIC with its turning plot, mess, galley, quarters, sick bay, engineering control); `dressHangar()` adds to the hangar (nothing on a wall where it is a bay door), and in an airless hangar `zeroG()` dresses it for no weight: crates under cargo nets, tool chests clamped down with tethered tools, handholds on the bulkheads, and `gangway()`: the lattice from the airlock's door aft down the middle (`grating()`, one alpha-tested material), a spur out to each fighter's grab frame, rails along both sides of it (each length a hold, `weightless.mjs` `hold(..., draw = false)`, and the grab frame's bars too), and the safety wire on hoops over it (`I.tethers`). The catwalk along the starboard wall is in lengths between the bay doors, each with rungs up the wall at both ends through a gap in its floor; where there is weight each length goes in `C.catwalks`, and `main.mjs` makes it walkable (in the weightless hangar it is structure only) (`startRungs()`, the climb; `catwalkFrame()` keeps you on its floor, inside its rail and its ends). Posters and notices (`POSTERS`, `poster()`) are drawn on one lit atlas, `C.paper`. Parts other code can use: `desk`, `couch`, `messTable`, `locker`, `rack`, `shelfRack`, and the palette `P`. Things that move go in `C.anim`, run by `setsFrame()`. |
| `src/carrier/sets/relief.mjs`, `wear.mjs`, `stencils.mjs` | **The surfaces** (design/SURFACES.md). `relief.mjs`: a height map per wall, deck and deckhead kind, drawn to the same plan as its colour texture (`WALLS`, `FLOORS`, `ceil`), turned into a normal map (`normalFrom`, a Sobel; `reliefOf(part, kind)`, cached), and `LIT`, each finish's sheen and depth; `surfaces.mjs` `roomSurfaces` puts them on `MeshPhongMaterial` (flat shading: the tangent frame comes from screen derivatives, so the baked world-metre uv needs no tangents). `wear.mjs`: one 1024² atlas of scuffs, thresholds, boot marks, hand smudges, grease, oil, streaks and rust (`CELL`, `GAIN`), one multiplying decal material (`wearMat`: dst × 2·src, so mid grey changes nothing), and `wearRoom(C, I, c, open, doors)` placing them from the layout (the round cells, `PARKED`: threshold, boots, spot, dirt, are not drawn since 26 November 2026; they read as dark circles at every door): walking rooms (lanes, thresholds, trails to `I.spots`), weightless ones (`I.holds`: hand smudges, boot marks, push-offs by doors), grime by trade (`grimeOf`: the galley's work places, machinery spaces, a passage by a dirty door). `stencils.mjs`: sprayed paint on a lit, alpha-tested `SignAtlas` (`C.stencils`, identical labels cached in `C.stencilCells`): `compartmentNo(C, c)` (deck-frame-position-use, `3-112-0-C`; a drum room `AO-85-17-L`) and the name beside each door (`stencilRoom`), `pipeMarker` (a band round a deckhead pipe with its system and, on propellant, a flow arrow toward the drive; wayfinding.mjs `services`), `ladderStencil` (`▲ DECK 3 · NAME` at a ladder's foot), `ringStencil` (`SEG 17 · SPINWARD ▶`). Called from `layout.mjs` `buildDeck` and `drum.mjs` `segment`. Everything still: no colliders, holds, spots or uses, no `Math.random`. `?surfaces=flat` is the old Lambert look with none of it. |
| `src/carrier/gunfeel.mjs` | `Feel` (`__carrier.feel`): how her guns and the hits on her are heard and felt aboard. Synthesised on sfx.mjs's context through its own compressor (no files): `gun(kind, impulse, d, aboard)` for `cannon` (a turret round: a deep thump, a crack, the breech, the hull ringing), `rail` (an electric snap and the whole hull ringing long and low), `tube` (a cold torpedo launch), `pdc` (a growl through the deck); `blast(d)` a warhead in her; `fighterShot()` your fighter's cannon through her airframe; `railOff()` a missile kicked off her rail; `ignite(v, near)` a rocket motor lighting. Each also queues `thump(size, freq, decay, roll)`: a low sway that rings down, which `frame(dt, camera, how)` plays on the camera (`aboard`, or `cockpit`: the cannon's shiver; outside, nothing). Called from `recoil()`, `railShot()`, the broadside, the point defence and `integrity.impact()`. All the numbers are `FEEL`. |
| `src/carrier/ambience.mjs` | `Ambience`: the ship's room tone, what you would really hear inside her. The machinery's low hum (a beating chord near 44 Hz, louder and a little higher while the drive burns), the rumble through the frames, the electrics' hum and a transformer's buzz that comes and goes, the ventilation as a soft breath under 600 Hz (it was a hiss, and is no longer the bed), the hull creaking now and then, the crew talking beyond the bulkheads, and the consoles. The murmur is the crew's own recorded clips (`assets/voice/index.json`, every speaker but `CHATTER_SKIP`, no line matching `CHATTER_OUT`), a fragment of one at a time from a random point, a little faster or slower, panned, through a low-pass at `CHATTER.lowpass` and a short reverb so no word can be followed; often answered (`CHATTER.reply`); decoded as needed, `CHATTER.cache` kept. The consoles chirp softly (`chirp()`: high sine blips and trills) and, when something is wrong (`alert`: general quarters, emergency power, thin air, or the reactor, power, drive or life support under 60%), harder lower square tones (`warn()`), more often (`BEEPS`). `PROFILE` per look (`ROOMS` overrides by id) sets `air`, `hum`, `rumble`, `mach`, `crew` and `beeps`; `MIX` is each layer's loudness in the bed, `LEVEL` the bed's. Air pressure turns it all down, the machinery and rumble only to a quarter (they come through the deck); the voices go with the air and with your helmet closed. Out in the deep (`deep`, from deep.mjs) the crew's murmur drops away. `ping()` (grit on the hull), `tick(level, { hz, at })`, `groan(level, { f, len })` and `radioStatic(secs, k)` are played by deep.mjs and aboard.mjs. It also plays the ship's turbopumps (spool.mjs, `SPOOL.ship`, from `drive.spool()`), fainter far from the machinery and on a ship over `BIG` kg. With your helmet closed the room tone is your suit (`suitFrame()`: its fans, your breathing, a boot on the deck every 0.75 m you walk). `frame()` takes `engine` (the Drive) and `ship` (integrity). **Her size** (`SIZE`, by mass against `BIG`): a small ship (the cutter) has no crowd murmur at all (her crew are the people you see) and louder machinery, rumble and creaks. **Never the same minute twice**: `CYCLES` (a coolant pump, a circulator, a compressor, each on and off on its own timer, spinning up and down), `FAN` (the air handling changing speed), `DRIFT` (the machinery chord wandering), and the murmur skips its last `RECENT` clips. **The host through the cradle** (`host`, from main.mjs `hostSound()`; `hostFrame()`): carried in a berth, the airless hangar reaches you only through the cradle's arms: the host's plant hum, the bay door's and the rams' motors, welders while the hangar crew mend her, the fuel pump, the hoist while rearming, knocks (`HOST`). Clunks at the latch (`capture`), the rams starting (`launch`) and the release (`out`); after the release the host layer is cut at once. The new layers roll their own dice (`D`), never the page's seeded Math.random (the scripted checks never start the sound anyway: it waits for a click). `__carrier.ambience.info()` is every layer's gain (with `size`, `held`, `cycles`, `host`) and the spool's state. To hear it muted in a test, keep the graph connected (a disconnected graph is not processed): `s.out.disconnect(); s.out.connect(zeroGain).connect(ctx.destination)`. |
| `src/carrier/wayfinding.mjs` | Finding your way, all worked out from the layout. `plan(C)` finds the doors and ladders out of every room and, per route, the shortest walk (Dijkstra) out of each room toward it: walking through a room that is not a passage costs extra, and so does breaking the one-way rule (forward and up on the starboard passage, aft and down on the port one). `dressDeck()` dresses each passage: the floor lines with arrows (paint worn nearly to the deck's grey, in a band along one wall; `paint()`), the hanging signs, the frame plates, the "you are here" deck plans, the one-way stencils in the cross passages (`oneWay()`), and the pipes overhead. `frameOf(L, z)` is the frame number: metres aft of the bow. |
| `src/carrier/damage.mjs` | Damage control jobs. `dressKits()` (build time) puts the red extinguisher cabinets and yellow repair lockers along the passages and the racks of kit in the rooms that keep it. `DamageControl` (run time) runs a fire, an electrical fault or a coolant leak that a hit started (`queue`, from `integrity.mjs`; one at a time, the rest wait their turn), calls it out (klaxon or chimes, then the ship's voice through `voice.mjs`), and runs the job: the kit you carry, the switchboard isolation, hold E to fix, the job getting worse, the job card (`#c-job`) and the red marker in the cutaway. A fire a hit started burns at the hole it came in by (`queue(kind, room, { hole })`; the floor spot is still drawn first so the seeded randoms stay put). What you see is particles (`hitfx.mjs` over `blaze.mjs`, one pool per interior, `fx.B`): the fire (`fireTick`: round, dimmer flames drifting on the draft to a hole, `draftOf` from `integrity.draftAt`, in the floating fixed hull; flames licking up and smoke rolling to the deckhead in the drums), the extinguisher's powder from your hands while you work it (`working()`), a coolant leak's jet of droplets and vapour off the pipe, welded shut with the arc's sparks and blue light (the `patch` kit is a welder and hull plates), a fault's bursts of sparks. `__carrier.dc.raise('fire', 'gym')` starts one now. |
| `src/carrier/integrity.mjs` | The ship's integrity (a raid hands over to `weapons.mjs` by saying `raid` on the bus; its shells come back in through `arrive(entry, dir)`, and it calls `raidOver()` when the raider is gone): every compartment's air (kPa) and health. `hit({target, from, pen, damage, hole})` fires a shell along a straight line through the hull (`aim`, then `strike`): the first compartment is holed to space, each after it to the one before, and each loses health (less for a big space). Then, each frame: air through holes and open doors, pressure doors (`links`) that shut on falling air and at action stations, ladder hatches, life support refilling what is no longer open to space (`zone`), the repair drones, the systems' health feeding the thrusters (`t.health`), the power and the air refill, the wind and your breathing (`you3`), blacking out (`rescue`), the cutaway's tints and its status board (`#c-ship`; `status` is where `main.mjs` adds the guns' and the plant's rows). The armour belt (`integrity.armour`): a gun shell is stopped by it some of the time (`glance()`) and loses `pen` when not; a torpedo goes through it. `meets(p)` is what a shell from outside meets (the drum section is an open tube: the sleeve, a drum, or the exposed spine, hub rings, spokes and struts, armoured by `armour.structure`; `structureHit()` for a hub, spoke or strut). A hole in a drum room (`drumHole()`) is kept in its segment's own frame (`h.drum`) and drawn when that segment is built; `holeNow(h)` is where it has turned to, which the drones, the cutaway marker and the wind follow. Condition one (`setCondition()`, called by `attack()`): the ship calls it, waits `condition.warn` seconds, then pumps every walkable room down to `condition.to` kPa, so a hole cannot blow anyone out (with `condition.drums: false`, v2's, the drum nodes keep their air and the helmet stays open there); `standDown()` repressurises. Your duty suit (`suit`, true from the start: you come aboard in it): `change()` at the lockers beside each drum's lift doors takes it off or puts it on (`drum.mjs` `suitLockers`; the lift won't take you up to the hub out of it, `seats/walk.mjs` `drum()`; turning in at your bunk takes it off, `watch.mjs` `sleep()`, and a career picked up again wakes you in your bunk out of it); `don()` at a grey SUIT AIR locker (`damage.kits.suit`, `worn: true`) is fresh bottles and a seal check (`donned` counts them: the career's `suit` step). The visor closes itself on thin air or venting (`helmet`, `#c-helmet`), and you breathe `suit.air` seconds of bottles; blacking out at condition one, the damage control party suits you up where you lie. What a hit looks like (`hitfx.mjs`, looks only): `impact()` draws `hullBlast` in her frame (flash, fireball, debris, a dust cloud that hangs, the air behind venting white) and `sparks` (main.mjs) the streaking debris in the world for a torpedo; `breach(h)` is the blast coming in through each hole drawn in a room (a jet of flame, shrapnel, smoke, a flash of light: a `lamp` in `fx`); `holeFrame` breathes a hole to space's air out (`ventOut`) and runs welding a plate over a hole you hold E at with the `patch` kit (`plate(h)`: a square of hull plate and its weld bead in runs, laid as you go and cooling from orange to grey; `weld(h, dt)`: the arc's sparks and its blue light); `patchLook` is the finished plate (drones' too). `draftAt(id, p, out)` is the draft to a hole a room is losing air through. A hit's `impact()` is also the bang, `shake` (a shell is felt near it; a torpedo hard anywhere aboard) and, for a torpedo, `lurch`: the structure jumping along the blast and then swaying as the hull takes it, which `main.mjs` plays on the camera for 3 s. Aboard (`aboard`, set by `main.mjs`), `feel` (gunfeel.mjs) plays the warhead through the structure and a slow roll; `knock` (weapons/projectiles.mjs `struck`) shoves her body by `weapons.brace.shove`, so off her centre she turns and her thrusters fight it. It also says `jolt` on the bus. `attack(from)` is a raid. `__carrier.ship` in the console: `hit({target: 'mess', from: 'starboard'})`, `attack('port')`, `node('mess')`, `standDown()`. |
| `src/carrier/weapons.mjs`, `weapons/` | `Weapons`: the raider and everything that shoots. `weapons.mjs` holds the class, its building and its frame; the rest is a file per kind of gun in `weapons/`, each a set of methods mixed into the class (`Object.assign(Weapons.prototype, …)`, so `this` is the one `Weapons` everywhere): `raid.mjs` (the raider and the drill), `projectiles.mjs` (shells and `recoil`), `torpedoes.mjs`, `broadside.mjs`, `pdc.mjs`, `railgun.mjs`, `turrets.mjs` (with you in one and the sight), `fighter-guns.mjs`, `bandits.mjs` (the raider's escort fighters), `missiles.mjs` (heat-seekers and flares), `tracers.mjs` (how the guns look: `Streaks`, the one instanced pool every round and spark is drawn in, as a streak with a white-hot head and a tinted tail, never thinner than `MIN_ANGLE`; `LOOK` per kind of round, picked by `lookOf(s)`; `sparkBurst`, `ring`, `ignite` (a motor lighting: flash, ring, sparks, gas, `feel.ignite`), `trail`, `impact`, and `motorFlame` / `flameFrame` for missiles and torpedoes; all looks, unseeded, so the fingerprints never see it, and with its own scratch vectors, since callers hand it the shared ones); `shared.mjs` has the scratch vectors, meshes and gunnery maths they share. A visual effect never uses `this.rand` and never borrows a shared scratch vector it hands on. A new method goes in the file for its gun, as a method of that file's object. No shields, here or on the raider. `raid(from)` sends a Rook corvette (from `ships.mjs`) on firing passes down that side, steering for waypoints in the carrier's frame; its shells are projectiles, led for her motion, that meet her radiators or her hull (`hitsCarrier`, then `integrity.arrive`), and it fires torpedo salvos (`launchAtCarrier`) at a compartment. Brace (`braceFrame()`, after `torpsFrame`): the nearest enemy torpedo that will arrive within `brace.eta` seconds on its present line sets `guns.brace = { eta }`, calls `brace` and says `brace` on the bus; it clears `brace.hold` seconds after none is that close. Torpedoes (`torpedo()`, `torpsFrame()`): proportional navigation (N = 3) at `torpedo.accel` for `burn` seconds, a weave across the line of sight from `terminal` metres in that steadies at `settle`, a hit through the armour (`torpHarm`). Ours come from the tubes (`tubesFrame`: the CIC fires a salvo every `tubes.every` seconds once it has a solution, `tubes.first`). The point defence (`pdcFrame`), in two kinds by the `pdc` mount's `gun`: six close-in guns (`close`: rotary cannon, three down each side, the layout's `pdc`) and four flak guns (`flak`: twin guns on the hangar's roof and under it, the layout's `flak`, built in code by `flakMesh`). `pdTarget()` is what each fires at, inside its arc and reach: a close-in gun the nearest enemy torpedo or missile homing on her inside `pdc.range`, then a bandit inside `fighterRange`, never the raider (`raiderRange` 0); a flak gun the nearest bandit inside `flak.range`, then a torpedo between `torpRange` (beyond the close-in guns), then the raider inside `raiderRange`. Each slews at its `slew`, leads with the target's acceleration (`leadAccel`) and fires as long as its magazine compartment, its own compartment and the heat allow: `closeFire()` a stream of tracers at `rate`, `flakFire()` a shell from each barrel in turn (they run back), fused for the meeting the lead works out (off by `fuseErr`). A flak shell bursts at its time fuse or as it passes within `prox` of a bandit or torpedo (`roundsFrame`); `flakBurst()` is the splinters: each bandit inside `burst` is hit with a chance of (1 − d / `burst`)² for `damage`, the raider for `raiderDamage` when it is that close to its hull, a torpedo or missile inside `torpKill` is killed; a flash and a puff of gas. The rounds are an InstancedMesh pool (`roundsFrame`); flak shells are drawn thicker and shorter. The raider has its own (`raiderPdc`) against our torpedoes. The broadside (v2: `broadside` in the layout): the hangar walls' tubes, each side its own stock, reload and two magazines (`broadsideSide(k)`: whether the raider bears, within `arc` of that beam and inside `range`), launched cold (`push`, the motor lit `cold` seconds later: a torpedo's `t` starts below 0); `broadsideFire(k)` from a click at the helm, or the CIC (`broadsideFrame`) when nobody is at the helm (`helmFires`); `broadsideAim()` for the helm's plot. The railguns (`railgun` in the layout). On v2, one out of each hangar wall at her centre of mass (`railgun.port` and `.starboard`, each its own capacitors and slugs in `rail[k]`): fixed, so the helm turns and rolls her until a side's line runs through the raider and fires it (Q: `railFire()`, the side facing the raider); `railSide(k)` is that gun's state and where its slug would pass the raider (`miss`, `ahead` and `high` in degrees off the beam, `bears` when it would go through the raider's hit ellipsoid within `window`); with nobody at the helm the CIC fires a side that bears (`railFrame`), which a raider passing above or below her beam never does, so they are the helmsman's guns. v1 had one along the keel instead (no `port`: `railFire()` on a click, `railAim()` the lead the helm's sight draws). `railShot()` is one slug from either. Every gun kicks (`recoil(p, J)`): the shot's momentum the other way, into `body.vel` and, off her centre of mass, `body.ang`, from a turret round (`gun.shellMass` at `gun.shell`) or a slug (`railgun.slug` at `speed`). A railgun shot pushes her about 6 cm/s sideways and a raid's turret fire about half a metre a second; the default assist (ROT) takes out the turn but not the drift, FULL or all stop takes out both. It shakes you aboard by the impulse and how near the gun is (`ship.shake`, a light jitter), and `feel.gun(kind, …)` (gunfeel.mjs) plays it through the structure and sways the room. A big gun's muzzle is `blast(p, d, size)`: the flash and a cone of propellant gas (`guns.gas`, main.mjs's `carrierGas`); the turrets' guns slam back and run out over a second (`recoilT`) and the house rocks; the gunner's sight jumps with it (`kick`). The torpedo tubes blow cold gas; the fighter's cannon (`cannonBlast`) a hot puff, each round kicking her back (`fighter.shellMass`), and `feel.fighterShot()` is its chug and the seat's shiver. `kicked` totals the impulse (tests). Every gun puts heat into the plant (`plant.addHeat`). The turrets: the gunhouse and guns found by name in hull.glb (or the code-built ones), trained and elevated at their rates, the ready rack and the hoist, the firing cutout (`clear`), crew laying (`crewLay`, led with an error), and you in one (`man`, `placeCamera`, the sight's markings on `#c-ghud`, with torpedo diamonds and the point defence and heat lines). `drill(from)` is the gunnery target instead of a raider: a sled towed by a tug (`sled()`), on the same passes (`passes()`), kept in the same `raider` slot with `target: true` (no guns, hits counted in `hits`; the crews hold fire). The fighter's cannon is here too: `fly(fighter, trigger)` each frame from `main.mjs`, `cannonFrame()` fires it, `foe()` is what her sight shows of the contact selected (`selected()`, `nextFoe()`: the old X key, which never arrived; the cockpit now draws targeting.mjs's layer instead of `foe()` and `foeMarks()`). Enemies are a list: `foes()` is every live enemy craft (the raider and its bandits; `contacts()` adds a drill's sled), `hitsFoe(F, a, b)` the ellipsoid test any of them takes (`K.size` about `centre`), `foeHit(F, p, dmg, you)` the hit. Bandits (`bandits.mjs`, the layout's `weapons.bandit`): `raid(from, passes, escorts)` brings `bandit.count` Rook fighters (ships.mjs `fighter({ rook: true })`), each flown on its own `Flight` (flight.mjs, the layout's `fighter`: the same ship as yours) by an AI pilot (`pilot()`: the velocity it wants and where its nose goes; it burns along the change it needs, otherwise points the nose at what it shoots and trims on the side jets). States: `escort` in a slot off the raider, `strafe` (gun runs along her side past a point defence gun, `newRun()`; its rounds `strafeHit` a gun's `hp`, a spread radiator, or spark off the armour), `fight` (your fighter, `wantsYou()`), `rejoin` (bingo on either tank, or the raider breaking off) and `leave` (the raid is over). `keepClear()` holds it off her hull (`hullBox()`, her solid outside's box). The flak guns take the bandits first; a close-in gun only one inside `pdc.fighterRange` once no torpedo is up, with a rougher aim (`fighterSpread`); a gun (either kind) shot up below 25 `hp` is out of action until a drone mends it (carrier-repair.mjs; `pdc.repair` only without them). `__carrier.guns.bandits`, `.kills`. Heat-seekers and flares (`missiles.mjs`, the layout's `weapons.heat`, `missile` and `flares`): `heatSources()` is everything hot this frame (your fighter and the bandits by `craftHeat()`: hull, drive by power, jets; the raider; the carrier by her radiators, sink heat and push; burning torpedoes; flares), each `{ ref, pos, vel, I, side }`; `seek()` is a seeker's eye (the brightest I / r² in a cone, above `sense`), with no friend or foe. Your fighter's rails (`railsFrame()`: `rails`, `lock`/`lockRef`/`lockName()`, `seeing`, `warn` for a missile tracking you, and the lock and warning tones in `tone()`), `fireMissile()` (Q), `dropFlares()` (G, `myFlares`). `launchMissile()` puts one in the world; `missilesFrame()` flies them (the seeker's gate round its track, `seekFor()` judging each flare once and seeing through `reject` of them, PN while the motor burns, then divert jets; armed after `arm` s, it goes off within `fuse` of anything hot but its launcher: `missileHit()`). `flareAI()` flares for the bandits, the raider and the carrier when a missile tracking them is inside `react` (a bandit also cuts its drive); `banditMissile()` is a bandit's shot at you (the `missile-warning` call). The point defence fires on missiles: the raider's on ours, the carrier's on any homing on her (`missileHitBy()` in `roundsFrame`, a round within `missile.hitBy`). The raider fires back at her (`flakShot()`): `fighterHit(p, dmg, crash, dir, blast)` places every hit on her (its flak, the bandits' rounds with their line through her, a missile's burst, collide.mjs's crashes) on a part of her (`fdmg`, fighter-damage.mjs), `fhull` is what is left of them all, and dead in space it says `fighter-down` on the bus, and `main.mjs` makes her `disabled` and the tug goes out for her (rescue.mjs `disabled()`). A crash that finishes her (`fighterHit(p, dmg, speed)` from `collide.mjs`) wrecks her instead: a fireball and pieces, `fighter.wreck()`, `fighter-wrecked` on the bus; `WRECK_T` seconds later she says `fighter-wreck-over` and `main.mjs` fades you to the sick bay, hurt, with the spare airframe on her pad (`fighter.salvage()`). `log` records each torpedo killed and by what. `__carrier.guns`: `raid('port')`, `drill('starboard')`, `dismiss()`, `raider`, `torps`, `pdcs`, `rail`, `railSide('port')`, `railFire('port')`, `tubeStock`, `turrets`, `rounds` (the fighter's). |
| `src/carrier/plant.mjs` | `Plant`: her heat and her reaction mass. `heat` (0 to 1, how full the heat sinks are) rises with the reactor, the main drive and every gun (`addHeat`) and falls through the radiators (the hinged `radiator-port` / `radiator-stbd` objects in hull.glb, telescoped in and out by `scale.x`), more the hotter the sinks and the more they are spread and unhurt. At action stations they fold (`foldAtStations`) unless you set them by hand (`toggleRadiators()`, G at the helm), and a hit on a spread radiator (`radiatorAt`, `hitRadiator`) hurts it. At `limit` the point defence and the railgun hold their fire and the main drive is held to `throttle` (it clamps each main thruster's `health` after integrity has set it). Reaction mass: `prop` burned by the main drive at `isp`, leaking from a holed tank compartment; `dv()` is the rocket equation. The fins and the heat sinks' bands glow with the heat (`HEAT_GLOW` in layout.mjs). `rows()` for the status board. |
| `src/carrier/helmsight.mjs` | `HelmSight`: drawn over the helm's view on `#c-hhud`. On v2 the broadside plot (`broadsidePlot`: the ship from above, each side's arc off the beam, green when ready, the raider's bearing as a red dot: turn her until it sits in a green arc, and click), with each railgun as a line out along its beam (green and thick when it bears: RAIL ON, Q) and, under the plot, how far ahead or astern and high or low of that line the raider will be and which way to roll; on v1 the railgun's boresight ring and charge and the lead diamond (put the ring on the diamond and click); the raider's bracket, torpedo diamonds, prograde and retrograde, and the nav plot (`toggleNav()`, N): a waypoint off the bow, its range and closing speed, and the distance to stop: the turn onto retrograde first (`turnTime()`, from the thrusters' real turning rate; she coasts all through it), then the burn at full drive (`mainAcc()`). It calls FLIP AND BURN when that reaches the range, BRAKING once the nose is round, OVERSHOOTING when it is too late; inside 2 km and under 20 m/s it is `arrivals` + 1 and `onArrive` (the career's `transit` step reads `arrivals`). Also the heat, radiators, Δv and point defence lines, and `say()` messages. |
| `src/carrier/targeting.mjs` | `Targeting` (`G.targeting`): the contact layer and the target, one for the fighter, every helm and a manned turret (design/PLAYABLE.md, "Seeing the others"). `contacts(seat)` reads only the generic lists (`fleet.foes()`, the fleet's groups, the bandits and raider when there is no fleet, the host, the mission's things by `markOf`), so a new enemy kind shows up without changes. `key(code, mode)`: T next foe (Shift back), Y next of ours (own flight first), B nearest the nose, U the last attacker; Esc clears (its own listener). `draw(g, w, h, camera, o)` the marks (ours green brackets, foes red diamonds, objectives gold; shrink and fade past 10 km; the nearest six off screen as edge arrows), the target's box, range, closing, hull once scanned and the lead pip; `radar(…)` the cockpit NAV plot. Hits on you (`guns.fighterHit` wrapped, the bus's `hit`) blink 2 s and set U. Reads only: no random numbers, no state changed. `info()` for scripts. |
| `src/carrier/contacts.mjs` | `Contacts` (`G.contacts`, `__carrier.contacts`): the far raid's track and the CIC's calls (see "A raid seen coming" above), the card `#c-contact`, general quarters on your order (Y), time compression (`WARP`; `steps(real)` for `main.mjs`, `key(code)` for `,` `.` `Y`), `spokenRange`, `spokenSpeed`, `spokenTime` (a call's words), `info()` for the console. Listens to `raider-turnover`, `raider-overshoot`, `raider-arrived`. Draws no random numbers. |
| `src/carrier/gload.mjs` | `GLoad`: what g does to a fighter pilot. Past `tolerate` g the strain builds (slower on the couch's juice, which runs out), the view greys from the edges (`#c-gveil`, only from the cockpit), and at full strain she blacks out: `fighter.mjs` gives her no hands until she comes round. Hard burn (Shift with W) runs the drive past its rating (`flight.mjs` `boostK`, up to `fighter.g.boost`). The cockpit HUD shows HARD BURN, JUICE and the strain. |
| `src/carrier/newton.mjs` | `Rigid` (mass, box inertia, velocity, spin), `Thrusters` (each one pushes from where it sits; `allocate` fires the ones that help), `Helm` (the carrier's controls and flight assist: OFF / ROT / FULL, X for all stop; `ref` is the velocity it counts as rest, `tau` how hard it assists and the fastest turn it allows; the fighter flies on flight.mjs instead), plumes (`updatePlumes(list, time, gas, dt)`: the short cone at the nozzle, and with `gas` (gas.mjs) the exhaust thrown out). |
| `src/carrier/flight.mjs` | `Flight`: how a fighter flies, ported from the Fighter Sound Lab. Newton only: no drag, no top speed, no drift kill. The main drive burns only while `ctl.burn` is held (`drive()`: lights at `rampFrom`, ramps to full, cuts on release; `power`, `spool`, `strain` feed the sound). Thirteen nozzles in four blocks (`noz`), each a valve open or shut with a timer (`openFor`, `valves()`; opposed pairs cancel, a dry tank shuts them all). `hold(axis)` is the attitude hold: pop, coast, pop to the `aim`, reaction wheels trimming the last 2°. Finite `prop` (main, rcs) burned through `isp`. It flies from a control frame (`controls()`: burn, retro, slide, turn, mouse, stick, or `aim` for an AI), so an AI pilot flies the same ship. `carried()` is a step while flight control or the launch lane moves her. Damage comes in through `harm` (fighter-damage.mjs sets it, then `harmed()` works out `cap` again): `drive` scales the drive's push (0: it will not light), `blocks[i]` each jet block's nozzles (`n.k`; 0: its valves never open), and `leaks` (`leak()`: gas out of a holed tank drains it and pushes her from the hole, so she turns). `harm` null is a whole fighter (the bandits' always are). Every number is the layout's `fighter.flight`. |
| `src/carrier/fighter-damage.mjs` | `FighterDamage` (`guns.fdmg`, made in `main.mjs`): your fighter's parts and what a hit on each does (ROADMAP phase 9 session 2; the layout's `fighter.damage`). The parts (cockpit and canopy, drive, propellant tank to port, jet gas tank to starboard, the bow, stern and two wingtip jet blocks, two radiators, the chin guns) are boxes, balls and cylinders in her frame, each with its own health, their shares adding up to `weapons.fighter.hull`. `hit(p, dmg, { dir, crash, blast })` (from `fighterHit`): a shot lands on the first part along its line in her frame (what it cannot take goes on along the line, `pass` of it), a missile's burst on the part nearest and the rest by share and distance, a crash on the part struck and the rest by share; the cockpit is armoured (`armour`). `total` is `guns.fhull`; `dead` (cockpit gone, nothing left, or no drive and `dead.jets` jet blocks out) is `fighter-down`. `apply()` puts it into her Flight's `harm`: drive thrust (and each lost radiator takes `radiator.drive` off it), jet blocks, tank holes leaking (`leak`: kg/s and the gas's speed). `gunsK` jams the cannon (fighter-guns.mjs: one barrel under `guns.one`, none under `guns.jam`), `cracked` / `flicker` the canopy and HUD. Seen (Math.random, private scratch): `seen()` a small blast at the hit (hitfx.mjs `hullBlast` in her frame) and a decal laid onto her model (`decal()`: a 7×7 grid cast onto the mesh the hit meets, three-mesh-bvh, parented to that mesh; a scorch, a hole, a big hole, or a crack on the canopy's glass; `decals` at most); `frame()` sparks off a part under half, embers in a fresh hole, and each tank hole venting (a frosty haze in her frame, gas into space with her velocity), the caution and warning tones (`sound()`, `beep()` on sfx's context, only from the seat) and the lines on the card (`tell()`). `rows()` is the cockpit's damage page. Each fighter keeps her own damage (`obj.userData.dmg`: `parts`, `by`, `harm`, `decals`, `clean`), as she keeps her tanks: `attach(obj)` points it at the one you board (from `cannonFrame` and the fighter seat's `board`), so a parked fighter keeps her holes and decals until she is mended. For fighter-repair.mjs: `mend(st, part, hp)`, `seal(st, part, hole)`, `whole(st)`, `mended(st, { glass })`, `unglaze(st)` (the canopy's cracks off), `plate(d)` (a hole decal turned to a welded plate: the atlas is 3×2, the third column the plate and the big plate), `platedAt(obj, at, n, size)` (a plate where there is no hole drawn), `scrap(obj)` (a wreck: her state goes with her). `reset()` mends whichever fighter you are in at once (tests). `__carrier.guns.fdmg`: `hits`, `rows()`, `k('drive')`. |
| `src/carrier/fighter-repair.mjs` | `Repairs` (`__carrier.repairs`, made in `main.mjs` when the layout has `fighter.repair`; ROADMAP phase 9 session 3): a damaged fighter on her pad is mended by the hangar's crews, and cannot launch until they are done. `frame(dt, f, walker, mode)` starts a job for each damaged fighter on a pad (`start(i)`: a task per damaged part, in `order`, each `min + per[does] × health lost + hole × tank holes` seconds; outside parts to the drones, `inside` ones to the deck crew), gives free drones and hands the waiting tasks (`assign()`), flies the drones, times the crew, does the work (`work(t, w)`: holes sealed in turn, health back as it goes), and `finish(job)` (whole, tanks topped up, the board says cleared). It sets `fighter.held` (why she may not launch, for the seat) and `fighter.refuelHold` (no refuelling while a tank leaks). The drones (`drones`, racked in the hangar's walls: `rackMesh`, `droneMesh`) fly Newtonian and seeded (`fly`: a braking profile, capped thrust), up to a lane, along it, and down; `standoff()` finds where one holds off the work (out from it, swung round it, then closer, clear of the gangway, the boards and every fighter's parts as boxes, `fighterSolids()`, the radiators folded: `foldMats`, `onHer`, `unfold`), with a way in from the side (`via`) when something overhangs. The deck crew (`hands`, suited, from `crew.posts`) go along the gangway and her spur (`way`), timed by length over `speed` (floating.mjs's travel uses Math.random), and work in a foot restraint by her flank. You can help: a use on each drone's part (`useFor`: hold E with the welder and plates, `help` times the drone's rate). Seen (Math.random): the drones weld as your welder does (`weldLook`: the hole's decal turned to a plate, a bead creeping round it and cooling, `weldTick` sparks and flash, an arc light, in bursts); the crew's sparks from inside her (`zapTick`) and the canopy up for the cockpit; the pad's board (`drawBoard`: each part's health, what is being done to it and the time left, NO LAUNCH UNTIL CLEARED). `info()` for tests. |
| `src/carrier/carrier-damage.mjs` | `CarrierDamage` (`__carrier.parts`, `ship.parts`, made in `main.mjs` when the layout has `integrity.parts`; ROADMAP phase 9 session 4): the carrier's outside parts, each with health 100 and a consequence. `radiator` (plant.mjs's own panels: `hp` reads and writes their `health`), `rcs` (each manoeuvring cluster's three thrusters: `t.dmg`, which integrity.mjs `systems` takes the lower of with the compartment's), `turret` (`t.out`: weapons/turrets.mjs will not turn, hoist or fire it), `pdc` (the gun's own `hp`), `door` (each bay door: under `jam` it is jammed where it stands, doors.mjs `jam`), `bearing` (each drum's, hit through its hub ring: `shudder` on the drum half, which drum.mjs `drumsFrame` wobbles). `at(q)` is the part a raider's shell meets first (weapons/projectiles.mjs `hitsCarrier`: a turret, gun mount or cluster stops it; a radiator is holed and it goes on), `doorAt(q)` a bay door in the hangar's wall, `hit(p, hp, q, dir)`, `blast(q)` a torpedo's warhead on every part near it, `hub(half, damage)`, `spot(id, q)` (where the bandits struck a gun). `frame(dt)` (after plant.mjs): each consequence, and `leakPush`: the gas out of each open hole in a propellant tank pushes her at the hole (`leak.ve`), straight onto her body, so the helm's assist spends the thrusters holding her. Seen (Math.random): scorch on her skin (`marks`), sparks off a badly hit part, coolant weeping from a holed radiator, a frosty jet off a holed tank; `plate()` is a drone's welded plate over a hole in her skin. `rows()` for the status board. `skinNormal(L, q)` is the way out of her boxy hull at a point. |
| `src/carrier/carrier-repair.mjs` | `HullRepair` (`__carrier.hullRepair`, `ship.repair`; integrity.mjs's old drones step aside for it): every hurt part and open hole is a job (`scan()`), taken in `order` (a holed tank first, then holes into rooms with air, a jammed bay door, the thrusters…; the worst first within a kind) by the drones (outside: her skin, radiators, clusters, gun mounts) or the damage control parties (inside: a bay door from the hangar, a turret from its hoist trunk, a bearing from the spine, a hole between compartments). The drones (`integrity.drones.count`, none while the drone bay is wrecked) are real: out of the bay's hatch (`parts.drones.exit`), round an ellipse that clears her hull and spread radiators (`route`, `envelope`), along her and in to `standoff` off the work, Newtonian with a braking profile and slowing at each corner (`fly`); a hole in a drum is reached through the sleeve's open end. They weld in bursts (hitfx.mjs `weldTick`) and leave a plate on her skin. The parties are timed (`setup` + their way's length at `speed`) and appear at the work, suited, in foot restraints (`arrived`; `?crew=0` keeps the timing without them). A part's health climbs as the work goes, at the rate that finishes it on time; a hit while it is being mended adds work (`hurt`). You can do any inside job: a use at each (`spotFor`), hold E with the `kit` (the tool kit) for `help`, alone or with the party; a hole into a room you plate as before. `board()`, `rows()`, `info()` (`log`: what was mended, by whom, when). |
| `src/carrier/blaze.mjs` | `Blaze`: fire, smoke, sparks, powder, vapour and droplets in one parent's frame (two point pools: `glow` additive, `haze` blended), each particle dragged toward a `wind` and rising along +y by `rise` (0 where nothing weighs anything); `Blazes` (`C.blazes`, main.mjs) makes one per parent on first `in(parent)` and runs them. Colours are written in linear light (soot very dark), sparks and droplets capped in pixels so they never balloon in your face. Same NaN rules as gas.mjs. |
| `src/carrier/hitfx.mjs` | What damage looks like, as recipes over `blaze.mjs`: `hullBlast`, `ventOut`, `breachIn` (integrity.mjs), `fireTick`, `sprayTick`, `weldTick`, `jetTick`, `zapTick` (damage.mjs and integrity.mjs). Math.random only; a rate keeps its fraction in the caller's `acc`. |
| `src/carrier/gas.mjs` | `Gas`: gas in vacuum, one particle pool of shader wisps (warped-noise filaments), additive, no drag, white to blue to violet as it cools, `emit()` and `nozzle()` (the carrier's thrusters, through `updatePlumes`). `DriveFx`: a fighter's drive and jets seen: the flame mesh, core and halo sprites, the gas poured out of the flame, a glint at each valve and a frosty burst per pop. Keep its shaders NaN-safe (no `pow` of a negative base, `1 - u` clamped, no normalize of a zero vector): one NaN pixel under the bloom blacks out the frame. |
| `src/carrier/flight-audio.mjs`, `dsp.js` | `FlightAudio`: the fighter's sound, all live DSP, no files. `dsp.js` holds three AudioWorklet processors (copied from the lab as is): `engine` (the drive, its wub, and `prime`, the unlit spin-up that is the power-up), `jets` (one voice per block), `body` (the airframe's groans and chatter, the cockpit's bed and events; breathing is off and stays off). Fed each frame from the `Flight`; events for ignition, cutoff and cooling ticks, the refuelling pump, and the "Alive" ambience. Through the helmet chain (low shelf, 190 Hz peak, a short metallic room). It shares `sfx.ctx`. The settings at the top of the file are the lab's signed-off defaults. Over the lab's engine, the turbopump (`spool`, spool.mjs `SPOOL.fighter`) spools up with the burn and winds down after it; `driveFail()` is W with her drive out. |
| `src/carrier/spool.mjs` | `Spool`: a main drive's turbopump spooling, the event of lighting it, shared by the fighter (`SPOOL.fighter`, in the helmet) and the ship you are aboard (`SPOOL.ship`, in ambience.mjs). `frame(dt, target, level, lit)`: `spin` climbs toward `target` over `up` s and falls over `down` (slower as it winds out); a whine (three partials through a band) rises from `lo` to `hi` Hz with it, and a deep tone (`wubF` Hz) throbs, its throb's rate rising from `wubLo` to `wubHi` Hz, so it goes wub… wub… wub-wub-wub as she spools and slows as she winds down. Both are loudest while the spin changes and settle to `run` of that once steady. With `thump`, `lit` turning true is an ignition thump and a roar swelling in, turning false a valve's clunk. `fail()` is a try that does not catch (kicks, stutters, dies), `reset()` silence, `info()` its state. Tune by ear: `whine`, `wub`, `run`, `up`, `down`, `thump`. The burn itself, aboard a ship, is `SHIP_BURN`: the fighter's own `engine` worklet (dsp.js) with a bigger `size` (deeper), fed by ambience.mjs from the spool's spin and the drive's push, at `gain` near the helm, louder toward the machinery. `loadDsp(ctx)` loads dsp.js once for both. |
| `src/carrier/status-calls.mjs` | `StatusCalls` (`__carrier.status`): the ship's automated voice (`ai`) on what breaks and comes back, raised on the change from state other modules keep, each with a short synthesised tone first (`tone()`: falling for lost, rising for back, a low buzz for a refused drive; `TONE.level`). Aboard: `drive-offline` / `drive-restored` (integrity.mjs `driveFactor` 0 or not: hurt, or no power), `power-lost` / `power-restored` (`ship.power`), `tank-leak` (plant.mjs `leaking`), `jets-degraded` (a manoeuvring cluster under `JETS.bad`; whole again over `JETS.good`). In your fighter, on the radio: `fighter-drive-offline` / `-restored`, `fighter-leak` (propellant or jet gas), `fighter-jets` (fighter-damage.mjs `harm`). W pressed at the helm (not while her berth carries her) or flying the fighter with the drive out says "Main drive offline." once per press (the call's `again` keeps it from nagging) and the pump kicks and dies (`Spool.fail`). Nothing for the first `SETTLE` s of a page (her state put back at load is not news). Listens only: no seeded randoms, no change to how she flies. The lines are not recorded yet (subtitles; `node tools/voices.mjs --list`). `log` is what it said. |
| `src/carrier/rescue.mjs` | `Rescue` (`G.rescue`, `__carrier.rescue`): a craft out to your fighter when she is short of gas, or shot dead in space (`disabled()`, from `fighter-down` in main.mjs: `fighter.disabled`, hands off; a tug already out goes on and brings her in, a tanker out goes home and a tug follows, `queue`; otherwise a tug launches by itself, `call('tug', true)`). A tumbling fighter (`tumbling()`, spin over `grab.spin`) is grappled first: the craft holds off her centre along a fixed line, puts a line on her (`grab()`, state `grab`) and despins her (`lineFrame`) before coupling. The craft are `rescue-craft.mjs` (`craftMesh(kind)`: a working spacecraft, a cab with windows and lights on an open truss, the tug with its tow frame and outrigger engines, the tanker with its foam tank and hose boom; `craftThrust`). From the cockpit (`seats/fighter.mjs`), 1 calls a tanker and 2 a tug (the same key again recalls it). `call(kind)` takes the one of that kind off its stand on your side of the hangar (`spot()`, from `C.craft`; with no stands in the layout, one built on your empty pad, `padSpot()`), lifts it to its ride height and runs it along the hangar on its jets to its door (`legsOut`, `legFrame`: eased legs, its quads puffing as it starts and stops), nose out, and out through the door (`launchFrame`), then flies it Newtonian (`steer()`: the velocity it wants on a braking profile, flip and burn on its main drive, the rest on jets; `profile` plans the last stretch at the jets' rate) round the hull a slice at a time (`detour()`, from `fighter.hullSpan`) to its station off you (`out` → `dock` → `makeFast`). The tanker runs a hose to her port and fills her tanks (`fuelFrame`; the hose breaks if she drifts off). The tug holds her on a rigid tow bar (`towFrame`: a rope cannot brake her), her swing across it damped, and tows her to the landing gate, where `letGo` hands her to flight control. Then home to the gate off its own stretch of door at its ride height, in through it (the tug stern first, so it parks nose out), along the hangar and down onto its stand, where it stays (`stowing`, `legsIn`, `inFrame`); recalled while still in the hangar, it goes straight back to its stand. Its quads puff for whatever its jets give (`jets()`, puff.mjs). The flying helpers (`launchFrame`, `steer`, `detour`, `gateOf`, `shipVel`, the legs) take the carrier from the constructor's `C`, `body`, `scene`, `doors` and `her()`, so `Tow` (tow.mjs) reuses them for the cutter's tug. Your hands are off her while towed (`fighter.towed`). `mark()` is the cockpit's cyan marker, `prompt()` the HUD line. It says `rescue` on the bus and the four `rescue-*` calls. Numbers in the layout's `fighter.rescue`. Not solid to your fighter yet, and invulnerable: nothing shoots at it (ROADMAP phase 9). |
| `src/carrier/rescue-craft.mjs`, `tow.mjs` | Where the rescue craft live, and the cutter's tug. `parkCraft(C, I, c)` (sets/hangar.mjs, the airless hangar of a layout with `fighter.rescue`, so on the carrier's page and on a host built round the cutter alike) puts a stand and its craft, for good, in `C.craft`: a tanker a side forward of the bay doors, fore and aft `PARK.tanker.x` off the centre line, nose aft, clear of the drones' racks and the first fighter's spur; a tug a side aft of the doors, athwartships, nose out to its door (the after crates moved hard against the bulkhead behind them). Each spot is `{ id, kind, side, out, at, q, qOut, qIn, back, exitZ, ride, obj, parent, home }`: it leaves and comes back through its door at `exitZ` (the tanker over the fighters' pads, the tug over a berthed cutter, the end of the door's berth stretch) at `ride` metres up (`PARK.ride`: 11 and 14.5, both under the 18 m door). The craft mesh is the parked one, `userData.live` (not baked), its beacon dark while parked; `craftBounds(kind)` is its box. The tug's nose has a hard-dock clamp (a push plate on rams, two clamp arms). `Tow` (`G.tow`, `__carrier.tow`, the cutter's page, `berth.tug`) extends `Rescue` with the host as the carrier and the cutter as its charge: `send()` (berth.mjs `startTug`) launches the tug off its stand on her berth's side (the other side's if that one is out); it flies Newtonian to `near` metres off her outboard flank (her port side: her docking port faces the gangway in either berth), in on its jets nose to her (`dock`), and makes fast (`couple()`: the push plate `TOW.gap` off her skin at her centre of mass, from her envelope, the clamp's arms drawn to her skin), then `berth.towed()` starts flight control's path with the tug placed on her every frame, its drive lit by her acceleration toward her (`TOW.drive`), its quads by the rest (`TOW.jets`). At the cradle's arms off the door (`berth.offU`) it lets go (`castOff`), backs off `TOW.clear` metres facing her (`clear`), and goes home as a rescue craft does, stern first onto its stand. While it is out or on its way in (`outside`), the berth keeps the bay door open. Bus: `tow` ({ state: launch, coupled, off, home }). Looks only: her motion is the berth's. |
| `src/carrier/fighter.mjs` | `Fighter`: one of the hangar's fighters, flown. `board(i)` (the drive spins up for 3 s; each fighter keeps her own tanks in `userData.prop`), `launch()` (refused while `held`, the reason fighter-repair.mjs gives; `refuelHold` stops the topping up while a tank leaks) (the lift and the run down the lane, in the carrier's frame), `handOver()` (into the world with the carrier's velocity, plus her spin, plus the run), free flight on her `Flight` (`flight`, keys to a control frame in `controls()`, `toggleMouse()` for M), `canLand()` / `land()` (flight control's path round the hull to the pad, clearing the hull's lofts: `hullSpan()`; she goes back into `berth`, the group she was parked in), `wreck()` and `salvage()` (a crash that finishes her: see `weapons/`). She launches and lands on her pad's side (`out`, -1 port, +1 starboard, from the pad's yaw); `fighter.launch.clear`, `launch.wings` and `landing.gate[0]` are distances out from the centre line, the pad turning her round and the tanks topped up (`refuelT`), `leave()`, and the cockpit or chase camera. `debugRefill()` is T, only with `?debug=1`. Her drive and jets are drawn by `fx` (gas.mjs `DriveFx`) and heard through `audio` (flight-audio.mjs). |
| `src/carrier/collide.mjs` | `Collisions` (ROADMAP phase 6): the fighter you fly against the ship, no physics engine. What is solid: every opaque, shown mesh of `C.exterior` (hull, fittings, island, spine, struts, turrets and their guns, radiators; glows, plumes and the approach lane's rings are left out), each with a bounding volume tree over its own triangles (`three-mesh-bvh`, vendored in `vendor/three-mesh-bvh/`, `indirect` so the drawn geometry is untouched) and tested in its own frame as it stands, so a turret training or a radiator folding is solid where it is; the hangar from inside (`hangarSolid`: floor, deckhead, end walls, and side walls solid from both faces but for each bay door's opening, from the floor up as far as the doors are open, `doors.k`); and the parked fighters as balls. What hits: her balls (`fighter.collide.spheres`, her frame), each swept from last frame to this one relative to each solid, in steps of half its radius, so 150 m/s does not pass through a plate. `resolve()`: back to where she first touched, an impulse there along the normal (`bounce`) and against her slide (`scrape.mu`), off her centre of mass so it spins her, with the surface's own velocity taken from where that point of it was last frame (a turning carrier's bow swinging into a fighter at rest hits her). Under `scrape.speed` it is a scrape (sparks, a shudder); over it she (`fighterHit`, with the surface's normal: fighter-damage.mjs puts `crash` of it on the part struck and the rest over her whole airframe) takes `damage.k × (speed − scrape.speed)²`, and from `hole.speed` up she holes what she hit (`integrity.arrive`, short and shallow). Says `fighter-contact` on the bus. Made at the end of `main.mjs` once `C.exterior` is gathered; `frame(dt)` runs right after the carrier's `updateMatrixWorld`. `__carrier.collide`: `stats`, `hits` (the last fifty), `solids`. Not solid yet: the drums (inside the sleeve), the gangway and pads, the airlock door; only the fighter you fly hits anything. |
| `src/carrier/fighter-model.mjs` | `loadFighterModel()` loads `assets/carrier/fighter.glb`; `swapFighters(C)` puts a copy on every hangar pad in place of the code-built Wrens, each with its side number. At load the model's dark `CanopyGlass` is swapped for real glass (its flat bottom cap dropped, or it is a band across the view from the seat) and `HudGlass` for a near-invisible additive combiner. A copy carries what `fighter.mjs` and `ships.mjs` expect (`canopyHinge`, `wingFolds`, `plumes` and `halos` (empty), `eye`, `nozzle`), plus `gear` (`setGear`), `strobe`, `screens` and `hud`. `?fighter=code` keeps the old Wrens. |
| `src/carrier/approach.mjs` | `Approach`: the lane of light rings off the bay, on the line through your pad and on its side (`setPad(z, out)`), in the carrier's frame. `frame()` works out `state` (metres out, metres off the line, closing speed, the speed wanted there, and the `call`: `lane`, `line`, `slow`, `fast`, `good` or `catch`) and colours the next ring. On `catch`, `main.mjs` calls `fighter.capture()`. |
| `src/carrier/cockpit.mjs` | `Cockpit`: the three screens drawn onto the model's screen quads (THR thrusters, NAV plot, APP approach) and the HUD canvas over the view (`#c-fhud`): nose, pitch ladder and course against the carrier's deck, speed, the fuel and jet gas left (amber under 15%, red when dry, and a centred RCS DRY / FUEL DRY warning), range and closing, the hold and g, the drive's bar, the lane's needles and call, and the markers (prograde, retrograde, the aim's amber diamond, where to fly). Once she is hit the right screen shows DMG instead of APP (out of the lane, or for 6 s after a hit: `dmg()`, her parts from above coloured by health and what is wrong, from fighter-damage.mjs `rows()`), dead jet blocks and a dead drive are red on THR, what is out or leaking is listed on the HUD over the seeker line, and a cracked canopy makes the HUD flicker. From the chase view, only the markers and the call. |
| `src/carrier/cutaway.mjs` | Orbit camera. The clipping planes are in the ship's frame and follow her as she turns. The levels are the whole ship, one per deck, and lengthwise. `follow` (a function giving a world point, or null) keeps the camera on someone; `closeIn()` brings it 28 m off them the next frame. |
| `src/carrier/screen.mjs` | `Screen` (`G.screen`, `__carrier.screen`): what is on screen in each view and the drawers the rest lives in (design/PLAYABLE.md step 1): the drawer buttons (`#c-drawers`: crew needs C, crew list N, ship status I, keys ?), body classes that `carrier.css` reads, the first-time keys flash, the map's pause band (`#c-paused`) and `radio(who, text, col)`, an order's reply (`#c-ack`), all on wall-clock deadlines so they behave at any frame rate. Reads only. |
| `src/carrier/ship-view.mjs` | `ShipView` (`G.shipView`, `__carrier.shipView`): the ship view over the cutaway (design/COMMAND.md phase 3). Every one on the roster as a dot in their department's colour (`#c-dots`, placed every frame; on a deck's level only that deck's people), the list by department and the other ship's people (`#c-roster`), the card of the one picked (`#c-person`: name or post, department, job, where, doing, watch; Go into them, Follow, Let go). `follow(key)` sets the cutaway's `follow` and its deck's level. Keys: F follow, L let go. It reads the roster twice a second and changes nothing aboard. |
| `src/carrier/roster.mjs` | `Roster` (`G.roster`): who is aboard, read from the systems that draw them (career.mjs `people`, the officers, aboard in free roam too; watch.mjs `posts`, or a routine-less ship's `crew` by `m.spec`; life.mjs's keepers) and the player's career's people on another ship (`K.everyone`). An entry's `key` (`officer:<id>`, `post:<station index>`, `keeper:<room>`, `pilot:<craft id>` for the map's fighter pilots, fleet.mjs) is the same on every page. `seat`: the helm (the carrier's helmsman, a small ship's hand on `helm`), the gun (a small ship's hand on `gun`). `whereOf`, `doingOf`. The drums' off-watch hands (hands.mjs) are not on it: they are drawn only round you. |
| `src/core/crew/` | **The crew as Sims** (design/COMMAND.md phase 6), no three.js, no DOM. `needs.mjs`: `NEEDS` (sleep, food, hygiene, company, fun, fitness, stress shown as "Calm", health; each its decay an hour), `DECAY` (× on watch, at quarters, asleep), `urge`, `CRITICAL`, `MOODLETS`, `EMOTIONS`, `moodOf`, `happinessOf`. `traits.mjs`: `TRAITS` (sixteen; three each, never two opposites), `rollTraits` and what a trait does to decay, liking, moodlets and learning. `offers.mjs`: what each room offers (`BY_USE`, `BY_ID`, `BOUGHT` by kind), each offer's `gives` a ship hour, `cap` at once, `when`, `coach`; `offersOf(room, kind)`. `sim.mjs`: `CrewSim(D, { W, L, kinds, state, ship })`: `step(t, { gq, flying, you })` in ten-minute steps (up to three days caught up), the watch bill (`dutyOf`, `sectionAt`), the counted groups' shares and the named people's free will (`score`, `choose`), room (`supply`, `served`, `shortages`), `event` (hit, stood-down, landed), `credit` (what you did as them), `recruit`, `assign`, `name` (a nameless person you went into), `buy`, and for the panels `person`, `dept`, `jobs`, `needsAll`, `aboard`. Its own dice in its state (`s.rs`). `bought.mjs`: `loadKinds`, `sparesOf`, `instantiate(T, room)` (a kind's spots from drum terms into that room's frame), `nameFor`. |
| `src/carrier/crew-life.mjs` | `CrewLife` (`G.crew`, `__carrier.sims`): the sim aboard. Steps it on the routine's clock every half second with general quarters, the fighters out and who you are in; passes on `hit`, `landed`, the stand-down and life.mjs's `task`; keeps it in the voyage (`voyage.crew`, every 10 s and on `pagehide`). `buy(kind, room)` and `fit(b, live)`: the room's name, use, furniture (`C.furnish`, `sets/bought-sets.mjs`) and door sign, and its life (`life.add`). `decorate(list)` (from roster.mjs `list`): names on the entries and the named with no body (`bodiless`, key `crew:<id>`). `who()` names a nameless person you go into. In a named person: `#c-needs`, and a use in each drum room that offers something (`giveUses`, `best`, `actFrame`: ten seconds held for an hour of it, `sim.credit`). `bars(needs)` draws needs as bars. |
| `src/core/prize.mjs` | **Boarding and prizes** (design/COMMAND.md phase 9), no three.js: `PRIZE` (the docking catch, the cheap model's dock and fight), `dockPose(Lc, Lp)` (the cutter's frame in the prize's, port to port), `fits`, `placeFor(Lp, H, { free, envelopes, taken })`, `partyOf`, `defendersOf`, `crewFor`, `takeCrew(sim, need, why)`, `CheapBoarding` (the fight in rolls of a second, plain JSON state in `voyage.prize.fight`). |
| `src/carrier/docking.mjs` | `Docking` (`G.docking`, the cutter's page, with `voyage.prize`): the prize built beside her (`buildCarrier`, decks hidden), tumbling by `rec.w`; the helm's `ref` hers within `NEAR`; the crew pilot's approach on the order `dock` (round, stand off, in); the catch (`PRIZE.catch`), the clamps, `rigid` and `hold()` (main.mjs's tick); `board()` across, `castOff()`, scuttle's `blow()`; `#c-prize`. |
| `src/carrier/boarding.mjs` | `Boarding` (`G.boarding`, the prize's page, `?board=`): her hostile crew (NoRoutine's) and the party in her airlock; sight and hits in the deck's plane (`clear`, `way`, `nextToward`), the defenders' and party's brains, your rifle (`youShoot`, recoil adrift), down and adrift bodies, `seizeFrame` (E at her helm), `key` (1 claim, 2 scuttle), `back()` to the cutter docked, the fight's state saved to `voyage.prize`; `#c-board`. It deals its bodies seeded dice at the start so a scripted fight repeats. |
| `src/carrier/crew-panel.mjs` | `CrewPanel` (`G.crewPanel`): the crew panel in the ship view (`#c-sims`; C opens it, R brings recruits, heard by its own keydown listener since C and R are held keys for the helm and fighter): Departments (each by section: aboard against complement, tired, happy, trained; the whole crew's needs), Jobs (short of hands, of training, rooms too full, needs nothing meets, keepers without a room), Recruits (department, job, section, "Give them the job"), Rooms (resources, a spare room, each kind with its cost). `card(e)` is `ShipView.extra`: a named person's mood, needs, moodlets, traits, history; a nameless one's group. |
| `src/carrier/sets/bought-sets.mjs` | `furnish(C, I, r, open, { live })`: the furniture of a room you buy, by kind (`SETS`), on the drum room's frame; `live` (bought while its segment is up) gathers its spots again (drum.mjs `collectSpots`) so the hands use them. |
| `src/carrier/ram.mjs` | `Ram` (`G.ram`, `__carrier.ram`, a frigate's page with a `collar`): the Shrike's breach flown by hand (design/HOT-WORK.md D8). Builds the Kiln ships adrift from the fleet note (`fleet.kiln`, kiln.mjs `near`), runs the collar out inside `RAM.arm` m (fittings.mjs `goal.collar`), the card `#c-ram`, and on the collar's mouth meeting one's box `hit(t, speed)` by `BREACH.ram`: the voyage's prize record (`kiln`, `breach`, the fight with the knocks), `hold()` clamped (main.mjs's tick), `key('KeyE')` into a Cleaver's fight with `hostOut`. Rolls no dice. |
| `src/carrier/possess.mjs` | `Possession` (`G.possession`, `__carrier.possession`): going into someone (`into(entry)`: their body hidden, `m.possessed`, which watch.mjs and life.mjs leave alone; you where they are, or in their seat; `ship.suit` as they are dressed; a crew pilot flying a plan is stopped: you take the controls), `back()` (Backspace: the last person), `letGo()` (out of the seat without leaving the ship view, then their body where you stand: they walk back to their spot in the same room, else go back as soon as you can't see them; `frame(dt)`), `look()` for the arms. Someone aboard another ship: `cross` (main.mjs). A fighter pilot of the map's flights (`e.craft`): `G.fleet.board`, and Tab out of her swaps her back (`swapOut`); `resume()` re-boards her. `info()`. |
| `src/carrier/space-map.mjs` | `SpaceMap` (`G.space`, `__carrier.space`): the space map (design/COMMAND.md phase 4; since PLAYABLE.md step 3 the 3D world itself): its camera (orbit, pan, an eased zoom 30 m to 400 km, `focusOn(id)` glides over and follows) is put on the game's by `place(camera)` and main.mjs `drawSpace` renders the scene from it every frame, paused or not; a clear canvas over it (`#c-map`, the bar `#c-mapbar`, the card `#c-mapcard`, the orders `#c-mapnow`) draws names, icons past `MODEL_PX`, trails, drive glows, brackets, plans and the move disc (Shift and the mouse: height; `armAt`). `steps(real)` is its pace for `main.mjs` `frame()` (paused, ¼, ½, then contacts.mjs's warp), `key(code)`, `draw(real)`. `planOf(u)` is a unit's plan run forward (cached half a second; the carrier's from the crew pilot's leg). The card: the carrier, a flight, a cutter, a foe or the list; its buttons call fleet.mjs's verbs; digits 1 to 9 pick a ship from the list. `moorings()` dashes the layout's moorings (a frigate's berth) on her plane when the view is within 4 km. **One outside view** (design/COMMAND.md step 10): `outside()` is true on the map or with her cut open, and the pace (`steps`) and Space hold in both; `enter(pose)` takes the ship view's camera back as you wheel out of her; `cutDraw(real, camera)` draws her plan, the rings and the orders over the cut (the canvas `.thru`, so the mouse reaches the cutaway), `cutOrder(x, y)` is the right click's move order there, `closeFrigate()` opens a frigate's card on her crew when you wheel in close. **Orders at the mouse** (30 November 2026): a right click on a foe with bombers or a ship that can board picked opens `#c-mappop` there (`foeMenu`: her parts to strike, Attack, Breach or Board, or "stay on her, breach once she is adrift": fleet.mjs `boardNow` turns the attack into the breach the moment her drive is out); while an order is armed, hovering a foe or a point shows `assess()`: the range and time, the gas it leaves (bingo, no tanker out) and the odds (Σhull × Σdps, ours over theirs, `foeStrength`). main.mjs `outside()` hands the camera between the two on the zoom (`OPEN`: in at 1.15 of her length, out at 1.5), `drawCut` draws the ship view while time is stopped, and Tab goes person, outside (as you left it), person. Changes nothing itself. |
| `src/carrier/fleet.mjs` | `Fleet` (`G.fleet`, `__carrier.fleet`): the ships on the map, cheaply (see its header). `units()`, `unit(id)` (`carrier`, `red`, `blue`, `gold`, `green`, `cutter-<berth id>`; `FLIGHTS` deals each side's pads in threes, `FLIGHT_SIZE`), `craft(id)`, `foes()`, `order(id, step, { then })` with steps `move` (`at`), `attack` (`foe`), `escort` (`of`), `launch`, `recover`, `hold`; `setWeapons(id, state)`, `drop(id, i)`; `frame(dt)` (after contacts in `tick`; returns at once until something is ordered); launch and recovery through her side's bay door (`openBay`, `bay`: it shuts only what it opened); `fight(dt)`; `pilots()` (roster entries `pilot:<craft id>`), `canBoard`, `board`, `swapOut`, `crewOf`, `crossTo`; `roundHer` (a cheap ship's route round the carrier's hull, pilot.mjs `route`); `drives(dt, time, fx, puffs)` (main.mjs, each frame: a map cutter's drive and jets, worked out from her change of velocity and spin, lit with newton.mjs `updatePlumes`); `Craft.mid` (where she is drawn: her centre of mass). Draws on its own seeded numbers (`rand`), never the page's. A cheap fighter keeps `prop` and `gas` (shares of her two tanks); the tankers are units `tanker-1` and `tanker-2` (`kind: 'tanker'`), and a bingo flight's `refuel` step (`of` a tanker) is flown by `tankers.mjs`. |
| `src/carrier/tactics.mjs` | How a ship fights when her drive pushes only along her nose (design/TACTICS.md), for both sides: `thrust` (the drive along the nose, the jets for the rest), `chase` (to a point that moves, never "there"), `dogfight` (a fixed-gun fighter's moves; state in `s.df`), `stopSpeed`, `flipTime`, `turnTo`, `leadPoint`, `underGun`, `hitChance`; the numbers `PASS`, `THREAT`, `BREAK`, `JINK`. No scene; the only random numbers are the caller's. |
| `src/carrier/skirmish.mjs` | `Skirmish` (`G.skirmish`, `__carrier.skirmish`): the cheap fight seen (design/TACTICS.md §6). `shot(…)` a burst of tracers (from a model's turret muzzles when `mesh` is given), `aim(mesh, target, dt)` trains a model's turrets, `boom(p, { size, v, kind })`, `hit(p)`, `frame(dt, camera)` in `tick`, `view(camera)` before each `puffs.flush()`, `overlay()` for the map. One streak pool, one particle pool, one debris mesh; `Math.random` only, no lights. |
| `src/carrier/tankers.mjs` | `Tankers` (`fleet.tankers`): jet gas on the map and the two tankers as units (design/PLAYABLE.md, "Gas for a whole fight"). `burn(c, g, ph, dt)`: a cheap fighter's gas, `GAS.fight` kg/s while fighting (`g.engaged`), less as she turns or holds, then her propellant at `flight.cross` times through the crossfeed. `frame(dt)`: bingo at `flight.bingo` (the radio, `g.bingo`: her card and blip amber; under map orders a `refuel` step to the nearest tanker out within `rescue.map.reach` with gas to give, `nearest`, else `recover`), and an escorting tanker's station `rescue.map.behind` m behind the one she escorts. `refuelFrame(g, dt)`: each fighter in turn under her hose (`kinds.tanker.station`), filling at `flow` out of her `load` after `map.hook` s, the rest waiting `map.queue` m off; then on with the plan (`done`). Launch and home are rescue.mjs's own legs, through a `Rescue` of her own (`hand`: `launchFrame`, `gateOf`, `startLanding`, `landFrame`); refilled on her stand after `map.refill` s. `lend(fighter)` hands one to the cockpit's 1 (rescue.mjs `call`) and `giveBack` takes her back to her orders. |
| `content/missions/`, `src/core/missions.mjs` | **Missions** (design/COMMAND.md phase 7): one file per patch of space (`index.json`: their `order`, the opening first, and the `costs`). The format is at the top of `core/missions.mjs`: `KINDS` of thing, `OBJECTIVES`, `DOES` (events), `HOLDS` (what a fighter and a cutter carry home), `REACH` and `STILL` (alongside). `Mission(M, s)`: `step(dt, world)` returns what the host must do (`raid`, `say`, `reveal`, `start`, `credit`, `taken`, `home`, `lost`, `survivors`, `sunk`, `done`, `failed`); `list()`, `complete`, `posOf`, `velOf`, `wanted`, `takes`. `checkMission` and `playThrough` are `tools/check.mjs`'s. No three.js. |
| `src/carrier/missions.mjs` | `Missions` (`G.missions`, `__carrier.missions`): the mission aboard. `build()` the things as meshes in `world` (and the yard's `dock` shown only where `dock: true`), `frame(dt)` steps the rules with `rulesWorld()` (ours from fleet.mjs, the foes, `raidOn()`, the views opened, who you are in, the orders given) and does what they hand back (`act`: a raid through `integrity.attack(from, { escorts })`), `draw(real)` the tracker; for the map: `mapDraw`, `orderFor(u, id)`, `thingCard`, `listHtml`, `barText`, `doneWith`, `carrying`; resources: `resources`, `earn`, `spend` (the crew sim's `s.resources`; `HullRepair.stores` pays each job); the burn: `toBurn()`, `bill()`, `burnCard()`, `light()` (pay, `restock()`, `fleet.restore`, the sim stepped a day at a time, `recruit`, `arrive(id)`); `save()` into `voyage.mission`. `holdsRaids` keeps `ship.auto`'s random raids off until the written missions are done. |
| `src/carrier/eva.mjs` | **Space walks from the cutter** (design/COMMAND.md phase 8): `SpaceWalk` (`G.eva`, `__carrier.eva`, made in `main.mjs` on a carried small ship's page with a `dock`; the seat `eva`). `EVA` (the lanyard's length and steps, the puffer, the reel's haul, reach, push, hurt, the lock's cycle and refill) and `LOOT` (each kind's mass, radius and word); `lootMesh(kind)` (also the map's mesh for those kinds, missions.mjs `meshFor`). `buildHolds()` stands rails 12 cm off her real hull round the door and along her flank (`hullNear(p, r)`: the nearest point of her meshes by their BVH, collide.mjs `Solids`), the reel and the gas ring. `goOut(c)` (you, or crew hand `c`), `cycled()`, `goIn(w)`, `home(w)` (a hand's body back at their post); `frame(dt, f, mode)` (after `bump`, in `tick`): the lock, the things adrift, the one outside: `keys()` (yours) or `brain()` (a hand's: pick, go, take, back, stow, home; `around()` over her back), then `step()` (a rail: `nearHold`, `take`, hand over hand, push off; adrift: the puffer, X, the reel's haul), `hull()`, `leash()`, `draw()`. `pointVel(p)` her velocity at a point (her matrix's last step: `prev`, or `before` between frames). `use()` (E: stow, in, take hold), `grab`, `letGo` (G), `stow` (into `voyage.eva[key].hold`), `scatter()` (a test set), `send(c)` (crew orders, 9), `takeOver()` / `handBack()` (possess.mjs), `isOut(c)`, `doing(c)`, `seat(camera)` (the view, the HUD line and prompt, the card `#c-eva`), `sound()` (ambience.mjs `outside`), `cant()`, `info()`. Draws no random numbers; nothing runs until someone goes out. |
| `src/carrier/flightplan.mjs` | `Mover(spec)`: a move as the crew pilot flies it (turn, burn, coast, flip, brake, then the jets), on a point: `step(s, T, vT, dt)` (one step toward a target that may move), `predict(s0, T, vT)` (the plan run forward: path, marks at each change of phase, the legs' times, `eta`), `stopDist`, `flipTime`. `clockOf`, `legsOf`, `PHASE_NAME`. No scene, no random numbers. |
| `src/carrier/hud.mjs` | Where you are, the use prompt, the helm instruments, the cutaway legend. |
| `src/carrier/crew.mjs` | What the crew wear, `OUTFITS`: `duty` (the fitted pressure suit everyone wears outside the drums: dark slate, a collar ring banded in the department's colour with the hood and visor rolled behind the neck, a chest flash; `dutyParts`), `uniform` (the off-duty uniform in the drums: a jacket in the department's colour, `DEPTS`, over dark trousers) and `vac` (the heavy suit, in the airless hangar: dark olive green, helmet, a pack banded in the department's colour; `vacParts`). All three are the clothes of a Rocketbox soldier (`assets/people/Military_*.glb`, by gender) borrowed onto the person by the wardrobe (`dress`, `outfit.from`, `donorOf`) and recoloured there; `own` (the person's own clothes) is the old look, unused. `outfitFor(room)` is what a room calls for. `crewMember(name, dept, {outfit})` (with an `AnimationMixer`; `{suit: true}` still means `vac`; `m.outfit`, `m.hurry` scales the walk, `m.stop()` stops every clip), `placeCrew(C, station, k)` (the cast's `k`th person at a post, in what its room calls for, or the station's own `outfit`), `removeCrew(m)`, `boardCrew(C)` (everyone at once, without the routine), `tickCrew` (a route with `once` stops at its end; a weightless one moves by `floatStep`, floating.mjs). `m.play(pose)` stands them in a pose, `m.clip(name)` plays any clip, captured or weightless. The routine (`watch.mjs`) decides who stands where. |
| `src/carrier/floating.mjs` | The crew weightless. Clips keyed in code on the Rocketbox Biped (`POSES`: each a rotation per bone in the body's frame, applied as if its parent were at rest, `bend` for elbows and knees, `curl` for the fingers; signs in the comment above `POSES`), some over a captured clip's upper body (`RAIL_DONORS`), built per person from its rest pose (`rigOf`, `floatClips`, `keyedClip`). `floatIn(m, room)` makes a crew member weightless in a `float` room, where `FLOATING` turns each standing pose into its clip; `floatStep(m, dt)` moves one along their route the way a person does weightless (`travel()`, the numbers `TRAVEL`): `floatHold` on a rail, `floatPush` off it, `floatGlide` head first, arms forward, `floatCatch` to stop at the next touch point, a stroke of `TRAVEL.stroke` metres at a time; at a route point they rest, and at the end of a `once` route they settle into their work pose (`m.settle`), turned to `m.face`. Since 26 November 2026: the body's pitch and height follow a spring (a catch swings past upright and back, `TRAVEL.spring`, `damp`, `carry`), a long glide rolls a little (`roll`), each person glides at their own pace (`speed`), `m.stroke` overrides the stroke (a drifter crossing open space in one push), `m.stops[leg]` is work at a point on the way (`{ face, pose, secs }`: turned to it and doing it), and someone with their own numbers (`m.rand`) never draws `Math.random`. `footRestraint(m)` puts a stationary worker in the hangar on a post and plate with toe loops. `crewBrace` braces everyone at the call (from the bus's `brace`), and `crewJolt` swings them with a hit. Each crew member is root (yaw) → `lean` (attitude, turning about the body's middle, `HC` up) → the body. `gimbal(C, couch, bake)` swings an acceleration couch round to face the bow while the drive burns (`C.push`). To tune a pose: in the console, `F = await import('./src/carrier/floating.mjs')`, then `F.keyedClip(name, m.rig, keys)` played on `m.mixer`. |
| `src/carrier/hands.mjs` | `Hands` (v2 only; `?crew=0` turns it off): the drums' off-watch hands, from `drum` in `ships/carrier/watches.json`. `frame(dt, you)` every frame, `populate()` every half second: the rooms near you, nearest first, filled up to `max` people drawn (less a reserve for the ring and the lift queues), each room's people seeded from its id and the half hour (`want()`), on the sets' seats and work spots (`I.spots`) or the free floor (`freeSpots()` in drum.mjs), and changed only out of your sight (`roomSeen`, `seenAt`: by room and door, then a camera-space test). `ring()` the corridor's walkers, spawned two segments off and walking toward you, handed from segment to segment (`move()`). `lifts()` the change of watch: queues at the spoke lifts before it (`liftSpot`), the car from the change on; `boardRide()` / `endRide()` put one or two in your car. `callStations()` empties the drums at action stations (people you can see walk out, `evacuate()`), `clearRoom(id)` one room (life.mjs: a fire in it). A room brought to life (`life`, life.mjs) gives its own hands by its period (`handsOf`: `first`, the poses the first ones take, mans a servery before anyone sits) and the spots they keep off (`inWay`). People come from a small pool (`get`, `release`). Since 26 November 2026 (COMMAND.md phase 2) there are up to 30 (`drum.max`, `pool`), a room's people do a round of clips by what they are there for (`act` in `uses`: `ACTS` in crew.mjs), some of the ring's walkers stroll (`ringSlow`), and groups of two or three stand talking against the corridor's wall (`loiter()`, by the hour's `loiter` chance), turned into walkers at action stations. `__carrier.hands.info()`. |
| `src/carrier/crowd.mjs` | **Two tiers of people** (COMMAND.md phase 2). Every crew member made by `crewMember` (but your own arms and the card's figure, `lod: false`) has two looks on one skeleton: the full one (the Rocketbox person dressed by the wardrobe) and the crowd's, one baked `SkinnedMesh` per person and outfit and department (`bake`: the dressed meshes merged in the body's frame, colours sampled from the textures and the wardrobe's recolour worked out on the CPU into vertex colours, one shared Lambert material, `CROWD_MAT`), cached by `crowdKey`. A figure is dressed only when it first needs the full look (`m.want(true)`). `lodFrame(camera, dt)` (main.mjs, every frame, ranking every `FULL.every` s): the nearest `FULL.max` within `FULL.near` m (kept to `FULL.far` once full) get the full look, the rest the crowd's; a crowd figure past `FULL.slow` has its mixer stepped at `FULL.hz`. `m.look` is which. `__carrier.crowd.info()`. |
| `src/carrier/hangar-crew.mjs` | `HangarCrew` (`__carrier.hangarCrew`, `C.hangarCrew`; `?crew=0` none): the airless hangar's crews at work, weightless, each on a loop of ways built from the layout: `tow` (a crate on a line along the gangway and out a spur), `check` (out a spur, a look along her flank, round to her nose, back), `hose` (from a reel by the first spur out to a fighter's flank, held, hauled back), `drift` (across the open forward bay between holds on the bulkhead, the netted crates and the drone racks, in one glide on a lanyard). Who does what is `WORK.own`; the routine's hangar posts are taken into jobs as they come aboard (`adopt`, from crew.mjs `placeCrew`). Pads out flying or under repair are passed over (`parked`, `mending`). Each has its own numbers (`m.rand`), never `Math.random`; `m.stops` on a way are work at a point (floating.mjs `travel`). `frame(dt, drawn)`: heights along the ways, the next job, the crate's line, the hose's tube, the lanyard. `info()`. |
| `src/carrier/traffic.mjs` | `Traffic` (`__carrier.traffic`; `?crew=0` none): people passing along the fixed hull's long passages (`TRAFFIC.rooms`: tunnel, keel, spine, the bow's three, the engineering passage), one per `per` metres, each on a loop along one side and back along the other with now and then a stop at a panel, weightless, with their own numbers. |
| `tools/frame-measure.mjs` | How long a frame aboard takes and how many people are in view (drawn, in view, in the full look or the crowd's), the "Frame rate" way: `measure(label)`, `at(place)` (one of `PLACES`), `all()`. From carrier.html with `&pr=1`. |
| `src/carrier/mocap.mjs`, `wardrobe.mjs` | Copied from the Life Sim game: Rocketbox clips fitted to a person without retargeting, and the wardrobe that borrows one person's clothes onto another and recolours them. Two additions in this copy. First, `tone(body, target)` (you.mjs, for your figure on the card): tints one body's skin (the clothes' and the neck graft's `wSkin`, `wFillSkin`, and the head's skin-coloured texels, not its hair) toward a target colour from the bases kept the first time, and returns the person's own skin colour. Second, a lender marked `plain` (`mesh.userData.plain`, set on the soldiers by `crew.mjs`) has its clothes assigned per connected piece of the mesh by the bones it hangs from (`plainBody`: calves are trousers, the spine a jacket, hands gloves, feet boots, a piece of pelvis and thighs only by its height against `PLAIN_BELT`), not by colour, because their camouflage print looks like skin to the colour test, and the print is flattened in the shader (`wFlat`), leaving folds and seams to the normal map. |
| `outfits.html` | A page for looking at the outfits: the six people side by side in one outfit, one department each, drag to turn. `?outfit=duty\|uniform\|vac\|own`, `?pose=`; `__outfits.show(outfit, pose)`, `.zoom(i, turn)`, `.wide()`. Not part of the game. |
| `tools/slim-person.py` | `python3 tools/slim-person.py IN.glb OUT.glb --keep body,head`: a Rocketbox GLB cut down to the named materials' primitives, its images shrunk with macOS `sips` (colour 1024, normal 512). How the soldiers in `assets/people/` were made from Lab Rat's. |
| `src/carrier/drum.mjs` | The drums (v2 only). `buildDrums(C)`: each half a group spinning its own way; under it `blocks` (the cutaway's view: one InstancedMesh of rooms coloured by use, corridors, belt, spokes, hub) and `segs`, the walkable segments. `segment(C, half, deck, seg)` builds one as an ordinary `Interior` in its own turned frame (rooms by `fit`, ring corridor, doorways and signs, at a spoke the lift and the ladder); `drumWindow()` shows the ones near you; `I.spots` (seats and work spots the sets mark with `userData.spots`) and `freeSpots(I, room)` (open floor) are where `hands.mjs` puts people; `placeInDrum()` puts the camera there, leaning across the crease between segments; `liftCar()` / `liftShaft()` for a ride; `drumsFrame(C, dt)` turns them. `drumOutside()`: each half as seen from outside through the sleeve's open ends (end walls, inner wall, the spokes' lift tubes, the hub ring's armour; from `drum.structure`), drawn when you can see out. In the spine at each drum, a hatch in the floor where you catch the hub ring (`hubHatch` from hub.mjs). The ring corridor's lamps carry `weight: 0.4` in the light pool and glowing strips, so it reads as lit up the curve. `drumWindow()` builds four segments either side of yours (about 32 m of corridor; at 3 the far end showed a gap in the ring). At a spoke the ring corridor's floor (outer deck) or deckhead (inner deck) has a real hole where the ladder goes through (`ladderHole()`), with a sliding lid (`C.drumLids`) that opens for the climb. Beside each lift's doors, the duty suits' lockers (`suitLockers()`): E there changes you into your duty suit or out of it (`C.hooks.change`; the prompt follows `C.hooks.suited`). `main.mjs` holds where you are (`drumNow`), steps you into the next segment at a floor's edge (`drumStep`), and runs the lifts (`startRide`, `rideFrame`) and the ladders through `hooks.drum`. |
| `src/carrier/budget.mjs` | `FrameBudget`: how many pixels are drawn. No MSAA on the composer's target at a pixel ratio of 1.5 or more, the bloom from half the size, and the pixel ratio stepped down when frames run under 45 fps and back up after a while at the display's rate (`?pr=1.5` fixes it; `__carrier.budget`). Aboard, pixels are what cost: see "Frame rate" below. |
| `src/carrier/hub.mjs` | The hub rings (v2 only), where you change from the weightless spine to a drum: `hubRing(C, hid)` builds one the first time (one curved room 6.9 m out, turning with its half, 0.11 g; the lift cars at each spoke against its end walls; lamps), walked in its own coordinates (x is the arc length; `wrap`, `hubPlace` turns it into the camera's frame), `hubBelow` (the arc under the spine's hatch now), `hubHatch` (the hatch, with the handholds running past under it). |
| `tools/blender/carrier_v2_build.py` | The spin-drum carrier's hull and fittings from `ships/carrier/`, written to `assets/carrier/hull.glb`. The hull is three lofts joined: the bow (capped aft), the sleeve (an open tube with an inside surface, its end rings and inside frames) and the hangar and stern (capped forward), plus the fixed exposed structure of `drum.structure` (the spine's armour, the struts). The bridge's windows are drawn from the layout's `windows`: the side ones in the tower's flanks, the forward ones (`side: 'n'`) in its sheer front face (the island section before the first full-height one), each with mullions and armoured shutters. |
| `tools/blender/shipkit.py` | The Blender kit the hull and fighter scripts share: lofts plated in panels, boxes, cylinders, planes, materials, joining and the GLB export. (The first carrier's `carrier_build.py` is archived in `archive/carrier-v1/`.) |
| `tools/blender/fighter_build.py` | The fighter, outside and in, built in Blender from the layout's `fighter` entry, written to `assets/carrier/fighter.glb`. |
| `tools/carrier-v2.mjs` | `node tools/carrier-v2.mjs`: builds and checks `ships/carrier/`, the spin-drum carrier, from `design/carrier-v2.design.json` (`--check` writes nothing). See "Designing ships". |
| `tools/carrier-space.mjs` | `node tools/carrier-space.mjs [ship]` (default `ships/carrier`; a folder, or the archived first carrier's one-file layout): how much of the hull the compartments account for, a top-down map of the empty space per height band, and any compartments that overlap or poke through the hull. |

Every sign aboard is drawn on a shared `SignAtlas` (`src/decor.mjs`, `C.atlas`), so a deck's fifty signs bake into a mesh or two instead of fifty draw calls. Use `C.atlas.plane(w, h, draw)` for a new sign, not `I.sign()`.

What the layout holds (each entry is in the file `index.json` names):

- `decks`: id, name, floor height.
- `compartments`: id, name, deck, system, `access` (`walk` or `sealed`), box `x` and `z` (and `y` for sealed), and optionally `h`, `windows`, `bay` and `fit` (the furniture kind, below).
- `doors`: `{between: [a, b], at, w}`.
- `ladders`: `a` and `b`, each a deck, a spot and a facing.
- `helm` and `spawn`.
- `thrusters`: `main` and `rcs`.
- `mounts`: turrets, point defence guns (`pdc`, each with its `magazine` compartment), radiators, the bay door.
- `fighters`: where each one sits in the hangar.
- `fighter`: how one flies.
  - Mass, box size, and its own `thrusters` (in the fighter's frame).
  - `flight`: how she really flies (flight.mjs): `hold` (the drive's ramp, the aim's lead and mouse sensitivity, the turn rates, the smallest pop and the beat between pops), `inertia` and `com`, `nozzle` (the drive's mouth), `tank` and `isp`, `force` per nozzle kind, the four jet `blocks`, the `nozzles`, `alloc` (which nozzles make each command each way) and `opposed`. Its `about` says what each is. `thrusters` still places the Blender model's quads and gives the main drive's force.
  - `launch`: `lift`, `accel`, and `clear` (the x where you get the controls).
  - `collide`: what is solid about her and what a touch does (collide.mjs): `spheres` [x, y, z, r] in her frame, `bounce`, `scrape` (`speed`, under which a touch is only a scrape, and `mu`, its friction), `damage.k`, and `hole` (`speed`, from which she holes the ship, and the strike's `pen`, `damage`, `area`). Set in `tools/carrier-v2.mjs`.
  - `rescue`: the tanker and the tug (rescue.mjs): `launch`, `accel`, `cruise`, `margin` (of the braking), `jets` (the trim and final approach acceleration), `turn`, `tau`, `clear` (metres off the hull), `near` (the slow last stretch), `dock`, `tow`, the bay and stowing numbers, and per kind its `station` off the fighter, where the hose or bar runs (`hoseAt`, `port`), the tanker's `flow` and `hose` (the length it breaks at), the tug's `cable`, `swing`, `damp`; `grab` (a tumbling fighter: `spin` over which she is grappled first, `hold` off her centre, `range`, `despin` rad/s², `steady`). Set in `tools/carrier-v2.mjs`.
  - `damage`: her parts and what a hit on each does (fighter-damage.mjs): `parts` (each `id`, `name`, `short`, `does`, `hp` share, `shapes` in her frame, the jets' `block`, the tanks' `tank`, the cockpit's `armour`), how a hit spreads (`pass`, `blast`, `reach`, `crash`), when she is `dead`, and what each kind does (`drive.floor`, `radiator.drive`, `leak`, `guns`, `cockpit.crack`), and `decals`. Its `about` says each. Set in `tools/carrier-v2.mjs`.
  - `repair`: mending her on her pad (fighter-repair.mjs): each task's time (`min`, `per` by what the part does, times the health lost, `hole` per tank hole), which parts are `inside` (the deck crew's), the `order` they are done in, `help` (what your welding adds), `reach` (of its use), the `drones` (`racks`, `gap`, `lane`, `cruise`, `accel`, `tau`, `standoff`, `radius`), the `crew` (`posts`, `speed`, `setup`, `h`, `flank`) and the `board`. Set in `tools/carrier-v2.mjs`.
  - `landing`: `range` and `speed` (the limits for E), `gate` (the x and y off the bay where the lane ends), `lane` (how far out its rings run), `ring` (their radius) and `catch` (how close in metres along, how far off the line sideways and up, and how slow flight control catches a fighter you fly in yourself).
- `stations`: the crew posts, and who keeps them: `post` (its name on the watch bill) and `watch` (`on`: kept every watch by the section on watch; `day`: 0800–1700; `off`: an off-watch hand, within `hours`).
- `routes.lines`: the coloured floor lines. Each is `{name, to, color}`, where `to` is a room id.
- `integrity`: what hits do: air, holes, shells, drones, power, raids, and the jobs hits start. See "Tune the damage" below.
- `weapons`: the turrets (and the hatch each is manned from), the guns, the point defence, torpedoes and tubes, the broadside, the railguns (v2's a side each; the archived first carrier's along the keel), the raider, the fighter's cannon. See "Tune the fighting" below.
- `plant`: heat (what puts it in, what the radiators take out, the limit) and propellant (mass, `isp`, the tank compartments, the leak rate). See plant.mjs above.
- `drum.structure` (v2): the open drum section's exposed structure, which the hull build, `drum.mjs` and `integrity.meets()` all read. Change it in `tools/carrier-v2.mjs`, then rebuild the hull.
- `integrity` also holds `armour` (and `armour.structure`), `condition` (condition one's warning, how fast it pumps down and to what, how fast it repressurises) and `suit` (seconds of air, the low warning).
- `fighter.g`: hard burn and g-LOC (gload.mjs).
- `damage`: the damage control jobs. `first` and `between` (seconds of walking before the first job and between jobs, only when `DamageControl` is made with `auto: true`; the carrier makes its jobs from hits instead), `kits`, `switchboards` (rooms where an electrical fault is isolated) and `kinds`. See "Add a damage control job" below.

### Frame rate

Aboard, the cost is pixels, not objects: every pixel goes through eight point lights and the post-processing chain.
So:

- **The depth buffer.** It is reversed where the browser has `EXT_clip_control` (it keeps the early depth test), else
  logarithmic (`?depth=log` forces that). A custom shader must keep `#include <logdepthbuf_…>` so both work.
- **The pixel ratio** follows the frame time (`budget.mjs`).
- **Only what you can see from here is drawn** (`seesOut()` in `main.mjs`):
  - The ship's outside: `C.exterior`, which is everything on `C.frame` but the decks, the drums, the machinery and the
    overlay, gathered at the end of `main.mjs`.
  - Everything outside the ship: `world`, which holds the station, the raider and its shells, the torpedoes and the
    gas. Add new outside things to `world`, not `scene`.
  - Both are drawn only from a seat, or walking in a room with windows, a bay or open to space.
  - Fixed decks are drawn one at a time, drum segments two either side of you, and the machinery only from the fixed
    hull.

Measure before you change it. Stub nothing, sync with `gl.readPixels` after `__carrier.composer.render()`, and compare
`renderer.info.render` with `autoReset` off.

### Add an order to the career (data only)

The career is `ships/carrier/career.json`. Steps run in order; each waits for one thing (`do`):

```json
{ "do": "talk", "who": "dc", "order": "Report back to Chief Okoro", "rank": "Crewman", "unlock": ["guns"],
  "say": "That's your damage control ticket. You're a crewman now." },
{ "do": "drill", "kind": "leak", "room": "galley", "order": "Patch the drill leak in the galley",
  "say": "Patched. Back to the chief.", "fail": "Lost it. Again." }
```

- `do`: `talk` (use officer `who`), `go` (stand in `room`), `read` (the watch bill on its board), `sleep` (turn in at your bunk; done at once if you are already called for your watch), `muster` (be in your muster room when the roll is called; adrift, the card sends you there late with `adrift.order`, and `adrift.call` / `adrift.say` are what the leading hand says), `rounds` (stand in each of `rooms`), `drill` (a damage control job of `kind` in `room`, done when you finish it; lost, and it runs again), `man` (sit in a turret), `shoot` (the gunnery drill: a tug tows the target sled down the side `from` once you are in a turret; done at `hits` hits of your own, and the tug comes round again if it finishes its runs first), `raid` (a raider `from` a side, `wait` seconds after you are in a turret and any target tug is clear; you must hit it `hits` times yourself, or kill it), `board`, `launch`, `land` (with `manual: true`, flying down the lane, not handed to flight control; handed over, you go back to `launch`), `helm`, `turn` (`deg`, then stop her turning), `stow` (open your locker, put one thing in it and take one out: `career.mjs` `stowSeen`, fed by the bus's `things` and `locker-open`).
- `order` is the card's line. `say` is what is said when the step is done (for `talk`, what the officer tells you, spoken in their `voice`); `start` is said when a raid begins; `fail` when a step goes wrong.
- `rank` and `unlock` take effect when the step is done. `unlock` is any of `guns`, `raids`, `fighters`, `helm`; until then, `refuse` says why not.
- `stations` is where each rank closes up at action stations (`at`, the words; `room`, or `seat`: `gun`, `fighter` or `helm`; `who`, the officer who calls you adrift), with `close` seconds to get there and the lines `say`, `closed` and `adrift`.
- A new officer is a person in `content/people/<id>.json` (`name`, `dept`, `voice` {pitch, rate}, `cast`: see `content/README.md`) and an entry in `people`: `id`, `room`, `at` [x, z], `yaw`, `pose`. Stand them clear of furniture, check with `__carrier.go('<room>')`, and run `node tools/check.mjs`.
- Adding or removing a step changes the steps' count, so saved careers start again (`Career.saved(K)`).
- A new kind of step is a `case` in `check()` in `career.mjs`, and its place in `target()` (where the card and the markers point). If it needs a seat, add it to `BACK`, so a career picked up again backs up to the step that seats you.

Try it from the console: `__carrier.career.complete()` does the order in hand; `localStorage.removeItem('threadspace.carrier.career')` forgets the career.

### Voices (recorded with Gemini TTS)

The game plays mp3s; it never calls an AI service, and a line with no recording is not spoken (the ship's calls show
as a subtitle; the officers' words are on the duty card). `tools/voices.mjs` works out every line from the data (each
`talk` step's `say` in the career; "You have your orders." and "Carry on." for each officer; your leading hand's wake-up
for each watch, the roll, and the muster step's words; the officers' words at general quarters; each step's `start`;
the pipes; and every piece of every call in `content/announcements/`, with the ship's words for every room, deck and
part of the ship) and records what is missing or changed:

```bash
node tools/voices.mjs --list                          # every line, ✓ where there is a clip; needs no key
GEMINI_API_KEY=... node tools/voices.mjs              # record the rest (7 s apart; stops cleanly at the day's quota)
GEMINI_API_KEY=... node tools/voices.mjs --only dc    # one speaker; --limit 5 caps the requests
GEMINI_API_KEY=... node tools/voices.mjs --design     # make the saved voices that have no voiceId yet
GEMINI_API_KEY=... node tools/voices.mjs --sample out # one audition line (and Google's preview) per speaker, into out/
node tools/voices.mjs --prune                         # delete clips of lines the game no longer says
```

Each speaker is a voice designed in Gemini 3.8 Flash TTS from a 1–2 sentence description (`design`: age, gender,
timbre, accent; permanent traits only) and saved in the Google project behind the key (`POST /v1beta/voices`); every
line is spoken in it through the Interactions API with the speaker's `style` as the acting note. The crew come from
all over: an Irish coxswain, a Nigerian damage control chief, a South African gunnery officer, an Australian pilot, a
Texan officer of the watch, Glaswegian, Jamaican and Mumbai leading hands, a Canadian bridge talker, a Kenyan woman captain,
a Singaporean engineer officer, a Filipino medical officer, and an accentless automated voice for the ship herself (brisk and human, not robotic).
Keep that mix in new casting.

- The key goes in the environment only, never in a file in this repo. It needs `ffmpeg` (trims, levels, makes the
  tannoy sound, encodes 48 kb/s mono mp3).
- Change a line in the career or the watches, or a speaker's direction, and the next run records that line again
  (the index keeps a hash of what each clip was made from). Until it does, the new words are shown, not spoken.
- A new call the ship makes: a file in `content/announcements/` (see `content/README.md`, "A new call") and
  `this.C.bus?.emit('call', { id, … })` in the code; `tools/check.mjs` checks the two match. A person speaking to you
  in code: `voices.say(speaker, text)`, with the line derived in `tools/voices.mjs` so it gets recorded.
- A new speaker: the `cast` in their person file (`content/people/<id>.json`), with `design`, `gender`,
  `language` (BCP-47, e.g. `en-IE`), `style` and a `sample` line; then `--design --sample out`, listen, and record.
  `--design` writes the new `voiceId` back into that file (the ship's into `voices.json`). Cast
  to their body: officers are dealt from `assets/people/index.json` in turn after the posts
  (`crewMember(stations + k)`), so check whether the model is a woman or a man.
- Saved voices live in one Google project and expire a year after their last use. With another key (a clone of this
  repo), clear the `voiceId`s (in `content/people/` and `voices.json`) and run `--design`: the same descriptions make new voices, close but not identical, so
  record every line again to keep each character consistent. To change a voice, edit its `design`, clear its
  `voiceId`, `--design`, and record its lines again (its hash changes, so a plain run does that).
- A call with a place in it (a job's call-out, a hull breach) is said by the ship's automated voice in pieces: the
  hazard, then the room, then the deck, each its own clip, as a real ship's automated system says it. Frame numbers
  and sides are on the subtitle, not said.
- Words: `content/glossary.json`. Real modern joint-service military, not Royal Navy folk speech: `tools/check.mjs`
  fails a line that says an `avoid` word.
- Time words: the tool says `0400` as "oh four hundred" and drops brackets from room names (`speakable()`).
- Listen to new clips. A clip that sounds wrong: delete its entry in `assets/voice/index.json` and run again (each
  take differs). Stage directions belong in `style`, never in a line's words: the model may speak them.

### Change the ship's routine (data only)

Everything is in `ships/carrier/watches.json`:

- **How fast the day goes:** `clock.rate` (ship seconds a real second; 30 makes a day 48 minutes). `clock.start` is when a new hand comes aboard.
- **A different rota:** `watches` (any number, each `from`/`to` as hh:mm; a day's count that is not a multiple of the sections' count moves the rota round each day) and `sections` (each with its colour and leading hand).
- **Your own line:** `you.section`, `you.part`, `you.muster` and `you.at` (where you are shown to stand), `you.bunk`, and `you.shake` (minutes before your watch you are called). On the player's career your trade replaces `part`, `muster`, `at`, `bunk`, the leading hand and the `muster` block's `line`, `face`, `leader` and `out` (`src/core/trade.mjs` `applyTrade`); the file's values are the damage control hand's, which is the default trade.
- **The muster:** `muster.early` and `muster.late` (minutes either side of the bell), `hands`, their `line` and `face`, the `leader` spot, and `out`, the way they march off (door, then passage). Stand them clear of furniture and check from inside the room: `__carrier.time('03:50', 2)` and `__carrier.go('repair-mid')`.
- **Who is at a post when:** a station's `watch` and `hours` in the layout. Faces change only out of your sight (28 m, or another deck).
- **Night:** `night.from`, `night.to` and its `color`.
- **The drums' off-watch hands** (v2, `hands.mjs`): `drum` (a room brought to life, `content/rooms/`, takes its hands from its own periods instead). `max` is how many are drawn at once. `uses` is per kind of room (mess, gym, berths…): a list of `{hours, n, poses, depts}`, `n` being [least, most] in a room in those hours. `rooms` overrides by room id. `ring` is the corridor's walkers by the hour. `change` is minutes `before` and `after` the change of watch, how many queue `waiting` at a lift, and the `riders` in your car. `stations` is seconds to `empty` the drums at action stations and the rooms whose people `stay`. Check with `__carrier.time('12:15')`, `__carrier.go('mess')` and `__carrier.hands.info()`.

Try it from the console: `__carrier.time('17:55')`, `__carrier.routine.watchAt()`, `__carrier.routine.openBill()`.

### How to add a trade (data only)

A trade is a low-level rating's job aboard the carrier (design/WHO-YOU-ARE.md): it sets your line on the watch bill,
your muster and leading hand, your rack, what is in your locker, and the line you wake to. The career's words follow it.

1. **The file**: `content/professions/<id>.json` (copy `galley.json`). `title`, `pitch` (one line on the card), `blurb`;
   `dept` (the collar: a uniform in `crew.mjs` `DEPTS`); `part` (your part of ship on the watch bill).
2. **The muster**: `muster.room` and, in that room's frame, `at` (where you are shown), the hands' `line` (five spots)
   and the way they `face`, the leading hand's spot (`leader.at`, `leader.yaw`) and the way out (`out`: the door, then
   the passage), as `watches.json` `muster`. For a fixed-hull side room, the damage control muster moved by the door's
   offset is a good start; in a drum room, the `galley` and `garden` files. Stand them clear of furniture and look:
   `__carrier.time('03:50', 2)`, `__carrier.go('<room>')`.
3. **The rack**: `bunk.room` a room whose use is `berths` (a drum's quarters, or `quarters-a/b/c`) and `bunk.at` the
   spot in front of one of its racks' bottom berths (`src/core/trade.mjs` `quartersPlan(c)` gives the three: two on the
   back wall and one along the port wall); `wake.at` and `wake.yaw` where you stand when you wake. Two trades may
   share a room, not a rack.
4. **The work**: `rooms` (the rooms it works in; the first is the one the living-rooms work brings to life first),
   `items` (trade things in your locker: add each to `content/things.json` `things` with `kind: "trade"` and a `look`),
   `kit` (things you start carrying; usually none).
5. **The leading hand**: `leading`, a person in `content/people/<id>.json` with `name` (rank and name: placeholders, no
   real people), `dept` and a `cast` (`design`, `gender`, `language`, `style`, `sample`, `voiceId: null` until it is
   recorded with `tools/voices.mjs`).
6. **The line you wake to**: `start` (the career's `start.say` begins with `{start}`). The career may say `{trade}`,
   `{part}`, `{muster}` (lower-cased), `{bunk}` (as named) and `{leading}`.
7. **List it** in `content/professions/index.json` `trades` (the card's order), and run `node tools/check.mjs`: it
   checks every field, the rooms, the muster spots and the rack against the layout, that your things fit the locker
   and your pockets, the leading hand's file, and every career line filled with the trade's words against the glossary.

Try it: a fresh career (`localStorage.removeItem('threadspace.voyage')`, then `carrier.html?career=service` and "Join as a new hand") puts up the card;
`__carrier.you()` is who you are now, `__carrier.things.in('locker')` what is in your locker.

### How to bring a room to life (mostly data)

A room brought to life (design/ROOMS.md) has a job for the ship, someone with a reason to be there, a use for you and a
reaction to events. The galley, the mess and the senior rates' mess are done (`content/rooms/`); copy `galley.json`
(a room with a keeper and tasks) or `mess.json` (one without a keeper, whose menus are the galley's).

1. **The file**: `content/rooms/<room id>.json`, listed in `content/rooms/index.json` `rooms`. `ship` (the ship whose
   layout has the room), `kind` (its props: a key of `PROPS` in `src/core/life.mjs`), `job`, `trade` (whose room it is),
   `voice` (who speaks for the room when its keeper is not there).
2. **The keeper**: `who` (a person in `content/people/`, with a cast), `body` (0 to 5: crew.mjs, the same model the
   person is on every ship), `dept`, and named `spots` ({ `at`: [x, z], `yaw` (0 faces -z), `pose` }) in the room's
   frame (a drum room's segment frame: stand there with `__carrier.go('<room>')` and read `__carrier.walker.pos`).
   Stand them clear of furniture and of the hands' work spots (`__carrier.C.interiorOf(C.rooms.get('<room>')).spots`).
3. **The day**: periods in order, each `hours` ["hh:mm", "hh:mm"] (past midnight when the second is earlier); they
   must not overlap, gaps are quiet. Each says what it is `doing`, the keeper's spot (or null: not there), the `hands`
   (as `watches.json` `drum.uses`, plus `first`), the props it `show`s, the keeper's lines (`say`, in turn), the
   `tasks` open and its `menu`. Event-only periods (`secured`, `out`, `action-messing`) go in `periods`.
4. **Tasks**: each `label`, `doing` (the label while you hold), `at` and `r` (where, how near), `secs`, `trade` (a trade
   id or `all`), `needs` (a thing in content/things.json you must carry) and `lacks` (said when you do not: `{where}` is
   where it is), `ask` (the keeper's order to the room's own hand), `done` (what you are told), `says` (the keeper's
   answer). `{menu}` is the period's meal.
5. **Events**: `stations`, `fire-here`, `breach-here`, `fire`, `breach`, `stand-down`, each { `period`, `mins`,
   `say`, `clear` }. The most pressing one that is on wins (`EVENTS`).
6. **Props**: a new one is a name in `PROPS` for its kind and an `add('<name>', x, z, turn, …meshes)` in
   `sets/life-props.mjs` on the set's own frame (`drumFrame`: `Z(v)` from the back wall, `R(ry)`), boxes and cylinders
   on the palette, no colliders; steam is a source in `sources`. A new kind of room is a new branch there.
7. Run `node tools/check.mjs` (the rooms section: rooms, spots, hours, props, tasks, things, events, words, glossary).

Try it: `__carrier.time('10:00')`, `__carrier.go('galley')` (a room you are put in stays as it is: step out to the
ring and back in to see its hands), `__carrier.life.info()`, `__carrier.life.period('mess')`; general quarters with
`__carrier.ship.stations = true` (and `false` for the stand-down), a fire with `__carrier.dc.raise('fire', 'galley')`,
a breach with `__carrier.C.bus.emit('breach', { room: 'galley' })`. A trade's tasks show only to that trade: a fresh
career as that trade, or `career.you.trade` in the voyage. The room life draws no random numbers and adds no
colliders, so `runAll` must keep every hash.

### Change your arms

Your forearms and hands in first person are `src/carrier/arms.mjs` (design/ARMS.md). All the numbers are at its top.

- **Where they hang**: `ARMS.eye` (your eye from your shoulders' middle), `torsoPitch` (how much of your look the torso
  follows), `POSE` (`side`, `low`, `free`: each wrist from your eye, for the left hand, mirrored for the right, with the
  way the fingers point `f` and the palm faces `n`).
- **How they hold**: `palm` (the wrist back from a bar and out from it), `curl` (`free`, `side`, `grip`), `twist`
  (the forearm's share of a hand's roll), `pole` (where the elbows go), `lean` (how far the torso leans toward a hold
  out of reach). Hand over hand: `span`, `letGo`; adrift: `anticipate`, `reach`; walking: `swing`; the guide line:
  `line`.
- **Gloves**: `ARMS.gloves` (`'helmet'`, `'always'` or `'never'`); the duty suit's cuff ring: `cuff`.
- **Something new to hold**: give it a bar, `{ p, axis, r }` in world space, and add a case to `target()` that returns
  `onBar(key, p, axis, r)` (and a `kind` in `doing()` for when). The helm's are `sets/parts.mjs` `HELM_GRIPS` (where
  the stick and throttle are from the helm's eye; `placeHelmGrips` puts them in `C.grips.helm`); the turret's are
  `turret-cab.mjs` `grips`.
- **When they are hidden**: `doing()` (the start screen and the card, a fade, the helm's outside view, a turret zoomed or
  on the way in, a ladder, a lift, a hub, strapped in, any mode but walking).

Try it from the console: `__carrier.arms.info()` (what the hands are doing, which body is worn), at `?at=bridge` (take a
hold with Space), `?at=helm`, `?at=gun`, `?ship=cutter&at=helm`. A new body or skin: change `career.you` in the
`threadspace.voyage` in localStorage (or start a fresh career and choose on the card) and reload. After any change, run
`runAll` (the hashes must not move: the arms only read).

### The ship view and possession (ship-view.mjs, roster.mjs, possess.mjs)

- **Someone new on the list**: a person the career's `people` brings aboard, a layout station (the watch bill mans it),
  or a room's keeper is on it already. A new kind of crew (a system with its own list of crew members) is one more
  loop in `Roster.list()`: an entry with a `key` that is the same on every page, the crew member `m` (from
  `crewMember`), and `dept`, `job`, `room`, `seg`, `watch`. If that system moves or replaces its people by itself,
  have it leave `m.possessed` alone, as `watch.mjs` `man()` and `life.mjs` `keeperFrame` do.
- **Their job's words**: `job` in their person file (`content/people/<id>.json`), else the station's `post`.
- **A new seat to go into** (a fighter's pilot, a gunner on the carrier): give the entry a `seat`, then in
  `Possession.take` put you in it (the way `helm` and `gun` are), in `outOfSeat` get you out of it without changing the
  view, and in `ShipView.drawCard` the words for it. Letting go of someone in a seat that is theirs puts them back at
  their own spot.
- Try it: `carrier.html?voice=0`, Take command, a deck's level, click a dot, Go into them;
  `__carrier.possession.info()`, `__carrier.roster.list()`. Across ships: `__carrier.possession.into(__carrier.roster.find('officer:cutter-gunner'))`.
- Possession draws no random numbers and does nothing until you go into someone, so `runAll` keeps every hash.

### Add a room you can buy (mostly data)

1. `content/rooms/bought/<kind>.json`, listed in that folder's `index.json`: a room brought to life (as in "How to bring
   a room to life") whose spots are in drum terms, `[across from the room's middle, in from its back wall]`, with `yaw`
   as for a forward-row room (`bought.mjs` `instantiate` turns them for whichever spare room it goes in), and `buy`:
   `name`, `cost`, `use` (the room's use once bought), `offers` (a kind in `offers.mjs` `BOUGHT`) and `blurb`. A
   period with `coach: true` has its keeper instructing (offers with `coach` do more then). Tasks may carry `gives`
   (need points) and `train` for the person you are in. Hands may take `ACTS` names (`gym`, `chat`, `eat`…) as poses.
2. What it offers: an entry in `BOUGHT` in `src/core/crew/offers.mjs` (copy one; traits.mjs `likes` can name its ids).
3. Its keeper: a person file in `content/people/`, and a named person in `content/crew/index.json` with `keeps: <kind>`.
4. Its furniture: an entry in `SETS` in `src/carrier/sets/bought-sets.mjs`, `kind(C, I, r, open, F)` with `F` the room's
   `drumFrame` (`F.Z(v)` in from the back wall, `F.R(yaw)`).
5. `node tools/check.mjs` checks it in the first spare of each row and runs the sim with a room bought;
   `node tools/crew-sim.mjs <kind>` shows what it does for the crew over four days.

### Add a mission (data only)

1. **The file**: `content/missions/<id>.json` (copy `the-breakers.json`). `id` (the file's name), `name`, `place`,
   `brief` (the briefing card). The format is at the top of `src/core/missions.mjs`.
2. **What is there**: `things`, each `id`, `kind` (one of `KINDS`), `name`, `at` (metres from the carrier as she
   arrives: she is at the origin, nose -z, x starboard, y up; keep everything but a station 1.5 km clear of her and
   inside about 15 km, the camera's reach). Something to salvage has `value`, `take` (`any`, `fighter`, `cutter`,
   or `eva`: a space walk from a cutter, for the small kinds `crates`, `core`, `sensor`, `body`; eva.mjs),
   `secs` alongside and maybe `reach`; a lifeboat `survivors`; a ship under way `path` (where it goes) and `speed`;
   `hidden: true` until a `reveal` event.
3. **What is to be done**: `objectives` in order, each `id`, `kind`, `text` (the tracker's line: say how), `after` (ids
   it waits for), `reward`, `optional`, and its kind's fields (`thing`, `things` and `need`, `reach` and `secs`,
   `guard`, `threat` and `dps`, `event`). A `raid` objective names the event that brings it.
4. **What comes in**: `events`, each `at` (seconds into the mission) or `after` (an objective's id) with `delay`, and
   `do`: `raid` (`id`, `from`: port, starboard, above or below, `escorts`), `say` (`text`), `reveal`, `start` (`thing`).
   One raid at a time: a raid waits while another is on.
5. **The burn out**: `burn`: `to` (the next mission's id, or null for free roam after it), `days`, `text`, `recruits`
   (`come`, `from`, `cost` each).
6. **Chain it**: list it in `index.json` `order`, and point the mission before it at it with its `burn.to`.
7. Run `node tools/check.mjs`: it checks the file and plays it through headless (a flight and a cutter sent to every
   job); a mission that can't be finished fails. Then play it: `carrier.html?mission=<id>&voice=0`.

The costs of repairs, rounds and replacements are `index.json` `costs`; a new kind of thing is an entry in `KINDS`
(`src/core/missions.mjs`) and a mesh in `meshFor` (`src/carrier/missions.mjs`); a new kind of objective is a case in
`Mission.step`, `progress`, `textOf`, `playThrough`, and `orderFor` if the map should send a ship to it.

### Add a compartment

Add it to the design (`design/carrier-v2.design.json`) or the generator (`tools/carrier-v2.mjs`) and run
`node tools/carrier-v2.mjs`: the steps below are for what ends up in `compartments`.

1. Add an entry to `compartments` with a unique `id`, a `deck`, a `system` (a key of `SYSTEMS` in `layout.mjs`, or add one there with its colour and label) and its box.
   - A walkable room must touch the room it opens onto: walls within 1.5 m of each other.
2. Add a `doors` entry: `{"between": ["corridor-id", "new-id"], "at": <x or z along the shared wall>, "w": 1.6}`.
3. Furniture: give it a `fit`, one of `tables`, `cabins`, `washroom`, `shelves`, `workshop`, `gym`, `laundry`, `cells`, `office`, `machines`, `lockers` or `briefing`.
   - The fit lays itself out from the wall with the door in it, and keeps 2 m inside the door clear.
   - For a one-off room, build it as a set in `sets/` instead (see "Dress a room" below).
   - A sealed compartment's machinery is `machine()`, chosen by `system`. Unknown systems get racks of cabinets.
4. Check the space: `node tools/carrier-space.mjs` must report no overlaps and nothing through the hull. Its map shows what is still empty.
5. Open `carrier.html?view=cutaway` and step through the decks (1 is the whole ship, then a key a deck, 2 to 8; M cuts lengthwise) to check it, then walk to it with `__carrier.go('<id>')`.

The sign over its door, its place on the deck plans, and any floor line that passes it come from the layout by themselves.

### Dress a room (sets.mjs, sets/)

Every room already gets its look, lamps, frames, deckhead services and coves from `sets.mjs` and the files in `sets/`. To change how a kind of room looks, or to build one room as a set:

- **A room's look** (`sets/surfaces.mjs`): add its id to `ROOM` with a key of `LOOK`, or add a look: `wall` (`panel`, `padded`, `bare`, `tile`), `floor` (`plate`, `tread`, `nonskid`), the colours, `lamp` (the lamps' colour), `k` (how bright), `cove` (a colour, or `null` for none), and optionally `fill` and `sun`. Give a new look a `PROFILE` in `ambience.mjs` too, so it has a sound.
- **Weightless rooms** (`float`, the whole fixed hull but the hangar): no chairs or stools. Where someone works, give
  the part a foot rail (`mesh.userData.foot = [{ x, z, w, along }]` in its own frame; `desk()` has one), net or strap
  what is loose (`net`, `strap` from `weightless.mjs`), and leave the walls' rails and lamps to `dressHolds`. `fit()`
  does this by itself for its kinds when `c.float` (`W` in it): offices without chairs, briefing rooms of stand bars,
  sleeping bags on the brig's walls, netted shelves, closed hygiene cubicles, tables without stools. Couches stay: they
  are acceleration couches for a burn.
- **A set:** write `export function myRoom(C, I, c, hooks, open)` in a new file `sets/my-room.mjs` (copy the imports from `sets/mess.mjs`), import it in `sets.mjs` and add it to `SETS` under the room's id. `c.x` and `c.z` are the room's box, and `I.floorY` is its deck. Put things in with `place(I, mesh, x, z, ry)` (at a turn of 0, a desk's user is on its +z side and a couch's sitter faces -z, so a couch at ry 0 sits on the +z side of a desk). Use the parts (`desk`, `couch`, `messTable`, `locker`, `rack`, `shelfRack`, `box`/`cyl` on the palette `P`). For a screen on a wall use `wallScreen()`, and for a sign `poster()`; both `mark()` the wall so no frame stands across them. If the room's deckhead runs should be somewhere else or nowhere, add it to `SERVICES` (`sets/structure.mjs`). To put its lamps over the furniture, add it to `LAMPS` (`sets/lamps.mjs`).
- **A poster:** add a drawing to `POSTERS` (`sets/paper.mjs`), as `kind(g, w, h, opts)` on a canvas (use `text()`, which shrinks a line to fit), then `poster(C, I, 'kind', w, h, x, y, z, ry)`.
- **Something that moves:** push a `(dt, t) => {}` onto `C.anim` (`(C.anim ??= []).push(...)`), as the CIC's plot does.

Keep a set to boxes and cylinders on `P` and the shared materials, so the room still bakes into a few meshes. Check it with `__carrier.go('<id>')` and `__carrier.info()` (draw calls, triangles).

### Change the surfaces (sets/relief.mjs, wear.mjs, stencils.mjs)

The plan and what was decided are in `design/SURFACES.md`. Everything is drawn in code at load: no texture files.

- **A finish's relief**: its height drawer in `relief.mjs` (`WALLS[kind]`, `FLOORS[kind]`, `ceil`) draws in grey on
  the same canvas size and plan as its colour texture in `surfaces.mjs` (white is proud, black is sunk); keep the two
  in step, or the bumps miss the paint. A new wall or deck kind needs both. `bare` and `nonskid` replay the colour's
  seeded draw so the bumps sit on its flecks.
- **A finish's sheen and depth**: `LIT` in `relief.mjs` (`spec` 0 to 1, `shine`, `depth` the normal scale). Keep
  `spec` low: a few per cent already shows the lamps on tile; higher puts glare blobs on the walls.
- **Wear**: a new mark is a cell in `CELL` (`wear.mjs`) drawn in `drawAtlas` in grey round 128 (darker is dirt, lighter
  rubbed bright), with a `GAIN`. Where marks go is the rules in `wearRoom`: `walked` (rooms with weight), `floated`
  (weightless rooms, from `I.holds`), then `dirt`, `galley` and `machine` by `grimeOf(c)`. A rule reads the layout,
  the doors, `I.holds` and `I.spots`; never chance (use `hash(x, z)`, seeded by position) and never `Math.random`.
  A new kind of grimy room: its id in `GALLEY` or its system in `MACHINE`.
- **Stencils**: `cell(C, key, w, h, draw)` caches a label by its words, so give identical labels the same key. A
  compartment's use letter is `USE` in `stencils.mjs` (by system; anything else is `Q`). A new kind of stencil is a
  function there that calls `cell` and places the plane; call it where its room or part is built.
- **Check it**: `__carrier.go('<room>')`, and the same spot with `?surfaces=flat` for the old look. Measure as
  "Frame rate" says; the scripted checks must keep their hashes.

### Add a floor line

Add `{ "name": "Armoury", "to": "armoury", "color": "#ff6a50" }` to `routes.lines`.

- The line runs down every passage, on its own lane, with arrows toward the way out to that room.
- It turns off through the door on the way, and ends in a ring at a ladder when the way is up or down.
- The hanging signs and the deck plans' key pick it up.
- The lines sit in a band 0.085 m apart along one wall of each passage (`LANE` in `wayfinding.mjs`), so ten fit in a 1.6 m passage and still leave the middle bare. The paint is deliberately faint (`paint()`): it is there for someone looking for it.

### Add a damage control job

Everything is in the layout's `damage` entry. A kind of job is:

```json
"flood": { "name": "Flooding", "call": "Flooding, flooding, flooding.", "kit": "pump", "work": 8, "lost": 120, "rooms": ["laundry", "washrooms"] }
```

- `name` is on the job card; `call` is the first thing the speakers say, before the place ("…in the laundry. Main deck, frame 227, port.").
- `kit` is a key of `kits`: you must carry it to do the work. `work` is the seconds of holding E.
- `rooms` is a list of room ids, or `"rooms"` (any furnished walk room of 30 m² or more) or `"passages"` (any passage longer than 14 m).
- How it gets worse, any of:
  - `grows` and `lost`: every `grows` seconds you are not working on it, it gets a size bigger (more work); at size `lost` it is lost. (Fire.)
  - `lost` alone: lost after that many seconds. (Leak.)
  - `isolate`, `becomes` and `after`: it must be isolated at a switchboard before you can work on it, and if it is not isolated within `after` seconds it becomes a `becomes` job in the same room. (Electrical.)

A kit is `{ name, label, color }` plus where it is kept:

- `lockers`: the label on a passage locker. The first kit with lockers gets a small cabinet every 30 m; the others a cupboard every 60 m.
- `rooms`: room ids that get a rack of it just inside the door.
- `kept`: how the job card and messages say where to find it.
- `agent`: seconds of use before it is empty (an extinguisher); without it, a kit lasts. The patch kit (a welder and hull plates) is used up by the job it fixes (`end()` in `damage.mjs`).

A new kind needs its look in `damage.mjs`: where it goes (`floorSpot`, `wallSpot` or `leakSpot` in `raise()`), its effects (`effects()` and `animate()`, with particles from a recipe in `hitfx.mjs`; `working()` for what your tool does while you hold E) and its words (`VERB` and `OUT`). Try it with `__carrier.dc.raise('flood', 'laundry')`.

### Tune the damage

Everything is in the layout's `integrity` entry; its `about` says what each number is. The ones you will want:

- **How fast a room vents:** `hole.flow` (m/s through a hole to space) and `shell.hole` (the hole sizes a shell makes, m²). A room's air falls as `area × flow / volume` of itself a second: a 0.2 m² hole empties a 300 m³ cabin in about ten seconds, the hangar in ten minutes.
- **How deep a shell goes, and how much it wrecks:** `shell.pen` (metres) and `shell.damage`. Most of the walkable decks sit inside a belt of tanks, berthing and machinery, so short `pen` keeps hits in the outer spaces.
- **How often raids come:** `attack.first` and `attack.between` (seconds), `attack.hits`, and `attack.stand` (seconds after the last hit before the doors may open again).
- **How long you last without air:** `air.faint` (kPa) and `air.blackout` (seconds).
- **Repairs:** `drones` (how many and how long a seal takes) and `patch.work`; `parts` for the carrier's outside parts (each kind's health thresholds and mending time, what a shell and a torpedo take from them, the order jobs are done in, how the drones fly and how fast the parties get there; carrier-damage.mjs, carrier-repair.mjs).
- **What a hit starts:** `jobs` gives the chance of a fire, an electrical fault or a coolant leak in the walkable room a hit hurt most.

What a system does when it is hurt is in `systems()` in `integrity.mjs`: the reactor (with the `power` switchboards) below `power.below` cuts the main drive and the lights; the drive's health scales the main thrust; each manoeuvring cluster follows the compartment it is fixed to; life support sets how fast air comes back; the drone bay below 40% sends no drones. A new effect goes there: read `this.sys('<system>')` (0 to 1).

Try it from the console:

```js
__carrier.ship.hit({ target: 'cic', from: 'port', pen: 12 })   // a shell into the CIC: it vents, its door shuts
__carrier.ship.attack('starboard')                              // a raid now
__carrier.ship.node('cic')                                      // its air, health and holes
```

The pressure doors are made from the layout's `doors` (one leaf each, sliding into the gap between the rooms), so a new door needs nothing more. A new compartment is a volume of air and a target as soon as it is in `compartments`.

### Tune the fighting

Everything is in the layout's `weapons` entry (and heat in `plant`); its `about` says what each number is. There are no shields. The ones you will want:

- **How hard a raid is:** the raider's `hull` and `passes`, its `gun.every` (seconds between shots) and `gun.range`, its `torpedo` (`salvo`, `every`, `range`, `stock`), its `pdc` against our torpedoes (`range`, `rate`, `spread`), and `jink` (its evasive weave).
- **Torpedoes:** `torpedo`: `accel` and `burn` (how fast and for how long they push), `jink` and `terminal` (the weave in the last stretch) and `settle` (where it steadies so the guidance can put it back on the aim: without it, a weaving torpedo weaves past), `pen`, `damage` and `hole` against the carrier, `raiderDamage` against the raider. `tubes`: `first` (seconds into a raid before the CIC's first salvo), `every`, `salvo`, `stock`, `range`.
- **Point defence, in two kinds** (the `pdc` mounts' `gun`). The close-in guns, `pdc`: `range` (against torpedoes and missiles), `fighterRange` (a bandit only that close, and only with nothing homing on her), `raiderRange` (0: never the raider), `arc` (degrees off the mount's `up` it can bear), `slew`, `rate`, `spread`, `speed`, `radius` (a tracer that passes that close kills a torpedo), `stock`, `heat` per round, `fighterDamage`, `fighterSpread`, `repair`. The flak guns, `flak`: `range` (against bandits), `torpRange` (torpedoes between, beyond the close-in guns), `raiderRange`, `arc`, `slew`, `rate` (shells a second, the barrels in turn), `speed`, `spread`, `fuseErr`, `prox`, `burst`, `damage` (a splinter hit on a bandit; the chance of one is (1 − d / `burst`)²), `raiderDamage`, `torpKill`, `stock`, `heat`, `shellMass`. v2 has six close-in guns (three down each side) and four flak guns (two on the hangar's roof, two under it): a raid from one beam meets three close-in guns and all four flak guns. As tuned in `tools/raid-sim.mjs` (20 raids, nobody at a gun), the close-in guns kill about four torpedoes in five and stop about two salvos in three outright, so about one torpedo a raid hits her (with eight single-kind guns before, nine in ten and one hit every other raid); the flak shoots down three bandits in five (one in three before), and they still shoot up a gun every third raid. Flak bursts that did steady damage by distance gave all or nothing (both bandits dead every raid, or neither): splinters that hit by chance for a fixed amount give the spread between. A salvo fired from long range, fast, is the one that gets through.
- **The broadside (v2):** `broadside`: `stock` a side, `salvo`, `reload`, `first`, `arc` (degrees off the beam), `range` (the raider passes 480 to 760 m off, so the minimum must be under that), `push` and `cold` (the cold launch); each side's `magazines`, `dir` and tube positions `at` (from `tools/carrier-v2.mjs`). As tuned, a raid from either beam sees one or two salvos, which took about a sixth off it, so v2's raider is hull 940.
- **The railguns:** `railgun`: `speed`, `spread`, `charge` (seconds to fill the capacitors), `heat` per slug, `damage`, `range`, `stock` (a side), `slug` (kg: the kick), `window` (how near the raider's skin counts as bearing, 1 the skin itself); on v2 `port` and `starboard`, each a `muzzle`, `dir` and `room` (from `tools/carrier-v2.mjs`, at her centre of mass so a shot pushes her without turning her); on the archived first carrier one `muzzle` at the bow.
- **Heat:** `plant.heat`: `base` and `drive` (heat in per second idle and at full drive), `reject` (what spread radiators take out at full sinks), `folded` (what folded ones still shed), `deploy` (seconds to spread or fold), `warn`, `limit`, `throttle`. As tuned, a raid with the radiators folded puts 0.3 to 0.6 into the sinks: two raids back to back and you are spreading them in a fight.
- **How well the crews shoot:** `gun.crewSpread` (radians off; 0.02 is about 12 m at 600 m) and `gun.crewReload`. As tuned, a raid lasts about a minute: the crews' shells do most of the work, the torpedoes some, the PDCs a little.
- **Balance it fast:** `tools/raid-sim.mjs` runs many raids headless, each in a fresh page with its own seed, and averages them: torpedoes killed (by what), salvos stopped, bandits shot down (by what), guns shot up, what hurt the raider, the raid's length and the heat. From any page of the site: `S = await (await import('./tools/raid-sim.mjs')).sims(10)`, then `S.summary`; `sims(n, seed, { tweak: (c) => Object.assign(c.L.weapons.flak, { damage: 20 }) })` tries numbers without rebuilding the layout (the guns read them every frame; stocks only at load). With the browser pane hidden it runs slower: start it without awaiting and read `window.__sims`. By hand, stub the render and run raids in the console, out of the turret (a turret you sit in is not crewed): `__carrier.renderer.render = () => {}`, then `ship.attack(side)` and `__carrier.tick(30, 1/30)` in a loop until `guns.raider.gone`. `guns.log` counts the torpedoes killed and by what; wrap `ship.arrive` to count hits on the hull, and `guns.raiderHit` to see what did the damage.
- **The gunnery drill:** `target`: the sled's `speed`, `standoff` and `passes`, `tow` (metres of cable), and `size` (the ellipsoid a shell must pass through to score; the sled is drawn 16 m across).
- **The bandits (escort fighters):** `bandit`: `count` a raid, `hull`, how their strafing runs go (`start`, `pass`, `run`, `fire`, `lead`, `extend`, `gain`, `close`), how near her hull they come (`look`, `clearance`), when they fight your fighter (`engage`, `stand`), `bingo`, `jink`, and their `gun` (bursts, `err` per burst, `pdcRadius` and `pdcDamage` against a point defence gun). The point defence against them: `pdc.fighterRange`, `fighterSpread`, `fighterDamage`, and `repair`. As tuned, in headless raids from port the two escorts live about a minute, one in two is shot down, and one raid in two loses a point defence gun to them.
- **Heat-seekers and flares:** `heat` (how bright each thing is: a fighter's `base`, `drive`, `jets`; the raider; the carrier's `radiators`; a burning torpedo), `missile` (`rails`, the seeker's `gate`, `fov`, `sense`, `hold`, `offBore`, `reject` of flares seen through, the motor's `accel` and `burn`, `divert`, `arm`, `fuse`, `damage`, `hitBy` for point defence rounds, and what it does to the carrier), `flares` (`eject`, `life`, the AI's `react` and `notice`, a bandit's `coast`, and per ship `count`, `salvo`, `every`, `heat`), and the bandits' `missiles`, `missileFirst`, `missileRange`, `missileEvery`. A seeker sees I / r² with r in km. A fighter's flare (50) outshines her coasting (8) but not burning (68): cut the drive and flare. As tuned (the `missiles` scenario over six seeds): flaring when warned, one bandit missile in ten hits you, and without flares the first one cripples you; your missiles fired at a bandit near the raider are about half shot down by its point defence, and of the rest about half go to the bandit's flares.
- **The fighter's cannon:** `fighter`: `every` (seconds between rounds), `shell` (m/s on top of her own velocity), `spread`, `range`, `rounds` in the drum, and `damage` per round. Her `hull` is what her parts add up to (the layout's `fighter.damage`, fighter-damage.mjs: each part's `hp` share, how a hit spreads, what each part does when hit); the raider's `flak` (`raider.flak`: `range`, `every`, `shell`, `spread`, `damage`, `radius`), the bandits' `gun.damage` and a missile's `damage` land on them. Try it: `__carrier.guns.fighterHit(point, 15, 0, dir)` with a point and direction in the world, then `__carrier.guns.fdmg.rows()`.
- **How the turret feels:** `gun.train` and `gun.elevate` (degrees a second), `gun.reload`, `gun.shell` (muzzle speed; the lead grows as it drops), `gun.rack` and `gun.hoist`.
- **Condition one:** `integrity.condition`: `warn` (seconds between the call and the venting), `pump` (kPa a second), `to`, `repress`. As tuned, the ship is airless about 30 s into a raid.

A second turret is a `turret` mount in `mounts` (rebuild the hull so it has a gunhouse), plus an entry in `weapons.turrets` with its barbette and magazine compartments and the hatch it is manned from. Another point defence gun is a `pdc` mount (with its `magazine`, and `gun: 'flak'` for a flak gun; `close` is the default); rebuild the hull for its sponson. A new kind of enemy is a builder in `ships.mjs`, then `raid()` in `weapons.mjs` (the waypoints of its passes, which are in the carrier's frame) and `raiderShot()`.

Try it from the console:

```js
__carrier.ship.attack('starboard')   // a raid with action stations and condition one
__carrier.guns.raid('starboard')     // a raider now, without them
__carrier.guns.drill('starboard')    // the target tug and its sled instead; guns.dismiss() sends it home
__carrier.guns.raider                // its hull, the waypoint it is on (wi), torpLeft
__carrier.guns.torps                 // torpedoes in flight (side 'ours' or 'theirs')
__carrier.guns.log                   // each torpedo killed, when and by what
__carrier.plant.heat = 0.95          // nearly at the heat limit; plant.toggleRadiators()
__carrier.helmSight.toggleNav()      // a waypoint for a flip-and-burn transit
__carrier.ship.don(); __carrier.ship.setCondition()   // suit up and vent the ship, as a drill
```

Start in the dorsal turret with `carrier.html?at=gun` (`?at=gun-ventral` for the other). In a fighter (`?at=fighter`), the mouse button fires her cannon once she is out, X picks the next contact on her sight, Q fires a heat-seeker at what the seeker has locked (the HUD's lock circle and SEEKER line), G drops a pair of flares, 1 calls the tanker and 2 the tug (rescue.mjs); `__carrier.guns.fhull` is her hull. `__carrier.guns.raid('port', 2, 0)` is a raid without escorts.

### Add a crew station

Add an entry to `stations`:

```json
{ "room": "medbay", "at": [x, z], "yaw": 0, "pose": "workTable", "dept": "crew" }
```

- `pose` is one of `idle`, `walk`, `sitChair`, `workTable`, `talk` or `lookAround`.
- `dept` is `command`, `flight`, `engineering` or `crew`; it picks the department's colour, `DEPTS` in `crew.mjs` (the uniform's jacket, the duty suit's collar band and chest flash). What they wear comes from the room (`outfitFor`: the duty suit, the uniform in a drum, the heavy suit where it is airless); `"outfit": "vac"` (or any key of `OUTFITS`) overrides it.
- `yaw` 0 faces the bow.
- `"route": [[x, z], [x, z]]` makes them walk back and forth instead.
- People are dealt from `assets/people/index.json` in turn.
- A seated person needs a chair under them (`I.seat`). Use `{ low: true }` so they still show from behind.

### Add a thruster

- `thrusters.main` entries are `{at, r, force}` (newtons) and push toward the bow.
- Each `thrusters.rcs` entry is a cluster of three nozzles at `at`, pointing out along x, y and z away from the centre of mass, each at `rcsForce`.
- The helm's capability readout and the allocation pick new thrusters up by themselves. Rebuild the hull (below) so the Blender nozzles match.

### Change how the fighter flies

Everything is in the layout's `fighter` entry; nothing in the code needs to change.

The rules were settled in the Fighter Sound Lab and are the point of the fighter: keep them. Real Newtonian flight even when it is hard to fly; the main drive only while W is held; small, finite jets (turning is pop, coast, pop; stopping is flip and burn); nothing that kills drift. Any AI fighter flies the same `Flight` (set `ctl.aim` and `ctl.burn`).

- **Harder or softer drive:** `thrusters.main[0].force` (newtons; 3.6e5 on 14.4 t is 2.6 g), `flight.hold.rampFrom` and `rampRate`.
- **The jets:** `flight.force` per kind (30 kN a nozzle: a pair slides her at 5 m/s²), and where they sit (`blocks`, `nozzles`). Keep the bow and stern blocks at the centre of mass's height, or a slide also rolls her.
- **Turning:** `flight.hold.wmax` (the cruise turn rate per axis), `sens` (the mouse), `minPop` and `gap`.
- **How long a sortie lasts:** `flight.tank` and `flight.isp` (3.6 t of jet gas since 28 November 2026, set in `tools/carrier-v2.mjs` with her mass and inertia), `flight.cross` (dry of gas, the jets burn the drive's propellant at that many times the rate: orange puffs, puff.mjs `JET.hot`; a rougher roar, flight-audio.mjs `CROSS`; CROSSFEED on the HUD and THR screen) and `flight.bingo` (the share of gas at which she calls bingo). The `dogfight` scenario measures it. On the map: tankers.mjs `GAS` (what a cheap fighter burns) and the layout's `rescue.map` and `kinds.tanker.load` (the tankers).
- Check it in the console: `__carrier.fighter.flight.cap` is what each command can do flat out each way (m/s², rad/s²); `flight.prop` the tanks.

- **Easier or harder to land:** `landing.catch` and `wantAt()` in `approach.mjs` (the speed the lane asks for: 4 m/s at the gate, rising 0.09 m/s a metre out, up to 40).

Start in a fighter with `carrier.html?at=fighter`. Add `&debug=1` and T refills her tanks in flight (without it, only landing does). From the console, `__carrier.bayNow()` opens the bay at once and `__carrier.fighter.launch()` launches.

### Change the fighter's look or cockpit

```bash
blender -b --factory-startup --python tools/blender/fighter_build.py     # from this folder; about 8 s
```

The script reads the layout's `fighter` entry: the manoeuvring blocks sit at its `rcs` clusters, and the bell at its main drive. Then it writes `assets/carrier/fighter.glb`.

The game finds these parts by name, so keep the names when you change them:

- `canopy`: its origin is the hinge, and rotating it about x opens it.
- `wing_l` and `wing_r`: the radiator panels (she has no wings: in space, the drive's waste heat has to be radiated away). Their origin is the fold hinge, and rotating them about z folds them up for the hangar.
- `gear`, `legs` and `strobe`. There is no pilot in the model: a parked fighter's seat is empty. `legs` (your legs, boots, kneeboard and its card) are drawn only from the seat (`cockpitOnly`, fighter-model.mjs); the pedals stay in `cockpit`.
- `mfd_l`, `mfd_c` and `mfd_r`: UV-mapped quads that `cockpit.mjs` draws on. Their bezels stand 5 mm proud of the glass with a 4 mm gap round it; keep anything you add in front of the panel off the screens.
- `hud`: the head-up display's glass. It stands on two thin posts over a projector sunk in the glare shield, with no frame round it, so it does not box in the view. `fighter-model.mjs` swaps its material for a faint additive tint (`COMBINER`).
- Empties: `eye`, `nozzle`, `decal_l`, `decal_r`, and `muzzle_l` / `muzzle_r` (where the guns fire from).

How she is laid out, so a change keeps it believable: a pressure capsule for the pilot at the front (sensors in the nose, the cockpit tub, then life support and avionics behind the seat), a service body behind it, two propellant tanks slung alongside on saddles with the missiles on their rails, the main drive's bell on a gimbal at the back, manoeuvring quads on outrigger arms at the corners, and the radiator panels on top. The canopy is a thin faceted glass shell (`solid(..., 0.012)`) whose sill sits on the coaming rails at shoulder height, so the pilot sits in the tub with the glass over them, not inside a glass shape.

A few more things to know:

- Make an open surface (a lathe's bell or dome) solid with `solid()`. The game culls back faces, so a one-sided bell shows only its far half.
- A new screen: add a quad and a `Screen…` material in the script, add its name to `makeFighter()`'s list, and add a draw method in `cockpit.mjs`.
- The side number on the nose is drawn in code (`numberMaterial` in `fighter-model.mjs`).
- The cockpit is `cockpit` (one mesh, no texture) and `cockpit-labels` (every placard and lit legend, quads on one texture). The script fits parts to a flat surface with `Surf` (`.box()`, `.mark()`) and the helpers `plate()`, `toggle()`, `knob()`, `guarded()`, `lamp()`, `dial()`; `obox()` is a box turned to any two axes. Lay out a new console panel with those rather than raw coordinates.
- A label: `placard(text, style, centre, across, up, line_height)`. Styles are in `LABEL_STYLE`: each has a background that matches the surface it sits on (`panel`, `plate`, `wall`, `pad`, `paper`), or is a legend (`tile` out, `green` / `amber` lit). `label_atlas()` draws every label's text into one image with Workbench while the script runs (a render, so the build needs a GPU-capable Blender), packs it into the GLB, and deletes the scratch file. Labels go on `Placard`, lit ones on `LampLegend`, which, like every `Lamp…` material, the game draws without tone mapping.
- Keep the cockpit's colours to the small palette at the top of the script (`Panel`, `PanelLight`, `Tub`, `Pad`, `Knob`, `Switch`, `Guard`, `Hazard`, the `Lamp…` lights): each new material is another draw call on every fighter in the hangar.
- The camera's near plane is 0.2 m: nothing within 20 cm of `eye` is drawn.

### Rebuild the hull in Blender

```bash
blender -b --factory-startup --python tools/blender/carrier_v2_build.py     # from this folder; under a minute
```

The script reads the layout and writes `assets/carrier/hull.glb`.

- `?hull=code` shows the game's own lofted hull instead.
- The game hides its own outside fittings when the GLB loads, and caps metalness at 0.2, because there is no environment map.
- Keep anything that crosses the inside of the hull open-ended: a capped loft is a solid slab across the decks. Use `K.loft(..., caps=False)`.
- Each turret's gunhouse is its own object named for its mount (`turret-dorsal`), its origin on the turret's axis, and its barrels another (`turret-dorsal-guns`), its origin on the trunnions. `weapons.mjs` finds them by those names to train and elevate them; everything else is joined into `fittings`.
- The bay is a boolean cut into the closed hull, which leaves a face across the back of the opening. The script deletes it, so you can see into the hangar from outside. If you move the bay, check from outside that it isn't a wall again.

The deck interiors and the machinery are still built in code from the layout. Only the hull and its fittings come from Blender.

## Rules this game keeps

- The panel never touches three.js; the 3D side never builds DOM for the panel. Verbs on `Game` are the seam.
- A scripted line exists for everything an AI voice can say. Keep the AI optional and off by default.
- Point lights come from the fixed pool in `lights.mjs`; adding a light recompiles every material.
