import { describe, it, expect } from 'vitest';
import { soil } from '../src/web/three/dirt';

// one point each: knee front, chest front, back of the seat, face, hair
const position = [0.1, 0.5, 0.08, 0, 1.3, 0.12, 0.1, 0.9, -0.1, 0, 1.65, 0.1, 0, 1.4, 0];
const region = [0, 1, 2, 0, 5];

describe('dirt', () => {
  it('lands where the body touched and leaves the head clean', () => {
    const fall = new Float32Array(5), slide = new Float32Array(5);
    soil(fall, position, region, 'fall', 1);
    soil(slide, position, region, 'slide', 1);
    expect(fall[1]).toBeGreaterThan(slide[1]!);
    expect(slide[2]).toBeGreaterThan(fall[2]!);
    expect([fall[3], fall[4], slide[3], slide[4]]).toEqual([0, 0, 0, 0]);
  });
  it('builds up with each fall and stops at full', () => {
    const d = new Float32Array(5);
    soil(d, position, region, 'fall', 1);
    const once = d[0]!;
    for (let i = 0; i < 20; i++) soil(d, position, region, 'fall', 1);
    expect(once).toBeLessThan(1);
    expect(d[0]).toBe(1);
  });
});
