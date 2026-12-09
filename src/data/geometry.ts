// Map geometry: how far a point is from a place that runs along a line (docs/MAP.md).
//
// A place is a point, a point with a radius, or a band along a line: a river, a mountain wall, a
// long forest. Everything that asks how far something is from a place asks it here, so the build's
// checks, `npm run map` and the world view that will draw these agree, exactly as date math lives
// in calendar.ts and nowhere else. Pure, and in map units throughout (one unit ten miles).

export type LinePoint = [x: number, z: number];

/** Distance from (px, pz) to the segment a–b. */
export function distanceToSegment(px: number, pz: number, a: LinePoint, b: LinePoint): number {
  const [ax, az] = a, [bx, bz] = b;
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  // A segment of no length is a point.
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/** The point of the segment a–b nearest to (px, pz). */
export function nearestOnSegment(px: number, pz: number, a: LinePoint, b: LinePoint): LinePoint {
  const [ax, az] = a, [bx, bz] = b;
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return [ax + t * dx, az + t * dz];
}

/** The point of a polyline nearest to (px, pz): where a road meets a long place's course. */
export function nearestOnLine(px: number, pz: number, line: readonly LinePoint[]): LinePoint {
  if (line.length === 1) return [line[0][0], line[0][1]];
  let best: LinePoint = line[0], bestD = Infinity;
  for (let i = 1; i < line.length; i++) {
    const q = nearestOnSegment(px, pz, line[i - 1], line[i]);
    const d = Math.hypot(px - q[0], pz - q[1]);
    if (d < bestD) { bestD = d; best = q; }
  }
  return best;
}

/** Distance from (px, pz) to the nearest point of a polyline. */
export function distanceToLine(px: number, pz: number, line: readonly LinePoint[]): number {
  if (line.length === 1) return Math.hypot(px - line[0][0], pz - line[0][1]);
  let best = Infinity;
  for (let i = 1; i < line.length; i++) best = Math.min(best, distanceToSegment(px, pz, line[i - 1], line[i]));
  return best;
}

/** A polyline's length, end to end along its course. */
export function lineLength(line: readonly LinePoint[]): number {
  let s = 0;
  for (let i = 1; i < line.length; i++) s += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  return s;
}

/** Distance from (px, pz) to the outline of a polygon, closing edge included. */
export function distanceToPolygon(px: number, pz: number, poly: readonly LinePoint[]): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) best = Math.min(best, distanceToSegment(px, pz, poly[i], poly[(i + 1) % poly.length]));
  return best;
}

/**
 * Whether (px, pz) lies inside a polygon (even-odd rule). A point exactly on a straight west or north edge is in and
 * one on an east or south edge is out, so of two polygons sharing an edge exactly one holds each point of it.
 */
export function insidePolygon(px: number, pz: number, poly: readonly LinePoint[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
