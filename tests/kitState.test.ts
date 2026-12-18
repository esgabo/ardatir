import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BURN_LIGHT, BURN_REACH, fireLightAt, kitAt, SINK_TILT, sinkFade, sinkMatrix } from '../src/scene/kitState';

describe('kitAt', () => {
  const keys = [
    { t: 0.2, part: 'burn-house', amount: 0 },
    { t: 0.4, part: 'burn-house', amount: 1 },
  ];

  it('leaves every part as the kit has it without keys', () => {
    expect(kitAt(undefined, 0.5).size).toBe(0);
    expect(kitAt([], 0.5).size).toBe(0);
  });

  it('holds the first key before it and the last key after it', () => {
    expect(kitAt(keys, 0).get('burn-house')).toBe(0);
    expect(kitAt(keys, 0.2).get('burn-house')).toBe(0);
    expect(kitAt(keys, 0.4).get('burn-house')).toBe(1);
    expect(kitAt(keys, 1).get('burn-house')).toBe(1);
  });

  it('eases between keys as a cover does, gently at both ends', () => {
    expect(kitAt(keys, 0.3).get('burn-house')).toBeCloseTo(0.5, 6);
    expect(kitAt(keys, 0.225).get('burn-house')).toBeLessThan(0.125);
    expect(kitAt(keys, 0.375).get('burn-house')).toBeGreaterThan(0.875);
  });

  it('keeps each part on its own track', () => {
    const two = [
      { t: 0, part: 'burn-house', amount: 0 },
      { t: 0.5, part: 'burn-house', amount: 1 },
      { t: 0, part: 'sink-pier', amount: 0 },
      { t: 1, part: 'sink-pier', amount: 1 },
    ];
    const at = kitAt(two, 0.5);
    expect(at.get('burn-house')).toBe(1);
    expect(at.get('sink-pier')).toBeCloseTo(0.5, 6);
    expect(at.has('burn-barn')).toBe(false);
  });

  // The ruins after the fire: burnt from the first frame, with one key.
  it('holds a single key through the whole event', () => {
    const ruin = [{ t: 0, part: 'burn-house', amount: 1 }];
    expect([0, 0.5, 1].map((t) => kitAt(ruin, t).get('burn-house'))).toEqual([1, 1, 1]);
  });
});

describe('sinkFade', () => {
  it('stays whole while the part goes under, then fades to nothing', () => {
    expect([0, 0.25, 0.5].map(sinkFade)).toEqual([1, 1, 1]);
    expect(sinkFade(0.75)).toBeCloseTo(0.5, 6);
    expect(sinkFade(1)).toBe(0);
  });
});

// At most one fire light a kit (#254): where it stands and how bright, from every fire at once.
describe('fireLightAt', () => {
  const hearth = { intensity: 3, reach: 3.2, at: { x: -4, y: 1, z: 0 } };
  const fire = (x: number, amount: number) => ({ amount, at: { x, y: 1, z: 0 } });

  it('is the hearth\'s own light where nothing burns, so a kit without parts is as it was', () => {
    expect(fireLightAt(hearth, [])).toEqual(hearth);
    expect(fireLightAt(hearth, [fire(2, 0), fire(5, 0)])).toEqual(hearth);
  });

  it('is out where there is no hearth and nothing burns', () => {
    expect(fireLightAt(undefined, [])).toBeUndefined();
    expect(fireLightAt(undefined, [fire(2, 0)])).toBeUndefined();
  });

  it('stands at the one fire burning, as bright as it burns', () => {
    const at = fireLightAt(undefined, [fire(2, 0.5), fire(5, 0)])!;
    expect(at.at).toEqual({ x: 2, y: 1, z: 0 });
    expect(at.intensity).toBeCloseTo(0.5 * BURN_LIGHT, 6);
    expect(at.reach).toBeCloseTo(BURN_REACH, 6);
  });

  it('is as bright as the largest fire, and stands by it', () => {
    const at = fireLightAt(undefined, [fire(0, 1), fire(6, 0.25)])!;
    expect(at.intensity).toBe(BURN_LIGHT);
    expect(at.at.x).toBeLessThan(0.2);
  });

  it('stands between two equal fires and reaches both', () => {
    const at = fireLightAt(undefined, [fire(-3, 1), fire(3, 1)])!;
    expect(at.at.x).toBeCloseTo(0, 6);
    expect(at.reach).toBeCloseTo(BURN_REACH + 3, 6);
  });

  it('never jumps as one fire overtakes another', () => {
    let last: number | undefined;
    for (let i = 0; i <= 1000; i++) {
      const u = i / 1000;
      const x = fireLightAt(hearth, [fire(0, 1 - u), fire(6, u)])!.at.x;
      if (last !== undefined) expect(Math.abs(x - last)).toBeLessThan(0.05);
      last = x;
    }
    // The hearth still burns at the end, and pulls with its own strength.
    expect(last).toBeCloseTo((3 * -4 + BURN_LIGHT * 6) / (3 + BURN_LIGHT), 6);
  });
});

describe('sinkMatrix', () => {
  const pivot = new THREE.Vector3(2, 0.5, -3);
  const to = (amount: number, x: number, y: number, z: number) =>
    new THREE.Vector3(x, y, z).applyMatrix4(sinkMatrix('sink-wall-lower', pivot, 0.8, amount));

  it('leaves a part where it was built at 0', () => {
    expect(to(0, 3, 1.3, -2).distanceTo(new THREE.Vector3(3, 1.3, -2))).toBeLessThan(1e-9);
  });

  it('takes its foot down by its height and leans it about that foot at 1', () => {
    expect(to(1, 2, 0.5, -3).distanceTo(new THREE.Vector3(2, -0.3, -3))).toBeLessThan(1e-9);
    // a point straight above the foot tips by the tilt
    const up = to(1, 2, 1.5, -3).sub(to(1, 2, 0.5, -3));
    expect(up.angleTo(new THREE.Vector3(0, 1, 0))).toBeCloseTo(SINK_TILT, 9);
  });

  it('leans each part its own way, the same every time', () => {
    const lean = (name: string) => new THREE.Vector3(0, 1, 0).applyMatrix4(sinkMatrix(name, new THREE.Vector3(), 0, 1));
    expect(lean('sink-breach-low').distanceTo(lean('sink-breach-low'))).toBe(0);
    expect(lean('sink-breach-low').distanceTo(lean('sink-wall-lower'))).toBeGreaterThan(0.01);
  });
});
