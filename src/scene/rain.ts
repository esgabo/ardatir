// The rain of a storm (scene/storm.ts): thin slanted streaks falling onto the ground, one instanced
// mesh and so one draw call, loaded only by an event with a storm (dioramaStage.ts). The fall is idle
// motion, on `ambient`; how hard it rains is the staging's, from t.

import * as THREE from 'three';
import type { Storm } from '../data/types';
import { rainDrops } from './storm';

/** How fast a streak falls, and how much the wind leans it. */
const SPEED = 6;
const LEAN = 0.18;
/** A streak's length and width, in tile units: wide enough to be seen on a phone. */
const LENGTH = 0.32;
const WIDTH = 0.018;
/** How see-through the rain is at its hardest, and how much a strike adds. */
const OPACITY = 0.4;
const GLINT = 0.2;
/** Rain for a visitor who has asked for less motion falls at this share of its speed. */
const CALM_SPEED = 0.5;

export function createRain(storm: Storm, count: number, ground: (x: number, z: number) => number) {
  const drops = rainDrops(storm, count);
  const floors = drops.map((d) => ground(d.x, d.z));
  // The way it falls, and across it, facing the diorama's camera on the (1, 1, 1) diagonal.
  const fall = new THREE.Vector3(LEAN, -1, 0).normalize();
  const across = new THREE.Vector3().crossVectors(fall, new THREE.Vector3(-1, -1, -1)).setLength(WIDTH / 2);
  const geometry = new THREE.BufferGeometry();
  const top = fall.clone().multiplyScalar(-LENGTH);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -across.x, -across.y, -across.z, across.x, across.y, across.z,
    top.x + across.x, top.y + across.y, top.z + across.z, top.x - across.x, top.y - across.y, top.z - across.z,
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  // Unlit, so it is seen at night; it writes no depth, so it hides nothing behind it.
  const material = new THREE.MeshBasicMaterial({ color: '#b4c4e4', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const object = new THREE.InstancedMesh(geometry, material, drops.length);
  object.name = 'rain';
  object.frustumCulled = false;
  object.raycast = () => {};
  const at = new THREE.Matrix4();
  return {
    object,
    /** `amount`: how hard it rains; `lightning`: how lit a strike has the sky; `calm`: reduced motion. */
    update(amount: number, ambient: number, lightning: number, calm = false) {
      object.visible = amount > 0.005;
      if (!object.visible) return;
      material.opacity = amount * (OPACITY + GLINT * lightning);
      const fallen = ambient * (calm ? CALM_SPEED : 1) * SPEED;
      drops.forEach((d, i) => {
        const up = d.top * (1 - ((fallen / d.top + d.phase) % 1));
        // still upwind of where it will land, by as much as it has yet to fall
        object.setMatrixAt(i, at.makeTranslation(d.x - LEAN * up, floors[i] + up, d.z));
      });
      object.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      object.dispose();
    },
  };
}
