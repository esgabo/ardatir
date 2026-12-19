// Hanging on (#404): `action: hang`, for one who catches hold of something and is carried dangling
// from it (Bilbo from Dori's legs, The Hobbit ch. 6). The grab is a cut, as mounting a pony is:
// nobody glides there seated. The clip is Bilbo's, on the hobbit rig.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Track } from '../src/data/types.ts';
import { clipFor } from '../src/scene/modelClips.ts';
import { actionMix, aloftDismounts, headingAt, poseHeight, samplePose } from '../src/timeline.ts';
import { loadCharacter, posedBy } from './helpers/model.ts';

/** Seated on a bough, then holding on a stride away and lower, then carried off and up. */
const track: Track = {
  characterId: 'bilbo',
  keyframes: [
    { t: 0, x: 0, z: 0, y: 1, action: 'sit' },
    { t: 0.5, x: 1, z: 1, y: 0.5, action: 'hang', look: { x: 2, z: 1 } },
    { t: 0.6, x: 1, z: 1, y: 0.5, action: 'hang' },
    { t: 1, x: 3, z: 1, y: 2.5, action: 'hang' },
  ],
};
const SECONDS = 20;
const hill = (x: number) => (x > 1.5 && x < 2.5 ? 2 : 0);

describe('hanging on', () => {
  it('is caught hold of in an instant: nothing moves toward it, and nothing blends from the sitting', () => {
    for (const t of [0.1, 0.45, 0.4999]) {
      expect(samplePose(track, t)).toMatchObject({ x: 0, z: 0, y: 1, action: 'sit', moving: false });
    }
    expect(samplePose(track, 0.5)).toMatchObject({ x: 1, z: 1, y: 0.5, action: 'hang' });
    expect(actionMix(track, 0.501, SECONDS)).toEqual({ action: 'hang', w: 1 });
  });

  it('faces its `look` from that instant, with no turn', () => {
    expect(headingAt(track, 0.4999, SECONDS)).toBe(0);
    expect(headingAt(track, 0.5, SECONDS)).toBeCloseTo(Math.PI / 2);
  });

  it('keeps facing where it looked while it is carried, whichever way that is', () => {
    const turned: Track = { ...track, keyframes: track.keyframes.map((k, i) => (i === 1 ? { ...k, look: { x: -1, z: 1 } } : k)) };
    for (const t of [0.55, 0.8, 1]) expect(headingAt(turned, t, SECONDS)).toBeCloseTo(-Math.PI / 2);
  });

  it('is carried in a straight line through the air, whatever the ground does', () => {
    const p = samplePose(track, 0.8);
    expect(p).toMatchObject({ action: 'hang', moving: true, aloft: true });
    expect(poseHeight(p, hill)).toBeCloseTo(1.5);
  });

  it('is off the ground while it holds on, moving or not', () => {
    expect(samplePose(track, 0.55)).toMatchObject({ action: 'hang', moving: false, aloft: true });
  });

  it('is not getting down from anything when it catches hold or is carried', () => {
    expect(aloftDismounts([track])).toEqual([]);
  });

  it('is shown standing by a model with no clip for it', () => {
    expect(clipFor('hang', new Set(['idle', 'sit', 'fly']))).toBe('idle');
  });
});

describe('the hang clip on Bilbo\u2019s travel model', () => {
  const bilbo = loadCharacter('bilbo', 'bilbo-travel');
  const MOMENTS = Array.from({ length: 12 }, (_, i) => i / 12);
  const centre = (b: THREE.Box3) => b.getCenter(new THREE.Vector3());

  it('is there', async () => {
    expect((await bilbo).clips.map((c) => c.name)).toContain('hang');
  });

  it('holds both arms up over his head, gripping', async () => {
    const m = await bilbo;
    for (const f of MOMENTS) {
      const { of } = posedBy(m, 'hang', f);
      for (const hand of [/^handL$/, /^handR$/]) {
        expect(centre(of(hand)).y, `${hand.source} above the middle of his head at ${f}`).toBeGreaterThan(centre(of(/^head$/)).y + 0.05);
      }
      // two fists, one each side, near enough to hold one eagle's feet
      const apart = centre(of(/^handL$/)).x - centre(of(/^handR$/)).x;
      expect(apart).toBeGreaterThan(0.15);
      expect(apart).toBeLessThan(0.4);
    }
  });

  it('lets his legs dangle under him, toes down', async () => {
    const m = await bilbo;
    for (const f of MOMENTS) {
      const { of } = posedBy(m, 'hang', f);
      for (const side of ['L', 'R']) {
        expect(centre(of(new RegExp(`^foot${side}$`))).y, `foot ${side} at ${f}`).toBeLessThan(centre(of(/^hips$/)).y - 0.25);
      }
    }
  });

  it('sways slightly from a grip that stays put', async () => {
    const m = await bilbo;
    const at = (bones: RegExp) => MOMENTS.map((f) => centre(posedBy(m, 'hang', f).of(bones)));
    const travel = (ps: THREE.Vector3[]) => Math.max(...ps.flatMap((p) => ps.map((q) => p.distanceTo(q))));
    expect(travel(at(/^hand[LR]$/)), 'the hands hold still').toBeLessThan(0.025);
    const feet = travel(at(/^foot[LR]$/));
    expect(feet, 'the feet swing').toBeGreaterThan(0.04);
    expect(feet, 'but only slightly').toBeLessThan(0.2);
  });
});

describe('the hang clip on Dori\u2019s variant', () => {
  const dori = loadCharacter('dori', 'dori-hang');
  const MOMENTS = Array.from({ length: 12 }, (_, i) => i / 12);
  const centre = (b: THREE.Box3) => b.getCenter(new THREE.Vector3());

  it('is there, with an `idle` to fall back on', async () => {
    expect((await dori).clips.map((c) => c.name).sort()).toEqual(['hang', 'idle']);
  });

  it('holds both fists over his hood, and lets his legs dangle', async () => {
    const m = await dori;
    for (const f of MOMENTS) {
      const { all, of } = posedBy(m, 'hang', f);
      // over the point of the hood, so nothing of him is in the way of what holds him
      const crown = Math.max(...all.filter((v) => v.bone === 'head').map((v) => v.p.y));
      for (const side of ['L', 'R']) {
        expect(centre(of(new RegExp(`^hand${side}$`))).y, `hand ${side} at ${f}`).toBeGreaterThan(crown);
        expect(centre(of(new RegExp(`^foot${side}$`))).y, `foot ${side} at ${f}`).toBeLessThan(centre(of(/^hips$/)).y - 0.25);
      }
    }
  });

  it('barely sways, so that one holding his boots can keep hold', async () => {
    const m = await dori;
    const at = (bones: RegExp) => MOMENTS.map((f) => centre(posedBy(m, 'hang', f).of(bones)));
    const travel = (ps: THREE.Vector3[]) => Math.max(...ps.flatMap((p) => ps.map((q) => p.distanceTo(q))));
    expect(travel(at(/^hand[LR]$/)), 'the hands hold still').toBeLessThan(0.025);
    for (const side of ['L', 'R']) {
      const foot = travel(at(new RegExp(`^foot${side}$`)));
      expect(foot, 'the feet are alive').toBeGreaterThan(0.005);
      expect(foot, 'but keep nearly still').toBeLessThan(0.05);
    }
  });
});
