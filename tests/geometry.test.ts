import { describe, expect, it } from 'vitest';
import { distanceToLine, distanceToPolygon, distanceToSegment, insidePolygon, lineLength } from '../src/data/geometry.ts';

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

  it('measures a course end to end along its bends, not as the crow flies', () => {
    expect(lineLength([[0, 0], [3, 4], [3, 10]])).toBeCloseTo(11);
    expect(lineLength([[0, 0]])).toBe(0);
  });

  it('insidePolygon: inside, outside, on an edge', () => {
    const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    expect(insidePolygon(5, 5, square)).toBe(true);
    expect(insidePolygon(15, 5, square)).toBe(false);
    expect(insidePolygon(-0.1, 5, square)).toBe(false);
    // On an edge or a corner either answer is allowed, but it is one answer, and the outline is at distance 0.
    expect(distanceToPolygon(10, 5, square)).toBe(0);
    expect(typeof insidePolygon(10, 5, square)).toBe('boolean');
    expect(typeof insidePolygon(0, 0, square)).toBe('boolean');
    const notch: [number, number][] = [[0, 0], [10, 0], [10, 10], [5, 4], [0, 10]];
    expect(insidePolygon(5, 8, notch)).toBe(false);     // in the notch of a concave ring
    expect(insidePolygon(2, 2, notch)).toBe(true);
  });
});
