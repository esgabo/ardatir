// The Quest of Erebor told over the map (#136): the second arc in the real content to tell its own
// story, read by the Third Age's narrator. The build already validates the shape of every arc
// (tests/build.test.ts); these say what *this* telling promises.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { HOSTS_APART } from '../scripts/content/arcs.ts';
import { hostLook } from '../src/scene/hostMarks.ts';
import type { PlaceXZ } from '../src/scene/hosts.ts';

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

  // The battle on the map (#141): eight hosts at once, every one a mark of its own.
  describe('at the Battle of the Five Armies', () => {
    const placeXZ: PlaceXZ = (id) => { const m = real.index.places.find((p) => p.id === id)?.map?.find((q) => q.on === 'middle-earth'); return m && { x: m.x, z: m.z }; };
    const at = (t: number) => arc.hosts.map((h) => hostLook(h, t, placeXZ));

    it('has all eight hosts on the map as the battle is joined, none thinning yet', () => {
      const looks = at(0.834);
      expect(looks.filter((l) => l.on)).toHaveLength(8);
      for (const l of looks) expect(l.fade).toBe(1);
    });

    it('stands each host on ground of its own, so no mark is drawn on another (a test finer than the build\'s, over the whole of the battle)', () => {
      for (let t = 0.7; t <= 0.9; t += 0.0005) {
        const on = at(t).filter((l) => l.on);
        for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
          expect(Math.hypot(on[i].x - on[j].x, on[i].z - on[j].z), `t = ${t.toFixed(4)}`).toBeGreaterThanOrEqual(HOSTS_APART);
        }
      }
    });

    it('draws the goblins as a column that becomes a mass as it arrives, the wolves as a swarm, the eagles as a flight', () => {
      const by = (faction: string) => arc.hosts.find((h) => h.faction === faction)!;
      expect(hostLook(by('goblins-of-the-misty-mountains'), 0.78, placeXZ).marks.map((m) => m.mark)).toEqual(['column']);
      expect(hostLook(by('goblins-of-the-misty-mountains'), 0.84, placeXZ).marks.map((m) => m.mark)).toEqual(['mass']);
      expect(hostLook(by('wargs'), 0.8, placeXZ).marks.map((m) => m.mark)).toEqual(['swarm']);
      expect(hostLook(by('eagles-of-the-misty-mountains'), 0.84, placeXZ).marks.map((m) => m.mark)).toEqual(['flight']);
    });

    it('lets the goblins, the wolves, the eagles and Beorn thin out when the battle turns', () => {
      for (const l of at(0.87).filter((_, i) => ['goblins-of-the-misty-mountains', 'wargs', 'eagles-of-the-misty-mountains'].includes(arc.hosts[i].faction ?? '') || arc.hosts[i].label?.en === 'Beorn')) {
        expect(l.on).toBe(l.fade > 0);
        expect(l.fade).toBeLessThan(1);
      }
    });
  });
});
