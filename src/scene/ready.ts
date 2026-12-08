/**
 * Resolves when every load has finished, whether it worked or not: what a stage's `ready` is made
 * of. A failed load leaves its placeholder on the stage, so the scene is as whole as it will get.
 */
export function whenSettled(loads: readonly Promise<unknown>[]): Promise<void> {
  return Promise.allSettled(loads).then(() => {});
}
