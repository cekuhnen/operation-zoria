import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { CHAINS, PLACES, isLand, project, unproject } from '../src/screens/europe';
import { frame } from '../src/render/table';

describe('The operations room', () => {
  it('finds the place for every point of the map of Europe', () => {
    for (const { at } of PLACES) { const [lon, lat] = unproject(...project(at)); expect(lon).toBeCloseTo(at[0], 4); expect(lat).toBeCloseTo(at[1], 4); }
  });
  it('puts mountains on land', () => {
    const on = CHAINS.flatMap(c => c.line).filter(p => project(p).every(q => q > 0.02 && q < 0.98));
    expect(on.filter(p => isLand(p)).length / on.length).toBeGreaterThan(0.9);
  });
  it('fits the table into the part of the picture that the paper leaves free', () => {
    const points = [-2, 2].flatMap(x => [-1, 1].map(y => new Vector3(x, y, 0)));
    const free = { left: 0.1, right: 0.55, top: 0.1, bottom: 0.9 }, f = frame(new Vector3(0, 0, 9), new Vector3(), points, free, 1, 1);
    // The middle of the picture, scaled and moved, is the middle of the free part.
    expect(0.5 * f.k - f.x).toBeCloseTo(0.325, 4); expect(0.5 * f.k - f.y).toBeCloseTo(0.5, 4);
  });
});
