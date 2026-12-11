// How wide a walking figure is, measured on the model the site loads: a figure clears something
// only if its middle passes it by more than half that width (docs/ART.md, item 2; #309).

import * as THREE from 'three';
import { FIGURE_HEIGHT } from '../../src/scene/figure.ts';
import { loadCharacter, vertices } from './model.ts';

/**
 * Half the width of `id`'s widest stride below `below` tile units: how far it reaches to either
 * side of its middle, through the whole of its walk and run.
 */
export async function halfWidth(id: string, scale: number, below: number): Promise<number> {
  const model = await loadCharacter(id);
  const size = (FIGURE_HEIGHT * scale) / (model.box.max.y - model.box.min.y);
  const gaits = model.clips.filter((c) => c.name === 'walk' || c.name === 'run');
  if (!gaits.length) throw new Error(`${id} has no walk or run to measure`);
  let half = 0;
  for (const clip of gaits) {
    const mixer = new THREE.AnimationMixer(model.scene);
    mixer.stopAllAction();
    mixer.clipAction(clip).play();
    for (let i = 0; i < 8; i++) {
      mixer.setTime((clip.duration * i) / 8);
      for (const v of vertices(model.scene)) {
        if ((v.p.y - model.box.min.y) * size < below && !v.bone.startsWith('instrument')) half = Math.max(half, Math.abs(v.p.x) * size);
      }
    }
    mixer.stopAllAction();
  }
  return half;
}
