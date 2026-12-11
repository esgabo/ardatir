// A figure asleep (#216): no model has a `sleep` clip yet, so the diorama lays it down itself,
// on its side, with the keyframe at the middle of the body. Measured on the dwarves the site loads.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { clipFor, clipLayers, lowered } from '../src/scene/modelClips.ts';
import { instantiate, parseModel } from '../src/scene/models.ts';
import { lieDown, lyingAt } from '../src/scene/sleep.ts';
import { footsteps } from '../src/sound/cues.ts';
import { crowding, headingAt, poseHeight, samplePose } from '../src/timeline.ts';
import type { Track } from '../src/data/types.ts';

const model = async (id: string) => {
  const b = fs.readFileSync(path.join(import.meta.dirname, `../assets/characters/${id}/${id}.glb`));
  return parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
};

/** Every corner of the figure where its skeleton has put it. */
function corners(object: THREE.Object3D): THREE.Box3 {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3(), v = new THREE.Vector3();
  object.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    const position = mesh.geometry.getAttribute('position');
    // The instruments are scaled to nothing, but inside the body, so they widen nothing.
    for (let i = 0; i < position.count; i++) box.expandByPoint(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld));
  });
  return box;
}

const track: Track = { characterId: 'a', keyframes: [
  { t: 0, x: 0, z: 0, action: 'idle' },
  { t: 0.5, x: 0, z: 0, action: 'sleep' },
  { t: 0.8, x: 0, z: 0, action: 'idle' },
] };

describe('lying down', () => {
  it('is nothing awake, everything asleep, and eased between', () => {
    expect(lyingAt(track, 0.3, 60).amount).toBe(0);
    expect(lyingAt(track, 0.65, 60)).toMatchObject({ amount: 1, back: 0 });
    expect(lyingAt(track, 0.9, 60).amount).toBe(0);
    const going = lyingAt(track, 0.5 + 0.4 / 60, 60).amount, rising = lyingAt(track, 0.8 + 0.4 / 60, 60).amount;
    expect(going).toBeGreaterThan(0);
    expect(going).toBeLessThan(1);
    expect(rising).toBeCloseTo(1 - going, 5);
  });

  it('a sleeper holds still, and is not also crouched', () => {
    expect(clipFor('sleep', new Set(['idle', 'walk']))).toBe('idle');
    expect(clipLayers({ action: 'sleep', w: 1 }, 60, 0.7, 3)).toEqual([{ action: 'sleep', seconds: 0, w: 1 }]);
    expect(lowered('sleep', new Set(['idle']))).toBe(false);
  });

  it.each(['thorin', 'bombur', 'ori'])('%s lies on the ground, middle on the spot, head behind', async (id) => {
    const height = 1.07;
    const inst = instantiate(await model(id), height);
    inst.pose('sleep', 0, 60);
    const standing = corners(inst.object);
    lieDown(inst.object, { amount: 1, back: 0 }, height);
    const lying = corners(inst.object);
    expect(lying.min.y).toBeGreaterThan(-0.07);
    expect(lying.min.y).toBeLessThan(0.07);
    expect(lying.max.y, 'low enough to be lying').toBeLessThan(0.55 * height);
    expect(lying.max.z - lying.min.z, 'as long as it was tall').toBeCloseTo(standing.max.y - standing.min.y, 0);
    expect(Math.abs(lying.max.z + lying.min.z) / 2, 'middle on the spot').toBeLessThan(0.15);
    lieDown(inst.object, { amount: 0, back: 0 }, height);
    expect(corners(inst.object).max.y).toBeCloseTo(standing.max.y, 5);
  });
});

describe('sleepers take the room they lie on', () => {
  const asleep = (id: string, x: number, z: number): Track => ({ characterId: id, keyframes: [
    { t: 0, x, z, action: 'sleep', look: { x, z: z + 1 } },
    { t: 1, x, z, action: 'sleep' },
  ] });
  const standing = (id: string, x: number, z: number): Track => ({ characterId: id, keyframes: [
    { t: 0, x, z, action: 'idle' }, { t: 1, x, z, action: 'idle' },
  ] });

  it('end to end, closer than their length, is one on the other', () => {
    expect(crowding([asleep('a', 0, 0), asleep('b', 0, 0.6)])).toHaveLength(1);
    expect(crowding([asleep('a', 0, 0), asleep('b', 0, 1)])).toEqual([]);
  });
  it('side by side they may lie closer than two can stand', () => {
    expect(crowding([asleep('a', 0, 0), asleep('b', 0.3, 0)])).toEqual([]);
  });
  it('nobody stands on a sleeper\'s head', () => {
    expect(crowding([asleep('a', 0, 0), standing('b', 0, -0.5)])).toHaveLength(1);
  });
});

// `lie` (#255): the wounded and the dead. On the back, the head toward `look`, resting on `y`.
describe('laid out', () => {
  const laid = (keys: Track['keyframes']): Track => ({ characterId: 'thorin', keyframes: keys });
  const bier = laid([
    { t: 0, x: 1, z: 2, y: 0.4, action: 'lie', look: { x: 3, z: 2 } }, // head to the east
    { t: 1, x: 1, z: 2, y: 0.4, action: 'lie' },
  ]);

  it('is on the back, still, with no crouch', () => {
    expect(lyingAt(bier, 0.5, 60)).toMatchObject({ amount: 1, back: 1 });
    expect(clipFor('lie', new Set(['idle', 'walk']))).toBe('idle');
    expect(clipLayers({ action: 'lie', w: 1 }, 60, 0.7, 3)).toEqual([{ action: 'lie', seconds: 0, w: 1 }]);
    expect(lowered('lie', new Set(['idle']))).toBe(false);
  });

  it('a model with the clip is left to it, for that action only', () => {
    expect(lyingAt(bier, 0.5, 60, new Set(['lie'])).amount).toBe(0);
    expect(lyingAt(bier, 0.5, 60, new Set(['sleep'])).amount).toBe(1);
    expect(lyingAt(track, 0.65, 60, new Set(['sleep'])).amount).toBe(0);
  });

  it('turns from the side to the back without getting up', () => {
    const dies = laid([{ t: 0, x: 0, z: 0, action: 'sleep' }, { t: 0.5, x: 0, z: 0, action: 'lie' }]);
    const mid = lyingAt(dies, 0.5 + 0.4 / 60, 60);
    expect(mid.amount).toBeCloseTo(1, 5);
    expect(mid.back).toBeGreaterThan(0);
    expect(mid.back).toBeLessThan(1);
  });

  it.each(['thorin', 'bilbo', 'gandalf'])('%s lies on its back at y, middle on the spot, head toward look', async (id) => {
    const height = 1.07;
    const inst = instantiate(await model(id), height);
    inst.pose('lie', 0, 60);
    const standing = corners(inst.object);
    // As the diorama has it: the figure placed at its keyframe and turned, the body laid down in it.
    const fig = new THREE.Group();
    fig.add(inst.object);
    const pose = samplePose(bier, 0.5);
    fig.position.set(pose.x, pose.y, pose.z);
    fig.rotation.y = headingAt(bier, 0.5, 60);
    lieDown(inst.object, lyingAt(bier, 0.5, 60), height);
    const lying = corners(fig);
    expect(lying.min.y, 'resting on y').toBeGreaterThan(pose.y - 0.06);
    expect(lying.min.y, 'resting on y').toBeLessThan(pose.y + 0.06);
    const turn = inst.object.getWorldQuaternion(new THREE.Quaternion());
    const face = new THREE.Vector3(0, 0, 1).applyQuaternion(turn);
    const head = new THREE.Vector3(0, 1, 0).applyQuaternion(turn);
    expect(face.y, 'face up').toBeCloseTo(1, 5);
    expect(head.x, 'head toward look').toBeCloseTo(1, 5);
    expect(lying.max.x - lying.min.x, 'as long as it was tall').toBeCloseTo(standing.max.y - standing.min.y, 0);
    expect((lying.max.x + lying.min.x) / 2, 'middle on the spot').toBeGreaterThan(pose.x - 0.15);
    expect((lying.max.x + lying.min.x) / 2, 'middle on the spot').toBeLessThan(pose.x + 0.15);
  });

  it('takes the strip of floor it covers', () => {
    const dead = (id: string, x: number, z: number): Track => ({ characterId: id, keyframes: [
      { t: 0, x, z, action: 'lie', look: { x, z: z + 1 } }, { t: 1, x, z, action: 'lie' },
    ] });
    const mourner: Track = { characterId: 'b', keyframes: [{ t: 0, x: 0, z: 0.5, action: 'idle' }, { t: 1, x: 0, z: 0.5 }] };
    expect(crowding([dead('a', 0, 0), mourner])).toHaveLength(1);
    expect(crowding([dead('a', 0, 0), dead('b', 0, 0.6)])).toHaveLength(1);
    expect(crowding([dead('a', 0, 0), dead('b', 0.3, 0)])).toEqual([]);
    expect(crowding([dead('a', 0, 0), dead('b', 0, 1)])).toEqual([]);
  });
});

const S = 60;
const laidOut = (...keyframes: Track['keyframes']): Track => ({ characterId: 'thorin', keyframes });
const east = { x: 20, z: 0 };

/** The way the head and the face point in the world at t, as the diorama composes them. */
function pointing(k: Track, t: number, clips?: ReadonlySet<string>) {
  const fig = new THREE.Group(), body = new THREE.Group();
  fig.add(body);
  fig.rotation.y = headingAt(k, t, S);
  const lying = lyingAt(k, t, S, clips);
  lieDown(body, lying, 1);
  fig.updateMatrixWorld(true);
  const turn = body.getWorldQuaternion(new THREE.Quaternion());
  const axis = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(turn);
  return { head: axis(0, 1, 0), face: axis(0, 0, 1), turn, lying };
}

// A body borne to its tomb (#255): a move between two `lie` keyframes.
describe('carried', () => {
  const borne = laidOut(
    { t: 0, x: 0, z: 0, y: 0.4, action: 'lie', look: { x: 0, z: 5 } },
    { t: 0.5, x: 0, z: 0, y: 0.4, action: 'lie' },
    { t: 1, x: 3, z: 0, y: 0.6, action: 'lie' },
  );

  it('stays lying all the way, and does not walk', () => {
    for (const t of [0.5, 0.6, 0.75, 0.9, 1]) {
      expect(samplePose(borne, t).action).toBe('lie');
      expect(lyingAt(borne, t, S)).toMatchObject({ amount: 1, back: 1 });
    }
    expect(samplePose(borne, 0.75)).toMatchObject({ moving: true, aloft: true });
    expect(footsteps([{ track: borne, height: 0.82 }], 0.6, 0.61, S, () => 0.5)).toEqual([]);
  });

  it('goes in a straight line, held the way it lay', () => {
    expect(poseHeight(samplePose(borne, 0.75), () => 0)).toBeCloseTo(0.5, 5);
    expect(headingAt(borne, 0.9, S)).toBeCloseTo(headingAt(borne, 0.4, S), 5);
  });

  it('may be raised or lowered where it is', () => {
    const lowered = laidOut({ t: 0, x: 0, z: 0, y: 0.8, action: 'lie' }, { t: 1, x: 0, z: 0, y: 0, action: 'lie' });
    expect(samplePose(lowered, 0.5)).toMatchObject({ action: 'lie', moving: true, y: 0.4 });
  });
});

describe('falling toward what it faces', () => {
  // Facing east from the start; falls at t = 0.5, and later gets up.
  const dies = (look = east) => laidOut(
    { t: 0, x: 0, z: 0, action: 'idle', look: east },
    { t: 0.5, x: 0, z: 0, action: 'lie', look },
    { t: 0.8, x: 0, z: 0, action: 'idle' },
  );
  const moments = (from: number, to: number) => Array.from({ length: 121 }, (_, i) => from + ((to - from) * i) / 120);

  it.each([['its own legs', undefined], ['a model with a lie clip', new Set(['lie'])]])('does not turn round first (%s)', (_, clips) => {
    for (const t of moments(0.48, 0.55)) expect(headingAt(dies(), t, S)).toBeCloseTo(Math.PI / 2, 5);
    const down = pointing(dies(), 0.7, clips);
    expect(down.lying.ahead).toBe(true);
    if (!clips) {
      expect(down.face.y).toBeCloseTo(1, 5);
      expect(down.head.x).toBeCloseTo(1, 5);
      // The head goes straight down toward the east, never swinging round by another way.
      for (const t of moments(0.5, 0.52)) {
        const { head } = pointing(dies(), t);
        expect(head.x).toBeGreaterThan(-1e-6);
        expect(head.z).toBeCloseTo(0, 5);
      }
    } else {
      // The clip lies head behind its own origin: turned round by the time it is shown whole.
      expect(new THREE.Vector3(0, 0, -1).applyQuaternion(down.turn).x).toBeCloseTo(1, 5);
    }
  });

  it('gets up again with no jump anywhere', () => {
    let last = pointing(dies(), 0.45).turn;
    for (let t = 0.45; t <= 0.85; t += 0.01 / S) {
      const { turn } = pointing(dies(), t);
      expect(turn.angleTo(last)).toBeLessThan(0.07); // a hundredth of a second at its fastest
      last = turn;
    }
    expect(last.angleTo(pointing(dies(), 0.45).turn)).toBeLessThan(1e-3);
  });

  it('turns at most a quarter, whichever way the look is', () => {
    for (let deg = 0; deg < 360; deg += 15) {
      const look = { x: 10 * Math.cos((deg * Math.PI) / 180), z: 10 * Math.sin((deg * Math.PI) / 180) };
      const turned = new THREE.Vector3(Math.sin(headingAt(dies(look), 0.7, S)), 0, Math.cos(headingAt(dies(look), 0.7, S)));
      expect(turned.x, `${deg}°`).toBeGreaterThan(-1e-6);
      const { head, face } = pointing(dies(look), 0.7);
      expect(face.y).toBeCloseTo(1, 5);
      expect(head.x).toBeCloseTo(look.x / 10, 5);
      expect(head.z).toBeCloseTo(look.z / 10, 5);
    }
  });

  it('a track that starts laid out is already so', () => {
    const dead = laidOut({ t: 0, x: 0, z: 0, action: 'lie', look: east });
    const { head, face } = pointing(dead, 0);
    expect(head.x).toBeCloseTo(1, 5);
    expect(face.y).toBeCloseTo(1, 5);
  });

  it('falls back, head behind, when only an earlier keyframe says where to look', () => {
    const struck = laidOut({ t: 0, x: 0, z: 0, action: 'fight', look: east }, { t: 0.5, x: 0, z: 0, action: 'lie' });
    expect(pointing(struck, 0.7).head.x).toBeCloseTo(-1, 5);
  });
});
