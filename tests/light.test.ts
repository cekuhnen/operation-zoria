import { beforeAll, describe, expect, it } from 'vitest';
import { fairShare, layOut, shadowMap } from '../src/render/clouds';
import { SPAN, hillShadow } from '../src/render/light';
import { LOOKS } from '../src/render/sky';
import { heightSample } from '../src/sim/terrain';
import { useRegion } from './heights';

describe('shadows of mountains', () => {
  // One wall 1000 m high in the middle of a flat plain, on a small grid of 101 points.
  const side = 101, cell = 156.25, wall = (x: number) => Math.abs(x) < 80 ? 1000 : 0, at = (t: Float32Array, i: number, j = 50) => t[j * side + i + 50];
  it('fall on the side away from the sun, as far as its height says', () => {
    const t = hillShadow({ x: -0.8, y: 0.4, z: 0 }, wall, side);
    expect(at(t, -3)).toBeLessThanOrEqual(0);
    // The sun stands 1 up for 2 across, so 1000 m of wall shade 2000 m of ground.
    expect(at(t, 6)).toBeCloseTo(1000 - 6 * cell / 2, 0);
    expect(at(t, 12)).toBeGreaterThan(0);
    expect(at(t, 14)).toBeLessThan(0);
  });
  it('turn with the sun', () => {
    const t = hillShadow({ x: 0.8, y: 0.4, z: 0 }, wall, side), n = hillShadow({ x: 0.1, y: 0.4, z: -0.8 }, (_, z) => wall(z), side);
    expect(at(t, -6)).toBeGreaterThan(400); expect(at(t, 6)).toBeLessThanOrEqual(0);
    expect(n[(50 + 6) * side + 50]).toBeGreaterThan(400); expect(n[(50 - 6) * side + 50]).toBeLessThanOrEqual(0);
  });
  it('are quick to work out, and leave flat Gotland alone but not the Lofoten fjords', () => {
    const share = (id: 'gotland' | 'lofoten') => {
      useRegion(id);
      const t0 = performance.now(), t = hillShadow(LOOKS.evening.light); console.log(id, 'mountain shadows in', Math.round(performance.now() - t0), 'ms');
      let dark = 0, land = 0;
      for (let j = 0; j < 1281; j += 5) for (let i = 0; i < 1281; i += 5) { const y = heightSample((i - 640) * 156.25, (j - 640) * 156.25); if (y > 1) { land++; if (t[j * 1281 + i] - 30 > y) dark++; } }
      return dark / land;
    };
    expect(share('gotland')).toBeLessThan(0.01);
    expect(share('lofoten')).toBeGreaterThan(0.03);
  });
});

describe('fair-weather clouds', () => {
  let clouds: ReturnType<typeof layOut>;
  beforeAll(() => { clouds = layOut(0.3); });
  it('leave most of the sky clear, and are the same every time', () => {
    expect(fairShare(clouds)).toBeGreaterThan(0.03); expect(fairShare(clouds)).toBeLessThan(0.2);
    expect(layOut(0.3)).toEqual(clouds);
  });
  it('fit into the list that is sent to the graphics card', () => { expect(clouds.reduce((n, c) => n + c.puffs.length, 0)).toBeLessThan(24000); });
  it('throw their shadows where they are', () => {
    const side = 512, m = shadowMap(clouds, side), at = (x: number, z: number) => m[(Math.round(z / SPAN * side - 0.5) + side) % side * side + (Math.round(x / SPAN * side - 0.5) + side) % side];
    for (const c of clouds) expect(at(c.x, c.z)).toBeGreaterThan(80);
    let clear = 0; for (const v of m) if (!v) clear++;
    expect(clear / m.length).toBeGreaterThan(0.7);
  });
});
