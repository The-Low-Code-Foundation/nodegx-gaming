# Squirm

A Spore-like game about evolution, with a real nervous system inside. Your creature's brain is the wiring of the
worm *C. elegans*: 300 of its 302 nerve cells and the connections between them, as Timothy Busbice published them in
2014. The brain panel on the right draws every cell, from senses on the left to muscles on the right, lit as it fires.
Press **B** and that brain drives the body.

The game is a microscope. Each stage clicks to a lower magnification:

| stage | magnification | you are | what you do |
|---|---|---|---|
| The Drop | ×400 | one worm in a drop of water | eat bacteria, dodge a predator, grow, lay three eggs |
| The Crawl | ×40 | one creature on leaf litter | charm five species by singing their call back, or hunt them |
| The Swarm | ×1 | a whole species | steer up to 80 young with scent; favour a lineage; raze the rival nest before it razes yours |

Between generations you spend DNA on body parts in an editor (jaws, eyespots, cilia, spines, a shell, legs…). Every
part grows a new nerve cell, spliced into the real wiring. Then nature rolls one change you did not choose. By the last
stage you cannot design anything: the young hatch from whoever ate the most, with copying errors.

**Choices cost something.** A body has only so many places: two or three on the head, one per three segments along the
body, one at the tail. Jaws and a filter mouth exclude each other, and so do a glow organ and a stinger. Every part has
a downside as well as a price (jaws make plants worth half, eyespots and glow give you away to hunters, cilia and legs
are hungry work, spines and a horn make you turn slower), every part makes the next one dearer, growing longer costs
DNA, and a part you inherited is simply lost if you drop it.

**Your body changes at the first zoom-out.** Leaving the drop, the worm's line splits for good into one of three body
plans, opened by what you grew in the drop: a **crawler** (a leg pair on every segment, armoured, fast, hungry), a
**snail** (one foot under a coiled shell, slow and tough; Space pulls it into its shell) or a **flatworm** (a flat
ribbon on cilia, nimble, fragile, heals fast). Each plan has no room for some parts, which are lost, and each bites
one other plan harder: flatworms hunt snails, snails shrug off crawlers, crawlers eat flatworms. On the leaf litter
every plan lives somewhere, and the species you leave wild becomes your rival in the Swarm.

The Swarm is a real fight. The rival evolved too, earns and spends DNA like you, and calls its own war cry when it
outnumbers you. Both nests lay eggs while they stand, so wiping out a swarm is not enough: you have to raze its nest,
and a nest under attack calls its creatures home and bites back. Your war cry is a short burst with a long recovery;
starving creatures will not answer it, and well-fed ones bite a third harder. And now and then a bird's shadow crosses
the garden bed and stoops on the biggest crowd.

**Field notes.** Nineteen short notes of real biology unlock as you play (the first time you meet *Pristionchus*,
touch copper, let the brain drive, see the bird…). They stay in the notebook on the rail between runs.

**The brain panel is live.** Point at any cell to read its name and what it does, with its connections drawn (green
excites, red inhibits). Click it to make it fire.

What the brain does not do: steer you to food. The page says so, and so does this README.

## Controls

| stage | keys |
|---|---|
| The Drop | W A S D or hold the mouse to swim · Space dashes (a snail, from stage 2, pulls into its shell instead) · E lays an egg when you have grown · B lets the brain drive |
| The Crawl | W A S D or hold the mouse · Q sings to the nearest creature · 1–4 sing a note back · Space lunges · E at your nest opens the egg · B |
| The Swarm | click the ground for a "food here" scent · right-click or Shift-click for "danger" (it also steers them out from under the bird) · click a creature to see its brain · R war cry · C lays a clutch |

## State

Three stages play end to end with an ending, about 25–30 minutes. A fourth stage (The Sky) is a card only. Progress saves
to this browser between stages. Desktop only: it needs a keyboard.

## Run it locally

```bash
npx serve .            # or: python3 -m http.server 8000
```

It is plain scripts with no modules, so opening `index.html` straight from disk also works.

## Make it yours

```bash
npx tiged The-Low-Code-Foundation/nodegx-gaming/games/squirm my-game
```

`CLAUDE.md` is the map for an AI coder: where each stage lives and how to add a body part, a species, a mutation or a
stage. Squirm grew out of The Worm Plate (`games/worm-plate` in the same repository), a simulation of the same connectome.
