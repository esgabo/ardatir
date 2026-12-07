// The real Middle-earth geography against what the books say of the country, not only against
// the rules of the format (tests/build.test.ts): the review of #132 found two features the texts
// contradict, and these keep them mended.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { distanceToLine } from '../src/data/geometry.ts';
import type { MapFeature } from '../src/data/types.ts';

const built = buildContent(path.resolve(import.meta.dirname, '../content'));
const geo = built.geographies.find((g) => g.id === 'middle-earth')!;
const place = (id: string) => built.index.places.find((p) => p.id === id)!.map!.find((m) => m.on === 'middle-earth')!;
const clear = (f: MapFeature, x: number, z: number) => distanceToLine(x, z, f.points!) - (f.width ?? 0) / 2;

describe('middle-earth geography', () => {
  it('lets the road run from the Shire to the Grey Havens without crossing a range', () => {
    // The Blue Mountains are broken where the Gulf of Lune comes in: Frodo's last road crosses no height.
    const from = place('tower-hills'), to = place('grey-havens');
    for (let i = 0; i <= 20; i++) {
      const x = from.x + (to.x - from.x) * i / 20, z = from.z + (to.z - from.z) * i / 20;
      for (const r of geo.ranges) expect(clear(r, x, z), `${r.id} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeGreaterThan(0);
    }
  });

  it('closes Mordor on the south: the Mountains of Shadow meet the Ash Mountains', () => {
    const ephel = geo.ranges.find((r) => r.id === 'ephel-duath')!.points!, ash = geo.ranges.find((r) => r.id === 'ered-lithui')!.points!;
    const end = ephel[ephel.length - 1];
    expect(distanceToLine(end[0], end[1], ash)).toBeLessThan(1);
    // And it does not run on to the sea: below the Bay's north shore it stays east of the Bay.
    const bay = geo.seas.find((x) => x.id === 'bay-of-belfalas')!.points!;
    const bayEast = Math.max(...bay.map((b) => b[0])), bayNorth = Math.min(...bay.map((b) => b[1]));
    for (const [x, z] of ephel) if (z > bayNorth) expect(x).toBeGreaterThan(bayEast);
  });

  it('puts Helm\'s Deep in the mountains, and the Forest River\'s source in the Grey Mountains', () => {
    const deep = place('helms-deep');
    expect(Math.min(...geo.ranges.filter((r) => r.id.includes('white') || r.id === 'thrihyrne').map((r) => clear(r, deep.x, deep.z)))).toBeLessThanOrEqual(0.5);
    const river = geo.rivers.find((r) => r.id === 'forest-river')!.points![0];
    expect(clear(geo.ranges.find((r) => r.id === 'grey-mountains')!, river[0], river[1])).toBeLessThan(3);
  });

  it('names the River Running once, whichever stretch', () => {
    const names = ['running-river', 'celduin'].map((id) => geo.rivers.find((r) => r.id === id)!.name!.en);
    expect(new Set(names).size).toBe(1);
  });
});
