import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadIndex } from '../src/chronicle';
import type { ArcDetail, ContentIndex, EventSummary, LocalizedText } from '../src/data/types';
import { eventCardText, firstSentence, loadingView, mapCardText, mapSteps, tellingCardText, trackFiles, type LoadingState } from '../src/loading';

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

  it('the title, the place, the honest date and the first sentence, in the reading language', () => {
    expect(eventCardText(party, 'en')).toEqual({
      title: 'An Unexpected Party', place: 'Bag End', date: '26 April, T.A. 2941', line: 'Gandalf marks the door.',
    });
    expect(eventCardText(party, 'es')).toEqual({
      title: 'Una fiesta inesperada', place: 'Bolsón Cerrado', date: '26 de abril, T.E. 2941', line: 'Gandalf marca la puerta.',
    });
  });

  it('what is foretold says so on the card too, in the event card\'s words', () => {
    const end = { id: 'x', age: 'foretold', foretoldBy: 'mandos', title: { en: 'The Last Battle' }, summary: { en: 'Morgoth returns.' } };
    expect(eventCardText(end as unknown as EventSummary, 'en')).toEqual({
      title: 'The Last Battle', place: '', date: 'Foretold by Mandos, not told as history.', line: 'Morgoth returns.', badge: 'Foretold',
    });
  });

  it('a map: its name, and the year in words', () => {
    const moment = { age: 'third-age', date: { age: 'third-age', year: 2941 } };
    expect(mapCardText('middle-earth', moment, 'en')).toEqual({ title: 'Middle-earth', place: '', date: '2941, Third Age', line: '' });
    expect(mapCardText('middle-earth', moment, 'es')).toEqual({ title: 'Tierra Media', place: '', date: '2941, Tercera Edad', line: '' });
    // A map opened on an age and no year says the age; opened on nothing, only its name.
    expect(mapCardText('middle-earth', { age: 'third-age' }, 'en').date).toBe('Third Age');
    expect(mapCardText('beleriand', undefined, 'en')).toEqual({ title: 'Beleriand', place: '', date: '', line: '' });
  });

  it("a telling's card shows its first passage in the reading language", () => {
    const arc = {
      title: { en: 'The Quest of Erebor', es: 'La Búsqueda de Erebor' },
      narration: [
        { id: 'bree', t: 0, text: { en: 'It began near Bree. A wizard feared a dragon.', es: 'Todo empezó cerca de Bree. Un mago temía a un dragón.' } },
        { id: 'hobbit', t: 0.1, text: { en: 'The plan needed a burglar.', es: 'El plan necesitaba un saqueador.' } },
      ],
    } as Pick<ArcDetail, 'title' | 'narration'>;
    expect(tellingCardText(arc, 'en')).toEqual({ title: 'The Quest of Erebor', place: '', date: '', line: 'It began near Bree. A wizard feared a dragon.' });
    expect(tellingCardText(arc, 'es')).toEqual({ title: 'La Búsqueda de Erebor', place: '', date: '', line: 'Todo empezó cerca de Bree. Un mago temía a un dragón.' });
    // Before the arc has arrived the card has only its title, from index.json.
    expect(tellingCardText({ title: arc.title }, 'en').line).toBe('');
  });

  it('a first sentence does not stop at the dots of an age', () => {
    expect(firstSentence('In T.A. 2941 the dwarves meet. Then they leave.')).toBe('In T.A. 2941 the dwarves meet.');
    expect(firstSentence('¿Quién llama? Nadie lo sabe.')).toBe('¿Quién llama?');
    expect(firstSentence('He asks: “Why?” Nobody says.')).toBe('He asks: “Why?”');
    expect(firstSentence('No full stop at all')).toBe('No full stop at all');
  });

  it("every summary in content/ gives a whole first sentence, not an abbreviation's stub", () => {
    const events = path.join(__dirname, '..', 'content', 'events');
    const stubs: string[] = [];
    for (const f of fs.readdirSync(events, { recursive: true }) as string[]) {
      if (!f.endsWith('event.yaml')) continue;
      const { summary } = YAML.parse(fs.readFileSync(path.join(events, f), 'utf8')) as { summary: LocalizedText };
      for (const s of [summary.en, summary.es]) {
        if (!s) continue;
        const first = firstSentence(s);
        if (first.length < 12 && first !== s.trim()) stubs.push(`${f}: ${first}`);
      }
    }
    expect(stubs).toEqual([]);
  });
});
