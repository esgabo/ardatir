// The land under the world view, made from a map's geography (docs/MAP.md, docs/DESIGN.md §4.10).
//
// Pure: a height, a surface and a mesh are functions of the geography and nothing else, as the
// cosmos's slab is, so a test can stand a place on it and two builds give the same bytes. The
// outline it reads is coarse on purpose (seas, lakes, ranges, rivers, forests); this file adds
// only a gentle undulation, deterministic in (x, z), so flat faces catch the light differently.
// Units are the map's (ten miles); heights are in the same units, sea below 0.
import { distanceToLine, distanceToSegment, insidePolygon, type LinePoint } from '../data/geometry.ts';
import type { MapFeature, MapGeography } from '../data/types.ts';

export type Surface = 'sea' | 'lake' | 'land' | 'forest' | 'mountain' | 'snow';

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

const water = (geo: MapGeography, x: number, z: number): { kind: 'sea' | 'lake'; depth: number } | undefined => {
  for (const [list, kind] of [[geo.seas, 'sea'], [geo.lakes, 'lake']] as const) {
    for (const f of list) {
      if (f.points && !beyond(f, x, z, 0) && insidePolygon(x, z, f.points)) {
        const d = coastDistance(f, x, z);
        return { kind, depth: -(0.05 + (kind === 'sea' ? 0.1 : 0.04) * Math.min(d, 4)) };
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

const inForest = (f: MapFeature, x: number, z: number): boolean => {
  if (f.circle) return distanceToLine(x, z, [[f.circle.x, f.circle.z]]) <= f.circle.radius;
  return !!f.points && distanceToLine(x, z, f.points as LinePoint[]) <= (f.width ?? 2) / 2;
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

/** The height of the ground at (x, z): the sea and lakes below 0, everything else at or above it. */
export function heightAt(geo: MapGeography, x0: number, z0: number): number {
  const { x, z } = clampTo(geo, x0, z0);
  const w = water(geo, x, z);
  if (w) return w.depth;
  const ground = LAND + undulation(x, z) + rangeAt(geo, x, z).rise - riverDip(geo, x, z);
  return Math.max(0, ground * smooth(shoreDistance(geo, x, z, SHORE) / SHORE));
}

/** What the ground at (x, z) is, for its colour and for what stands on it. */
export function surfaceAt(geo: MapGeography, x0: number, z0: number): Surface {
  const { x, z } = clampTo(geo, x0, z0);
  const w = water(geo, x, z);
  if (w) return w.kind;
  const range = rangeAt(geo, x, z);
  // A range that meets the water is flattened to the shore (heightAt), so it is not mountain or snow there.
  const ground = LAND + range.rise;
  if (range.over <= FLANK && shoreDistance(geo, x, z, SHORE) >= SHORE) return range.snow && range.over === 0 && ground > SNOW_LINE ? 'snow' : 'mountain';
  if (geo.forests.some((f) => inForest(f, x, z))) return 'forest';
  return 'land';
}

// Muted placeholders: the palette is Gabriel's to pick (#143), so these are only legible.
const COLOUR: Record<Surface | 'earth', [number, number, number]> = {
  sea: [0.16, 0.3, 0.42],
  lake: [0.22, 0.38, 0.5],
  land: [0.45, 0.55, 0.3],
  forest: [0.2, 0.38, 0.22],
  mountain: [0.46, 0.4, 0.34],
  snow: [0.9, 0.92, 0.94],
  earth: [0.36, 0.26, 0.18],
};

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
  for (const f of [...geo.seas, ...geo.lakes, ...geo.ranges, ...geo.rivers, ...geo.forests]) {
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

/** The smallest cell (at least 1, in steps of 0.05) that keeps `buildTerrain` at or under `maxTriangles` for this geography's extent. */
export function cellFor(geo: MapGeography, maxTriangles: number): number {
  const { x0, x1, z0, z1 } = boundsOf(geo);
  for (let k = 0; ; k++) {
    const cell = 1 + k * CELL_STEP;
    const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell);
    // One cell is the smallest mesh there is (10 triangles): a budget below it cannot be met, so stop there.
    if (nx * nz * 2 + (nx + nz) * 4 <= maxTriangles || (nx === 1 && nz === 1)) return Math.round(cell * 100) / 100;
  }
}

/**
 * The terrain as flat faces on a slab: a top from a grid of `cell` units, and cut earth sides
 * dropping from its edge to the slab's floor, like the dioramas'. Identical for identical input.
 * A geography whose extent would give more than `maxTriangles` at that cell is built at the
 * finest cell that fits, so no map can blow the budget, whatever extent its coastline frames.
 */
export function buildTerrain(geo: MapGeography, opts: { cell: number; maxTriangles?: number }): Terrain {
  const { x0, x1, z0, z1 } = boundsOf(geo);
  const cell = Math.max(opts.cell, cellFor(geo, opts.maxTriangles ?? MAX_TRIANGLES));
  const nx = Math.max(1, Math.ceil((x1 - x0) / cell)), nz = Math.max(1, Math.ceil((z1 - z0) / cell));
  const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
  const xs = (i: number) => x0 + i * dx, zs = (j: number) => z0 + j * dz;
  const h: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) h.push(heightAt(geo, xs(i), zs(j)));
  const H = (i: number, j: number) => h[j * (nx + 1) + i];

  const topFaces = nx * nz * 2, sideFaces = (nx + nz) * 2 * 2;
  const positions = new Float32Array((topFaces + sideFaces) * 9);
  const colors = new Float32Array((topFaces + sideFaces) * 9);
  let n = 0;
  const face = (a: number[], b: number[], c: number[], col: [number, number, number]) => {
    // A little tone per face keeps big flat plains from reading as one flat colour.
    const tone = 1 + 0.06 * Math.sin((a[0] + b[0] + c[0]) * 12.9898 + (a[2] + b[2] + c[2]) * 78.233);
    for (const v of [a, b, c]) {
      positions.set(v, n * 3);
      colors.set([col[0] * tone, col[1] * tone, col[2] * tone], n * 3);
      n++;
    }
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const p00 = [xs(i), H(i, j), zs(j)], p10 = [xs(i + 1), H(i + 1, j), zs(j)];
    const p01 = [xs(i), H(i, j + 1), zs(j + 1)], p11 = [xs(i + 1), H(i + 1, j + 1), zs(j + 1)];
    for (const tri of [[p00, p01, p10], [p10, p01, p11]]) {
      const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cz = (tri[0][2] + tri[1][2] + tri[2][2]) / 3;
      face(tri[0], tri[1], tri[2], COLOUR[surfaceAt(geo, cx, cz)]);
    }
  }
  // The four cut sides: each edge cell's top edge, dropped to the floor.
  const wall = (a: number[], b: number[]) => {
    face(a, [a[0], FLOOR, a[2]], b, COLOUR.earth);
    face(b, [a[0], FLOOR, a[2]], [b[0], FLOOR, b[2]], COLOUR.earth);
  };
  for (let i = 0; i < nx; i++) {
    wall([xs(i + 1), H(i + 1, 0), z0], [xs(i), H(i, 0), z0]);
    wall([xs(i), H(i, nz), z1], [xs(i + 1), H(i + 1, nz), z1]);
  }
  for (let j = 0; j < nz; j++) {
    wall([x0, H(0, j), zs(j)], [x0, H(0, j + 1), zs(j + 1)]);
    wall([x1, H(nx, j + 1), zs(j + 1)], [x1, H(nx, j), zs(j)]);
  }
  return { positions, colors, triangles: n / 3 };
}
