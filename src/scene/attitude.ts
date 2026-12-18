// How a figure in the air is turned: its heading, then the staging's `pitch` and `bank` (#299),
// about the middle of its height, so a dragon rolling over does not swing round its own feet.
// The stage and the tests both place a figure with this, so they cannot disagree.

import * as THREE from 'three';

const RAD = Math.PI / 180;
const middle = new THREE.Vector3(), turned = new THREE.Vector3();

/** Turns `figure`, standing at its position and `height` tall, to `heading` and its attitude in degrees. */
export function turnTo(figure: THREE.Object3D, heading: number, { bank, pitch }: { bank: number; pitch: number }, height: number): void {
  // +z is ahead and +x its left: a positive turn about x would drop the nose, about z raises the left.
  figure.rotation.set(-pitch * RAD, heading, bank * RAD, 'YXZ');
  if (!bank && !pitch) return;
  middle.set(0, height / 2, 0);
  figure.position.add(middle).sub(turned.copy(middle).applyEuler(figure.rotation));
}
