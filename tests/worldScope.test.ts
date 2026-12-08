// What the world view tells at a year (docs/DESIGN.md §2, World; #138): the roads of the journeys
// that run through it, with the legs we have told marked, and a diamond for every place a scene of
// that year stands in. Pure: the stage only draws what is decided here. Against the real content
// where the acceptance criteria name it, and a small made-up index where one rule needs a corner.

import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { nearestOnLine } from '../src/data/geometry.ts';
import { momentSpan, parseMoment } from '../src/moment.ts';
import { roadStyles } from '../src/scene/mapView.ts';
import { diamondsAt, roadOf, scopeAt, scopeBounds, strandSlot, strands, type Road } from '../src/worldScope.ts';
import type { ContentIndex, EventSummary, Journey, Place } from '../src/data/types.ts';

let ix: ContentIndex;
beforeAll(() => { ix = buildContent(path.resolve(import.meta.dirname, '..', 'content')).index; });

const span = (where: string) => momentSpan(parseMoment(where, ix.ages)!, ix.ages)!;
const journey = (id: string) => ix.journeys.find((j) => j.id === id)!;
const HOBBIT = ['gandalfs-road-2941', 'the-road-to-erebor', 'there-and-back-again'];

describe('scopeAt: a year of the atlas', () => {
  it('third-age 2941 on middle-earth is exactly the three Hobbit journeys', () => {
    const s = scopeAt(ix, 'middle-earth', span('third-age/2941'));
    expect(s.roads.map((r) => r.id).sort()).toEqual(HOBBIT);
  });

  it('every stop of those journeys is pinned: it has a point on the map', () => {
    for (const id of HOBBIT) {
      for (const w of journey(id).waypoints) {
        const p = ix.places.find((x) => x.id === w.place)!;
        expect(p.map?.some((m) => m.on === 'middle-earth'), `${id}: ${w.place}`).toBe(true);
      }
    }
  });

  it('an empty year scopes to nothing', () => {
    // Nothing of ours stands in the year 1000 of the Third Age: no road, no scene.
    const s = scopeAt(ix, 'middle-earth', span('third-age/1000'));
    expect(s).toMatchObject({ roads: [], diamonds: [], empty: true });
  });

  it('a map with no places of the year says nothing, whatever year it is', () => {
    expect(scopeAt(ix, 'numenor', span('third-age/2941')).empty).toBe(true);
  });

  it("Erebor's 2941 scenes make one diamond", () => {
    const s = scopeAt(ix, 'middle-earth', span('third-age/2941'));
    const atErebor = ix.events.filter((e) => e.place === 'erebor' && e.span && e.span.from < span('third-age/2941').to && e.span.to > span('third-age/2941').from);
    expect(atErebor.length).toBeGreaterThan(1); // the premise: more than one scene, or this tests nothing
    const diamonds = s.diamonds.filter((d) => d.place === 'erebor');
    expect(diamonds).toHaveLength(1);
    expect(diamonds[0].events.sort()).toEqual(atErebor.map((e) => e.id).sort());
  });
});

describe('scopeAt: only the scenes a year can honestly hold', () => {
  const W = { from: 100, to: 101 };
  const at = (id: string, from: number, to: number): EventSummary => ({ id, place: 'a', span: { from, to }, title: { en: id } }) as unknown as EventSummary;
  const scope = (...events: EventSummary[]) => scopeAt({ journeys: [], places: [pl('a', 1, 2)], events }, 'middle-earth', W).diamonds.flatMap((d) => d.events);

  it('2941 has no diamond for the Bombadil poems, which are only dated within centuries', () => {
    const s = scopeAt(ix, 'middle-earth', span('third-age/2941'));
    const ids = s.diamonds.flatMap((d) => d.events);
    expect(ids).not.toContain('the-adventures-of-tom-bombadil');
    expect(ids).not.toContain('bombadil-goes-boating');
    expect(ids).toContain('roast-mutton'); // and the scenes that are dated to the year are all still there
  });

  it('a scene dated to exactly the year is on that year, and a scene of many years is on none', () => {
    expect(scope(at('year', 100, 101))).toEqual(['year']);
    expect(scope(at('centuries', 50, 150))).toEqual([]);
  });

  it('a range across the turn of the year is on both years it touches, never on a wider one', () => {
    // A winter scene (December to February) is honestly in both: its range is shorter than a year.
    expect(scope(at('yule', 100.9, 101.1))).toEqual(['yule']);
    expect(scopeAt({ journeys: [], places: [pl('a', 1, 2)], events: [at('yule', 100.9, 101.1)] }, 'middle-earth', { from: 101, to: 102 }).diamonds).toHaveLength(1);
    expect(scope(at('years', 99.5, 101.5))).toEqual([]);
  });

  it('a best guess is never read: a scene is placed by its range, not by where `at` falls', () => {
    expect(scope({ ...at('guess', 50, 150), at: 100.5 } as EventSummary)).toEqual([]);
  });
});

describe('roadOf: a journey as legs', () => {
  const places = () => ix.places;

  it('is one leg between every two stops of a journey that is all on the map', () => {
    const j = journey('the-road-to-erebor');
    const legs = roadOf(j, places(), 'middle-earth');
    expect(legs).toHaveLength(j.waypoints.length - 1);
    expect(legs[0]).toMatchObject({ journey: 'the-road-to-erebor', from: 'bag-end', to: 'green-dragon' });
  });

  it('a leg is told when the stop it arrives at has an event', () => {
    const j = journey('there-and-back-again');
    const legs = roadOf(j, places(), 'middle-earth');
    for (const [i, leg] of legs.entries()) expect(leg.told, `${leg.from} → ${leg.to}`).toBe(!!j.waypoints[i + 1].event);
    // And the whole of the journey is not one or the other, or the distinction means nothing.
    expect(legs.some((l) => l.told)).toBe(true);
  });

  it('a leg whose arrival has no event is untold', () => {
    const j: Journey = { id: 'j', title: { en: 'J' }, characters: [], events: [], waypoints: [
      wp('a', 'e1'), wp('b'), wp('c', 'e3'),
    ] };
    const legs = roadOf(j, [pl('a', 0, 0), pl('b', 10, 0), pl('c', 20, 0)], 'middle-earth');
    expect(legs.map((l) => l.told)).toEqual([false, true]); // a → b arrives untold; b → c arrives at e3
  });

  it('a journey with one stop on the map is not drawn', () => {
    const j: Journey = { id: 'j', title: { en: 'J' }, characters: [], events: [], waypoints: [wp('a'), wp('far'), wp('farther')] };
    const places: Place[] = [pl('a', 0, 0), { ...pl('far', 0, 0), map: [{ on: 'beleriand', x: 5, z: 5 }] }, { ...pl('farther', 0, 0), map: undefined }];
    expect(roadOf(j, places, 'middle-earth')).toEqual([]);
  });

  it('never draws a leg across a stop that is on another map', () => {
    const j: Journey = { id: 'j', title: { en: 'J' }, characters: [], events: [], waypoints: [wp('a'), wp('away'), wp('b'), wp('c')] };
    const places: Place[] = [pl('a', 0, 0), { ...pl('away', 0, 0), map: undefined }, pl('b', 10, 0), pl('c', 20, 0)];
    expect(roadOf(j, places, 'middle-earth').map((l) => `${l.from}>${l.to}`)).toEqual(['b>c']);
  });

  it('a stop on a long place is passed through at the point of its course nearest where the road came from', () => {
    // Review of #136: the Mirkwood stop was the forest's anchor, so the roads dipped south of the Forest Gate and back.
    const j = journey('the-road-to-erebor');
    const legs = roadOf(j, places(), 'middle-earth');
    const into = legs.find((l) => l.to === 'mirkwood')!;
    const out = legs.find((l) => l.from === 'mirkwood')!;
    const wood = ix.places.find((p) => p.id === 'mirkwood')!.map!.find((m) => m.on === 'middle-earth')!;
    const gate = ix.places.find((p) => p.id === 'forest-gate')!.map!.find((m) => m.on === 'middle-earth')!;
    const [px, pz] = nearestOnLine(gate.x, gate.z, wood.line!);
    // The road enters the forest on its course, at the point nearest the Gate, and goes on from there.
    expect(into.path[into.path.length - 1]).toEqual([px, pz]);
    expect(out.path[0]).toEqual([px, pz]);
    // Nowhere does it wander south of the course's end or north of the Gate by more than the way the road goes.
    const farthestSouth = Math.max(...[...into.path, ...out.path].map((p) => p[1]));
    expect(farthestSouth).toBeLessThan(gate.z + 10);
  });

  it('the way home goes round the north end of Mirkwood, not back through the forest (The Hobbit, ch. 18)', () => {
    for (const id of ['there-and-back-again', 'gandalfs-road-2941']) {
      const legs = roadOf(journey(id), places(), 'middle-earth');
      const i = legs.findIndex((l) => l.from === 'dale');
      const home = legs.slice(i, i + 2);
      const north = ix.places.find((p) => p.id === 'mirkwood')!.map!.find((m) => m.on === 'middle-earth')!.line![0];
      const gate = ix.places.find((p) => p.id === 'forest-gate')!.map!.find((m) => m.on === 'middle-earth')!;
      expect(home.map((l) => `${l.from}>${l.to}`), id).toEqual(['dale>mirkwood', 'mirkwood>beorns-house']);
      expect(home[0].path[1], id).toEqual(north); // the forest's north end
      // North of the Forest Gate, where the elf-path goes in: the bend is a good deal further north than the way there.
      expect(home[0].path[1][1], id).toBeLessThan(gate.z - 5);
    }
  });

  it('a leg starts and ends on its stops', () => {
    const j = journey('there-and-back-again');
    const legs = roadOf(j, places(), 'middle-earth');
    const at = (id: string) => ix.places.find((p) => p.id === id)!.map!.find((m) => m.on === 'middle-earth')!;
    const first = legs[0];
    expect(first.path[0]).toEqual([at('bag-end').x, at('bag-end').z]);
    expect(first.path[first.path.length - 1]).toEqual([at('green-dragon').x, at('green-dragon').z]);
  });
});

describe('strands: legs that more than one road walks', () => {
  const roads = (): Road[] => scopeAt(ix, 'middle-earth', span('third-age/2941')).roads;

  it('Gandalf, the Company and Bilbo walk the same road to Rivendell, side by side', () => {
    const s = strands(roads());
    const shared = s.find((x) => x.from === 'trollshaws' && x.to === 'rivendell')!;
    expect(shared.journeys.sort()).toEqual(['gandalfs-road-2941', 'the-road-to-erebor', 'there-and-back-again']);
  });

  it('a leg only one road walks is a strand of one', () => {
    const s = strands(roads());
    const alone = s.find((x) => x.from === 'prancing-pony' && x.to === 'bag-end')!;
    expect(alone.journeys).toEqual(['gandalfs-road-2941']);
  });

  it('where the companies part the strands part: Gandalf goes to Dol Guldur and the others to the Elvenking', () => {
    const s = strands(roads());
    expect(s.find((x) => x.from === 'forest-gate' && x.to === 'dol-guldur')!.journeys).toEqual(['gandalfs-road-2941']);
    expect(s.find((x) => x.from === 'forest-gate' && x.to === 'mirkwood')!.journeys.sort()).toEqual(['the-road-to-erebor', 'there-and-back-again']);
  });

  it('a leg walked in the other direction is the same strand, so it is drawn alongside and not on top', () => {
    const a: Road = { id: 'a', title: { en: 'A' }, legs: [leg('a', 'x', 'y')] };
    const b: Road = { id: 'b', title: { en: 'B' }, legs: [leg('b', 'y', 'x')] };
    expect(strands([a, b])).toHaveLength(1);
  });

  it('gives each road on a strand its own slot, centred on the leg', () => {
    expect([0, 1, 2].map((i) => strandSlot(3, i))).toEqual([-1, 0, 1]);
    expect([0, 1].map((i) => strandSlot(2, i))).toEqual([-0.5, 0.5]);
    expect(strandSlot(1, 0)).toBe(0);
  });
});

describe('diamondsAt: scenes on the map', () => {
  const ev = (id: string, place: string | undefined, stage?: 'diorama'): EventSummary => ({ id, place, stage, title: { en: id } }) as unknown as EventSummary;
  const PLACES = [pl('a', 1, 2), pl('b', 3, 4), { ...pl('c', 0, 0), map: undefined }];

  it('a staged event is filled, an outline hollow', () => {
    const d = diamondsAt([ev('watchable', 'a', 'diorama'), ev('outline', 'b')], PLACES, 'middle-earth');
    expect(d.find((x) => x.place === 'a')!.watchable).toBe(true);
    expect(d.find((x) => x.place === 'b')!.watchable).toBe(false);
  });

  it('several scenes at one place make one diamond, filled when any of them can be watched', () => {
    const d = diamondsAt([ev('one', 'a'), ev('two', 'a', 'diorama'), ev('three', 'a')], PLACES, 'middle-earth');
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ place: 'a', x: 1, z: 2, watchable: true, events: ['one', 'two', 'three'] });
  });

  it('leaves out a scene with no place, and one at a place that is on no map', () => {
    expect(diamondsAt([ev('lost', undefined), ev('nowhere', 'c'), ev('unknown', 'zzz')], PLACES, 'middle-earth')).toEqual([]);
  });

  it('puts the diamond of a round or single place on its anchor', () => {
    const hill: Place = { ...pl('hill', 0, 0), map: [{ on: 'middle-earth', x: 58, z: 15, radius: 4 }] };
    expect(diamondsAt([ev('e', 'hill')], [hill], 'middle-earth')[0]).toMatchObject({ x: 58, z: 15 });
  });

  it('puts the diamond of a long place where the roads pass through it, not at its anchor', () => {
    // Review of #138: the anchor of a forest is its middle, two hundred miles from the road the company walked.
    const wood: Place = { ...pl('wood', 0, 0), map: [{ on: 'middle-earth', x: 58, z: 15, line: [[60, -12], [57, 36]], width: 15 }] };
    const gate = pl('gate', 53, -6), halls = pl('halls', 66, -8);
    const j: Journey = { id: 'j', title: { en: 'J' }, characters: [], events: [], waypoints: [wp('gate'), wp('wood'), wp('halls')] };
    const road: Road = { id: 'j', title: j.title, legs: roadOf(j, [gate, wood, halls], 'middle-earth') };
    const d = diamondsAt([{ ...ev('spiders', 'wood'), journeys: ['j'] }], [gate, wood, halls], 'middle-earth', [road])[0];
    expect(d.z).toBeLessThan(0); // by the road, north of the anchor's 15
    expect(Math.abs(d.x - 59.6)).toBeLessThan(0.1);
  });

  it('keeps a long place on its anchor when no road of the scene passes it', () => {
    const wood: Place = { ...pl('wood', 0, 0), map: [{ on: 'middle-earth', x: 58, z: 15, line: [[60, -12], [57, 36]], width: 15 }] };
    const other: Road = { id: 'other', title: { en: 'O' }, legs: [leg('other', 'wood', 'gate')] };
    const d = diamondsAt([{ ...ev('e', 'wood'), journeys: ['j'] }], [wood], 'middle-earth', [other])[0];
    expect(d).toMatchObject({ x: 58, z: 15 });
  });

  it('the Spiders of Mirkwood stand by the elf-path, near the road the company walked', () => {
    const s = scopeAt(ix, 'middle-earth', span('third-age/2941'));
    const spiders = s.diamonds.find((d) => d.events.includes('spiders-of-mirkwood'))!;
    const road = s.roads.find((r) => r.id === 'the-road-to-erebor')!;
    const into = road.legs.find((l) => l.to === 'mirkwood')!;
    const [rx, rz] = into.path[into.path.length - 1];
    expect(Math.hypot(spiders.x - rx, spiders.z - rz)).toBeLessThan(1);
    const gate = ix.places.find((p) => p.id === 'forest-gate')!.map![0];
    expect(Math.hypot(spiders.x - gate.x, spiders.z - gate.z)).toBeLessThan(10); // a hundred miles at most from where they left the path
  });
});

describe('scopeBounds: where the year is told', () => {
  it('holds every road and every diamond of the year', () => {
    const s = scopeAt(ix, 'middle-earth', span('third-age/2941'));
    const b = scopeBounds(s)!;
    for (const r of s.roads) for (const l of r.legs) for (const [x, z] of l.path) {
      expect(x).toBeGreaterThanOrEqual(b.x0); expect(x).toBeLessThanOrEqual(b.x1);
      expect(z).toBeGreaterThanOrEqual(b.z0); expect(z).toBeLessThanOrEqual(b.z1);
    }
    for (const d of s.diamonds) { expect(d.x).toBeGreaterThanOrEqual(b.x0); expect(d.x).toBeLessThanOrEqual(b.x1); }
    // From the Shire to the Mountain: the Hobbit's whole road, and a small part of the map.
    expect(b.x1 - b.x0).toBeGreaterThan(60);
  });

  it('is nothing for an empty scope', () => {
    expect(scopeBounds({ roads: [], diamonds: [] })).toBeUndefined();
  });
});

describe('road lines, from the real content', () => {
  const lines = (where: string) => {
    const { roads } = scopeAt(ix, 'middle-earth', span(where));
    return { roads: roads.length, distinct: new Set(roadStyles(roads).map((s) => `${s.colour} ${s.pattern}`)).size };
  };

  it('give each of the roads of the Hobbit its own colour', () => {
    expect(lines('third-age/2941')).toEqual({ roads: 3, distinct: 3 });
  });

  it('give each of the many roads of T.A. 3019 a line of its own (#179)', () => {
    const { roads, distinct } = lines('third-age/3019');
    expect(roads).toBeGreaterThan(8);
    expect(distinct).toBe(roads);
  });
});

// ---- helpers: a tiny index, for the rules the real one does not corner ----

function pl(id: string, x: number, z: number): Place {
  return { id, name: { en: id }, summary: { en: '' }, map: [{ on: 'middle-earth', x, z }] };
}
function wp(place: string, event?: string): Journey['waypoints'][number] {
  return { place, date: { age: 'third-age', year: 2941 }, precision: 'year', span: { from: 0, to: 1 }, at: 0, ...(event ? { event } : {}) };
}
function leg(journey: string, from: string, to: string) {
  return { journey, from, to, path: [[0, 0], [1, 1]] as [number, number][], told: false };
}
