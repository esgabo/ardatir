// The world stage's DOM hygiene: its names are elements of the CSS2D layer, so they outlive the
// scene unless dispose() takes them away (review of #137). No browser here: a stand-in document
// makes the elements the stage asks for, and records which ones are still attached.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Place } from '../src/data/types.ts';
import { createWorldStage } from '../src/scene/worldStage.ts';
import { FIXTURE_GEOGRAPHY as geo } from './fixtures/mapGeography.ts';

interface FakeEl { className: string; textContent: string; style: Record<string, string>; parentNode: object | null; offsetWidth: number; setAttribute(): void; remove(): void }

let made: FakeEl[] = [];
beforeEach(() => {
  made = [];
  vi.stubGlobal('document', {
    createElement: (): FakeEl => {
      // Attached the way the CSS2DRenderer attaches a label: when it first draws it.
      const el: FakeEl = { className: '', textContent: '', style: {}, parentNode: {}, offsetWidth: 0, setAttribute() {}, remove() { el.parentNode = null; } };
      made.push(el);
      return el;
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

const place = (id: string, map: object): Place => ({ id, name: { en: id, es: `${id}-es` }, summary: { en: '' }, map: [{ on: 'middle-earth', ...map }] }) as unknown as Place;
const PLACES = [
  place('rivendell', { x: 34, z: -7 }),
  place('caradhras', { x: 36, z: 22 }),
  place('mirkwood', { x: 62, z: -15, line: [[60, -30], [62, 0]], width: 8 }),
  place('the-shire', { x: -12, z: -1, radius: 7 }),
];

describe('createWorldStage', () => {
  it('names every place on its map', () => {
    createWorldStage(geo, { places: PLACES, lang: 'en' });
    expect(made.map((e) => e.textContent).sort()).toEqual(['caradhras', 'mirkwood', 'rivendell', 'the-shire']);
  });

  it('leaves no name attached once it is disposed, so nothing floats over the next stage', () => {
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en' });
    expect(made.filter((e) => e.parentNode)).toHaveLength(4);
    stage.dispose();
    expect(made.filter((e) => e.parentNode)).toEqual([]);
  });

  it('rebuilding in another language leaves only the new names', () => {
    // main.ts rebuilds the stage for a language change or a new focus: dispose the old, keep the new.
    const en = createWorldStage(geo, { places: PLACES, lang: 'en' });
    const first = [...made];
    en.dispose();
    createWorldStage(geo, { places: PLACES, lang: 'es' });
    const attached = made.filter((e) => e.parentNode);
    expect(attached.map((e) => e.textContent).sort()).toEqual(['caradhras-es', 'mirkwood-es', 'rivendell-es', 'the-shire-es']);
    expect(first.every((e) => !e.parentNode)).toBe(true);
  });
});
