import type { BufferGeometry, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { APART, OUTLINES, edge } from '../src/render/forms';
import { storeMesh } from '../src/render/stores';
import { STORES, type Store } from '../src/sim/loadout';

const ALL = Object.keys(STORES) as Store[];
/** Every corner of the 3D model from above: how far along, and how far from the middle of the weapon it belongs to. */
function corners(w: Store) {
  const p = (storeMesh(w) as Mesh<BufferGeometry>).geometry.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) => [p.getZ(i), Math.abs(p.getX(i)) - (APART[w] ?? 0)] as const);
}

describe('weapon outlines on the displays', () => {
  it.each(ALL)('%s has the shape of its 3D model', w => {
    const line = edge(w), model = corners(w), near = 0.015;
    const wide = (z: number) => Math.max(0, ...line.flatMap((b, i) => i && z >= line[i - 1][0] - near && z <= b[0] + near ? [line[i - 1][1], b[1]] : []));
    for (const [z, x] of model) expect(x - wide(z), `${w} at ${z.toFixed(2)}`).toBeLessThan(near);
    expect(line[0][0]).toBeCloseTo(Math.min(...model.map(p => p[0])), 2);
    expect(line.at(-1)![0]).toBeCloseTo(Math.max(...model.map(p => p[0])), 2);
    expect(Math.max(...line.map(p => p[1]))).toBeCloseTo(Math.max(...model.map(p => p[1])), 1);
  });
  it('differ from each other, and leave room for the next station', () => {
    expect(new Set(ALL.map(w => OUTLINES[w].path)).size).toBe(ALL.length);
    for (const w of ALL) {
      const { path, at } = OUTLINES[w], xs = path.slice(1, -1).split('L').map(p => Number(p.split(' ')[0]));
      expect(xs.every(Number.isFinite)).toBe(true);
      expect(Math.max(...at) + Math.max(...xs), w).toBeLessThan(0.55);
    }
  });
});
