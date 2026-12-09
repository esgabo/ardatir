// The world view's pure parts (docs/DESIGN.md §2, World): how a map is framed and which names it
// shows, and where the World button opens from an event — against the real content.

import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { boundsOf } from '../src/scene/mapTerrain.ts';
import { PLACE_NAMES_BELOW, behindAny, regionNamed, courseOutline, focusFraming, isRegion, mapPoint, namesShown, onScreen, pinScale, scopeFraming, spreadMarks, wholeMapFraming, placeNames, tagSpots, orderSpots, riverPx, coverOf, slideOntoMap, keyFolds, offRoads, ROAD_COLOURS, roadStyles, swatchStyle, ROAD_DASHES, clusterMarks, nameSpots, regionWeight, seaSpots, onWater, listPlace, onScreenRuns, crossesRoad, breakName, clearSpots, furtherSpots } from '../src/scene/mapView.ts';
import { distanceToPolygon, insidePolygon } from '../src/data/geometry.ts';
import { PALETTES } from '../src/scene/mapPalette.ts';
import { MAP_ELEVATION, MAP_HALF_HEIGHT, MAP_HEADROOM, mapZoomFor } from '../src/scene/framing.ts';
import { defaultWorld, mapFor, mapForAge, momentOnTheMap, onTheMapFor, worldLinkFor } from '../src/worldLink.ts';
import type { ContentIndex, EventSummary, MapId, Place } from '../src/data/types.ts';
import { FIXTURE_GEOGRAPHY as geo } from './fixtures/mapGeography.ts';

let ix: ContentIndex;
beforeAll(() => { ix = buildContent(path.resolve(import.meta.dirname, '..', 'content')).index; });
const event = (id: string): EventSummary => ix.events.find((e) => e.id === id)!;
const DRAWN: MapId[] = ['middle-earth'];

/** Where a ground point falls on a viewport, in pixels from its top, for a framing (the stage's own camera maths). */
function screenY(f: { z: number; width: number }, z: number, view: { w: number; h: number }): number {
  const sin = Math.sin((MAP_ELEVATION * Math.PI) / 180);
  const zoom = mapZoomFor(f.width, view.w / view.h);
  const scale = (zoom * view.h) / (2 * MAP_HALF_HEIGHT); // px per unit across; a unit of ground north to south is `sin` of it
  return view.h / 2 + (z - f.z) * sin * scale;
}

describe('spreadMarks: diamonds that would lie on one another', () => {
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  const placed = (pts: { x: number; y: number }[], off: { dx: number; dy: number }[]) => pts.map((p, i) => ({ x: p.x + off[i].dx, y: p.y + off[i].dy }));

  it('leaves marks that are far enough apart where they are', () => {
    expect(spreadMarks([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 80 }], 24)).toEqual([{ dx: 0, dy: 0 }, { dx: 0, dy: 0 }, { dx: 0, dy: 0 }]);
  });

  it('parts two that are close, along the line between them, until they are the least distance apart', () => {
    // Erebor and Dale at the default 2941 view: eleven pixels.
    const pts = [{ x: 500, y: 300 }, { x: 510, y: 305 }];
    const off = spreadMarks(pts, 24);
    expect(dist(...(placed(pts, off) as [typeof pts[0], typeof pts[0]]))).toBeGreaterThanOrEqual(24 - 1e-6);
    // Both give way a little, rather than one jumping off its place.
    expect(Math.hypot(off[0].dx, off[0].dy)).toBeLessThan(20);
    expect(Math.hypot(off[1].dx, off[1].dy)).toBeLessThan(20);
  });

  it('parts two that lie exactly on one another, one each way', () => {
    const off = spreadMarks([{ x: 5, y: 5 }, { x: 5, y: 5 }], 24);
    const [a, b] = placed([{ x: 5, y: 5 }, { x: 5, y: 5 }], off);
    expect(dist(a, b)).toBeGreaterThanOrEqual(24 - 1e-6);
  });

  it('parts a crowd (the Shire, Bag End and the Green Dragon) so that no two lie within the least distance', () => {
    const pts = [{ x: 100, y: 100 }, { x: 104, y: 103 }, { x: 98, y: 108 }, { x: 107, y: 96 }, { x: 101, y: 101 }];
    const out = placed(pts, spreadMarks(pts, 24));
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < i + 1 + out.length - i - 1; j++) expect(dist(out[i], out[j]), `${i}-${j}`).toBeGreaterThanOrEqual(24 - 1);
  });

  it('is the same every time, and no mark is moved further than a few marks across', () => {
    const pts = [{ x: 0, y: 0 }, { x: 3, y: 1 }, { x: 1, y: 4 }];
    expect(spreadMarks(pts, 24)).toEqual(spreadMarks(pts, 24));
    for (const o of spreadMarks(pts, 24)) expect(Math.hypot(o.dx, o.dy)).toBeLessThan(24 * 3);
  });
});

describe('mapView: framing the year', () => {
  // The Hobbit's whole road: Bag End to the Mountain, a hundred miles-tens across and not forty deep.
  const b = { x0: -12, x1: 86, z0: -14, z1: 34 };

  for (const [name, view] of [['a laptop with the sidebar open', { w: 900, h: 800 }], ['a laptop with it closed', { w: 1280, h: 800 }], ['a phone', { w: 390, h: 844 }]] as const) {
    it(`keeps every marker out from under the card on ${name}`, () => {
      const f = scopeFraming(b, view);
      const cardBottom = view.w > 720 ? 268 : 150;
      for (const z of [b.z0, b.z1]) {
        const y = screenY(f, z, view);
        expect(y, `z=${z}`).toBeGreaterThanOrEqual(cardBottom);
        expect(y, `z=${z}`).toBeLessThanOrEqual(view.h);
      }
    });

    it(`holds the whole road across on ${name}`, () => {
      const f = scopeFraming(b, view);
      const zoom = mapZoomFor(f.width, view.w / view.h);
      const acrossUnits = (2 * MAP_HALF_HEIGHT * (view.w / view.h)) / zoom;
      expect(acrossUnits).toBeGreaterThanOrEqual(b.x1 - b.x0);
      expect(f.x).toBeCloseTo((b.x0 + b.x1) / 2, 6);
    });
  }

  it('clears a card that has grown, by its measured foot and not by a guess', () => {
    const view = { w: 1280, h: 800 };
    const short = scopeFraming(b, view, 200), tall = scopeFraming(b, view, 480);
    for (const [f, foot] of [[short, 200], [tall, 480]] as const) {
      for (const z of [b.z0, b.z1]) expect(screenY(f, z, view), `foot ${foot} z=${z}`).toBeGreaterThanOrEqual(foot);
    }
    expect(tall.z).toBeLessThan(short.z); // the taller the card, the further north the view looks, so the markers sit lower
    expect(tall.width).toBeGreaterThan(short.width); // and the more ground it holds, to keep them all below it
  });

  it('is not closer than a single place is framed, however few the markers', () => {
    expect(scopeFraming({ x0: 75, x1: 75, z0: -13, z1: -13 }, { w: 1280, h: 800 }).width).toBeGreaterThanOrEqual(30);
  });
});

describe('mapView: framing', () => {
  it('frames the whole map on its centre, wide enough for it', () => {
    const b = boundsOf(geo, 0);
    const f = wholeMapFraming(geo, 0.46);
    expect(f.x).toBeCloseTo((b.x0 + b.x1) / 2, 6);
    expect(f.z).toBeCloseTo((b.z0 + b.z1) / 2, 6);
    expect(f.width).toBeGreaterThanOrEqual(b.x1 - b.x0);
  });

  it('on a wide screen leaves the top of the view clear for the card, and still holds the whole map', () => {
    const b = boundsOf(geo, 0);
    const sin = Math.sin((MAP_ELEVATION * Math.PI) / 180);
    const f = wholeMapFraming(geo, 1.6);
    // The ground the view holds, north to south, when its width is the limit (framing.ts): what fits is
    // `width · sin + headroom` of screen, and a ground span draws `span · sin` of it.
    const span = f.width + MAP_HEADROOM / sin;
    const top = (b.z0 - (f.z - span / 2)) / span, bottom = ((f.z + span / 2) - b.z1) / span;
    expect(top).toBeGreaterThanOrEqual(0.18); // the card is about a fifth of a laptop's height
    expect(bottom).toBeGreaterThanOrEqual(0);
    expect(f.z).toBeLessThan((b.z0 + b.z1) / 2); // looking north of the middle: the map sits lower
    // On a phone the card is a bar and the map is limited by width, so it is not shrunk for room it has.
    expect(wholeMapFraming(geo, 0.46).width).toBeLessThan(f.width);
  });

  it('on a phone fills the width with the map, edge to edge (#179)', () => {
    const slab = boundsOf(geo);
    const f = wholeMapFraming(geo, 390 / 844);
    const across = (2 * MAP_HALF_HEIGHT * (390 / 844)) / mapZoomFor(f.width, 390 / 844);
    expect(across).toBeCloseTo(slab.x1 - slab.x0, 6);
  });

  it('on a window nearly square still holds the whole map, north to south too', () => {
    const slab = boundsOf(geo);
    for (const aspect of [0.7, 1, 1.19]) {
      const f = wholeMapFraming(geo, aspect);
      for (const z of [slab.z0, slab.z1]) {
        const y = screenY(f, z, { w: 1000 * aspect, h: 1000 });
        expect(y, `${aspect} ${z}`).toBeGreaterThanOrEqual(-1e-6);
        expect(y, `${aspect} ${z}`).toBeLessThanOrEqual(1000 + 1e-6);
      }
    }
  });

  it('frames a place on its point, close enough to read it', () => {
    const f = focusFraming({ on: 'middle-earth', x: 75, z: -13 });
    expect(f).toMatchObject({ x: 75, z: -13 });
    // Wide enough to say where it is (its road, its neighbours), not so close that a pin fills the screen.
    expect(f.width).toBeGreaterThanOrEqual(30);
    expect(f.width).toBeLessThanOrEqual(45);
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

describe('mapView: the outline of a long place', () => {
  it('runs round the course at the half-width, so the name on the course sits inside it', () => {
    const loop = courseOutline([[0, 0], [20, 0]], 5);
    // A closed loop: every point is the half-width from the course, or beyond its ends.
    for (const [x, z] of loop) {
      const d = x < 0 ? Math.hypot(x, z) : x > 20 ? Math.hypot(x - 20, z) : Math.abs(z);
      expect(d).toBeCloseTo(5, 6);
    }
    const zs = loop.map((p) => p[1]);
    expect(Math.min(...zs)).toBeCloseTo(-5, 6);
    expect(Math.max(...zs)).toBeCloseTo(5, 6);
    const xs = loop.map((p) => p[0]);
    expect(Math.min(...xs)).toBeLessThan(0);
    expect(Math.max(...xs)).toBeGreaterThan(20);
    // The anchor, mid-course, is nowhere near the outline.
    expect(loop.every(([x, z]) => Math.hypot(x - 10, z) > 4.9)).toBe(true);
  });

  it('follows a bend', () => {
    const loop = courseOutline([[0, 0], [10, 0], [10, 10]], 2);
    expect(loop.length).toBeGreaterThan(6);
    // The outer corner is further from the course than the inner one.
    expect(Math.max(...loop.map(([x]) => x))).toBeGreaterThanOrEqual(12 - 1e-6);
  });
});

describe('mapView: names that stay on screen', () => {
  it('keeps a name only when the whole of it is in view', () => {
    const view = { w: 1000, h: 600 };
    expect(onScreen({ id: 'a', x: 500, y: 300, w: 120, h: 20, priority: 0 }, view)).toBe(true);
    expect(onScreen({ id: 'a', x: 40, y: 300, w: 120, h: 20, priority: 0 }, view)).toBe(false);   // cut at the left
    expect(onScreen({ id: 'a', x: 960, y: 300, w: 120, h: 20, priority: 0 }, view)).toBe(false);  // cut at the right
    expect(onScreen({ id: 'a', x: 500, y: 5, w: 120, h: 20, priority: 0 }, view)).toBe(false);    // cut at the top
    expect(onScreen({ id: 'a', x: 60, y: 300, w: 120, h: 20, priority: 0 }, view)).toBe(true);    // touching is whole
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
    expect([...placeNames([box('a', 0, 0), box('b', 200, 0), box('c', 0, 100)]).keys()].sort()).toEqual(['a', 'b', 'c']);
  });

  it('leaves out the lesser of two that overlap, whichever came first', () => {
    expect([...placeNames([box('small', 10, 5, 1), box('big', 0, 0, 9)]).keys()]).toEqual(['big']);
  });

  it('keeps the order given when priorities are equal, so a view always shows the same names', () => {
    expect([...placeNames([box('first', 0, 0), box('second', 20, 0)]).keys()]).toEqual(['first']);
  });

  it('lets a name that was hidden by another back in once there is room', () => {
    // As the view comes in, the same two names drift apart on screen.
    expect(placeNames([box('a', 0, 0, 2), box('b', 60, 0, 1)]).has('b')).toBe(false);
    expect(placeNames([box('a', 0, 0, 2), box('b', 160, 0, 1)]).has('b')).toBe(true);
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

describe('mapFor: which map a place is read on in an age', () => {
  const place = (id: string) => ix.places.find((p) => p.id === id)!;

  it('puts a Third Age place on Middle-earth', () => {
    expect(mapFor(place('rivendell'), 'third-age')).toBe('middle-earth');
  });

  it('puts a First Age place on Beleriand', () => {
    expect(mapFor(place('doriath'), 'first-age')).toBe('beleriand');
  });

  it('puts the Blue Mountains on Beleriand in the First Age and on Middle-earth in the Third', () => {
    expect(mapFor(place('ered-luin'), 'first-age')).toBe('beleriand');
    expect(mapFor(place('ered-luin'), 'third-age')).toBe('middle-earth');
  });

  it('is nothing for a place on no map', () => {
    expect(mapFor({ map: undefined }, 'first-age')).toBeUndefined();
  });

  it('keeps to the maps that are drawn, and falls back to the only one a place is on', () => {
    expect(mapFor(place('ered-luin'), 'first-age', ['middle-earth'])).toBe('middle-earth');
    expect(mapFor(place('doriath'), 'third-age')).toBe('beleriand'); // a drowned land, still where it was
    expect(mapFor(place('doriath'), 'third-age', ['middle-earth'])).toBeUndefined();
  });
});

describe('mapForAge and onTheMapFor: the ways onto the map', () => {
  it('names the map an age is told on, when it is drawn', () => {
    expect(mapForAge('third-age', ['middle-earth', 'beleriand'])).toBe('middle-earth');
    expect(mapForAge('first-age', ['middle-earth', 'beleriand'])).toBe('beleriand');
    expect(mapForAge('first-age', ['middle-earth'])).toBeUndefined(); // never another age's map
    expect(mapForAge('years-of-the-lamps', ['middle-earth', 'beleriand'])).toBeUndefined();
    expect(mapForAge('years-of-the-trees', ['middle-earth', 'beleriand'])).toBe('beleriand');
    expect(mapForAge('before-time', ['middle-earth'])).toBeUndefined();
    expect(mapForAge('foretold', ['middle-earth'])).toBeUndefined();
  });

  it('opens a place on the map of the age of its first story, framed on it', () => {
    const ctx = { places: ix.places, maps: ['middle-earth', 'beleriand'] as MapId[], ages: ix.ages };
    const t = onTheMapFor('rivendell', ix.events, ctx)!;
    expect(t.map).toBe('middle-earth');
    expect(t.focus).toBe('rivendell');
    expect(onTheMapFor('no-such-place', ix.events, ctx)).toBeUndefined();
  });

  it('opens a moment on its age\'s map at its year, never the day', () => {
    expect(momentOnTheMap({ age: 'third-age', date: { age: 'third-age', year: 3019, month: 3, day: 15 }, precision: 'day' }, ['middle-earth'])).toEqual({ map: 'middle-earth', where: 'third-age/3019' });
    expect(momentOnTheMap({ age: 'before-time' }, ['middle-earth'])).toBeUndefined();
  });
});

describe('mapView: names that wait', () => {
  it('names a region only while the view still takes in a good part of it', () => {
    // Beleriand's radius is 25: from a shot of the whole land down to one of a single city
    expect(regionNamed(25, 54)).toBe(true);
    expect(regionNamed(25, 30)).toBe(true);
    expect(regionNamed(25, 16)).toBe(false);   // the view inside the region, which only crowds the city beside it
    expect(regionNamed(25, 6)).toBe(false);
    expect(regionNamed(0, 6)).toBe(true);      // a place with no reach is never held back by this
  });

  it('holds back a name drawn behind a caption or the transport, and only that', () => {
    const caption = [{ x: 300, y: 550, w: 760, h: 140 }];
    const box = (x: number, y: number) => ({ id: 'n', x, y, w: 100, h: 20, priority: 0 });
    expect(behindAny(box(600, 600), caption)).toBe(true);    // in the middle of it
    expect(behindAny(box(600, 545), caption)).toBe(true);    // its lower edge dips into the caption
    expect(behindAny(box(600, 500), caption)).toBe(false);   // clear above it
    expect(behindAny(box(100, 600), caption)).toBe(false);   // clear beside it
    expect(behindAny(box(600, 600), [])).toBe(false);
  });
});

describe('placeNames: a name with somewhere else to stand (#141, review of #178)', () => {
  const diamond = { id: 'diamond', x: 0, y: 0, w: 22, h: 22, priority: 1e9 };
  const tag = { id: 'tag', x: 0, y: 8, w: 80, h: 20, priority: 21, elsewhere: [{ x: 0, y: -30 }, { x: 60, y: 0 }] };

  it('moves a name to the first other spot that is clear, instead of dropping it', () => {
    const placed = placeNames([diamond, tag]);
    expect(placed.get('tag')).toEqual({ x: 0, y: -30 });
  });

  it('keeps a name where it asked to be when that is clear', () => {
    expect(placeNames([tag]).get('tag')).toEqual({ x: 0, y: 8 });
  });

  it('leaves a name out when every spot is taken, and lets a later one stand clear of where an earlier one went', () => {
    const wall = [{ x: 0, y: -30 }, { x: 60, y: 0 }].map((s, i) => ({ id: `w${i}`, x: s.x, y: s.y, w: 30, h: 30, priority: 100 }));
    expect(placeNames([diamond, ...wall, tag]).has('tag')).toBe(false);
    const second = { ...tag, id: 'second', priority: 20 };
    expect(placeNames([diamond, tag, second]).get('second')).toEqual({ x: 60, y: 0 });
  });
});

describe('tagSpots: where a host\'s name may stand round its mark', () => {
  const spots = tagSpots({ x: 100, y: 200 }, 20, 80, 0);

  it('asks first for the ground below the mark, then above it, then beside it', () => {
    expect(spots[0]).toEqual({ x: 100, y: 232 });
    expect(spots[1].x).toBe(100);
    expect(spots[1].y).toBeLessThan(200 - 20);
    expect(spots.slice(2, 4).map((s) => Math.sign(s.x - 100)).sort()).toEqual([-1, 1]);
  });

  it('never stands on its own mark: every spot clears the circle of it', () => {
    for (const s of spots) {
      const dx = Math.max(Math.abs(s.x - 100) - 40, 0), dy = Math.max(Math.abs(s.y - 200) - 10, 0);
      expect(Math.hypot(dx, dy), JSON.stringify(s)).toBeGreaterThanOrEqual(2);
    }
  });

  it('tries a line further out, below and above, before giving up (a phone has little room beside a mark)', () => {
    expect(spots.some((s) => s.x === 100 && s.y > spots[0].y + 18)).toBe(true);
    expect(spots.some((s) => s.x === 100 && s.y < spots[1].y - 18)).toBe(true);
  });

  // A name reads as naming the mark it is nearest to (the phone had the goblins' by the wolves).
  const size = { w: 80, h: 18 };
  const own = { x: 100, y: 200, r: 20 };

  it('puts first the spots that are nearer their own mark than any other', () => {
    const below = { x: 100, y: 262, r: 20 }; // another host just under it: the spot below would read as its name
    const sorted = orderSpots(spots, size, own, [below], []);
    expect(sorted[0]).toEqual(spots[1]);
    expect(sorted.indexOf(spots[0])).toBeGreaterThan(sorted.indexOf(spots[2]));
    // With nothing against any of them they come as given, and only as many as could ever be wanted.
    expect(orderSpots(spots, size, own, [], [])).toEqual(spots.slice(0, 12));
  });

  it('then keeps off a place\'s name, but never at the price of leaving its own mark', () => {
    const name = { x: spots[0].x - 5, y: spots[0].y - 5, w: 10, h: 10 };
    expect(orderSpots(spots, size, own, [], [name])[0]).toEqual(spots[1]);
    // Everywhere clear of the place's name is by the other mark: the name by its own mark wins.
    const near = spots.slice(0, 4);
    const others = near.slice(1).map((s) => ({ x: s.x, y: s.y, r: 2 }));
    expect(orderSpots(near, size, own, others, [name])[0]).toEqual(spots[0]);
  });

  const through = (s: { x: number; y: number }, half = 0) => ({ a: { x: s.x - 200, y: s.y }, b: { x: s.x + 200, y: s.y }, half });

  it('never takes a spot a road or a tail crosses, whatever else it costs (#205)', () => {
    expect(orderSpots(spots, size, own, [], [], [through(spots[0])])).not.toContainEqual(spots[0]);
    // A place's name under the one clear spot: the road is still the worse of the two.
    const name = { x: spots[1].x - 5, y: spots[1].y - 5, w: 10, h: 10 };
    expect(orderSpots(spots.slice(0, 2), size, own, [], [name], [through(spots[0])])).toEqual([spots[1]]);
    // Crossed everywhere: no name at all, rather than one with a road through it.
    expect(orderSpots(spots.slice(0, 2), size, own, [], [], [through(spots[0]), through(spots[1])])).toEqual([]);
  });

  it('counts the width a road or a tail is drawn with, not only its middle (#205)', () => {
    const beside = { x: 0, y: spots[0].y + size.h / 2 + 5 };
    expect(orderSpots([spots[0]], size, own, [], [], [through(beside, 4)])).toEqual([spots[0]]);
    expect(orderSpots([spots[0]], size, own, [], [], [through(beside, 6)])).toEqual([]);
  });

  it('when every spot is by another mark too, takes the one that hides least of them, and drops those that stray from its own', () => {
    // Marks all round: one on the spot below, two on the spot above.
    const others = [{ x: 100, y: 232, r: 4 }, { x: 90, y: 168, r: 4 }, { x: 110, y: 168, r: 4 }, { x: 143 + 40, y: 200, r: 4 }, { x: 57 - 40, y: 200, r: 4 }];
    const sorted = orderSpots(spots.slice(0, 2), size, own, others, []);
    expect(sorted).toEqual([spots[0], spots[1]]);
    // A line further out and on another mark would read as that mark's name: left out altogether.
    const far = spots.find((s) => s.x === 100 && s.y > spots[0].y)!;
    expect(orderSpots([far], size, own, [{ x: far.x, y: far.y, r: 4 }], [])).toEqual([]);
    expect(orderSpots([far], size, own, [], [])).toEqual([far]);
  });

  it('counts how much of the other marks a spot would hide, not only how many', () => {
    // A sliver of one mark below; most of a big one above.
    const others = [{ x: 100, y: 245, r: 6 }, { x: 100, y: 160, r: 20 }];
    expect(orderSpots([spots[1], spots[0]], size, own, others, [])[0]).toEqual(spots[0]);
  });

  it('has places further out too, nearest first, for a mark with roads close round it (#205)', () => {
    const at = { x: 100, y: 200 };
    const more = tagSpots(at, 20, 80, 0, 30);
    const gaps = more.map((s) => Math.hypot(Math.max(Math.abs(s.x - at.x) - 40, 0), Math.max(Math.abs(s.y - at.y) - 15, 0)));
    // Clear of the mark, and never more than a couple of lines of names from it.
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(20);
      expect(gap).toBeLessThanOrEqual(20 + 56);
    }
    expect(Math.max(...gaps.slice(0, 8))).toBeLessThan(30);
    expect(Math.max(...gaps)).toBeGreaterThan(60);
  });

  it('stands a taller name as far from its mark as a short one', () => {
    const one = tagSpots({ x: 100, y: 200 }, 20, 80, 0), two = tagSpots({ x: 100, y: 200 }, 20, 80, 0, 30);
    expect(two[0].y - 15).toBe(one[0].y - 9);
    expect(two[1].y + 15).toBe(one[1].y + 9);
  });

  it('goes over a flight, which is drawn above its ground', () => {
    const up = tagSpots({ x: 100, y: 200 }, 20, 80, 16);
    expect(up[1].y).toBe(spots[1].y - 16);
    expect(up[0]).toEqual(spots[0]);
  });
});

describe('breakName: a host\'s long name in two lines (#205)', () => {
  it('leaves a short name, and a single word, as it is', () => {
    expect(breakName('Beorn')).toEqual(['Beorn']);
    expect(breakName('The Wargs')).toEqual(['The Wargs']);
    expect(breakName('Supercalifragilistic')).toEqual(['Supercalifragilistic']);
  });

  it('breaks between words, where the longer line is shortest', () => {
    expect(breakName('Goblins of the Misty Mountains')).toEqual(['Goblins of the', 'Misty Mountains']);
    expect(breakName('Enanos de las Colinas de Hierro')).toEqual(['Enanos de las', 'Colinas de Hierro']);
    expect(breakName('Elves of Mirkwood')).toEqual(['Elves of', 'Mirkwood']);
  });
});

describe('riverPx: how wide a river is drawn (#143)', () => {
  it('is wider for a longer river, and bounded in pixels at every zoom', () => {
    for (const ppu of [2, 8, 30, 120]) {
      expect(riverPx(120, ppu)).toBeGreaterThan(riverPx(25, ppu));
      expect(riverPx(120, ppu)).toBeLessThanOrEqual(7);
      expect(riverPx(5, ppu)).toBeGreaterThanOrEqual(1.2);
    }
  });
});

describe('coverOf: what of the page lies over the map (#143)', () => {
  const view = { x: 76, y: 0, w: 314, h: 800 };
  const bar = { x: 88, y: 16, w: 290, h: 44 };
  const transport = { x: 88, y: 640, w: 290, h: 100 };
  const small = { x: 76, y: 780, w: 314, h: 20 };
  const card = { x: 88, y: 68, w: 290, h: 90 };

  it('takes the whole band from the top down to the foot of the title bar, and hides the diamonds there', () => {
    const [top] = coverOf(view, { bar, foot: [], over: [] });
    expect(top).toEqual({ x: 0, y: 0, w: 314, h: 60, marks: true });
  });

  it('takes everything from the transport down, the small print under it included', () => {
    const rects = coverOf(view, { foot: [transport, small], over: [] });
    expect(rects).toEqual([{ x: 0, y: 640, w: 314, h: 160 }]);
    // With no transport (an atlas), only the small print.
    expect(coverOf(view, { foot: [small], over: [] })).toEqual([{ x: 0, y: 780, w: 314, h: 20 }]);
  });

  it('keeps the card as it is, in the map\'s own pixels, and drops what is not shown', () => {
    const hidden = { x: 0, y: 0, w: 0, h: 0 };
    expect(coverOf(view, { bar: hidden, foot: [hidden], over: [card, hidden] })).toEqual([{ x: 12, y: 68, w: 290, h: 90 }]);
  });
});

describe('slideOntoMap: no empty dark above the map when there is map below (#143)', () => {
  const slab = { z0: -40, z1: 160 };
  const phone = { w: 390, h: 844 };
  const shot = { x: 18, z: -5, width: 56 };
  const keep = { z: -20, top: 150 };

  it('slides a tall view south until the map\'s edge is off the top of the screen, or the subject reaches the card', () => {
    expect(screenY(shot, slab.z0, phone)).toBeGreaterThan(150);          // the dark, as it was
    const slid = slideOntoMap(shot, phone, slab, keep);
    expect(slid.z).toBeGreaterThan(shot.z);
    expect(screenY(slid, slab.z0, phone)).toBeLessThan(screenY(shot, slab.z0, phone) - 60);
    expect(screenY(slid, keep.z, phone)).toBeGreaterThanOrEqual(150 - 1e-6);
    expect(slid.x).toBe(shot.x);
    expect(slid.width).toBe(shot.width);
  });

  it('stops where the edge reaches the top: it never slides further than the dark it is closing', () => {
    const slid = slideOntoMap(shot, phone, slab, { z: 60, top: 0 });
    expect(screenY(slid, slab.z0, phone)).toBeCloseTo(0, 6);
  });

  it('leaves a shot with no dark above it, and one whose map would only move the dark below', () => {
    expect(slideOntoMap({ x: 0, z: 40, width: 20 }, phone, slab, keep)).toEqual({ x: 0, z: 40, width: 20 });
    const whole = { x: 20, z: 60, width: 210 };
    expect(slideOntoMap(whole, phone, slab, { z: 150, top: 0 })).toEqual(whole);
  });

  it('centres a map shorter than the screen between the card and the small print, so the dark is split (#179)', () => {
    const wide = { x: 20, z: 20, width: 170 };                        // T.A. 3019 on a phone: dark mostly above
    const slid = slideOntoMap(wide, phone, slab, { z: 20, top: 150, card: 145, foot: 40 });
    const above = screenY(slid, slab.z0, phone) - 145, under = 844 - 40 - screenY(slid, slab.z1, phone);
    expect(above).toBeCloseTo(under, 6);
    expect(slid.x).toBe(wide.x);
    expect(slid.width).toBe(wide.width);
  });

  it('centres it too when the dark is all above and the map would still fit between the two (#179)', () => {
    const wide = { x: 20, z: 6, width: 130 };                          // T.A. 2941: the map's southern edge at the foot
    const map = { z0: -40, z1: 185 };
    expect(screenY(wide, map.z0, phone)).toBeGreaterThan(145);
    expect(screenY(wide, map.z1, phone)).toBeGreaterThanOrEqual(844);
    const slid = slideOntoMap(wide, phone, map, { z: 6, top: 150, card: 145, foot: 40 });
    expect(screenY(slid, map.z0, phone) - 145).toBeCloseTo(844 - 40 - screenY(slid, map.z1, phone), 6);
  });

  it('but never so far that what the shot is about goes up under the card', () => {
    const wide = { x: 20, z: 20, width: 170 };
    const slid = slideOntoMap(wide, phone, slab, { z: -40, top: 400, card: 145, foot: 40 });
    expect(screenY(slid, -40, phone)).toBeGreaterThanOrEqual(400 - 1e-6);
  });

  it('measures a phone by the shot\'s own phone width', () => {
    const held = { x: 18, z: -30, width: 56, portrait: 20 };
    const slid = slideOntoMap(held, phone, slab, keep);
    const asDrawn = { x: slid.x, z: slid.z, width: 20 };
    expect(screenY(asDrawn, slab.z0, phone)).toBeLessThanOrEqual(1e-6);
  });
});

describe('keyFolds: a crowded year keeps its key to one line (#143)', () => {
  it('shows the key of a year of a few journeys, and folds one too long to read beside the map', () => {
    expect(keyFolds(3)).toBe(false);
    expect(keyFolds(6)).toBe(false);
    expect(keyFolds(17)).toBe(true);                          // T.A. 3019
    expect(keyFolds(ROAD_COLOURS.length + 1)).toBe(true);     // and any year whose colours start again
  });
});

describe('offRoads: a name stands off the roads where it can (#143)', () => {
  const size = { w: 100, h: 18 };
  const above = { x: 200, y: 78 }, below = { x: 200, y: 122 }, right = { x: 264, y: 100 };
  const road = [{ x: 0, y: 80 }, { x: 400, y: 80 }];

  it('puts the spots no road crosses first, in the order they were offered', () => {
    expect(offRoads(size, [above, below, right], [road])).toEqual([below, right, above]);
  });

  it('keeps the offered order when every spot, or none, is crossed', () => {
    expect(offRoads(size, [above, below], [])).toEqual([above, below]);
    expect(offRoads(size, [above, below], [road, [{ x: 200, y: 0 }, { x: 200, y: 300 }]])).toEqual([above, below]);
  });

  it('is not troubled by a road that stops short of the name', () => {
    expect(offRoads(size, [above, below], [[{ x: 0, y: 80 }, { x: 140, y: 80 }]])).toEqual([above, below]);
  });

  it('sees a road that cuts a corner of the name', () => {
    expect(offRoads(size, [above, below], [[{ x: 130, y: 90 }, { x: 170, y: 60 }]])).toEqual([below, above]);
  });
});

describe('roadStyles: no two roads of a year are drawn alike (#179)', () => {
  const road = (told: number, length = 10) => ({
    legs: Array.from({ length: Math.max(1, told) }, (_, i) => ({ told: i < told, path: [[0, 0], [length, 0]] as [number, number][] })),
  });
  const key = (s: { colour: string; pattern: string }) => `${s.colour} ${s.pattern}`;

  it('gives seventeen roads (T.A. 3019) seventeen different lines', () => {
    const styles = roadStyles(Array.from({ length: 17 }, () => road(1)));
    expect(new Set(styles.map(key)).size).toBe(17);
    expect(styles.filter((s) => s.pattern === 'solid')).toHaveLength(ROAD_COLOURS.length);
  });

  it('keeps the solid lines for the roads with most told, then the longest', () => {
    const minor = Array.from({ length: ROAD_COLOURS.length }, () => road(1));
    const styles = roadStyles([...minor, road(5), road(1, 90)]);
    expect(styles[8].pattern).toBe('solid');
    expect(styles[9].pattern).toBe('solid');
    expect(styles.slice(6, 8).map((s) => s.pattern)).toEqual(['dashed', 'dashed']);
  });

  it('leaves a year with no more roads than colours as it was: the colours in order, all solid', () => {
    expect(roadStyles([road(0), road(4), road(2)])).toEqual(ROAD_COLOURS.slice(0, 3).map((colour) => ({ colour, pattern: 'solid' })));
  });

  it('takes its colours from the palette it is given', () => {
    expect(roadStyles([road(1)], PALETTES.b.roads)[0].colour).toBe(PALETTES.b.roads[0]);
  });
});

describe('swatchStyle: the key shows the line the map draws (#179)', () => {
  it('is the colour for a solid road, and the colour in dashes over the casing for a patterned one', () => {
    expect(swatchStyle({ colour: '#b23a22', pattern: 'solid' })).toBe('background:#b23a22');
    const { on, off } = ROAD_DASHES.dashed;
    expect(swatchStyle({ colour: '#b23a22', pattern: 'dashed' })).toBe(`background:repeating-linear-gradient(90deg, #b23a22 0 ${on}px, var(--map-casing) ${on}px ${on + off}px)`);
    expect(swatchStyle({ colour: '#b23a22', pattern: 'dotted' })).not.toBe(swatchStyle({ colour: '#b23a22', pattern: 'dashed' }));
  });
});

describe('clusterMarks: a crowd of diamonds becomes one (#179)', () => {
  const m = (id: string, x: number, y: number, weight = 1, keep = false) => ({ id, x, y, weight, keep });

  it('gathers three or more under the one with the most scenes, seed first', () => {
    expect(clusterMarks([m('a', 0, 0), m('city', 10, 0, 7), m('c', 20, 4)], 26)).toEqual([[1, 0, 2]]);
  });

  it('leaves a pair alone: two can be parted and both aimed at', () => {
    expect(clusterMarks([m('erebor', 0, 0), m('dale', 8, 0)], 26)).toEqual([]);
  });

  it('reaches from the seed only, never along a chain that would swallow a whole country', () => {
    const chain = Array.from({ length: 12 }, (_, i) => m(`p${String(i).padStart(2, '0')}`, i * 20, 0));
    const clusters = clusterMarks(chain, 26);
    expect(clusters.length).toBeGreaterThan(1);
    for (const c of clusters) for (const i of c) expect(Math.abs(chain[i].x - chain[c[0]].x)).toBeLessThanOrEqual(26);
    // And no mark is in two of them.
    expect(new Set(clusters.flat()).size).toBe(clusters.flat().length);
  });

  it('never takes in the place the view is framed on', () => {
    const clusters = clusterMarks([m('city', 0, 0, 20, true), m('a', 5, 0), m('b', 0, 5), m('c', 5, 5)], 26);
    expect(clusters).toEqual([[1, 2, 3]]);
  });

  it('is the same wherever the view has been panned to', () => {
    const marks = [m('a', 3, 3), m('b', 20, 8), m('c', 11, 20), m('d', 90, 90)];
    const panned = marks.map((p) => ({ ...p, x: p.x - 400, y: p.y + 250 }));
    expect(clusterMarks(panned, 26)).toEqual(clusterMarks(marks, 26));
  });
});

describe('nameSpots: where a name may stand (#179)', () => {
  const view = { w: 390, h: 844 };
  const size = { w: 120, h: 18 };
  const mark = { x: 200, y: 400 };
  const point = { kind: 'point' as const, mark, home: { x: 200, y: 374 }, size, view, others: [] };

  it('tries above its mark, then below, then the same a little to either side, never off its own point', () => {
    const spots = nameSpots(point);
    expect(spots.slice(0, 2)).toEqual([{ x: 200, y: 374 }, { x: 200, y: 426 }]);
    expect(spots.some((s) => s.x !== mark.x)).toBe(true);
    for (const s of spots.filter((s) => s.y !== mark.y)) expect(Math.abs(s.x - mark.x)).toBeLessThan(size.w / 2);
  });

  it('stands beside its mark when nothing over or under it will do: last, and hard against it', () => {
    const spots = nameSpots(point);
    const beside = spots.slice(-2);
    expect(beside.map((s) => s.y)).toEqual([mark.y, mark.y]);
    // The near end clears the room the mark takes (a diamond's, 11 px either side, unless told), to the right and then to the left.
    const placed = (spot: { x: number; y: number }) => placeNames([{ id: 'mark', ...mark, w: 22, h: 22, priority: 2, always: true }, { id: 'name', ...size, ...spot, priority: 1 }]).has('name');
    expect(placed(beside[0]) && placed(beside[1])).toBe(true);
    expect(beside[0].x - size.w / 2 - mark.x).toBe(15);
    expect(nameSpots({ ...point, room: 15 }).slice(-2)[0].x - size.w / 2 - mark.x).toBe(19);   // a cluster takes more
    expect(beside[1].x).toBe(2 * mark.x - beside[0].x);
    // A region or a long place is never moved aside.
    for (const kind of ['region', 'long'] as const) expect(nameSpots({ ...point, kind, reach: 200 }).every((s) => s.x === mark.x)).toBe(true);
  });

  it('gives the place the view is framed on a second row', () => {
    expect(nameSpots({ ...point, more: true }).some((s) => Math.abs(s.y - mark.y) > 40)).toBe(true);
    expect(nameSpots(point).some((s) => Math.abs(s.y - mark.y) > 40)).toBe(false);
  });

  it('nudges the name of a place by the edge of the screen inward, while it still spans the place', () => {
    const at = { x: 372, y: 400 };
    const spots = nameSpots({ ...point, mark: at, home: { x: 372, y: 374 } }).filter((s) => onScreen({ id: '', priority: 0, ...size, ...s }, view));
    expect(spots[0]).toEqual({ x: view.w - size.w / 2, y: 374 });
    // Too far out to be nudged and still be its name: nowhere.
    const off = { x: 440, y: 400 };
    expect(nameSpots({ ...point, mark: off, home: { x: 440, y: 374 } }).filter((s) => onScreen({ id: '', priority: 0, ...size, ...s }, view))).toEqual([]);
  });

  // The stage asks for a few pixels to spare at the edges (`whole`), so a nudge to the very edge was never taken:
  // the Bag End end of the road on a phone went unnamed (#237).
  it('nudges it in as far as the room the stage keeps at the edges', () => {
    for (const at of [{ x: 20, y: 400 }, { x: 372, y: 400 }]) {
      const spots = nameSpots({ ...point, mark: at, home: { x: at.x, y: 374 }, spare: 4 }).filter((s) => onScreen({ id: '', priority: 0, ...size, ...s }, view, 4));
      expect(spots[0]).toEqual({ x: at.x < 100 ? size.w / 2 + 4 : view.w - size.w / 2 - 4, y: 374 });
    }
  });

  // A name nudged off the edge still lies over its own point: only another scene's mark can claim it. A plain stud
  // beside it (Annúminas, half off a phone, by Bag End) does not (#237).
  it('keeps the nudge by the edge beside a plain stud, but not beside another mark', () => {
    const at = { x: 20, y: 400 }, by = { x: 0, y: 376 };
    const edge = { ...point, mark: at, home: { x: 20, y: 374 } };
    const nudged = { x: size.w / 2, y: 374 };
    expect(nameSpots({ ...edge, studs: [by] })).toContainEqual(nudged);
    expect(nameSpots({ ...edge, others: [by] })).not.toContainEqual(nudged);
    // Anywhere else a moved name still keeps clear of studs too.
    expect(nameSpots({ ...point, studs: [{ x: 230, y: 400 }] }).filter((s) => s.x > mark.x)).toEqual([]);
  });

  it('never moves a name to where it would be nearer another place\'s mark than its own', () => {
    const neighbour = { x: 230, y: 400 };
    const spots = nameSpots({ ...point, others: [neighbour] });
    expect(spots.filter((s) => s.x > mark.x)).toEqual([]);
    expect(spots.some((s) => s.x < mark.x)).toBe(true);
  });

  it('moves a region\'s name up or down within the region, and never aside', () => {
    const region = { ...point, kind: 'region' as const, home: mark, reach: 60 };
    const spots = nameSpots(region);
    expect(spots[0]).toEqual(mark);
    expect(spots.length).toBeGreaterThan(1);
    for (const s of spots) { expect(s.x).toBe(mark.x); expect(Math.abs(s.y - mark.y)).toBeLessThanOrEqual(60 * 0.6); }
    expect(nameSpots({ ...region, reach: 10 })).toEqual([mark]);
  });

  it('slides a long place\'s name along its course, and never nudges it inward', () => {
    const along = [{ x: 380, y: 300 }];
    const long = { ...point, kind: 'long' as const, mark: { x: 380, y: 400 }, home: { x: 380, y: 400 }, along };
    expect(nameSpots(long)).toEqual([{ x: 380, y: 400 }, ...along]);
  });
});

describe('offRoads: a name keeps off other places\' pins too, roads first (#179)', () => {
  const size = { w: 60, h: 18 };
  const spots = [{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 0, y: 200 }];
  const road = [{ x: -50, y: 0 }, { x: 50, y: 0 }];

  it('takes a spot clear of both before one on a pin, and one on a pin before one on a road', () => {
    expect(offRoads(size, spots, [road], [{ x: 10, y: 102 }])).toEqual([spots[2], spots[1], spots[0]]);
  });
});

describe('placeNames: a name that is never left out (#179)', () => {
  it('with every spot taken, stands where it covers least', () => {
    const block = (id: string, x: number, y: number) => ({ id, x, y, w: 22, h: 22, priority: 9, always: true });
    const name = { id: 'focus', x: 0, y: 0, w: 60, h: 18, priority: 1, always: true, elsewhere: [{ x: 0, y: 100 }] };
    // Two marks lie where it would stand first, one at the edge of the other spot.
    const placed = placeNames([block('a', -10, 0), block('b', 12, 0), block('c', 40, 100), name]);
    expect(placed.get('focus')).toEqual({ x: 0, y: 100 });
  });
});

describe('regionWeight: a country is named for what happens in it, not for its size (#179)', () => {
  const pl = (id: string, map: object) => ({ id, map: [{ on: 'middle-earth' as const, ...map }] }) as unknown as Place;
  const places = [pl('shire', { x: 0, z: 0, radius: 7 }), pl('hobbiton', { x: 1, z: 1 }), pl('far', { x: 40, z: 0 }), pl('river', { x: 20, z: 0, line: [[20, -30], [20, 30]], width: 4 }), pl('ford', { x: 21, z: 10 })];
  const events = [{ place: 'shire' }, { place: 'hobbiton' }, { place: 'hobbiton' }, { place: 'far' }, { place: 'ford' }];

  it('counts the scenes standing within it, its own among them', () => {
    expect(regionWeight(places[0].map![0], places, events, 'middle-earth')).toBe(3);
  });

  it('measures a long place across its course, not from its anchor', () => {
    expect(regionWeight(places[3].map![0], places, events, 'middle-earth')).toBe(1);
  });

  it('from the real content, puts the Shire above the Blue Mountains', () => {
    const weight = (id: string) => regionWeight(mapPoint(ix.places.find((p) => p.id === id)!, 'middle-earth')!, ix.places, ix.events, 'middle-earth');
    expect(weight('the-shire')).toBeGreaterThan(weight('ered-luin'));
  });
});

describe('seaSpots and onWater: where a sea can be named (#179)', () => {
  // A square sea with a headland bitten out of its east side.
  const sea: [number, number][] = [[0, 0], [20, 0], [20, 8], [12, 10], [20, 12], [20, 20], [0, 20]];

  it('offers points on its water, the farthest from any coast first', () => {
    const spots = seaSpots(sea, 2);
    expect(spots.length).toBeGreaterThan(20);
    for (const [x, z] of spots) expect(insidePolygon(x, z, sea)).toBe(true);
    expect(distanceToPolygon(spots[0][0], spots[0][1], sea)).toBeGreaterThanOrEqual(distanceToPolygon(spots[10][0], spots[10][1], sea));
    expect(distanceToPolygon(spots[0][0], spots[0][1], sea)).toBeGreaterThan(5);
  });

  it('says a name fits only where the whole of it is on the water', () => {
    expect(onWater(sea, 8, 10, 3, 1)).toBe(true);
    expect(onWater(sea, 1, 10, 3, 1)).toBe(false);    // over the western shore
    expect(onWater(sea, 14, 10, 3, 1)).toBe(false);   // over the headland, both ends in the water above and below it
  });
});

describe('listPlace: how a mark\'s list of scenes opens (#179)', () => {
  const view = { w: 390, h: 844 };
  it('opens down from a mark in the upper half, up from one in the lower, so a long list stays on the screen', () => {
    expect(listPlace({ x: 195, y: 200 }, 220, view).up).toBe(false);
    expect(listPlace({ x: 195, y: 600 }, 220, view).up).toBe(true);
  });
  it('is moved in from the side by what would be cut off, and not otherwise', () => {
    expect(listPlace({ x: 195, y: 200 }, 220, view).dx).toBe(0);
    const right = listPlace({ x: 380, y: 200 }, 220, view);
    expect(380 + right.dx + 110).toBe(view.w - 8);
    const left = listPlace({ x: 10, y: 200 }, 220, view);
    expect(10 + left.dx - 110).toBe(8);
  });
});

describe('onScreenRuns: only the road a name could meet (#179)', () => {
  const view = { w: 390, h: 844 };
  const at = (x: number, y: number) => ({ x, y });

  it('keeps every stretch that touches the screen, in unbroken runs, and drops the rest', () => {
    const line = [at(-900, 100), at(-500, 100), at(200, 100), at(900, 100), at(900, 900), at(900, 2000), at(100, 2000), at(100, 400)];
    expect(onScreenRuns([line], view, 20)).toEqual([[at(-500, 100), at(200, 100), at(900, 100)], [at(100, 2000), at(100, 400)]]);
  });

  it('keeps a stretch that crosses the screen with both its ends off it', () => {
    expect(onScreenRuns([[at(-100, 400), at(500, 400)]], view, 0)).toEqual([[at(-100, 400), at(500, 400)]]);
  });

  it('changes nothing a name on the screen could tell: the same spots are crossed', () => {
    const roads = [[at(-900, -900), at(-600, 2000), at(195, 400), at(1500, 410)]];
    const runs = onScreenRuns(roads, view, 40);
    for (let x = 60; x < 360; x += 30) {
      for (let y = 20; y < 820; y += 40) expect(crossesRoad({ w: 100, h: 24 }, { x, y }, runs)).toBe(crossesRoad({ w: 100, h: 24 }, { x, y }, roads));
    }
  });
});

describe('clearSpots: no spot a road is drawn through (#237)', () => {
  const size = { w: 60, h: 18 };
  const road = (y: number, half: number) => ({ a: { x: 0, y }, b: { x: 400, y }, half });

  it('drops a spot the ribbon reaches, by its width and not only its middle line', () => {
    const spots = [{ x: 100, y: 100 }, { x: 100, y: 130 }];
    // The first name's foot is at 109: a line just below it, drawn 3 px to either side, is on the name.
    expect(clearSpots(spots, size, [road(111, 3)])).toEqual([{ x: 100, y: 130 }]);
    expect(clearSpots(spots, size, [road(113, 5)])).toEqual([{ x: 100, y: 130 }]);
    expect(clearSpots(spots, size, [road(113, 3)])).toEqual(spots);
  });

  it('keeps every spot, in order, with no road near', () => {
    const spots = [{ x: 100, y: 100 }, { x: 50, y: 60 }];
    expect(clearSpots(spots, size, [road(400, 4)])).toEqual(spots);
    expect(clearSpots(spots, size, [])).toEqual(spots);
  });
});

describe('furtherSpots: where else to try when a road is through every usual spot (#237)', () => {
  const mark = { x: 200, y: 400 }, size = { w: 90, h: 18 }, view = { w: 900, h: 800 };
  const point = { kind: 'point' as const, mark, home: { x: 200, y: 383 }, size, view, others: [] };
  const key = (s: { x: number; y: number }) => `${Math.round(s.x)} ${Math.round(s.y)}`;

  it('offers a single place new spots, none of them far from its mark', () => {
    const usual = new Set(nameSpots(point).map(key));
    const further = furtherSpots(point);
    expect(further.filter((s) => !usual.has(key(s))).length).toBeGreaterThan(8);
    for (const s of further) {
      expect(Math.max(Math.abs(s.x - mark.x) - size.w / 2, 0), key(s)).toBeLessThanOrEqual(24);
      expect(Math.max(Math.abs(s.y - mark.y) - size.h / 2, 0), key(s)).toBeLessThanOrEqual(45);
    }
  });

  it('never one that is nearer another place', () => {
    const other = { x: 200, y: 345 };
    const gap = (s: { x: number; y: number }, p: { x: number; y: number }) => Math.hypot(Math.max(Math.abs(s.x - p.x) - size.w / 2, 0), Math.max(Math.abs(s.y - p.y) - size.h / 2, 0));
    for (const from of [{ others: [other] }, { others: [], studs: [other] }]) {
      const further = furtherSpots({ ...point, ...from });
      expect(further.length).toBeGreaterThan(0);
      for (const s of further) expect(gap(s, mark), key(s)).toBeLessThan(gap(s, other));
    }
  });

  it('looks a little wider for the place the view was framed on, still nearest its own mark', () => {
    const region = { ...point, kind: 'region' as const, home: mark, reach: 150 };
    expect(furtherSpots({ ...region, more: true }).some((s) => s.x !== mark.x)).toBe(true);   // its ring says which it is
    const reachOf = (spots: { x: number; y: number }[]) => Math.max(...spots.map((s) => Math.hypot(s.x - mark.x, s.y - mark.y)));
    expect(reachOf(furtherSpots({ ...point, more: true }))).toBeGreaterThan(reachOf(furtherSpots(point)));
    const other = { x: 260, y: 400 };
    for (const s of furtherSpots({ ...region, more: true, others: [other] })) expect(s.x, key(s)).toBeLessThan(231);
  });

  it('moves a region only up and down, within itself, and leaves a long place to its course', () => {
    const region = furtherSpots({ ...point, kind: 'region', home: mark, reach: 150 });
    expect(region.length).toBeGreaterThan(4);
    expect(region.every((s) => s.x === mark.x && Math.abs(s.y - mark.y) <= 90)).toBe(true);
    expect(furtherSpots({ ...point, kind: 'long' })).toEqual([]);
  });
});
