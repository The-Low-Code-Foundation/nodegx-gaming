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
4. **The breach and the crews**: the Shrike's ram mode (claws, 12 marines, a prize crew), the Wardens fought and the
   hands surrendering (they join your crew sim afterwards: the debrief, D9), the brig, and her helm taken as phase 9's
   boarding does.
5. **The Hot Work mission**: `content/missions/hot-work.json` spawning this layout (`kiln.spawn`), the objectives
   (claim the Cleavers, stop and claim the *Ember Wife*), the run to the jump point shown on the map, the debrief,
   and making it the default start (D11). Needs the Kiln kept across a crossing: `kiln.save()`/`load()` exist but are
   not yet put in the voyage's fleet note. (Time compression already holds at ×1 with a Kiln ship inside weapons range,
   your fighter near one, or an alerted Cleaver within 30 km: contacts.mjs `hold`.)
6. Not yet: their drives seen from far off as the raider's are (a plume point), the Cleaver's slug as the weapons'
   own projectile (it is a cheap one of the Kiln's), Sparks dogfighting your fighter with a real `Flight`.
