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
const SHALLOWS = 2.5;       // the water eases from its shallow colour to its deep one over this distance from a coast
const TONE = 0.03;          // how far a face's own tone strays from its surface's colour
const JITTER = 0.22;        // how far a corner of the grid strays from square, in cells: irregular facets, as the dioramas' are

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
  const named = geo.grounds?.find((f) => f.points && !beyond(f, x, z, 0) && insidePolygon(x, z, f.points));
  if (named) return named.kind!;
  if (geo.forests.some((f) => inForest(f, x, z))) return 'forest';
  return 'land';
}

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

/** A number from 0 to 1 that looks random and is the same every time for the same seed. */
const hash = (seed: number): number => {
  let x = Math.imul(seed ^ 0x2c1b3c6d, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 0xffffffff;
};

/** The nearest point of any coast within `reach` of (x, z), if there is one. */
function shorePoint(geo: MapGeography, x: number, z: number, reach: number): [number, number] | undefined {
  let best = reach, found: [number, number] | undefined;
  for (const list of [geo.seas, geo.lakes]) {
    for (const f of list) {
      if (!f.points || beyond(f, x, z, best)) continue;
      for (let i = 0; i < f.points.length; i++) {
        if (f.open?.includes(i)) continue;
        const a = f.points[i], b = f.points[(i + 1) % f.points.length];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
        const px = a[0] + dx * u, pz = a[1] + dz * u, d = Math.hypot(x - px, z - pz);
        if (d <= best) { best = d; found = [px, pz]; }
      }
    }
  }
  return found;
}

type Rgb = [number, number, number];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** What a face of the top is painted, from what the ground is at its middle, how high and how steep it lies. */
function painter(geo: MapGeography, p: MapPalette) {
  const known = new Map<string, Rgb>();
  const c = (hex: string): Rgb => {
    let v = known.get(hex);
    if (!v) { v = albedoFor(hex, p); known.set(hex, v); }
    return v;
  };
  return {
    c,
    face(x: number, z: number, h: number, flat: number, roll: number, ashore?: Surface): Rgb {
      const here = surfaceAt(geo, x, z);
      const surface = ashore && (here === 'sea' || here === 'lake') ? ashore : here;
      switch (surface) {
        case 'sea': {
          const at = clampTo(geo, x, z);
          return mix(c(p.seaShallow), c(p.seaDeep), smooth(shoreDistance(geo, at.x, at.z, SHALLOWS) / SHALLOWS));
        }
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
export function buildTerrain(geo: MapGeography, opts: { cell: number; maxTriangles?: number; palette?: MapPalette }): Terrain {
  const { x0, x1, z0, z1 } = boundsOf(geo);
  const cell = Math.max(opts.cell, cellFor(geo, opts.maxTriangles ?? MAX_TRIANGLES));
  const nx = Math.max(1, Math.ceil((x1 - x0) / cell)), nz = Math.max(1, Math.ceil((z1 - z0) / cell));
  const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
  const xs = (i: number) => x0 + i * dx, zs = (j: number) => z0 + j * dz;
  const paint = painter(geo, opts.palette ?? PALETTES[MAP_PALETTE]);
  // The grid's corners, each a little off square (the same way every time). One within reach of a coast is
  // then moved onto it, so the faces meet along the outline and a shore is drawn as the geography has it, not
  // as a flight of steps. The slab's rim stays square.
  const reach = 0.45 * Math.min(dx, dz);
  const corner: { p: number[]; dry: Surface | undefined }[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const inner = i > 0 && i < nx && j > 0 && j < nz;
    const x = xs(i) + (inner ? JITTER * dx * (2 * hash(3 * corner.length + 1) - 1) : 0);
    const z = zs(j) + (inner ? JITTER * dz * (2 * hash(3 * corner.length + 2) - 1) : 0);
    const shore = inner ? shorePoint(geo, x, z, reach) : undefined;
    if (shore) { corner.push({ p: [shore[0], 0, shore[1]], dry: undefined }); continue; }
    const surface = surfaceAt(geo, x, z);
    // A wood's corners stand up off its floor, unevenly: the canopy. Only the drawing does; `heightAt`, where
    // places and roads stand, is the ground itself.
    const y = heightAt(geo, x, z) + (surface === 'forest' ? CANOPY * (1 + hash(corner.length)) : 0);
    corner.push({ p: [x, y, z], dry: surface === 'sea' || surface === 'lake' ? undefined : surface });
  }
  const at = (i: number, j: number) => corner[j * (nx + 1) + i];
  const H = (i: number, j: number) => at(i, j).p[1];

  const topFaces = nx * nz * 2, sideFaces = (nx + nz) * 2 * 2;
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
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const p00 = at(i, j), p10 = at(i + 1, j), p01 = at(i, j + 1), p11 = at(i + 1, j + 1);
    for (const tri of [[p00, p01, p10], [p10, p01, p11]]) {
      const [a, b, c] = tri.map((v) => v.p);
      const cx = (a[0] + b[0] + c[0]) / 3, cz = (a[2] + b[2] + c[2]) / 3;
      // A face with a corner well ashore is ground, whatever its middle says: water never climbs the beach.
      face(a, b, c, paint.face(cx, cz, (a[1] + b[1] + c[1]) / 3, level(a, b, c), hash(n + 7919), tri.find((v) => v.dry)?.dry));
    }
  }
  // The four cut sides: each edge cell's top edge, dropped to the floor.
  const earth = paint.c((opts.palette ?? PALETTES[MAP_PALETTE]).earth);
  const wall = (a: number[], b: number[]) => {
    face(a, [a[0], FLOOR, a[2]], b, earth);
    face(b, [a[0], FLOOR, a[2]], [b[0], FLOOR, b[2]], earth);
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
