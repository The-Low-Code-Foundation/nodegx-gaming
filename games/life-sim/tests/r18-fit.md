# Round 18 checks: a pot of flowers, and Sims that fit the furniture

Measured in headless Chromium (no window, no sound) on the classic flat, `?seed=5&freewill=0`, by putting a Sim on each
thing through the game's own code (`Sim.lieDown`, `Sim.perform`, `Life.command`) and reading the posed body's bones and
skin (`SkinnedMesh.getVertexPosition`). Distances in metres.

## A pot of flowers (R18-01)

| Check | Result |
|---|---|
| Bought and placed at home (`placeExtra`) | a terracotta pot, leaves, 14 flowers in five colours; 4 draw calls (the old plant: 3) |

## Lying in bed (R18-02)

The single bed is 1.8 long; its mattress top is at 0.37, its pillow at 0.49, and its headboard's inside face 0.85 from
the middle (`world.mjs` `lieProfile`, read from the model).

| Check | Before | After |
|---|---|---|
| The body's height over the mattress | hips' bone at 0.58: floating about 0.11 above it | hips' bone 0.10 over the mattress; heels and legs within 0.03 of it |
| The top of the head | 0.16 through the headboard | 0.05 short of the headboard, on the pillow |
| The feet | 0.33 in from the foot end | at the foot end |
| The pose | the standing idle laid flat: stiff, arms at the sides | knees a little up, one hand on the tummy, the head turned on the pillow (`sim.mjs` `POSES.sleep`) |
| The double bed (shop `bigBed`, its pillow 0.16 high) | both sides measured down the middle, between the pillows | each side on its own half's pillow; the second side lies the other way round; the inner hands meet |

## Sitting (R18-02)

| Seat | Before | After |
|---|---|---|
| Dining chair | sat 0.01 into the seat, feet on the floor | the same (the slide moves it 0.01) |
| Toilet | sat 0.01 into the seat | the same, 0.11 further back on the seat |
| Sofa (`couch`, fit 0.85 then) | perched on the front edge, 0.05 over the cushion seam; with the seat measured right, the feet 0.16 off the floor | sofas are fit 0.75 now (seat 0.51): sits on the cushions with the knees just over the front edge, the thighs sloping down a little, toes on the floor |

The seat is read when the Sim sits down (`Sim.sitOn`: three rays across the seat, so a seam between two cushions is not
taken for the seat); the Sim slides onto it during `Sitting_Enter` and off again during `Sitting_Exit`.

## Eating and the pet (R18-02)

| Check | Result |
|---|---|
| Eating pizza at the table (`Life.command`, `eatPizza`) | seated close, the plate on the table in front, the slice in the hand: no change needed |
| Stroking and playing with the dog | was: standing at the basket waving a hand (or stretching). Now: kneeling at the basket (`Fixing_Kneeling`), hands on the dog, 0.6 from it (the basket's `use.gap` 0.22) |
| Feeding | was: standing. Now: crouched at the bowl (`Crouch_Idle_Loop`), the dog facing them |

## A night of free will

`?seed=5&start=21:00`, speed 3, from 21:00 to 07:52: both Sims ate, used the loo, danced, slept in the pose and got up;
checked every second, no pose and no seat slide was ever left on a Sim doing something else, and no errors.

## Puddles (R18-03)

`?seed=5&freewill=0&start=11:00&weather=rain`, headless.

| Check | Result |
|---|---|
| Puddles in the rain | four on the park's paths and one by every other hedge on the street's front pavement, dark and shiny, rings spreading where drops land |
| Sunshine (`?weather=sun`) | none drawn, none to click |
| Drying (`?calendar=1`, rain then sun) | full size in the rain; after the rain 2/3, 1/3, then gone at three game hours |
| Clicking a park puddle | "Splash in the puddles"; they walk to it and jump with both feet, a burst of drops at each landing, a happy face |
| Clicking a street puddle while indoors | out of the front door, along to the puddle, splashing |
| The park's dance floor | dance (and busking with skills on); no splashing there now |
| Free will in the rainy park, fun at 35 | sporty, cheerful, joker: splashing scores highest (0.6, dancing 0.3); neat, bookworm, lazy: not in the top five |
| Draw calls | two more outdoors: the puddles (one per place) and the drops |

## The new cat and dog (R18-04)

- Size in every clip (the skinned box, six times through each): the dog's height 0.50 standing, 0.496 to 0.50
  walking, 0.487 to 0.499 running (under 3%; the old dog grew as it walked). Each clip's own pose (sit, lie, sleep) is
  its own size and does not change while it plays.
- Stroke a dog, feed a dog, play with a cat (`?seed=5&freewill=0&start=12:00&skills=1`, adopted from the test hook):
  the Sim kneels or crouches, the pet faces them in its basket (Stroked, Play) or eats at its bowl. PASS.
- At night (start 23:30): the cat walks to its basket, climbs onto the cushion and sleeps curled up. PASS.
- Walk the dog: it trots at the walker's heel (Run) on the street and sits by them in the park. PASS.
- Free will, a hungry dog from 20:00 at speed 3: fed and played with unprompted; Idle, Walk, Sit, Lie, Stretch, Beg,
  LookUp, Eat, Play, then Sleep in the basket all night. A cat from 17:00: Groom, TailFlick, Stroked too. No errors.
- A save from before (a pet with no coat) loads with the first coat. The vet's patients are the new models.

## Notes on the notice board (R18-05)

Test URL: `?seed=5&freewill=0&start=10:00&townlife=1&skills=1` (the hook: `__life.pinNote`, `board`, `answerTownNote`).

- The board card shows your notes, the pin button and the street's notes; the pinning card lists six kinds, greys what
  can't be pinned with why (no coins, nothing to sell, married, one already up), and shows the note as it will read.
- Friends, love and help notes pinned from 10:00, at speed 3: answered within the afternoon by fitting people (a date
  in the park, an odd job round theirs, two new friends), each card naming the note. PASS.
- A party note for 18:00 pinned at 14:30, with a sale of paintings: three answered and all three came to the party at
  18:00; a painting sold at the door for its price. PASS.
- A garage sale answered (a half-price thing in storage) and a lost cat (the Sim walks to the park and finds it, even
  when the next trip starts straight away). PASS.
- The notes show on the board in the street, and the snapshot keeps the board (`notes`, save v9).
- Ten game hours with free will, events and town life on and three notes up: seven answers, no errors.
- The pets after this round's page changes: stroking the cat still plays Stroked. PASS.

## Cars (R18-06)

Test URL: `?seed=5&freewill=0&start=11:00&speed=0` (the hook: `__life.buyCar`, `openCars`, `traffic`, `car`, `carDoor`).

- The four models side by side on the street, and the street by day and by night: parked cars between the houses and
  past them, traffic in both lanes, head and tail lights on at night on the cars that drive. PASS.
- Draw calls on the street: 164 without the cars, 172 with them (one a model, and one a model again for the shadows).
  The frame time did not change at the headless timer's resolution (1 ms).
- A car driving at 8 m/s with someone standing in its lane 14 m ahead: it slows, stops 7.5 m short, and drives on at
  8 m/s once they have gone. PASS.
- The phone's "Buy a car": the card lists the four cars with their colours; with 350 coins the three dearer ones are
  greyed with why. Picking red and buying the estate: 450 coins paid, a red estate parked by the front door, a toast and
  a life-story entry. The card then shows the car, the drive switch and "Sell it back for 225". PASS.
- Home to the park with a car: out of the door to the car, it drives away, the Sim is in the park 5 game minutes after
  setting off; without a car the same trip takes 35. Back home: the car drives in and parks with the Sim hidden in it,
  then they get out and go in. PASS.
- Work by car: set off at 08:29, at the office at 08:42 (by bus: 08:31 and 08:38; the bus leaves straight from the
  front door, the car after a short walk to it). A day from 08:00 to 17:00 with free will, events and town
  life on, two Sims at the office and one car: it went to work and back, nobody was left hidden, no errors. PASS.
- Petrol: 10 coins on Monday morning, once, with a toast. PASS.
- Save: a v10 save with a camper van loads with it parked outside; a v9 save loads with no car. PASS.
