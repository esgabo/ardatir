// The wait for a staged scene (docs/DESIGN.md §3.7): when the loading card shows, how long it
// stays, and how far its gold thread is drawn. Pure; loadingCard.ts puts it on the page.

import { index } from './chronicle';
import type { EventSummary, Lang, PayloadFile } from './data/types';
import { foretoldParts, isForetold } from './foretold';
import { honestDate } from './format';
import { t as ui, tr } from './i18n';

/** Ready sooner than this and no card shows: a cached revisit goes straight to the scene. */
export const SHOW_AFTER_MS = 300;
/** A card that has come up stays at least this long, so it never flickers past unread. */
export const STAY_MS = 700;
/** How long the card takes to leave, with the scene coming up under it. */
export const LEAVE_MS = 500;
/** However little has arrived by now, the card leaves and the placeholders stand in. */
export const GIVE_UP_MS = 20_000;

export interface LoadingState {
  /** Milliseconds since the load began. `shownAtMs` and `leftAtMs` are on the same clock. */
  sinceMs: number;
  /** What the scene is waiting for; a file is done when it has arrived or failed. */
  files: readonly { bytes: number; done: boolean }[];
  ready: boolean;
  /** When the card came up, if it has. */
  shownAtMs?: number;
  /** When it began to leave, if it has. */
  leftAtMs?: number;
}

export interface LoadingView {
  phase: 'hidden' | 'card' | 'leaving' | 'done';
  /** Bytes done over bytes wanted, 0 → 1; null when there is nothing to count. */
  progress: number | null;
}

export function loadingView({ sinceMs, files, ready, shownAtMs, leftAtMs }: LoadingState): LoadingView {
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  const progress = total > 0 ? files.reduce((sum, f) => sum + (f.done ? f.bytes : 0), 0) / total : null;
  return { phase: phaseOf(), progress };

  function phaseOf(): LoadingView['phase'] {
    if (leftAtMs !== undefined) return sinceMs - leftAtMs < LEAVE_MS ? 'leaving' : 'done';
    const over = ready || sinceMs >= GIVE_UP_MS;
    if (shownAtMs !== undefined) return over && sinceMs - shownAtMs >= STAY_MS ? 'leaving' : 'card';
    if (over) return 'done';
    return sinceMs < SHOW_AFTER_MS ? 'hidden' : 'card';
  }
}

/**
 * The files of an event the card waits for, each marked done when its load settles. `loads` is what
 * the stage says it is fetching (Stage.loads), by the payload's `src`; a file it does not fetch has
 * nothing to wait for. Recordings are left out: they are not part of the scene being whole.
 */
export function trackFiles(payload: readonly PayloadFile[], loads: ReadonlyMap<string, Promise<unknown>>): LoadingState['files'] {
  return payload.filter((p) => p.kind !== 'recording').map((p) => {
    const load = loads.get(p.src);
    const file = { bytes: p.bytes, done: !load };
    const done = () => { file.done = true; };
    void load?.then(done, done);
    return file;
  });
}

/** What the title card says of an event: all of it from index.json, so the card needs nothing fetched. */
export interface CardText {
  title: string;
  /** '' for an event that has no place (the Music before the world). */
  place: string;
  /** The honest date in the event card's words; for what is foretold, who foretold it. */
  date: string;
  /** The summary's first sentence. */
  line: string;
  /** "Foretold", on what is prophecy and not history (docs/DESIGN.md §4.8). */
  badge?: string;
}

export function eventCardText(e: EventSummary, L: Lang): CardText {
  const foretold = isForetold(e);
  return {
    title: tr(e.title, L),
    place: tr(index.places.find((p) => p.id === e.place)?.name, L),
    date: foretold ? foretoldParts(e, L).by : honestDate(e, L),
    line: firstSentence(tr(e.summary, L)),
    ...foretold && { badge: ui('foretold', L) },
  };
}

/** Up to the first full stop that a new sentence follows: "T.A. 2941" is not the end of one. */
export function firstSentence(text: string): string {
  const end = /[.!?…]["”»’)]?(?=\s+["“«‘(]?[\p{Lu}¿¡]|\s*$)/u.exec(text);
  return (end ? text.slice(0, end.index + end[0].length) : text).trim();
}
