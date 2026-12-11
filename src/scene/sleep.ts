// A figure lying down (docs/DESIGN.md §9.2): asleep (`sleep`, #216), or wounded or dead (`lie`,
// #255). A model with the clip is posed by it (the dwarf, wizard and hobbit rigs, #257, and
// Beorn, #260); one
// without, the diorama lays down itself: a sleeper tipped back and rolled onto its side, one laid
// out flat on its back; the keyframe at the middle of the body, resting on its `y`. Which way the
// head lies is settled with the heading (`facingAt`): away from `look` for a sleeper, toward it
// for one laid out, who falls forward and rolls over if already facing that way.

import * as THREE from 'three';
import type { Track } from '../data/types';
import { actionMix, facingAt, type ActionMix } from '../timeline';
import { lowestPoint } from './lowest';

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

const LOW: ReadonlySet<string> = new Set(['sleep', 'lie']);

/**
 * The action mix a model plays at t (`clipLayers`): getting down or up takes `LIE_SECONDS`, the
 * time the diorama takes over it, so a clip and the turn of a fall forward keep step.
 */
export function lyingMix(track: Track, t: number, eventSeconds: number): ActionMix {
  const slow = actionMix(track, t, eventSeconds, LIE_SECONDS);
  return LOW.has(slow.action) || (slow.previous && LOW.has(slow.previous)) ? slow : actionMix(track, t, eventSeconds);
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
  // What its own clips have it down by; a sleeper's too, for one that fell forward and then slept.
  const clip = (['sleep', 'lie'] as const).reduce((sum, a) => sum + (clips?.has(a) ? weight(a) : 0), 0);
  const ahead = (amount > 0 || clip > 0) && facingAt(track, t, eventSeconds).ahead;
  return { amount, back: amount > 0 ? back / amount : 0, ahead, clip };
}

/** A model's hips: the root its clips move, and where it is when standing, in the model's frame. */
export interface Hips {
  bone: THREE.Object3D;
  rest: THREE.Vector3;
}

const now = new THREE.Vector3(), lain = new THREE.Vector3(), path = new THREE.Vector3();

/**
 * Move `body`, already turned as it will be, into or out of a clip of its own. Left to itself the
 * clip blends the hips along the straight line from standing to lying, which puts the legs
 * through the floor halfway; so the hips go round the feet as a falling body's do, head behind or
 * (`ahead`) in front, and the height is taken from the figure itself: some part of it is always on
 * what it lies on. Both are nothing at either end, so both poses are shown as they are.
 */
function fall(body: THREE.Object3D, { bone, rest }: Hips, a: number, ahead: boolean): void {
  bone.updateWorldMatrix(true, false);
  body.worldToLocal(bone.getWorldPosition(now));
  // Where the clip has them lying: they are a share `a` of the way there.
  lain.copy(now).sub(rest).divideScalar(a).add(rest);
  const sin = Math.sin(a * Math.PI / 2), way = ahead ? 1 : -1;
  const end = ahead ? -1 : 1; // turned round by the end of a fall forward
  path.set(
    THREE.MathUtils.lerp(rest.x, end * lain.x, a),
    0,
    way * rest.y * sin + a * (end * lain.z - way * rest.y),
  );
  now.applyQuaternion(body.quaternion);
  body.position.x = path.x - now.x;
  body.position.z = path.z - now.z;
  const low = lowestPoint(body);
  // All of the way but the very ends, where it fades so both poses are left exactly as authored.
  if (low !== undefined) body.position.y -= low * Math.min(1, 10 * a * (1 - a));
}

/** Lay `body` (feet at its origin, facing +Z, `height` tall) down as `lying` says. */
export function lieDown(body: THREE.Object3D, { amount, back, ahead, clip = 0 }: Lying, height: number): void {
  const raised = amount * THREE.MathUtils.lerp(RAISED.side, RAISED.back, back) * height;
  // On the way into or out of a clip of the model's own.
  const hips = !amount && clip > 0 && clip < 1 ? (body.userData.hips as Hips | undefined) : undefined;
  if (!ahead) {
    down.slerpQuaternions(SIDE, tip, back);
    body.quaternion.slerpQuaternions(UP, down, amount);
    body.position.set(0, raised, amount * height / 2);
    if (hips) fall(body, hips, clip, false);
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
  if (hips) fall(body, hips, clip, true);
}
