import { describe, expect, it } from 'vitest';
import { whenSettled, whenShown } from '../src/scene/ready';

/** A load we can finish by hand. */
function load() {
  let done!: () => void, fail!: (e: Error) => void;
  const promise = new Promise<void>((res, rej) => { done = res; fail = rej; });
  return { promise, done, fail };
}

/** Whether `p` has resolved by the time everything already queued has run. */
async function settled(p: Promise<void>): Promise<boolean> {
  let yes = false;
  void p.then(() => { yes = true; });
  await new Promise((r) => setTimeout(r, 0));
  return yes;
}

describe('whenSettled', () => {
  it('whenSettled waits for every load', async () => {
    const a = load(), b = load();
    const ready = whenSettled([a.promise, b.promise]);
    a.done();
    expect(await settled(ready)).toBe(false);
    b.done();
    expect(await settled(ready)).toBe(true);
  });

  it('a load that fails still settles it', async () => {
    const a = load(), b = load();
    const ready = whenSettled([a.promise, b.promise]);
    a.fail(new Error('no model'));
    expect(await settled(ready)).toBe(false); // the others are still on their way
    b.done();
    await expect(ready).resolves.toBeUndefined();
  });

  it('no loads settle at once', async () => {
    expect(await settled(whenSettled([]))).toBe(true);
  });
});

describe('whenShown', () => {
  /** A router we drive by hand: what is on screen, and whether something is on its way in. */
  function router() {
    const r = { stage: undefined as { ready?: Promise<void> } | undefined, loading: false };
    return Object.assign(r, { ready: () => whenShown(() => r.stage, () => r.loading, () => new Promise((ok) => setTimeout(ok, 1))) });
  }
  const later = () => new Promise((r) => setTimeout(r, 10));
  const watch = (p: Promise<void>) => { const w = { done: false }; void p.then(() => { w.done = true; }); return w; };

  it('waits for the first stage', async () => {
    const r = router();
    const w = watch(r.ready());
    await later();
    expect(w.done).toBe(false);
    r.stage = { ready: Promise.resolve() };
    await later();
    expect(w.done).toBe(true);
  });

  it('waits for the stage on its way, not the whole one still on screen', async () => {
    const r = router();
    r.stage = { ready: Promise.resolve() }; // roast-mutton, ready
    const w = watch(r.ready());
    r.loading = true; // the hash changed just now: the router hears it before we look
    await later();
    expect(w.done).toBe(false);
    const next = load();
    r.stage = { ready: next.promise };
    r.loading = false;
    await later();
    expect(w.done).toBe(false);
    next.done();
    await later();
    expect(w.done).toBe(true);
  });

  it('follows a stage that was replaced while it waited', async () => {
    const r = router();
    const first = load(), second = load();
    r.stage = { ready: first.promise };
    const w = watch(r.ready());
    await later();
    r.stage = { ready: second.promise };
    first.done();
    await later();
    expect(w.done).toBe(false);
    second.done();
    await later();
    expect(w.done).toBe(true);
  });
});
