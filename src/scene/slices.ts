// Work too long for one turn of the main thread, done a slice at a time, so the page can still
// paint and answer meanwhile (the world's terrain behind its loading card, docs/DESIGN.md §3.7).

/** How long a slice runs before the page gets a turn: under a frame, with room to draw it. */
const SLICE_MS = 10;

/**
 * Give the page a turn. A message, not a timer or a frame: a nested timer is held back 4 ms each
 * time, and frames stop in a hidden tab, where the work should still finish.
 */
function turn(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => { port1.close(); resolve(); };
    port2.postMessage(null);
  });
}

export interface SliceOptions {
  budgetMs?: number;
  now?: () => number;
  pause?: () => Promise<unknown>;
  /** Asked after each pause: true drops the work, and the result is undefined. */
  cancelled?: () => boolean;
}

/** Run `steps` to its end, pausing whenever a slice's time is spent. */
export async function inSlices<T>(
  steps: Generator<void, T, void>,
  { budgetMs = SLICE_MS, now = () => performance.now(), pause = turn, cancelled }: SliceOptions = {},
): Promise<T | undefined> {
  let since = now();
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
    if (now() - since < budgetMs) continue;
    await pause();
    if (cancelled?.()) { steps.return(undefined as T); return undefined; }
    since = now();
  }
}

/**
 * `inSlices`, shared: a second asker for the same `key` waits for the build under way instead of
 * starting it again (a language changed while the world's terrain was being built). `cancelled` is
 * the first asker's, and so must say that nobody wants the build any more, not only that its own
 * load has been overtaken.
 */
export function onceInSlices<T>(
  under: Map<string, Promise<T | undefined>>, key: string, steps: () => Generator<void, T, void>, options: SliceOptions = {},
): Promise<T | undefined> {
  let build = under.get(key);
  if (!build) {
    const { cancelled } = options;
    build = inSlices(steps(), {
      ...options,
      // Forgotten at once when dropped: a later asker must never join a build that is already dead.
      cancelled: cancelled && (() => { const drop = cancelled(); if (drop) under.delete(key); return drop; }),
    }).then((built) => {
      if (built !== undefined) under.delete(key);
      return built;
    }, (e) => { under.delete(key); throw e; });
    under.set(key, build);
  }
  return build;
}
