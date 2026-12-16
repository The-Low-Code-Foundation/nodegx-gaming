# Squirm: notes for an AI coder

A 2D canvas game in plain browser scripts: no modules, no build, no dependencies. `index.html` holds the page (styles,
the DOM for the eyepiece canvas and the right-hand rail) and loads the files in `src/` with ordinary `<script>` tags,
in order. Edit a file, refresh the page.

Every game file is an IIFE that hangs its functions on one shared object, `window.SQ` (called `S` inside each file).
`engine.js` and `gloss.js` expose `window.WormEngine` and `window.WormGloss`; `connectome.js` sets `window.CONNECTOME`.
Order matters: a file may only use what an earlier file defined at load time.

## Run it

```bash
npx serve .          # or python3 -m http.server; opening index.html from disk works too (no modules)
```

Saves live in `localStorage` under `squirm.*` (`S.store.get` / `S.store.set` in `core.js`).

## Code map (`src/`, in load order)

| file | what it is |
|---|---|
| `engine.js` | The connectome engine: `Connectome` (cells, synapses, `addNeuron`, `addSynapse`) and `Brain.tick` (Busbice's rule: a cell sums its input, fires its whole row past 30, resets; muscle sums drive left/right). Patched so added cells fire. |
| `gloss.js` | Cell names in plain words (`WormGloss.words('AVAL')`), by class prefix. |
| `connectome.js` | The data: `window.CONNECTOME = { neurons, muscles, table }`, 300 neurons and 3,689 weighted connections. Do not hand-edit. |
| `core.js` | Maths (`S.rr`, `S.ri`, `S.pick`, `S.dist`), input (`S.tapped('KeyE')`, held keys, mouse), the camera, synthesised sound (`S.sfx`), particles, `S.store`. |
| `creature.js` | The genome and body: **`S.PARTS`** (the part table), **`S.PLANS`** (the body plans), `S.slotsOf` / `S.whyNot` / `S.partCost` (the rules of the egg), `S.PART_ORDER`, `S.makeGenome`, `S.randomGenome`, `S.statsOf` (parts → speed, health, bite…), `S.mutate` (nature's roll), `S.addCell` (a new nerve cell, spliced NEAT-style), `S.Creature` (the crawling body and how each part is drawn). |
| `hud.js` | The rail: specimen label, the brain panel (`S.drawBrain`, with hover: a cell's name, words and synapses; click: `Brain.stimulate`), firing words, `S.setKeys`, `S.setStagePanel`. |
| `notes.js` | **Field notes**: `S.NOTES` (real biology, one entry per note), `S.note(id)` unlocks one, the slide-in card on the eyepiece and the notebook panel. Seen notes persist in `squirm.notes`. |
| `play.js` | What every stage shares: `S.newRun`, steering the player, `S.tickBrain` (what the body senses goes into the brain), biting, `S.checkpoint` (the save). |
| `editor.js` | The egg: spend DNA on parts, shape and colour, then `S.mutate` rolls. |
| `stage1.js` | **The Drop** (×400): `S.stage1`. |
| `stage2.js` | **The Crawl** (×40): `S.stage2`, five species, singing and hunting. |
| `stage3.js` | **The Swarm** (×1): `S.stage3`, two nests, lineages, scent, each creature with its own brain, the war, the bird. |
| `main.js` | The frame loop, the title card, the cards between stages (`S.endStage`), `STAGES`, `S.startStage(n)`, the eyepiece overlay (`drawEyepiece`), each stage's ambient sound (`S.sfx.ambient`). |

## The stage contract

A stage is an object on `S` with:

- `id`, `name`, `mag` (the magnification shown on the dial)
- `enter(retry)`: build the world, place `S.player`, call `S.setBrain`, `S.setDial`, `S.setKeys`, build the rail panel
- `update(dt)`: one frame of rules; call `S.endStage({...})` when it is won or lost
- `draw(ctx)`: draw the world (the camera is `S.cam`; `S.toWorld` / screen helpers in `core.js`)
- `act(action, el)`: a click on a `[data-act]` button in the stage panel
- optional `peek()`: a plain summary for debugging in the console

`S.endStage({ eyebrow, title, body, stamp, next: 3 })` shows the card between stages; `next` is the stage the "Zoom out"
button starts. `final: true` ends the run; `retry: n` offers a retry of stage `n`.

## How to add things

### A body part (data, plus how it looks)

1. Add an entry to `S.PARTS` in `src/creature.js`:
   `fins: { name: 'Fins', slot: 'body', cost: 10, max: 2, cell: 'AVBL', desc: 'Faster in water.', down: 'Useless on land.', latin: 'pinnata' }`.
   `slot` is `head`, `body` or `tail` (each body has only so many: `S.slotsOf`); `cell` is the sensory or command cell
   the new nerve cell is spliced after (any name in `CONNECTOME.neurons`); `from: 2` hides it until stage 2. `down` is
   its downside, shown in the egg: every part needs one, and it must be real in `S.statsOf`. `group: 'mouth'` makes it
   exclude the other parts in that group. If a body plan has no room for it, add it to that plan's `bans`.
2. Add its key to `S.PART_ORDER` (the editor lists parts in that order).
3. Give it an effect in `S.statsOf` (same file), e.g. `speed: … + k('fins') * 12`.
4. Draw it: add a `case 'fins':` to the part switch in `S.Creature`'s draw code (search `case 'horn':`), on the
   `under` or `over` layer.

### The egg's economy

All in `src/creature.js`: `S.PART_TAX` (each part carried makes the next dearer), `S.GROW_COST` (DNA per step of length
or girth), `S.slotsOf` (how many parts fit where), `S.whyNot` (every rule that greys a part out, with the reason the
editor shows). The editor (`src/editor.js`) refunds a part bought in the same visit and nothing for an inherited one.
Stage 1's egg thresholds are DNA earned (`EGGS`, `LEAVE` in `src/stage1.js`), so prices set how much a player can buy.

### A body plan

`S.PLANS` in `src/creature.js`: `needs` (a stage-1 part that opens it), `bans` (parts it has no room for; they are lost
on choosing it), `beats` (the plan it bites `S.EDGE` times harder), `cells` (named nerve cells it grows, spliced after
real cells), `desc` and `edge` (the fork card's text). Then:

1. its numbers: a branch on `plan` in `S.statsOf`, and its slots in `S.slotsOf`;
2. its shape: a case in `Creature.radiusAt` (the outline, head to tail), its wiggle in `physics` (`A`), and its extras
   in `Creature.drawPlan`;
3. add its key to `S.PLAN_ORDER`, and keep the `beats` ring closed (every plan beats one and is beaten by one).

The fork is `planPicks` in `src/stage1.js`, shown by `S.endStage({ picks, pick, after })` in `src/main.js`. Stage 2
gives every plan at least one species (`plans` in `st.enter`); stage 3's rival takes the plan of the species left wild.
The brain stays the worm's connectome plus the plan's cells; field note `plans` says so, and must keep saying so.

### A species in the Crawl

`stage2.js` `st.enter` builds five species from `S.randomGenome` plus one fixed one (`epic`, "The Old One"), with nest
`spots` and temperaments `temps`. To add a sixth, add a spot to `spots`, a temperament, and raise the loop count; the
"settle four of five" rule is counted in the rail panel (search `settled`) and checked in `st.update` (search `doneShown`).

### A field note

Add `{ id, title, text, hint }` to `S.NOTES` in `src/notes.js` (`hint` is what the locked entry says in the notebook),
then call `S.note('<id>')` at the moment it should unlock. It unlocks once per browser, ever; calling it again does
nothing. Keep the text true of the real animal: the notebook says every note is.

### Balancing the Swarm

The numbers are constants at the top of `src/stage3.js` (`CRY`, `CRY_CD`, `NEST_HP`, `SIEGE`, `FIGHT_HUNGER`, `QUEEN`,
`WELL_FED`), the rival's bite multiplier (`mult` in `st.update`), the rival's nerve (`nerve`, when it calls its war cry)
the bird (`updateBird`), how long a slow body keeps marching after a war cry (`answerCry`), and the flatworm's
chance to regrow (search `regrown`). Body plans change it all: the plan numbers live in `S.statsOf` and `S.EDGE`.
Measure before and after with the headless harness, which plays the stage with bots:

```bash
node tools/swarm-sim.cjs . rush 12     # war-cry spam: should win well under half the time
node tools/swarm-sim.cjs . smart 12    # feeds first, attacks when ahead: should win more often than rush
node tools/swarm-sim.cjs . idle 8      # doing nothing: should lose
PLAN=snail RIVAL=crawler node tools/swarm-sim.cjs . smart 30   # one body-plan matchup
```

Twelve games swing by ±15%, so run 30–40 before trusting a difference.

### A mutation

`S.mutate` in `src/creature.js` is a weighted list of `{ w, ok, run }`. Add one: `ok()` says whether it can apply to
this genome, `run()` changes the genome and returns `{ text, tone: 'good' | 'bad' | 'odd' }` for the hatching card.

### A stage

1. Make `src/stage4.js` that sets `S.stage4 = { id: 4, name: 'The Sky', mag: '×0' }` with `enter`, `update`, `draw`,
   `act` as above. Copy `stage1.js` for the skeleton.
2. Add `<script src="src/stage4.js"></script>` to `index.html` after `stage3.js` and before `main.js`.
3. In `src/main.js`, add `4: S.stage4` to `STAGES`.
4. In `src/stage3.js`, where it calls `S.endStage` on a win, set `next: 4` instead of `final: true`, and update the
   title card's ladder in `main.js` `title()`.

## Rules this game keeps

- The brain is real and always on screen. Never claim it does what it does not: in stage 3 the brain's turn output is
  mixed into wandering; hunger, scent and fights choose where a creature goes.
- With nothing to sense the table is silent, so while **B** is on, `S.tickBrain` pulses the food-smell cells on a
  20-step cycle (as Busbice did); the rail says so.
- The Swarm is won by razing the rival nest, never by numbers alone: both nests lay an egg every `QUEEN` seconds while
  they stand. The rival plays by your rules (DNA clutches, a war cry); keep it that way rather than giving it
  advantages the player cannot see.
- Plain ES5-friendly JS in `engine.js` (no `Map`, no `for…of`), so it can run in older embedded runtimes.
