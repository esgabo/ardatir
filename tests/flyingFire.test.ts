// Fire in flight (#440; docs/DESIGN.md §9.2, "In the air"; docs/MODELS.md, "Clips"): a `fight`
// keyframe up in the air, reached from a flight, is flown, and plays `fly-fire`.

import { describe, expect, it } from 'vitest';
import type { Keyframe, Track } from '../src/data/types.ts';
import { clipFor, clipLayers } from '../src/scene/modelClips.ts';
import { actionMix, aloftDismounts, poseHeight, samplePose } from '../src/timeline.ts';

type Action = NonNullable<Keyframe['action']>;
/** A keyframe at `t`, `x` units east and `y` up. */
const at = (t: number, x: number, y: number, action: Action): Keyframe => ({ t, x, z: 0, ...y ? { y } : {}, action });
const dragon = (...keyframes: Keyframe[]): Track => ({ characterId: 'smaug', keyframes });
/** A hill, so a straight line through the air is told apart from following the ground. */
const hill = (x: number) => (x > 1 && x < 3 ? 5 : 0);

/** Over the town breathing fire, and on. */
const PASS = dragon(at(0, 0, 3, 'fly'), at(0.4, 4, 3, 'fight'), at(0.6, 4, 3, 'fight'), at(1, 6, 3, 'fly'));

describe('fire in flight', () => {
  it('flies the move to a fire key in the air, in a straight line, breathing', () => {
    const pose = samplePose(PASS, 0.2);
    expect(pose).toMatchObject({ action: 'fly-fire', moving: true, aloft: true });
    expect(poseHeight(pose, hill), 'over the hill, not up it').toBe(3);
  });

  it('hovers breathing fire where it stays', () => {
    expect(samplePose(PASS, 0.5)).toMatchObject({ action: 'fly-fire', moving: false, aloft: true });
  });

  it('flies on without fire to a plain flight key', () => {
    expect(samplePose(PASS, 0.8)).toMatchObject({ action: 'fly', moving: true, aloft: true });
  });

  it('keeps breathing from one fire key to the next as it moves', () => {
    const sweep = dragon(at(0, 0, 3, 'fly'), at(0.3, 1, 3, 'fight'), at(0.6, 5, 2, 'fight'));
    const pose = samplePose(sweep, 0.45);
    expect(pose).toMatchObject({ action: 'fly-fire', moving: true, aloft: true });
    expect(poseHeight(pose, hill)).toBeCloseTo(2.5);
  });

  it('can go straight up breathing', () => {
    const rise = dragon(at(0, 0, 1, 'fly'), at(1, 0, 3, 'fight'));
    expect(samplePose(rise, 0.5)).toMatchObject({ action: 'fly-fire', moving: true, aloft: true });
  });

  it('is a plain fight on the ground, walked to', () => {
    const ground = dragon(at(0, 0, 0, 'idle'), at(0.5, 2, 0, 'fight'));
    expect(samplePose(ground, 0.25)).toMatchObject({ action: 'walk' });
    expect(samplePose(ground, 0.8)).toMatchObject({ action: 'fight' });
    expect(samplePose(ground, 0.8).aloft).toBeUndefined();
  });

  it('is a plain fight once landed, though a flight came before it', () => {
    const down = dragon(at(0, 0, 3, 'fly'), at(0.4, 4, 0, 'fly'), at(0.6, 4, 0, 'fight'));
    expect(samplePose(down, 0.8).action).toBe('fight');
    expect(samplePose(down, 0.8).aloft).toBeUndefined();
  });

  // The thrush knocks its snail on a stone: up off the ground, but landed (the secret door).
  it('is a plain fight on a perch, after any key that is not a flight', () => {
    const thrush = dragon(at(0, 0, 3, 'fly'), at(0.3, 2, 0.3, 'fly'), at(0.4, 2, 0.3, 'idle'), at(0.6, 2, 0.3, 'fight'));
    expect(samplePose(thrush, 0.8).action).toBe('fight');
    expect(samplePose(thrush, 0.8).aloft).toBeUndefined();
  });

  it('does not take off again by itself: a fire key on the ground ends the flight', () => {
    const landed = dragon(at(0, 0, 3, 'fly'), at(0.3, 2, 0, 'fight'), at(0.6, 2, 1, 'fight'));
    expect(samplePose(landed, 0.8).action).toBe('fight');
    expect(samplePose(landed, 0.8).aloft).toBeUndefined();
  });

  it('is not a flight without one before it: high ground is not the air', () => {
    const tower = dragon(at(0, 0, 3, 'idle'), at(0.5, 0, 3, 'fight'));
    expect(samplePose(tower, 0.8).action).toBe('fight');
  });
});

describe('the clip for it', () => {
  it('is the model\'s fly-fire, else its fight, else its idle', () => {
    expect(clipFor('fly-fire', new Set(['idle', 'fight', 'fly', 'fly-fire']))).toBe('fly-fire');
    expect(clipFor('fly-fire', new Set(['idle', 'fight', 'fly']))).toBe('fight');
    expect(clipFor('fly-fire', new Set(['idle', 'fly']))).toBe('idle');
  });

  it('fades in from the flight and out again, on the event\'s clock so the wings keep step', () => {
    const into = dragon(at(0, 0, 3, 'fly'), at(0.3, 2, 3, 'fly'), at(0.6, 4, 3, 'fight'), at(1, 6, 3, 'fly'));
    const mix = actionMix(into, 0.3 + 0.1 / 60, 60);
    expect(mix).toMatchObject({ action: 'fly-fire', previous: 'fly' });
    const layers = clipLayers(mix, 60, 0.3 + 0.1 / 60, 7);
    expect(layers.map((l) => l.action).sort()).toEqual(['fly', 'fly-fire']);
    expect(layers[0]!.seconds).toBe(layers[1]!.seconds);
    expect(actionMix(into, 0.6 + 0.1 / 60, 60)).toMatchObject({ action: 'fly', previous: 'fly-fire' });
  });
});

describe('a rider', () => {
  const rider = (...keyframes: Keyframe[]): Track => ({ characterId: 'rider', keyframes });

  // A carrier breathing fire is still in the air: getting off it up there is still a fault.
  it('cannot get down while its flier breathes fire up there', () => {
    const flier = dragon(at(0, 0, 3, 'fly'), at(0.5, 4, 3, 'fight'), at(1, 4, 3, 'fight'));
    const on = rider(at(0, 0, 3, 'sit'), at(0.5, 4, 3, 'sit'), at(0.7, 4, 3, 'sit'), at(0.9, 6, 0, 'walk'));
    expect(aloftDismounts([flier, on])).toHaveLength(1);
  });

  it('is known to have been carried by a flier that breathed fire on the way', () => {
    const flier = dragon(at(0, 0, 3, 'fly'), at(0.001, 0, 3, 'fly'), at(0.5, 4, 3, 'fight'), at(0.7, 4, 3, 'fight'));
    const on = rider(at(0.001, 0, 3, 'sit'), at(0.5, 4, 3, 'sit'), at(0.7, 4, 3, 'sit'), at(0.9, 6, 0, 'walk'));
    expect(aloftDismounts([flier, on])).toHaveLength(1);
  });
});
