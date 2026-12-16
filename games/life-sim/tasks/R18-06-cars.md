# R18-06: Cars: drive somewhere, and cars in the town

**Status:** look chosen (16 Dec 2026): B, low-poly with real-world shapes, [art/cars-B-street.jpg](art/cars-B-street.jpg)
and [art/cars-B-line.jpg](art/cars-B-line.jpg). The other look was rounded toy cars. The pictures copy a real maker's
badge and shapes: the models stay generic, with no badge and no real car's front. Built (16 Dec 2026).

## What is wrong today

There are no cars. A Sim walks along the street (Sunny Lane) to every house and to the bus stop, and takes the bus to
the office and the other workplaces (`Life.travel`, the page's `via`, the street's `doorTo` and `doorFor`). The street
is empty of traffic and has nothing parked on it, which makes the town feel still.

## What to build

1. **A picture first.** An artboard of the street with parked cars and a car driving past, and of three or four cars to
   buy (a small hatchback, a family car, a van, something fun), in the game's low-poly look. Richard picks. CC0 models
   fit: Quaternius and Kenney both publish CC0 car packs (check each licence on its page before using it, and list the
   models in `CREDITS.md`). Or model them in Blender from a script, as task 04 does.
2. **Cars in the town, only looked at.** In `dressing.mjs`: cars parked along Sunny Lane's kerbs and outside the café,
   the vet's, the bakery, the office and the park; and a few cars driving along the road on loops, stopping at the
   ends, with lights on at night. They are never on the walk grid. They pause or slow down when a Sim crosses (simplest:
   cars only drive on the road, and the walk grid never crosses it except at a crossing).
3. **A car of your own.** A new shop tab, or the phone, sells cars (data in `shop.mjs`, a new `kind: 'car'`). A bought
   car stands outside the household's front door on the street. One car per household to start with.
4. **Driving.** With a car, a trip to the office, a workplace, the park or a far house can be "Drive" as well as
   "Walk" or "Bus". The Sim walks to the car, gets in, the car drives off (the Sim sits inside, with `Driving_Loop` from
   the animation library), and the trip takes less game time than walking or the bus. The car is parked at the other
   end while the Sim is there, and drives home with them. Free will uses the car for long trips when there is one.
5. **What it changes.** Driving gets the Sim to work on time more easily, so maybe a later wake-up. A car costs a little
   each week for petrol, shown with the bills. A wish to buy a car, a dream step for the "dream house" or "top of the
   career" dream if it fits, and a life story entry for the first car.
6. **Save.** The household's car is saved (a new save version; older saves load with no car).

## How to check it

- Sunny Lane shows parked cars and traffic, day and night. The frame time on the street goes up by less than 1 ms on
  the Mac, and draw calls by no more than the number of car models.
- Buy a car with `?seed=` and money: it stands outside the home. Drive to work and back: the trip is faster than the bus,
  the car is parked at work, and the Sim sits in it while it drives.
- Without a car, nothing changes for walking and the bus.
- Free will drives to the office when there is a car.
- An older save loads with no car.

## Out of scope

Crashes, traffic rules, a driving licence, the player steering the car, roads beyond the ones the game already has,
and more than one car per household.

## What was built

- **The models** (`src/cars.mjs`): a little hatchback, an estate car, a camper van and a convertible, made in code from
  side profiles, boxes and cylinders, flat-shaded, with no badge. Each is one geometry: its paint takes the car's colour,
  and its head and tail lights glow at night on a car that is driving. Every car of a kind, parked or driving, is one
  `InstancedMesh`, so the street's cars are four draw calls.
- **The street** (`dressing.mjs` `streetTraffic`): a hatchback parked midway between most pairs of front doors, and
  cars of every kind parked along the kerb past the houses. Five cars drive up and down, one lane each way, and turn
  round out of sight past the ends. A car slows when someone is within 16 m ahead in its lane, and stops 8 m short.
- **Buying** (`shop.mjs` `CARS`, the phone's "Buy a car", page.mjs `openCars`): four cars from 300 to 800 coins, each in
  four or five colours. A car they can't afford is greyed with why. Once they have one, the same card shows it, a
  "Drive to the park and to work" switch, and "Sell it back" for half its price.
- **Driving**: with the car at home, a trip from home (or a house on the street) to the park, the office or a workplace
  goes out of the front door to the car, which pulls out and drives away down the street. Coming back, the car drives
  in along the near lane and parks, then the Sim gets out and walks in. The trip to the park takes 5 game minutes by
  car against about 35 on foot and by bus. To work it is no faster: the bus to work has always left straight from the
  front door, so nobody leaves later for having a car (see Left for later). Whoever
  took the car brings it back; anyone else goes by bus meanwhile. Life asks the page through `via`, `doorTo` and
  `doorFor` (now given the Sim) and the new `parking` hook.
- **What it costs**: petrol, 10 coins every Monday morning (no debt: what they have, up to 10), told in a toast.
- **Wish and life story**: the `buyCar` wish (from 300 coins, more for sporty and lazy Sims), and a diary entry.
- **Save v10** keeps the car (kind, colour, the drive switch, the week petrol was paid). An older save loads with no car.

## Left for later

- Parked cars outside the café, the vet's, the bakery, the office and the park: those places are indoor rooms, with no
  outside to park in. The household's car is not drawn at the other end of a trip either.
- The Sim is not drawn inside the car: they are hidden while it drives (the glass is dark, but the convertible is open).
  `Driving_Loop` sitting in the driver's seat is the next step.
- No dream steps for the car; the life story and a wish only.
- A faster trip to work: the bus there takes no game time on the street, so a car can only be faster once the bus is
  made to walk to the stop as well.

## Also fixed

- None found while doing this task.
