// The land under the world view, made from a map's geography (docs/MAP.md, docs/DESIGN.md §4.10).
//
// Pure: a height, a surface and a mesh are functions of the geography and nothing else, as the
// cosmos's slab is, so a test can stand a place on it and two builds give the same bytes. The
// outline it reads is coarse on purpose (seas, lakes, ranges, rivers, forests); this file adds
// only a gentle undulation, deterministic in (x, z), so flat faces catch the light differently.
// Units are the map's (ten miles); heights are in the same units, sea below 0.
import { distanceToLine, distanceToSegment, insidePolygon, type LinePoint } from '../data/geometry.ts';
import type { GroundKind, MapFeature, MapGeography } from '../data/types.ts';
import { albedoFor, MAP_PALETTE, PALETTES, type MapPalette } from './mapPalette.ts';

export type Surface = 'sea' | 'lake' | 'land' | 'forest' | 'mountain' | 'snow' | GroundKind;

const LAND = 0.12;          // the plain, above the water
const RISE_PER_STEP = 0.5;  // how much a range gains for each step of its `height` (1–5)
const FOOT = 0.8;           // how far a range's foothills reach past its band: steep, so ground a unit off the drawn range is plain
const SNOW_LINE = 2.2;      // on a range that carries snow: height-5 crests are above it throughout, height-4 ones only on their highest peaks (RIDGE)
const RIDGE = 0.12;         // how much a crest's height varies along it, so a range has peaks
const UPLAND = 3;           // the high country's gentle shoulder: how far it reaches past a band, at a tenth of the crest's rise
const FLANK = 0.25;         // mountain reaches this far past the band (a couple of leagues); snow never does
const RIVER_DIP = 0.08;
const RIVER_REACH = 0.5;
const SHORE = 0.8;          // land eases down to the water over this distance
const FLOOR = -1;           // the slab's underside
const CANOPY = 0.18;        // how far a wood stands above its floor, at least, and as much again at random: the facets of its crown
const RAGGED = 1.2;         // the most a wood's edge bites into its drawn band, in units; a narrow wood is bitten less, and one thirty miles broad (Brethil) hardly at all
const TREE_APART = 0.9;     // the grid trees are stood on, in units, each a little off its square
const TREE_CLEAR = 1.5;     // no tree this near a place: it would hide the pin
const SHALLOWS = 2.5;       // the water eases from its shallow colour to its deep one over this distance from a coast
const TONE = 0.03;          // how far a face's own tone strays from its surface's colour
const JITTER = 0.22;        // how far a corner of the grid strays from square, in cells: irregular facets, as the dioramas' are
const FINE = 4;             // by a range that asks for it (`fine`), each face is cut into this many a side, so a lone mountain and its spurs have a shape up close
const COAST_STEPS = 10;     // halvings to find where an edge of a face crosses a coast

const smooth = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
const undulation = (x: number, z: number) => 0.03 * (Math.sin(x * 1.7 + z * 0.9) + Math.sin(x * 0.6 - z * 1.3)) / 2;

// Per-feature caches: a bounding box (so a feature far from a point is rejected without measuring it)
// and, for a ring, its closed outline. Keyed by the feature object, so nothing is recomputed per vertex.
interface Box { x0: number; x1: number; z0: number; z1: number }
const boxes = new WeakMap<MapFeature, Box>();

const boxOf = (f: MapFeature): Box => {
  let b = boxes.get(f);
  if (!b) {
    b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    for (const [x, z] of (f.points ?? [])) { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z); }
    if (f.circle) { b.x0 = Math.min(b.x0, f.circle.x - f.circle.radius); b.x1 = Math.max(b.x1, f.circle.x + f.circle.radius); b.z0 = Math.min(b.z0, f.circle.z - f.circle.radius); b.z1 = Math.max(b.z1, f.circle.z + f.circle.radius); }
    boxes.set(f, b);
  }
  return b;
};
/** Whether (x, z) is further than `reach` from the feature's bounding box, so no measuring is needed. */
const beyond = (f: MapFeature, x: number, z: number, reach: number): boolean => {
  const b = boxOf(f);
  return x < b.x0 - reach || x > b.x1 + reach || z < b.z0 - reach || z > b.z1 + reach;
};
/** Distance to a sea's or lake's coast: its outline without the open edges (the frame, a gulf's mouth), which are water meeting water. */
const coastDistance = (f: MapFeature, x: number, z: number): number => {
  const pts = f.points!, open = f.open;
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) {
    if (open?.includes(i)) continue;
    d = Math.min(d, distanceToSegment(x, z, pts[i], pts[(i + 1) % pts.length]));
  }
  return d;
};

const water = (geo: MapGeography, x: number, z: number): { kind: 'sea' | 'lake'; depth: number; off: number } | undefined => {
  for (const [list, kind] of [[geo.seas, 'sea'], [geo.lakes, 'lake']] as const) {
    for (const f of list) {
      if (f.points && !beyond(f, x, z, 0) && insidePolygon(x, z, f.points)) {
        const d = coastDistance(f, x, z);
        return { kind, depth: -(0.05 + (kind === 'sea' ? 0.1 : 0.04) * Math.min(d, 4)), off: d };
      }
    }
  }
  return undefined;
};

/** Distance to the nearest sea or lake outline, from either side; `reach` or more means "far". */
export function shoreDistance(geo: MapGeography, x: number, z: number, reach = Infinity): number {
  let d = reach;
  for (const list of [geo.seas, geo.lakes]) {
    for (const f of list) if (f.points && !beyond(f, x, z, d)) d = Math.min(d, coastDistance(f, x, z));
  }
  return d;
}

/** How far into its foothills the nearest range puts the point (0–1), and the rise it gives. */
const rangeAt = (geo: MapGeography, x: number, z: number): { over: number; rise: number; snow: boolean } => {
  let best = { over: Infinity, rise: 0, snow: false };
  for (const r of geo.ranges) {
    if (!r.points) continue;
    const half = (r.width ?? 2) / 2;
    if (beyond(r, x, z, half + Math.max(FOOT, UPLAND))) continue;
    const over = Math.max(0, distanceToLine(x, z, r.points as LinePoint[]) - half);
    // The crest holds across the whole band and falls away quickly past it.
    const t = (1 - Math.min(1, over / FOOT)) ** 2;
    const rise = t * (r.height ?? 1) * RISE_PER_STEP * (1 + RIDGE * Math.sin(x * 1.3 + 1) * Math.sin(z * 1.1 + 2) * t);
    // Beyond the steep foothills the land still lifts a little, so a valley under a range stands above a plain far from one.
    const up = smooth(1 - over / UPLAND) * (r.height ?? 1) * RISE_PER_STEP * 0.2;
    const total = Math.max(rise, up);
    if (total > best.rise) best = { over, rise: total, snow: !!r.snow };
  }
  return best;
};

// How much of its bite the open ground takes out of a wood's edge here, from 0 to 1: lobes some sixty miles long,
// longer than the coarsest grid's cells, so the edge reads as ragged and never as checks.
const bite = (x: number, z: number) => 0.5 + 0.3 * Math.sin(0.9 * x + 0.5 * z + 1) + 0.2 * Math.sin(0.6 * x - 0.85 * z);
const halfOf = (f: MapFeature) => (f.circle ? f.circle.radius : (f.width ?? 2) / 2);

const inForest = (f: MapFeature, x: number, z: number): boolean => {
  const line: LinePoint[] | undefined = f.circle ? [[f.circle.x, f.circle.z]] : (f.points as LinePoint[] | undefined);
  if (!line) return false;
  const half = halfOf(f);
  // Only ever inward: the geography's band is the most a wood claims.
  return distanceToLine(x, z, line) <= half - Math.min(RAGGED, Math.max(0, half - 1.5) / 3) * bite(x, z);
};

const riverDip = (geo: MapGeography, x: number, z: number): number => {
  let dip = 0;
  for (const r of geo.rivers) {
    if (!r.points || beyond(r, x, z, RIVER_REACH)) continue;
    dip = Math.max(dip, 1 - Math.min(1, distanceToLine(x, z, r.points as LinePoint[]) / RIVER_REACH));
  }
  return dip * RIVER_DIP;
};

// Past the outermost point the geography draws, the ground carries on as it is at the nearest
// point inside: an ocean reaching the edge stays ocean to the slab's edge, land stays land. The
// margin never invents a shore.
const extents = new WeakMap<MapGeography, Box>();
const clampTo = (geo: MapGeography, x: number, z: number): { x: number; z: number; outside: boolean } => {
  let b = extents.get(geo);
  if (!b) { b = boundsOf(geo, 0); extents.set(geo, b); }
  // Clamped a hair inside, so the edge of a ring that runs along the extent (a frame-only sea) still holds the point.
  const e = 1e-6;
  const cx = Math.max(b.x0 + e, Math.min(b.x1 - e, x)), cz = Math.max(b.z0 + e, Math.min(b.z1 - e, z));
  return { x: cx, z: cz, outside: x < b.x0 + e || x > b.x1 - e || z < b.z0 + e || z > b.z1 - e };
};

/** Whether (x, z) is in the sea or a lake. */
const isWet = (geo: MapGeography, x0: number, z0: number): boolean => {
  const { x, z } = clampTo(geo, x0, z0);
  const holds = (f: MapFeature) => !!f.points && !beyond(f, x, z, 0) && insidePolygon(x, z, f.points);
  return geo.seas.some(holds) || geo.lakes.some(holds);
};

/** One look at (x, z): what the ground is, how high, and in water how far out from the coast. */
interface Survey { surface: Surface; height: number; off: number }

function survey(geo: MapGeography, x0: number, z0: number): Survey {
  const { x, z } = clampTo(geo, x0, z0);
  const w = water(geo, x, z);
  if (w) return { surface: w.kind, height: w.depth, off: w.off };
  const range = rangeAt(geo, x, z);
  const shore = shoreDistance(geo, x, z, SHORE);
  const height = Math.max(0, (LAND + undulation(x, z) + range.rise - riverDip(geo, x, z)) * smooth(shore / SHORE));
  // A range that meets the water is flattened to the shore, so it is not mountain or snow there.
  let surface: Surface = 'land';
  if (range.over <= FLANK && shore >= SHORE) surface = range.snow && range.over === 0 && LAND + range.rise > SNOW_LINE ? 'snow' : 'mountain';
  else {
    const named = geo.grounds?.find((f) => f.points && !beyond(f, x, z, 0) && insidePolygon(x, z, f.points));
    if (named) surface = named.kind!;
    else if (geo.forests.some((f) => !beyond(f, x, z, f.circle ? 0 : halfOf(f)) && inForest(f, x, z))) surface = 'forest';
  }
  return { surface, height, off: 0 };
}

/** The height of the ground at (x, z): the sea and lakes below 0, everything else at or above it. */
export const heightAt = (geo: MapGeography, x: number, z: number): number => survey(geo, x, z).height;

/** What the ground at (x, z) is, for its colour and for what stands on it. */
export const surfaceAt = (geo: MapGeography, x: number, z: number): Surface => survey(geo, x, z).surface;

export interface TerrainOptions { cell: number; maxTriangles?: number; palette?: MapPalette }

export interface Terrain {
  /** Three vertices a triangle, x y z each: flat-shaded, nothing shared. */
  positions: Float32Array;
  /** One colour a vertex, r g b each, the same three for a whole face. */
  colors: Float32Array;
  triangles: number;
}

/** The extent the terrain covers: every point the geography draws, with a margin of sea or land. */
export function boundsOf(geo: MapGeography, margin = 4): { x0: number; x1: number; z0: number; z1: number } {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const see = (x: number, z: number) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
  for (const f of [...geo.seas, ...geo.lakes, ...geo.ranges, ...geo.rivers, ...geo.forests, ...geo.grounds ?? []]) {
    for (const [x, z] of (f.points ?? [])) see(x, z);
    if (f.circle) { see(f.circle.x - f.circle.radius, f.circle.z - f.circle.radius); see(f.circle.x + f.circle.radius, f.circle.z + f.circle.radius); }
  }
  if (x0 > x1) return { x0: -margin, x1: margin, z0: -margin, z1: margin };
  return { x0: x0 - margin, x1: x1 + margin, z0: z0 - margin, z1: z1 + margin };
}

/** The finest step of cell sizes `cellFor` tries. */
const CELL_STEP = 0.05;
/** The most triangles a terrain may have, whatever cell was asked for (docs/MAP.md, "Terrain"). */
export const MAX_TRIANGLES = 60_000;

/** Roughly how many triangles cutting along the coasts and cutting finer by `fine` ranges add to a grid of this cell. */
function extraFaces(geo: MapGeography, cell: number): number {
  let coast = 0, fine = 0;
  for (const f of [...geo.seas, ...geo.lakes]) {
    f.points?.forEach((p, i) => { const q = f.points![(i + 1) % f.points!.length]; if (!f.open?.includes(i)) coast += Math.hypot(q[0] - p[0], q[1] - p[1]); });
  }
  for (const r of geo.ranges) {
    if (!r.fine || !r.points) continue;
    const reach = (r.width ?? 2) / 2 + FOOT + cell;
    const long = r.points.slice(1).reduce((sum, q, i) => sum + Math.hypot(q[0] - r.points![i][0], q[1] - r.points![i][1]), 0);
    fine += ((2 * reach * long + Math.PI * reach * reach) / (cell * cell)) * 2 * (FINE * FINE - 1);
  }
  return Math.ceil((5 * coast) / cell + fine);
}

/** The smallest cell (at least 1, in steps of 0.05) that keeps `buildTerrain` at or under `maxTriangles` for this geography. */
export function cellFor(geo: MapGeography, maxTriangles: number): number {
  const { x0, x1, z0, z1 } = boundsOf(geo);
  for (let k = 0; ; k++) {
    const cell = 1 + k * CELL_STEP;
    const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell);
    // One cell is the smallest mesh there is (10 triangles): a budget below it cannot be met, so stop there.
    if (nx * nz * 2 + (nx + nz) * 4 + extraFaces(geo, cell) <= maxTriangles || (nx === 1 && nz === 1)) return Math.round(cell * 100) / 100;
  }
}

/** A number from 0 to 1 that looks random and is the same every time for the same seed. */
const hash = (seed: number): number => {
  let x = Math.imul(seed ^ 0x2c1b3c6d, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 0xffffffff;
};

type Rgb = [number, number, number];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** What a face of the top is painted, from what the ground is, how high and how steep it lies and, in water, how far out. */
function painter(p: MapPalette) {
  const known = new Map<string, Rgb>();
  const c = (hex: string): Rgb => {
    let v = known.get(hex);
    if (!v) { v = albedoFor(hex, p); known.set(hex, v); }
    return v;
  };
  return {
    c,
    face(surface: Surface, z: number, h: number, flat: number, roll: number, off: number): Rgb {
      switch (surface) {
        case 'sea': return mix(c(p.seaShallow), c(p.seaDeep), smooth(off / SHALLOWS));
        case 'lake': return c(p.lake);
        case 'snow': return c(p.snow);
        case 'mountain': return c(flat < 0.6 ? p.rockDark : p.rock);
        case 'forest': return c(roll < 0.12 ? p.forest : p.canopy[roll < 0.6 ? 0 : 1]);
        case 'marsh': return roll < 0.16 ? mix(c(p.marsh), c(p.lake), 0.75) : c(p.marsh);
        case 'ashen': case 'barren': return c(p[surface]);
        default: {
          const rising = mix(c(p.land), c(p.upland), smooth((h - 0.2) / 0.5));
          const north = smooth((-z - 10) / 24), south = smooth((z - 68) / 55);   // gradual: a climate, not a stripe
          return north > 0 ? mix(rising, c(p.north), north) : mix(rising, c(p.south), south);
        }
      }
    },
  };
}

/**
 * The terrain as flat faces on a slab: a top from a grid of `cell` units, and cut earth sides
 * dropping from its edge to the slab's floor, like the dioramas'. Identical for identical input.
 * A geography whose extent would give more than `maxTriangles` at that cell is built at the
 * finest cell that fits, so no map can blow the budget, whatever extent its coastline frames.
 */
export function buildTerrain(geo: MapGeography, opts: TerrainOptions): Terrain {
  const steps = terrainSteps(geo, opts);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/**
 * The same terrain a row of cells at a time: a map takes long enough to build that the loading card
 * has to be able to come up and draw meanwhile (slices.ts, docs/DESIGN.md §3.7).
 */
export function* terrainSteps(geo: MapGeography, opts: TerrainOptions): Generator<void, Terrain, void> {
  const { x0, x1, z0, z1 } = boundsOf(geo);
  const cell = Math.max(opts.cell, cellFor(geo, opts.maxTriangles ?? MAX_TRIANGLES));
  const nx = Math.max(1, Math.ceil((x1 - x0) / cell)), nz = Math.max(1, Math.ceil((z1 - z0) / cell));
  const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
  const xs = (i: number) => x0 + i * dx, zs = (j: number) => z0 + j * dz;
  const paint = painter(opts.palette ?? PALETTES[MAP_PALETTE]);
  // The grid's corners, each a little off square (the same way every time). The slab's rim stays square.
  interface Corner { p: number[]; surface: Surface; wet: boolean; off: number }
  const corner: Corner[] = [];
  for (let j = 0; j <= nz; j++, yield) for (let i = 0; i <= nx; i++) {
    const inner = i > 0 && i < nx && j > 0 && j < nz;
    const x = xs(i) + (inner ? JITTER * dx * (2 * hash(3 * corner.length + 1) - 1) : 0);
    const z = zs(j) + (inner ? JITTER * dz * (2 * hash(3 * corner.length + 2) - 1) : 0);
    const here = survey(geo, x, z);
    // A wood's corners stand up off its floor, unevenly: the canopy. Only the drawing does; `heightAt`, where
    // places and roads stand, is the ground itself.
    const y = here.height + (here.surface === 'forest' ? CANOPY * (1 + hash(corner.length)) : 0);
    corner.push({ p: [x, y, z], surface: here.surface, wet: here.surface === 'sea' || here.surface === 'lake', off: here.off });
  }
  const at = (i: number, j: number) => corner[j * (nx + 1) + i];
  const cornersOf = (i: number, j: number): [Corner[], Corner[]] => [[at(i, j), at(i, j + 1), at(i + 1, j)], [at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)]];

  /** Where the edge between a corner ashore and one in the water meets the coast: the same point from either face that shares it. */
  const coast = (a: Corner, b: Corner): number[] => {
    const [dry, wet] = a.wet ? [b, a] : [a, b];
    const along = (t: number) => [dry.p[0] + (wet.p[0] - dry.p[0]) * t, 0, dry.p[2] + (wet.p[2] - dry.p[2]) * t];
    let lo = 0, hi = 1;
    for (let k = 0; k < COAST_STEPS; k++) {
      const mid = (lo + hi) / 2, [x, , z] = along(mid);
      if (isWet(geo, x, z)) hi = mid; else lo = mid;
    }
    return along((lo + hi) / 2);
  };

  // The cells cut finer: those by a range that asks for it, with no water in them (a coast is cut its own way).
  const fine = new Set<number>();
  for (const r of geo.ranges) {
    if (!r.fine || !r.points) continue;
    const reach = (r.width ?? 2) / 2 + FOOT + 0.7 * cell, b = boxOf(r);
    const from = (v: number, o: number, d: number) => Math.max(0, Math.floor((v - o) / d));
    for (let j = from(b.z0 - reach, z0, dz); j <= Math.min(nz - 1, from(b.z1 + reach, z0, dz)); j++) {
      for (let i = from(b.x0 - reach, x0, dx); i <= Math.min(nx - 1, from(b.x1 + reach, x0, dx)); i++) {
        if (distanceToLine(xs(i) + dx / 2, zs(j) + dz / 2, r.points as LinePoint[]) <= reach && !cornersOf(i, j).flat().some((c) => c.wet)) fine.add(j * nx + i);
      }
    }
  }

  // How many faces there will be: a face a coast crosses is cut into three, one cut fine into FINE².
  const straddles = (t: Corner[]) => t.some((c) => c.wet) && t.some((c) => !c.wet);
  let topFaces = nx * nz * 2 + fine.size * 2 * (FINE * FINE - 1);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) topFaces += cornersOf(i, j).filter(straddles).length * 2;
  const rim: [Corner, Corner][] = [];
  for (let i = 0; i < nx; i++) rim.push([at(i + 1, 0), at(i, 0)], [at(i, nz), at(i + 1, nz)]);
  for (let j = 0; j < nz; j++) rim.push([at(0, j), at(0, j + 1)], [at(nx, j + 1), at(nx, j)]);
  const sideFaces = rim.reduce((sum, [a, b]) => sum + (a.wet === b.wet ? 2 : 4), 0);

  const positions = new Float32Array((topFaces + sideFaces) * 9);
  const colors = new Float32Array((topFaces + sideFaces) * 9);
  let n = 0;
  const face = (a: number[], b: number[], c: number[], col: Rgb) => {
    // A little tone per face keeps big flat plains from reading as one flat colour, with no pattern to it.
    const tone = 1 + TONE * (2 * hash(n) - 1);
    for (const v of [a, b, c]) {
      positions.set(v, n * 3);
      colors.set([col[0] * tone, col[1] * tone, col[2] * tone], n * 3);
      n++;
    }
  };
  /** How level a face lies: 1 flat, 0 a wall. */
  const level = (a: number[], b: number[], c: number[]) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nxn = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nzn = u[0] * v[1] - u[1] * v[0];
    return Math.abs(ny) / (Math.hypot(nxn, ny, nzn) || 1);
  };
  const painted = (a: number[], b: number[], c: number[], surface: Surface, off: number) =>
    face(a, b, c, paint.face(surface, (a[2] + b[2] + c[2]) / 3, (a[1] + b[1] + c[1]) / 3, level(a, b, c), hash(n + 7919), off));
  /** A face, or the piece of one on one side of a coast: `own` are the grid's corners on that side. */
  const piece = (a: number[], b: number[], c: number[], own: Corner[]) => {
    let surface = own[0].surface;
    // Where the corners disagree about the ground, the middle of the face says.
    if (!own[0].wet && own.some((v) => v.surface !== surface)) {
      const middle = survey(geo, (a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3).surface;
      if (middle !== 'sea' && middle !== 'lake') surface = middle;
    }
    painted(a, b, c, surface, own.reduce((sum, v) => sum + v.off, 0) / 3);   // a point on the coast is no way out at all
  };
  /** A face cut into FINE² on the ground itself. `lies[k]` says an edge (ab, ac, bc) is shared with a face that is not, so it stays straight. */
  const cutFine = ([a, b, c]: Corner[], straight: [boolean, boolean, boolean]) => {
    const points = new Map<number, number[]>();
    const point = (u: number, v: number): number[] => {
      let p = points.get(u * (FINE + 1) + v);
      if (p) return p;
      const flat = [0, 1, 2].map((k) => a.p[k] + ((b.p[k] - a.p[k]) * u + (c.p[k] - a.p[k]) * v) / FINE);
      const edge = v === 0 ? straight[0] : u === 0 ? straight[1] : u + v === FINE ? straight[2] : false;
      const isCorner = (u === 0 && v === 0) || u === FINE || v === FINE;
      p = isCorner || edge ? flat : [flat[0], survey(geo, flat[0], flat[2]).height, flat[2]];
      points.set(u * (FINE + 1) + v, p);
      return p;
    };
    const small = (p: number[], q: number[], r: number[]) => {
      const here = survey(geo, (p[0] + q[0] + r[0]) / 3, (p[2] + q[2] + r[2]) / 3);
      painted(p, q, r, here.surface, here.off);
    };
    for (let u = 0; u < FINE; u++) for (let v = 0; v < FINE - u; v++) {
      small(point(u, v), point(u + 1, v), point(u, v + 1));
      if (u + v < FINE - 1) small(point(u + 1, v), point(u + 1, v + 1), point(u, v + 1));
    }
  };

  for (let j = 0; j < nz; j++, yield) for (let i = 0; i < nx; i++) {
    const [first, second] = cornersOf(i, j);
    if (fine.has(j * nx + i)) {
      const plain = (di: number, dj: number) => i + di < 0 || i + di >= nx || j + dj < 0 || j + dj >= nz || !fine.has((j + dj) * nx + i + di);
      cutFine(first, [plain(-1, 0), plain(0, -1), false]);    // west and north sides; the diagonal is this cell's own
      cutFine(second, [false, plain(1, 0), plain(0, 1)]);     // east and south
      continue;
    }
    for (const tri of [first, second]) {
      if (!straddles(tri)) { piece(tri[0].p, tri[1].p, tri[2].p, tri); continue; }
      // A coast crosses this face: cut it there, the odd corner's triangle on one side and the rest on the other.
      const wets = tri.filter((v) => v.wet).length;
      const k = tri.findIndex((v) => v.wet === (wets === 1));
      const a = tri[k], b = tri[(k + 1) % 3], c = tri[(k + 2) % 3];
      const ab = coast(a, b), ac = coast(a, c);
      piece(a.p, ab, ac, [a]);
      piece(ab, b.p, c.p, [b, c]);
      piece(ab, c.p, ac, [b, c]);
    }
  }
  // The four cut sides: each edge cell's top edge, dropped to the floor.
  const earth = paint.c((opts.palette ?? PALETTES[MAP_PALETTE]).earth);
  const wall = (a: number[], b: number[]) => {
    face(a, [a[0], FLOOR, a[2]], b, earth);
    face(b, [a[0], FLOOR, a[2]], [b[0], FLOOR, b[2]], earth);
  };
  for (const [a, b] of rim) {
    if (a.wet === b.wet) { wall(a.p, b.p); continue; }
    const shore = coast(a, b);
    wall(a.p, shore);
    wall(shore, b.p);
  }
  return { positions, colors, triangles: n / 3 };
}

/** A tree standing on a wood's canopy: where, and how big against the usual. */
export interface Tree { x: number; y: number; z: number; size: number }

/**
 * The trees of a map's woods, to stand on their canopy: one to a square of a grid, each a little off it, wherever
 * the ground is wood, and none near a place (`clear`). At most `max`, thinned evenly over every wood. Pure: the
 * same geography always grows the same wood.
 */
export function forestTrees(geo: MapGeography, opts: { max: number; clear?: readonly { x: number; z: number }[] }): Tree[] {
  if (opts.max <= 0) return [];
  const seen = new Set<number>();
  const found: { tree: Tree; lot: number }[] = [];
  for (const f of geo.forests) {
    const b = boxOf(f), reach = f.circle ? 0 : halfOf(f);
    for (let i = Math.floor((b.x0 - reach) / TREE_APART); i * TREE_APART <= b.x1 + reach; i++) {
      for (let j = Math.floor((b.z0 - reach) / TREE_APART); j * TREE_APART <= b.z1 + reach; j++) {
        const key = i * 65536 + j;
        if (seen.has(key)) continue;
        const x = (i + 0.7 * (hash(2 * key + 1) - 0.5)) * TREE_APART, z = (j + 0.7 * (hash(2 * key + 2) - 0.5)) * TREE_APART;
        if (!inForest(f, x, z)) continue;
        seen.add(key);
        const here = survey(geo, x, z);
        if (here.surface !== 'forest' || opts.clear?.some((p) => Math.hypot(p.x - x, p.z - z) < TREE_CLEAR)) continue;
        found.push({ tree: { x, y: here.height + CANOPY * 1.2, z, size: 0.75 + 0.5 * hash(key + 7) }, lot: hash(key + 13) });
      }
    }
  }
  if (found.length <= opts.max) return found.map((f) => f.tree);
  return found.sort((a, b) => a.lot - b.lot).slice(0, opts.max).map((f) => f.tree);
}
