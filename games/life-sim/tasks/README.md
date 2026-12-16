# Life Sim round 18: tasks from play-testing

Each task has its own file. A file says what is wrong today (with the code that does it), what to build, how to check
it, and what is left out. Work them on a branch cut from `life-sim-polish`. Tick the status line in the file as you go,
and write the checks you ran into `tests/r18-<task>.md`, as earlier rounds did.

| # | Task | Status |
|---|---|---|
| 01 | [A pot of flowers that has flowers](R18-01-flower-pot.md) | done |
| 02 | [Sims that fit the furniture: beds, seats, the table, the pet](R18-02-sims-fit-furniture.md) | done |
| 03 | [Puddles you can see and splash in](R18-03-puddles.md) | done |
| 04 | [A new cat and dog, made in Blender](R18-04-new-cat-and-dog.md) | not started |
| 05 | [Put your own note on the notice board](R18-05-notice-board-note.md) | not started |
| 06 | [Cars: drive somewhere, and cars in the town](R18-06-cars.md) | not started |

The order is a suggestion. Task 01 is the smallest. Task 02 comes before task 04, because the new pets need the Sim to
kneel and face them, and task 02 builds the measuring that task 04 reuses.

## Rules for every task

- The game's own rules still hold: what a player can buy, do, say or read is a data table, `life.mjs` runs it, words go
  in `strings.mjs`, and things that are only looked at go in `dressing.mjs`.
- Anything with a new look (a model, a car, a note card) gets a picture first: an artboard or a rendered still, shown
  to Richard before the build. Keep the picture he picks in the task's folder under `art/`.
- Test in the built-in browser pane, with the sound off. Nothing a test opens may take focus or the keyboard.
- If you spot another visual or gameplay fault while testing, fix it in the same branch without asking, and add a
  line about it to the task's file under "Also fixed".
- This repo is public. No names of the people who play-tested, no saves, and no play-test logs.
