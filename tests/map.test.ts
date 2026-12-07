import { describe, expect, it } from 'vitest';
import { ONE_DAY } from '../src/data/calendar.ts';
import type { Journey, MapId, Place } from '../src/data/types.ts';
import { CEILING, MILES_PER_UNIT, legs, pointsByMap, svg, unplaced } from '../scripts/content/map.ts';

const place = (id: string, map?: { on: MapId; x: number; z: number; radius?: number; line?: [number, number][]; width?: number }[]) =>
  ({ id, name: { en: id }, summary: { en: '' }, ...map ? { map } : {} }) as unknown as Place;

/** A waypoint whose honest range runs from `from` to `to`, in days on one year's axis. */
const stop = (place: string, from: number, to = from) =>
  ({ place, date: {}, precision: 'day', span: { from: 3000 + from * ONE_DAY, to: 3000 + (to + 1) * ONE_DAY } });

const journey = (id: string, ...waypoints: ReturnType<typeof stop>[]) =>
  ({ id, title: { en: id }, characters: [], waypoints, events: [] }) as unknown as Journey;

describe('pointsByMap and unplaced', () => {
  it('groups places by map, and draws a place on two maps on both', () => {
    const by = pointsByMap([
      place('bree', [{ on: 'middle-earth', x: 0, z: 0 }]),
      place('ered-luin', [{ on: 'middle-earth', x: -33, z: 0, radius: 15 }, { on: 'beleriand', x: 38, z: 26 }]),
      place('utumno'),
    ]);
    expect(by['middle-earth']!.map((p) => p.id)).toEqual(['bree', 'ered-luin']);
    expect(by['beleriand']!.map((p) => p.id)).toEqual(['ered-luin']);
    expect(by['middle-earth']![1].radius).toBe(15);
  });

  it('names the places on no map, a decision that is not the same as a forgotten field', () => {
    expect(unplaced([place('utumno'), place('bree', [{ on: 'middle-earth', x: 0, z: 0 }]), place('almaren', [])]))
      .toEqual(['almaren', 'utumno']);
  });
});

describe('legs', () => {
  const places = [
    place('bree', [{ on: 'middle-earth', x: 0, z: 0 }]),
    place('weathertop', [{ on: 'middle-earth', x: 12, z: 0 }]),
    place('armenelos', [{ on: 'numenor', x: 0, z: 0 }]),
  ];

  it('asks the least speed the dates allow: the miles over the most days the ranges leave', () => {
    // Bree on day 0, Weathertop on day 2: at most three days (from the start of day 0 to the
    // end of day 2), 120 miles, so at least 40 miles a day.
    const [l] = legs(places, [journey('road', stop('bree', 0), stop('weathertop', 2))]);
    expect(l.miles).toBeCloseTo(12 * MILES_PER_UNIT);
    expect(l.days).toBeCloseTo(3);
    expect(l.perDay).toBeCloseTo(40);
  });

  it('measures no leg between two maps, rather than guessing a distance across the Sea', () => {
    expect(legs(places, [journey('flight', stop('armenelos', 0), stop('bree', 5))])).toEqual([]);
  });

  it('skips a stay in one place, and a leg whose dates leave no time at all', () => {
    expect(legs(places, [journey('stay', stop('bree', 0), stop('bree', 4))])).toEqual([]);
    const backwards = journey('odd', stop('bree', 5), { ...stop('weathertop', 0), span: { from: 3000, to: 3000 } });
    expect(legs(places, [backwards])).toEqual([]);
  });

  it('catches a coordinate typed ten times too far, which is what it is for', () => {
    const typo = [place('bree', [{ on: 'middle-earth', x: 0, z: 0 }]), place('weathertop', [{ on: 'middle-earth', x: 120, z: 0 }])];
    const [l] = legs(typo, [journey('road', stop('bree', 0), stop('weathertop', 2))]);
    expect(l.perDay).toBeGreaterThan(CEILING);
  });

  it('puts the fastest leg first', () => {
    const out = legs(places, [
      journey('slow', stop('bree', 0), stop('weathertop', 29)),
      journey('fast', stop('bree', 0), stop('weathertop', 0)),
    ]);
    expect(out.map((l) => l.journey)).toEqual(['fast', 'slow']);
  });
});

describe('long places', () => {
  const places = [
    place('pelargir', [{ on: 'middle-earth', x: 54, z: 80 }]),
    place('pelennor', [{ on: 'middle-earth', x: 52, z: 66 }]),
    place('anduin', [{ on: 'middle-earth', x: 55, z: 72, line: [[56, 65], [54, 80]] }]),
  ];

  it('measures a leg to a river to the nearest point of its course, not to its anchor', () => {
    // Pelargir stands on the Anduin, so a company setting out from it is already there.
    const [l] = legs(places, [journey('fleet', stop('pelargir', 0), stop('anduin', 1))]);
    expect(l.miles).toBeCloseTo(0);
  });

  it('draws a river as a thin line and a broad place as a band', () => {
    const s = svg('middle-earth', [
      { id: 'anduin', name: 'The Anduin', x: 55, z: 72, line: [[56, 65], [54, 80]] },
      { id: 'mirkwood', name: 'Mirkwood', x: 58, z: 15, line: [[60, -12], [57, 36]], width: 15 },
    ]);
    expect(s.match(/<polyline /g)).toHaveLength(2);
    expect(s).toMatch(/<polyline [^>]*stroke-width="2"/);
  });
});

describe('svg', () => {
  const pts = [
    { id: 'bree', name: 'Bree', x: 0, z: 0 },
    { id: 'the-shire', name: 'Bag End & Hobbiton', x: -12, z: 0, radius: 7 },
  ];

  it('draws a point per place and a dashed circle per radius, and rings the origin', () => {
    const s = svg('middle-earth', pts);
    expect(s.match(/<circle /g)).toHaveLength(3);
    expect(s).toContain('stroke-dasharray');
    expect(s).toMatch(/<circle [^>]*r="5"[^>]*stroke=/);
  });

  it('escapes the names it writes', () => {
    const s = svg('middle-earth', pts);
    expect(s).toContain('Bag End &amp; Hobbiton');
    expect(s).not.toContain('Bag End & Hobbiton');
  });

  it('says plainly that it is a picture of the data, not the map', () => {
    expect(svg('middle-earth', pts)).toContain('a picture of the data, not the map');
  });
});

describe('svg with a geography', () => {
  const pts = [{ id: 'bree', name: 'Bree', x: 0, z: 0 }];
  const geo = {
    id: 'middle-earth' as const,
    seas: [{ id: 'belegaer', points: [[-30, -10], [-20, -10], [-20, 10], [-30, 10]] as [number, number][] }],
    lakes: [{ id: 'evendim', points: [[-5, -9], [-2, -9], [-3, -6]] as [number, number][] }],
    ranges: [
      { id: 'low', points: [[10, -5], [12, 5]] as [number, number][], width: 2, height: 1 },
      { id: 'high', points: [[14, -5], [16, 5]] as [number, number][], width: 2, height: 5 },
    ],
    rivers: [{ id: 'brandywine', points: [[-3, -6], [-5, 4]] as [number, number][] }],
    forests: [{ id: 'chet', circle: { x: 3, z: -3, radius: 2 } }, { id: 'long', points: [[6, -4], [6, 4]] as [number, number][], width: 3 }],
  };

  it('draws each sea and range, under the places', () => {
    const s = svg('middle-earth', pts, 1600, geo);
    expect(s.match(/<polygon class="sea"/g)).toHaveLength(1);
    expect(s.match(/<polygon class="lake"/g)).toHaveLength(1);
    expect(s.match(/<polyline class="range"/g)).toHaveLength(2);
    expect(s.match(/<polyline class="river"/g)).toHaveLength(1);
    expect(s.match(/class="forest"/g)).toHaveLength(2);
    // Under the places: the sea is written before Bree's dot.
    expect(s.indexOf('class="sea"')).toBeLessThan(s.indexOf('<title>bree'));
  });

  it('draws a high range darker than a low one, and names each feature in a title', () => {
    const s = svg('middle-earth', pts, 1600, geo);
    const alpha = (id: string) => +new RegExp(`stroke-opacity="([0-9.]+)"[^>]*><title>${id} `).exec(s)![1];
    expect(alpha('high')).toBeGreaterThan(alpha('low'));
    expect(s).toContain('<title>belegaer</title>');
  });

  it('makes room for the geography, not only for the places', () => {
    const s = svg('middle-earth', pts, 1600, geo);
    const w = 1600, h = +/height="(\d+)"/.exec(s)![1];
    const sea = /<polygon class="sea" points="([^"]+)"/.exec(s)![1].split(' ').map((p) => p.split(',').map(Number));
    for (const [x, y] of sea) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(w); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(h); }
  });

  it('draws nothing extra for a map with no geography', () => {
    expect(svg('middle-earth', pts)).not.toContain('class="sea"');
  });
});
