// The world view's pure parts (docs/DESIGN.md §2, World): how a map is framed and which names it
// shows, and where the World button opens from an event — against the real content.

import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { boundsOf } from '../src/scene/mapTerrain.ts';
import { PLACE_NAMES_BELOW, fitNames, focusFraming, isRegion, mapPoint, namesShown, pinScale, wholeMapFraming } from '../src/scene/mapView.ts';
import { defaultWorld, worldLinkFor } from '../src/worldLink.ts';
import type { ContentIndex, EventSummary, MapId, Place } from '../src/data/types.ts';
import { FIXTURE_GEOGRAPHY as geo } from './fixtures/mapGeography.ts';

let ix: ContentIndex;
beforeAll(() => { ix = buildContent(path.resolve(import.meta.dirname, '..', 'content')).index; });
const event = (id: string): EventSummary => ix.events.find((e) => e.id === id)!;
const DRAWN: MapId[] = ['middle-earth'];

describe('mapView: framing', () => {
  it('frames the whole map on its centre, wide enough for the longer side', () => {
    const b = boundsOf(geo, 0);
    const f = wholeMapFraming(geo);
    expect(f.x).toBeCloseTo((b.x0 + b.x1) / 2, 6);
    expect(f.z).toBeCloseTo((b.z0 + b.z1) / 2, 6);
    expect(f.width).toBeGreaterThanOrEqual(Math.max(b.x1 - b.x0, b.z1 - b.z0));
  });

  it('frames a place on its point, close enough to read it', () => {
    const f = focusFraming({ on: 'middle-earth', x: 75, z: -13 });
    expect(f).toMatchObject({ x: 75, z: -13 });
    expect(f.width).toBeLessThanOrEqual(30);
  });

  it('frames a region on the whole of it', () => {
    const small = focusFraming({ on: 'middle-earth', x: 0, z: 0, radius: 2 });
    const big = focusFraming({ on: 'middle-earth', x: 0, z: 0, radius: 15 });
    expect(big.width).toBeGreaterThan(small.width);
    expect(big.width).toBeGreaterThanOrEqual(2 * 15);
  });

  it('frames a long place on its course, not its anchor', () => {
    const f = focusFraming({ on: 'middle-earth', x: 0, z: 0, line: [[-10, 0], [30, 40]] });
    expect(f.x).toBeCloseTo(10, 6);
    expect(f.z).toBeCloseTo(20, 6);
    expect(f.width).toBeGreaterThanOrEqual(40);
  });
});

describe('mapView: what is named', () => {
  it('names regions and long places always, single places only once zoomed in', () => {
    expect(isRegion({ on: 'middle-earth', x: 0, z: 0, radius: 7 })).toBe(true);
    expect(isRegion({ on: 'middle-earth', x: 0, z: 0, line: [[0, 0], [1, 1]] })).toBe(true);
    expect(isRegion({ on: 'middle-earth', x: 0, z: 0 })).toBe(false);
  });

  it('shows single places when the view holds a stretch of country, not the whole map', () => {
    expect(namesShown(PLACE_NAMES_BELOW - 1)).toBe(true);
    expect(namesShown(PLACE_NAMES_BELOW + 1)).toBe(false);
    expect(namesShown(200)).toBe(false);
  });

  it('finds the entry of the map being drawn, and none for another', () => {
    const blue = { id: 'ered-luin', map: [{ on: 'beleriand', x: 1, z: 2 }, { on: 'middle-earth', x: 3, z: 4 }] } as unknown as Place;
    expect(mapPoint(blue, 'middle-earth')).toMatchObject({ x: 3, z: 4 });
    expect(mapPoint(blue, 'aman')).toBeUndefined();
    expect(mapPoint({ id: 'almaren' } as Place, 'middle-earth')).toBeUndefined();
  });

  it('keeps pins legible: bigger as the map shrinks away, within bounds', () => {
    expect(pinScale(0.4)).toBeGreaterThan(pinScale(4));
    expect(pinScale(0.001)).toBeLessThanOrEqual(3);
    expect(pinScale(1000)).toBeGreaterThanOrEqual(0.4);
  });
});

describe('mapView: names that fit', () => {
  const box = (id: string, x: number, y: number, priority = 0, w = 100, h = 20) => ({ id, x, y, w, h, priority });

  it('keeps names that do not touch', () => {
    expect([...fitNames([box('a', 0, 0), box('b', 200, 0), box('c', 0, 100)])].sort()).toEqual(['a', 'b', 'c']);
  });

  it('leaves out the lesser of two that overlap, whichever came first', () => {
    expect([...fitNames([box('small', 10, 5, 1), box('big', 0, 0, 9)])]).toEqual(['big']);
  });

  it('keeps the order given when priorities are equal, so a view always shows the same names', () => {
    expect([...fitNames([box('first', 0, 0), box('second', 20, 0)])]).toEqual(['first']);
  });

  it('lets a name that was hidden by another back in once there is room', () => {
    // As the view comes in, the same two names drift apart on screen.
    expect(fitNames([box('a', 0, 0, 2), box('b', 60, 0, 1)]).has('b')).toBe(false);
    expect(fitNames([box('a', 0, 0, 2), box('b', 160, 0, 1)]).has('b')).toBe(true);
  });
});

describe('worldLink: where the World button opens', () => {
  const ctx = () => ({ places: ix.places, maps: DRAWN, ages: ix.ages });

  it('from a diorama opens that event\'s map and year, framed on its place', () => {
    const link = worldLinkFor(event('roast-mutton'), ctx())!;
    expect(link.map).toBe('middle-earth');
    expect(link.where).toBe('third-age/2941');
    expect(link.focus).toBe(event('roast-mutton').place);
  });

  it('gives a year and never the day, however exactly the event is dated', () => {
    for (const id of ['unexpected-party', 'battle-of-the-pelennor-fields']) {
      expect(worldLinkFor(event(id), ctx())?.where).toMatch(/^[a-z-]+\/\d+$/);
    }
  });

  it('is nothing for a place that is on no map', () => {
    // The Ainulindalë is told before the world: no place of its own on any map.
    expect(worldLinkFor(event('ainulindale'), ctx())).toBeUndefined();
  });

  it('is nothing for a place on a map nobody has drawn yet', () => {
    const first = ix.events.find((e) => e.place && ix.places.find((p) => p.id === e.place)?.map?.every((m) => m.on === 'beleriand'))!;
    expect(first).toBeDefined();
    expect(worldLinkFor(first, ctx())).toBeUndefined();
    expect(worldLinkFor(first, { ...ctx(), maps: ['middle-earth', 'beleriand'] })?.map).toBe('beleriand');
  });

  it('opens the default moment\'s map and year when there is no event to start from', () => {
    expect(defaultWorld(ctx())).toEqual({ map: 'middle-earth', where: 'third-age/2941' });
    expect(defaultWorld({ ...ctx(), maps: [] })).toBeUndefined();
  });
});
