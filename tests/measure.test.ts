// The device is measured behind the loading card (docs/DESIGN.md §9.1): a few frames timed where
// nobody sees them, and a lower quality put on at once when they are slow.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { lowerRender, MEASURED_FRAMES, measureFrames, PRIMING_FRAMES } from '../src/scene/measure';
import { QUALITY } from '../src/scene/quality';

/** A device that takes `ms` to draw, on a clock that also runs between frames. */
function device(ms: (frame: number) => number) {
  let time = 0, drawn = 0;
  return {
    get drawn() { return drawn; },
    opts: {
      draw: () => { time += ms(drawn++); },
      nextFrame: async () => { time += 1000; },
      now: () => time,
      covered: () => true,
    },
  };
}

describe('measuring a device', () => {
  it('times the drawing alone, after the frames that upload the scene', async () => {
    const d = device((i) => (i < PRIMING_FRAMES ? 900 : 40));
    const frames = await measureFrames(d.opts);
    expect(frames).toEqual(Array.from({ length: MEASURED_FRAMES }, () => 40));
    expect(MEASURED_FRAMES).toBe(24);
    expect(d.drawn).toBe(PRIMING_FRAMES + MEASURED_FRAMES);
  });

  it('gives up, saying nothing, once the stage can be seen', async () => {
    const d = device(() => 40);
    expect(await measureFrames({ ...d.opts, covered: () => d.drawn < 10 })).toBeUndefined();
    expect(d.drawn).toBe(10);
  });

  it('draws nothing at all on a stage that is not covered', async () => {
    const d = device(() => 40);
    expect(await measureFrames({ ...d.opts, covered: () => false })).toBeUndefined();
    expect(d.drawn).toBe(0);
  });
});

/** A stage as the quality sees it: one sun that casts a shadow, and one soft light that does not. */
function lit(shadowMap: number) {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowMap, shadowMap);
  let disposed = false;
  sun.shadow.map = { dispose: () => { disposed = true; } } as unknown as THREE.WebGLRenderTarget;
  const soft = new THREE.DirectionalLight();
  scene.add(sun, soft);
  return { scene, sun, soft, get disposed() { return disposed; } };
}

function renderer() {
  const r = { ratio: 2, shadowMap: { enabled: true }, setPixelRatio: (v: number) => { r.ratio = v; } };
  return r;
}

describe('a lower quality, put on at once', () => {
  it('lowers the pixel ratio and has the shadow map made again at its new size', () => {
    const r = renderer(), s = lit(2048);
    lowerRender(r, [s.scene], QUALITY.medium, 3);
    expect(r.ratio).toBe(1.5);
    expect(r.shadowMap.enabled).toBe(true);
    expect(s.sun.shadow.mapSize.x).toBe(1024);
    expect(s.disposed).toBe(true);
    expect(s.sun.shadow.map).toBeNull();
    expect(s.soft.castShadow).toBe(false);
  });

  it('never asks for more pixels than the screen has', () => {
    const r = renderer();
    lowerRender(r, [], QUALITY.medium, 1);
    expect(r.ratio).toBe(1);
  });

  it('takes the shadows off the lights too, so three.js compiles its materials without them', () => {
    const r = renderer(), s = lit(1024), old = lit(1024);
    lowerRender(r, [s.scene, old.scene], QUALITY.low, 3);
    expect(r.ratio).toBe(1);
    expect(r.shadowMap.enabled).toBe(false);
    expect([s.sun.castShadow, old.sun.castShadow]).toEqual([false, false]);
    expect(s.disposed).toBe(true);
  });
});
