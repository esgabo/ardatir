// The world stage's DOM hygiene: its names are elements of the CSS2D layer, so they outlive the
// scene unless dispose() takes them away (review of #137). No browser here: a stand-in document
// makes the elements the stage asks for, and records which ones are still attached.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { Place } from '../src/data/types.ts';
import { createWorldStage } from '../src/scene/worldStage.ts';
import { boundsOf, heightAt } from '../src/scene/mapTerrain.ts';
import { MAP_PALETTE, PALETTES } from '../src/scene/mapPalette.ts';
import { insidePolygon } from '../src/data/geometry.ts';
import { QUALITY } from '../src/scene/quality.ts';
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
        // What three.js asks of a label's element when its object leaves the scene.
        ownerDocument: { defaultView: { Element: class {} } },
      } as FakeEl;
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
    const pins = stage.scene.children.find((c) => c.name === 'pins') as unknown as { count: number };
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

describe('createWorldStage: the hosts of a telling (#141)', () => {
  // A host that arrives at Rivendell at 0.2, marches to Caradhras by 0.6, and thins out there by 0.8.
  const host = { faction: 'x', mark: 'column' as const, weight: 3, keyframes: [
    { t: 0.2, at: 'rivendell', action: 'hold' as const }, { t: 0.6, at: 'caradhras', action: 'march' as const }, { t: 0.8, at: 'caradhras', action: 'fade' as const },
  ] };
  const draw = { host, name: { en: 'Goblins', es: 'Trasgos' }, color: '#4a4a36' };
  const hostMeshes = (stage: ReturnType<typeof createWorldStage>) =>
    (stage.scene.children as unknown as { name: string; visible: boolean; material: { opacity: number; color: { getHexString(): string } } }[]).filter((o) => o.name.startsWith('host:'));
  const telling = { roads: [], scenes: [] };

  it('draws nothing before a host arrives, and the mark in its colour once it has', () => {
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en', telling, hosts: [draw] });
    stage.update(0.1, 0);
    expect(hostMeshes(stage).filter((m) => m.visible)).toEqual([]);
    stage.update(0.4, 0);
    const shown = hostMeshes(stage).filter((m) => m.visible);
    expect(shown).toHaveLength(1);
    expect(shown[0].material.opacity).toBe(1);
    // The host's own colour is in the vertices of the mark (a column's head is unshaded), under a pale halo.
    const colours = (shown[0] as unknown as { geometry: { getAttribute(n: string): { array: Float32Array } } }).geometry.getAttribute('color').array;
    const own = new THREE.Color('#4a4a36');
    const has = [...Array(colours.length / 3).keys()].some((v) => Math.abs(colours[v * 3] - own.r) < 1e-6 && Math.abs(colours[v * 3 + 1] - own.g) < 1e-6 && Math.abs(colours[v * 3 + 2] - own.b) < 1e-6);
    expect(has).toBe(true);
  });

  it('thins the mark as the host fades, and takes it off the map when it has gone', () => {
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en', telling, hosts: [draw] });
    stage.update(0.7, 0);
    const mid = hostMeshes(stage).filter((m) => m.visible);
    expect(mid).toHaveLength(1);
    expect(mid[0].material.opacity).toBeCloseTo(0.5, 6);
    stage.update(0.8, 0);
    expect(hostMeshes(stage).filter((m) => m.visible)).toEqual([]);
  });

  it('is the same picture at the same t, however it got there (a scrub back lands where a deep link does)', () => {
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en', telling, hosts: [draw] });
    const snap = () => hostMeshes(stage).map((m) => [m.visible, m.material.opacity, JSON.stringify((m as unknown as { geometry: { drawRange: unknown } }).geometry.drawRange)]);
    stage.update(0.5, 0);
    const first = snap();
    stage.update(0.9, 0);
    stage.update(0.5, 0);
    expect(snap()).toEqual(first);
  });

  it('names a host with a tag in its language, and takes the tag away with the stage', () => {
    const stage = createWorldStage(geo, { places: PLACES, lang: 'es', telling, hosts: [draw] });
    const tag = made.find((e) => e.className.startsWith('world-host'));
    expect(tag).toBeTruthy();
    expect(JSON.stringify(tag)).toContain('Trasgos');
    expect(tag!.parentNode).toBeTruthy();
    stage.dispose();
    expect(tag!.parentNode).toBeNull(); // its two spans go with it
  });

  // A host's name is moved, not dropped, and the fit is only worked out again when something has moved far enough
  // to change it (review of #178): reading a label's width is what a fit costs, so it is what is counted.
  const looking = (stage: ReturnType<typeof createWorldStage>) => {
    stage.resize(1280, 800);
    const camera = stage.camera as THREE.OrthographicCamera;
    camera.zoom = 6;
    camera.position.set(35, 60, 50);
    camera.lookAt(35, 0, 8);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  const countReads = () => {
    let reads = 0;
    for (const el of made) Object.defineProperty(el, 'offsetWidth', { get: () => { reads++; return 0; }, configurable: true });
    return () => reads;
  };

  it('works the names out again only when a host has moved far enough on the screen', () => {
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en', telling, hosts: [draw] });
    looking(stage);
    const reads = countReads();
    stage.update(0.4, 0);
    stage.update(0.4, 0);
    const once = reads();
    expect(once).toBeGreaterThan(0);
    // A step of the playhead that moves the host a pixel or two.
    stage.update(0.40015, 0);
    stage.update(0.4003, 0);
    expect(reads()).toBe(once);
    stage.update(0.5, 0);
    expect(reads()).toBeGreaterThan(once);
  });

  // A hidden name has no width, so the first fit guesses it; once it is on the page it is measured, once.
  it('fits the names once more when a host\'s name can first be measured, and not again', () => {
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en', telling, hosts: [draw] });
    looking(stage);
    const tag = (stage.scene.children as unknown as { element?: FakeEl; visible: boolean }[]).find((o) => o.element?.className === 'world-host')!;
    let reads = 0;
    for (const el of made) Object.defineProperty(el, 'offsetWidth', { get: () => { reads++; return el === tag.element && tag.visible ? 70 : 0; }, configurable: true });
    stage.update(0.4, 0);
    const first = reads;
    stage.update(0.4, 0);
    const measured = reads;
    expect(measured, 'fitted again with the real width').toBeGreaterThan(first + 1);
    stage.update(0.4, 0);
    stage.update(0.4, 0);
    expect(reads).toBe(measured);
  });

  it('stands a host\'s name clear of its own mark, in pixels from the ground the mark stands on', () => {
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en', telling, hosts: [draw] });
    looking(stage);
    stage.update(0.4, 0);
    const objects = stage.scene.children as unknown as { element?: FakeEl; visible: boolean; position: { x: number; y: number; z: number } }[];
    const tag = objects.find((o) => o.element?.className === 'world-host')!;
    expect(tag.visible).toBe(true);
    // Anchored on the ground itself: an anchor in the air would put the name back on its mark as the view comes in.
    const plain = createWorldStage(geo, { places: PLACES, lang: 'en', telling, hosts: [{ ...draw, host: { ...host, keyframes: [{ t: 0.2, at: 'rivendell', action: 'hold' as const }] } }] });
    plain.update(0.4, 0);
    const at = (plain.scene.children as unknown as { element?: FakeEl; position: { y: number } }[]).find((o) => o.element?.className === 'world-host')!;
    expect(at.position.y).toBeCloseTo(Math.max(0, heightAt(geo, 34, -7)), 6);
    expect(parseInt(tag.element!.style.marginTop)).toBeGreaterThan(0);
    expect(tag.element!.style.marginLeft).toBe('0px');
  });

  it('puts the colour chip at the end next to the mark when the name stands to its left', () => {
    // Everything from the host eastwards is covered, so only the spots to its west are open.
    let from = Infinity;
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en', telling, hosts: [draw], keepClear: () => [{ x: from, y: -1000, w: 5000, h: 5000 }] });
    looking(stage);
    const tag = (stage.scene.children as unknown as { element?: FakeEl; visible: boolean }[]).find((o) => o.element?.className.startsWith('world-host'))!;
    stage.update(0.4, 0);
    expect(tag.element!.className).toBe('world-host');
    const at = new THREE.Vector3(35, Math.max(0, heightAt(geo, 35, 7.5)), 7.5).project(stage.camera);
    from = (at.x * 0.5 + 0.5) * 1280 - 1;
    stage.update(0.4, 0);
    expect(tag.visible).toBe(true);
    expect(parseInt(tag.element!.style.marginLeft)).toBeLessThan(0);
    expect(tag.element!.className).toBe('world-host before');
  });

  it('with no hosts there is nothing of them: no meshes, no tags', () => {
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en', telling });
    expect(hostMeshes(stage)).toEqual([]);
    expect(made.filter((e) => e.className.startsWith('world-host'))).toEqual([]);
  });
});

describe('createWorldStage: the look of the map (#143)', () => {
  const named = (stage: ReturnType<typeof createWorldStage>, name: string) => stage.scene.children.find((o) => o.name === name) as THREE.Mesh | undefined;
  const drawn = (stage: ReturnType<typeof createWorldStage>) => { stage.resize(1280, 800); stage.camera.updateMatrixWorld(); stage.update(0, 0); };

  it('draws the rivers of the geography, so a named river is there to be seen', () => {
    const stage = createWorldStage(geo, { places: PLACES, lang: 'en' });
    drawn(stage);
    const rivers = named(stage, 'rivers')!;
    expect(rivers.geometry.getAttribute('position').count).toBeGreaterThan(30);
    expect((rivers.material as THREE.MeshBasicMaterial).color.getHexString()).toBe(PALETTES[MAP_PALETTE].river.slice(1));
  });

  it('takes its field, its pins and its roads from the palette asked for', () => {
    for (const id of ['a', 'b'] as const) {
      const stage = createWorldStage(geo, { places: PLACES, lang: 'en', palette: id });
      expect((stage.scene.background as THREE.Color).getHexString()).toBe(PALETTES[id].background.slice(1));
      expect(((named(stage, 'pins')!.material as THREE.MeshLambertMaterial).color).getHexString()).toBe(PALETTES[id].pin.slice(1));
    }
  });
});

describe('createWorldStage: a road is told from a river (#143)', () => {
  const road = { id: 'r', title: { en: 'r' }, legs: [{ journey: 'r', from: 'west', to: 'east', path: [[20, -9], [48, -9]] as [number, number][], told: true }] };
  type Mesh = { name: string; renderOrder: number; geometry: THREE.BufferGeometry; material: THREE.MeshBasicMaterial };
  /** How far the strip reaches across the way it runs: this road runs east, so across is z. */
  const across = (m: Mesh) => { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox!; return b.max.z - b.min.z; };

  it('lays a casing under every road, a little wider, in the palette\'s own colour', () => {
    for (const id of ['a', 'b'] as const) {
      const stage = createWorldStage(geo, { places: [], lang: 'en', palette: id, scope: { roads: [road], diamonds: [], empty: false } });
      stage.resize(1280, 800); stage.camera.updateMatrixWorld(); stage.update(0, 0);
      const meshes = stage.scene.children as unknown as Mesh[];
      const casing = meshes.find((m) => m.name === 'road-casing')!;
      const fill = meshes.find((m) => m.name === 'road' && m.geometry.getAttribute('position').count > 0)!;
      expect(casing.material.color.getHexString()).toBe(PALETTES[id].casing.slice(1));
      expect(casing.renderOrder).toBeLessThan(fill.renderOrder);
      expect(across(casing)).toBeGreaterThan(across(fill));
    }
  });
});

describe('createWorldStage: names and diamonds with room to be read (#143)', () => {
  // A place with another's diamond just where its name would stand: Minas Tirith with the Pelennor's.
  const places = [place('city', { x: 34, z: -7 }), place('north', { x: 34, z: -8.3 })];
  const scope = {
    roads: [],
    diamonds: [
      { place: 'city', x: 34, z: -7, events: ['a'], watchable: false },
      { place: 'north', x: 34, z: -8.3, events: ['b'], watchable: false },
    ],
    empty: false,
  };
  const label = (stage: ReturnType<typeof createWorldStage>, text: string) =>
    (stage.scene.children as unknown as { element?: FakeEl; visible: boolean }[]).find((o) => o.element?.textContent === text)!;
  const marks = (stage: ReturnType<typeof createWorldStage>) =>
    (stage.scene.children as unknown as { element?: FakeEl; visible: boolean }[]).filter((o) => o.element?.className === 'world-diamond');
  const drawn = (stage: ReturnType<typeof createWorldStage>) => { stage.resize(1280, 800); stage.camera.updateMatrixWorld(); stage.update(0, 0); };

  it('names the place the view is framed on, even when a diamond stands where its name would', () => {
    const stage = createWorldStage(geo, { places, lang: 'en', focus: 'city', scope });
    drawn(stage);
    const city = label(stage, 'city');
    expect(city.visible).toBe(true);
    // Moved off the diamond: below it, not across it.
    expect(parseFloat(city.element!.style.marginTop)).toBeGreaterThan(0);
  });

  it('stands a name below its diamond when a road runs where it would stand above', () => {
    const alone = { roads: [], diamonds: [{ place: 'city', x: 34, z: -7, events: ['a'], watchable: false }], empty: false };
    const road = { id: 'r', title: { en: 'r' }, legs: [{ journey: 'r', from: 'west', to: 'east', path: [[20, -9], [48, -9]] as [number, number][], told: true }] };
    const top = (roads: (typeof road)[]) => {
      const stage = createWorldStage(geo, { places: [places[0]], lang: 'en', focus: 'city', scope: { ...alone, roads } });
      drawn(stage);
      return parseFloat(label(stage, 'city').element!.style.marginTop);
    };
    expect(top([])).toBeLessThan(0);
    expect(top([road])).toBeGreaterThan(0);
  });

  it('keeps room for the strands that lie beside a road\'s own line', () => {
    // The line passes a few pixels under the name above: roads side by side would still be drawn across it.
    const alone = { roads: [], diamonds: [{ place: 'city', x: 34, z: -7, events: ['a'], watchable: false }], empty: false };
    const road = { id: 'r', title: { en: 'r' }, legs: [{ journey: 'r', from: 'west', to: 'east', path: [[20, -8], [48, -8]] as [number, number][], told: true }] };
    const stage = createWorldStage(geo, { places: [places[0]], lang: 'en', focus: 'city', scope: { ...alone, roads: [road] } });
    drawn(stage);
    expect(parseFloat(label(stage, 'city').element!.style.marginTop)).toBeGreaterThan(0);
  });

  it('never moves a long place\'s name aside, off its own ground, however roads cross above and below it', () => {
    // The Anduin at 3019 stood 85 px east of its course, on Mordor (review of #180). A long place's diamond
    // stands where the roads pass it, away from its name's own point, so nothing there kept a side spot out.
    const river = place('the-long-river', { x: 34, z: -7, line: [[34, -14], [34, 0]], width: 1 });
    const road = (id: string, z: number) => ({ id, title: { en: id }, legs: [{ journey: id, from: 'west', to: 'east', path: [[20, z], [48, z]] as [number, number][], told: true }] });
    for (const focus of ['the-long-river', undefined]) {
      const stage = createWorldStage(geo, { places: [river], lang: 'en', focus, scope: { roads: [road('north', -8.5), road('south', -5.5)], diamonds: [{ place: river.id, x: 34, z: -2, events: ['a'], watchable: false }], empty: false } });
      drawn(stage);
      const name = label(stage, 'the-long-river');
      expect(name.visible).toBe(true);
      expect(parseFloat(name.element!.style.marginLeft)).toBe(0);
      expect(Math.abs(parseFloat(name.element!.style.marginTop))).toBeGreaterThan(0);
    }
  });

  it('slides a long place\'s name along its own course when diamonds stand where it would', () => {
    const river = place('the-long-river', { x: 34, z: -7, line: [[34, -20], [34, 6]], width: 1 });
    // The diamonds of two places that have no names here, just where the river would name itself.
    const bare = (id: string, z: number) => ({ ...place(id, { x: 34, z }), map: [] });
    const at = (id: string, z: number) => ({ place: id, x: 34, z, events: [id], watchable: false });
    const stage = createWorldStage(geo, { places: [river, bare('one', -8.4), bare('two', -7), bare('three', -5.6)], lang: 'en', focus: river.id, scope: { roads: [], diamonds: [at(river.id, 3), at('one', -8.4), at('two', -7), at('three', -5.6)], empty: false } });
    drawn(stage);
    const name = label(stage, 'the-long-river').element!.style;
    expect(parseFloat(name.marginLeft)).toBe(0); // the course runs north and south: along it is straight up or down
    expect(Math.abs(parseFloat(name.marginTop))).toBeGreaterThan(40); // further than either spot by its diamond
  });

  it('keeps names off every diamond, also off one that is crowding its neighbour', () => {
    // Two diamonds on one spot are drawn side by side, closer than the room each asks for. The second lands
    // south-west of the spot, just where a place below it would name itself: its name must go elsewhere.
    const at = (id: string, x: number, z: number) => ({ place: id, x, z, events: [id], watchable: false });
    // The two are on no map here, so they have diamonds and no names to get in the way.
    const crowd = [{ ...place('one', { x: 34, z: -7 }), map: [] }, { ...place('two', { x: 34, z: -7 }), map: [] }, place('west', { x: 32.65, z: -5.5 })];
    const stage = createWorldStage(geo, { places: crowd, lang: 'en', scope: { roads: [], diamonds: [at('one', 34, -7), at('two', 34, -7), at('west', 32.65, -5.5)], empty: false } });
    drawn(stage);
    expect(parseFloat(label(stage, 'west').element!.style.marginTop)).toBeGreaterThanOrEqual(0);
  });

  it('hides a diamond under the title bar, and not one under the card or the caption', () => {
    const everywhere = { x: 0, y: 0, w: 1280, h: 800 };
    const under = createWorldStage(geo, { places, lang: 'en', focus: 'city', scope, keepClear: () => [{ ...everywhere, marks: true }] });
    drawn(under);
    expect(marks(under).map((m) => m.visible)).toEqual([false, false]);
    const card = createWorldStage(geo, { places, lang: 'en', focus: 'city', scope, keepClear: () => [everywhere] });
    drawn(card);
    expect(marks(card).map((m) => m.visible)).toEqual([true, true]);
  });
});

describe('createWorldStage: a crowded year\'s roads are told apart (#179)', () => {
  type Mesh = { name: string; geometry: THREE.BufferGeometry; material: THREE.MeshBasicMaterial };
  const roads = Array.from({ length: 10 }, (_, i) => ({
    id: `r${i}`, title: { en: `r${i}` },
    legs: [{ journey: `r${i}`, from: `a${i}`, to: `b${i}`, path: [[20, -12 + i], [48, -12 + i]] as [number, number][], told: true }],
  }));
  /** The ground a mesh covers, seen from above. */
  const area = (m: Mesh) => {
    const p = m.geometry.getAttribute('position');
    let s = 0;
    for (let i = 0; i < p.count; i += 3) s += Math.abs((p.getX(i + 1) - p.getX(i)) * (p.getZ(i + 2) - p.getZ(i)) - (p.getX(i + 2) - p.getX(i)) * (p.getZ(i + 1) - p.getZ(i))) / 2;
    return s;
  };

  it('draws the ninth colour round as a dashed line over an unbroken casing', () => {
    const stage = createWorldStage(geo, { places: [], lang: 'en', scope: { roads, diamonds: [], empty: false } });
    stage.resize(1280, 800); stage.camera.updateMatrixWorld(); stage.update(0, 0);
    const fills = (stage.scene.children as unknown as Mesh[]).filter((m) => m.name === 'road' && m.geometry.getAttribute('position').count > 0);
    expect(fills).toHaveLength(10);
    const solid = area(fills[0]);
    // Equal roads: the first eight solid, the ninth and tenth dashed, which covers less ground.
    expect(fills.slice(0, 8).every((m) => Math.abs(area(m) - solid) < 1e-6)).toBe(true);
    for (const m of fills.slice(8)) expect(area(m)).toBeLessThan(solid * 0.8);
    expect(fills[8].material.color.getHexString()).toBe(fills[0].material.color.getHexString());
    // The casing runs under the gaps too.
    const casing = (stage.scene.children as unknown as Mesh[]).find((m) => m.name === 'road-casing' && m.geometry.getAttribute('position').count > 0)!;
    expect(area(casing)).toBeGreaterThan(solid * 10);
  });
});

describe('createWorldStage: a crowd of diamonds becomes one (#179)', () => {
  // Three places within a mile or two of one another, and one well away.
  const places = [place('city', { x: 34, z: -7 }), place('ford', { x: 34.2, z: -7 }), place('hill', { x: 34, z: -6.8 }), place('far', { x: 44, z: -7 })];
  const at = (id: string, x: number, z: number, events: string[], watchable = false) => ({ place: id, x, z, events, watchable });
  const scope = {
    roads: [],
    diamonds: [at('city', 34, -7, ['a', 'b']), at('ford', 34.2, -7, ['c'], true), at('hill', 34, -6.8, ['d']), at('far', 44, -7, ['e'])],
    empty: false,
  };
  const events = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, title: { en: `Scene ${id}` } }));
  type Obj = { element?: FakeEl; visible: boolean };
  const objects = (stage: ReturnType<typeof createWorldStage>) => stage.scene.children as unknown as Obj[];
  const clusters = (stage: ReturnType<typeof createWorldStage>) => objects(stage).filter((o) => o.element?.className.startsWith('world-diamond cluster') && o.visible);
  const singles = (stage: ReturnType<typeof createWorldStage>) => objects(stage).filter((o) => o.element?.className === 'world-diamond' && o.visible);
  const name = (stage: ReturnType<typeof createWorldStage>, text: string) => objects(stage).find((o) => o.element?.textContent === text && o.element.className.startsWith('world-label'))!;
  const drawn = (stage: ReturnType<typeof createWorldStage>, zoom?: number) => {
    stage.resize(1280, 800);
    if (zoom) { (stage.camera as THREE.OrthographicCamera).zoom = zoom; stage.camera.updateProjectionMatrix(); }
    stage.camera.updateMatrixWorld();
    stage.update(0, 0);
  };
  const build = (more: Partial<Parameters<typeof createWorldStage>[1]> = {}) => createWorldStage(geo, { places, lang: 'en', scope, events, href: (id) => `#/event/${id}`, ...more });

  it('draws one mark with the count of its scenes, filled when one of them can be watched', () => {
    const stage = build();
    drawn(stage, 2);
    expect(clusters(stage)).toHaveLength(1);
    expect(singles(stage)).toHaveLength(1); // the far one
    const mark = clusters(stage)[0].element!.kids[0];
    expect(mark.tagName).toBe('BUTTON');
    expect(mark.className).toContain('filled');
    expect(mark.attrs['aria-label']).toBe('4 scenes in 3 places');
    expect(mark.kids.map((k) => k.textContent)).toContain('4');
  });

  it('lists the scenes under the place each stands in', () => {
    const stage = build();
    drawn(stage, 2);
    const [button, list] = clusters(stage)[0].element!.kids;
    button.handlers.click();
    expect(list.hidden).toBe(false);
    expect(list.kids.map((li) => (li.className === 'wd-head' ? li.textContent : li.kids[0].href))).toEqual(['city', '#/event/a', '#/event/b', 'ford', '#/event/c', 'hill', '#/event/d']);
  });

  it('keeps no mark it no longer shows: zooming and panning leave nothing behind', () => {
    const stage = build();
    const all = () => objects(stage).filter((o) => o.element?.className.startsWith('world-diamond cluster'));
    drawn(stage, 2);
    expect(all()).toHaveLength(1);
    drawn(stage, 14); // parted into its diamonds
    expect(all()).toHaveLength(0);
    drawn(stage, 2);
    expect(all()).toHaveLength(1);
    expect(all()[0].visible).toBe(true);
  });

  it('opens its list upward from low on the screen', () => {
    const stage = build();
    drawn(stage, 2);
    const wrap = clusters(stage)[0].element!, button = wrap.kids[0];
    stage.camera.position.z -= 100; // the view moves north, so the mark falls towards the foot
    drawn(stage, 2);
    button.handlers.click();
    expect(wrap.className).toContain('up');
    docHandlers.keydown({ key: 'Escape' });
    expect(wrap.className).not.toContain(' up');
    stage.camera.position.z += 200;
    drawn(stage, 2);
    button.handlers.click();
    expect(wrap.className).not.toContain(' up');
  });

  it('keeps the name of the place it stands on, and none for the others gathered into it', () => {
    const stage = build();
    drawn(stage, 2);
    expect(name(stage, 'city').visible).toBe(true);
    expect(name(stage, 'ford').visible).toBe(false);
    expect(name(stage, 'hill').visible).toBe(false);
  });

  it('parts into its diamonds when the view comes in, closing its list', () => {
    const stage = build();
    drawn(stage, 2);
    const [button, list] = clusters(stage)[0].element!.kids;
    button.handlers.click();
    drawn(stage, 14);
    expect(clusters(stage)).toEqual([]);
    expect(singles(stage)).toHaveLength(4);
    expect(list.hidden).toBe(true);
  });

  it('leaves the place the view is framed on a diamond of its own', () => {
    const stage = build({ focus: 'ford' });
    drawn(stage, 2);
    const hrefs = singles(stage).map((o) => o.element!.kids[0].href);
    expect(hrefs).toContain('#/event/c');
  });

  it('gathers nothing in a telling, whose scenes light one by one', () => {
    const stage = build({ telling: { roads: [], scenes: [] } });
    drawn(stage, 2);
    expect(clusters(stage)).toEqual([]);
    expect(objects(stage).filter((o) => o.element?.className === 'world-diamond telling' && o.visible)).toHaveLength(4);
  });

  it('takes its marks away with it', () => {
    const stage = build();
    drawn(stage, 2);
    const made = clusters(stage)[0].element!;
    stage.dispose();
    expect(made.parentNode).toBeNull();
  });
});

describe('createWorldStage: which name gives way (#179)', () => {
  // Two places side by side with room for one name between their diamonds: the one where more happens takes it.
  const places = [place('hamlet-of-the-west', { x: 24, z: -7 }), place('mountain-of-the-east', { x: 25.2, z: -7 })];
  const at = (id: string, x: number, n: number) => ({ place: id, x, z: -7, events: Array.from({ length: n }, (_, i) => `${id}${i}`), watchable: false });
  const shown = (more: 'hamlet-of-the-west' | 'mountain-of-the-east') => {
    // The page covers the ground below them and to either side, so a name can only stand above, between the two.
    const stage = createWorldStage(geo, {
      places, lang: 'en',
      scope: { roads: [], diamonds: [at(places[0].id, 24, more === places[0].id ? 5 : 1), at(places[1].id, 25.2, more === places[1].id ? 5 : 1)], empty: false },
      keepClear: () => [{ x: 0, y: below, w: 5000, h: 5000 }, { x: 0, y: 0, w: left, h: 5000 }, { x: right, y: 0, w: 5000, h: 5000 }],
    });
    stage.resize(1280, 800);
    (stage.camera as THREE.OrthographicCamera).zoom = 2.4; stage.camera.updateProjectionMatrix(); stage.camera.updateMatrixWorld();
    const v = new THREE.Vector3(24, Math.max(0, heightAt(geo, 24, -7)) + 0.5, -7).project(stage.camera);
    below = (-v.y * 0.5 + 0.5) * 800 + 12;
    left = (v.x * 0.5 + 0.5) * 1280 - 75;
    right = (v.x * 0.5 + 0.5) * 1280 + 125;
    stage.update(0, 0);
    return (stage.scene.children as unknown as { element?: FakeEl; visible: boolean }[])
      .filter((o) => o.visible && o.element?.className.startsWith('world-label')).map((o) => o.element!.textContent);
  };
  let below = 0, left = 0, right = 0;

  it('names the place with more scenes first, whichever comes first in the list', () => {
    expect(shown('mountain-of-the-east')).toEqual(['mountain-of-the-east']);
    expect(shown('hamlet-of-the-west')).toEqual(['hamlet-of-the-west']);
  });
});

describe('createWorldStage: the seas are named (#179)', () => {
  const named = { ...geo, seas: [{ ...geo.seas[0], name: { en: 'The Great Sea', es: 'El Gran Mar' } }] };
  const seas = (stage: ReturnType<typeof createWorldStage>) =>
    (stage.scene.children as unknown as { element?: FakeEl; visible: boolean; position: { x: number; z: number } }[]).filter((o) => o.element?.className === 'world-label sea');
  const drawn = (stage: ReturnType<typeof createWorldStage>, x: number, z: number, zoom: number) => {
    stage.resize(1280, 800);
    const camera = stage.camera as THREE.OrthographicCamera;
    camera.zoom = zoom;
    camera.position.set(x, 245, z + 172);
    camera.lookAt(x, 0, z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    stage.update(0, 0);
  };

  it('names a sea on its own water, in the reader\'s language', () => {
    const stage = createWorldStage(named, { places: [], lang: 'es' });
    drawn(stage, -45, 10, 1);
    const [sea] = seas(stage);
    expect(sea.visible).toBe(true);
    expect(sea.element!.textContent).toBe('El Gran Mar');
    expect(insidePolygon(sea.position.x, sea.position.z, named.seas[0].points!)).toBe(true);
  });

  it('says nothing of a sea that is out of the view', () => {
    const stage = createWorldStage(named, { places: [], lang: 'en' });
    drawn(stage, 55, 30, 4);
    expect(seas(stage).filter((s) => s.visible)).toEqual([]);
  });

  it('takes the name away with the stage', () => {
    const stage = createWorldStage(named, { places: [], lang: 'en' });
    const [sea] = seas(stage);
    stage.dispose();
    expect(sea.element!.parentNode).toBeNull();
  });
});

describe('createWorldStage: a telling\'s view does not move when its card folds', () => {
  it('frames the same shot whatever the card\'s height', () => {
    let card = 300;
    const camera = [{ t: 0, x: 20, z: 10, width: 200 }];
    const stage = createWorldStage(geo, { places: [], lang: 'en', telling: { roads: [], scenes: [], camera }, cardBottom: () => card });
    stage.resize(390, 844);
    const open = stage.framing!(0);
    card = 90;
    expect(stage.framing!(0)).toEqual(open);
  });
});

describe('createWorldStage: trees on the woods (#179)', () => {
  const trees = (stage: ReturnType<typeof createWorldStage>) => stage.scene.children.find((o) => o.name === 'trees') as THREE.InstancedMesh | undefined;
  const drawn = (stage: ReturnType<typeof createWorldStage>, zoom: number) => {
    stage.resize(1280, 800);
    (stage.camera as THREE.OrthographicCamera).zoom = zoom;
    stage.camera.updateMatrixWorld();
    stage.update(0, 0);
  };

  it('stands them up once the view is close enough to see one, and not on a device asked to go without', () => {
    const stage = createWorldStage(geo, { places: [], lang: 'en' });
    drawn(stage, 2);
    expect(trees(stage)!.count).toBeGreaterThan(100);
    expect(trees(stage)!.visible).toBe(true);
    drawn(stage, 0.3);
    expect(trees(stage)!.visible).toBe(false);
    expect(trees(createWorldStage(geo, { places: [], lang: 'en', quality: QUALITY.low }))).toBeUndefined();
  });
});

describe('createWorldStage: a telling\'s shot that reaches past the map\'s northern edge (#179)', () => {
  it('slides until that edge is under the card: there is no ground to promise beyond it', () => {
    const camera = [{ t: 0, x: 0, z: -30, width: 40 }];
    const stage = createWorldStage(geo, { places: [], lang: 'en', telling: { roads: [], scenes: [], camera } });
    stage.resize(390, 844);
    const shot = stage.framing!(0)!;
    const perUnit = ((stage.zoomFor!(shot.width, 390 / 844) * 844) / 60) * Math.sin((55 * Math.PI) / 180);
    const north = 844 / 2 + (boundsOf(geo).z0 - shot.z) * perUnit;
    expect(north).toBeLessThanOrEqual(0.18 * 844 + 1e-6);
  });
});

describe('createWorldStage: a name nobody asked after keeps off the roads altogether (#179)', () => {
  const road = { id: 'r', title: { en: 'r' }, legs: [{ journey: 'r', from: 'west', to: 'east', path: [[10, -7], [30, -7]] as [number, number][], told: true }] };
  const shown = (path: [number, number][][]) => {
    const roads = path.map((p, i) => ({ ...road, id: `r${i}`, legs: [{ ...road.legs[0], journey: `r${i}`, path: p }] }));
    const stage = createWorldStage(geo, { places: [place('wayside', { x: 20, z: -7 })], lang: 'en', scope: { roads, diamonds: [], empty: false } });
    stage.resize(1280, 800);
    (stage.camera as THREE.OrthographicCamera).zoom = 4;
    stage.camera.position.set(20, 245, -7 + 172); stage.camera.lookAt(20, 0, -7);
    stage.camera.updateProjectionMatrix(); stage.camera.updateMatrixWorld();
    stage.update(0, 0);
    return (stage.scene.children as unknown as { element?: FakeEl; visible: boolean }[]).some((o) => o.element?.textContent === 'wayside' && o.visible);
  };
  const east = (z: number): [number, number][] => [[10, z], [30, z]];

  it('is left out when a road runs through every spot it has, and shown when one is clear', () => {
    expect(shown([east(-9)])).toBe(true);
    expect(shown([east(-9), east(-8), east(-7), east(-6), east(-5)])).toBe(false);
  });
});

describe('createWorldStage: names keep off a road where it is drawn, over the hills (#179)', () => {
  it('moves a name off a road that climbs a range, though a straight line between its stops would miss it', () => {
    // The road crosses the fixture's Misty Mountains just north of the place: on the crest it is drawn
    // a long way up the screen from the line between its ends, and across the name above.
    const road = { id: 'r', title: { en: 'r' }, legs: [{ journey: 'r', from: 'west', to: 'east', path: [[28, -7], [46, -7]] as [number, number][], told: true }] };
    const stage = createWorldStage(geo, { places: [place('crest', { x: 38, z: -5.6 })], lang: 'en', scope: { roads: [road], diamonds: [], empty: false } });
    stage.resize(1280, 800);
    (stage.camera as THREE.OrthographicCamera).zoom = 4;
    stage.camera.position.set(38, 245, -5.6 + 172); stage.camera.lookAt(38, 0, -5.6);
    stage.camera.updateProjectionMatrix(); stage.camera.updateMatrixWorld();
    stage.update(0, 0);
    const name = (stage.scene.children as unknown as { element?: FakeEl; visible: boolean }[]).find((o) => o.element?.textContent === 'crest')!;
    expect(name.visible).toBe(true);
    expect(parseFloat(name.element!.style.marginTop)).toBeGreaterThan(50);
  });
});
