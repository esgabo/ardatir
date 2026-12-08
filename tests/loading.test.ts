import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadIndex } from '../src/chronicle';
import type { ContentIndex, EventSummary } from '../src/data/types';
import { eventCardText, loadingView, mapCardText, mapSteps, tellingCardText, trackFiles, type LoadingState } from '../src/loading';

const state = (s: Partial<LoadingState>): LoadingState => ({ sinceMs: 0, files: [], ready: false, ...s });
const phase = (s: Partial<LoadingState>) => loadingView(state(s)).phase;

describe('the loading card', () => {
  it('no card when ready within 300 ms', () => {
    expect(phase({ sinceMs: 0 })).toBe('hidden');
    expect(phase({ sinceMs: 299 })).toBe('hidden');
    expect(phase({ sinceMs: 120, ready: true })).toBe('done');
    expect(phase({ sinceMs: 299, ready: true })).toBe('done');
    // Still not whole at 300 ms: the card comes up.
    expect(phase({ sinceMs: 300 })).toBe('card');
  });

  it('a card once shown stays 700 ms', () => {
    expect(phase({ sinceMs: 310, shownAtMs: 300, ready: true })).toBe('card');
    expect(phase({ sinceMs: 999, shownAtMs: 300, ready: true })).toBe('card');
    expect(phase({ sinceMs: 1000, shownAtMs: 300, ready: true })).toBe('leaving');
    // Then it leaves over 500 ms.
    expect(phase({ sinceMs: 1499, shownAtMs: 300, leftAtMs: 1000, ready: true })).toBe('leaving');
    expect(phase({ sinceMs: 1500, shownAtMs: 300, leftAtMs: 1000, ready: true })).toBe('done');
  });

  it('a card that has not been shown long enough waits, ready or not', () => {
    // A card put up late (a busy main thread) still stays its 700 ms.
    expect(phase({ sinceMs: 2000, shownAtMs: 1900, ready: true })).toBe('card');
  });

  it('after 20 s the card leaves without ready', () => {
    expect(phase({ sinceMs: 19_999, shownAtMs: 300 })).toBe('card');
    expect(phase({ sinceMs: 20_000, shownAtMs: 300 })).toBe('leaving');
    expect(phase({ sinceMs: 20_500, shownAtMs: 300, leftAtMs: 20_000 })).toBe('done');
    // Never shown at all (a tab in the background): there is nothing to leave.
    expect(phase({ sinceMs: 20_000 })).toBe('done');
  });

  it('progress weights files by bytes', () => {
    const files = [{ bytes: 300, done: true }, { bytes: 100, done: false }, { bytes: 600, done: false }];
    expect(loadingView(state({ files })).progress).toBe(0.3);
    expect(loadingView(state({ files: files.map((f) => ({ ...f, done: true })) })).progress).toBe(1);
  });

  it('no progress without files', () => {
    expect(loadingView(state({ files: [] })).progress).toBeNull();
    // Files of no size say nothing either: never a division by zero.
    expect(loadingView(state({ files: [{ bytes: 0, done: true }] })).progress).toBeNull();
  });
});

describe('what the thread is drawn from', () => {
  const payload = [
    { src: 'data/models/kits/shire.glb', bytes: 400, kind: 'set' as const },
    { src: 'data/models/characters/bilbo.glb', bytes: 100, kind: 'model' as const },
    { src: 'data/audio/x/en.mp3', bytes: 900, kind: 'recording' as const },
  ];

  it('a failed file counts as done', async () => {
    const files = trackFiles(payload, new Map<string, Promise<unknown>>([
      ['data/models/kits/shire.glb', Promise.reject(new Error('404'))],
      ['data/models/characters/bilbo.glb', new Promise(() => {})],
    ]));
    expect(loadingView(state({ files })).progress).toBe(0);
    await new Promise((r) => setTimeout(r));
    expect(loadingView(state({ files })).progress).toBe(0.8);
  });

  it('a recording is not waited for, and a file the stage does not fetch is already done', () => {
    const files = trackFiles(payload, new Map([['data/models/kits/shire.glb', new Promise(() => {})]]));
    expect(files.map((f) => [f.bytes, f.done])).toEqual([[400, false], [100, true]]);
  });
});

describe("a map's thread", () => {
  const progress = (files: LoadingState['files']) => loadingView(state({ files })).progress;

  it("a map's progress counts the terrain build as a step", () => {
    const steps = mapSteps(false);
    expect(progress(steps.files)).toBe(0);
    steps.done('geography');
    expect(progress(steps.files)).toBe(0.5); // fetched, but the land is not there yet
    steps.done('terrain');
    expect(progress(steps.files)).toBe(1);
  });

  it('a telling has its arc to fetch as well', () => {
    const steps = mapSteps(true);
    steps.done('telling');
    steps.done('geography');
    expect(progress(steps.files)).toBeCloseTo(2 / 3);
    steps.done('terrain');
    expect(progress(steps.files)).toBe(1);
  });
});

describe("the card's words", () => {
  const places = [{ id: 'bag-end', name: { en: 'Bag End', es: 'Bolsón Cerrado' } }];
  const party = {
    id: 'unexpected-party', age: 'third-age', place: 'bag-end',
    title: { en: 'An Unexpected Party', es: 'Una fiesta inesperada' },
    summary: { en: 'Gandalf marks the door. Thirteen dwarves arrive.', es: 'Gandalf marca la puerta. Llegan trece enanos.' },
    when: { start: { age: 'third-age', year: 2941, month: 4, day: 26 }, precision: 'day' },
  } as unknown as EventSummary;

  beforeAll(async () => {
    const ages = [
      { id: 'third-age', order: 6, name: { en: 'Third Age', es: 'Tercera Edad' }, abbr: { en: 'T.A.', es: 'T.E.' }, summary: { en: '' } },
      { id: 'foretold', order: 9, foretold: true, name: { en: 'Foretold', es: 'Lo anunciado' }, summary: { en: '' } },
    ];
    const ix = { ages, characters: [{ id: 'mandos', name: { en: 'Mandos' } }], places, arcs: [], events: [] } as unknown as ContentIndex;
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ix }));
    await loadIndex();
    vi.unstubAllGlobals();
  });

  // Variant B (#190): quieter. The card is the title alone; the story's first words come after it.
  it('the title alone, in the reading language', () => {
    expect(eventCardText(party, 'en')).toEqual({ title: 'An Unexpected Party' });
    expect(eventCardText(party, 'es')).toEqual({ title: 'Una fiesta inesperada' });
  });

  it('what is foretold still says so on the card', () => {
    const end = { id: 'x', age: 'foretold', foretoldBy: 'mandos', title: { en: 'The Last Battle' }, summary: { en: 'Morgoth returns.' } };
    expect(eventCardText(end as unknown as EventSummary, 'en')).toEqual({ title: 'The Last Battle', badge: 'Foretold' });
  });

  it("a map's and a telling's card are their names alone", () => {
    expect(mapCardText('middle-earth', 'es')).toEqual({ title: 'Tierra Media' });
    expect(tellingCardText({ title: { en: 'The Quest of Erebor' } }, 'en')).toEqual({ title: 'The Quest of Erebor' });
  });
});
