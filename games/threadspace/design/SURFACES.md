# Deeper interior surfaces

Item 3 of "Next in this series" in [`ROADMAP.md`](ROADMAP.md): lit materials, relief and wear where people go, stencils
that say true things. Planned and built overnight on 25–26 November 2026, with nobody to ask; the last section lists
what was decided.

## What is there today

Every room's walls, deck and deckhead are boxes from `layout.mjs` `room()` (and `Interior.passage`, `doorFrame`),
finished by `sets/surfaces.mjs` `roomSurfaces(c)`: one canvas texture per wall kind (`panel`, `padded`, `bare`, `tile`),
per deck kind (`plate`, `tread`, `nonskid`) and one deckhead, tinted per look (`LOOK`), on `MeshLambertMaterial` with
flat shading. `bake` (decor.mjs) merges a deck's (or a drum segment's) still meshes into one mesh per material and maps
those materials' uv in metres. The textures paint their relief (a rail's shadow, a panel's inset) but it never moves
with the light; the grime is the same in every 1.5 m panel of every room; nothing on a surface says where it is.

## What changes

1. **Relief** (`sets/relief.mjs`). Each wall, deck and deckhead kind gets a height map drawn in code to the same plan as
   its colour texture (panel insets, the kick plate standing proud, the rail, rivet heads, the vent's louvres, weld
   beads, quilted pads, tile grout, tread bars, plate seams and the dotted tread, the deckhead's panels and vent slots),
   turned into a tangent-space normal map on a canvas (a Sobel of the heights). No downloads.
2. **Lit materials.** The room surfaces become `MeshPhongMaterial` with that normal map: the lamps pick out the relief
   and a dull sheen moves on the metal as you walk. Each finish has its own sheen (`LIT` in relief.mjs): glazed tile and
   bare plate the most, painted panels some, the padded vinyl and the non-slip sheet hardly any. Flat shading stays (the
   tangent frame comes from the screen-space derivatives, so the baked, world-mapped uv needs no tangents).
3. **Wear and grime** (`sets/wear.mjs`), as decals: small quads on one shared atlas (a 1024² canvas drawn once: path
   scuffs, a threshold patch, boot push-off marks, hand smudges, grease, oil, streaks, rust tears) on one material that
   *multiplies* the surface under it by twice the decal's colour (mid grey changes nothing, darker is dirt, lighter is
   metal rubbed bright). Unlit, no depth write, so it costs one texture read per covered pixel and bakes with the rest.
   (As built: the atlas is read as sRGB and the material's colour is `1 / (2 × mid)`, so a decal's grey is near the
   factor it puts on the screen; each cell has a gain, `GAIN`, clamped to 40..190, tuned until an on/off pixel test
   showed 13 to 17% darker where the scuffs are.)
   Where each goes comes from the layout, never from chance:
   - **Where there is weight** (the drums; v1's decks): people walk. A worn lane down the ring corridor round the
     ring, a threshold patch both sides of every doorway and through it, and in a room a trail from its door to each
     place someone works or sits (`I.spots`, the sets' own marks), with a worn patch where they stand.
   - **Weightless** (the fixed hull, the cutter): people pull themselves along. A hand smudge on the wall behind every
     rail, door handle and station handle (`I.holds`, from weightless.mjs), boot marks round the deck and deckhead
     handles, and push-off scuffs on the walls, deck and deckhead either side of every door.
   - **Grime by trade**: grease on the deck at each of the galley's (and scullery's) work places (`I.spots` marked
     `workTable`) and on the wall each one faces when it is within 1.8 m (the splashback); oil on the deck round every work place in a
     machinery space (engineering, auxiliary machinery, life support, power, water, repair shops), streaks under its
     deckhead pipe runs, and rust tears down its bare walls; a passage's floor is dirtier by a door into one of those.
4. **Stencils** (`sets/stencils.mjs`): sprayed paint, lit like the wall (an atlas of its own on a lit, alpha-tested
   material), each line read off the layout:
   - **The compartment's number** inside every room beside each door, in the navy's form *deck–frame–position–use*:
     `3-112-0-C` is deck 3, frame 112 (a metre aft of the stem, `frameOf`), on the centreline (odd starboard, even
     port), a control space. A drum room's deck is its drum and deck (`AO`: the forward drum's outer deck) and its
     position is its segment. Under it the room's name. The use letters: C control, L living, E machinery, A stores,
     M ammunition, Q the rest (a hangar, a passage).
   - **The pipe's real system**: a marker band round each of a passage's deckhead pipes every 6 m with its name (fire
     main, fresh water, propellant, coolant, as `wayfinding.mjs` `PIPES` colours them), and a flow arrow where the flow
     is known: propellant toward the drive, on runs along the ship. (Fresh water was planned with one too; it was
     dropped, since the layout does not say which way a passage's water runs.)
   - **The hatch's real deck**: on the deck at each ladder's foot, `▲ DECK 3 · UPPER DECK` (or `▼`), from the ladder's
     other end.
   - **In a ring corridor**: the segment and the way the drum turns, `SEG 17 · SPINWARD ▶`, from the half's `dir`.

## Cost

- **Draws**: two more per baked deck or drum segment (the wear, the stencils). A fixed deck is drawn one at a time,
  drum segments two either side of you: +2 in the fixed hull, up to +10 in a drum, +2 aboard the cutter.
- **Pixels**: the room surfaces' shader adds one texture read, a derivative tangent frame and a specular term per
  light; the decals add one blended texture read where they lie (a small share of the floor).
- **Texture memory** (RGBA with mips): normal maps for four walls (256 × 512), three decks and the deckhead
  (256 × 256), about 4.2 MB; the wear atlas, 5.6 MB; the stencil atlas, 5.6 MB a page (1024², filled as decks and
  segments are built). As built, identical labels share one cell (`C.stencilCells`: the pipe markers by name and arrow,
  the ring's segment lines, a drum room's number and name), and the letters are drawn at 200 px a metre (420 on a pipe
  band), so the whole carrier walked fits one page.
- **Measured** (2560 × 1440, pixel ratio 2, the pane hidden, so the times are noisy): see the ROADMAP entry. Draw
  calls rose by 1 or 2 in each spot; the frame time moved inside the noise, at most 2 to 3 ms in a same-scene A/B.
- **Escape hatch**: `?surfaces=flat` gives the old Lambert surfaces, no wear and no stencils, for a slow machine or
  an A/B.

## Tasks, in order

1. Measure the frame in the five spots (a fixed-hull passage, the bridge, a drum's berths room, the galley, the
   cutter's crew space) and look at each.
2. Relief and lit materials: relief.mjs, roomSurfaces on Phong.
3. Wear: the atlas and material, the weightless and the walking rules, grime by trade; hooks in `layout.mjs`
   `buildDeck` and `drum.mjs` `segment`.
4. Stencils: the atlas, the compartment numbers, the pipe markers (`wayfinding.mjs` `services`), the ladders, the ring.
5. Measure and look again in the same five spots; the scripted checks (`runAll`) keep their baselines; `node
   tools/check.mjs` and `node tools/check.mjs cutter` pass.
6. CLAUDE.md ("Change the surfaces", the code map) and ROADMAP.md.

Rules kept: nothing here moves a collider, a hold, a spot or a use; nothing draws from `Math.random` (the scripted
checks seed it); every decal is still and bakes.

## Decided overnight, for the player to overturn

- **"Lit materials" means Phong with a normal map**, not the physical (standard) material: the rooms keep their colours
  and the lamps' look, and the cost per pixel stays near Lambert's. No specular maps (a sheen per finish instead).
- **Relief from code, no downloaded textures.** Everything is drawn on canvases at load, so the game folder stays
  small and nothing needs a licence.
- **Wear as multiplied decals**, not a texture per room: rooms keep sharing their few materials, so a room still bakes
  to a dozen meshes. They can darken and brighten but not change a surface's sheen.
- **Weightless wear is hands and boots, not paths**: nobody walks the fixed hull's decks, so there is no worn lane down
  its passages; the floor lines stay clean except where people push off by the doors.
- **The compartment number** follows the navy's form, with this ship's own use letters (above), not a real navy's full
  list.
- **Stencils are sprayed paint** (lit, sitting in the wall's light), unlike the signs, which glow.
- **Pipe flow arrows only where the layout says the flow**: none on the fire main (a ring main) or the coolant (out and
  back in the same run), and none on fresh water (the layout does not say).
- **A sheen you barely notice.** The first specular values put glare blobs on the walls under the lamps; they were cut
  to a few per cent (`LIT`). Tile and tread shine most.
- **A passage is a living space (L)** in the use letters, though no passage carries a number (its frame plates say
  where it is).
- **A cramped room may carry no number**: the label goes only where the wall beside a door is clear. The cutter's crew
  space has none (its puffer panel and lockers flank the door). Accepted rather than crowd it.
- **Grease from the work places, not the cooking line's frame**: the sets already mark where a cook stands, so the
  grease follows them wherever the galley's furniture stands, without a list of it.
