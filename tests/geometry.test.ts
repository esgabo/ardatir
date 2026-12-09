import { describe, expect, it } from 'vitest';
import { nearestOnLine, nearestOnSegment, distanceToLine, distanceToPolygon, distanceToSegment, insidePolygon, lineLength } from '../src/data/geometry.ts';

describe('map geometry', () => {
  it('measures to the nearest point of a segment, and to its ends past them', () => {
    expect(distanceToSegment(5, 3, [0, 0], [10, 0])).toBeCloseTo(3);   // beside the middle
    expect(distanceToSegment(-4, 3, [0, 0], [10, 0])).toBeCloseTo(5);  // past the start: to the end point
    expect(distanceToSegment(13, 4, [0, 0], [10, 0])).toBeCloseTo(5);  // past the finish
  });

  it('treats a segment of no length as a point', () => {
    expect(distanceToSegment(3, 4, [0, 0], [0, 0])).toBeCloseTo(5);
  });

  it('takes the nearest of a polyline\'s segments, so a river that bends is measured where it is closest', () => {
    const anduin: [number, number][] = [[0, 0], [0, 10], [10, 10]];
    expect(distanceToLine(5, 12, anduin)).toBeCloseTo(2);   // nearest to the second reach
    expect(distanceToLine(-2, 5, anduin)).toBeCloseTo(2);   // nearest to the first
    expect(distanceToLine(0, 10, anduin)).toBeCloseTo(0);   // on the bend
  });

  it('gives the point itself, not only the distance: the nearest of a segment and of a bending course', () => {
    expect(nearestOnSegment(5, 3, [0, 0], [10, 0])).toEqual([5, 0]);
    expect(nearestOnSegment(-4, 3, [0, 0], [10, 0])).toEqual([0, 0]);   // past the start: the end point
    const anduin: [number, number][] = [[0, 0], [0, 10], [10, 10]];
    expect(nearestOnLine(5, 12, anduin)).toEqual([5, 10]);
    expect(nearestOnLine(-2, 5, anduin)).toEqual([0, 5]);
    expect(nearestOnLine(3, 4, [[7, 7]])).toEqual([7, 7]);
  });

  it('measures a course end to end along its bends, not as the crow flies', () => {
    expect(lineLength([[0, 0], [3, 4], [3, 10]])).toBeCloseTo(11);
    expect(lineLength([[0, 0]])).toBe(0);
  });

  it('says whether a point is inside a polygon, and how far it is from the outline, closing edge included', () => {
    const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    expect(insidePolygon(5, 5, square)).toBe(true);
    expect(insidePolygon(15, 5, square)).toBe(false);
    expect(insidePolygon(-1, 5, square)).toBe(false);
    expect(distanceToPolygon(5, 4, square)).toBeCloseTo(4);   // to the nearest side
    expect(distanceToPolygon(0.5, 5, square)).toBeCloseTo(0.5); // the closing edge, from the last point back to the first
    expect(distanceToPolygon(13, 14, square)).toBeCloseTo(5);   // outside: to the corner
  });

  // #133: a point on the outline has one answer, and between two polygons that share an edge it belongs to
  // exactly one: no ground is claimed by two seas, and none falls between them.
  it('insidePolygon on an edge: the west and north edges are in, the east and south out, so a shared edge is one side\'s', () => {
    const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    expect([insidePolygon(0, 5, square), insidePolygon(5, 0, square)]).toEqual([true, true]);
    expect([insidePolygon(10, 5, square), insidePolygon(5, 10, square)]).toEqual([false, false]);
    const east: [number, number][] = [[10, 0], [20, 0], [20, 10], [10, 10]];
    const south: [number, number][] = [[0, 10], [10, 10], [10, 20], [0, 20]];
    expect([square, east].filter((p) => insidePolygon(10, 5, p))).toEqual([east]);
    expect([square, south].filter((p) => insidePolygon(5, 10, p))).toEqual([south]);
  });

  it('reads a concave outline right: a bay is outside the land it cuts into', () => {
    const c: [number, number][] = [[0, 0], [10, 0], [10, 10], [6, 10], [6, 4], [4, 4], [4, 10], [0, 10]]; // a U
    expect(insidePolygon(5, 7, c)).toBe(false);
    expect(insidePolygon(2, 7, c)).toBe(true);
    expect(insidePolygon(5, 2, c)).toBe(true);
  });
});
