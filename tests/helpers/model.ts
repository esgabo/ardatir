// The character models the site loads, read as the tests need them: posed by a clip, vertex by
// vertex, with the bone that carries each.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { parseModel, type Model } from '../../src/scene/models.ts';

export const loadCharacter = (id: string, file = id): Promise<Model> => {
  const b = fs.readFileSync(path.join(import.meta.dirname, `../../assets/characters/${id}/${file}.glb`));
  return parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
};

/** Every skinned vertex, where it is now, with the bone that carries most of it. */
export function vertices(scene: THREE.Object3D): { p: THREE.Vector3; bone: string; w: number }[] {
  const out: { p: THREE.Vector3; bone: string; w: number }[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    mesh.skeleton.update();
    const index = mesh.geometry.getAttribute('skinIndex'), weight = mesh.geometry.getAttribute('skinWeight');
    for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) {
      let best = 0;
      for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, best)) best = k;
      const p = mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
      out.push({ p, bone: mesh.skeleton.bones[index.getComponent(i, best)].name, w: weight.getComponent(i, best) });
    }
  });
  return out;
}
