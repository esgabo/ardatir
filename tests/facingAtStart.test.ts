// What a visitor sees before pressing play (#463): at t = 0 every figure faces where its first
// keyframe says to `look`, not south, which is where a figure that has been told nothing faces.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { Keyframe, Track } from '../src/data/types.ts';
import { headingAt } from '../src/timeline.ts';

const built = buildContent(path.resolve(import.meta.dirname, '../content'));

/** How far, in radians, two headings are apart. */
const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** One laid out has their head toward the look, so faces away from it (`facingAt`). */
const faces = (k: Keyframe) => Math.atan2(k.look!.x - k.x, k.look!.z - k.z) + (k.action === 'lie' || k.action === 'sleep' ? Math.PI : 0);
const looks = (k: Keyframe | undefined) => !!k?.look && Math.hypot(k.look.x - k.x, k.look.z - k.z) > 1e-3;

it('every figure and beast of every staged event faces its first look at t = 0', () => {
  let asked = 0;
  const problems: string[] = [];
  for (const d of built.details) {
    const all: Track[] = [...d.tracks, ...(d.beasts ?? []).map((b) => ({ characterId: b.id, keyframes: b.keyframes }))];
    for (const track of all) {
      const first = track.keyframes[0];
      if (!looks(first)) continue;
      asked++;
      if (apart(headingAt(track, 0, d.durationSeconds), faces(first!)) > 1e-6) problems.push(`${d.id}: ${track.characterId}`);
    }
  }
  expect(asked, 'figures with a look on their first key').toBeGreaterThan(0);
  expect(problems).toEqual([]);
});

describe('a look on the first keyframe', () => {
  const east = { x: 1, z: 0 };
  const track = (...keyframes: Keyframe[]): Track => ({ characterId: 'bilbo', keyframes });

  it('holds before a first keyframe that comes after t = 0', () => {
    expect(headingAt(track({ t: 0.2, x: 0, z: 0, look: east }), 0, 10)).toBeCloseTo(Math.PI / 2);
  });
  it('is what a move from that keyframe turns away from', () => {
    const t = track({ t: 0, x: 0, z: 0, look: east }, { t: 0.5, x: 0, z: -3, action: 'walk' });
    expect(headingAt(t, 0, 10)).toBeCloseTo(Math.PI / 2);
    expect(apart(headingAt(t, 0.2, 10), Math.PI)).toBeLessThan(1e-6);
  });
});
