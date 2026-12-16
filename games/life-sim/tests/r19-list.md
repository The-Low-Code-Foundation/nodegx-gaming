# Round 19 checks: the rest of round 17's list

Run headless and muted (Playwright), against `npx serve` of this folder. Test URL: `?seed=5&freewill=0&start=11:00`
plus the switches named.

## The broke start

`&story=broke&skills=1`, four loads: a scientist, a café cook, a baker, a café cook (level 2 each), no errors. Without
skills on: the office, as before. The welcome names the job in each career ("…starts a great new job today: Junior
vet!"). PASS.

## Likes and traits

- 400 rolls with skills off: no hobby is ever a favourite or a dislike. With skills on: painting, music, a workout,
  gardening, tinkering and playing with the pet all come up as favourites. PASS.
- The traits' new likings (the pet's offers, the hobbies) load: 14 traits, no errors.

## Wishes

Weights (`weightOf`) for a Sim with no traits: selling paintings 0 with none to sell, 1.5 with two; picking the crop 2
when ripe; busking 1 at music level 3, 0 at level 1; the odd job 1 when there is one today; planting seeds 2 in spring,
0 in summer; paper snowflakes 0 with the calendar off. PASS.

## Rewards

Rewards on offer: 12 with skills and the calendar off (as before), 20 with skills on, 21 with both (the show-stopper).
The card lists the new perks with their words. PASS.

## The town champion

Steps done for growing tallies: none 0; went to an event 1; a rosette 2; a first place and rosettes at two events 4;
rosettes at all four events 6 (the dream come true). It is offered only with skills and the calendar on. PASS.

## Snow

Snow's `off` list: feeding the ducks, the flowers, busking, the bench, the garden (tending and picking) and stargazing.

## The busker's guitar

`&skills=1`, music points high, busking in the park, pictured from the front, both sides, three-quarter both ways,
above, behind, and close up on each hand, at several moments of the strum, on three people (`&person=0`, `3`, `8`).
The guitar is held in front of the body, its back just clear of the belly (measured on each body), the neck up to the
Sim's left. The left hand is under the neck, the fingertips round onto the strings; the right forearm lies across the
top of the guitar and the hand strums over the sound hole. Nothing passes through the body. The first version (the
guitar inside the stomach, a hand through it, not played) was turned down on these grounds.

## One thing a season

`&calendar=1&season=<id>&weather=sun`, each pictured from eight sides and close up, at several moments:

- Planting seeds (spring): she kneels once and stays kneeling, turned to a pot of soil set beside the flowers (not in
  them), the right fingertips pressing into the soil, the seed packet in the left hand.
- An ice cream (summer): held thumb up, the fingers round the cone, kept upright; the scoop goes up to the lips (seen
  from the front and the side) and down to the chest again.
- A pile of leaves (autumn): the heap is under her, her feet land in it, orange leaves fly at each landing.
- Paper snowflakes (winter): sitting at the table, the left hand pinches the paper, the right hand's fingers are in the
  scissors' rings, the blades on the paper's edge, snipping; the finished ones lie on the table.

Each is only offered in its season.

## Kneeling with the pet

Playing with the dog: she kneels and stays down for the whole 8.5 seconds (before this round she stood up and knelt
again every five), then stands when it is done.

## A long run

`&skills=1&calendar=1&season=autumn&events=1&townlife=1&goals=1`, free will on, from 09:00 at speed 3 for 5 minutes
(to 13:08): cooking, dancing, eating, jokes, study, wishes rolled; no errors.
