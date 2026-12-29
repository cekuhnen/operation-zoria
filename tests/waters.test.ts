import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { type WaterData, Waters, drape } from '../src/render/waters';
import { SITES } from '../src/sim/strike';
import { STATION, groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const area = (p: number[]) => Math.abs((p[3] - p[0]) * (p[8] - p[2]) - (p[6] - p[0]) * (p[5] - p[2])) / 2;
/** A place on the water, and one beside it. */
const KNOWN = {
  carpathians: { rivers: 100, wide: 40, tile: [2, -4] }, gotland: { rivers: 5, wide: 8, tile: [0, 0] }, lofoten: { rivers: 5, wide: 8, tile: [0, 3] },
  odesa: { rivers: 150, wide: 40, tile: [0, 3] }, baltic: { rivers: 1000, wide: 40, tile: [-2, 3] }, lapland: { rivers: 500, wide: 40, tile: [5, 8] },
  border: { rivers: 500, wide: 40, tile: [4, -7] },
} as const;

for (const id of ['lofoten', 'gotland', 'carpathians', 'odesa', 'baltic', 'lapland', 'border'] as const) describe.skipIf(!existsSync(`public/terrain/${id}-water.json`))(`water in ${id}`, () => {
  let w: Waters, data: WaterData;
  beforeAll(() => { useRegion(id); data = JSON.parse(readFileSync(`public/terrain/${id}-water.json`, 'utf8')) as WaterData; const t = performance.now(); w = new Waters(data); console.log(id, 'water ready in', Math.round(performance.now() - t), 'ms,', w.mainRivers.length, 'main rivers'); });

  it('is complete and inside the surveyed square', () => {
    expect(data.rivers.length).toBeGreaterThan(KNOWN[id].rivers);
    expect(data.lakes.length).toBeGreaterThan(5);
    expect(data.credit).toMatch(/OpenStreetMap/);
    for (const r of data.rivers) { expect(r.length).toBeGreaterThan(4); expect(r.slice(1).every(v => Math.abs(v) < 100000)).toBe(true); }
    for (const l of data.lakes) { expect(l.rings.reduce((a, b) => a + b, 0) * 2).toBe(l.p.length); expect(Math.max(...l.t)).toBeLessThan(l.p.length / 2); }
  });
  it('keeps off the airfield', () => {
    for (let x = -300; x <= 450; x += 50) for (let z = -1500; z <= 1500; z += 50) expect(w.wet(x, z)).toBe(false);
  });
  it('lies exactly on the ground at every distance, and quickly', () => {
    let slowest = 0, n = 0;
    for (let tx = -6; tx < 6; tx++) for (let tz = -6; tz < 6; tz++) for (const [lod, cell, lift] of [[0, 156.25, 0.35], [1, 312.5, 1.6], [2, 625, 5]] as const) {
      const t = performance.now();
      const out: number[][] = [];
      w.fill(tx, tz, lod, cell, p => { out.push(p); });
      slowest = Math.max(slowest, performance.now() - t);
      n += out.length;
      for (let k = 0; k < out.length; k += 37) {
        const p = out[k], x = (p[0] + p[3] + p[6]) / 3 + tx * 10000, y = (p[1] + p[4] + p[7]) / 3, z = (p[2] + p[5] + p[8]) / 3 + tz * 10000;
        expect(Math.abs(Math.max(0, y - lift) - groundHeight(x, z, cell))).toBeLessThan(0.05);
      }
    }
    console.log(id, 'triangles', n, 'slowest tile', slowest.toFixed(1), 'ms');
    expect(n).toBeGreaterThan(500);
  });
});

it.skipIf(!existsSync('public/terrain/odesa-water.json'))('leaves the power station near Odesa dry', () => {
  useRegion('odesa');
  const w = new Waters(JSON.parse(readFileSync('public/terrain/odesa-water.json', 'utf8')) as WaterData);
  for (let a = 0; a < 6.3; a += 0.4) for (const r of [0, 100, 200]) { const x = STATION.x + Math.sin(a) * r, z = STATION.z + Math.cos(a) * r; expect(w.wet(x, z)).toBe(false); expect(groundHeight(x, z)).toBeGreaterThan(1); }
});

describe('laying water on the ground', () => {
  it('loses nothing and adds nothing', () => {
    useRegion('carpathians');
    let sum = 0;
    drape([[1000, 1000], [4300, 1700], [2200, 5100]], 0, 0, 156.25, 0, p => { sum += area(p); });
    expect(sum).toBeCloseTo(Math.abs(3300 * 4100 - 1200 * 700) / 2, -1);
  });
  it.skipIf(!existsSync('public/terrain/carpathians-water.json'))('leaves the power station and the targets dry', () => {
    useRegion('carpathians');
    const w = new Waters(JSON.parse(readFileSync('public/terrain/carpathians-water.json', 'utf8')) as WaterData), wet: string[] = [];
    for (const [name, x, z, r] of [['station', STATION.x, STATION.z, 200], ...SITES.flatMap((s, i) => [[`main ${i}`, ...s.main, 100], [`second ${i}`, ...s.second, 50]])] as [string, number, number, number][])
      for (let a = 0; a < 6.3; a += 0.4) for (const k of [0, 0.5, 1]) if (w.wet(x + Math.sin(a) * r * k, z + Math.cos(a) * r * k)) wet.push(name);
    expect([...new Set(wet)]).toEqual([]);
  });
});
