// The world's terrain is built in slices, so the loading card can come up and draw while it is
// (docs/DESIGN.md §3.7): the same land, a little at a time.

import { describe, expect, it } from 'vitest';
import { buildTerrain, terrainSteps } from '../src/scene/mapTerrain';
import { inSlices, onceInSlices } from '../src/scene/slices';
import { FIXTURE_GEOGRAPHY as geo } from './fixtures/mapGeography';

/** A job of `n` steps, each costing 5 ms on a clock moved by hand. */
function job(n: number) {
  let time = 0, done = 0, yields = 0, closed = false;
  function* steps(): Generator<void, string, void> {
    try {
      for (let i = 0; i < n; i++) { time += 5; done++; yield; }
      return 'built';
    } finally { closed = true; }
  }
  return {
    steps: steps(),
    opts: { budgetMs: 12, now: () => time, pause: async () => { yields++; } },
    get done() { return done; }, get yields() { return yields; }, get closed() { return closed; },
  };
}

describe('a job done in slices', () => {
  it('pauses each time its budget is spent, and gives back the result', async () => {
    const j = job(10);
    await expect(inSlices(j.steps, j.opts)).resolves.toBe('built');
    expect(j.done).toBe(10);
    expect(j.yields).toBe(3); // 5 ms steps against 12 ms: a pause after every third
  });

  it('stops when what it was for is no longer wanted', async () => {
    const j = job(10);
    await expect(inSlices(j.steps, { ...j.opts, cancelled: () => j.yields > 0 })).resolves.toBeUndefined();
    expect(j.done).toBe(3);
    expect(j.closed).toBe(true);
  });
});

describe('the terrain in steps', () => {
  it('yields along the way and builds the same land as all at once', () => {
    const steps = terrainSteps(geo, { cell: 4 });
    let pauses = 0;
    let next = steps.next();
    while (!next.done) { pauses++; next = steps.next(); }
    const whole = buildTerrain(geo, { cell: 4 });
    expect(pauses).toBeGreaterThan(10); // often enough that no slice is long
    expect(next.value.triangles).toBe(whole.triangles);
    expect(Array.from(next.value.positions)).toEqual(Array.from(whole.positions));
    expect(Array.from(next.value.colors)).toEqual(Array.from(whole.colors));
  });
});

// A language change mid-build asks for the same terrain again: it must not start over (review of #186).
describe('one build for everyone who asks', () => {
  it('a second asker waits for the build under way instead of starting it again', async () => {
    const under = new Map<string, Promise<string | undefined>>();
    const j = job(10);
    let started = 0;
    const steps = () => { started++; return j.steps; };
    const first = onceInSlices(under, 'land', steps, j.opts);
    const second = onceInSlices(under, 'land', steps, j.opts);
    await expect(Promise.all([first, second])).resolves.toEqual(['built', 'built']);
    expect(started).toBe(1);
    expect(j.done).toBe(10);
    expect(under.size).toBe(0);
  });

  it('a build nobody wants is dropped, and asked for again it starts afresh', async () => {
    const under = new Map<string, Promise<string | undefined>>();
    const dropped = job(10);
    let unwanted = false;
    const first = onceInSlices(under, 'land', () => dropped.steps, {
      ...dropped.opts, pause: async () => { unwanted = true; }, cancelled: () => unwanted,
    });
    await expect(first).resolves.toBeUndefined();
    expect(dropped.closed).toBe(true);
    const again = job(10);
    await expect(onceInSlices(under, 'land', () => again.steps, again.opts)).resolves.toBe('built');
  });

  it('is forgotten the moment it is dropped, so nobody can join a dead build', async () => {
    const under = new Map<string, Promise<string | undefined>>();
    const j = job(10);
    let held: number | undefined;
    void onceInSlices(under, 'land', () => j.steps, {
      ...j.opts, cancelled: () => { queueMicrotask(() => { held = under.size; }); return true; },
    });
    await new Promise((r) => setTimeout(r));
    expect(held).toBe(0);
  });
});
