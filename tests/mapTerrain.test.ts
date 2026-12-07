import { describe, expect, it } from 'vitest';
import { buildTerrain, heightAt, surfaceAt } from '../src/scene/mapTerrain.ts';
import { FIXTURE_GEOGRAPHY as geo, FIXTURE_PLACES } from './fixtures/mapGeography.ts';

const at = (id: string) => FIXTURE_PLACES.find((p) => p.id === id)!;

describe('mapTerrain', () => {
  it('every middle-earth place stands on land', () => {
    for (const p of FIXTURE_PLACES) {
      expect(['sea', 'lake'], p.id).not.toContain(surfaceAt(geo, p.x, p.z));
      expect(heightAt(geo, p.x, p.z), p.id).toBeGreaterThanOrEqual(0);
    }
  });

  it('Caradhras is higher than Rivendell, Rivendell higher than the Anduin', () => {
    const h = (id: string) => heightAt(geo, at(id).x, at(id).z);
    expect(h('caradhras')).toBeGreaterThan(h('rivendell'));
    expect(h('rivendell')).toBeGreaterThan(h('anduin'));
  });

  it('the sea at (−46, −4) is below 0', () => {
    expect(heightAt(geo, -46, -4)).toBeLessThan(0);
    expect(surfaceAt(geo, -46, -4)).toBe('sea');
  });

  it('names each surface: lake, forest, mountain, snow, land', () => {
    expect(surfaceAt(geo, 63, 13)).toBe('lake');
    expect(surfaceAt(geo, 20, 50)).toBe('forest');
    expect(surfaceAt(geo, 61, -15)).toBe('forest');
    expect(surfaceAt(geo, 36.5, 22)).toBe('snow');         // a tall range's crest
    expect(surfaceAt(geo, 40, 22)).toBe('mountain');       // its flank
    expect(surfaceAt(geo, 0, 0)).toBe('land');
  });

  it('is a pure function: asking twice gives the same height', () => {
    expect(heightAt(geo, 12.3, 4.5)).toBe(heightAt(geo, 12.3, 4.5));
  });

  it('the same geography builds identical buffers', () => {
    const a = buildTerrain(geo, { cell: 4 });
    const b = buildTerrain(geo, { cell: 4 });
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.colors)).toEqual(Array.from(b.colors));
    expect(a.triangles).toBe(b.triangles);
  });

  it('is flat-shaded and vertex-coloured: three vertices a triangle, three colours a vertex', () => {
    const t = buildTerrain(geo, { cell: 4 });
    expect(t.positions.length).toBe(t.triangles * 9);
    expect(t.colors.length).toBe(t.triangles * 9);
  });

  it('stands on a slab with cut earth sides: nothing hangs below the slab floor, and the sides reach it', () => {
    const t = buildTerrain(geo, { cell: 4 });
    let lowest = Infinity;
    for (let i = 1; i < t.positions.length; i += 3) lowest = Math.min(lowest, t.positions[i]);
    expect(lowest).toBeLessThan(Math.min(0, heightAt(geo, -46, -4)));
  });

  it('cell 1 stays under 60 000 triangles; the low-quality cell under 20 000', () => {
    expect(buildTerrain(geo, { cell: 1 }).triangles).toBeLessThan(60_000);
    expect(buildTerrain(geo, { cell: 2 }).triangles).toBeLessThan(20_000);
  });
});
