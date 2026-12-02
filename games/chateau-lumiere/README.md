# Château Lumière

A junior sorceress inherits a haunted fairy-tale château and wins it back, room by room. Each room is dark, dusty and
full of cursed creatures. In a fight, her spell is a question: a right answer casts it, a wrong one (or running out
of time) lets the creature strike. Win a room and it lights up, the creature turns back into what it was before the
curse (a silk butterfly, a hearth fairy, a storybook), and there is a surprise inside: a wardrobe of dresses, a chef
who bakes magic cakes, a stronger staff, a piano to learn, a ball to dance at, a pegasus foal to groom.

The questions are school work the player picks on the title screen: a school year (French years CP to 5e, roughly
ages 6 to 12), a subject (maths, science, geography, French, English, history, or a mix) and a topic (times tables,
fractions, capitals…).

Made with three.js, an anime heroine (pixiv's VRM sample) and Quaternius's white horse (given wings, for Étoile the
pegasus). Everything else is drawn in code.

## Play it

At https://games.nodegx.io/chateau-lumiere/, or on your own machine:

```bash
npx tiged The-Low-Code-Foundation/nodegx-gaming/games/chateau-lumiere my-game
cd my-game
npx serve .            # or: python3 -m http.server 8000
```

Then open the address it prints. (Opening `index.html` straight from the disk will not work: the game is ES modules,
which browsers only load through a server.)

## Controls

- **Tap or click the floor** to walk there (far away: she runs). **Drag** to turn the camera.
- Or **arrow keys / WASD** to jog, **Shift** to sprint, **Q / E** to turn.
- Walk up to a door: a card shows the room, its stars and what a wrong answer costs in there. **Enter** or **Space**
  presses its button.
- In a fight: **Magic** (pick a spell from your spellbook, then answer a question), **Call Étoile** (once you have
  flown her, and groomed her since last time), **Items** (potions, cakes, tin soldiers: free), **Run away**.
- **Escape** or **☰** pauses: change the questions, the thinking time (or no clock), sound and picture quality.

Progress is saved in the browser. "Start a new château…" in the pause menu wipes it.

## What is in it

- **The Grand Hall** and three rooms: the Dressing Room ★, the Kitchen ★★, the Library ★★★★.
- **The Swan Wing**, opened by a key from the Library: the Music Room ★★★, the Tea Room ★★★★ and the Ballroom ★★★★★.
- **The Gardens**, through the front doors, open from the start: the Rose Garden ★★ and the Stables ★★★.
- **Upstairs**, once the Ballroom is won: she climbs the Grand Staircase to the Starlit Landing, with the Nursery ★★★★,
  the Painting Studio ★★★★ and great-aunt's Royal Bedchamber ★★★★★.
- **Three rooms found by playing**: the Alchemy Lab ★★★★ off the Swan Gallery, the Orangery ★★★★ in the Gardens
  (its door opens once three flower beds are grown) and the Observatory ★★★★★ up a tower off the Landing (once three
  skies are joined on the star map).
- **Eleven mini-games** unlocked by won rooms: dress-up, cake and biscuit baking, Hoot's library books (a question at the
  end of each), the piano (reading notes on a stave), a rhythm dance at the ball, Basile the gnome's flower beds
  (finish a pattern, then work out the water), grooming and flying Étoile the pegasus (with a carrot sum), Captain
  Buttons's memory pairs (toys, sums, English words), Madame Palette's colouring by number or by sums, the Diary's
  star map (join the stars by counting in 1s, 2s, 5s, 10s… and, through the Observatory's telescope, 6s and 8s), and
  Pip the salamander's cauldron (brew potions from petals: one potion needs 2 rose petals, so three need…?).
- **A spellbook** (📖 at the top): seven spells and four tricks, each taught by a friend in the château and stronger
  the more you play their mini-game. Cakes baked level up the Hearth Flame, gold-star piano songs the Bubble Shield,
  flower beds the Rose Bloom, paintings the Colour Splash, book stars the Moonbeam, star-map skies the Starfall, dances
  the Twirl dodge, flights on Étoile her swoop in a fight. Flower beds give petals for potions; a star at pairs gives a
  tin soldier who takes a hit for you.
- **Fights with more to think about**: every creature is weak to one element (light, fire, moon or star; a hit on its
  weak spot does double, and the spellbook remembers it once found), right answers in a row build a streak, deep
  creatures gather darkness for a double-strength strike every third turn (shield or dodge it), and some spells ask
  more: the Starfall keeps going while you dare, the Moonbeam needs two right in a row.
- Deeper rooms hit harder. Clearing the easy rooms first (a cloak, a better staff) is how you survive the deep ones.

## State

Plays end to end; best on a desktop or a recent tablet (it is a 3D game; there is a low-quality setting for slow
machines). English only. See `CLAUDE.md` for how to add rooms or change the questions.

Assets and their licences: `CREDITS.md`.
