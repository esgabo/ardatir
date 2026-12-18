// A flier's `bank` and `pitch` (#299): sampled from its keyframes like its height, and turned
// about the middle of the figure by the one function the stage and the tests share.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Track } from '../src/data/types.ts';
import { turnTo } from '../src/scene/attitude.ts';
import { attitudeAt } from '../src/timeline.ts';

const track: Track = {
  characterId: 'smaug',
  keyframes: [
    { t: 0.2, x: 0, z: 0, y: 3, action: 'fly' },
    { t: 0.4, x: 2, z: 0, y: 3, action: 'fly', bank: 40, pitch: -20 },
    { t: 0.6, x: 4, z: 0, y: 3, action: 'fly', bank: 180 },
    { t: 0.8, x: 6, z: 0, y: 3, action: 'fly' },
  ],
};

describe('attitudeAt', () => {
  it('eases from keyframe to keyframe, level wherever a keyframe says nothing', () => {
    expect(attitudeAt(track, 0)).toEqual({ bank: 0, pitch: 0 });
    expect(attitudeAt(track, 0.3)).toEqual({ bank: expect.closeTo(20), pitch: expect.closeTo(-10) });
    expect(attitudeAt(track, 0.4)).toEqual({ bank: 40, pitch: -20 });
    expect(attitudeAt(track, 0.5)).toEqual({ bank: expect.closeTo(110), pitch: expect.closeTo(-10) });
    expect(attitudeAt(track, 1)).toEqual({ bank: 0, pitch: 0 });
  });
});

describe('turnTo', () => {
  const HEIGHT = 2;
  /** Where a point of the figure (x its left, y up from the feet, z ahead) stands. */
  const placed = (p: [number, number, number], heading: number, attitude: { bank: number; pitch: number }) => {
    const figure = new THREE.Object3D();
    figure.position.set(5, 1, -2);
    turnTo(figure, heading, attitude, HEIGHT);
    figure.updateMatrixWorld(true);
    return new THREE.Vector3(...p).applyMatrix4(figure.matrixWorld);
  };
  const level = { bank: 0, pitch: 0 };

  it('is only a heading when level', () => {
    expect(placed([0, 0, 1], Math.PI / 2, level).toArray()).toEqual([expect.closeTo(6), expect.closeTo(1), expect.closeTo(-2)]);
  });

  it('lifts the left side with a bank and the nose with a pitch, about the middle of the figure', () => {
    const left = (bank: number) => placed([1, 1, 0], 0, { bank, pitch: 0 });
    expect(left(45).y).toBeGreaterThan(left(0).y + 0.6);
    const nose = (pitch: number) => placed([0, 1, 1], 0, { bank: 0, pitch });
    expect(nose(30).y).toBeGreaterThan(nose(0).y + 0.4);
    // the middle stays where it was, whatever the attitude and heading
    for (const heading of [0, 2]) {
      expect(placed([0, 1, 0], heading, { bank: 130, pitch: -50 }).toArray())
        .toEqual([expect.closeTo(5), expect.closeTo(2), expect.closeTo(-2)]);
    }
  });

  it('turns the attitude with the heading', () => {
    // heading east, his left is north
    const tip = placed([1, 1, 0], Math.PI / 2, { bank: 45, pitch: 0 });
    expect(tip.z).toBeLessThan(-2.6);
    expect(tip.y).toBeGreaterThan(2.6);
  });
});
