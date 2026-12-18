// An action done once (`once` on a keyframe, #299): its clip is played through exactly one time
// between that keyframe and the next, so what happens in it (a bow loosed) happens at the same
// `t` whatever the clock's length: the staging's `duration` or any recording's.

import { describe, expect, it } from 'vitest';
import type { Track } from '../src/data/types.ts';
import { clipLayers, layerTime } from '../src/scene/modelClips.ts';
import { lyingMix } from '../src/scene/sleep.ts';
import { actionMix } from '../src/timeline.ts';

const archer: Track = {
  characterId: 'bard',
  keyframes: [
    { t: 0, x: 0, z: 0, action: 'idle' },
    { t: 0.4, x: 0, z: 0, action: 'fight', once: true },
    { t: 0.5, x: 0, z: 0, action: 'idle' },
    { t: 1, x: 0, z: 0, action: 'idle' },
  ],
};
const CLIP = 2.4;
const CLOCKS = [10, 78.54, 82, 83.84, 300];
/** Where in a 2.4 s clip `action` is at t, and how much it weighs. */
const play = (t: number, seconds: number, action = 'fight') => {
  const l = clipLayers(lyingMix(archer, t, seconds), seconds, t, 0).find((x) => x.action === action);
  return l && { at: layerTime(l, CLIP), w: l.w };
};

describe('an action done once', () => {
  it('runs its clip from the first frame to the last between its keyframe and the next, on every clock', () => {
    for (const s of CLOCKS) {
      expect(play(0.4, s)!.at, `${s} s`).toBeCloseTo(0);
      expect(play(0.425, s)!.at, `${s} s`).toBeCloseTo(CLIP / 4);
      expect(play(0.4999, s)!.at, `${s} s`).toBeCloseTo(CLIP * 0.999);
    }
  });

  it('holds its last frame as it fades out, never starting over', () => {
    for (const s of CLOCKS) {
      const t = 0.5 + 0.1 / s; // a tenth of a second on
      const out = play(t, s)!;
      expect(out.w, `${s} s`).toBeGreaterThan(0);
      expect(out.at, `${s} s`).toBe(CLIP);
    }
  });

  it('fades in from what came before, which keeps its own time', () => {
    const t = 0.4 + 0.1 / 82;
    expect(play(t, 82, 'idle')!.at).toBeCloseTo((t * 82) % CLIP);
  });

  it('leaves an action that is not done once to the event’s seconds, as before', () => {
    const looping: Track = { ...archer, keyframes: archer.keyframes.map(({ once: _, ...k }) => k) };
    expect(actionMix(looping, 0.45, 82)).toEqual({ action: 'fight', w: 1 });
    expect(clipLayers(actionMix(looping, 0.45, 82), 82, 0.45, 0)).toEqual([{ action: 'fight', seconds: 0.45 * 82, w: 1 }]);
  });
});
