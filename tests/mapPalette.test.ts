// The map's palettes (docs/ART.md, "Map review"; #143): two directions behind one switch. What can be
// held by numbers is held here: a flat face renders as the colour written, roads are told apart from
// each other and from the land and sea under them, and names stand out from their halo.

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { albedoFor, LIGHT, MAP_PALETTE, PALETTES, paletteStyle, type MapPalette } from '../src/scene/mapPalette.ts';

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const linear = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };

/** CIE Lab, for a distance an eye would agree with. */
function lab(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex).map(linear);
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const apart = (a: string, b: string) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
const luminance = (hex: string) => { const [r, g, b] = rgb(hex).map(linear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** A colour's hue in degrees and how strongly it has one (0–1). */
const hue = (hex: string): { h: number; s: number } => {
  const [r, g, b] = rgb(hex).map((v) => v / 255), max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (!d) return { h: 0, s: 0 };
  return { h: 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4), s: d / max };
};

const BOTH = Object.entries(PALETTES) as [string, MapPalette][];

describe('the map palettes', () => {
  it('are two, and A is the one shipped', () => {
    expect(Object.keys(PALETTES)).toEqual(['a', 'b']);
    expect(MAP_PALETTE).toBe('a');
  });

  it.each(BOTH)('%s: a flat face under the stage\'s lights renders as the colour written', (_, p) => {
    // What three.js does with a Lambert face looking up: (hemisphere sky + sun × cos) × albedo / π, then to sRGB.
    const sun = new THREE.Vector3(...LIGHT.sunAt).normalize();
    for (const hex of [p.land, p.upland, p.seaDeep, p.seaShallow, p.canopy[0], p.ashen, p.rock]) {
      const albedo = albedoFor(hex, p);
      const lit = new THREE.Color(albedo[0], albedo[1], albedo[2]);
      const sky = new THREE.Color(p.sky).multiplyScalar(LIGHT.hemisphere), warm = new THREE.Color(p.sun).multiplyScalar(LIGHT.sun * sun.y);
      lit.r *= (sky.r + warm.r) / Math.PI; lit.g *= (sky.g + warm.g) / Math.PI; lit.b *= (sky.b + warm.b) / Math.PI;
      const seen = rgb(`#${lit.getHexString()}`);
      rgb(hex).forEach((v, i) => expect(Math.abs(seen[i] - v), `${hex} channel ${i}: ${seen}`).toBeLessThanOrEqual(2));
    }
  });

  it.each(BOTH)('%s: eight road colours, each told from the others and from the ground and water', (_, p) => {
    expect(p.roads).toHaveLength(8);
    p.roads.forEach((a, i) => {
      p.roads.slice(i + 1).forEach((b) => expect(apart(a, b), `${a} and ${b}`).toBeGreaterThan(18));
    });
    // The first six are the ones a year ever sees side by side; they must stand off every wide ground.
    for (const road of p.roads.slice(0, 6)) {
      for (const under of [p.land, p.upland, p.seaDeep, p.canopy[0]]) expect(apart(road, under), `${road} on ${under}`).toBeGreaterThan(24);
    }
  });

  it.each(BOTH)('%s: no road is a blue or a teal, which on this map are water', (_, p) => {
    // A blue road read as a river: the Road to Erebor, Gondolin's flight (review of #180).
    for (const road of p.roads) {
      const { h, s } = hue(road);
      expect(s > 0.15 && h > 150 && h < 265, `${road}: hue ${Math.round(h)}`).toBe(false);
      expect(apart(road, p.river), `${road} and the rivers`).toBeGreaterThan(30);
    }
  });

  it.each(BOTH)('%s: every road stands out from the casing under it, whatever ground that crosses', (_, p) => {
    // The casing is what parts a road from Mordor's ash, a dark rock or a snowfield; rivers have none.
    for (const road of p.roads) expect(contrast(road, p.casing), road).toBeGreaterThan(2.5);
  });

  it.each(BOTH)('%s: a sea\'s name stands out from the water and from its halo (#179)', (_, p) => {
    expect(contrast(p.names.sea, p.seaDeep)).toBeGreaterThan(4.5);
    expect(contrast(p.names.sea, p.names.seaHalo)).toBeGreaterThan(4.5);
    expect(paletteStyle(p)['--map-sea']).toBe(p.names.sea);
  });

  it.each(BOTH)('%s: names stand out from their halo', (_, p) => {
    for (const ink of [p.names.ink, p.names.region, p.names.focus]) expect(contrast(ink, p.names.halo), ink).toBeGreaterThan(4.5);
  });

  it('the two are different directions: paper and landscape, not two shades of one', () => {
    expect(apart(PALETTES.a.land, PALETTES.b.land)).toBeGreaterThan(20);
    expect(luminance(PALETTES.a.names.ink)).toBeLessThan(0.1);   // dark ink on paper
    expect(luminance(PALETTES.b.names.ink)).toBeGreaterThan(0.6); // pale names on the land
  });

  it('gives the page the colours of its names and marks', () => {
    const style = paletteStyle(PALETTES.a);
    expect(style['--map-name']).toBe(PALETTES.a.names.ink);
    expect(Object.keys(style)).toEqual(Object.keys(paletteStyle(PALETTES.b)));
  });
});
