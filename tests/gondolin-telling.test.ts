// The Fall of Gondolin told over the map of Beleriand (docs/DESIGN.md §4.10): the first telling,
// made to play for the first time in #140. The build validates the shape of every arc
// (tests/build.test.ts); these say what *this* telling promises, which the reviews of the
// geography (#156) and of the telling's first playing found wanting.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { insidePolygon, type LinePoint } from '../src/data/geometry.ts';
import { hostAt } from '../src/scene/hosts.ts';
import { framingAt, framingWidth, mapZoomFor, MAP_HALF_HEIGHT, MAP_ELEVATION } from '../src/scene/framing.ts';
import { roadOf } from '../src/worldScope.ts';
import { roadPaint } from '../src/telling.ts';

const real = buildContent(path.resolve(import.meta.dirname, '..', 'content'));
const arc = real.arcDetails.find((a) => a.id === 'the-fall-of-gondolin')!;
const places = real.index.places;
const placeXZ = (id: string) => { const m = places.find((p) => p.id === id)?.map?.find((x) => x.on === 'beleriand'); return m && { x: m.x, z: m.z }; };
const ring = real.geographies.find((g) => g.id === 'beleriand')!.ranges.find((r) => r.id === 'echoriath')!.points as LinePoint[];
const passage = (id: string) => { const i = arc.narration.findIndex((p) => p.id === id); return { from: arc.narration[i].t, to: arc.narration[i + 1]?.t ?? 1 }; };
const host = (word: string) => arc.hosts.find((h) => (h.label?.en ?? h.faction ?? '').toLowerCase().includes(word))!;
const steps = (from: number, to: number, n = 400) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

describe('the Fall of Gondolin, told over the map', () => {
  it('gives every passage time to be read: under 3.4 words a second in the longer language, muted', () => {
    const seconds = (i: number) => ((arc.narration[i + 1]?.t ?? 1) - arc.narration[i].t) * arc.durationSeconds;
    arc.narration.forEach((p, i) => {
      const words = Math.max(...Object.values(p.text).map((t) => t!.split(/\s+/).length));
      expect(words / seconds(i), `${p.id}: ${words} words in ${seconds(i).toFixed(1)} s`).toBeLessThan(3.4);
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

  it('lights the Havens scene with the passage that arrives there, as the road does', () => {
    const scene = arc.scenes.find((x) => x.event === 'tuor-and-idril-reach-the-havens')!;
    const havens = passage('havens');
    expect(scene.t, 'inside the `havens` passage').toBeGreaterThanOrEqual(havens.from);
    expect(scene.t).toBeLessThan(havens.to);
    const flight = arc.roads.find((r) => r.journey === 'the-flight-from-gondolin')!;
    expect(flight, 'the flight is painted').toBeTruthy();
    expect(roadPaint(flight, scene.t), 'the road has reached the sea').toBe(1);
  });

  it('paints the flight out by the cleft and the Sirion, no leg of it across Tumladen', () => {
    const journey = real.index.journeys.find((j) => j.id === 'the-flight-from-gondolin')!;
    const legs = roadOf(journey, real.index.places, 'beleriand');
    expect(legs.map((l) => l.to)).toEqual(['cirith-thoronath', 'sirion-pass', 'vale-of-sirion', 'nan-tathren', 'havens-of-sirion']);
    for (const leg of legs.slice(1)) {
      for (let i = 0; i + 1 < leg.path.length; i++) {
        for (const u of steps(0, 1, 100)) {
          const x = leg.path[i][0] + (leg.path[i + 1][0] - leg.path[i][0]) * u, z = leg.path[i][1] + (leg.path[i + 1][1] - leg.path[i][1]) * u;
          expect(insidePolygon(x, z, ring), `${leg.from} → ${leg.to} at (${x.toFixed(1)}, ${z.toFixed(1)})`).toBe(false);
        }
      }
    }
  });

  // The caption fills the lower part of the screen (about the lower third of a monitor, and from
  // 58% down on a phone, the longest passage). The Havens must be drawn above it for as long as the
  // telling is about them: from the scene's lighting to the last word.
  const screenY = (t: number, aspect: number, z: number) => {
    const shot = framingAt(arc.camera, t)!;
    const zoom = mapZoomFor(framingWidth(shot, aspect), aspect);
    return 0.5 + ((z - shot.z) * Math.sin((MAP_ELEVATION * Math.PI) / 180)) / ((2 * MAP_HALF_HEIGHT) / zoom);
  };
  for (const [name, aspect, top] of [['desktop 1280×800', 1280 / 800, 0.66], ['phone 390×844', 390 / 844, 0.56]] as const) {
    it(`keeps the Havens of Sirion above the caption on a ${name}, from the Havens scene to the end`, () => {
      const havens = placeXZ('havens-of-sirion')!;
      const from = arc.scenes.find((x) => x.event === 'tuor-and-idril-reach-the-havens')!.t;
      for (const t of steps(from, 1, 60)) {
        const y = screenY(t, aspect, havens.z);
        expect(y, `at t=${t.toFixed(3)} the Havens are ${(y * 100).toFixed(0)}% down`).toBeLessThan(top);
        expect(y).toBeGreaterThan(0.2);
      }
    });
  }
});
