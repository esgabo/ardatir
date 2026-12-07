// The world view's pure parts (docs/DESIGN.md §2, World): how a map is framed and which names it
// shows, and where the World button opens from an event — against the real content.

import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { boundsOf } from '../src/scene/mapTerrain.ts';
import { PLACE_NAMES_BELOW, behindAny, regionNamed, courseOutline, focusFraming, isRegion, mapPoint, namesShown, onScreen, pinScale, scopeFraming, spreadMarks, wholeMapFraming, placeNames, tagSpots, orderSpots, riverPx, coverOf, slideOntoMap, keyFolds, offRoads, ROAD_COLOURS } from '../src/scene/mapView.ts';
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
  it('frames the whole map on its centre, wide enough for the longer side', () => {
    const b = boundsOf(geo, 0);
    const f = wholeMapFraming(geo, 0.46);
    expect(f.x).toBeCloseTo((b.x0 + b.x1) / 2, 6);
    expect(f.z).toBeCloseTo((b.z0 + b.z1) / 2, 6);
    expect(f.width).toBeGreaterThanOrEqual(Math.max(b.x1 - b.x0, b.z1 - b.z0));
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
    expect(orderSpots(spots, size, own, [], [])).toEqual(spots);
  });

  it('then keeps off a place\'s name, but never at the price of leaving its own mark', () => {
    const name = { x: spots[0].x - 5, y: spots[0].y - 5, w: 10, h: 10 };
    expect(orderSpots(spots, size, own, [], [name])[0]).toEqual(spots[1]);
    // Everywhere clear of the place's name is by the other mark: the name by its own mark wins.
    const near = spots.slice(0, 4);
    const others = near.slice(1).map((s) => ({ x: s.x, y: s.y, r: 2 }));
    expect(orderSpots(near, size, own, others, [name])[0]).toEqual(spots[0]);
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

  it('goes over a flight, which is drawn above its ground', () => {
    const up = tagSpots({ x: 100, y: 200 }, 20, 80, 16);
    expect(up[1].y).toBe(spots[1].y - 16);
    expect(up[0]).toEqual(spots[0]);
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
