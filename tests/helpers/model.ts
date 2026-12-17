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

export interface Vertex {
  p: THREE.Vector3;
  bone: string;
  w: number;
  /** As the site draws it: the baked corner colour in its material's, linear. */
  color: THREE.Color;
  metalness: number;
}

/** Every skinned vertex, where it is now, with the bone that carries most of it. */
export function vertices(scene: THREE.Object3D): Vertex[] {
  const out: Vertex[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    mesh.skeleton.update();
    const index = mesh.geometry.getAttribute('skinIndex'), weight = mesh.geometry.getAttribute('skinWeight');
    const material = mesh.material as THREE.MeshStandardMaterial;
    const baked = material.vertexColors ? mesh.geometry.getAttribute('color') : undefined;
    for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) {
      let best = 0;
      for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, best)) best = k;
      const p = mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
      const color = material.color.clone();
      if (baked) color.multiply(new THREE.Color().fromBufferAttribute(baked as THREE.BufferAttribute, i));
      out.push({ p, bone: mesh.skeleton.bones[index.getComponent(i, best)].name, w: weight.getComponent(i, best), color,
        metalness: material.metalness });
    }
  });
  return out;
}

/**
 * `model` posed by `clip` at `f` of its length, or at rest with none: each vertex in fractions of
 * its rest height, from the ground, facing +z. `of` boxes the parts whose bone name matches.
 */
export function posedBy(model: Model, clip?: string, f = 0) {
  const mixer = new THREE.AnimationMixer(model.scene);
  mixer.stopAllAction();
  if (clip) {
    const c = model.clips.find((x) => x.name === clip);
    if (!c) throw new Error(`no "${clip}" clip`);
    mixer.clipAction(c).play();
    mixer.setTime(c.duration * f);
  }
  const height = model.box.max.y - model.box.min.y;
  const all = vertices(model.scene).map((v) => ({ ...v, p: v.p.clone().setY(v.p.y - model.box.min.y).divideScalar(height) }));
  // the bones' own turns, read before the mixer lets go of them
  const turns = new Map<string, THREE.Quaternion>();
  model.scene.traverse((o) => { if ((o as THREE.Bone).isBone) turns.set(o.name, o.quaternion.clone()); });
  mixer.stopAllAction();
  const of = (bones: RegExp) => new THREE.Box3().setFromPoints(all.filter((v) => bones.test(v.bone)).map((v) => v.p));
  return { all, of, turns };
}

/** The model's faces as index triples into `posedBy(model).all`, the same for every pose. */
export function faces(model: Model): [number, number, number][] {
  const out: [number, number, number][] = [];
  let offset = 0;
  model.scene.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const index = mesh.geometry.index!;
    for (let i = 0; i < index.count; i += 3) out.push([offset + index.getX(i), offset + index.getX(i + 1), offset + index.getX(i + 2)]);
    offset += mesh.geometry.getAttribute('position').count;
  });
  return out;
}
