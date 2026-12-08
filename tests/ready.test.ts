import { describe, expect, it } from 'vitest';
import { whenSettled } from '../src/scene/ready';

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
