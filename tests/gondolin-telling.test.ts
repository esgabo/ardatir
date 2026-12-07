// The Fall of Gondolin told over the map of Beleriand (docs/DESIGN.md §4.10): the first telling,
// made to play for the first time in #140. The build validates the shape of every arc
// (tests/build.test.ts); these say what *this* telling promises, which the reviews of the
// geography (#156) and of the telling's first playing found wanting.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { HOSTS_APART } from '../scripts/content/arcs.ts';
import { insidePolygon, type LinePoint } from '../src/data/geometry.ts';
import { hostAt } from '../src/scene/hosts.ts';
import { framingAt, framingWidth, mapZoomFor, MAP_HALF_HEIGHT, MAP_ELEVATION } from '../src/scene/framing.ts';
import { roadOf } from '../src/worldScope.ts';
import { roadPaint } from '../src/telling.ts';
import { momentSpan, parseMoment } from '../src/moment.ts';
import { whereabouts } from '../src/whereabouts.ts';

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
    const cleftXZ = placeXZ('cirith-thoronath')!;
    const out = steps(passage('cleft').from, 1, 2000).find((t) => hostAt(survivors, t, (id) => placeXZ(id)!).z < cleftXZ.z)!;
    expect(out, 'they come out on the north side of the cleft').toBeDefined();
    for (const t of steps(out, 1)) {
      const h = hostAt(survivors, t, (id) => placeXZ(id)!);
      expect(insidePolygon(h.x, h.z, ring), `at t=${t.toFixed(3)} (${h.x.toFixed(1)}, ${h.z.toFixed(1)})`).toBe(false);
    }
  });

  // "the enemy was waiting in it" (the `cleft` passage, review of #178): the ambush is in Cirith Thoronath
  // itself, not on the plain behind the survivors.
  it('stages the ambush in the cleft: the host waiting just beyond it, the survivors on the road just short of it, the eagles on its shoulder', () => {
    const cleft = placeXZ('cirith-thoronath')!;
    const where = (word: string, t: number) => hostAt(host(word), t, (id) => placeXZ(id)!);
    const off = (word: string, t: number) => Math.hypot(where(word, t).x - cleft.x, where(word, t).z - cleft.z);
    const waiting = where('host-of-angband', passage('cleft').from);
    expect(Math.hypot(waiting.x - cleft.x, waiting.z - cleft.z), 'there before the survivors').toBeLessThan(0.8);
    for (const t of [0.705, 0.721, 0.735]) {
      expect(off('host-of-angband', t), `the host at ${t}`).toBeLessThan(0.8);
      expect(off('survivors', t), `the survivors at ${t}`).toBeLessThan(0.8);
      expect(off('crissaegrim', Math.max(t, 0.721)), `the eagles`).toBeLessThan(1);
      expect(where('host-of-angband', t).z, 'beyond the cleft').toBeLessThan(cleft.z);
      expect(where('survivors', t).z, 'short of it').toBeGreaterThan(cleft.z);
      expect(where('survivors', t).x, 'on the road out of the city').toBeCloseTo(cleft.x, 1);
    }
  });

  it('keeps every host on ground of its own, from the coming of the host to the sea', () => {
    for (const t of steps(0.2, 1, 8000)) {
      const on = arc.hosts.map((h) => hostAt(h, t, (id) => placeXZ(id)!)).filter((h) => h.on);
      for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
        expect(Math.hypot(on[i].x - on[j].x, on[i].z - on[j].z), `t = ${t.toFixed(4)}`).toBeGreaterThanOrEqual(HOSTS_APART);
      }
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
    expect(legs.map((l) => l.to)).toEqual(['cirith-thoronath', 'vale-of-sirion', 'nan-tathren', 'havens-of-sirion']);
    for (const leg of legs.slice(1)) {
      for (let i = 0; i + 1 < leg.path.length; i++) {
        for (const u of steps(0, 1, 100)) {
          const x = leg.path[i][0] + (leg.path[i + 1][0] - leg.path[i][0]) * u, z = leg.path[i][1] + (leg.path[i + 1][1] - leg.path[i][1]) * u;
          expect(insidePolygon(x, z, ring), `${leg.from} → ${leg.to} at (${x.toFixed(1)}, ${z.toFixed(1)})`).toBe(false);
        }
      }
    }
  });

  // "Of Tuor and the Fall of Gondolin" takes the remnant over the mountains from Cirith Thoronath and
  // down into the Vale of Sirion; it never sends them through the Pass of Sirion, the Enemy's road
  // south by Tol Sirion (review of #177). They come to Nan-tathren "at length", in no year it gives.
  for (const moment of ['first-age/510', 'first-age/510-summer']) {
    it(`says at ${moment} only the stops the chapter names: no Pass of Sirion, and Nan-tathren possible`, () => {
      const span = momentSpan(parseMoment(moment, real.index.ages)!, real.index.ages)!;
      const group = whereabouts(real.index.journeys, span).find((g) => g.journeys.some((j) => j.id === 'the-flight-from-gondolin'))!;
      expect(group, 'the flight is under way').toBeTruthy();
      expect(group.where.stops.map((s) => s.place)).toEqual(['gondolin', 'cirith-thoronath', 'vale-of-sirion', 'nan-tathren']);
    });
  }

  // The caption fills the lower part of the screen (about the lower third of a monitor, and from
  // 58% down on a phone, the longest passage). The Havens must be drawn above it for as long as the
  // telling is about them: from the scene's lighting to the last word.
  const screenY = (t: number, aspect: number, z: number) => {
    const shot = framingAt(arc.camera, t)!;
    const zoom = mapZoomFor(framingWidth(shot, aspect), aspect);
    return 0.5 + ((z - shot.z) * Math.sin((MAP_ELEVATION * Math.PI) / 180)) / ((2 * MAP_HALF_HEIGHT) / zoom);
  };
  // The cleft passage is about Cirith Thoronath and the city behind it: both stay in the shot, below
  // the title bar and the card and above the caption, until the road has gone over the mountains into
  // the vale and the camera leaves for the sea (review of #177: it left at once, and the cleft slid off
  // the top of the screen while its own passage was read).
  for (const [name, aspect, top, below] of [['desktop 1280×800', 1280 / 800, 0.66, 0.15], ['phone 390×844', 390 / 844, 0.56, 0.2]] as const) {
    it(`holds Cirith Thoronath and Gondolin in view on a ${name} while the cleft passage is read`, () => {
      const cleft = passage('cleft');
      const flight = arc.roads.find((r) => r.journey === 'the-flight-from-gondolin')!;
      const journey = real.index.journeys.find((j) => j.id === 'the-flight-from-gondolin')!;
      const legs = roadOf(journey, real.index.places, 'beleriand');
      const length = (l: (typeof legs)[number]) => l.path.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - l.path[i][0], q[1] - l.path[i][1]), 0);
      const total = legs.reduce((s, l) => s + length(l), 0);
      // When the road reaches the head of the vale, painting at one pace along its length.
      const atVale = flight.from + ((flight.to - flight.from) * (length(legs[0]) + length(legs[1]))) / total;
      expect(atVale).toBeGreaterThan(cleft.from);
      for (const t of steps(cleft.from, atVale, 40)) {
        for (const id of ['cirith-thoronath', 'gondolin']) {
          const y = screenY(t, aspect, placeXZ(id)!.z);
          expect(y, `${id} at t=${t.toFixed(3)} is ${(y * 100).toFixed(0)}% down`).toBeGreaterThan(below);
          expect(y, `${id} at t=${t.toFixed(3)} is ${(y * 100).toFixed(0)}% down`).toBeLessThan(top);
        }
      }
    });
  }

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
