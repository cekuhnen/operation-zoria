import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildAirfield } from '../src/render/base';
import { FIELD } from '../src/sim/terrain';
import { useRegion } from './heights';

type Tri = { p: number[][]; y: number; hue: string; up: boolean };
/** The level triangles of a mesh: where, how high, and what colour. */
function level(m: THREE.Mesh, flat: number): Tri[] {
  const p = m.geometry.getAttribute('position'), c = m.geometry.getAttribute('color'), out: Tri[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const v = [0, 1, 2].map(k => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]);
    if (Math.max(...v.map(q => q[1])) - Math.min(...v.map(q => q[1])) > flat) continue;
    out.push({ p: v.map(q => [q[0], q[2]]), y: v[0][1], hue: [0, 1, 2].map(k => c.array[i * 3 + k].toFixed(3)).join(), up: (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]) - (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]) > 0 });
  }
  return out;
}
/** How deep two triangles reach into each other, in metres; zero or less if they only touch. */
function reach(a: number[][], b: number[][]) {
  let least = Infinity;
  for (const t of [a, b]) for (let i = 0; i < 3; i++) {
    const [x0, z0] = t[i], [x1, z1] = t[(i + 1) % 3], l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (z1 - z0) / l, nz = (x0 - x1) / l;
    const A = a.map(([x, z]) => x * nx + z * nz), B = b.map(([x, z]) => x * nx + z * nz);
    least = Math.min(least, Math.min(Math.max(...A), Math.max(...B)) - Math.max(Math.min(...A), Math.min(...B)));
  }
  return least;
}
/** Places where two colours lie at the same height, so that the picture flickers between them. */
function clashes(tris: Tri[], near: number) {
  const out = new Set<string>();
  for (let i = 0; i < tris.length; i++) for (let j = 0; j < i; j++) {
    const a = tris[i], b = tris[j];
    if (a.hue !== b.hue && Math.abs(a.y - b.y) < near && reach(a.p, b.p) > 0.01) out.add(`${a.p.map(q => q.map(Math.round))} / ${b.p.map(q => q.map(Math.round))}`);
  }
  return [...out];
}

describe('paving', () => {
  it('never lays two colours at the same height on your airfield, and all of it faces up', () => {
    useRegion('border');
    const tris = level(buildAirfield().children[0] as THREE.Mesh, 0.01).filter(t => t.y < FIELD.elevation + 0.12);
    expect(tris.length).toBeGreaterThan(500);
    expect(clashes(tris, 0.0015)).toEqual([]);
    expect(tris.filter(t => !t.up).map(t => t.p)).toEqual([]);
  });
});
