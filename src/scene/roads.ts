// How a road lies on the map's ground (docs/DESIGN.md §2, World; #138): a leg's path, sampled and
// laid as a ribbon of triangles that follows the land, swung to one side where it shares its ground
// with another road and brought back to its stops at both ends. Pure, so the stage that draws it
// (worldStage.ts) is only a mesh; units are the map's.

import type { LinePoint } from '../data/geometry';

/** A point along a path: where it is and how far along the whole of it (0 → 1). */
export interface Sample { x: number; z: number; s: number }

/** A path sampled every `step` units or less, ending on its ends and keeping every bend. */
export function samplePath(path: readonly LinePoint[], step: number): Sample[] {
  const lens = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  const out: Sample[] = [{ x: path[0][0], z: path[0][1], s: 0 }];
  let done = 0;
  lens.forEach((len, i) => {
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 1; k <= n; k++) {
      const f = k / n;
      out.push({ x: path[i][0] + (path[i + 1][0] - path[i][0]) * f, z: path[i][1] + (path[i + 1][1] - path[i][1]) * f, s: (done + len * f) / total });
    }
    done += len;
  });
  out[out.length - 1].s = 1;
  return out;
}

/**
 * A course of a few points turned into one that bends gently, `per` steps to each leg, and still
 * runs through every one of them (a Catmull-Rom curve): a river is drawn from a handful of places
 * and should not turn in corners, nor leave the places that stand on it.
 */
export function smoothPath(path: readonly LinePoint[], per: number): [number, number][] {
  if (path.length < 3) return path.map((p) => [p[0], p[1]]);
  const at = (i: number) => path[Math.max(0, Math.min(path.length - 1, i))];
  const out: [number, number][] = [[path[0][0], path[0][1]]];
  for (let i = 0; i + 1 < path.length; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let k = 1; k <= per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const q = (a: 0 | 1) => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3);
      out.push(k === per ? [p2[0], p2[1]] : [q(0), q(1)]);
    }
  }
  return out;
}

/**
 * How far to the side a strand lies at a point `s` of the way along its leg: all of `offset` from a
 * quarter of the way, and none at the stops, so roads that share a leg part between two pins and
 * meet again at each (and a stop's pin is never off the road).
 */
export function offsetAt(offset: number, s: number): number {
  return offset * Math.min(1, 4 * Math.min(s, 1 - s));
}

export interface StripOptions {
  /** The ribbon's width, edge to edge. */
  width: number;
  /** To the left of the way the path runs (north, walking east) when positive; its largest, mid-leg. */
  offset: number;
  /** The most a sample may be from the last. */
  step: number;
  heightAt: (x: number, z: number) => number;
  /** How far above the ground it lies, so no facet of the land covers it. */
  lift?: number;
  /** Only the first part of the path, 0 → 1 of its length (an arc's road as it is being painted); the whole of it when absent. */
  until?: number;
}

/** The samples up to `until` of the way, the last of them put exactly there. */
function painted(pts: Sample[], until = 1): Sample[] {
  if (until >= 1) return pts;
  if (until <= 0) return [];
  const kept = pts.filter((p) => p.s < until);
  const next = pts[kept.length];
  const prev = kept[kept.length - 1];
  if (!prev || !next) return kept;
  const f = (until - prev.s) / (next.s - prev.s);
  return [...kept, { x: prev.x + (next.x - prev.x) * f, z: prev.z + (next.z - prev.z) * f, s: until }];
}

/** The triangles of a ribbon along a path, as a flat list of positions (x, y, z per vertex, three to a face). */
export function roadStrip(path: readonly LinePoint[], o: StripOptions): number[] {
  const pts = painted(samplePath(path, o.step), o.until);
  if (pts.length < 2) return [];
  const lift = o.lift ?? 0.15;
  const dir = (i: number): [number, number] => {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, pts.length - 1)];
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
    return [dx / len, dz / len];
  };
  // Left and right of the line at each sample: the left of a way east is north, which is −z.
  const edge = pts.map((p, i) => {
    const [tx, tz] = dir(i);
    const nx = tz, nz = -tx;
    const mid = offsetAt(o.offset, p.s);
    const at = (side: number): [number, number, number] => {
      const x = p.x + nx * (mid + side * o.width / 2), z = p.z + nz * (mid + side * o.width / 2);
      return [x, Math.max(0, o.heightAt(x, z)) + lift, z];
    };
    return { l: at(1), r: at(-1) };
  });
  const out: number[] = [];
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i - 1], b = edge[i];
    out.push(...a.l, ...a.r, ...b.r, ...a.l, ...b.r, ...b.l);
  }
  return out;
}
