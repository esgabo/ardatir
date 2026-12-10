// Shaders are compiled while the loading card is up (docs/DESIGN.md §3.7), so the first second of
// a scene does not stutter.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Warmer, WARM_CAP_MS } from '../src/scene/warmUp';
import type { Stage } from '../src/scene/stage';

function setup() {
  const log: string[] = [];
  let compiled!: () => void;
  const compiling = new Promise<void>((r) => { compiled = r; });
  const stage = {
    scene: {}, camera: {},
    resize: (w: number, h: number) => log.push(`resize ${w}x${h}`),
    update: (t: number) => log.push(`update ${t}`),
    dispose: () => log.push('dispose'),
  } as unknown as Stage;
  const compileAsync = vi.fn(() => { log.push('compile'); return compiling; });
  return { log, stage, compiled, compileAsync, warmer: new Warmer({ compileAsync }) };
}
const shot = { width: 800, height: 600, t: 0.45 };
const tick = () => new Promise((r) => setTimeout(r));

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('warming a stage up', () => {
  it('compiles it as it will first be seen: sized, at its moment', async () => {
    const s = setup();
    const warm = s.warmer.warm(s.stage, shot);
    expect(s.log).toEqual(['resize 800x600', 'update 0.45', 'compile']);
    expect(s.compileAsync).toHaveBeenCalledWith(s.stage.scene, s.stage.camera);
    s.compiled();
    await warm;
  });

  it('a stage dropped while compiling is disposed only when that has finished', async () => {
    // three r170 throws from a timer if a material is disposed while compileAsync still polls it.
    const s = setup();
    void s.warmer.warm(s.stage, shot);
    s.warmer.discard(s.stage);
    await tick();
    expect(s.log).not.toContain('dispose');
    s.compiled();
    await tick();
    expect(s.log).toContain('dispose');
  });

  it('a stage that is done compiling, or never was, is disposed at once', async () => {
    const s = setup();
    const warm = s.warmer.warm(s.stage, shot);
    s.compiled();
    await warm;
    await tick();
    s.warmer.discard(s.stage);
    expect(s.log).toContain('dispose');

    const cold = setup();
    cold.warmer.discard(cold.stage);
    expect(cold.log).toEqual(['dispose']);
  });

  it('a compile that never finishes does not hold the scene back', async () => {
    vi.useFakeTimers();
    const s = setup();
    let done = false;
    void s.warmer.warm(s.stage, shot).then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(WARM_CAP_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
  });

  it('a compile that fails is no error: the scene compiles as it is drawn, as before', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = setup();
    s.compileAsync.mockImplementation(() => { throw new Error('context lost'); });
    await expect(s.warmer.warm(s.stage, shot)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });
});

describe('warming what only a later moment shows', () => {
  it('compiles again with it on, takes it off at once, and waits for both', async () => {
    const s = setup();
    s.stage.rehearse = () => { s.log.push('on'); return () => s.log.push('off'); };
    let done = false;
    void s.warmer.warm(s.stage, shot).then(() => { done = true; });
    expect(s.log).toEqual(['resize 800x600', 'update 0.45', 'compile', 'on', 'compile', 'off']);
    await tick();
    expect(done).toBe(false);
    s.compiled();
    await tick();
    expect(done).toBe(true);
  });
});
