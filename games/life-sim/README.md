# Life Sim

A small, friendly life simulator in the browser: make a Sim, move into a flat with a flatmate, and keep everyone
happy. Needs fall (hunger, energy, bladder, hygiene, fun, social), moods follow, and Sims with free will look after
themselves. Get a job at the office and answer a question at each work station to earn coins and a promotion; make
friends, fall in love, get married, have a baby (and find a nanny or a nursery when everyone is at work). Buy
furniture, move it or put it in boxes, extend your home or buy a bigger house on Sunny Lane, and go round to the
neighbours' parties, invited or not.

Realistic 3D people (Microsoft Rocketbox) with motion-captured animation, in three.js. No romance beyond hugs, a kiss on
the cheek and a wedding; nobody ages or dies.

## How to play

- **Click the floor** to walk there. **Click a thing** (the fridge, the bed, the couch, a person) to see what you can
  do with it; what you pick goes on the to-do list at the bottom.
- **Drag** to look around; scroll to zoom. Walls drop when they are in the way.
- The strip at the top right has the day, the money, pause and three speeds. Your Sim's face, bottom left, shows the mood,
  and a need appears beside it when it is low.
- The buttons at the bottom: **Me** (needs, job, skills, friends, phone), **Go out**, **Home** (move, place or sell furniture,
  throw a party), **Dreams** and **More** (life story, settings, a new game).
- **The shops** are off the end of your street, or under Go out: try on clothes, choose furniture, adopt a pet, count out coins
  at the bakery, buy seeds. What you buy waits at home.
- Outside there is a fountain, hopscotch, a book cupboard, litter to sort, an ice cream van on warm days, and dogs to stroke.
  About once a day **someone needs a hand**: a cat in a tree, a flat tyre, smoke at the bakery, a road to cross. Go and see, or
  walk on.
- **Walk into town**, or drive if the household has a car (both under Go out). High Street joins your street to the shops, with
  the park, the café, the bakery, the vet's and the office along the way. Drive with the arrow keys, the buttons on a touch
  screen, or by clicking where to go. **Park and get out** leaves the car at the kerb.
- **Clothes** come as tops, trousers and shoes to mix, each in its own colour: when you make your Sim, at the clothes shop, and
  at home from what they own.
- **Go out** takes your Sim to the park, the shops or **your street** (each new game names its own). Walk down it, click a
  house's door to knock, go to a party (or gatecrash it), or look round a house for sale.
- **Free will** (under More) lets your Sim choose for itself when you have nothing planned.
- A new game starts with **Make your Sim** (traits, school year, birthday), then how the life begins and what your Sim
  dreams of. The game saves in this browser as you play. The start screen offers to carry on or begin again.

The work questions are maths, French, English, science, history and geography, pitched at a school year you choose in
Settings (French school years, CP to 5e: ages 6 to 12). At the boulangerie the maths is about baking.

## State

Playable end to end, built over fourteen rounds of play-testing on a laptop and a tablet, plus a fifteenth: Sunny Lane
as a street to walk down. Not done: the tablet needs a measured performance pass for big parties (and the street), a
inside walls for bigger houses. A couple who live together share a double bed (from the
shop) and sleep side by side. Round 16 (see [ROADMAP.md](ROADMAP.md)): every new game has its own town (street name,
houses, prices, neighbours), a choice of five ways to begin (or "surprise me"), and Sims with three personality traits
and favourite things. Phase 2: each Sim has a dream to work towards (a big family, the top of the career, a dream
house, the most friends, master chef), three small wishes on screen, happy points to spend on perks, things and a new
trait, and a Life story of the big moments. Phase 3: things happen (a few small events a day, each a card with choices:
the loo breaks, a cat at the door, a birthday party, a talent show), the town's people phone and knock, and every day
has its weather (rain hides the ducks; snow brings snowmen). Phase 4: the town lives without you (its people make
friends, fall in love, marry, have babies and move house; houses go on and off the market; new people move in), a
notice board on the street says what changed, and the town's people come over to chat, joke, flirt or tease. Phase 5:
seven skills learnt from things at home (cooking, fitness, painting, music, gardening, handiness, charm), faster or
slower by trait; paintings, vegetables, busking and odd jobs bring in a little money; three new careers (café chef at a
new café, scientist, vet at a new vet's), and later a baker at a French boulangerie-pâtisserie; a cat or a dog to adopt (the stray cat at the door, or the shelter by phone),
to feed, play with and cuddle; and the artist dream. Phase 6: the calendar. Four seasons of a week each change the
weather (snow in winter), the colours of the grass and trees, what grows in the planter, and what happens; everyone has
a birthday (cake baked or bought, presents from friends, a party, and nobody gets older); the town has an event each
season (a spring plant sale, a summer fair, an autumn bake-off, winter lights on the street) with stalls, the town's
people and a contest for a rosette; and weekends bring lie-ins, trips to the park and friends, a market and a
kick-about. Round 17, polish: the café, the vet's and the bakery have their own little moments (a regular's "usual", a
box of kittens, a queue out of the door), the pet has its own (a ball dropped at your feet, a stolen sock) and its own
wishes, a dog can be taken for a walk to the park, the career dream names your own job's titles, eating your favourite
food is a treat, and wearing your favourite colour cheers you up. Round 21: the menus put away behind five buttons, a
shopping street with five shops to walk into, small things to do outside, and neighbours who need a hand, most with a little
puzzle pitched at the school year. Round 22: a shopkeeper behind the
counter of each shop, who says hello, has a chat, takes your coins and thanks you. Round 23: tops, trousers and shoes to mix
and match, and a town of streets between home, the shops, the park and work, to walk round or drive round in your own car.

## Christmas mode

From 1 December to 6 January (by your computer's date) the town has a white Christmas: snow falling and on the ground,
everyone outdoors in a coat, a bobble hat and a scarf, fairy lights on the street and a big tree in the park. Buy a
Christmas tree with twinkling lights for the flat (or a big one for the garden), give anyone a Christmas present (pick
one; a present that goes with their favourite things goes down best), give the pet a toy, throw a Christmas party
(paper chains and Santa hats), get a Christmas bonus at work, and on Christmas morning there are presents from friends.
Add `?christmas=1` to the address to try it at any time of year, or `?christmas=0` to switch it off.

## Run it locally

ES modules need a server (opening `index.html` from disk will not work):

```bash
npx serve .            # or: python3 -m http.server 8000
```

Then open the address it prints. Handy URL switches: `?freewill=0` (nobody acts on their own), `?seed=5` (repeatable
dice, starts straight in, no saving), `?start=10:00` (the clock), `?year=CE2` (the question level).

## Make it yours

```bash
npx tiged The-Low-Code-Foundation/nodegx-gaming/games/life-sim my-game
```

`CLAUDE.md` is the map for an AI coder: where each thing lives and how to add furniture, an activity, a house or a
language. `CREDITS.md` lists every model, animation and library and its licence.
