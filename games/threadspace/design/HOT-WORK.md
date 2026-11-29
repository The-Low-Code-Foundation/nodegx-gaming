# Hot Work: the first real fight (28 November 2026)

The play-test after design/PLAYABLE.md step 4 asked for four things: a way to see and cycle the other ships from a
cockpit, fighters that do not run out of jet gas in five minutes, bombers, and one concrete mission to judge the game
by. This file is the plan for all four, as decided, and what is built of it.

## The decisions

| | Question | Decided |
|---|---|---|
| D1 | Target keys in a cockpit or at a helm | Split: **T** cycles foes, **Y** cycles ours, **R** the one under your nose, **U** whoever is shooting at you |
| D2 | Jet gas | Three times the fighter's jet gas, plus a crossfeed from the main tank as a reserve |
| D3 | Refuelling out there | The rescue tankers become units on the map you can send with a flight |
| D4 | Bombers | Gold flight becomes three **Skuas**: bigger, slower to turn, a pilot and a rear gunner in a turret, torpedoes |
| D5 | What a Skua's torpedo locks | A **part** of the target (her drive, a turret, a rack, her bridge), not just the ship |
| D6 | The enemy | A new faction, **the Kiln Compact** |
| D7 | The Kiln's own bomber | In the first cut (the Clinker) |
| D8 | The Shrike's breach | Both: on the map it is automatic under 4 m/s; flown by hand, the speed you hit at matters |
| D9 | Taking prisoners | Shown: a debrief, the marines' talk, and fewer hands join you the harder the fight was |
| D10 | Time pressure | None until they see you; then the Kiln carrier runs for a jump point, about 12 minutes |
| D11 | The default start | *Hot Work* opens the game ("The carrier" on the start screen) |

## The Kiln Compact

Salvage guilds who strip wrecks and claim what they cut. Their ships are working hulls first: ochre and soot paint,
rust, mismatched patch plates, hazard stripes, sodium lamps, open trusses, people visible in suits. Everything is
`src/carrier/kiln-ships.mjs` (looks) and `src/carrier/kiln.mjs` (the fleet).

- **The Crucible** (the *Ember Wife*): a smaller carrier, 186 m. A blunt cutting bow, an open truss spine, a hub with
  two hab cans on tethers spinning at 4.6 rpm (her crew's gravity), two rack beams under the spine with four craft
  each, two turrets on the bow, radiators and a reactor aft. 160 aboard: 28 **wardens** (the ones who fight) and 132
  **hands** (cutters, riggers, cooks). Parts: drive, two turrets, two racks, hub, spine, bow.
- **The Cleaver**: a frigate, 60 m, built round one spinal mass driver (52 m) she aims by turning the whole ship.
  Armoured nose (rounds from within ~35° of her bow do a quarter), two close-in guns, 22 aboard (6 wardens). Parts:
  drive, gun, bridge, keel.
- **The Spark**: a tank with an engine, an open frame and a pilot in a suit on it, one gun. Cheap and quick, three
  minutes of gas: it guards its carrier on a 15 km leash.
- **The Clinker**: their bomber, a slab with a cab and two slag torpedoes under it. It runs at your carrier, lets both
  go at 3.5 km, goes home to rearm.

## How they behave (built)

- **Quiet** until they see you: the *Ember Wife* moored at Hesper's Rock 42 km off (bearing 020), cutting up a hulk;
  Cleaver B at the hulk, Cleaver A on picket 6 km toward you; two Sparks on an 8 km patrol loop; the rest on the racks
  (six Sparks and two Clinkers in all).
- **Seen** (`raise`): any ship of ours within 15 km of one of theirs, any hit on any of them, or the carrier's drive
  lit over 30% inside 25 km. Then:
  - the racks launch one craft every 6 s;
  - the Cleavers come about for the nearest big ship of ours and close to 4.5 km, firing when their nose is on;
  - the Sparks guard and go for whatever comes inside their leash;
  - the Clinkers strike at the carrier with the weapons' own torpedoes;
  - the *Ember Wife* casts off and, 3 minutes later, burns along her nose for a jump point 100 km out. With the
    numbers as they are she jumps about 11½ minutes after the alert. Stop her drive (two torpedoes on it) and she is
    adrift: a prize.
- **Parts and crew**: every hit goes on a part (nearest to where it landed, else by share). A wrecked drive leaves her
  adrift, a gun or turret silent, a rack side launching nothing more; a wrecked spine or keel breaks her up (no
  prize). Hits on her bow, hub or bridge kill some of her crew, hands first. `torpedoHit(u, part)` is a Skua's
  torpedo on a locked part; two anywhere disable a Cleaver.
- **Their guns**: the Cleaver's slug is seen flying and its hit, rolled at the shot, lands on arrival (the carrier
  through her integrity, a craft's hull, the fighter you fly through her parts). Close-in guns at fighters inside
  1.5 km. Sparks shoot craft. The Kiln are in the cheap fight (fleet.mjs `fight`: ours fire at them through
  `kiln.hit`), in your guns' and missiles' lists (`guns.foes()`, `heatSources()`), on the map (their cards say what
  each is doing, what is out, how many aboard), and in your sight.
- Nothing runs unless a Kiln fleet is spawned: `?kiln=1` on the carrier's page for the Hot Work layout, or
  `kiln.spawn(spec)` from a mission. Their dice are their own. `__carrier.kiln` (`info()`, `raise(why)`,
  `torpedoHit(u, part)`, `spawn()`, `save()`/`load()`).

## What is left, in build order

1. **Targets in the cockpit** (D1): its own piece, see its session.
2. **Gas and tankers** (D2, D3): its own piece.
3. **The Skua** (D4, D5): its own piece. Its torpedo calls `kiln.torpedoHit(unit, part)`.
4. **The breach and the crews** and 5. **the Hot Work mission**: built (29 November 2026), below.
6. Not yet: their drives seen from far off as the raider's are (a plume point), the Cleaver's slug as the weapons'
   own projectile (it is a cheap one of the Kiln's), Sparks dogfighting your fighter with a real `Flight`.

## The breach and the mission (built, 29 November 2026)

- **The mission** (`content/missions/hot-work.json`, first in `index.json`'s `order`, so the game opens on it, D11;
  its burn goes on to *First light*). It names its fleet by `kiln: "hot-work"` (`src/core/kiln-layout.mjs`
  `KILN_LAYOUTS`, plain data the headless rules read too) and each Kiln ship it cares about is a thing of kind `kiln`
  with its `unit`. Objectives: find them (a scan, 15 km), take the *Ember Wife* (a `board` objective, `want: claim`),
  and the two Cleavers (optional, either). The rules (`src/core/missions.mjs`) follow each Kiln ship's state through
  `world.kiln(unit)` (`st.ks`: under way, adrift, gone), fail a board objective when she jumps or breaks up, and pay on
  the claim. The fleet is kept in the mission's own save (`st.kiln`, kiln.mjs `save`/`load`), so it survives every
  crossing. `tools/check.mjs` plays it through with a stand-in Kiln that is struck a minute after the hunt opens.
- **The breach on the map** (D8): a Kiln ship adrift, the Shrike picked, right click her (or "Board with" on her card):
  the Shrike comes in on her beam (a Crucible: her aft quarter, out of her bow turrets' arc), and under
  `BREACH.still` m/s within `BREACH.reach` (`big` for the Crucible) for `BREACH.secs` s her collar is through.
  Twelve marines (`BREACH.party`) fight her wardens as the cheap fight (`CheapBoarding` with the marines' odds,
  `BREACH.k`). A cutter can board her too, with her crew of three. The Shrike is armoured against the Kiln's guns
  (kiln.mjs `armour.frigate`) and the Crucible's turrets bear forward only.
- **Into the fight** (a Cleaver; the *Ember Wife* is fought on the map only): "Go into the fight" on her card loads
  her page, `carrier.html?ship=cleaver&host=shrike&docked=1&board=<thing>&from=frigate-shrike&home=carrier&breach=1`.
  The Cleaver is `ships/cleaver/` (`node tools/cleaver.mjs`: 60 m, one deck, her lock to port, the wheelhouse; six
  `hostile` Wardens and sixteen `surrender` hands). The Shrike lies with her collar's mouth at the Cleaver's lock
  (prize.mjs `breachPose`). boarding.mjs, for a Kiln ship (`rec.kiln`):
  - the party is the marines (`marinesOf(12)`, placeholder names), four at a time (`FIGHT.stack`): the rest wait in
    the collar and come through as those ahead go down;
  - her Wardens are armoured (`WARDEN`: seven of a marine's hits) and every other one holds his room;
  - her hands give up when one of you sees them or a shot goes off close by, and all of them once the Wardens are down;
  - sight goes from room to room only through a door (`clear`, `doorAt`: her rooms are built wall to wall);
  - E at her lock, or zooming out, goes back to the carrier's map (`mapParams`), where the fight's state comes into
    the mission (missions.mjs `fromPrize`) and the cheap fight goes on from it if it is not done.
- **The breach flown by hand** (D8, `src/carrier/ram.mjs`): on the Shrike's own page (go into one of her crew from her
  card on the map, then take her helm). The carrier's page leaves the Kiln ships adrift in the fleet note (kiln.mjs `near`, in her frame);
  they are drawn here. Inside 400 m the collar runs out by itself and a card says how fast you are closing and what
  that will do. Collar first into her hull: under `BREACH.ram.soft` (2 m/s) a clean catch, under `hard` (6) some
  marines knocked about, under `wreck` (12) the Shrike's bow holed too (integrity.mjs `arrive` at the collar), and
  at `wreck` or over the collar crumples: no breach, and the map's Shrike can breach nothing more this mission
  (`s.collar`). Caught, she is clamped (`hold`), the fight is in the voyage's prize record, and E goes into a
  Cleaver's fight (back to the map from there with the Shrike where she lies, `hostOut`).
- **The debrief** (D9): when a Kiln ship is taken (on the map or on her page) the rules write `st.debrief`
  (prize.mjs `debriefOf`: how hard it was from the marines' hurt and the wardens' fight, the wardens alive to the brig,
  her hands who sign on, fewer the harder it was and the more of them died) and the card `#c-debrief` shows the
  marines' talk (`content/kiln/debrief.json`, by `clean`, `hard`, `bloody`). The brig and those who sign on go into
  the mission's state (`s.brig`, `s.joined`); the burn card lists them and the hands come aboard as recruits.
- **Claimed**: a prize crew from the departments (missions.mjs `kilnCrew`), and she is off the board as a foe.

What is not done: the brig is a count, not people in the Shrike's brig room; the Ember Wife has no inside (her fight
is the cheap one only); the Kiln ships on the Shrike's page stand still and are only a box to the collar (no hull
contact anywhere else, no guns); a wrecked collar is not mended; the marines' and debrief's words are placeholders for
the story pass, and nothing of it is recorded.
