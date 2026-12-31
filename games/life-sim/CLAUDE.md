# Life Sim: notes for an AI coder

A Sims-like life game in plain ES modules and three.js. No build step, no `npm install`: `index.html` loads
`src/game/page.mjs` through an import map that points `three`, `three/addons/` and `@pixiv/three-vrm` at `vendor/`.
Serve the folder (`npx serve .` or `python3 -m http.server`) and open it; `file://` will not work.

## How it is built

The rule the code keeps: **anything a player can buy, do, say or read is a data table; `life.mjs` runs it; the page
draws it.** Strings live in `strings.mjs`; things that are only looked at (wallpaper, garden, sky, ducks) are made in
`dressing.mjs`. Anything solid must also be on the walk map (see Round 24 below).

Time: one game minute a second at speed 1 (`SPEEDS` in `life.mjs`). Every need number is per game hour.

## Code map

`src/` (engine and places):

- `characters.mjs`: loads the twelve Rocketbox people (`assets/people/index.json`) and the animation library
  (`assets/anim/`), normalises them to one rig and height; `loadTemplate`, `CANDIDATES`. The `vrm` candidate is a
  leftover from the character tests: its model is not shipped and the game never loads it (it uses `rocketbox`).
- `retarget.mjs`: maps any rig's bones onto one set of slots and bakes Quaternius's animation clips onto it.
- `mocap.mjs`: Rocketbox's own motion-capture clips (`assets/anims/index.json`), women's `f_` and men's `m_`.
- `face.mjs`: moods on the face, blinking, a talking mouth (Rocketbox's ARKit face shapes).
- `wardrobe.mjs`: body weight and height morphs, hair colour, clothes colours, borrowing another person's hair or
  outfit; reads `wardrobe/catalogue.json` (which outfits and hairstyles fit whom).
- `pieces.mjs` (round 23): cuts each of the twelve people's clothes into a top, bottoms and shoes, and fits any of them on
  anyone (see Round 23 below).
- `sim.mjs`: one Sim's body: animation mixer, walking a path, using a thing, drawing a chair out from a table, the shadow
  blob.
- `ground.mjs` (round 24): the walk map: where there is room to walk, and the way from one place to another.
- `world.mjs`: the places (`PLACES`: `lifeHome`, `lifeOffice`, `lifePark`, `lifeHouse`, `lifeStreet` (Sunny Lane); `home`, `park`, `office` are the
  older test versions `lifeHome` and friends build on), the made-in-code models (`MADE`: fridge, TV, telescope, cot,
  camp bed), `furnish` (loads, fits and instances models), the walk grid (`makeGrid`), `houseFurniture` (a town
  house's layout), `STATIONS` (the office's work stations).
- `shops.mjs` (round 21): the shopping street (`lifeShops`): `SHOPS` (the five shops, their places and colours, and `fill`,
  what stands in each), the road, the crossing and the square.
- `streets.mjs` (round 23): the town (`lifeTown`): `BUILDINGS` along its roads, `ENTRANCES` into the other places.
- `little.mjs` (round 21): the models of the small things outside (fountain, hopscotch, book cupboard, bins, litter, the
  van) and `SPOTS`, where they stand in the park, on the home street and by the shops.
- `stage.mjs` (round 21): what is only seen during a street event: the shops' cars, smoke, water, the fire engine, the car
  with a flat tyre, the ladder, the branch a cat can sit on (`perch`).
- `dressing.mjs`: everything only looked at: painted floor and wall textures, the sky and the sun, windows, the
  garden and street, party decorations (`partyDecor`), the pond and its ducks, lamp glow, Sunny Lane's house fronts
  (`dressStreet`: name boards, For sale boards and party balloons the page shows and hides), the weather (`weatherLook`:
  rain and snow; `greySky`; a `snowman`).

`src/game/` (the game):

- `page.mjs`: the page. Builds the places, loads people, runs the main loop, and draws every panel and card: the
  start screen, the shop, the town card, friends, work-station questions, the baby, moving furniture, saving. Large
  (about 2,000 lines); search it by the data name you are working on.
- `menus.mjs` (round 21): the row of buttons (`SHEETS`), the one panel they open, and the face in the corner.
- `shopping.mjs` (round 21): what is done in the shops (`SHOP_OFFERS`, `BAKERY`, `SEEDS`), the cards, the townspeople shopping.
- `outside.mjs` (round 21): the small things to do outside (`LITTLE_OFFERS`), the van, the neighbours' dogs.
- `scenes.mjs` (round 21): someone in the street needs a hand (`SCENES`), and `minigames.mjs`: their little games (`GAMES`).
- `clothes.mjs` (round 23): what a look is made of (three garments, each its own colour, the top a pattern) and what a Sim owns.
- `paws.mjs` (round 26): how dogs and cats get round things and people (see Round 26 below).
- `crowd.mjs` (round 25): people walking round each other (see Round 25 below).
- `roads.mjs` (round 23): the town's road map (`ROWS`, `COLS`), routes and parking, sums only; `driving.mjs`: the traffic, the
  household's car, the people walking about, and what the doors in town offer (`TOWN_OFFERS`).
- `life.mjs`: `Life`, one Sim's mind: needs over time, moodlets, the to-do list, free will (scores every offer by
  what it gives), interactions with another Sim, going to work, emergencies.
- `needs.mjs`: `NEEDS`, `MOODLETS`, `EMOTIONS`, `moodOf`.
- `actions.mjs`: `OFFERS`: what each thing offers, keyed by model name (or `use.offers`). The field list is at the
  top of the file.
- `social.mjs`: `INTERACTIONS` (chat, joke, hug, flirt, ask on a date, marry, have a baby, tease…), `FRIENDSHIP` and
  `ROMANCE` levels, the bonds between Sims.
- `work.mjs`: `CAREERS` (days, hours, pay per level, days to promotion), `TASK` (questions per station visit).
- `school/school.mjs`: the work-station questions by school year, subject and topic; `school/rocket.mjs` is a
  generated question bank (maths, French, English, history, science); `school/france.mjs` the geography banks; `school/bakery.mjs` the boulangerie's maths;
  `stem.mjs` the older promotion questions.
- `shop.mjs`: `SHOP`, everything that can be bought (field list at the top), `kindOf`, `FLAT_FURNITURE`.
- `town.mjs`: `SIZES` (home sizes), `EXTENSION` prices, `makeTown(seed)` (round 16: fills `HOUSES`,
  `COLLEAGUE_HOUSES`, `NEIGHBOURS` and `TOWN` from `RECIPE`; seed 0 is the classic Sunny Lane), `PARTY` timetable,
  `streetLayout()` (where each house's front stands on the street, by number).
- `starts.mjs`: `STARTS`, the ways a new life begins (round 16).
- `traits.mjs`: `TRAITS`, 14 personality traits, three a Sim, and what Life asks of them (round 16).
- `likes.mjs`: `LIKES`, favourite food, colour and activity and one dislike (round 16).
- `goals.mjs`: `GOALS`, the life goals (dreams), each a chain of steps tested on a Sim's facts (round 16, phase 2).
- `wants.mjs`: `WANTS`, the small wishes on screen and how likely each is for a Sim (`weightOf`, `rollWant`).
- `rewards.mjs`: `REWARDS`, what happy points buy: perks (`traits.mjs` `PERKS`), things for the home, a new trait.
- `events.mjs`: `EVENTS`, the things that happen (cards with choices and dice), and `DECK`, how often (round 16, phase 3).
- `weather.mjs`: `WEATHER`, the day's sun, rain or snow and what each takes off the menu (its look is dressing.mjs's).
- `townlife.mjs`: the town lives without you (round 16, phase 4): `TOWNLIFE` (how often things happen), `dayOfTown`
  (one town day as data), `REACH` (the town's people starting things with you), `DRAWN` (how many Sims in one place).
- `skills.mjs`: the skills from objects (round 16, phase 5): `SKILLS` (cooking, fitness, painting, music, gardening,
  handiness, charm), the gains added to things already in the game and the new things to do (`addSkills`), and
  `EARNING` (paintings, vegetables, busking, odd jobs). How fast a trait learns each is `traits.mjs` `skills`.
- `pets.mjs`: a cat or a dog (round 16, phase 5.4): `PETS` (model, size, names), `PET_NEEDS` (hunger, play, love),
  `PET_OFFERS` at the basket (feed, play, stroke) and the phone (adopt), `addPets`, and `Pet` (its needs; it sulks,
  never comes to harm). The models are `assets/animals/` (CREDITS.md).
- `cars.mjs` (in `src/`): the four cars, made in code, and `carFleet` (round 18).
- `notes.mjs`: notes on the street's notice board (round 18): `NOTES` (what the household can pin, who answers and the
  card they bring), `TOWN_NOTES` (the town's own), `pickAnswer`, `pickTownNote`.
- `calendar.mjs`: the calendar (round 16, phase 6): `SEASONS` (a week each: the weather's odds, the planter's crop, free
  will's leanings), `dateOf`, `BIRTHDAY`, `TOWN_EVENTS` (one a season: place, hours, stalls, contest skill) and
  `PRIZES`, `WEEKEND` (the lie-in, leanings, the outing). The season's look is dressing.mjs `seasonLook`.
- `baby.mjs`, `childcare.mjs`: the baby's needs and names; the nanny and the nursery.
- `create.mjs`, `looks.mjs`: make-your-Sim screen; a Sim's look as data and how it is dressed.
- `props.mjs`: what is in a Sim's hands or on the table, the eating motion, wedding clothes.
- `save.mjs`: the save in `localStorage` (`lifesim.save.v1` key, format v10 since round 18 (v9: the board's notes, an older
  save loads with an empty board; v10: the household's car, an older save loads with none), v8 since round 16 phase 6; a v1 to v7 save
  from an earlier round still loads and is upgraded: the classic town, traits and likes rolled for everyone, no dream
  yet (a "Pick a dream" button), new wishes, 0 happy points, a life story that starts with "before this story", a fresh
  event deck and the day's weather rolled; the town as made, and town life starting that day; no side earnings; the
  calendar in spring's first week on the same weekday, and birthdays by the town's dice).
- `strings.mjs`: every word, by key (`t('need.hunger')`). English only; a language is a new table with the same keys.

Other files: `index.html` (the HUD's empty panels), `style.css` + `life.css`, `assets/` (models and clips, see
CREDITS.md), `wardrobe/catalogue.json`, `vendor/` (three.js r186 build and the addons it imports, three-vrm).

URL switches (top of `page.mjs`): `?seed=5` (repeatable dice; starts straight in and does not save), `?freewill=0`,
`?person=0…11`, `?flatmate=0…11|none`, `?colleagues=2,3,8,9|none`, `?start=10:00`, `?speed=0…3`, `?year=CE2`,
`?menu` (the start screen and saving on a test URL). Round 16: `?town=N` (the town's seed; test URLs get the classic
town, 0), `?story=savings|friend|sweetheart|broke|inherit` (how the life begins), `?traits=a,b,c` and `?traits2=`
(the household's traits; a test's URL gives the household no traits and no likes otherwise, so seeded free will
chooses as it did before round 16). Phase 2: `?goal=id` and `?goal2=id` (the household's dreams), `?goals=1` (dreams,
wishes and happy points on a test URL; a test URL has none otherwise). Phase 3: `?events=1` (things happen on a test URL),
`?event=id` (that event at once, then the deck as usual), `?weather=sun|rain|snow` (that weather, all game; a test URL
has sunshine otherwise, and no weather icon). Phase 4: `?townlife=1` (the town lives, and its people come to you, on a
test URL; the notice board is always on the street, and says town life is off otherwise). Phase 5: `?skills=1` (skills,
earning from them, the four new things to buy, the café chef and scientist, and the artist dream on a test URL).
Phase 6: `?calendar=1` (the seasons, birthdays, town events and weekends on a test URL; none otherwise: no date in the
clock, the old weather odds), `?season=id` (and today its first day) or `?date=1…28` (today that day of the year; the
weekday stays the game's own), `?birthday=today|1…28` (the first Sim's birthday).

## How to add a thing to buy

1. If it is a new model: put a GLB in `assets/furniture/` (Quaternius's CC0 packs fit the style). Models are
   fitted to a real height by `fit`, so scale does not matter.
2. Add an entry to `SHOP` in `src/game/shop.mjs`:
   `{ id: 'armchair', kind: 'sit', icon: '🪑', price: 60, model: 'Armchair', fit: 0.9, use: { act: 'sit', label: 'Sit', offers: 'Couch_Medium1' }, beauty: 1 }`.
   `offers` borrows the offers of an existing thing; use `{ decor: true }` for something only looked at.
3. Add its words to the `en` table in `src/game/strings.mjs`: `'shop.armchair': 'An armchair'` and
   `'shop.armchair.does': 'Somewhere comfy to sit'`.
4. Reload: it is in the Home Store's catalogue (the desk in the shop), on the tab named by `kind`. To have it stand in the
   shop too, add its id to the Home Store's list in `src/shops.mjs`.

## How to add an activity (something a thing lets a Sim do)

1. In `src/game/actions.mjs`, add an offer to the thing's list in `OFFERS` (keyed by model name, or by the
   `use.offers` name its shop entry gives): e.g. under `Bookshelf`,
   `{ id: 'study', act: 'interact', minutes: 45, gives: { fun: -10 }, skill: { science: 1.5 }, hand: 'book' }`.
   `gives` is need points per game hour; free will picks offers by `gives`. Every field is documented at the top.
2. Add `'action.study': 'Study hard'` to `strings.mjs`.
3. A new thing with its own offers needs `use.offers: '<its key>'` in its `SHOP` entry.

## How to add a conversation or romance step

Add an entry to `INTERACTIONS` in `src/game/social.mjs` (copy `compliment` or `hug`): `friendship` / `romance` it
adds, `chance` it goes well, `lock` (the bond level it needs), `free` (whether free will may choose it), `clip` and
`react` (animations from `assets/anims/index.json`, prefixed `mc_`). Add its strings to `strings.mjs`:
`'action.<id>'` (the button), `'react.<id>.ok'` / `'react.<id>.fail'` (what the other says) and `'ui.fail.<id>'`
(search `compliment` there to see the set).

## A double bed

The shop's `bigBed` has `use.double`: `furnish` (`world.mjs`) gives it a second side (`twinOf`), an item of its own in
the place's list (`side: true`, `twin` pointing at each other) with its own spot, its own half of the mattress and its own
owner, drawn and moved as one bed. A couple who live together (married or in love) are given a side each by
`shareBeds` in `page.mjs`; free will leaves the other side of anyone else's bed alone and sleeps in its own bed when it
is there (`score` in `life.mjs`). The save counts a double bed once (`sleepers()`) and marks the second side `side: 1`.
Any other bed with `double: true` in its `use` works the same way.

## Sunny Lane, the street

The houses' fronts stand in a row on the street (`lifeStreet`), the flat's block first, by number. Going from home to a
house, from one house to another, or from home to the park and back is along the street: the page's `via` tells
`Life.travel` to come out onto the street at the door they left by, walk to the other door, and go in (one to-do item
throughout). The street's `doorTo(to)` and `doorFor(fromPlace)` say which door: your home's front (`homeState.id`), a
house's, or the bus stop (the park). The office is still straight there and back by bus, unless the household has a car (round 18): then it is out of the
front door to the car, along the street. Clicking a house's door, its
front or its name board opens `openDoorMenu` in `page.mjs` (knock, go to the party or gatecrash it, look round, buy, go
in, the town map), even while the one you look after is indoors: they walk out to it. The places bar's 🗺️ opens the
old town card (extensions, a party at home).

## Every game its own town and its own people (round 16)

The roadmap is [ROADMAP.md](ROADMAP.md); phase 1 is built. A new game rolls a town seed (`rollTown`, saved as
`town.seed`). `makeTown(seed)` builds the town from `RECIPE` with the town's own dice (`seeded`), never the game's, so
`?seed=` still repeats a game: the street's name (`town.street.N` in strings), house numbers, sizes, looks (brick or
render, roof), sale prices and names, who shares a house, how many neighbours. Colleagues, neighbours and their traits
and likes come from `townDice(seed, salt)`, so a town's people are the same people each time. The street is built
after the start screen (it is the town's). Then `STARTS` (starts.mjs) sets money, home, flatmate, bond and job.

Traits (`traits.mjs`) are data that Life reads in five places: `tick` (need decay, by time of day too), the moodlet
list (a trait's own `always` moodlet, `ignores`), `complete` (`after` moodlets), `score` (`likes`, `social`) and
`begin` (`chance`, `received`). Likes (`likes.mjs`) add `keenOn` to `score`, and the `talkLikes` and `gift`
interactions (social.mjs `likes`) end in `Life.likeOutcome`. An interaction may now have a `cost`.

To add a trait: an entry in `TRAITS` (fields at the top of the file), `trait.<id>` and `trait.<id>.does` in strings,
and any moodlet it adds in `needs.mjs` `MOODLETS` (with `trait: true` for an always-on one) and its strings.

## Dreams, wishes and happy points (round 16, phase 2)

A Sim has a dream (`life.goal = { id, step }`, goals.mjs), chosen on the start screen after the story card, or rolled.
`page.mjs` `factsOf(l)` gathers what the steps test (friends, romance, job level, the home, `life.tally`); `checkGoals`
runs in the UI tick and pays `STEP_POINTS` per step and `GOAL_POINTS` at the end, with a celebration card and a choice
of the next dream (`openGoalPicker`). A goal set when the steps are already true (`quiet`) ticks them off without
points. Phase 5 adds skills: the artist waits for it (`later: 5`), and the chef's steps count meals cooked.

`Life.count(id)` keeps the tally and tells the page (`wished`), which pays a wish that comes true. What is counted:
an offer's id when it finishes, an interaction's id when it goes well, `go.park|office|street|home|house`, `party`,
`hostParty`, `buy`, `promoted`. Wishes (`life.wants`, three) are rolled with `Math.random`, never the seeded dice, by
`weightOf`: the want's `base`, ×traits, ×goal, ×3 for a loved activity, ×0.1 for the disliked one, more when its need
is low, 0 when its `when` says not now; one lasts a game day (`WANT_LASTS`). ✖ swaps one.

Happy points (`life.points`) are each Sim's own. The 🎁 card lists `REWARDS`: a perk (same fields as a trait; Life's
`kit` is traits plus perks), a thing put in storage, or a trait swap. The 📖 card is `diary` (saved, last 300 entries),
written by `milestone()`: the `MILESTONES` table turns toasts (a job, a promotion, a wedding, a baby, a bond level…)
into entries, and goals, rewards, moves and parties add their own.

To add a dream: an entry in `GOALS` and its strings (`goal.<id>`, `.does`, `.<step>`). A wish: an entry in `WANTS`
whose `did` is something counted, and `want.<id>`. A reward: an entry in `REWARDS` (and a perk in `PERKS`), and its
strings. Checks: [tests/r16-phase2.md](tests/r16-phase2.md).

## Things happen: events and weather (round 16, phase 3)

`EVENTS` (events.mjs) is data; the page's `eventsTick` (in the UI tick) looks at the deck every `DECK.every` game minutes
in the day and now and then picks one for the Sim you look after, weighted by where they are, the hour, the weekday, the
weather, their traits, their dream, a favourite activity, and who in the town it could be about (`who`: `eventPeople`
lists the town's people with their bond and traits; `keen` events come up more when the people are chatty and close).
Never while a card is open, at a work station, asleep or travelling. `openEvent` shows the card; `outcomeOf` rolls the
dice (`chance`, plus the traits' `+p`); `eventOutcome` puts the outcome into what the game already has: needs,
moodlets, `befriend` (the bond, and the level toast), coins, happy points, `count` (wishes and dreams), the life story,
`inviteOver` (a guest at the door), `deck.party` (a birthday party is tonight's party, and you're asked), `planDate`, a
power cut (`deck.powerOff`: POWER_CUT's offers greyed and skipped), a trip (`go`). The deck is saved.

The weather (weather.mjs) is rolled each morning (`weatherNow`, saved as `{ day, id }`). `offerWhy` greys an offer in
the menus with why (the weather's `off`, a power cut) and Life's `offerOk` keeps free will off it; an offer with a
`weather` field (actions.mjs: the snowman, the puddles) is only there in that weather. Wishes skip what is off (`off` in
`wantCtx`). The look (dressing.mjs `weatherLook`, `greySky`, `snowman`) is one draw call of points for rain or snow,
moved in the vertex shader, and one unshadowed sheet of snow; outdoors only.

To add an event: an entry in `EVENTS` (fields at the top of the file), and its strings: `event.<id>`, `.text`, and for
each choice `.<choice>` and `.<choice>.good|bad|done` (`.diary` if an outcome has `diary`). New moodlets go in needs.mjs.
Checks: [tests/r16-phase3.md](tests/r16-phase3.md).

## A town that lives without you (round 16, phase 4)

Once a game day at 03:00 (`TOWNLIFE.at`), `townLifeTick` (in `townTick`) plays the town's day out as data with
`dayOfTown` (townlife.mjs): pairs of the town's people (`npcs()`, never the household) spend time together by chance
(more if they live or work together), and their bond grows by how well they get on (`getOn`: traits and likes); two
Friends who are both free can fall in love (`falls`: romantic, shy…); in love and good friends, they marry and live
together; a married couple has babies (data: `townLife.babies`, shown on the town card and the door, not drawn); a
family moves to a bigger house, someone sharing gets a place of their own; an empty house goes on the market; and
someone new (one of the twelve not yet in town) moves into a house for sale, with rolled traits, likes and a dream.
The dice are `townDice(seed, 7000 + day)`. Rules that keep it fair: nobody falls for someone with a romance with the
household, the household's home and any house one of them is in are never touched, `keepForSale` houses always stay
on the market, and someone in view (`present`) never moves. The page then makes it true: `dropHouse` (a house's inside
is built again next visit, with beds for whoever lives there; later if someone is in it), `welcome` (the newcomer's
Life and hidden body), `tellNews` (the notice board, a toast, `gladForThem` for a friend's news, the `welcome` wish).
The street's name boards and For sale boards read the houses every UI tick. A window's evening glow is baked into the
street when it is built, so a house that changes keeps its old glow until the game is loaded again.

The notice board (world.mjs `NOTICE_BOARD`, by the bus stop, with a name board saying how much is new) opens
`openNews`. `reachTick` (in `townTick`) lets the town's people start things with the household (`REACH`, `pickReach`).
`DRAWN.most` caps the Sims in one place: a party's extra guests and friends invited round stay data. Save v6 keeps
`town.houses`, `town.homes`, `town.dreams` and `town.life`. Checks and measurements: [tests/r16-phase4.md](tests/r16-phase4.md).

## More ways to live (round 16, phase 5)

Skills (`skills.mjs`) are points, read as levels by life.mjs `SKILL_LEVELS`; an offer's `skill` field gives points a
game hour, times the Sim's traits (`learnOf`: a trait's `skills`). `addSkills` (the page, when `skillsOn`) adds
cooking to the oven, fitness to dancing and stretching, charm to chats, and the new things to do: a workout on the rug,
charm in the drawers' mirror, and the four things to buy (shop.mjs `skills: true`; world.mjs `MADE` EASEL, KEYBOARD,
PLANTER, WORKBENCH, made in code and merged per material). Handiness makes the home fixes likelier (events.mjs
choices' `skill`, `FIXING`). The master chef climbs the cooking skill; the artist (goals.mjs `skills: true`) paints and
sells. Earning (`EARNING`, Life `earn`): a `paint` finished goes on the household's pile (`household.side.paintings`),
sold at the easel; tending the planter grows the crop once a day, picked and sold when ripe; busking in the park pays
by the hour from music level 2; the notice board offers one neighbour's odd job a day (`oddJobToday`), from handiness
level 2: the Sim goes round (`goVisit`) and does `ODD_JOB` there. Why something can't be done is `earnWhy` (greyed).

Careers (work.mjs `CAREERS`) say where they work (`place`, default the office) and at which stations (`stations`, by
school subject; their names `station.<career>.<subject>`). The café (world.mjs `lifeCafe`) is built the first time
someone has that job (`careerPlace`), or as a save with it loads; `goToWork` asks for it (`needPlace`). The scientist
works in the office building. The vet (world.mjs `lifeVet`) is built as the café is; its patients are the pets'
models, only looked at (placed with `furnish` like furniture, so they stand in their rest pose). A right answer also
teaches the career's `learns` (a café chef: cooking; a vet: charm).
The baker (after phase 6) works at a French boulangerie-pâtisserie (world.mjs `lifeBakery`, built as the café is; its
ovens, dough and piping tables, bread rack, tart stand and pastry case are made in code, merged per material), from
06:00 to 13:00, Tuesday to Saturday. A career's `helps` (skill → bar bonus a level: the baker's cooking) makes each
right answer move the promotion bar further, and its `home` (`bread`) brings fresh bread home after a work day
(page.mjs `broughtHome`: two loaves, at most four, eaten from the fridge as `freshBread`), or the birthday cake on a
household birthday. Its dough table asks bakery maths (`school/bakery.mjs`: each skill makes its own question; asked
only where its topic's `place` is, where it comes first). Each bake counts as a meal for the master chef dream, and a
town event's `edge` (calendar.mjs) gives a career levels in its contest (the bake-off: a baker's +2).

Pets (`pets.mjs`) are cared for the way babies are: the basket (shop.mjs `PET_BED`, made in code) carries the pet
(`item.pet`), its offers carry `pet` (need points a game hour) and `petUntil`; Life calls `item.pet.care` while
doing one, and free will scores `item.pet.relief(offer)`. The page (`adoptPet`, `drawPets`, `petsTick`) places the
basket, names the pet on a card, and walks it about the home on the floor grid (a clone of the GLB, in its `coat`;
round 18 has our own models, see below); it goes to its basket when someone sees to it, and at night. One pet a
household (`MAX_PETS`). The stray cat's "Keep it" (events.mjs `pets: true`) adopts it; the phone's "Adopt a pet" opens the shelter (40 coins).
Save v7 keeps `side` and `pets` (each with its basket's index in the furniture). Checks and measurements:
[tests/r16-phase5.md](tests/r16-phase5.md).

## The calendar (round 16, phase 6)

On in a game, off on a test URL unless switched on (`calendarOn`). `calendar.start` is the day of the year the game
began on (a new game: the first day of a season, by the town's dice, so every season starts on a Monday); `dateNow()`
gives the season and day. A year is four seasons of `CALENDAR.seasonDays` (7) game days. `calendarTick` (in `townTick`)
does the rest:

- Seasons (6.1): a new season recolours the grass and the trees' leaves in the garden, park and street (dressing.mjs
  `seasonLook`: the materials marked by `seasonal` and world.mjs `seasonalScenery` get a multiply on their own colour,
  and frost on the grass in winter; nothing new is drawn), sets `household.crop` (Life `earn`: how fast it grows and
  what it sells for), and is told once. The weather rolls with the season's odds (snow 40% in winter, none otherwise).
  Free will leans by `SEASONS.lean` (Life `lean`), wishes by wants.mjs `seasons`, and events with `seasons` or
  `calendar: true` come up only with the calendar on (blossom, leaves, carols, the sprinkler; the market and the
  kick-about at weekends).
- Birthdays (6.2): `birthdayOf(l)` is a day of the year: the Sim you made picks it on the create screen; anyone else's
  is `npcBirthday(who)`, from the town's dice. From `BIRTHDAY.at` (08:00) on the day: a moodlet, the life story, the
  `birthdayCake` wish, and presents from up to three friends (one of the birthday Sim's likes each). The offers marked
  `birthday` (actions.mjs: bake a cake at the oven, order one, a birthday party) show only then; the cake is eaten at the
  table (props.mjs `cakePlate`). A townsperson's birthday goes on the notice board, and the birthday-party and
  office-cake events pick only someone whose birthday it is (events.mjs `who.birthday`). Nobody gets older.
- Town events (6.3): `TOWN_EVENTS`, one a season. On the board `TOWN_EVENT.ahead` days before, told on the morning with
  the `townEvent` wish; `setUpFair` puts up its stalls (world.mjs `stallModel`, made in code; offers `stall_<kind>`)
  round the park's plaza or along the street, with dressing.mjs `eventDecor`, and `takeDownFair` packs up at closing.
  While someone from the household is there, `fairPeople` brings up to `TOWN_EVENT.people` of the town's people (each
  to a stall first) and counts the visit; the show's `enterContest` scores the contest skill's level plus luck
  (`contestPlace`) for a rosette, coins and happy points. The stalls are not saved: they are put up again on load.
- Weekends (6.4): for someone not working that day (`worksToday`, by the career's days), Life `lieIn` keeps the night's
  sleep going until `WEEKEND.lieIn`, `leanOf` adds `WEEKEND.lean`, and `weekendTick` may send them to the park or to a
  friend's at 11:00. Events' calls and knocks are likelier and the deck a little busier (events.mjs `DECK.weekend`).

Save v8 keeps `calendar` (start, the last day done, what was told and advertised, who went and entered) and each Sim's
`birthday`. Checks and measurements: [tests/r16-phase6.md](tests/r16-phase6.md).

## Round 17: polish (what phases 5 and 6 added, joined up with the rest)

- The café, the vet's and the bakery have events of their own (events.mjs, the `where: ['cafe' | 'vet' | 'bakery']` ones:
  a regular's "usual", a full tray, a shy puppy, a box of kittens (one can come home: `pets: true`), a queue out of the
  door, a wonky loaf…). A career's place key is its `place` (page.mjs `placeKey`); the deck runs from 08:00, so the
  bakery's start then.
- The pet has events (`petBall` and `petSeat` by kind, `petSock`, `petTrick`; `when: (c) => c.pet`, the pet's kind while
  it is at home: page.mjs `homePet`), `{pet}` (its name) in their words, and an outcome's `petNeeds` feeds its needs.
  Wishes: `playPet`, `strokePet`, `walkDog` (wants.mjs; `c.pet` in `wantCtx`).
- Walking the dog: `walkDog` at the basket (pets.mjs `PET_OFFERS`, `petKind: 'dog'`: the menu shows an offer with
  `petKind` only for that kind) is a trip to the park. page.mjs `walkPet` keeps the dog at its walker's heel wherever they
  go (the street, the park, a friend's: drawn in that place, `pet.walker`), and home again when they are. In the park
  (`petsTick`, pets.mjs `WALK`) it plays and is loved, the walker gains fitness, and on arriving gets `dogWalk` and the
  tally's `walkDog`. Not saved: a game loaded mid-walk has the dog at home.
- The career dream's steps are the Sim's own career's level titles (page.mjs `stepKey`: a baker climbs from apprentice
  to master baker); with no job yet, the office's words.
- Favourite food (likes.mjs `dishOf`): pizza and birthday cake are what they are; a meal cooked at home is one of `MEALS`,
  the cook's own favourite a good share of the time (`FAVOURITE_FOOD`, more with cooking). Eating their favourite gives
  `favouriteFood` and a toast. Favourite colour (`COLOUR_HEX`, a swatch each in looks.mjs `CLOTH_COLOURS`; teal is new):
  wearing it anywhere in the outfit gives `myColour` (Life's moodlet list, while they wear it), and the drawers' look
  card marks it with a heart. A Sim with no likes (a test URL's) rolls no dish, so seeded games are as they were.

Checks: [tests/r17-polish.md](tests/r17-polish.md).

## Round 18: fitting the furniture, puddles, new pets, notes on the board, cars

- A pot of flowers is made in code (`world.mjs` `MADE.FLOWER_POT`).
- Lying: `world.mjs` `lieProfile` reads each bed model once (rays down: the mattress, the pillow, the headboard's inside
  face; a double bed's halves each on their own line, `twinOf`), kept in the bed's `bed.lie`. `sim.mjs` `lieDown` holds
  `POSES.sleep` and `settleInBed` slides the body until the head is on the pillow.
- A pose layer (`sim.mjs`): `hold(pose, states)` lays `[bone slot, axis, degrees]` turns over whatever clip plays, in the
  Sim's own frame, every frame while the Sim is in one of `states`; `pose.weight` fades it. Add a pose to `POSES`.
- Sitting: `Sim.sitOn` reads the seat under the Sim when they sit (rays down onto the thing: its height, front edge and
  backrest) and slides them onto it during `Sitting_Enter` (`this.seat`), back off during `Sitting_Exit`. The sit clip's
  numbers are `SIT_HIPS`, `SIT_BOTTOM` and `SIT_KNEES`. A new seat needs nothing; a seat far off a person's size should
  get a smaller `fit` (the sofas are 0.75).
- The pets (task 04) are our own, built by `tools/pets/build_pets.py` in Blender (`blender --background --python
  tools/pets/build_pets.py`, `-- --render DIR` for stills). They face +Z. `PETS` gives each kind its `coats` (the
  materials coat, belly, stripe, ear, nose, eye, shine, cheek) and `pastimes`; an offer's `petClip` is what the pet does
  meanwhile. `drawPets` picks the clip: in the basket, at the bowl, asleep at night, or a pastime; the dog's `Wag` plays
  over the rest. To add a clip: a `clip(...)` call in the script, build, then use its name.
- Notes on the notice board (task 05, `notes.mjs`): the board card (`openNews`) lists the household's notes and the
  town's; `openPinNote` pins one (`pinNote`); `notesTick` (in the UI tick) has the town answer them every `NOTE.every`
  game minutes with an event card (`openEvent(def.answer, who, sel, { vars, note })`; an outcome's `coming` and `sell`
  act on the note), starts a party note's party (`throwParty` with `paid` and `extra`), pins the town's own, and finds
  the lost cat (the tally's `go.park`). The 3D notes are dressing.mjs `boardNotes`. To add a kind of note: an entry in
  `NOTES` and its words (`note.<kind>…`, `event.<answer id>…`).
- A thing's `use.gap` sets how far in front of it a Sim stands (the pet's basket: 0.22, to kneel and reach the pet).
- Puddles (`world.mjs` `PUDDLE`, `use.puddle`): things in the park and on the street, off the walk grid, drawn only while
  wet (`wetPuddles`, page.mjs `puddlesTick`). Their offer (actions.mjs `puddle`) is only in the rain; `act: 'splash'`
  jumps (sim.mjs `splashAbout`, counted in `sim.splashes`) and the page throws up drops at each landing
  (dressing.mjs `splashLook`, page.mjs `splashTick`). To add a puddle, push a `PUDDLE` placement with `PUDDLE_USE`.
- Cars (task 06): the models are `src/cars.mjs` (made in code; `carFleet` is one `InstancedMesh` a model, the paint
  coloured per car, the lights lit per car at night). The street's parked cars, traffic and the household's own car
  are `dressing.mjs` `streetTraffic` (`setOwn`, `leave`, `arrive`, `tick`). The cars for sale are `shop.mjs` `CARS`
  and `CAR` (petrol, the sell-back share); the phone's `buyCar` opens page.mjs
  `openCars`. Driving: the page's `via` sends a trip through the street when `drives(to, l)`, the street's `doorTo` and
  `doorFor` give `carDoor` (the pavement by the car), `droveOff` (from `arrived`) drives it away and Life's `parking`
  hook keeps the Sim hidden (`l.inCar`) until it has parked. `household.car` is saved (v10). To add a car: a model in
  `MODELS` in cars.mjs, an entry in `CARS`, its words (`car.<id>`, `car.<id>.does`).

Checks: [tests/r18-fit.md](tests/r18-fit.md). The round's tasks: [tasks/](tasks/README.md).

## Round 19: the rest of round 17's list

- The broke start's job (starts.mjs `career: 'any'`) is any career open in the game, chosen at the start and named in
  its welcome; its workplace is built straight away.
- Likes (likes.mjs): the hobbies (`HOBBIES`, only with skills on: `rollLikes(random, skills)`) and the pet are
  favourite activities and dislikes. Traits like the pet's offers and the hobbies (traits.mjs `likes`; free will never
  picks a `free: false` offer, so walking the dog and busking are wishes instead).
- Wishes (wants.mjs) for selling paintings, picking the ripe crop, busking from music level 2 and the day's odd job
  from handiness level 2; `wantCtx` gives `side` (page.mjs `sideNow`) and `calendar`.
- Rewards (rewards.mjs `skills`, `calendar`; `rewardsOn`): four hobby perks (traits.mjs PERKS `skills`), the
  show-stopper (PERKS `contest`: a level more in `enterContest`) and the four hobby things.
- The town champion (goals.mjs `champion`, with skills and the calendar on: `openGoals(done, skills, calendar)`):
  `enterContest` counts `rosette`, `rosette.<event id>` and `firstPlace`.
- Snow (weather.mjs) also stops busking, the bench, the garden and the stars.
- Hands on things (sim.mjs `grip`): each arm reaches a point on a thing (shoulder, elbow and wrist as a triangle of the
  arm's own lengths, the elbow towards `pole`), the hand turned by `fingers` and `palm` and its fingers curled, laid over
  the clip every frame (after any pose), coming in after `delay` over `fade`; `move` sways the point (strumming, licking).
  props.mjs uses it three ways: `PLAYED` (the busker's guitar, hung from the spine just clear of the belly, measured by
  rays at the start), `WORKED` (a thing on the table or the ground the hands work at: the snowflakes, the seed pot;
  `tick` moves its parts, the paper and scissors following the fingers) and `BROUGHT` (a thing in the hand brought to the
  face: the ice cream to the lips). `UPRIGHT` keeps a held thing upright. The hands' points were tuned by pictures from
  the front, the sides, above and close up, on three people.
- Kneeling (characters.mjs `Kneel_Down`, `Kneel_Work`, cut from Quaternius's `Fixing_Kneeling`, which got up again every
  five seconds): sim.mjs `LEAD_IN` plays the one once before the other loops. The pets' play and stroke use it too.
- One thing a season (actions.mjs `season`, page.mjs `inWeather`): planting seeds in a pot beside the park's flowers in
  spring (kneeling, turned to the pot), an ice cream by the pond in summer, a pile of leaves on the plaza in autumn
  (`act: 'splash'` with `splash`, the leaves' colour; dressing.mjs `leafHeap` under the jumper), paper snowflakes cut
  at the table in winter; a wish and a moodlet each.

Checks: [tests/r19-list.md](tests/r19-list.md).

## Round 20: clear windows and a garden to walk in

- Windows (`dressing.mjs` `opening`, the homes only): the wall is cut open behind each one (`cutWalls` builds the wall's
  geometry round its holes, `userData.shapes`), with one pane of clear glass (`M.clearGlass`). The workplaces' windows
  still have a painted view (`windowPiece` without `clear`).
- The garden (`gardenOf`, returned by `dressHome` and `dressHouse` as `yard`): the walk grid (`makeGrid`'s `yard`) runs on
  outside the walls to the hedges and the pavement. The walls are blocked but for one row of cells through the front
  door; `grid.indoors(p)` says which side of them a point is. What stands in the garden goes in `yard.blocks`.
- The front door swings inwards (`movingPart` 'door'; props.mjs `through` opens it for whoever walks through). Nothing
  can be placed in its way (`fits`, why `door`).
- A home's way in and out is its gate (`place.door`, on the pavement); `place.frontDoor` is the door in the wall. Whoever
  arrives walks up the path and in (Life `GO_INSIDE`); `arrive(place, from, true)` puts them just inside instead.
- Things to use in the garden: a bench on the patio and the flower beds (`bedItem`: drawn by dressing.mjs, clicked on by an
  unseen box, `item.hit`). They borrow the park's offers.
- The camera follows a Sim out of the flat and comes back when they do (`followSel`); a wall between the camera and
  someone behind the house drops (`hides`). Rain and snow fall round any home, never inside.
- The pose layer (`sim.mjs` `hold`, `grip`) puts back what the clip left (`clean`), not the bones' rest: three.js writes a
  bone only when its value in the clip changes, and everyone had been sitting with their legs through the seat.
- The trees, bushes, flowers, grass and rocks are Quaternius's Stylized Nature MegaKit (`assets/nature/`, its pictures shared
  between models). The places still name them as before (`S('CommonTree_1')`): world.mjs `NATURE` says which model that is, and
  `grown` lifts their colours, lights the leaves from above, shades each leaf and moves them in the `WIND`. In winter the
  trees' leaves are not drawn (dressing.mjs `tint`, `userData.bare`).
- How they walk (Life `pace`): running (`mc_jog`) to the toilet when it can't wait and out in the rain, briskly to work
  (`mc_walkFast`), at a stroll when happy in the park (`mc_stroll`; a place's `strolls`), slowly when tired or sad; a few
  steps are never run (sim.mjs `walk`).
- Phone calls use `mc_call`, the phone at the ear (`mc_phone` looks at it). "Take a photo" at the pond is `mc_photo`: the
  camera (props.mjs `BETWEEN`) sits between the two hands' fingertips and looks where the Sim looks.
- The buildings round the park, across the road from the homes and behind the office are `assets/city/`, put together by
  `tools/city/build_city.py` from Quaternius's Downtown City MegaKit pieces (the script's header says how to run it; its
  `BUILDINGS` table is the buildings: width, depth, brick, storeys, roof). They have no backs. A place names one
  `S('city/Block_1')` with a `null` fit (they are already in metres); world.mjs `BUILT` lifts their colours. `Over_1…5`
  are only the floors over a shop, from 3.2 m up.
- `tools/high-street-art.mjs` (the first trial of a shopping street) and `tools/extras.mjs` (the people in `assets/extras/`)
  are for pictures; their headers say how to show them. The two children in `assets/extras/` are not in the game yet.
- Anything the start screen uses must be declared above `start = await startScreen(...)` in page.mjs. Two things that were
  not (`everyone`, `calendarOn`) stopped every new game; play one from the start screen before pushing.

Checks: [tests/r20-garden.md](tests/r20-garden.md).

## Round 21: menus put away, a shopping street, things to do outside, and neighbours who need a hand

- The screen (`index.html`, `menus.mjs`, the end of `life.css`): the Sim's face bottom left (the ring is the mood; a need
  shows beside it from `LOW` down), one strip top right, and five buttons (`SHEETS`), each opening the one panel (`#sheet`).
  A panel closes on a click on the game, Escape, or its own button. `body.playing` is set once the game is there.
- There is no buy menu at home. What is bought goes into `storage`, and Home → "Place what you bought" puts it out;
  `setHomeMode('move' | 'sell')` is moving and selling by clicking on things.
- The shops are one place (`places.shops`), built the first time someone goes (`shopsPlace()`): by a signpost at either end
  of the home street (offers `toShops`), or Go out. The insides are part of the street: `shopAt(position)` says which
  shop a point is in, and `inside` (shops.mjs) takes the front and the floors above off the one your Sim is in.
- A street event (`scenes.mjs`): `tick` starts at most one a day from an hour the day's dice choose, only while your Sim is
  free (`eventFree`), never asleep or at work. The banner is `#help`. `begin` → `stage` (the things, the neighbour) →
  `open` (the card with the game) → `solved` → `end`. Walking on, or waiting too long, costs nothing. The save's `street`
  keeps the day, what came last, who was helped (they mention it once), and the bakery's closed day and cake.
- The little games take a level from the school year (`0`: CP and CE1, `1`: CE2 and CM1, `2`: CM2, 6e, 5e). A wrong
  answer gives a hint and another try; none can be lost.
- `madeModel` (world.mjs) keeps the height it was made at (`tall`), so a made model can be placed with a `null` fit.
- New in the save, all optional (still v10): `street`, `wish`, `seeds`, `beds`, and a Sim's closet and litter.
- URL switches: `?scenes=1` (street events on a test URL), `?scene=<id>` (that one at once).

### How to add a shop

1. In `src/shops.mjs`, an entry in `SHOPS` (`x` and `w` in metres along the street, colours, and a `fill` function that
   returns the placements inside; copy `plants`). Move or widen the street (`SHOPS_SIZE`) if there is no room.
2. What a thing in it does: an offer in `SHOP_OFFERS` (`shopping.mjs`), with `opens: '<card>'` for a card, and that card.
3. Its words: `shops.<id>`, `shops.<id>.closed`, `action.<offer>`.
4. Its shopkeeper: see Round 22.

### How to add a small thing to do outside

A model in `little.mjs`, a placement in `SPOTS`, its offers in `LITTLE_OFFERS` (`outside.mjs`), and `action.<offer>`.

### How to add a street event

1. An entry in `SCENES` (`scenes.mjs`; the fields are at the top of the file). `at` gives a place for the neighbour in
   `shops`, `street` or `park`; `game` names one of `GAMES`, or `fun` lists things to do together.
2. Its words: `scene.<id>.title`, `.wave`, `.story`, `.done`, `.again`, and `diary.scene.<id>`.
3. If there is something to see, an entry in `STAGES`: `set(s)` puts it there (use `add(s, …)`, so it goes away by itself),
   `solved(s)` shows the end, `shot` places the camera.
4. A new kind of little game is a function in `GAMES` (`minigames.mjs`): `(box, { t, level, random, data, done })`; it draws
   in `box` and calls `done()` when it is right. Make its puzzle in a function of its own and add it to
   `tests/r21-minigames.mjs`, so that every one can be won.

Checks: [tests/r21-street.md](tests/r21-street.md), and `node tests/r21-minigames.mjs`.

## Round 22: shopkeepers

- `src/game/keepers.mjs`: one behind the counter of each shop, there while the shops are on the screen. They are made like
  the people of a street event (page.mjs `extraPerson`: `carer`, not one of the town's people, never in the save), with
  `keeper` set to the shop's id. They wave and say hello when your Sim comes in (words once a day per shop), turn to
  whoever is nearest, and answer a chat with the next of their `lines`. Clicking one opens their counter's menu.
- Where they stand is `keeperSpot` (shops.mjs), from the `COUNTER` table that also places the counter. The space behind the
  counter is blocked in the walk grid. With `TURN` (how far round they turn) those distances keep hands out of the
  counter and the wall in `mc_wave` and `mc_talk`: measure again if you change one of them, or give them a new clip.
- Paying: `toCounter(l, paid)` (shopping.mjs) sends the Sim to the counter of the shop it is in and runs `paid` once it has
  paid there; `paid` returns `false` if there was not enough money. Things on show and seeds are paid for that way.
  New clothes are paid for on the mirror's card, and the Sim then goes to the counter for the thank you.
- After a fire the baker waits on the pavement, and is back the next morning.

### How to add a shopkeeper

1. A body in `assets/extras/`, its name starting `Male_` or `Female_` (which motion capture it moves with), and its row in
   `CREDITS.md`.
2. In `COUNTER` (shops.mjs): how far the counter is from the right wall and from the front, and its width. Give that
   counter an offer with `till: true`.
3. An entry in `KEEPERS` (keepers.mjs), and the words `keeper.<shop>`, `.hello`, `.thanks`, `.1` and so on.

Checks: [tests/r22-shopkeepers.md](tests/r22-shopkeepers.md).

## Round 23: mixed clothes, and the town's streets

Clothes:

- A look's `outfit` is `{ from, bottoms, shoes, colours: [top, bottoms, shoes], pattern }`: whose top, whose bottoms, whose
  shoes. Older looks have only `from`, and mean all three. A Sim's `closet` holds single garments; `closetOf` takes a whole
  outfit from an older save apart.
- `pieces.mjs` reads the photo on each body (`pieceMap`: which texel is top, bottoms or shoe), cuts the mesh along it, and
  stands the lender's piece on the wearer's bones. A top is only offered when its collar sits round their neck (`folk.safe`).
- Christmas coats are cut to the wearer's own body, so they fit over any mix (`winter.mjs`).
- The pictures in the menu are `assets/wardrobe/clothes.jpg`: made with `tools/clothes-pictures.js`. Look at any mix in
  `tools/clothes-lineup.html`, from all round, walking and sitting, before you trust a change here.

The town:

- High Street runs from the end of your own street to the shops, with two more roads along and three across. The park, the
  café, the bakery, the vet's and the office each have a door or a gate there.
- On foot: a click walks there; people wait for cars, and cars brake for people. By car: the arrow keys or W A S D, the
  buttons on a touch screen, or a click on a road or a door. The car stays where it was parked, also after
  walking home without it: go back to town, get in and drive it home (page.mjs `drivesHome`).
- The town is built the first time someone goes there (page.mjs `townPlace`), so the game starts as fast as before.
- A game saved out in the town carries on at home, with the car at home.

### How to add a building, a road or a door

1. A building: an entry in `BUILDINGS` (streets.mjs), `[model in assets/city/, x, road, what it is]`, where there is room.
2. A door: give the building a name, add that name to `ENTRANCES` with the kerb a car waits at, and `town_<name>` to
   `TOWN_OFFERS` (driving.mjs). A way into a place is an offer with `act: 'travel'`.
3. A road: a number in `ROWS` or `COLS` (roads.mjs), and its name in `strings.mjs` (`town.row.N`, `town.col.N`).

Checks: [tests/r23-clothes-and-town.md](tests/r23-clothes-and-town.md).

## Round 24: solid things

Sims used to walk through tables, cars and scenery. Now they go round.

- `ground.mjs` `walkMap` reads the triangles of every item (from 5 cm to 1.65 m up) into a fine map of how far each point is
  from something. A way costs more near things and far more through them, so there is always a way and going round always
  wins. Walls cost most of all. `world.mjs` `makeGrid` still keeps its old coarse grid, only to say whether furniture fits.
- `standFor(item)` is a place to stand when a thing's own spot is inside something. `seatOf(item)` is for a chair tucked in
  under a table: where to take hold of its back, how far it comes out, where to stand and sit. `sim.mjs` `approach` does it,
  and `tidy` slides the chair back in.
- Parked cars are boxes with a name: `grid.stand(name, box)`, and `grid.stand(name, null)` when they go. The home street does
  this in page.mjs `streetCars`.
- Moving cars are not on the map. `driving.mjs` `mindCars` has people wait for one in their way, and finds them a new way
  if it has stopped for good. The cars brake for people (`streetTraffic` in dressing.mjs, `shopsCars` in stage.mjs, `mind`
  in driving.mjs). Someone who is waiting does not stop a car, or both would stand there.
- Something new that is solid: push it as an item with a `footprint` (its triangles are read by themselves when it has
  `instances`), or give the map a box with `grid.stand`. Something only drawn in `dressing.mjs` is walked through.

Checks: [tests/r24-solid-things.md](tests/r24-solid-things.md).

## Round 25: people walk round each other

- `game/crowd.mjs` `mindPeople` runs once a frame, before the Sims' own `update`, and moves everyone who is walking. It looks
  about two seconds ahead at where the others will be, and picks a heading and a pace that keep them apart. `sim.walkOn`
  takes the step.
- Two who meet where there is no room to pass: one goes to stand somewhere out of the other's way, waits, and goes on.
- Someone idle who stands in the way, or where somebody is coming to use a thing, is asked to move over (`l.inWay`, then
  page.mjs `makeRoom`). Someone busy there is waited for. Free will leaves out a thing whose place is taken (`life.taken`).
- After a few seconds held up they squeeze past, so nobody stands there for good. Keep that: a Sim that never arrives is worse.
- Two who are doing something together are left alone, because a hug has to be close.

Checks: [tests/r25-people-apart.md](tests/r25-people-apart.md).

## Round 26: the others stay out of things too

A player reported that everyone but their own Sim still went through things. The causes, and what holds now:

- A seat's own `spot` is where the sitting clip starts, with the legs in the cushion. Nobody stands there. `ground.mjs`
  `standFor` gives the first place before the seat with room, and `sim.mjs` `sitOn` slides them back onto it and out again.
  Guests used to get up and stay there, on the phone or telling jokes, standing in the sofa.
- Pets and a neighbour's dog moved in a straight line. They now go through `paws.mjs`: `trot` to get somewhere, `heelOf` for
  where a dog walks beside someone, `makeWay` to step aside. Never move a pet's mesh by hand.
- People walk round pets on the floor (`paws()` in page.mjs, handed to `mindPeople`).
- Whatever is put up for a day (a fair's poles, the Christmas tree) goes on the walk map too: `place.grid.stand` or `block`.

When you test this, watch the others as the game runs them, at parties, fairs and visits. Sending them about by hand hides it.

Checks: [tests/r26-the-others.md](tests/r26-the-others.md).

## Christmas mode

From 1 December to 6 January by the computer's own date (`christmas.mjs` `christmasOn`; `?christmas=1` or `?christmas=0`
to force it either way), the game is Christmassy. `christmas.mjs` is the data (presents, the bonus, Christmas morning,
the garden tree's price, the wool colours); its header lists every piece and where it lives. In short:

- Snow every day (`weatherNow`), also in the home's garden: dressing.mjs `weatherLook`'s `set(look, outdoors, { hole,
  heavy })` leaves the home's floor out (no flakes or snow sheet inside its walls; since round 20 any home's, in any weather). The game's season reads as winter
  (`seasonNow`: the clock, its toast, the look, the crop and the season's things to do), whatever week of its year it is.
- Winter clothes (`winter.mjs` `winterWear(body, colours)`): a padded coat grown from the body's own mesh and skinned to
  its skeleton, a knitted hat with a bobble measured round the head and hair (hair that would come through it is left
  out while it is on), a striped scarf on the shoulders, and a Santa hat. page.mjs `winterTick` shows them on everyone in
  view in the park and on the street (and the Santa hat at a Christmas party), making them the first time they are
  needed, one a tick (25–40 ms each). A change of clothes (`folk.redress`) takes them off first. Check them on all twelve
  people with `tools/winter-lineup.html` (`?santa=1`, `?out=0`, `?clip=Walk_Loop&t=0.45`, `?angle=160`; `sheet(deg, y,
  dist)` in the console draws a contact sheet).
- A Christmas tree (world.mjs `XMAS_TREE`, made in code; its lights twinkle by `TWINKLE`, which the page counts up): to
  buy (shop.mjs `xmasTree`, `christmas: true` keeps it out of the shop otherwise; actions.mjs `xmasTree` offers), one
  for the garden (the lovely tab's last row; page.mjs `gardenTreeTick`), one in the park (`christmasTown`, on the plaza's
  east side, on the walk grid), and fairy lights along the street (`christmasStreet`, their poles on the walk grid).
- Presents: social.mjs `xmasGift` (`only: 'christmas'`); clicking it opens the list (page.mjs `openPresents`), and the
  interaction goes with the chosen present's `cost`, `friendship`, `present` and `presentLike`; Life `likeOutcome`
  (`likes: 'xmas'`) says whether they love it. The pet's: pets.mjs `petPresent` (an offer with `christmas: true`, which
  `inWeather` hides otherwise).
- A Christmas party: `throwParty` in Christmas mode uses dressing.mjs `partyDecor(w, d, { christmas: true })` (paper
  chains and baubles) and the `xmasParty` moodlet; the phone has "Throw a Christmas party" (actions.mjs `xmasParty`).
- The bonus: Life `payDay` calls `onPay`; page.mjs `christmasBonus` pays `bonusFor(day's pay)` once a Christmas each.
- Christmas morning: page.mjs `christmasMorningTick`, from Christmas Eve by the computer's date.
- The save keeps `christmas` (`xmasState`: year, bonus, morning, garden, told), an optional field (still v10); a save
  from another Christmas starts it afresh.

To add a present: an entry in `PRESENTS` and `xmas.present.<id>` in strings. Checks: [tests/xmas.md](tests/xmas.md).

## How to add a house to the street (the nearest thing to a level)

Round 16: `HOUSES` is filled by `makeTown`. The classic town (seed 0) is the `CLASSIC` list; a seeded town follows
`RECIPE` (four lived in, `h1`–`h4`, and three for sale, `s1`–`s3`). To add a house, add it to `CLASSIC` and a branch
to `makeTown`'s seeded half (numbers come from `RECIPE.numbers`; keep the street under `STREET_SIZE.w`).

1. An entry looks like `{ id: 's4', no: 8, kind: 'sale', size: 3, price: 1500, name: 3, look: { feature: 0xe0e8d0, floor: 'carpet', curtains: 0x406080 } }`.
   `size` indexes `SIZES`; `look` is the wall, floor and curtains (`dressing.mjs` `dressHouse`), and on the street
   `brick` and `roof`; `name` is `house.name.N`. Its front goes up by itself (`streetLayout`, in number order;
   `FRONT.widths` says how wide by size).
2. A house for sale stands empty (the household's own furniture moves in when it is bought). A lived-in house is
   furnished by `houseFurniture(w, d, n, seed)` in `src/world.mjs` (called from `page.mjs`); to give a house its own
   layout, add a branch there that returns `{ id, x, z, turn }` entries using `SHOP` ids.
3. A lived-in house needs people: `COLLEAGUE_HOUSES` and `NEIGHBOURS` in `town.mjs` say who lives where, and
   `page.mjs` (search `NEIGHBOURS`) loads them.

## How to add a new place (a shop, a school, a cinema)

This is the code path, not data:

1. Write `async function lifeCinema(group)` in `src/world.mjs` modelled on `lifeHouse` or `office`: `makeWalls`, `furnish(group, [...])`
   with `[model URL, x, z, turn, fit, use]` placements, and return `{ w, d, walls, items, cell, starts, view }`.
   Add it to `PLACES`.
2. In `src/game/page.mjs`, build it beside the others (`buildPlace('lifeCinema')`, near the `const places = …` line),
   add it to `places`, and add a `'place.cinema'` string.
3. Give something a way there: an offer with `act: 'travel', travel: 'cinema'` (see `goPark` in `actions.mjs`).
4. Dressing (textures, outside) goes in `dressing.mjs`, called from your place function.

## How to add a language

Copy the `en` table in `src/game/strings.mjs` to a new key (`fr: { … }`), translate the values, and call
`setLanguage('fr')`. Missing keys fall back to English.

## Assets: how they were made

The shipped assets are converted copies; the raw sources (Rocketbox FBX files and 2048 px TGA textures, about 250 MB)
are not in this folder and are available on request. People: each Rocketbox adult's `_facial` FBX converted to one GLB
with 1024 px JPEG head textures and 512 px body textures. Animations: Rocketbox's motion-capture FBX clips converted to
small GLBs, one per clip and gender, listed in `assets/anims/index.json`. Furniture and scenery: Quaternius GLBs as
published. `wardrobe/catalogue.json` was measured from the twelve people (which hair and outfits can be borrowed
without holes).

## Watch out

- `page.mjs` owns a lot of state at module level (`home`, `furniture`, `places`); swapping homes goes through `rehome`.
- A synthetic click from a test script makes OrbitControls throw (`setPointerCapture`); the game's handler still runs.
- The walk grid is built once per place from its items; something placed later must call the grid update path the
  shop uses (search `place-bar` in `page.mjs`).
