import { describe, expect, it } from 'vitest';
import {
  GROUND_ACROSS, GROUND_UP, HALF_HEIGHT, HEADROOM, MAP_ELEVATION, MAP_HALF_HEIGHT, MAP_HEADROOM, PHONE_ASPECT, PHONE_CHROME,
  framingAt, framingWidth, inFrame, mapZoomFor, onScreen, zoomFor, zoomForShot,
} from '../src/scene/framing';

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

describe('portrait: the width the author gives a phone', () => {
  const keys = [
    { t: 0, x: 0, z: 0, width: 8, portrait: 4 },
    { t: 1, x: 0, z: 0, width: 4 }, // no portrait: it means the same as width
  ];

  it('is absent from a framing whose keys never ask for it, so nothing already staged changes', () => {
    expect(framingAt([{ t: 0, x: 1, z: 2, width: 6 }], 0.5)).toEqual({ x: 1, z: 2, width: 6 });
  });

  it('carries each key\'s own portrait width, and a key without one means its width', () => {
    expect(framingAt(keys, 0)).toEqual({ x: 0, z: 0, width: 8, portrait: 4 });
    expect(framingAt(keys, 1)).toEqual({ x: 0, z: 0, width: 4 }); // nothing asked: its width, on a phone too
  });

  it('eases through its ratio like width, between a key that has one and a key that has not', () => {
    // 4 → 4 stays 4 while width goes 8 → 4; and from a key without one: 8 → 2 is 4 at the middle
    expect(framingAt(keys, 0.5)!.portrait).toBeCloseTo(4, 6);
    const open = [{ t: 0, x: 0, z: 0, width: 8 }, { t: 1, x: 0, z: 0, width: 2, portrait: 2 }];
    expect(framingAt(open, 0.5)!.portrait).toBeCloseTo(4, 6);
  });

  it('is the shot\'s width on a wide window and its portrait width on a phone', () => {
    const shot = { x: 0, z: 0, width: 5.4, portrait: 2.7 };
    expect(framingWidth(shot, 1.6)).toBeCloseTo(5.4, 9);
    expect(framingWidth(shot, 1)).toBeCloseTo(5.4, 9);
    expect(framingWidth(shot, PHONE_ASPECT)).toBeCloseTo(2.7, 9);
    expect(framingWidth(shot, 0.3)).toBeCloseTo(2.7, 9); // narrower than a phone: held, not extrapolated
  });

  it('moves between the two as the window narrows, so a rotated tablet or a dragged edge does not jump', () => {
    const shot = { x: 0, z: 0, width: 6, portrait: 3 };
    let last = framingWidth(shot, 1);
    for (let a = 0.95; a >= PHONE_ASPECT; a -= 0.05) {
      const w = framingWidth(shot, a);
      expect(w).toBeLessThanOrEqual(last + 1e-9);
      expect(w / last).toBeGreaterThan(0.9); // no jump: under a tenth per step
      last = w;
    }
  });

  it('is the width itself when the shot has no portrait, at any aspect', () => {
    expect(framingWidth({ x: 0, z: 0, width: 6 }, PHONE_ASPECT)).toBe(6);
  });

  it('draws the figures larger on a phone than the same shot without it', () => {
    const plain = { x: 0, z: 0, width: 5.4 };
    const phone = { ...plain, portrait: 2.8 };
    expect(zoomForShot(phone, PHONE_ASPECT)).toBeCloseTo(zoomFor(2.8, PHONE_ASPECT), 9);
    expect(zoomForShot(phone, PHONE_ASPECT)).toBeGreaterThan(1.8 * zoomForShot(plain, PHONE_ASPECT));
    // and leaves a desktop window exactly as it was
    expect(zoomForShot(phone, 1280 / 800)).toBeCloseTo(zoomForShot(plain, 1280 / 800), 9);
  });
});

describe('onScreen', () => {
  const shot = { x: 0, z: 0, width: 5.4, portrait: 2.8 };

  it('counts what the window actually shows, which on a phone is a column of ground, not the square', () => {
    // a point's screen-across is (dx − dz)/√2; a phone holds ±(portrait·√2)/2 = ±1.98 of it
    expect(onScreen(shot, 2.7, 0, PHONE_ASPECT)).toBe(true);  // 1.91
    expect(onScreen(shot, 2.9, 0, PHONE_ASPECT)).toBe(false); // 2.05
    // the corner of the 2.8 square is on a diagonal and lands in the middle of the screen, which is
    // the other side of the same fact: the square promise is not the phone's promise
    expect(onScreen(shot, 1.4, 1.4, PHONE_ASPECT)).toBe(true);
    // the same point on a wide window, where the 5.4 square is what is held
    expect(onScreen(shot, 2.9, 0, 1.6)).toBe(true);
  });

  it('keeps a figure whole: its head needs the headroom above the ground, its side the margin', () => {
    expect(onScreen(shot, 2.4, 0, PHONE_ASPECT, 0.2)).toBe(true);  // 1.70 + 0.2 < 1.98\n    expect(onScreen(shot, 2.7, 0, PHONE_ASPECT, 0.2)).toBe(false); // 1.91 + 0.2 > 1.98
  });

  it('keeps clear of the phone\'s own controls when asked: the bar above and the narration card below', () => {
    // a point far down the screen is on the screen but under the narration card
    // 3 units towards the viewer is 2.45 below the middle of a screen 8.6 high: on screen, under the card
    expect(onScreen(shot, 3, 3, PHONE_ASPECT)).toBe(true);
    expect(onScreen(shot, 3, 3, PHONE_ASPECT, 0, PHONE_CHROME)).toBe(false);
    expect(onScreen(shot, 0, 0, PHONE_ASPECT, 0, PHONE_CHROME)).toBe(true);
  });

  it('is never on screen without a shot', () => {
    expect(onScreen(undefined, 0, 0, PHONE_ASPECT)).toBe(false);
  });
});
