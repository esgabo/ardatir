// The colours of the world view (docs/ART.md, "Map review"; #143): the land and water, the light on
// them, and the names, pins and roads laid over. Two whole directions, A and B, and one switch,
// `MAP_PALETTE`, which Gabriel's pick sets. Nothing else in the world view holds a colour of its own,
// so changing that one line changes the whole map.
//
// A is a warm atlas: dark ink on warm paper, blue-grey water. B is a natural landscape: sage and
// moss under a warm sun, a deep sea, pale names. Both are ours; neither follows a published map.
//
// A hex here is the colour a flat piece of ground shows on screen. The stage is lit (so slopes turn
// light and dark), and three.js reads vertex colours as linear light, so the terrain asks
// `albedoFor` for what to paint a face to get that colour back.

export type PaletteId = 'a' | 'b';

/** The palette the site ships: change this one line for the other. */
export const MAP_PALETTE: PaletteId = 'a';

export interface MapPalette {
  /** The dark field the map's slab floats on. */
  background: string;
  seaDeep: string;
  /** Water by a coast, easing to `seaDeep` a couple of units out. */
  seaShallow: string;
  lake: string;
  river: string;
  /** Low ground, easing to `upland` as it rises. */
  land: string;
  upland: string;
  /** What low ground turns to far north and far south. */
  north: string;
  south: string;
  /** The wood's floor, and the two greens of the canopy above it. */
  forest: string;
  canopy: readonly [string, string];
  /** The trees standing on the canopy. */
  tree: string;
  /** Ground the geography names (`grounds`): Mordor's ash, a marsh, a waste. */
  ashen: string;
  marsh: string;
  barren: string;
  rock: string;
  /** The steep faces of a range. */
  rockDark: string;
  snow: string;
  /** The cut sides of the slab. */
  earth: string;
  /** The hemisphere light's sky and bounce, and the sun. */
  sky: string;
  bounce: string;
  sun: string;
  pin: string;
  /** The rim under a host's mark, so it reads on any ground. */
  hostHalo: string;
  /** One a journey, in the order they are told; a year with more starts again. Never a blue or a teal: those are water. */
  roads: readonly string[];
  /** The thin edge under every road, which rivers lack: it parts a road from dark ground, snow and water alike. */
  casing: string;
  /** The names on the map, and the edge and ring of a scene's diamond. */
  names: { ink: string; region: string; focus: string; halo: string; edge: string; ring: string; sea: string; seaHalo: string };
  /** The fill of a diamond whose scene can be watched. */
  watch: string;
}

export const PALETTES: Record<PaletteId, MapPalette> = {
  a: {
    background: '#16130f',
    seaDeep: '#3e5860', seaShallow: '#6e8a86', lake: '#74958e', river: '#4f747a',
    land: '#cdb988', upland: '#bba476', north: '#c1b89d', south: '#d4b179',
    forest: '#98905e', canopy: ['#6f7945', '#606b3c'], tree: '#566236',
    ashen: '#80705f', marsh: '#989669', barren: '#b49a73',
    rock: '#957c64', rockDark: '#735f4d', snow: '#efe7d6', earth: '#5a4330',
    sky: '#f6ecd6', bounce: '#4a4036', sun: '#fff0d6',
    pin: '#4a392a', hostHalo: '#f6ecd4',
    roads: ['#b23a22', '#6a2c91', '#d9760a', '#c2316f', '#2f2420', '#8f6a00', '#8a1038', '#4d6b12'],
    casing: '#f6ecd4',
    names: { ink: '#2e2219', region: '#4d3321', focus: '#8c2f18', halo: '#f4e8cb', edge: '#2e2219', ring: '#f6ecd4', sea: '#f1ecd9', seaHalo: '#27404a' },
    watch: '#d08c14',
  },
  b: {
    background: '#10151b',
    seaDeep: '#1f3d52', seaShallow: '#3b6c7b', lake: '#4f8592', river: '#6aa2ad',
    land: '#7d8e55', upland: '#8e895e', north: '#969684', south: '#a89962',
    forest: '#566638', canopy: ['#35512f', '#2c442a'], tree: '#274024',
    ashen: '#4e4744', marsh: '#5f6d52', barren: '#8c7a58',
    rock: '#7c7166', rockDark: '#5d5754', snow: '#e8edf0', earth: '#4a3a2c',
    sky: '#e6eef4', bounce: '#3a3a36', sun: '#ffeed4',
    pin: '#efe6cc', hostHalo: '#efe6cc',
    roads: ['#f59a3e', '#f585b8', '#f7e04b', '#e2503c', '#cfa8f4', '#c4e85a', '#d455c8', '#ffc9ae'],
    casing: '#0b0d10',
    names: { ink: '#f3ecd8', region: '#e9e2cc', focus: '#f0cf80', halo: '#0b0d10', edge: '#f3ecd8', ring: '#0a0c12', sea: '#cfe3ea', seaHalo: '#0f2332' },
    watch: '#e8c77a',
  },
};

/** The stage's lights, in one place so the terrain's colours can be worked back from them. */
export const LIGHT = { hemisphere: 1.15, sun: 1.9, sunAt: [-60, 110, -40] as const };

const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const channels = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number];

/** The linear colour to paint a face so that, flat and under this palette's lights, it shows as `hex`. */
export function albedoFor(hex: string, p: MapPalette): [number, number, number] {
  const up = LIGHT.sunAt[1] / Math.hypot(...LIGHT.sunAt);
  const sky = channels(p.sky), sun = channels(p.sun);
  return channels(hex).map((c, i) => Math.min(1, (c * Math.PI) / (LIGHT.hemisphere * sky[i] + LIGHT.sun * up * sun[i]))) as [number, number, number];
}

/** The custom properties the page's names and marks are coloured by (style.css, "The world"). */
export function paletteStyle(p: MapPalette): Record<string, string> {
  return {
    '--map-name': p.names.ink,
    '--map-region': p.names.region,
    '--map-focus': p.names.focus,
    '--map-halo': p.names.halo,
    '--map-sea': p.names.sea,
    '--map-sea-halo': p.names.seaHalo,
    '--map-edge': p.names.edge,
    '--map-ring': p.names.ring,
    '--map-watch': p.watch,
    '--map-casing': p.casing,
  };
}
