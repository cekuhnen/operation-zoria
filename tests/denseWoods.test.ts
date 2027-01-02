import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Clearings, type Gap, felled } from '../src/render/clearings';
import { Cover, LARGE, SMALL, WOOD, plant } from '../src/render/cover';
import { type MapData, RealMap } from '../src/render/realMap';
import { standardLoad } from '../src/sim/loadout';
import { Scars } from '../src/render/scars';
import type { Shape } from '../src/render/shape';
import { timber } from '../src/render/timber';
import { HOLE, type Scar } from '../src/sim/scars';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const wood = { kind: () => WOOD, shade: () => 0, onRoad: () => false };
/** Every mesh of trees in the group, as places. */
const standing = (g: THREE.Group, cam: { x: number; z: number }) => { const out: [number, number, number][] = [], m = new THREE.Matrix4(); g.traverse(o => { const i = o as THREE.InstancedMesh; if (i.isInstancedMesh) for (let n = 0; n < i.count; n++) { i.getMatrixAt(n, m); out.push([m.elements[12] + i.position.x + cam.x, m.elements[14] + i.position.z + cam.z, i.geometry.attributes.position.count / 3]); } }); return out; };

describe('dense woods', () => {
  beforeAll(() => useRegion('border'));
  it('have four trees on each square, one of them as large as ever', () => {
    const list = plant(wood, null, 20, -50); expect(list.length).toBe(6400); expect(list.filter(t => !t[6]).length).toBe(1600); expect(list.every(t => t[5])).toBe(true);
    for (const [x, y, z] of list.slice(0, 200)) expect(y).toBeCloseTo(groundHeight(x, z), 5);
  });
  it('are planted the same in one go and row by row', () => {
    const parts = [0, 8, 16, 24, 32].flatMap(r => plant(wood, null, 20, -50, r, r + 8)); expect(parts).toEqual(plant(wood, null, 20, -50));
  });
  it('are the same when the large and the small trees are planted apart', () => {
    const half = { ...wood, kind: (x: number) => x < 20500 ? WOOD : 3 }, all = plant(half, null, 20, -50), part = (p: 'large' | 'small') => plant(half, null, 20, -50, 0, 40, p);
    expect(part('large')).toEqual(all.filter(t => !t[6])); expect(part('small')).toEqual(all.filter(t => t[6]));
  });
  it('show large trees up to 5 km away, and small ones only closer', () => {
    useRegion('border'); const cover = new Cover(new Uint8Array(gunzipSync(readFileSync('public/terrain/border-cover.bin'))), null), g = new THREE.Group(), cam = { x: -44000, y: groundHeight(-44000, -46000) + 200, z: -46000 };
    cover.update(g, cam, Infinity); const far = standing(g, cam).map(t => Math.hypot(t[0] - cam.x, t[1] - cam.z)), ring = (a: number, b: number) => far.filter(d => d > a && d < b).length / (b * b - a * a);
    // Blocks are 1 km wide, so some small trees reach further than they are drawn.
    expect(LARGE.end).toBe(5000); expect(SMALL.end).toBeLessThan(LARGE.full); expect(ring(4600, 5000)).toBeGreaterThan(0); expect(ring(4600, 5000)).toBeLessThan(ring(0, 1800) * 0.5); cover.dispose(g); expect(g.children).toHaveLength(0);
  });
  it('never put a small tree close to a road', () => {
    const road = { ...wood, onRoad: (x: number) => x >= 20500 && x < 20525 };
    for (const [x, , , , , , young] of plant(road, null, 20, -50)) if (young) expect(x < 20500 - 10.9 || x > 20525 + 10.9).toBe(true);
  });
  it('leave out the underside of a crown only inside a wood', () => {
    const half = { ...wood, kind: (x: number) => x < 20500 ? WOOD : 2 }; for (const [x, , , , , inner] of plant(half, null, 20, -50)) if (x > 20475) expect(inner).toBe(false); else if (x < 20470) expect(inner).toBe(true);
  });
});

describe('room for what stands on the ground', () => {
  it('keeps the same list until something parks elsewhere', () => {
    useRegion('border'); const at = (x: number, z: number) => ({ x, y: groundHeight(x, z), z }), car = { what: 'apc', pos: at(30000, -40000), vel: { x: 0, y: 0, z: 0 } }, m = { targets: [car, { what: 'post', pos: at(31000, -40000) }, { what: 'helo', pos: { ...at(32000, -40000), y: 900 } }] }, own: Gap[] = [{ x: 1, z: 2, r: 3 }], c = new Clearings();
    const first = c.now(m, own); expect(first).toEqual([own[0], { x: 30000, z: -40000, r: 30, young: true }]);
    for (let i = 0; i < 200; i++) expect(c.now(m, own)).toBe(first);
    car.pos = at(30200, -40000); car.vel.x = 9; for (let i = 0; i < 100; i++) expect(c.now(m, own)).toBe(first);
    car.vel.x = 0; for (let i = 0; i < 61; i++) c.now(m, own); expect(c.now(m, own)).toHaveLength(3);
    expect(c.now(null, [])).toEqual([]);
  });
  it('fells only the small trees there, all trees in a clearing, and grows them back', () => {
    useRegion('border'); const cover = new Cover(new Uint8Array(gunzipSync(readFileSync('public/terrain/border-cover.bin'))), null), g = new THREE.Group(), cam = { x: -42000, y: groundHeight(-42000, -48000) + 200, z: -48000 };
    cover.update(g, cam, Infinity); const near = (r: number) => standing(g, cam).filter(t => Math.hypot(t[0] - cam.x, t[1] - cam.z) < r).length, all = near(30); expect(all).toBeGreaterThan(8);
    const settle = () => { for (let i = 0; i < 8; i++) cover.update(g, cam, 2); };
    cover.fell([{ x: cam.x, z: cam.z, r: 30, young: true }]); settle(); const large = near(30); expect(large).toBeGreaterThan(0); expect(large).toBeLessThan(all * 0.45);
    // You see under the crowns beside a clearing, so they are whole there.
    for (const t of standing(g, cam)) if (Math.hypot(t[0] - cam.x, t[1] - cam.z) < 40) expect(t[2]).toBeGreaterThan(5 - 0.1);
    cover.fell([{ x: cam.x, z: cam.z, r: 30 }]); settle(); expect(near(30)).toBe(0);
    cover.fell([]); settle(); expect(near(30)).toBe(all); cover.dispose(g);
  });
  it('opens the wood around a bomb crater, so that no crown hangs over the hole', () => {
    const at = { x: 20510, y: 0, z: -49490 }, g = felled({ id: 1, pos: at, what: 'crater', size: HOLE.mk, way: 0, age: 0 });
    // The widest crown reaches 11 m from its trunk.
    expect(g.r - 11).toBeGreaterThan(HOLE.mk); expect(plant(wood, null, 20, -50).filter(t => Math.hypot(t[0] - at.x, t[2] - at.z) < g.r).length).toBeGreaterThan(5);
    expect(felled({ id: 2, pos: at, what: 'wreck', size: 17, way: 0, age: 0 }).r).toBe(25);
    expect(felled({ id: 3, pos: at, what: 'wreck', size: 3, way: 0, age: 0 }).r).toBe(6); expect(felled({ id: 4, pos: at, what: 'burnt', size: 9, way: 0, age: 0 }).r).toBe(9);
  });
  it('knows which trees a blast fells, and leaves out those that were gone before', () => {
    useRegion('border'); const cover = new Cover(new Uint8Array(gunzipSync(readFileSync('public/terrain/border-cover.bin'))), null), g = new THREE.Group(), x = -42000, z = -48000, r = HOLE.mk * 4, cam = { x, y: groundHeight(x, z) + 200, z };
    cover.update(g, cam, Infinity); const near = () => standing(g, cam).filter(t => Math.hypot(t[0] - x, t[1] - z) < r).length, trees = cover.within({ x, z, r }, []);
    expect(trees.length).toBeGreaterThan(5); expect(trees.length).toBe(near());
    expect(cover.within({ x, z, r }, [{ x, z, r: 200 }])).toEqual([]); expect(cover.within({ x, z, r }, [{ x, z, r: 200, young: true }]).every(t => !t[6])).toBe(true); cover.dispose(g);
  });
  it('leaves trunks and stumps around a crater, and nothing in any hole', () => {
    useRegion('border'); const x = 20510, z = -49490, hole = (id: number, px: number, pz: number): Scar => ({ id, pos: { x: px, y: groundHeight(px, pz), z: pz }, what: 'crater', size: HOLE.mk, way: 0, age: 0 });
    const one = hole(1, x, z), near = (s: Scar) => plant(wood, null, 20, -50).filter(t => Math.hypot(t[0] - s.pos.x, t[2] - s.pos.z) < felled(s).r), trees = near(one);
    // The second bomb falls right on one of the felled trees.
    const out = trees.reduce((a, t) => Math.hypot(t[0] - x, t[2] - z) > Math.hypot(a[0] - x, a[2] - z) ? t : a), two = hole(2, out[0], out[2]);
    const points = (b: Shape) => { const p = b.geometry().attributes.position, out: [number, number, number][] = []; for (let i = 0; i < p.count; i++) out.push([p.getX(i) + x, p.getY(i) + one.pos.y, p.getZ(i) + z]); return out; };
    const alone = timber(one, trees)!; expect(alone.triangles).toBeGreaterThan(150); expect(alone.triangles).toBeLessThan(1200);
    for (const [px, py, pz] of points(alone)) { const d = Math.hypot(px - x, pz - z), up = py - groundHeight(px, pz); expect(d).toBeGreaterThan(HOLE.mk * 0.9); expect(d).toBeLessThan(50); expect(up).toBeGreaterThan(-2); expect(up).toBeLessThan(9); }
    const both = timber(one, trees, [one, two])!; expect(both.triangles).toBeLessThan(alone.triangles); for (const [px, , pz] of points(both)) expect(Math.hypot(px - two.pos.x, pz - two.pos.z)).toBeGreaterThan(HOLE.mk * 0.6);
    expect(timber(one, [])).toBeNull();
  });
  it('throws the trunks around a wreck the way the aircraft was going, and keeps the wreck itself free', () => {
    useRegion('border'); const x = 20510, z = -49490, trees = (s: Scar) => plant(wood, null, 20, -50).filter(t => Math.hypot(t[0] - x, t[2] - z) < felled(s).r);
    const middle = (way: number, size = 17) => { const s: Scar = { id: 1, pos: { x, y: groundHeight(x, z), z }, what: 'wreck', of: 'su35', size, way, age: 0 }, p = timber(s, trees(s))!.geometry().attributes.position; let mx = 0, mz = 0; for (let i = 0; i < p.count; i++) { expect(Math.hypot(p.getX(i), p.getZ(i))).toBeGreaterThan(size * 0.4); mx += p.getX(i) / p.count; mz += p.getZ(i) / p.count; } return [mx, mz]; };
    const north = middle(0), south = middle(Math.PI), east = middle(Math.PI / 2), west = middle(-Math.PI / 2); expect(north[1]).toBeLessThan(south[1] - 3); expect(east[0]).toBeGreaterThan(west[0] + 3);
  });
  it('takes the trees of each crater once, and clears them away with it', () => {
    useRegion('border'); const at = (id: number, dx: number, what: Scar['what'] = 'crater'): Scar => ({ id, pos: { x: 20510 + dx, y: groundHeight(20510 + dx, -49490), z: -49490 }, what, size: HOLE.mk, way: 0, age: 0 }), asked: number[][] = [];
    const scars = new Scars(() => 'earth', () => 0, (s, before) => { asked.push([s.id, ...before.map(b => b.id)]); return plant(wood, null, 20, -50).filter(t => Math.hypot(t[0] - s.pos.x, t[2] - s.pos.z) < felled(s).r); }), eye = new THREE.Vector3(20510, 300, -49490), a = at(1, 0), b = at(2, 15), c = at(3, 200, 'burnt');
    scars.update([a], eye); expect(scars.group.children).toHaveLength(2); scars.update([a, b, c], eye); scars.update([a, b, c], eye); expect(asked).toEqual([[1], [2, 1]]); expect(scars.group.children).toHaveLength(5);
    scars.update([], eye); expect(scars.group.children).toHaveLength(0);
  });
  it('leaves no target under small trees in the raids over the border', () => {
    useRegion('border'); const b = readFileSync('public/terrain/border-houses.bin'), map = new RealMap(JSON.parse(readFileSync('public/terrain/border-map.json', 'utf8')) as MapData, new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
    const cover = new Cover(new Uint8Array(gunzipSync(readFileSync('public/terrain/border-cover.bin'))), map); let checked = 0;
    for (const kind of ['train', 'airfield', 'advance', 'bridge', 'rescue', 'hornets', 'ghost'] as const) for (const seed of [1, 2]) {
      const m = new Sortie({ kind, seed, level: 'veteran', wing: false }, standardLoad(kind)).mission as unknown as { targets: { pos: { x: number; z: number } }[] }, gaps = new Clearings().now(m, []);
      for (const t of m.targets) { checked++; for (const q of plant(cover, map, Math.floor(t.pos.x / 1000), Math.floor(t.pos.z / 1000))) if (q[6] && Math.hypot(q[0] - t.pos.x, q[2] - t.pos.z) < 9) expect(gaps.some(g => Math.hypot(q[0] - g.x, q[2] - g.z) < g.r), `${kind} ${seed}`).toBe(true); }
    }
    expect(checked).toBeGreaterThan(80); cover.dispose(new THREE.Group());
  }, 60000);
});
