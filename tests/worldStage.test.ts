// The world stage's DOM hygiene: its names are elements of the CSS2D layer, so they outlive the
// scene unless dispose() takes them away (review of #137). No browser here: a stand-in document
// makes the elements the stage asks for, and records which ones are still attached.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Place } from '../src/data/types.ts';
import { createWorldStage } from '../src/scene/worldStage.ts';
import { FIXTURE_GEOGRAPHY as geo } from './fixtures/mapGeography.ts';

interface FakeEl {
  className: string; textContent: string; style: Record<string, string>; parentNode: object | null; offsetWidth: number;
  href?: string; hidden?: boolean; tagName: string; kids: FakeEl[]; attrs: Record<string, string>; handlers: Record<string, (e?: unknown) => void>;
  setAttribute(k: string, v: string): void; append(...k: FakeEl[]): void; addEventListener(type: string, fn: (e?: unknown) => void): void; contains(n: unknown): boolean; remove(): void;
}

let made: FakeEl[] = [];
let listeners: string[] = [];
let docHandlers: Record<string, (e: unknown) => void> = {};
beforeEach(() => {
  made = [];
  listeners = [];
  docHandlers = {};
  vi.stubGlobal('document', {
    createElement: (tag: string): FakeEl => {
      // Attached the way the CSS2DRenderer attaches a label: when it first draws it.
      const el: FakeEl = {
        className: '', textContent: '', style: {}, parentNode: {}, offsetWidth: 0, tagName: tag.toUpperCase(), kids: [], attrs: {},
        handlers: {}, setAttribute(k, v) { el.attrs[k] = v; }, append(...k) { el.kids.push(...k); }, addEventListener(type, fn) { el.handlers[type] = fn; },
        contains(n) { return n === el || el.kids.some((k) => k.contains(n)); },
        remove() { el.parentNode = null; },
      };
      made.push(el);
      return el;
    },
    addEventListener: (type: string, fn: (e: unknown) => void) => { listeners.push(`+${type}`); docHandlers[type] = fn; },
    removeEventListener: (type: string) => { listeners.push(`-${type}`); },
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

describe('createWorldStage: the year it tells (#138)', () => {
  const scope = {
    roads: [{ id: 'j', title: { en: 'J' }, legs: [{ journey: 'j', from: 'rivendell', to: 'caradhras', path: [[34, -7], [36, 22]] as [number, number][], told: true }] }],
    diamonds: [
      { place: 'rivendell', x: 34, z: -7, events: ['elrond'], watchable: true },
      { place: 'caradhras', x: 36, z: 22, events: ['storm', 'snow'], watchable: false },
    ],
    empty: false,
  };
  const events = [
    { id: 'elrond', title: { en: 'Elrond reads' }, stage: 'diorama' as const },
    { id: 'storm', title: { en: 'The storm' } },
    { id: 'snow', title: { en: 'The snow' } },
  ];
  const href = (id: string) => `#/event/${id}`;
  const diamonds = () => made.filter((e) => e.className === 'world-diamond');

  it('draws a road for each journey of the year', () => {
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en', scope, events, href });
    // The land, the pins, the focus ring, and the told and the untold ribbons of the one road.
    const plain = createWorldStage(geo, { places: PLACES, lang: 'en' });
    expect(stage.scene.children.length - plain.scene.children.length).toBeGreaterThanOrEqual(2 + 2); // the road's two ribbons, two diamonds
  });

  it('makes one diamond a place: a link for one scene, a button with a list for several', () => {
    createWorldStage(geo, { places: PLACES, lang: 'en', scope, events, href });
    const [one, many] = diamonds();
    const mark = (d: FakeEl) => d.kids[0];
    expect(mark(one).tagName).toBe('A');
    expect(mark(one).href).toBe('#/event/elrond');
    expect(mark(one).className).toContain('filled');
    expect(mark(many).tagName).toBe('BUTTON');
    expect(mark(many).className).toContain('hollow');
    const list = many.kids[1];
    expect(list.hidden).toBe(true);
    // A heading and a link to each scene.
    expect(list.kids.slice(1).map((li) => li.kids[0].href)).toEqual(['#/event/storm', '#/event/snow']);
    expect(list.kids.slice(1).map((li) => li.kids[0].textContent)).toEqual(['The storm', 'The snow']);
  });

  it('a list that is open says so, rises above its neighbours, and says otherwise when it closes by any way', () => {
    createWorldStage(geo, { places: PLACES, lang: 'en', scope, events, href });
    const many = diamonds()[1], button = many.kids[0], list = many.kids[1];
    button.handlers.click();
    expect(list.hidden).toBe(false);
    expect(button.attrs['aria-expanded']).toBe('true');
    expect(many.className).toContain('open');
    // Escape, a press elsewhere, and opening another each put it away and say so.
    docHandlers.keydown({ key: 'Escape' });
    expect([list.hidden, button.attrs['aria-expanded'], many.className.includes('open')]).toEqual([true, 'false', false]);
    button.handlers.click();
    docHandlers.pointerdown({ target: {} });
    expect([list.hidden, button.attrs['aria-expanded'], many.className.includes('open')]).toEqual([true, 'false', false]);
    button.handlers.click();
    button.handlers.click(); // pressing it again closes it
    expect([list.hidden, button.attrs['aria-expanded']]).toEqual([true, 'false']);
  });

  it('puts a diamond where a pin would have been, not on top of it', () => {
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en', scope, events, href });
    const pins = stage.scene.children.find((c) => (c as { isInstancedMesh?: boolean }).isInstancedMesh) as unknown as { count: number };
    expect(pins.count).toBe(0); // rivendell and caradhras both have scenes; mirkwood and the-shire are regions
  });

  it('stands a name at its diamond\'s own height, so its lift is the same pixels at every zoom', () => {
    // A name a tenth of a unit below its diamond came 6 px nearer it on the close shot of the cleft,
    // touched it, and gave way: no name was drawn there at all (review of #177).
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en', scope, events, href });
    const objects = stage.scene.children as unknown as { element?: FakeEl; position: { x: number; y: number; z: number } }[];
    const label = objects.find((o) => o.element?.className.startsWith('world-label') && o.element.textContent === 'rivendell')!;
    const diamond = objects.find((o) => o.element?.className === 'world-diamond' && o.element.kids[0].href === '#/event/elrond')!;
    expect(label.position).toEqual(diamond.position);
  });

  it('leaves no diamond and no listener behind once it is disposed', () => {
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en', scope, events, href });
    expect(listeners.filter((l) => l.startsWith('+')).length).toBeGreaterThan(0);
    stage.dispose();
    expect(diamonds().filter((e) => e.parentNode)).toEqual([]);
    expect(listeners.filter((l) => l.startsWith('-')).sort()).toEqual(listeners.filter((l) => l.startsWith('+')).map((l) => `-${l.slice(1)}`).sort());
  });

  it('with no year it is the map alone: no diamonds, no listeners', () => {
    createWorldStage(geo, { places: PLACES, lang: 'en' });
    expect(diamonds()).toEqual([]);
    expect(listeners).toEqual([]);
  });
});
