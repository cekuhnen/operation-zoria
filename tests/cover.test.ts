import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Cover, FIELD, MEADOW, ROCK, WOOD, blend, palette, plant } from '../src/render/cover';
import { SITES } from '../src/sim/strike';
import { STATION, groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const N = 8000;
/** Least share of the land under forest and under fields, in percent. */
const KNOWN = { gotland: [35, 15], lofoten: [8, 1], carpathians: [30, 15], odesa: [2, 60], baltic: [45, 12], lapland: [45, 0], border: [15, 45] } as const;

for (const id of ['lofoten', 'gotland', 'carpathians', 'odesa', 'baltic', 'lapland', 'border'] as const) describe.skipIf(!existsSync(`public/terrain/${id}-cover.bin`))(`land cover in ${id}`, () => {
  let cover: Cover, file: Uint8Array<ArrayBuffer>;
  beforeAll(() => { useRegion(id); file = new Uint8Array(gunzipSync(readFileSync(`public/terrain/${id}-cover.bin`))); const t = performance.now(); cover = new Cover(file, null); console.log(id, 'cover ready in', Math.round(performance.now() - t), 'ms'); });
  afterAll(() => cover.dispose(new THREE.Group()));

  it('is complete, and forests and fields are where people live and farm', () => {
    expect(file.length).toBe(N * N * 2);
    const count = new Array<number>(8).fill(0); let land = 0, odd = 0;
    for (let j = 0; j < N; j += 7) for (let i = 0; i < N; i += 7) {
      const k = j * N + i;
      if (file[k] >> 5 > ROCK || file[N * N + k] > 15) odd++;
      if (groundHeight((i + 0.5) * 25 - 100000, (j + 0.5) * 25 - 100000) > 1) { land++; count[file[k] >> 5]++; }
    }
    console.log(id, 'share of land', count.map(n => Math.round(n / land * 100)).join(' '));
    expect(odd).toBe(0);
    expect(count[WOOD] / land * 100).toBeGreaterThan(KNOWN[id][0]);
    expect(count[FIELD] / land * 100).toBeGreaterThanOrEqual(KNOWN[id][1]);
  });
  it('keeps the airfield open', () => {
    for (let x = -400; x <= 400; x += 25) for (let z = -2250; z <= 2250; z += 25) expect(cover.kind(x, z)).toBe(MEADOW);
    for (const bx of [-1, 0]) for (const bz of [-3, -2, -1, 0, 1, 2]) for (const [x, , z] of plant(cover, null, bx, bz)) expect(Math.abs(x) > 400 || Math.abs(z) > 2280).toBe(true);
  });
  it('plants trees on the ground, nearly all of them in woods, quickly', () => {
    let slowest = 0, trees = 0, alone = 0;
    for (let bx = -24; bx < 24; bx += 4) for (let bz = -24; bz < 24; bz += 4) {
      const t = performance.now(), list = plant(cover, null, bx, bz);
      slowest = Math.max(slowest, performance.now() - t); trees += list.length;
      for (const [x, y, z] of list) { if (cover.kind(Math.floor(x / 25) * 25 + 12, Math.floor(z / 25) * 25 + 12) !== WOOD) alone++; expect(y).toBeCloseTo(groundHeight(x, z), 5); }
    }
    console.log(id, 'trees', trees, 'slowest block', slowest.toFixed(1), 'ms');
    expect(trees).toBeGreaterThan(2000);
    // The steppe has few woods, so the same few single trees in the fields are a larger share there.
    expect(alone / trees).toBeLessThan(id === 'odesa' ? 0.05 : 0.02);
  });
  it.runIf(id === 'carpathians')('leaves the power station and the launch sites free of trees', () => {
    const spots: [number, number, number][] = [[STATION.x, STATION.z, 440], ...SITES.flatMap(s => [[...s.main, 690], [...s.second, 310]] as [number, number, number][])];
    for (const [x, z, r] of spots) {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of plant(cover, null, Math.floor(x / 1000) + i, Math.floor(z / 1000) + j)) expect(Math.hypot(t[0] - x, t[2] - z)).toBeGreaterThan(r);
    }
// The briefing says "open fields", so real forest may only touch their edge.
    for (const [x, z] of SITES.flatMap(s => [s.main, s.second])) {
      let woods = 0, n = 0;
      for (let a = -600; a <= 600; a += 50) for (let b = -600; b <= 600; b += 50) if (Math.hypot(a, b) <= 600) { n++; woods += +(cover.kind(x + a, z + b) === WOOD); }
      expect(woods / n).toBeLessThan(0.2);
    }
  });
});

describe('land cover colours', () => {
  it('gives every kind a colour, and none where the map has no say', () => {
    for (const id of ['lofoten', 'gotland', 'carpathians', 'odesa', 'baltic', 'lapland', 'border'] as const) { const p = palette(id); expect(p[3]).toBe(0); for (let c = 1; c < 7; c++) expect(p[c * 128 + 3]).toBe(255); }
  });
  it('blends four squares into one point', () => {
    const colours = new Uint8Array(1024); colours.set([0, 0, 0, 0, 200, 100, 40, 255]);
    expect([...blend(new Uint8Array([1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), colours, 4)].slice(0, 8)).toEqual([200, 100, 40, 255, 50, 25, 10, 63]);
  });
  it('refuses a damaged file', () => { expect(() => new Cover(new Uint8Array(100), null)).toThrow(/damaged/); });
});
