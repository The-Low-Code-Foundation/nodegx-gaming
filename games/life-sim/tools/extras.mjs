// The new people for the street, standing in the game for a picture (nothing in the game loads them yet): the fire
// fighters, the older neighbour and the two children in assets/extras/. In the console of a test URL:
//   const { extras } = await import('/tools/extras.mjs'); await extras(window.__life, place, [[name, x, z, turn, clip, at], …])
import * as THREE from 'three';
import { CANDIDATES, loadTemplate } from '../src/characters.mjs';

const CHILD = 0.76; // a child's height next to a grown-up's
let cast;
export async function extras(life, place, spots) {
  const names = ['Male_Fire_01', 'Female_Fire_01', 'Male_Adult_03', 'Female_Child_01', 'Male_Child_01'];
  cast ??= await loadTemplate({ ...CANDIDATES.find((c) => c.id === 'rocketbox'), castList: async () => names.map((name) => ({ name, url: `assets/extras/${name}.glb` })) }, { renderer: life.renderer, scene: place.group.parent, camera: life.camera });
  const out = [];
  for (const [name, x, z, turn, clip, at] of spots) {
    const body = await cast.spawn(names.indexOf(name));
    if (/Child/.test(name)) body.outer.scale.setScalar(CHILD);
    const g = new THREE.Group();
    g.add(body.outer), g.position.set(x, 0, z), (g.rotation.y = turn), place.group.parent.add(g);
    // A face at rest is a soft smile (face.mjs), and the motion capture has to be in (it loads after the body).
    body.outer.traverse((o) => { if (o.morphTargetDictionary?.content != null) o.morphTargetInfluences[o.morphTargetDictionary.content] = 1; if (o.isMesh) o.castShadow = true; });
    for (let k = 0; k < 60 && !body.clips[clip]; k++) await new Promise((r) => setTimeout(r, 100));
    const mixer = new THREE.AnimationMixer(body.outer);
    mixer.clipAction(body.clips[clip] ?? body.clips.Idle_Loop).play(), mixer.update(at ?? 0);
    out.push({ name, group: g, body, mixer });
  }
  return out;
}
