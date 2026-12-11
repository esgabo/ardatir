// A figure lying down (docs/DESIGN.md §9.2): asleep (`sleep`, #216), or wounded or dead (`lie`,
// #255). No model has either clip yet, so the diorama lays it down itself: a sleeper tipped back
// and rolled onto its side, one laid out flat on its back; the keyframe at the middle of the body,
// resting on its `y`. Which way the head lies is settled with the heading (`facingAt`): away from
// `look` for a sleeper, toward it for one laid out, who falls forward and rolls over if already
// facing that way. A model with the clip is posed by it.

import * as THREE from 'three';
import type { Track } from '../data/types';
import { actionMix, facingAt } from '../timeline';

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
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const down = new THREE.Quaternion();
const part = new THREE.Quaternion();

export interface Lying {
  /** How far the diorama has laid the figure down: 0 standing, 1 lying. */
  amount: number;
  /** 0 on the side (asleep), 1 on the back (laid out). */
  back: number;
  /** Fell forward: the head is the way the figure faces, not behind it. */
  ahead?: boolean;
  /** How far the model's own `lie` clip has it down. */
  clip?: number;
}

/**
 * How far a figure has lain down at t, and onto what: a function of the keyframes and t. `clips`
 * are its model's own; an action it has a clip for is not laid down by the diorama.
 */
export function lyingAt(track: Track, t: number, eventSeconds: number, clips?: ReadonlySet<string>): Lying {
  const { action, previous, w } = actionMix(track, t, eventSeconds, LIE_SECONDS);
  const weight = (a: 'sleep' | 'lie') => (action === a ? w : previous === a ? 1 - w : 0);
  const mine = (a: 'sleep' | 'lie') => (clips?.has(a) ? 0 : weight(a));
  const back = mine('lie');
  const amount = mine('sleep') + back;
  const clip = clips?.has('lie') ? weight('lie') : 0;
  const ahead = (amount > 0 || clip > 0) && facingAt(track, t, eventSeconds).ahead;
  return { amount, back: amount > 0 ? back / amount : 0, ahead, clip };
}

/** Lay `body` (feet at its origin, facing +Z, `height` tall) down as `lying` says. */
export function lieDown(body: THREE.Object3D, { amount, back, ahead, clip = 0 }: Lying, height: number): void {
  const raised = amount * THREE.MathUtils.lerp(RAISED.side, RAISED.back, back) * height;
  if (!ahead) {
    down.slerpQuaternions(SIDE, tip, back);
    body.quaternion.slerpQuaternions(UP, down, amount);
    body.position.set(0, raised, amount * height / 2);
    return;
  }
  // Forward onto the face, rolling over about its own length on the way: it ends on its back (or
  // side), head ahead, without ever turning round on its feet.
  const a = amount || clip;
  body.quaternion.setFromAxisAngle(X, a * Math.PI / 2).multiply(part.setFromAxisAngle(Y, a * Math.PI));
  if (amount) body.quaternion.premultiply(part.setFromAxisAngle(Z, -ROLL * (1 - back) * amount));
  // A clip tips the figure back by itself, head behind: this undoes that into a fall forward.
  else body.quaternion.multiply(part.setFromAxisAngle(X, a * Math.PI / 2));
  body.position.set(0, raised, -amount * height / 2);
}
