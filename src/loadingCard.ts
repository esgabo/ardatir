// The title card while a staged event, a map or a telling loads (docs/DESIGN.md §3.7): what we
// already know of it, and a gold thread drawn to what has arrived. loading.ts decides when; this is
// the page.

import { h } from './dom';
import { loadingView, SHOW_AFTER_MS, type CardText, type LoadingState } from './loading';

/** One load's hold on the card. */
export interface Loading {
  /** The card is on the page, over whatever is under it: the clock waits. */
  readonly up: boolean;
  /** How long it has been up; undefined when there is no card, or it is on its way out. */
  shownFor(): number | undefined;
  /** What the thread is drawn from, for a load that knows before its stage is built (a map's steps). */
  counts(files: LoadingState['files']): void;
  /** More is known of what is coming (a telling's first passage): the card says it. */
  say(text: CardText): void;
  /** The stage is built: the files its thread is drawn from, and when it will be whole. */
  built(files: LoadingState['files'], ready: Promise<void> | undefined): void;
  /** Resolves when the new stage belongs on screen (the card about to leave, or none was needed), or this load was dropped. */
  readonly reveal: Promise<void>;
  /** Resolves when this load has no card on the page any more. */
  readonly gone: Promise<void>;
  /** Take the card off at once: the visitor went elsewhere. */
  cancel(): void;
}

/** Stops the load that has the card now, so a newer one takes it over without it blinking away. */
let release: (() => void) | undefined;

function clear(root: HTMLElement): void {
  root.hidden = true;
  root.className = 'loading';
  root.replaceChildren();
}

/** Start waiting for a scene. `onShow` is called if and when the card comes up. */
export function openLoading(root: HTMLElement, text: CardText, onShow: () => void): Loading {
  // A card still waiting is handed on; one already fading out is finished with, and this load
  // starts afresh (a cached scene then shows nothing).
  const takeOver = !root.hidden && !root.classList.contains('leaving');
  release?.();
  if (!takeOver) clear(root);

  const start = performance.now();
  const state: LoadingState = { sinceMs: 0, files: [], ready: false };
  let built = false, leaving = false, over = false, up = false, drawn = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let thread: HTMLElement | undefined;
  let words = text;
  const title = h('h2', { class: 'ld-title' }), meta = h('p', { class: 'ld-meta' }), line = h('p', { class: 'ld-line' });
  let reveal!: () => void, gone!: () => void;
  const revealed = new Promise<void>((r) => { reveal = r; });
  const left = new Promise<void>((r) => { gone = r; });

  const stop = () => {
    over = true;
    up = false;
    clearTimeout(timer);
    reveal();
    gone();
  };
  function show(): void {
    state.shownAtMs = state.sinceMs;
    up = true;
    thread = h('div', { class: 'ld-thread', 'aria-hidden': 'true' }, h('i'));
    write();
    // Taking the card over, it is already opaque: fading in again would flash the view under it.
    root.className = takeOver ? 'loading instant' : 'loading';
    root.replaceChildren(h('div', { class: 'ld-box' }, title, thread, meta, line));
    root.hidden = false;
    onShow();
  }

  /** The card's words, into the same elements: only a line that was not there yet rises in. */
  function write(): void {
    title.textContent = words.title;
    meta.replaceChildren(...[
      words.badge && h('span', { class: 'foretold-badge' }, words.badge),
      words.place && h('span', {}, words.place),
      words.place && words.date && h('span', { class: 'ld-mark', 'aria-hidden': 'true' }),
      words.date && h('span', {}, words.date),
    ].filter((n): n is HTMLElement => !!n));
    meta.hidden = !meta.childElementCount;
    line.textContent = words.line;
    line.hidden = !words.line;
  }

  /** The thread only ever grows: it is what has arrived, never a guess that creeps on its own. */
  function draw(progress: number | null): void {
    if (!thread) return;
    thread.style.visibility = progress === null ? 'hidden' : '';
    drawn = Math.max(drawn, progress ?? 0);
    thread.style.setProperty('--p', String(drawn));
    thread.classList.toggle('near', drawn >= 0.9);
  }

  function leave(): void {
    leaving = true;
    reveal(); // the new stage goes on now, under the card
    // …and the card starts to fade once that stage has drawn a frame, so the first frame's work
    // does not eat the fade.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (over) return;
      state.leftAtMs = performance.now() - start;
      root.classList.add('leaving');
      tick();
    }));
  }

  function tick(): void {
    clearTimeout(timer);
    if (over) return;
    state.sinceMs = performance.now() - start;
    const view = loadingView(state);
    draw(view.progress);
    // Never leave before there is a stage to show, however long the wait has been.
    if (view.phase === 'card' || (!built && view.phase !== 'hidden')) {
      if (state.shownAtMs === undefined) { show(); draw(view.progress); }
    } else if (view.phase === 'leaving') {
      if (!leaving) leave();
    } else if (view.phase === 'done') {
      if (up) clear(root);
      stop();
      return;
    }
    timer = setTimeout(tick, up ? 100 : Math.max(16, SHOW_AFTER_MS - state.sinceMs));
  }

  release = stop;
  if (takeOver) show(); // the card is already up for what the visitor was waiting for before
  tick();

  return {
    get up() { return up; },
    shownFor() { return up && !leaving ? performance.now() - start - state.shownAtMs! : undefined; },
    counts(files) { state.files = files; tick(); },
    say(next) { words = next; write(); },
    built(files, ready) {
      built = true;
      state.files = files;
      const whole = () => { state.ready = true; tick(); };
      if (ready) { void ready.then(whole); tick(); } else whole();
    },
    reveal: revealed,
    gone: left,
    cancel() {
      if (over) return;
      clear(root);
      stop();
    },
  };
}
