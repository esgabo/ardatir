// A figure lying down (docs/DESIGN.md §9.2): asleep (`sleep`, #216), or wounded or dead (`lie`,
// #255). No model has either clip yet, so the diorama lays it down itself: a sleeper tipped back
// and rolled onto its side, one laid out flat on its back; the keyframe at the middle of the body,
// resting on its `y`. Which way the head lies is the heading's business (`headingAt`): away from
// `look` for a sleeper, toward it for one laid out. A model with the clip is left to it.

import * as THREE from 'three';
import type { Track } from '../data/types';
import { actionMix } from '../timeline';

/** Seconds of event time it takes to lie down, or to get up. */
export const LIE_SECONDS = 0.8;
/** A sleeper is on its side, not flat: it reads as sleep from above, not as a body laid out. */
const ROLL = THREE.MathUtils.degToRad(70);
/**
 * How far over what it lies on the long axis of a figure is, as a share of its height: on its
 * side, and on its back (measured on the shipped models, tests/sleep.test.ts).
 */
const RAISED = { side: 0.18, back: 0.14 };

const tip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ROLL);
const SIDE = roll.multiply(tip);
const UP = new THREE.Quaternion();
const down = new THREE.Quaternion();

export interface Lying {
  /** 0 standing, 1 lying. */
  amount: number;
  /** 0 on the side (asleep), 1 on the back (laid out). */
  back: number;
}

/**
 * How far a figure has lain down at t, and onto what: a function of the keyframes and t. `clips`
 * are its model's own; an action it has a clip for is not laid down by the diorama.
 */
export function lyingAt(track: Track, t: number, eventSeconds: number, clips?: ReadonlySet<string>): Lying {
  const { action, previous, w } = actionMix(track, t, eventSeconds, LIE_SECONDS);
  const weight = (a: 'sleep' | 'lie') => (clips?.has(a) ? 0 : action === a ? w : previous === a ? 1 - w : 0);
  const back = weight('lie');
  const amount = weight('sleep') + back;
  return { amount, back: amount > 0 ? back / amount : 0 };
}

/** Lay `body` (feet at its origin, facing +Z, `height` tall) down by `amount`, `back` of the way onto its back. */
export function lieDown(body: THREE.Object3D, amount: number, height: number, back = 0): void {
  down.slerpQuaternions(SIDE, tip, back);
  body.quaternion.slerpQuaternions(UP, down, amount);
  body.position.set(0, amount * THREE.MathUtils.lerp(RAISED.side, RAISED.back, back) * height, amount * height / 2);
}
