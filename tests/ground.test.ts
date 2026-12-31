import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Cover } from '../src/render/cover';
import { GROUND, GROUND_HEAD, grain, slopes } from '../src/render/ground';
import { TerrainMesh } from '../src/render/terrainMesh';
import { CELL, groundHeight, heightSample } from '../src/sim/terrain';
import { useRegion } from './heights';

const SIDE = 1281, HALF = 640;

describe('the soft light on the ground', () => {
  it('knows how steeply an even slope rises, up to the edge of the map', () => {
    const { out } = slopes((x, z) => 5000 + x * 0.3 - z * 0.2, 9);
    for (let i = 0; i < out.length; i += 2) { expect(out[i]).toBeCloseTo(0.3, 4); expect(out[i + 1]).toBeCloseTo(-0.2, 4); }
  });
  it('takes the sea as flat, whatever the sea bed does', () => { expect(Math.max(...slopes(x => -50 + x * 0.001, 9).out.map(Math.abs))).toBe(0); });
  it('has a pattern that repeats without a seam', () => {
    const n = 128, g = grain(n), at = (x: number, y: number, k: number) => g[((y + n) % n * n + (x + n) % n) * 4 + k];
    for (let k = 0; k < 4; k++) {
      let seam = 0, inside = 0;
      for (let y = 0; y < n; y++) { seam += Math.abs(at(-1, y, k) - at(0, y, k)) + Math.abs(at(y, -1, k) - at(y, 0, k)); inside += Math.abs(at(63, y, k) - at(64, y, k)) + Math.abs(at(y, 63, k) - at(y, 64, k)); }
      expect(seam).toBeLessThan(inside * 1.6);
    }
    // Neither light nor colour shifts on the whole.
    for (let k = 0; k < 4; k++) { let sum = 0; for (let i = k; i < g.length; i += 4) sum += g[i]; expect(Math.abs(sum / (n * n) - 127.5)).toBeLessThan(4); }
  });
  it('is written with numbers that a graphics chip can read', () => { expect(GROUND_HEAD).not.toMatch(/\d\.\d+\.|undefined|NaN/); });
});

for (const id of ['lofoten', 'gotland', 'carpathians', 'odesa', 'baltic', 'lapland', 'border'] as const) describe.skipIf(!existsSync(`public/terrain/${id}-cover.bin`))(`the ground in ${id}`, () => {
  const terrain = new TerrainMesh(new THREE.MeshBasicMaterial());
  beforeAll(() => { useRegion(id); terrain.cover = new Cover(new Uint8Array(gunzipSync(readFileSync(`public/terrain/${id}-cover.bin`))), null); terrain.lay(); });
  afterAll(() => { terrain.clear(); });

  it('has its light and its colours from the heights of this region', () => {
    expect(GROUND.groundWinter.value).toBe(id === 'lapland' ? 1 : 0);
    const s = GROUND.groundSlope.value.image.data as unknown as Uint16Array, b = GROUND.groundBase.value.image.data as unknown as Uint8Array, h = (i: number, j: number) => Math.max(0, heightSample((i - HALF) * CELL, (j - HALF) * CELL));
    expect(s.length).toBe(SIDE * SIDE * 2);
    for (let n = 0; n < 400; n++) {
      const i = 1 + n * 37 % (SIDE - 2), j = 1 + n * 91 % (SIDE - 2), o = (j * SIDE + i) * 2;
      expect(THREE.DataUtils.fromHalfFloat(s[o])).toBeCloseTo((h(i + 1, j) - h(i - 1, j)) / (2 * CELL), 2); expect(THREE.DataUtils.fromHalfFloat(s[o + 1])).toBeCloseTo((h(i, j + 1) - h(i, j - 1)) / (2 * CELL), 2);
      expect(b[(j * SIDE + i) * 4 + 3]).toBe(255);
    }
  });
});

describe('the shape of the land', () => {
  const terrain = new TerrainMesh(new THREE.MeshBasicMaterial()), eye = { x: 5000, y: 1500, z: 5000 };
  beforeAll(() => useRegion('carpathians'));
  afterAll(() => { terrain.clear(); });
  /** The size of the triangles in the tile that far to the east, in metres. */
  const cell = (tiles: number) => {
    const tile = (terrain as unknown as { tiles: Map<string, { mesh: THREE.Mesh | null }> }).tiles.get(`${tiles},0`)!, p = tile.mesh!.geometry.getAttribute('position');
    return Math.abs(p.getX(2) - p.getX(0));
  };
  it('keeps every measured height up to 32 km, where it used to lose half of them from 13 km', () => {
    terrain.wide = false; terrain.update(eye, Infinity); expect([0, 2, 3, 4].map(cell)).toEqual([156.25, 312.5, 312.5, 625]);
    terrain.wide = true; terrain.update(eye, Infinity); expect([0, 2, 3, 4].map(cell)).toEqual([156.25, 156.25, 156.25, 312.5]);
  });
  it('is the shape that jets crash into', () => {
    const p = (terrain as unknown as { tiles: Map<string, { mesh: THREE.Mesh }> }).tiles.get('2,0')!.mesh.geometry.getAttribute('position');
    for (let i = 0; i < 64 * 64 * 6; i += 97) expect(p.getY(i)).toBeCloseTo(groundHeight(20000 + p.getX(i), p.getZ(i)), 1);
  });
});
