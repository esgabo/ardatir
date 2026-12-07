// The Quest of Erebor told over the map (#136): the second arc in the real content to tell its own
// story, read by the Third Age's narrator. The build already validates the shape of every arc
// (tests/build.test.ts); these say what *this* telling promises.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';

const real = buildContent(path.resolve(import.meta.dirname, '..', 'content'));
const arc = real.arcDetails.find((a) => a.id === 'the-quest-of-erebor')!;

describe('the Quest of Erebor, told over the map', () => {
  it('is a staged arc on the map of Middle-earth, read by the Third Age narrator', () => {
    expect(arc.status).toBe('staged');
    expect(arc.map).toBe('middle-earth');
    expect(arc.voiceOf).toBe('third-age');
    expect(arc.sources!.length).toBeGreaterThan(0);
    expect(arc.beats!.length).toBeGreaterThan(0);
  });

  it('has eight to ten passages, each in English and Spanish, rising in t', () => {
    expect(arc.narration.length).toBeGreaterThanOrEqual(8);
    expect(arc.narration.length).toBeLessThanOrEqual(10);
    for (const p of arc.narration) {
      expect(p.text.en.length, p.id).toBeGreaterThan(0);
      expect(p.text.es?.length, `${p.id} (es)`).toBeGreaterThan(0);
    }
    const ts = arc.narration.map((p) => p.t);
    expect(ts).toEqual([...ts].sort((a, b) => a - b));
  });

  it('gives every passage time to be read: under three and a half words a second in the longer language, muted (the Spanish ran hurried at 180 s)', () => {
    arc.narration.forEach((p, i) => {
      const seconds = ((arc.narration[i + 1]?.t ?? 1) - p.t) * arc.durationSeconds;
      const words = Math.max(...Object.values(p.text).map((t) => t!.split(/\s+/).length));
      expect(words / seconds, `${p.id}: ${words} words in ${seconds.toFixed(1)} s`).toBeLessThan(3.4);
    });
  });

  it('paints the three roads of 2941', () => {
    expect(arc.roads.map((r) => r.journey).sort()).toEqual(['gandalfs-road-2941', 'the-road-to-erebor', 'there-and-back-again']);
  });

  it('brings the Five Armies as hosts, every side named by its faction', () => {
    const battle = real.index.events.find((e) => e.id === 'battle-of-five-armies')!;
    const named = new Set(arc.hosts.flatMap((h) => ('faction' in h && h.faction ? [h.faction] : [])));
    for (const faction of battle.sides!.flat()) expect(named.has(faction), faction).toBe(true);
  });

  it('stops at the scenes the words are about, and leaves the rest hollow', () => {
    const stops = arc.scenes.map((s) => s.event);
    const all = real.index.arcs.find((a) => a.id === 'the-quest-of-erebor')!.events;
    expect(stops.length).toBeGreaterThan(0);
    expect(stops.length).toBeLessThan(all.length);
    for (const id of stops) expect(all).toContain(id);
  });
});
