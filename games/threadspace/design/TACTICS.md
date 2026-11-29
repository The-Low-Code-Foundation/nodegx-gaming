# Fighting on the map: tactics (29 November 2026)

The play-test against the Kiln found seven things wrong with how the cheap fleet fights. This is what was decided and
built for each, and where it lives. The rules are in `src/carrier/tactics.mjs`, used by both sides: ours on the map
(`fleet.mjs`) and the Kiln (`kiln.mjs`). The guns' looks are in `src/carrier/skirmish.mjs`.

## The rule under everything

A drive pushes only along the ship's nose. To speed up she points where she wants to go and burns. To stop she turns
over and burns the other way. Her jets are small. Nothing slides at a set speed, and nothing brakes without turning first. An
attack is therefore a **chase**, worked out afresh every step against where the target is now, never a move to a point.

## 1. Ships flew to where the enemy was and stopped there

An attack used to be a `Mover` move to the foe's place at the moment of the order: turn, burn, flip, brake, stop. A
fighter stopped dead where the target had been and was circled.

- **Fighters** fly `dogfight()` (below).
- **Gunships** (cutters, frigates, a flight of Skuas on Attack) fly `chase()` to a station off the target (`fleet.mjs`
  `stationOf`): `ENGAGE.stand` (0.7) of the gun's reach off her. Off a Cleaver or the Crucible, the station is on her
  aft quarter, out of her spinal gun's line and her bow turrets' arc.
- `chase()` works out its closing speed each step from what she can still stop from (`stopSpeed`: the flip time, then
  a burn at 80% of the drive). It adds the target's own velocity and a lead on its acceleration. `fleet.mjs` `track`
  measures each foe's acceleration (smoothed, every 0.25 s).
- The map draws an attack as a dashed line to the target as it is now (`space-map.mjs` `planOf`, `chase: true`), not
  as a plan that stops.

## 2. The Shrike could not catch a Cleaver, and could not take one

- The Kiln's big ships now fly by the same rule (`kiln.mjs` `push`): the drive along the nose, the jets slow. A Cleaver
  keeping her spinal gun's nose on you can back off only on her jets (0.25 m/s²). The Shrike runs her down at 3.75 m/s².
- `KILN.cleaver.stand` went from 4,500 to 3,600 m, inside the carrier's turrets' reach of 4,200 m.
- **Taking a ship.** Our gunners firing from abaft her beam (within 75° of astern) lay on her **drive**, not the nearest
  part (`fleet.mjs` `fight`). With the drive out she goes adrift, and the radio says she can be boarded. Shot from
  elsewhere, the nearest part takes the hit. The keel breaking leaves her no prize.
- Tested: the Shrike ordered on Cleaver A from 12 km had her adrift, drive out, keel whole, in about 165 s. She then
  took on the next contact.

## 3. A formation flipped as one rigid shape

- A formation's slots are laid along its **course** (`g.course`, a quaternion that turns toward the way it goes at
  `WING.turn` rad/s), not along the lead's nose. The shape stays put while the lead turns over.
- Each wingman flies to its slot on a spring (`fleet.mjs` `wingmen`). Its acceleration is capped at its own drive and
  its nose follows the lead's after `WING.beat` × its place in the line (0.45 s each), from `noseHist`. So a flight's flip runs
  down the line. A wingman more than `WING.far` from her slot points the way she is going, to catch up.
- A formed-up move (`formsFrame`) delays each member's nose the same way.
- Tested: a flight's flip read 179°, 135° and 106° across the three at one moment, about 100 m apart.

## 4. The dogfight: the standard moves

`tactics.mjs` `dogfight(s, S, gun, T, threats, dt, rand)` is a fighter with fixed forward guns. It keeps its own state
in `s.df`.

- **Set up the pass** (beyond 1.3 × gun range): close on a slant (`PASS.slant`) along her own axis across the line of
  sight. The closing speed is no faster than `PASS.v` plus a little per km, at most `PASS.max` (300), and 0.7 of what
  she can stop from by the edge of gun range. The target may be closing too. Closing faster than that by `PASS.check`,
  she turns over and checks before the merge.
- **Gun run** (in range): the nose on the lead point (`leadPoint`: time of flight, the relative velocity, the
  target's acceleration), firing while within `gun.cone`. She closes slowly (`PASS.close`) and keeps moving across
  the line (`PASS.across`), so she is never a still target.
- **Pass and reverse**: inside `PASS.near` she opens a little rather than stopping. Her nose stays on the target as she
  goes by, and her drive, pointing back at it, takes out the opening: the zero-g reversal, shooting all the way.
- **Jink**: under a gun (an enemy inside `THREAT.range` with its nose within `THREAT.cone` of her), she changes her
  slant every `JINK` seconds.
- **Break**: under a gun she is not pointing back at, she burns hard square to the threat's line for `BREAK.secs`. Then
  the threat becomes her target (`retarget`). Once every `BREAK.every` s at most.
- Wingmen pick their own targets (`fleet.mjs` `pickFor`): whatever is on a flight-mate's tail first. Otherwise every
  other wingman takes another of theirs near the lead's target, so two of ours are not on one while another goes free.
  They look again every 4 s. The Kiln's Sparks keep the target they have unless another is much nearer.
- Hits: `hitChance(base, d, range, crossing)`, better close and worse across a fast-crossing line. The guns fire only
  when `onTarget`.
- Tested: three of ours against eight Sparks from 14 km killed or set adrift five in about 200 s. The fight stayed
  inside about 1 to 5 km at 100 to 300 m/s between them; it had been 2 to 19 km at up to 700 m/s.

## 5. The carrier's guns and the gunships' turrets

- The carrier's turret crews lay on Kiln ships when there is no raider (`weapons/turrets.mjs` `kilnPick`, `kilnBears`).
  Fire control's designated target comes first, then the nearest Cleaver or Crucible, then the nearest Spark or
  Clinker. Ships adrift or broken are left alone unless designated. Their laying error against a Kiln ship is held to
  what it would be at about 700 m: the fire control director lays at that range, not the crew by eye.
- The flak takes Sparks and Clinkers, and a Cleaver or the Crucible inside `raiderRange`. The close-in guns take Kiln
  craft inside `fighterRange` (`weapons/pdc.mjs` `kilnOf`, `kilnAcc`, `flakBurst`, `roundsFrame`).
- A cheap gunship's turrets fire all round, and her model's turrets train on her target (`skirmish.mjs` `aim`). A
  fighter's guns fire only along her nose.
- **TIGHT** now also covers self-defence: what she was told, her own target in a fight, and any hostile within 1.2 ×
  her gun's reach (`fleet.mjs` `fight`, `may`).

## 6. Seeing the fight

`skirmish.mjs` (`G.skirmish`, `__carrier.skirmish`) draws the cheap fight in the 3D world. It uses `Math.random` only,
no lights and no colliders.

- `shot({ from, to, vFrom, vTo, kind, n, hit, side, mesh, scale })`: a burst of tracers. Each round flies at its gun's
  speed, led, and alternates between the turrets that bear. A hit ends in a flash; a miss flies on past and fades.
  Kinds: `cannon`, `turret`, `pdc`, `flak`. Ours are warm orange-white, theirs violet-red.
- `aim(mesh, target, dt)`: trains a model's `turret-dorsal` / `turret-ventral` and their guns.
- `boom(p, { size, v, kind })` (`craft`, `ship`, `big`): a flash, the fireball, gas, sparks and an ember. A ship also
  gets tumbling pieces and later blasts.
- `hit(p)`: one flash and spatter.
- `frame(dt, camera)`, then `view(camera)` before each `puffs.flush()`.
- Every effect keeps a smallest angle on the screen, so it reads from kilometres off. Zoomed out further, the map's
  overlay (`space-map.mjs` `drawFight`) draws bursts as dashes and booms as rings.

## 7. Done with its target, a unit sat still

- An attack whose target is down goes on to the next hostile within `ENGAGE.next` (9 km for a flight, 12 km for a
  ship) and says so on the radio. With none, it holds (`attackTarget`, `attackOver`).
- A unit that is holding or idle, escorting, or (a flight) on a move not in formation engages by itself
  (`autoEngage`), once a second, when a hostile comes near: 7 km for an idle flight (`ENGAGE.idle.flight`), 3 km for
  a flight on a move (`ENGAGE.moving`), her gun's reach plus 1.5 km for a ship, or 8 km of what she escorts
  (`ENGAGE.escort`). Not on HOLD, and never a tanker, a flight at bingo or a frigate's rider. The attack is put in front of its plan (`auto: true`),
  and when it is over the unit goes back to the plan ("Clear. Back to it.").

## Numbers

All in the modules: `PASS`, `THREAT`, `BREAK`, `JINK` (tactics.mjs); `ENGAGE`, `WING`, `GUNS` (fleet.mjs); `KILN`
(kiln.mjs). None of it runs on the scripted pages: the fleet waits for an order, and the Kiln for a spawn.
