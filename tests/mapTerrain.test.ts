import { describe, expect, it } from 'vitest';
import { buildTerrain, cellFor, heightAt, shoreDistance, surfaceAt } from '../src/scene/mapTerrain.ts';
import { FIXTURE_GEOGRAPHY as geo, FIXTURE_PLACES } from './fixtures/mapGeography.ts';

const at = (id: string) => FIXTURE_PLACES.find((p) => p.id === id)!;

describe('mapTerrain', () => {
  it('every middle-earth place stands on land', () => {
    // As #132's build check: a place on the water itself (Lake-town on the Long Lake) passes when it is
    // within 1 unit of a shore, because a coarse outline cannot say which side of a quay it stands.
    for (const p of FIXTURE_PLACES) {
      const surface = surfaceAt(geo, p.x, p.z);
      if (surface === 'sea' || surface === 'lake') expect(shoreDistance(geo, p.x, p.z, 1), p.id).toBeLessThan(1);
      else expect(heightAt(geo, p.x, p.z), p.id).toBeGreaterThanOrEqual(0);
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
    expect(surfaceAt(geo, 38.6, 22)).toBe('mountain');     // its flank, just off the band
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

  it('the sea runs to the slab edge: the margin past the geography never invents a shore', () => {
    for (const x of [-60.5, -62, -63.9]) {
      expect(surfaceAt(geo, x, 0), `x ${x}`).toBe('sea');
      expect(heightAt(geo, x, 0), `x ${x}`).toBeLessThan(0);
    }
    // And the mesh's own west edge, at the sea's latitude, is below 0 all the way down the sea's length.
    const t = buildTerrain(geo, { cell: 4 });
    let westEdge = 0, below = 0;
    for (let i = 0; i < t.positions.length; i += 3) {
      if (Math.abs(t.positions[i] - -64) < 1e-3 && t.positions[i + 2] > -40 && t.positions[i + 2] < 60 && t.positions[i + 1] > -0.99) {
        westEdge++; if (t.positions[i + 1] < 0) below++;
      }
    }
    expect(westEdge).toBeGreaterThan(0);
    expect(below).toBe(westEdge);
  });

  it('land beyond the geography stays land at the edge (the margin continues what is there)', () => {
    expect(surfaceAt(geo, 0, 100)).toBe('land');
  });

  it('a range that meets the water is not snow at sea level', () => {
    const coast: typeof geo = { ...geo, seas: [{ id: 'coast-sea', points: [[30, 60], [50, 60], [50, 80], [30, 80]] }], ranges: [{ id: 'coast-range', points: [[40, 40], [40, 62]], width: 3, height: 5, snow: true }] };
    expect(heightAt(coast, 40, 61)).toBeLessThan(0.3);
    expect(surfaceAt(coast, 40, 61)).not.toBe('snow');
  });

  it('cellFor picks a cell that keeps the mesh under a triangle budget', () => {
    const cell = cellFor(geo, 10_000);
    expect(cell).toBeGreaterThanOrEqual(1);
    expect(buildTerrain(geo, { cell }).triangles).toBeLessThanOrEqual(10_000);
    expect(cellFor(geo, 1_000_000)).toBe(1);
  });

  it('peak height and snow stop at the band: ground half a unit past a range is well below its crest', () => {
    const crest = heightAt(geo, 37, 22);
    expect(heightAt(geo, 39.5, 22)).toBeLessThan(crest * 0.5);   // 1 past the band (half 1.5)
    expect(surfaceAt(geo, 39.5, 22)).toBe('land');
    expect(surfaceAt(geo, 39.0, 22)).not.toBe('snow');
  });

  it('a range carries snow only when its geography says so, however tall it is (#143)', () => {
    const ash: typeof geo = { ...geo, ranges: [{ id: 'ash', points: [[38, -30], [37, 22]], width: 3, height: 5 }] };
    for (let z = -28; z < 20; z += 0.5) expect(surfaceAt(ash, 37.5, z), `z ${z}`).toBe('mountain');
  });

  it('a snowless range crossing a snowy one does not take its snow, nor give its bareness (#143)', () => {
    const crossed: typeof geo = { ...geo, ranges: [
      { id: 'white', points: [[38, -30], [37, 22]], width: 3, height: 5, snow: true },
      { id: 'ash', points: [[20, 0], [60, 0]], width: 3, height: 3 },
    ] };
    expect(surfaceAt(crossed, 37.5, 0)).toBe('snow');      // the taller, snowy one is on top there
    expect(surfaceAt(crossed, 50, 0)).toBe('mountain');    // away from it, the bare one is bare
  });

  it('cellFor stops on a budget no mesh can meet', () => {
    expect(cellFor(geo, 5)).toBeGreaterThan(1);
  });

  it('has no cliffs at a range\'s bounding box: the ground is the same either side of the farthest reach', () => {
    // The range's points span x 37–40, z −30–60; its band is 1.5 each side and its shoulder reaches 3 more.
    for (const past of [0.8, 1.2, 2, 3]) {
      const reach = 1.5 + past;
      for (const z of [-20, 0, 20]) expect(Math.abs(heightAt(geo, 40 + reach + 0.01, z) - heightAt(geo, 40 + reach - 0.01, z)), `east z ${z} ${past}`).toBeLessThan(0.03);
      for (const x of [37, 38, 40]) expect(Math.abs(heightAt(geo, x, -30 - reach - 0.01) - heightAt(geo, x, -30 - reach + 0.01)), `north x ${x} ${past}`).toBeLessThan(0.03);
    }
  });

  it('open edges are not coast: the frame of a sea is deep water, not a shore', () => {
    const framed: typeof geo = { ...geo, seas: [{ id: 'framed', points: [[-60, -40], [-40, -40], [-42, 10], [-60, 10]], open: [0, 3, 2] }] };
    // Edges 0 (top), 2 (the east side, standing for a gulf's mouth) and 3 (west) are open; only edge 1 (the coast) is not.
    expect(shoreDistance(framed, -59, 0, 50)).toBeGreaterThan(10);
    expect(heightAt(framed, -59, 0)).toBeLessThan(-0.3);
    expect(heightAt(framed, -64, 0)).toBeLessThan(-0.3);           // and the margin matches it: no step at the rim
  });

  it('the highest peaks of a height-4 range can be snow, and a height-5 range is snow throughout its band', () => {
    const tall: typeof geo = { ...geo, ranges: [{ id: 'white', points: [[38, -30], [37, 22]], width: 3, height: 4, snow: true }] };
    const seen = new Set<string>();
    for (let z = -28; z < 20; z += 0.5) seen.add(surfaceAt(tall, 37.5, z));
    expect(seen.has('snow') && seen.has('mountain')).toBe(true);
    for (let z = -28; z < 20; z += 0.5) expect(surfaceAt(geo, 37.5, z)).toBe('snow');
  });
});
