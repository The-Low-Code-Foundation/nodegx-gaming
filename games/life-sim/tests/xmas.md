# Christmas mode checks

Run in the browser pane or headless and muted, against `npx serve` of this folder. Test URL:
`?seed=5&freewill=0&start=11:00&speed=0&christmas=1` plus the switches named.

## Snow and the look

- Home: snow falls in the garden and lies on the lawn and the paths; none falls or lies inside the flat's walls. The
  grass and bushes take winter's look. PASS.
- Park: snow falling and lying; the big tree on the plaza's east side, clear of the dance floor, the benches and the
  lamps. PASS.
- Street: fairy lights on poles along the near pavement; snow on the front gardens (the raised pavements and the road
  stay clear, as in any snow). PASS.
- `?christmas=0`: no Christmas buttons, no winter clothes, no tree in the park; no errors. PASS.

## The season and the save

- A saved game carried on in Christmas mode: the clock reads "❄️ Winter 1" and the toast "It's Winter" (the game's own
  calendar was in summer). PASS.
- `&save=1`: the save has `christmas: { year, bonus, morning, garden, told }` and is still v10; carried on, the bonus
  already paid is not paid again and the welcome is not said again. PASS.

## Winter clothes

- `tools/winter-lineup.html`: all twelve people, idle from the front (20°, −25°) and the back (160°), walking (side 75°,
  front 30°), close up on Female_Adult_14's sleeve: coat, hat and scarf on everyone, nothing through the body. PASS.
- `?santa=1`: a Santa hat on all twelve. PASS. (Found and fixed: the fur cuff's triangle list was a bare typed array,
  which stopped every frame from drawing the moment a Santa hat went on.)
- In the game: the household and a guest in the park in coats, hats and scarves, each their own colours. PASS.

## The tree

- The shop's lovely tab lists "A Christmas tree" (60) and, last, "A big Christmas tree in the garden" (70). PASS.
- Bought and placed in the flat; "Hang more baubles": the Sim stands at the tree and the reaching hand comes to the
  branches (0.30 m from the trunk at 1.22 m high; the branches end at 0.32 m there). "Look at the lights" too. PASS.
- The garden tree stands right of the patio, outside. PASS.

## Presents, party, bonus, morning

- Clicking the flatmate: "Give a Christmas present", then the list of seven; a jumper for someone whose favourite colour
  is red: 22 coins, "loves the present … a jumper in red, their favourite colour!", friendship up. PASS.
- "Throw a Christmas party" (phone): paper chains and baubles across the room, a Santa hat on everyone at home. PASS.
- The bonus: twice day's pay, once per Sim per Christmas (a second pay day adds nothing). PASS.
- Christmas morning (the page's date set to the 25th): "Merry Christmas!" and presents from the household. PASS.
- The pet's present (`&skills=1`, a dog named): 8 coins, its play and love fill, "Rex loves the squeaky bone". PASS.
