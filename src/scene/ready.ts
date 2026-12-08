/**
 * Resolves when every load has finished, whether it worked or not: what a stage's `ready` is made
 * of. A failed load leaves its placeholder on the stage, so the scene is as whole as it will get.
 */
export function whenSettled(loads: readonly Promise<unknown>[]): Promise<void> {
  return Promise.allSettled(loads).then(() => {});
}

/** Long enough for a hash changed just now to have reached the router. */
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 30));

/**
 * Resolves when what was asked for is on screen and whole (`window.ardatir.ready()`): nothing is on
 * its way in, and the stage there has settled and is still the one there. The stage on screen while
 * the next one loads is whole too, which is why asking it alone answers too soon (review of #182).
 */
export async function whenShown(
  current: () => { ready?: Promise<void> } | undefined,
  loading: () => boolean,
  tick: () => Promise<unknown> = pause,
): Promise<void> {
  for (;;) {
    await tick();
    const stage = current();
    if (!stage || loading()) continue;
    await stage.ready;
    if (stage === current() && !loading()) return;
  }
}
