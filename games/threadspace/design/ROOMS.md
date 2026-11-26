# Rooms brought to life

Asked for on 25 November 2026 as item 4 of "Next in this series" (ROADMAP.md, "The lived-in ship"), and built
overnight with nobody to ask (the last section lists what was decided). The aim: a room aboard is not a set you walk
through but a place where something is going on, by the ship's clock, that you can take part in and that answers when
the ship is in trouble. Your trade's rooms come first, starting with the galley hand's: the galley, the mess and the
senior rates' mess, in the forward drum.

## What a room brought to life has

Four things, every room, in the same shape:

1. **A job for the ship.** What the room is for, and its **day**: the periods of the ship's clock it runs through
   (breakfast on, breakfast served, clean down, dinner on…), each saying what is going on there.
2. **Someone with a reason to be there.** Its **keeper** (a named person: the galley's is Leading Cook Toma), at a spot
   in the room in the hours they work, with a "Talk to" use and something to say in each period; and the **hands**
   the drums already draw (hands.mjs), now told by the room's day how many, in what poses, from which departments.
3. **A use for you.** **Tasks**: uses that appear in the periods that call for them, for the trade that does them
   (or for anyone), at a spot in the room. You hold to it for a few seconds (the label counts it down), and the keeper
   says it is done. A task may need a thing you carry (`needs`, content/things.json): it is the first use of your
   trade's things. What you have done today is kept in the voyage.
4. **A reaction to events.** **Events**: what the room does at action stations, a fire (in it, or elsewhere aboard),
   a hull breach (in its drum, or elsewhere), and after the stand-down: which period it goes to (`secured`, `out`…),
   whether the hands leave, and what the keeper says if you are there.

Around those, the **props**: what is drawn live over the baked set and changes with the period (the hobs lit, steam
off the stock pot, food in the servery's wells, the menu board's words). Props are code, one builder per name, small
and cheap (boxes and cylinders on the palette, a few additive planes, one canvas per board); a period lists the
props it shows (`show`). Everything else is data.

## The data: `content/rooms/`

One file per room brought to life, and an `index.json` listing them (`rooms`). A room file:

| field | what it is |
|---|---|
| `id`, `ship` | the room (an id in the ship's layout: a compartment or a drum room) and the ship (`carrier`) |
| `job` | one sentence: what the room does for the ship |
| `trade` | the trade whose room it is (content/professions/), or null |
| `keeper` | `who` (content/people/), `body` (the model), `pose`, and `spots` by name: `{ at: [x, z], yaw }` in the room's frame (a drum room's segment frame) |
| `day` | the periods, in order, each `{ id, hours: [from, to], doing, keeper: spot name or null, hands: { n, poses, depts } or null, show: [props], say: [lines], tasks: [task ids], menu }`. The first period whose hours hold the ship's time is the one in force; a room with no period then is quiet (no keeper, no hands, nothing shown) |
| `periods` | periods only an event puts the room in (`secured`, `out`, `action-messing`…), the same shape, no `hours` |
| `tasks` | `{ id: { label, at: [x, z], r, secs, trade, needs, lacks, doing, ask, done, says } }`: the use's words, where, how long you hold, who may (a trade id or `all`), the thing it needs and the line when you lack it (`{where}`: where that thing is now), the label while you hold, the keeper's order to the room's own hand, what you are told when it is done (`{menu}`: the period's meal), the keeper's answer |
| `events` | `stations`, `fire-here`, `fire`, `breach-here`, `breach`, `stand-down`: each `{ period, mins, say, clear }`: the period the room goes to (for `mins` ship minutes, or while the event lasts), the keeper's line (or the room's, said by its hands), and `clear` (the hands get up and leave, as at action stations) |
| `meals` | (a mess) which galley period's food it serves: the menu comes from the galley's file, so one place says what is for dinner |

The props and the room's kind (`galley`, `mess`) are known to the code (`src/carrier/sets/life-props.mjs` `PROPS`);
`tools/check.mjs` checks each room file: the room exists on the ship, the keeper has a file and a cast, every spot
stands inside the room, the periods' hours are times and do not overlap, every `show` names a prop the room's kind
has, every task's thing is in content/things.json and its trade exists, every event names a period, every line passes
the glossary.

The code: `src/core/life.mjs` (pure: load the rooms, the period at a time, the checks' helpers), `src/carrier/life.mjs`
(`RoomLife`, `__carrier.life`: each half second, for each room, the period in force or the event's; the props; the
keeper placed out of your sight; the tasks; the events off the bus and `ship.stations`), and hands.mjs, which asks
the room's day for its rows before the routine's `drum.rooms` and `drum.uses`, keeps off the spots a room keeps for
you, and empties a room an event clears.

## The galley in full

The galley hand's rooms: the **galley** (forward drum, outer deck, segment 17), the **mess** ("Galley and mess",
segment 3) and the **senior rates' mess** (segment 10). Food goes round the ring from the galley to the messes in hot
cabinets; each mess serves from its own servery.

### The galley's day (ship's time)

| hours | period | what is going on | Toma | cooks | shows |
|---|---|---|---|---|---|
| 05:00–06:30 | breakfast on | the ranges lit, bacon and eggs, porridge in the boiler | at the pass | 3 at the line | hobs, steam, oven |
| 06:30–08:00 | breakfast served | the hot cabinets go out to the messes; the line ticks over | at the pass | 2 | hobs, steam |
| 08:00–09:30 | clean down | the line scrubbed, the dishwasher running | by the sinks | 2 | dishwasher |
| 09:30–11:30 | dinner on | the midday meal (the ship calls it dinner): veg prepped on the island, the stock pot on | at the island | 3 | hobs, steam, oven, veg |
| 11:30–13:30 | dinner served | | at the pass | 2 | hobs, steam |
| 13:30–14:30 | clean down | | by the sinks | 2 | dishwasher |
| 14:30–17:00 | supper on | the evening meal; the bread for tomorrow proving | at the island | 3 | hobs, steam, oven, veg, dough |
| 17:00–19:30 | supper served | | at the pass | 2 | hobs, steam |
| 19:30–21:00 | clean down | the last of it, the galley shut for the night | by the sinks | 1–2 | dishwasher |
| 21:00–22:30 | shut | one light on, the stock pot on low | (none) | 0 | steam |
| 22:30–23:45 | the soup | the duty cook makes the night watch's soup | (none) | 1 | hobs, steam |
| 23:45–05:00 | shut | | (none) | 0–1 | |

The galley hand's tasks:

- **Prep the veg** at the island (dinner on, supper on): needs your **knife roll**. Without it: "Your knife roll's in
  your locker, hand. Go and get it." The first use of the knife roll.
- **Mind the stock pot** at the boiler (breakfast on, dinner on, supper on).
- **Scrub the line** at the hobs, **load the dishwasher** at the sinks (the clean downs).
- **Make the night watch's soup** at the hobs (the soup): needs your **recipe card**, Toma's own soup, written out for
  you. The first use of the recipe card.
- In the messes: **serve** at the servery (every meal served), **clear the tables** (each clean down).

Anyone may **get a meal** at a mess's servery while it serves (a line with what is on), or a mug of the soup in the
mess from 23:45 to 00:30.

### Leading Cook Toma

At the pass (between the line and the island) or the island while the galley works, gone when it is shut. Talk to her
and she says what is going on and, to her own galley hand, what to do now ("Veg for dinner, hand: the island. Knife
roll."); when a task is done, she says so. Her lines are subtitles until they are recorded (`tools/voices.mjs`, not run
tonight: it costs money).

### Events

- **Action stations** (`ship.stations`): the galley is **secured** (ranges off, nothing lit, nobody there: hands.mjs
  empties the drums as before); a line if you are in the room ("Ranges off, gas isolated. Galley secured. Go!").
  After the stand-down: **action messing** for an hour of the ship's clock: sandwiches and soup at the messes'
  serveries, whatever the clock says.
- **A fire in the galley** (a damage control job of kind `fire` in the room): **out**: ranges off, the cooks get up
  and leave, Toma shouts it. A fire elsewhere aboard: the ranges are turned down while the job lasts and Toma says why
  (a fire drill is the same: the damage control centre's "Call a drill" raises one).
- **A hull breach** in the forward drum (the bus's `breach` in a room of the same drum half): **out** for a quarter of
  an hour; anywhere else aboard: ranges off for ten minutes. Condition one is action stations.

The messes follow the galley: serving when it serves (food in the wells, the urn steaming, the menu on the board),
clean when it cleans, the soup at night, secured and cleared at action stations, action messing after.

## Next, in order

1. **Each trade's first room** (the first in its `rooms`): damage control's `repair-fwd` (the party's kit check at the
   start of each watch; the board of open jobs; you check a locker), deck's `hangar` (the morning's walk-round of the
   parked fighters; the tally board's first use), stores' `boat-stores` (issues by the clock; the stock tablet), the
   mechanic's mate's `boat-shop` (a bench job; the torque wrench), hydroponics' `garden` (the harvest and the lights'
   day; the secateurs), environmental's `fan-fwd` (filter rounds; the filter gauge). Each is a file in
   `content/rooms/`, its leading hand as keeper, and its props in `PROPS` (most need two or three).
2. **The cutter's eight** (`flight-deck`, `crew-space`, `mess-nook`, `eng-room` and the rest of `ships/cutter/`): the
   same files with `ship: "cutter"`; the keepers are her crew (`cutter-cdr`, `cutter-eng`, `cutter-gunner`), and the
   day follows her own clock (she has no routine: the periods would need `deep.mjs`'s states instead of hours, a
   field `when` beside `hours`).
3. **The five boat rooms over the berths** (`boat-ops`, `boat-gear`, `boat-stores`, `boat-shop`, `flight-equip`): the
   cutters' own crews between sorties, and what changes when a cutter is out.

## Done when

- The galley, the mess and the senior mess change through the day in the pane, with Toma at work, the cooks drawn by
  the period, the props by the period, and the galley hand's tasks there to do (the knife roll and the recipe card
  used); action stations, a fire and a breach change them.
- `node tools/check.mjs` checks `content/rooms/` and passes, and `node tools/check.mjs cutter` too; `runAll` holds its
  baselines (the room life adds no colliders and draws no random numbers).
- CLAUDE.md has "How to bring a room to life", and the code map; ROADMAP.md says what was built and what is left.

## Decided overnight, for the player to overturn

- **The life is data, the props are code.** A room's day, keeper, tasks and events are a file; what is drawn is a
  short list of named builders, because a prop is a shape and that is code in this game everywhere else.
- **Meals by their naval names**: breakfast, dinner (midday), supper (evening), and the night watch's soup at 23:45
  for the middle watch going on and the first coming off.
- **Toma works the galley, not the messes.** The messes have hands serving (drawn by hands.mjs), no keeper of their
  own yet; the senior mess's steward is for later.
- **Tasks are held, not mini-games.** E at the spot and stay there for `secs` real seconds (12 to 25), the label
  counting down; walk away and it stops. Nothing is spoiled if you never do them: they are the trade's day, not orders,
  and the career's orders are untouched (no new steps, so no saved career resets).
- **A task done is kept for the day** (the voyage's `rooms`), so Toma does not ask for the veg twice.
- **Getting a meal is a line, not a sit-down.** You take a tray and are told what is on it; there is no sitting at a
  table for the player yet.
- **Action messing for an hour after any stand-down**, whatever the clock; then the room goes back to its day.
- **A fire anywhere turns the galley's ranges down**, not only one in it: a galley is where fires start, and a crew
  that has just heard the alarm does not leave a pan on.
- **Toma's lines are subtitles**, by her name in the room's colour (`#c-sub b.room`), and are not recorded tonight.
- **Toma stands aside from the muster.** While her section musters in the galley, the routine's muster draws the
  leading hand (as it did); the room's Toma is not drawn then, so there is never two of her.
- **Nothing to eat in the senior rates' mess for a junior hand.** Its tasks are serve and clear (a galley hand's work);
  taking a meal or the soup is in the junior mess only.
- **A thing you lack is named where it is**: "in your locker", "on the shelf at your rack", "in your stowage aboard the
  cutter" (`{where}`), so the refusal tells you where to go.
- **The keeper walks round the furniture** while you watch (`pathIn`: a 0.3 m grid inside the room, the colliders grown
  by a body's width, the path smoothed by line of sight), and is simply put in place while you cannot see the room.
- **The serving hands are drawn by hands.mjs**, as every drum room's hands are, but the room says how many, in what
  pose and on which spots (`first`: the servery's hands take their poses before anyone sits), and keeps them off the
  keeper's spots and the task spots (`inWay`).
