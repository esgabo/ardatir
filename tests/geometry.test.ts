import { describe, expect, it } from 'vitest';
import { distanceToLine, distanceToSegment, lineLength } from '../src/data/geometry.ts';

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
});
