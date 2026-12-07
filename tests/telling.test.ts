// What an arc's telling puts on the map at a moment (docs/DESIGN.md §4.10; #140): a road paints
// itself between its `from` and `to`, a scene lights at its `t` and stays lit, and the map's own
// roads and diamonds are the arc's. Pure: the stage only draws what is decided here.

import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { diamondLit, hostDraws, legPaint, litScenes, roadPaint, tellingScope } from '../src/telling.ts';
import { roadStrip } from '../src/scene/roads.ts';
import type { ArcDetail, ContentIndex } from '../src/data/types.ts';

let ix: ContentIndex;
let arcs: ArcDetail[];
beforeAll(() => {
  const built = buildContent(path.resolve(import.meta.dirname, '..', 'content'));
  ix = built.index;
  arcs = built.arcDetails;
});

describe('roadPaint', () => {
  const road = { from: 0.2, to: 0.6 };

  it('roadPaint 0 before from, 1 after to, linear between', () => {
    expect(roadPaint(road, 0)).toBe(0);
    expect(roadPaint(road, 0.2)).toBe(0);
    expect(roadPaint(road, 0.4)).toBeCloseTo(0.5, 10);
    expect(roadPaint(road, 0.3)).toBeCloseTo(0.25, 10);
    expect(roadPaint(road, 0.5)).toBeCloseTo(0.75, 10);
    expect(roadPaint(road, 0.6)).toBe(1);
    expect(roadPaint(road, 1)).toBe(1);
  });

  it('a road that has no time to paint in is whole from its `from`', () => {
    expect(roadPaint({ from: 0.5, to: 0.5 }, 0.49)).toBe(0);
    expect(roadPaint({ from: 0.5, to: 0.5 }, 0.5)).toBe(1);
  });

  it('is the same at the same t, however it got there', () => {
    expect(roadPaint(road, 0.37)).toBe(roadPaint(road, 0.37));
  });
});

describe('legPaint', () => {
  // two legs of 10 and 30: a quarter of the road is the first leg.
  const legs = [{ path: [[0, 0], [10, 0]] as [number, number][] }, { path: [[10, 0], [10, 30]] as [number, number][] }];

  it('paints a road by its length: the first leg whole at a quarter, the second not yet begun', () => {
    expect(legPaint(legs, 0)).toEqual([0, 0]);
    expect(legPaint(legs, 0.25)).toEqual([1, 0]);
    expect(legPaint(legs, 0.625)).toEqual([1, 0.5]);
    expect(legPaint(legs, 1)).toEqual([1, 1]);
  });
});

describe('roadStrip until', () => {
  const flat = () => 0;
  const path: [number, number][] = [[0, 0], [10, 0]];
  const farthest = (v: number[]) => Math.max(...v.filter((_, i) => i % 3 === 0));

  it('draws only the part of a leg that has been painted, ending exactly there', () => {
    const whole = roadStrip(path, { width: 1, offset: 0, step: 1, heightAt: flat });
    const half = roadStrip(path, { width: 1, offset: 0, step: 1, heightAt: flat, until: 0.5 });
    expect(farthest(whole)).toBeCloseTo(10, 6);
    expect(farthest(half)).toBeCloseTo(5, 6);
    expect(half.length).toBeLessThan(whole.length);
  });

  it('draws nothing of an unpainted leg, and all of a whole one', () => {
    expect(roadStrip(path, { width: 1, offset: 0, step: 1, heightAt: flat, until: 0 })).toEqual([]);
    expect(roadStrip(path, { width: 1, offset: 0, step: 1, heightAt: flat, until: 1 }))
      .toEqual(roadStrip(path, { width: 1, offset: 0, step: 1, heightAt: flat }));
  });
});

describe('litScenes', () => {
  const scenes = [{ event: 'a', t: 0.1 }, { event: 'b', t: 0.5 }, { event: 'c', t: 0.5 }];

  it('a scene is lit from its t on', () => {
    expect([...litScenes(scenes, 0)]).toEqual([]);
    expect([...litScenes(scenes, 0.0999)]).toEqual([]);
    expect([...litScenes(scenes, 0.1)]).toEqual(['a']);
    expect([...litScenes(scenes, 0.4999)]).toEqual(['a']);
    expect([...litScenes(scenes, 0.5)].sort()).toEqual(['a', 'b', 'c']);
    expect([...litScenes(scenes, 1)].sort()).toEqual(['a', 'b', 'c']);
  });

  it('a scene the telling never reaches is never lit', () => {
    expect(litScenes(scenes, 1).has('d')).toBe(false);
  });

  it('a diamond is lit when any of its scenes is', () => {
    const lit = litScenes(scenes, 0.2);
    expect(diamondLit({ events: ['x', 'a'] }, lit)).toBe(true);
    expect(diamondLit({ events: ['b', 'c'] }, lit)).toBe(false);
    expect(diamondLit({ events: [] }, lit)).toBe(false);
  });
});

describe('tellingScope: the real tellings', () => {
  it('the Quest of Erebor paints exactly the roads its staging names, on its map', () => {
    const arc = arcs.find((a) => a.id === 'the-quest-of-erebor')!;
    const scope = tellingScope(arc, ix);
    expect(scope.roads.map((r) => r.id)).toEqual(arc.roads.map((r) => r.journey));
    for (const r of scope.roads) expect(r.legs.length, r.id).toBeGreaterThan(0);
  });

  it("every scene a telling reaches has a diamond on its map to light", () => {
    for (const arc of arcs) {
      const scope = tellingScope(arc, ix);
      const stand = new Set(scope.diamonds.flatMap((d) => d.events));
      for (const s of arc.scenes) expect(stand.has(s.event), `${arc.id}: ${s.event} has no diamond`).toBe(true);
    }
  });

  it('only the arc\'s own scenes are on its map, not the whole year\'s', () => {
    const arc = arcs.find((a) => a.id === 'the-quest-of-erebor')!;
    const stand = tellingScope(arc, ix).diamonds.flatMap((d) => d.events);
    expect(stand.sort()).toEqual(arc.events.filter((id) => stand.includes(id)).sort());
  });
});

describe('hostDraws: who each host is, and the colour it is drawn in (#141)', () => {
  it('names a faction\'s host by its faction file, and draws it in its banner colour', () => {
    const goblins = ix.factions.find((f) => f.id === 'goblins-of-the-misty-mountains')!;
    const draws = hostDraws([{ faction: goblins.id, mark: 'column', weight: 4, keyframes: [{ t: 0, x: 0, z: 0 }] }], ix.factions);
    expect(draws).toEqual([{ host: expect.anything(), name: goblins.name, color: goblins.color }]);
  });

  it('names a host that is no side by its own label and colour', () => {
    const own = { label: { en: 'Beorn', es: 'Beorn' }, color: '#6b4a2b', mark: 'trickle' as const, weight: 1, keyframes: [{ t: 0, x: 0, z: 0 }] };
    expect(hostDraws([own], ix.factions)[0]).toMatchObject({ name: own.label, color: '#6b4a2b' });
  });

  it('has one for every host of the Quest of Erebor, each with a name and a colour', () => {
    const arc = arcs.find((a) => a.id === 'the-quest-of-erebor')!;
    const draws = hostDraws(arc.hosts, ix.factions);
    expect(draws).toHaveLength(arc.hosts.length);
    for (const d of draws) {
      expect(d.name.en).toBeTruthy();
      expect(d.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});
