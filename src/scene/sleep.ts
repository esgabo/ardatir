// A figure asleep (docs/DESIGN.md §9.2, #216). No model has a `sleep` clip yet, so the diorama lays
// it down itself: tipped back and rolled onto its side, the keyframe at the middle of the body, the
// head away from where the keyframe says to `look`. A model with the clip is left to it.

import * as THREE from 'three';
import type { Track } from '../data/types';
import { actionMix } from '../timeline';

/** Seconds of event time it takes to lie down, or to get up. */
export const LIE_SECONDS = 0.8;
/** Onto the side, not flat on the back: it reads as sleep from above, not as a body laid out. */
const ROLL = THREE.MathUtils.degToRad(70);
/** How far over the ground the long axis of a figure on its side is, as a share of its height. */
const RAISED = 0.18;

const tip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ROLL);
const DOWN = roll.multiply(tip);
const UP = new THREE.Quaternion();

/** How far a figure has lain down at t (0 standing, 1 asleep): a function of the keyframes and t. */
export function lyingAt(track: Track, t: number, eventSeconds: number): number {
  const { action, previous, w } = actionMix(track, t, eventSeconds, LIE_SECONDS);
  return action === 'sleep' ? w : previous === 'sleep' ? 1 - w : 0;
}

/** Lay `body` (feet at its origin, facing +Z, `height` tall) down by `amount`. */
export function lieDown(body: THREE.Object3D, amount: number, height: number): void {
  body.quaternion.slerpQuaternions(UP, DOWN, amount);
  body.position.set(0, amount * RAISED * height, amount * height / 2);
}
