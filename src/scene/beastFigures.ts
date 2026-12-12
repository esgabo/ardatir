// The ponies and horses of a diorama (staging `beasts`, docs/DESIGN.md §9.2): a model each,
// standing or walking where its keyframes say, with a plain stand-in until it has come. Like
// every figure, a pure function of t. A rider is an ordinary figure placed on its back by the
// track the build wrote them (scripts/content/beasts.ts).

import * as THREE from 'three';
import type { Beast, Track } from '../data/types';
import { actionMix, headingAt, onTile, poseHeight, samplePose, strideSeconds } from '../timeline';
import type { Spot } from './contact';
import { clipLayers } from './modelClips';
import type { ModelInstance } from './models';
import { whenSettled } from './ready';

/** How tall a beast stands at scale 1, to the tips of its ears, in tile units. */
export const BEAST_HEIGHT = 0.95;
/** The ground its walk cycle covers in a second of the clip at its own pace, per unit of height. */
const STRIDE = 0.9;

export interface Beasts {
  group: THREE.Group;
  /** One for each model file, resolved once it has come or failed: for the stage's `ready`. */
  loads: Map<string, Promise<void>>;
  /** Pose every beast at t; adds the dark under each, and where they are, to the stage's lists. */
  update(t: number, eventSeconds: number, ground: (x: number, z: number) => number, spots: Spot[], atGround: THREE.Vector3[]): void;
  dispose(): void;
}

/** A brown block of the right size, for the pony that hasn't come (or never will). */
function standIn(height: number): THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial> {
  const block = new THREE.Mesh(
    new THREE.BoxGeometry(height * 0.3, height * 0.35, height * 0.75),
    new THREE.MeshStandardMaterial({ color: '#8a6a48', roughness: 0.9, flatShading: true }),
  );
  block.name = 'placeholder';
  block.position.y = height * 0.42;
  block.castShadow = true;
  return block;
}

export function createBeasts(beasts: readonly Beast[], base: string): Beasts {
  const group = new THREE.Group();
  group.name = 'beasts';
  const loader = import('./models');
  const loads = new Map<string, Promise<void>>();
  let disposed = false;
  const made = beasts.map((beast) => {
    const track: Track = { characterId: beast.id, keyframes: beast.keyframes };
    const height = BEAST_HEIGHT * (beast.scale ?? 1);
    const object = new THREE.Group();
    object.name = `beast-${beast.id}`;
    const placeholder = standIn(height);
    object.add(placeholder);
    group.add(object);
    const one: { track: Track; height: number; object: THREE.Group; model?: ModelInstance } = { track, height, object };
    const loaded = loader.then((M) => M.loadModel(base + beast.model).then((model) => {
      if (disposed) return;
      one.model = M.instantiate(model, height);
      object.remove(placeholder);
      placeholder.geometry.dispose();
      placeholder.material.dispose();
      object.add(one.model.object);
    })).catch((e) => { console.warn(`model for beast ${beast.id} (${beast.model}) did not load; keeping the stand-in`, e); });
    const before = loads.get(beast.model);
    loads.set(beast.model, whenSettled(before ? [before, loaded] : [loaded]));
    return one;
  });
  return {
    group,
    loads,
    update(t, eventSeconds, ground, spots, atGround) {
      for (const { track, height, object, model } of made) {
        const pose = samplePose(track, t);
        object.visible = onTile(pose);
        if (!object.visible) continue;
        // On the ground: the ground and what it stands on. In the air (an eagle, #290): a straight line, as a flier's.
        const y = poseHeight(pose, ground);
        object.position.set(pose.x, y, pose.z);
        object.rotation.y = headingAt(track, t, eventSeconds);
        model?.play(clipLayers(actionMix(track, t, eventSeconds), eventSeconds, t, strideSeconds(track, t, eventSeconds, () => STRIDE * height)));
        if (!pose.aloft) {
          atGround.push(object.position);
          spots.push({ x: pose.x, y, z: pose.z, radius: height * 0.4 });
        } else {
          // A flier's dark stays on the ground and shrinks to nothing a body's height up (dioramaStage.ts).
          const below = ground(pose.x, pose.z);
          const near = 1 - Math.max(0, y - below) / height;
          if (near > 0) spots.push({ x: pose.x, y: below, z: pose.z, radius: height * 0.4 * near });
        }
      }
    },
    dispose() {
      disposed = true;
      for (const { model } of made) {
        if (!model) continue;
        // The geometry is the loader's cache's: out of the scene before the scene is freed.
        model.dispose();
        model.object.removeFromParent();
      }
    },
  };
}
