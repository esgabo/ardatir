import { describe, expect, it } from 'vitest';
import { hostAt, type PlaceXZ } from '../src/scene/hosts';
import type { Host } from '../src/data/types';

const places: Record<string, { x: number; z: number }> = {
  angband: { x: 0, z: 0 },
  gondolin: { x: 10, z: 0 },
  sirion: { x: 10, z: 10 },
};
const placeXZ: PlaceXZ = (id) => places[id];

const column: Host = {
  faction: 'host-of-angband',
  mark: 'column',
  weight: 4,
  keyframes: [
    { t: 0.2, at: 'angband', action: 'hold' },
    { t: 0.4, x: 4, z: 0, action: 'march' },
    { t: 0.6, at: 'gondolin', action: 'fight', mark: 'mass', weight: 5 },
    { t: 0.8, at: 'gondolin', action: 'hold' },
  ],
};

describe('hostAt', () => {
  it('is not on the map before its first keyframe', () => {
    for (const t of [0, 0.1, 0.1999]) {
      const h = hostAt(column, t, placeXZ);
      expect(h.on).toBe(false);
      expect(h.fade).toBe(0);
    }
    const arrived = hostAt(column, 0.2, placeXZ);
    expect(arrived).toMatchObject({ on: true, fade: 1, x: 0, z: 0, mark: 'column', weight: 4 });
  });

  it("carries a keyframe's mark and weight forward until another changes them", () => {
    expect(hostAt(column, 0.5, placeXZ)).toMatchObject({ mark: 'column', weight: 4 });
    expect(hostAt(column, 0.6, placeXZ)).toMatchObject({ mark: 'mass', weight: 5 });
    expect(hostAt(column, 0.7, placeXZ)).toMatchObject({ mark: 'mass', weight: 5 });
    expect(hostAt(column, 1, placeXZ)).toMatchObject({ mark: 'mass', weight: 5, x: 10, z: 0 });
  });

  it('moves between keyframes and holds where it stands on a hold', () => {
    expect(hostAt(column, 0.3, placeXZ).x).toBeCloseTo(2, 6);
    expect(hostAt(column, 0.7, placeXZ)).toMatchObject({ x: 10, z: 0 });
    const toGondolin = hostAt(column, 0.5, placeXZ);
    expect(toGondolin.x).toBeCloseTo(7, 6);
  });

  it('faces the way it last travelled, and +Z before it has moved', () => {
    const still: Host = { ...column, keyframes: [{ t: 0.2, at: 'angband' }, { t: 0.4, at: 'angband', action: 'hold' }] };
    expect(hostAt(still, 0.3, placeXZ).heading).toBe(0);
    expect(hostAt(column, 0.3, placeXZ).heading).toBeCloseTo(Math.PI / 2, 6); // due east
    // Standing at Gondolin it keeps facing the way it came.
    expect(hostAt(column, 0.9, placeXZ).heading).toBeCloseTo(Math.PI / 2, 6);
  });

  // A quiet stretch (#225): a host may be drawn without its name, on the staging's word, from a keyframe to the next.
  it('is not named from a keyframe that says so until the next one, and is named otherwise', () => {
    const quiet: Host = { ...column, keyframes: column.keyframes.map((k, i) => (i === 1 ? { ...k, named: false } : k)) };
    for (const t of [0.2, 0.3999]) expect(hostAt(quiet, t, placeXZ).named, `t = ${t}`).toBe(true);
    for (const t of [0.4, 0.5, 0.5999]) expect(hostAt(quiet, t, placeXZ), `t = ${t}`).toMatchObject({ on: true, named: false });
    for (const t of [0.6, 0.9]) expect(hostAt(quiet, t, placeXZ).named, `t = ${t}`).toBe(true);
    expect(hostAt(column, 0.5, placeXZ).named).toBe(true);
  });

  describe('fade', () => {
    const doomed: Host = {
      label: { en: 'Doomed' },
      color: '#888888',
      mark: 'swarm',
      weight: 3,
      keyframes: [
        { t: 0.1, at: 'gondolin', action: 'hold' },
        { t: 0.5, at: 'gondolin', action: 'fade' },
      ],
    };

    it('thins to nothing where it stands, and reaches 0', () => {
      expect(hostAt(doomed, 0.1, placeXZ).fade).toBe(1);
      const mid = hostAt(doomed, 0.3, placeXZ);
      expect(mid.fade).toBeCloseTo(0.5, 6);
      expect(mid).toMatchObject({ on: true, x: 10, z: 0 });
      const gone = hostAt(doomed, 0.5, placeXZ);
      expect(gone.fade).toBe(0);
      expect(gone.on).toBe(false);
      expect(hostAt(doomed, 1, placeXZ).on).toBe(false);
    });

    it("moves to the fade keyframe's own position while it thins, like any other action", () => {
      const eagles: Host = { ...doomed, keyframes: [
        { t: 0, at: 'angband' },
        { t: 1, at: 'sirion', action: 'fade' },
      ] };
      const mid = hostAt(eagles, 0.5, placeXZ);
      expect(mid).toMatchObject({ x: 5, z: 5, on: true });
      expect(mid.fade).toBeCloseTo(0.5, 6);
      expect(mid.heading).toBeCloseTo(Math.atan2(10, 10), 6);
      expect(hostAt(eagles, 1, placeXZ)).toMatchObject({ on: false, fade: 0 });
    });

    it('is gone after a fade, and a later keyframe brings it back, arriving there', () => {
      const back: Host = { ...doomed, keyframes: [
        { t: 0, at: 'angband' },
        { t: 0.4, at: 'angband', action: 'fade' },
        { t: 0.8, at: 'sirion', action: 'march' },
      ] };
      expect(hostAt(back, 0.6, placeXZ)).toMatchObject({ on: false, fade: 0 });
      expect(hostAt(back, 0.79, placeXZ).on).toBe(false);
      expect(hostAt(back, 0.8, placeXZ)).toMatchObject({ on: true, fade: 1, x: 10, z: 10 });
    });
  });

  it('resolves `at:` to the place, and x/z as they are', () => {
    expect(hostAt(column, 0.2, placeXZ)).toMatchObject({ x: 0, z: 0 });
    expect(hostAt(column, 0.4, placeXZ)).toMatchObject({ x: 4, z: 0 });
    expect(hostAt(column, 0.6, placeXZ)).toMatchObject({ x: 10, z: 0 });
    const moved: PlaceXZ = (id) => (id === 'gondolin' ? { x: 20, z: 5 } : places[id]);
    expect(hostAt(column, 0.6, moved)).toMatchObject({ x: 20, z: 5 });
  });

  it('names a place it cannot find rather than drawing at 0, 0', () => {
    expect(() => hostAt(column, 0.6, () => undefined)).toThrow(/angband|gondolin/);
  });

  it('gives the same result for the same t, in any order of asking', () => {
    const a = hostAt(column, 0.55, placeXZ);
    hostAt(column, 0.9, placeXZ);
    hostAt(column, 0.1, placeXZ);
    expect(hostAt(column, 0.55, placeXZ)).toEqual(a);
  });
});
