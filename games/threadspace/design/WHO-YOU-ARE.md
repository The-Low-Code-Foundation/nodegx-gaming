# Who you are: a trade, a body, and a berth of your own

Asked for on 25 November 2026, after the sound pass (ROADMAP.md, "The lived-in ship"). The aim: before the first
order, you choose who you are aboard, and you wake in a bunk that is yours, with your own things in it, that you can
stow and take things from. The carrier should feel like a place you have an anchor in, not a maze you were dropped
into. Your trade is also the first thread into the living-rooms work that follows: each trade belongs to rooms, and
when those rooms are brought to life (a job for the ship, people with a reason to be there, a use for you, a reaction
to events) yours come first.

## What is there today

- The career is the player's (`content/careers/service.json`, saved in the voyage, `src/core/voyage.mjs`). Its
  `start` wakes you as `Hand` in `quarters-c` (forward drum) and says you are assigned to a cutter as her fourth hand.
  Chapter one is 21 orders across both ships.
- Your line on the watch bill is fixed in `ships/carrier/watches.json` `you`: section blue, part "Damage control party",
  muster `repair-mid`, bunk in `quarters-c`. `watch.mjs` `bunk()`, `sleep()` use it.
- The start screen (`carrier.html`, `main.mjs` `go(how)`) has carry on, start again, free roam. Nothing asks who you
  are.
- People are Rocketbox bodies (`assets/people/`: three women, three men, and the two soldiers whose clothes are the
  uniforms), dressed by `crew.mjs` through the wardrobe (`wardrobe.mjs`). The wardrobe already separates skin from
  clothes in each body's texture (the mask's skin channel) but deliberately never changes skin.
- The only things you carry are damage-control kit (`damage.mjs` `dc.carry`, a `Map` of kit id → state, drawn from the
  passage lockers and racks). There is no general inventory and nothing personal anywhere.
- Quarters are a set (`sets/quarters.mjs`): racks three high, a double locker between each, lockers on the inboard
  wall, a table. Every rack and locker is the same and nobody's.

## The tasks

### 1. Trades as content

`content/professions/<id>.json`, one per trade, with an `index.json`, checked by `tools/check.mjs` (a new section: every
room exists, the muster spot is inside its room, every item is known, the department exists). A trade says:

- `title`, a one-line `pitch` for the card, and `blurb`: what the job is aboard a carrier, in plain words.
- `dept` (the collar colour, `crew.mjs` `DEPTS`), the watch bill's `part`, `muster` room and spot, and which
  quarters you bunk in (`bunk`: room and spot).
- `rooms`: the rooms the trade works in. These are what the living-rooms work will bring to life for you first.
- `items`: what your locker holds from the start (trade things, below) and `kit`: anything you start carrying.
- `leading`: your leading hand (a person in `content/people/`, existing or new).
- `start`: the line you wake to, in place of `service.json`'s single `start.say`.

The draft list (low-level, all ratings, each on real rooms in today's layout). Offer six to eight; the player picks:

| id | Trade | Works in | Locker holds (besides the personal things) |
|---|---|---|---|
| `dc` | Damage control hand (today's default) | `repair-fwd`, `repair-mid`, `damage-control`, `dc-store`, `switchboard` | a torch, a spare seal kit |
| `deck` | Deck hand, hangar crew | `hangar`, `hangar-lock`, `boat-gear`, `flight-equip` | tether clips, a tally board |
| `stores` | Stores hand | `boat-stores`, `mid-stores`, `cold-stores`, drum `stores` / `main-stores` | a stock tablet, a pack of tags |
| `galley` | Galley hand | drum `galley`, `mess`, `senior-mess` | a knife roll, a recipe card |
| `mech` | Mechanic's mate | `boat-shop`, drum `machine-shop`, `eng-workshop`, `pipe-shop` | a torque wrench, a parts tin |
| `elec` | Electrician's mate | drum `elec-shop`, `switchboard`, `avionics` | a meter, a spool of wire |
| `ordnance` | Ordnance hand | `ordnance-shop`, `armoury`, `torpedo-room` | a fuze key, a checklist |
| `medic` | Medical orderly | drum `medbay` | a first-aid pouch, a pocket handbook |
| `comms` | Communications rating | `comms`, `sensor-ops`, `sensor-proc`, `boat-ops` | a headset, a code card |
| `garden` | Hydroponics hand | drum `garden` | a seed tin, secateurs |
| `air` | Environmental hand (air and water) | `fan-fwd`, `fan-mid`, drum `laundry` | a filter gauge, spare filter |

You are still assigned to the cutter as her fourth hand: the trade is your work aboard the carrier between sorties
(your watch, your muster, your leading hand), and later the edge you bring to her crew. Leave the edge for later; write
nothing that depends on it.

### 2. The card: who you are

On a fresh career only (start again), before `career.begin(true)`: one card over the start screen, in the game's own
look (`carrier.css`), keyboard and mouse:

1. **Trade**: the list as cards (title, pitch, where you work, what is in your locker).
2. **Body**: woman or man, then skin tone as a row of swatches (six to eight, light to dark), shown live on a turning
   figure in the duty suit (the `outfits.html` turntable is the place to start).
3. Optionally a **name** for your bunk plate and the subtitles. The recorded voices never say it: they say "hand"
   or your rank, as now.

Saved in the voyage (`voyage.career.you`: `{ trade, body, skin, name }`) so both ships' pages read it. Free roam
skips the card with defaults (`dc`, the first body). A save from before the card gets the defaults and is not reset.

**Skin**: add a skin tint to the wardrobe, using the skin channel it already has (`wardrobe.mjs`; it leaves the face's
features to the texture's own shading and changes only the tone). It is for your body only: the crew keep the faces
they have. **The body** is a Rocketbox person by gender (`assets/people/index.json`), so the arms session after this
one (ROADMAP.md: hands on holds and controls) can draw your own arms from it, gloved in the duty suit, bare off duty in
the drums.

### 3. Your berth

In your quarters, one rack and its locker become yours (`sets/quarters.mjs` builds the room; mark the one at your
`bunk` spot):

- **Lived in**: your name on a plate on the rack's end, the curtain half drawn, a reading lamp you can switch (E), a
  shelf with your things on it, a photo and a postcard taped to the inside of the locker door, a blanket that is not
  the issue grey. Everyone's rack can carry a little of this (seeded per rack, cheap, baked), so yours is the one you
  know, not the only one that is dressed.
- **Your locker** (E to open): a small grid of slots on a card, what is in it and what you carry. Take and stow.
- **Personal things** everyone starts with, picked from a small pool by a seed off your save (so yours stay yours):
  a photo, letters or a tablet of them, a mug, a paperback, a small plant or a charm, a pair of headphones. They do
  nothing yet but be yours; a few can be put on your shelf or pinned up, and stay where you put them.
- **Trade things** (the table above): a few useful later, none useful yet. Nothing in the locker should be pretend: a
  thing that is drawn and named is a thing the living-rooms work will give a use.

### 4. Carrying things

A general inventory beside the kit (`src/core/kit.mjs` or similar, saved in the voyage): a few slots on you (the duty
suit's pockets and a thigh pouch), the locker's slots, and the cutter's own small stowage at your rack in her
`crew-space`. Things go with you across the change of ship. Damage-control kit stays in `dc.carry`, but the card shows
both. Weightless rooms: nothing is dropped loose in this session; a thing is carried, stowed, or put on a shelf.

### 5. The career and the watch bill read your trade

- `service.json`'s `start` takes its words and place from the trade (bunk room, the wake line).
- `watches.json` `you` becomes the trade's line (part, muster, leading hand); the routine reads it from the voyage.
- One new early order before the cutter: "Stow your gear in your locker" (open it, put one thing away, take one
  thing with you). Adding a step resets saved careers, as `Career.saved` already does.

## Done when

- A fresh career opens the card; each trade can be chosen; body and skin change the turning figure live.
- You wake at your own rack in your trade's quarters, with your name on it and your things in the locker; you can take
  and stow; it survives a reload and the trip to the cutter and back.
- The watch bill, the muster and the leading hand follow the trade.
- `node tools/check.mjs` passes with the professions section; the scripted checks hold except `service` and `career`,
  which are re-baselined with the reason in CLAUDE.md (the new order, the start from the trade).
- Seen in the browser with the sound muted (keep the audio graph connected through a zero gain, CLAUDE.md
  `ambience.mjs` row).
- CLAUDE.md has a "How to add a trade" section, and ROADMAP.md says what was built and what is left.

## Not in this session

Your arms drawn in first person; the trades' rooms brought to life; anything a trade item does; recording the new
lines (they show as subtitles until `tools/voices.mjs` is run).

## To put to the player

- Which six to eight trades go in the first card (the table has eleven).
- Whether you choose a face (from the six people) or only woman or man and skin tone.
- Whether you name yourself.

**The player's answers (25 November 2026):** seven trades: damage control, deck and hangar, stores, galley,
mechanic's mate, hydroponics and environmental. Woman or man, then one of three faces, then the skin. No name: the
plate says your trade and rack, the voices say "hand". Built the same day: ROADMAP.md, "Who you are".
