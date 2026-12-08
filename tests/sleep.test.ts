// A figure asleep (#216): no model has a `sleep` clip yet, so the diorama lays it down itself,
// on its side, with the keyframe at the middle of the body. Measured on the dwarves the site loads.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { clipFor, clipLayers, lowered } from '../src/scene/modelClips.ts';
import { instantiate, parseModel } from '../src/scene/models.ts';
import { lieDown, lyingAt } from '../src/scene/sleep.ts';
import { crowding } from '../src/timeline.ts';
import type { Track } from '../src/data/types.ts';

const dwarf = async (id: string) => {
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
    expect(lyingAt(track, 0.3, 60)).toBe(0);
    expect(lyingAt(track, 0.65, 60)).toBe(1);
    expect(lyingAt(track, 0.9, 60)).toBe(0);
    const going = lyingAt(track, 0.5 + 0.4 / 60, 60), rising = lyingAt(track, 0.8 + 0.4 / 60, 60);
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
    const inst = instantiate(await dwarf(id), height);
    inst.pose('sleep', 0, 60);
    const standing = corners(inst.object);
    lieDown(inst.object, 1, height);
    const lying = corners(inst.object);
    expect(lying.min.y).toBeGreaterThan(-0.07);
    expect(lying.min.y).toBeLessThan(0.07);
    expect(lying.max.y, 'low enough to be lying').toBeLessThan(0.55 * height);
    expect(lying.max.z - lying.min.z, 'as long as it was tall').toBeCloseTo(standing.max.y - standing.min.y, 0);
    expect(Math.abs(lying.max.z + lying.min.z) / 2, 'middle on the spot').toBeLessThan(0.15);
    lieDown(inst.object, 0, height);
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
