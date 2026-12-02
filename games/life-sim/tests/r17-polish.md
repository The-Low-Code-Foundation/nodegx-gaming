# Round 17 checks: polish (the first five)

Checks done in the browser over HTTP on the Mac, with the hooks on `window.__life`, on
`?seed=5&flatmate=7&skills=1&events=1&goals=1&start=09:00&speed=0&traits=sporty,cheerful,foodie`, time played with
`advance(minutes)`; the data checked in node.

## The data (node)

| How | Expect |
|---|---|
| every new event's words (`event.<id>`, `.text`, each choice and its outcomes), the wishes, moodlets, `action.walkDog`, `like.ateFavourite`, `ui.look.fav` | none missing |
| `weightOf` at the café (13:00), the vet's and the bakery (10:00) | the café: regular, tray, newDish; the vet's: shyPuppy, kittens, parrot; the bakery: queue, wonkyLoaf, firstCroissant (none of the office's) |
| at home with a dog, a cat, no pet | petBall, petSock, petTrick; petSeat, petSock, petTrick; none |
| the wishes with no pet, a cat, a dog | none; playPet and strokePet; all three. `walkDog` never in the rain |
| `dishOf('eat')` for a curry lover, 2,000 meals | curry 44% at cooking 0 (the other six about 9% each), 66% at cooking 5; `eatPizza` is pizza; a snack is no dish; no likes: no dish and no dice used |

## In the game

| How | Expect |
|---|---|
| `adoptPet('dog')`, named Rex; the basket's menu | Feed, Play, Stroke, **Walk the dog**, Move it (a cat's basket has no walk) |
| Walk the dog, `advance` 4 min at a time | Ada out of the door onto the street with Rex at her heel (`walker` Ada, drawn on the street), then the park at 09:40: "A walk with the dog" in her mood, the tally's `walkDog` 1, Rex's play need full, fitness +0.34 in 16 min (0.8 an hour × sporty 1.5) |
| a still in the park | Rex just behind Ada, a little to one side |
| Go home | along the street together; home at 10:32, Rex free again, where Ada stands; then off across the room to his basket |
| `openEvent(petBall)`, Rex's play at 30, "Throw it" | "Rex wants to play… Rex drops a ball at Ada's feet"; play 70; "Played with the pet" |
| `openEvent(kittens)` with a pet already | Cuddle them, Find them homes, "Take one home" greyed: "You have a pet already" |
| the career dream, then a baker's job at level 2 (`checkGoals`) | three steps done, toasts "Get a job", "Baker (boulanger)", "Pastry cook (commis pâtissier)"; next "Pastry chef (pâtissier)"; the dots and the life story the bakery's titles |
| likes curry and teal; a meal eaten (`complete` of `eat`, the dice at 0) | "Ada's favourite: curry!" and the `favouriteFood` moodlet |
| a teal pair of trousers | `myColour` on while she wears it, not before; the look card's teal swatch has a heart, "Their favourite colour" |
| the console | no errors |

Not checked: a dog walk on the tablet; a kitten adopted at the vet's while at work (the basket goes in at home, as the
stray cat's does).
