// The Fall of Gondolin told over the map of Beleriand (docs/DESIGN.md §4.10): the first telling,
// made to play for the first time in #140. The build validates the shape of every arc
// (tests/build.test.ts); these say what *this* telling promises, which the reviews of the
// geography (#156) and of the telling's first playing found wanting.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { insidePolygon, type LinePoint } from '../src/data/geometry.ts';
import { hostAt } from '../src/scene/hosts.ts';

const real = buildContent(path.resolve(import.meta.dirname, '..', 'content'));
const arc = real.arcDetails.find((a) => a.id === 'the-fall-of-gondolin')!;
const places = real.index.places;
const placeXZ = (id: string) => { const m = places.find((p) => p.id === id)?.map?.find((x) => x.on === 'beleriand'); return m && { x: m.x, z: m.z }; };
const ring = real.geographies.find((g) => g.id === 'beleriand')!.ranges.find((r) => r.id === 'echoriath')!.points as LinePoint[];
const host = (word: string) => arc.hosts.find((h) => (h.label?.en ?? h.faction ?? '').toLowerCase().includes(word))!;
const steps = (from: number, to: number, n = 400) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

describe('the Fall of Gondolin, told over the map', () => {
  it('gives every passage time to be read: under four words a second in the longer language, muted', () => {
    const seconds = (i: number) => ((arc.narration[i + 1]?.t ?? 1) - arc.narration[i].t) * arc.durationSeconds;
    arc.narration.forEach((p, i) => {
      const words = Math.max(...Object.values(p.text).map((t) => t!.split(/\s+/).length));
      expect(words / seconds(i), `${p.id}: ${words} words in ${seconds(i).toFixed(1)} s`).toBeLessThan(4);
    });
  });

  it('takes the survivors out through the cleft and round the ring, never back across Tumladen', () => {
    const survivors = host('survivors');
    const cleft = survivors.keyframes.findIndex((k) => k.x === 7.5 && k.z === 17.5);
    expect(cleft, 'a keyframe on the north side of the cleft').toBeGreaterThan(0);
    for (const t of steps(survivors.keyframes[cleft].t, 1)) {
      const h = hostAt(survivors, t, (id) => placeXZ(id)!);
      expect(insidePolygon(h.x, h.z, ring), `at t=${t.toFixed(3)} (${h.x.toFixed(1)}, ${h.z.toFixed(1)})`).toBe(false);
    }
  });

  it('puts the eagles on the Crissaegrim, the ring\'s southern peaks, and takes them to the cleft in the north', () => {
    const eagles = host('crissaegrim');
    const gondolin = placeXZ('gondolin')!;
    const first = hostAt(eagles, eagles.keyframes[0].t, (id) => placeXZ(id)!);
    expect(first.z, 'south of the city').toBeGreaterThan(gondolin.z);
    const fight = eagles.keyframes.find((k) => k.action === 'fight')!;
    expect(fight.z, 'north of the city, where the cleft is').toBeLessThan(gondolin.z);
  });
});
