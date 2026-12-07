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

/**
 * Whether (px, pz) is inside a closed polygon (the last point joins the first). A point on an
 * edge or a corner counts as inside, so a place drawn on a coast is not drawn in the sea by a
 * rounding error. Used by the build's checks, `npm run map` and the terrain, so they agree.
 */
export function insidePolygon(px: number, pz: number, poly: readonly LinePoint[]): boolean {
  const n = poly.length;
  if (n < 3) return false;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (distanceToSegment(px, pz, poly[j], poly[i]) < 1e-9) return true;
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance from (px, pz) to a polygon's outline, from either side. */
export function distanceToRing(px: number, pz: number, poly: readonly LinePoint[]): number {
  return distanceToLine(px, pz, [...poly, poly[0]]);
}
