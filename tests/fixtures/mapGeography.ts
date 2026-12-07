// A small geography for tests that don't need the real map: a western sea, a lake, one tall range
// with a river and a forest, laid out round Rivendell, Caradhras and the Anduin (coordinates as in
// content/places/). Made up for tests only; never drawn on the site.
import type { MapGeography } from '../../src/data/types.ts';

export const FIXTURE_GEOGRAPHY: MapGeography = {
  id: 'middle-earth',
  seas: [{ id: 'belegaer', points: [[-60, -40], [-40, -40], [-42, 10], [-46, 40], [-40, 60], [-60, 60]] }],
  lakes: [{ id: 'long-lake', points: [[60, 10], [66, 10], [66, 16], [60, 16]] }],
  ranges: [{ id: 'misty-mountains', points: [[38, -30], [37, 22], [40, 60]], width: 3, height: 5, snow: true }],
  rivers: [{ id: 'anduin', points: [[44, -22], [45, -5], [45.5, 22], [49, 30], [48, 45], [50, 52], [56, 65], [54, 80], [56, 90]] }],
  forests: [
    { id: 'mirkwood', points: [[60, -30], [62, 0]], width: 8 },
    { id: 'fangorn', circle: { x: 20, z: 50, radius: 6 } },
  ],
};

/** Places standing on that map, at their real coordinates. */
export const FIXTURE_PLACES: { id: string; x: number; z: number }[] = [
  { id: 'hobbiton', x: -12, z: -1 },
  { id: 'rivendell', x: 34, z: -7 },
  { id: 'caradhras', x: 36, z: 22 },
  { id: 'anduin', x: 55, z: 72 },
  { id: 'bree', x: 0, z: 0 },
  { id: 'lake-town', x: 60.4, z: 13 },   // on the Long Lake's western shore, as Esgaroth is on the water
];
