// glTF character models for the diorama (docs/MODELS.md). Loaded with a dynamic import() from
// dioramaStage.ts only when an event has a model, so GLTFLoader and the meshopt decoder are
// their own chunk and never part of the first download.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { bakeColours } from './bake';
import { clipFor, layerTime, type ClipLayer, type ClipName } from './modelClips';

/** A loaded model, shared by every figure that uses it. */
export interface Model {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
  /** Bounds in the rest pose, for scaling to a character's height. */
  box: THREE.Box3;
}

let loader: GLTFLoader | undefined;
function gltfLoader(): GLTFLoader {
  return (loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder));
}

function toModel(gltf: { scene: THREE.Object3D; animations: THREE.AnimationClip[] }): Model {
  bakeColours(gltf.scene); // its flat colours in one draw call a finish (bake.ts)
  gltf.scene.updateMatrixWorld(true);
  return { scene: gltf.scene, clips: gltf.animations, box: new THREE.Box3().setFromObject(gltf.scene) };
}

/** Parse a .glb already in memory (tests, and anything that fetched it itself). */
export async function parseModel(data: ArrayBuffer): Promise<Model> {
  return toModel(await gltfLoader().parseAsync(data, ''));
}

const scenes = new Map<string, Promise<THREE.Object3D>>();

/** A .glb's scene as packed, once per URL: nothing merged, for a reader of its own (crowd.ts). */
export function loadScene(url: string): Promise<THREE.Object3D> {
  let p = scenes.get(url);
  if (!p) {
    p = gltfLoader().loadAsync(url).then((gltf) => gltf.scene);
    p.catch(() => scenes.delete(url));
    scenes.set(url, p);
  }
  return p;
}

const cache = new Map<string, Promise<Model>>();

/** Load a model once per URL; every later call shares the same promise. */
export function loadModel(url: string): Promise<Model> {
  let p = cache.get(url);
  if (!p) {
    p = gltfLoader().loadAsync(url).then(toModel);
    p.catch(() => cache.delete(url)); // a failed load may be retried next time the event opens
    cache.set(url, p);
  }
  return p;
}

/** One figure's copy of a model, scaled to its height, posed from t. */
export interface ModelInstance {
  /** Feet on the origin, facing +Z, `height` tall. */
  object: THREE.Object3D;
  /** The names of the clips it has. */
  clips: ReadonlySet<string>;
  /**
   * Pose the model for `action` at event time t: the clip it plays (see `clipFor`) at the frame
   * `clipTime` gives. Returns the clip used, or undefined when the model has no clip for it.
   */
  pose(action: ClipName, t: number, eventSeconds: number): ClipName | undefined;
  /**
   * Blend clips by weight (`clipLayers`: a cross-fade after an action changes, gait cycles
   * paced by the ground covered). Layers whose actions fall back to the same clip add up.
   * Returns the clip with the most weight, or undefined when the model has none of them.
   */
  play(layers: readonly ClipLayer[]): ClipName | undefined;
  /** Free this copy's skeletons and stop its mixer (geometry and materials stay shared with the cache). */
  dispose(): void;
}

/**
 * The riding clips of a rig (`ride`, a file of bones and clips and no mesh: src/data/ride.ts) as
 * they are played on one of its models. Riders differ: a dwarf has an instrument or a branch on
 * bones of their own, and is broader than the rig the file was made on. So each clip takes from
 * the file the turns of the bones both have, where the hips are and any bone it draws at another
 * size (a cloak gathered short over the pony: a bone the packing left without a track is one the
 * file holds at rest), and holds every other bone as the model's own
 * `sit` has it. Without a `sit`, or for a bone the model lacks, nothing is added, and the figure
 * falls back to what it has.
 */
export function rideClips(model: Model, ride: Model): THREE.AnimationClip[] {
  const sit = model.clips.find((c) => c.name === 'sit');
  if (!sit) return [];
  // the rig's bones the model has too (the file's armature itself is named for the file)
  const shared: THREE.Object3D[] = [];
  ride.scene.traverse((o) => { if (o !== ride.scene && model.scene.getObjectByName(o.name)) shared.push(o); });
  return ride.clips.map((clip) => {
    const tracks = clip.tracks.filter((t) => {
      const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(t.name);
      return (propertyName === 'quaternion' || propertyName === 'scale' || (propertyName === 'position' && nodeName === 'hips')) && !!model.scene.getObjectByName(nodeName);
    });
    const keyed = new Set(tracks.map((t) => t.name));
    for (const bone of shared) {
      const name = `${bone.name}.quaternion`;
      if (!keyed.has(name)) tracks.push(new THREE.QuaternionKeyframeTrack(name, [0], bone.quaternion.toArray()));
    }
    const moved = new Set(tracks.map((t) => t.name));
    const still = sit.tracks.filter((t) => !moved.has(t.name)).map((t) => {
      const held = t.clone();
      const size = t.getValueSize();
      held.times = held.times.slice(0, 1);
      held.values = held.values.slice(0, size);
      return held;
    });
    return new THREE.AnimationClip(clip.name, clip.duration, [...tracks, ...still]);
  });
}

/** A figure's own copy (skeletons cloned too), scaled so it stands `height` tall. */
export function instantiate(model: Model, height: number): ModelInstance {
  const inner = clone(model.scene);
  const h = model.box.max.y - model.box.min.y;
  const k = h > 0 ? height / h : 1;
  inner.scale.multiplyScalar(k);
  inner.position.y -= model.box.min.y * k;
  // A flame shines by itself (`glow-fire*`, a dragon's breath): it throws no shadow. Nor is it
  // culled: three.js keeps the sphere of the pose a skinned mesh is first drawn in, when a flame
  // is still scaled to nothing, and a shot without that one point lost the burst.
  inner.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const flame = [mesh.material].flat().every((m) => m.name.startsWith('glow-fire'));
    mesh.castShadow = !flame;
    if (flame) mesh.frustumCulled = false;
  });
  const object = new THREE.Group();
  object.name = 'model';
  object.add(inner);
  // Where its hips are standing at rest: what a fall into a clip of its own pivots by (sleep.ts).
  const hips = inner.getObjectByName('hips');
  if (hips) {
    object.updateMatrixWorld(true);
    object.userData.hips = { bone: hips, rest: hips.getWorldPosition(new THREE.Vector3()) };
  }

  const mixer = new THREE.AnimationMixer(inner);
  const actions = new Map<string, THREE.AnimationAction>();
  for (const clip of model.clips) {
    const a = mixer.clipAction(clip);
    a.setEffectiveWeight(0).play();
    actions.set(clip.name, a);
  }
  const names = new Set(actions.keys());

  return {
    object,
    clips: names,
    pose(action, t, eventSeconds) {
      return this.play([{ action, seconds: t * eventSeconds, w: 1 }]);
    },
    play(layers) {
      // Each clip's weight and time come from the layers alone (the heaviest layer that uses a
      // clip sets its time): the mixer never runs free, it is only applied with a zero step.
      const weight = new Map<string, number>(), time = new Map<string, Pick<ClipLayer, 'seconds' | 'through'>>();
      for (const l of layers) {
        const name = clipFor(l.action, names);
        if (!name || !(l.w > 0)) continue;
        weight.set(name, (weight.get(name) ?? 0) + l.w);
        // Without a lying clip the idle stands in, held on one frame: no idler shifting its weight.
        const held = (l.action === 'sleep' || l.action === 'lie') && name !== l.action;
        if (!time.has(name)) time.set(name, held ? { seconds: 0 } : l);
      }
      let top: ClipName | undefined, best = 0;
      for (const [n, a] of actions) {
        const w = weight.get(n) ?? 0;
        a.setEffectiveWeight(w);
        a.time = w > 0 ? layerTime(time.get(n)!, a.getClip().duration) : 0;
        if (w > best) { best = w; top = n as ClipName; }
      }
      // With no clip for any layer, every weight is 0: the model rests in its bind pose.
      mixer.update(0);
      return top;
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(inner);
      inner.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.dispose(); });
    },
  };
}
