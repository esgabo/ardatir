import { describe, expect, it } from 'vitest';
import { SWEEP, azimuthOf, restOf, sweepLimits, tapSlop, turnedOffset, turnStep } from '../src/scene/sweep';

const deg = (d: number) => (d * Math.PI) / 180;

describe('restOf', () => {
  it('reads the staged angle off the camera offset: the isometric corner is 45° round, 54.7° down', () => {
    const rest = restOf({ x: 20, y: 20, z: 20 });
    expect(rest.azimuth).toBeCloseTo(deg(45), 9);
    expect(rest.polar).toBeCloseTo(Math.acos(1 / Math.sqrt(3)), 9);
  });

  it('agrees with how OrbitControls measures it (atan2 of x over z, from +z)', () => {
    expect(azimuthOf({ x: 0, y: 5, z: 3 })).toBeCloseTo(0, 9);
    expect(azimuthOf({ x: 3, y: 5, z: 0 })).toBeCloseTo(deg(90), 9);
    expect(azimuthOf({ x: -3, y: 5, z: 0 })).toBeCloseTo(deg(-90), 9);
  });
});

describe('sweepLimits', () => {
  it('allows a turn of 20° either side of the staged angle, never the back of the tile', () => {
    expect(SWEEP).toBeCloseTo(deg(20), 9);
    const { min, max } = sweepLimits(deg(45));
    expect(min).toBeCloseTo(deg(25), 9);
    expect(max).toBeCloseTo(deg(65), 9);
  });

  it('stays well clear of 45° from any dressed face: nothing at the limits is edge-on', () => {
    // Every kit is dressed for the south-east quarter, 0° to 90° round: a face goes edge-on at
    // either end, so the limits must keep their distance from both.
    const { min, max } = sweepLimits(deg(45));
    expect(min).toBeGreaterThan(deg(20));
    expect(max).toBeLessThan(deg(70));
  });
});

describe('turnStep', () => {
  it('moves a little of the way back to rest each frame, and never past it', () => {
    const rest = deg(45);
    const a = turnStep(deg(65), rest, 1 / 60);
    expect(a).toBeLessThan(0);
    expect(a).toBeGreaterThan(rest - deg(65));
    const b = turnStep(deg(25), rest, 1 / 60);
    expect(b).toBeGreaterThan(0);
    expect(b).toBeLessThan(rest - deg(25));
  });

  it('settles in about a second whatever the frame rate', () => {
    const rest = deg(45);
    for (const fps of [30, 60, 144]) {
      let az = deg(65);
      for (let i = 0; i < fps; i++) az += turnStep(az, rest, 1 / fps);
      expect(Math.abs(az - rest)).toBeLessThan(deg(0.5));
    }
  });

  it('arrives exactly, so a resting view is the staged angle and not a hair off it', () => {
    const rest = deg(45);
    let az = deg(45.01);
    az += turnStep(az, rest, 1 / 60);
    expect(az).toBe(rest);
    expect(turnStep(rest, rest, 1 / 60)).toBe(0);
  });

  it('does nothing for a frame of no time, and survives a long one', () => {
    expect(turnStep(deg(60), deg(45), 0)).toBe(0);
    const az = deg(60) + turnStep(deg(60), deg(45), 10);
    expect(az).toBeCloseTo(deg(45), 6);
  });
});

describe('turnedOffset', () => {
  it('turns the camera round the target and keeps its distance and height', () => {
    const off = { x: 20, y: 20, z: 20 };
    const turned = turnedOffset(off, deg(20));
    expect(turned.y).toBe(20);
    expect(Math.hypot(turned.x, turned.z)).toBeCloseTo(Math.hypot(20, 20), 9);
    expect(azimuthOf(turned)).toBeCloseTo(deg(65), 9);
  });

  it('is undone by turning back', () => {
    const turned = turnedOffset(turnedOffset({ x: 20, y: 20, z: 20 }, deg(-17)), deg(17));
    expect(turned.x).toBeCloseTo(20, 9);
    expect(turned.z).toBeCloseTo(20, 9);
  });
});

describe('tapSlop', () => {
  it('lets a fingertip wobble further than a mouse before a tap becomes a drag', () => {
    expect(tapSlop('mouse')).toBe(5);
    expect(tapSlop('pen')).toBe(5);
    expect(tapSlop('touch')).toBeGreaterThan(tapSlop('mouse'));
  });
});
