# R18-05: Put your own note on the notice board

**Status:** not started. The meaning below is Claude's reading of the request. Richard checks it before the build.

## What the request most likely means

The notice board by the bus stop (`world.mjs` `NOTICE_BOARD`, opened by `openNews` in `page.mjs`) can only be read
today. It shows the town's news (who moved in, who married, birthdays, town events) and one odd job a day. The player
cannot pin anything up.

So "put a note on the notice board" most likely means: the player writes a note and pins it up, and the town answers.
This is how a notice board works in a real village, and it gives the player a way to reach the town's people instead
of only waiting for them.

## What to build

1. **A "Pin a note" button** on the notice board card. It opens a card where the player picks a kind of note, then fills
   in a few words or picks from suggestions. Kinds of note, each one data in a new table (`NOTES` in a new
   `notes.mjs`):
   - a party invitation (a day and a time; guests come as for a party at home);
   - looking for friends (the town's people with matching likes or a chatty trait may call or knock);
   - looking for love (a single townsperson who might get on with the Sim may ask them on a date);
   - for sale: paintings, vegetables, a cake (a buyer comes, using the earnings code in `skills.mjs` `EARNING`);
   - help offered: odd jobs, babysitting, pet sitting (a neighbour asks, as the odd job does now);
   - lost pet, or a thank-you, or a free message (no answer, but it shows on the board for others to read).
2. **The note on the board.** The board shows the player's notes, drawn as cards pinned on the 3D board too
   (`dressing.mjs`), with how many days each has left. A note stays up for a few game days.
3. **The town answers.** Each kind of note says who may answer and how likely it is, by traits and likes, using the
   ways the town already reaches the household (`townlife.mjs` `REACH`, calls and knocks in `events.mjs`). An answer
   names the note it answers.
4. **The player can read other people's notes.** The town's people pin notes too, now and then: a lost cat, a garage
   sale, a club, a party. The player can answer one (go to the party, find the cat in the park, buy at the sale).
5. **Wishes and the life story.** A wish to pin a note, and a diary entry when one is answered.
6. **Save.** The notes on the board are saved (a new save version, with older saves loading with an empty board).

## Ask Richard before building

Two other readings are possible. Show him these three as options to click (or ask in chat):

1. The reading above: the player pins notes and the town answers. (Recommended.)
2. Only reading: the player can pin a note to themselves, as a reminder or a to-do, and nothing answers.
3. Notes from other Sims only: the town's people pin notes the player can answer, and the player cannot pin any.

## How to check it

- Pin each kind of note with `?townlife=1`. Within a few game days each kind gets at least one answer that fits it.
- A party note brings guests on the day and hour written.
- A note shows on the 3D board and in the card, and is gone when it runs out.
- A save with notes loads with them; an older save loads with an empty board.

## Out of scope

Typing free text that other Sims read and understand. The town answers by the kind of note, not by its words.

## Also fixed

(Add a line for each other fault found and fixed while doing this task.)
