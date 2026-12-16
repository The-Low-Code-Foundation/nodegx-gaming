# R18-04: A new cat and dog, made in Blender

**Status:** built (16 Dec 2026), look B, the smooth vinyl toy ([art/pets-B.jpg](art/pets-B.jpg)). The other two looks
were faceted low-poly and plush. Checked as below; Richard has the stills to look at before the branch is merged.

## What was built

- `tools/pets/build_pets.py` builds both animals in Blender from the command line and writes
  `assets/animals/pet-cat.glb` and `pet-dog.glb`; `-- --render DIR` also renders stills. One mesh and one armature
  each, no scale anywhere, only the hips and the root move. The eyes are bones (turned shut to blink and sleep).
- Clips: Idle, Walk, Run, Sit, Lie, Sleep (curled), Eat, Play, Stroked, LookUp, Stretch; the cat's Groom, Rub,
  TailFlick; the dog's Beg, and Wag (the tail only, played over any clip while the dog is happy or being seen to).
- `pets.mjs` `PETS`: the models, each kind's `coats` (cat: ginger, black, tabby, white; dog: golden, brown, black and
  white, cream), rolled when the pet comes home and saved (`Pet.coat`); a save from before gets the first coat. Its
  `pastimes` (what it does between wanders) and each offer's `petClip` (Eat, Play, Stroked).
- `page.mjs` `drawPets`: someone coming: in the basket, looking up (a cat rubs against them); seen to: the offer's clip,
  facing them, eating at the bowl; a hungry pet waits by its bowl; at night it sleeps curled up on its cushion; the
  walk and the trot are timed to the speed it goes. `walkPet`: trots to keep up and sits at heel.
- The vet's patients are the new models. The old Quaternius animals are gone (and from CREDITS.md).

## What is wrong today

The cat and the dog are Quaternius's 2017 low-poly animals (`assets/animals/Cat.glb`, `Dog.glb`), with two clips
each: Idle and Walking. They look plain, and the dog looks wrong when it walks.

What is behind the dog's walk, found by reading the GLB:

- The Walking clip moves the leg root bones (`Bone.008`, `.011`, `.014`, `.017`) by up to 0.23 model units, as well as
  turning them. Moving a leg root stretches the body, so the dog seems to get bigger as it walks. The cat's clips do
  this much less.
- The Walking clip also moves the IK target bones by up to 0.9 units. These do nothing in glTF (three.js does not solve
  IK), so the legs do not follow them.
- The dog's Idle clip keys the armature's scale at 1.215, its rest scale. Walking does not key it. This is not the
  cause, but a new model should have no scale on the armature.

The pet is fitted by its rest pose's box (`page.mjs` `drawPet`), so anything a clip stretches is not corrected.

## What to build

1. **A picture first.** Make an artboard of the new cat and dog: cute, rounded, a big head, big eyes, short legs, the
   same soft low-poly look as the game's furniture and people. Two or three looks each. Show it to Richard and keep the
   one he picks in `tasks/art/`.
2. **The models, in Blender, from a script.** Build both animals with a Python script run by Blender from the command
   line (`blender --background --python …`), so they can be built again. Keep the script in `tools/pets/`.
   One clean armature each, no scale on any bone or on the armature, bones that turn only (the hips may move). Colours
   as glTF materials, no textures needed. A few colour sets (ginger, black, tabby, white for the cat; golden, brown,
   black and white for the dog), chosen by the game when the pet is adopted.
3. **The clips.** At least these, each looping cleanly, in place (the game moves the pet):
   - both: idle (breathing, an ear twitch, a blink), walk, trot or run, sit, lie down, sleep curled up, eat from a bowl,
     play (a bounce or a pounce), being stroked (leans in, eyes closed), look up at a Sim;
   - the dog: a wagging tail on its own track so it can wag over any clip, a beg, a stretch;
   - the cat: a groom, a stretch, rubbing against a leg, a tail flick.
   A face that blinks, and eyes that close to sleep, as shape keys or bones.
4. **In the game.** Swap the models in `pets.mjs` `PETS`. Use the new clips: sleep curled in the basket at night, sit
   and look up when a Sim comes, eat at the bowl when fed, play and be stroked facing the Sim (task 02 makes the Sim
   kneel and face the pet), trot at the walker's heel on a dog walk, and now and then sit, lie or groom on its own.
   Free time picks among these by the pet's needs (`PET_NEEDS`), so a hungry pet waits by its bowl.
5. **Credits.** Our own models are GPL-3.0 with the game's code, or CC0 if Richard prefers: say which in `CREDITS.md`.
   If a CC0 model is used as a base instead (Quaternius's Ultimate Animated Animal Pack has a shiba inu and a husky, but
   no cat), credit it.

## How to check it

- Adopt a dog, then a cat (`?seed=` URL, the phone's "Adopt a pet"). Watch each for a game day at home, at speed 1.
  Its size stays the same walking, standing and running: measure the box of the skinned mesh in each clip, and keep
  the difference under 5%.
- Every clip from step 3 plays in the game at least once in that day, or is shown on a test page that plays each clip.
- Playing, stroking and feeding: the pet and the Sim face each other, and nothing passes through anything.
- Walk the dog to the park and back.
- An old save with a pet loads and shows the new model.
- Rendered stills of both pets in three poses, for Richard to look at before the branch is merged.

## Out of scope

More kinds of pet, pets having babies, and pets leaving the house on their own.

## Also fixed

- Three moodlets had no bubble words and showed their key (`moodlet.dogWalk.text` after a dog walk,
  `favouriteFood.text`, `myColour.text`).
