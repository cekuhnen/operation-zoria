import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CALM, calmMap, SHORE, shoreMap } from '../src/render/shore';
import { REGIONS, groundHeight, setRegion } from '../src/sim/terrain';

const at = (m: Uint16Array, i: number, j: number) => m[j * SHORE.side + i] / 10 - SHORE.inland;

it('measures metres to a straight coast, out at sea and on land', () => {
  // Land in the west; it dips under the water at x = 1000.
  const m = shoreMap(x => Math.max(-4, (1000 - x) * 0.02)), row = SHORE.half + 40;
  for (const i of [SHORE.half + 12, SHORE.half + 13, SHORE.half + 14, SHORE.half + 20, SHORE.half + 24]) expect(Math.abs(at(m, i, row) - ((i - SHORE.half) * SHORE.cell - 1000))).toBeLessThan(0.2);
  expect(at(m, SHORE.half + 60, row)).toBe(SHORE.reach);
  expect(at(m, SHORE.half - 1 + 12, row)).toBeLessThan(0);
});

it('has no coast where a lagoon is drawn on the edge of the land', () => {
  const m = shoreMap(x => Math.max(-4, (1000 - x) * 0.02), (_, z) => z > 0);
  expect(at(m, SHORE.half + 14, SHORE.half + 60)).toBe(SHORE.reach);
  expect(at(m, SHORE.half + 14, SHORE.half - 60)).toBeLessThan(100);
});

it('agrees with the drawn land of a real coast about what is sea', () => {
  const b = readFileSync('public/terrain/lofoten.bin');
  setRegion(REGIONS.lofoten, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  const m = shoreMap(); let wrong = 0, coast = 0;
  for (let j = 100; j < SHORE.side - 100; j += 7) for (let i = 100; i < SHORE.side - 100; i += 7) {
    const d = at(m, i, j), dry = groundHeight((i - SHORE.half) * SHORE.cell, (j - SHORE.half) * SHORE.cell) > 0;
    if (Math.abs(d) < 100) coast++;
    if (Math.abs(d) > 0.1 && Math.abs(d) < SHORE.inland && dry !== d < 0) wrong++;
  }
  expect(coast).toBeGreaterThan(1000); expect(wrong).toBe(0);
});

describe('sheltered water', () => {
  /** Land everywhere except the open sea in the west and a round lagoon in the east. */
  const height = (x: number, z: number) => x < -20000 || Math.hypot(x - 20000, z) < 6000 ? -4 : 20;
  const at = (m: Uint8Array, x: number, z: number) => m[(Math.round(z / CALM.cell) + CALM.half) * CALM.side + Math.round(x / CALM.cell) + CALM.half];
  const square = (x: number, z: number, r: number) => ({ p: [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r], t: [0, 1, 2, 0, 2, 3] });
  it('is calm in a lagoon up to its shore, and nowhere on the open sea', () => {
    const m = calmMap([square(20000, 0, 3000), square(-24000, 0, 2000)], height);
    expect(at(m, 20000, 0)).toBe(255);
    expect(at(m, 24500, 0)).toBeGreaterThan(200);
    expect(at(m, -24000, 0)).toBeLessThan(60);
    expect(at(m, -60000, 0)).toBe(0);
  });
  it('does not calm a bay because of a pond', () => { expect(Math.max(...calmMap([square(20000, 0, 400)], height))).toBe(0); });
});
