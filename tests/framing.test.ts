import { describe, expect, it } from 'vitest';
import { GROUND_ACROSS, GROUND_UP, HALF_HEIGHT, HEADROOM, MAP_ELEVATION, MAP_HALF_HEIGHT, MAP_HEADROOM, framingAt, inFrame, mapZoomFor, zoomFor } from '../src/scene/framing';

describe('framingAt', () => {
  const keys = [
    { t: 0.2, x: 0, z: 0, width: 12 },
    { t: 0.6, x: -2, z: -4, width: 3 },
  ];

  it('is undefined without keys, so an event that stages no framing is left alone', () => {
    expect(framingAt(undefined, 0.5)).toBeUndefined();
    expect(framingAt([], 0.5)).toBeUndefined();
  });

  it('holds the first shot before its key and the last after its key', () => {
    expect(framingAt(keys, 0)).toEqual({ x: 0, z: 0, width: 12 });
    expect(framingAt(keys, 0.2)).toEqual({ x: 0, z: 0, width: 12 });
    expect(framingAt(keys, 0.6)).toEqual({ x: -2, z: -4, width: 3 });
    expect(framingAt(keys, 1)).toEqual({ x: -2, z: -4, width: 3 });
  });

  it('eases between keys: halfway in t is halfway across the ground', () => {
    const mid = framingAt(keys, 0.4)!;
    expect(mid.x).toBeCloseTo(-1, 6);
    expect(mid.z).toBeCloseTo(-2, 6);
  });

  it('eases width through its ratio, so halving the frame feels the same from any distance', () => {
    // Geometric, not arithmetic: the midpoint of 12 → 3 is 6, not 7.5.
    expect(framingAt(keys, 0.4)!.width).toBeCloseTo(6, 6);
  });

  it('starts and ends a move gently (smoothstep), like the light', () => {
    const early = framingAt(keys, 0.25)!, late = framingAt(keys, 0.55)!;
    // An eighth of the way through t has moved less than an eighth of the way across.
    expect(Math.abs(early.x)).toBeLessThan(0.25);
    expect(Math.abs(late.x)).toBeGreaterThan(1.75);
  });

  it('takes a key at its own t even when two share one', () => {
    const cut = [{ t: 0, x: 0, z: 0, width: 10 }, { t: 0.5, x: 0, z: 0, width: 10 }, { t: 0.5, x: 3, z: 3, width: 4 }];
    expect(framingAt(cut, 0.5)).toEqual({ x: 3, z: 3, width: 4 });
  });
});

describe('zoomFor', () => {
  const fits = (width: number, aspect: number) => {
    const zoom = zoomFor(width, aspect);
    return {
      across: (2 * HALF_HEIGHT * aspect) / zoom - width * GROUND_ACROSS,
      up: (2 * HALF_HEIGHT) / zoom - (width * GROUND_UP + HEADROOM),
    };
  };

  it('holds the asked-for square of ground, both ways, on a wide viewport', () => {
    const { across, up } = fits(6, 16 / 9);
    expect(across).toBeGreaterThanOrEqual(-1e-9);
    expect(up).toBeGreaterThanOrEqual(-1e-9);
  });

  it('holds it on a phone held upright too, by showing more ground rather than cropping', () => {
    const { across, up } = fits(6, 390 / 740);
    expect(across).toBeGreaterThanOrEqual(-1e-9);
    expect(up).toBeGreaterThanOrEqual(-1e-9);
    // A tall window is limited by its width, so it ends up looser than a wide one.
    expect(zoomFor(6, 390 / 740)).toBeLessThan(zoomFor(6, 16 / 9));
  });

  it('comes in closer for a smaller frame', () => {
    expect(zoomFor(3, 1.6)).toBeGreaterThan(zoomFor(6, 1.6));
    expect(zoomFor(6, 1.6)).toBeGreaterThan(zoomFor(14, 1.6));
  });

  it('leaves headroom for what stands on the ground', () => {
    // Without it, a frame tight on a room would cut off a wizard's hat.
    expect(fits(3, 1.6).up).toBeGreaterThanOrEqual(-1e-9);
    expect(HEADROOM).toBeGreaterThan(0);
  });

  it('survives a nonsense width or aspect rather than dividing by zero', () => {
    expect(zoomFor(0, 1.6)).toBeGreaterThan(0);
    expect(Number.isFinite(zoomFor(6, 0))).toBe(true);
  });
});

describe('mapZoomFor', () => {
  // The world camera looks due north from MAP_ELEVATION above the ground: a square of ground of
  // side w spans w across and w·sin(elevation) up the screen, plus room for the peaks standing on it.
  const up = Math.sin((MAP_ELEVATION * Math.PI) / 180);
  const slack = (width: number, aspect: number) => {
    const zoom = mapZoomFor(width, aspect);
    return {
      across: (2 * MAP_HALF_HEIGHT * aspect) / zoom - width,
      up: (2 * MAP_HALF_HEIGHT) / zoom - (width * up + MAP_HEADROOM),
    };
  };

  it('holds a width square at 16:10 and 390:844, both ways, and fills the tighter one', () => {
    for (const aspect of [16 / 10, 390 / 844]) {
      const { across, up: vertical } = slack(40, aspect);
      expect(across).toBeGreaterThanOrEqual(-1e-9);
      expect(vertical).toBeGreaterThanOrEqual(-1e-9);
      // Not looser than it needs to be: one of the two axes is exactly full.
      expect(Math.min(across, vertical)).toBeCloseTo(0, 6);
    }
  });

  it('shows more ground on a phone held upright rather than cropping it', () => {
    expect(mapZoomFor(40, 390 / 844)).toBeLessThan(mapZoomFor(40, 16 / 10));
  });

  it('comes in closer for a smaller square', () => {
    expect(mapZoomFor(12, 1.6)).toBeGreaterThan(mapZoomFor(40, 1.6));
  });

  it('is north-up and steeper than the tiles: more of the map shows for the same width', () => {
    // The map looks down at more than the isometric 35°, so a square is taller on screen.
    expect(up).toBeGreaterThan(GROUND_UP / GROUND_ACROSS);
  });

  it('survives a nonsense width or aspect', () => {
    expect(mapZoomFor(0, 1.6)).toBeGreaterThan(0);
    expect(Number.isFinite(mapZoomFor(40, 0))).toBe(true);
  });
});

describe('inFrame', () => {
  const shot = { x: -1, z: -3, width: 6 };

  it('holds the square of ground the shot promises, on any viewport', () => {
    expect(inFrame(shot, -1, -3)).toBe(true);
    expect(inFrame(shot, -4, -6)).toBe(true); // the corner, exactly
    expect(inFrame(shot, 2, 0)).toBe(true);
    expect(inFrame(shot, 2.01, 0)).toBe(false);
    expect(inFrame(shot, -1, -6.01)).toBe(false);
  });

  it('can ask for room to spare, so a figure is whole rather than cut by the edge', () => {
    expect(inFrame(shot, 1.9, -3, 0.3)).toBe(false);
    expect(inFrame(shot, 1.6, -3, 0.3)).toBe(true);
  });

  it('is never in frame without a shot', () => {
    expect(inFrame(undefined, 0, 0)).toBe(false);
  });
});
