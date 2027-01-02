import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { left, FORMS, FineTrees, type Grove, KINDS, MEDIUM, NEAR, SORTS, kindOf, mediumTree, nearTree, sizes, sortOf } from '../src/render/fineTrees';
import { sceneryOf } from '../src/screens/preferences';
import { REGIONS } from '../src/sim/terrain';

const BLOCK = 1000, END = { full: 3200, end: 5000 }, ids = Object.keys(REGIONS) as (keyof typeof REGIONS)[], kinds = Object.keys(FORMS) as (keyof typeof FORMS)[];
/** One block with a conifer every 25 m on flat ground at 100 m. */
function grove(gone: (x: number, z: number) => boolean = () => false): Grove[] {
  const at: [number, number][] = []; for (let x = 12; x < BLOCK; x += 25) for (let z = 12; z < BLOCK; z += 25) if (!gone(x, z)) at.push([x, z]);
  const m = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.Material(), at.length);
  at.forEach(([x, z], i) => { m.setMatrixAt(i, new THREE.Matrix4().makeRotationY(i).setPosition(x, 100, z)); m.setColorAt(i, new THREE.Color(i / at.length, 0, 0)); });
  return [{ x: 0, z: 0, meshes: [m], kinds: [Uint8Array.from(at, (_, i) => sortOf('gotland', true, i / at.length))] }];
}
const shown = (g: THREE.Group) => (g.children as THREE.InstancedMesh[]).filter(m => m.visible && m.count);
/** Where the trees of these meshes stand, seen from the camera. */
const spots = (list: THREE.InstancedMesh[]) => list.flatMap(m => Array.from({ length: m.count }, (_, i) => { const q = new THREE.Matrix4(); m.getMatrixAt(i, q); return new THREE.Vector3().setFromMatrixPosition(q).add(m.position); }));

describe('the end of the trees', () => {
  const reach = { full: 3200, end: 5000 };
  it('leaves all at full size up to one distance and none beyond the other', () => {
    for (let odd = 0; odd <= 1; odd += 0.1) { expect(left(3200, odd, reach)).toBe(1); expect(left(5000, odd, reach)).toBeCloseTo(0, 9); for (let d = 3000; d < 5200; d += 20) expect(left(d + 20, odd, reach)).toBeLessThanOrEqual(left(d, odd, reach)); }
  });
  it('thins a wood out little by little, so that no line shows', () => {
    const share = (d: number) => { let n = 0; for (let i = 0; i < 1000; i++) n += left(d, i / 1000, reach); return n / 1000; };
    for (let d = 3200; d < 5000; d += 100) expect(share(d) - share(d + 100)).toBeLessThan(0.12);
    expect(share(4100)).toBeGreaterThan(0.3); expect(share(4100)).toBeLessThan(0.8);
  });
});

describe('a tree that comes nearer', () => {
  it('always has one shape at its full size, and never three at once', () => {
    for (const own of [0, 0.3, 0.7, 1]) for (let d = 0; d < 2000; d += 3) {
      const s = sizes(d, own, NEAR, MEDIUM), all = Object.values(s);
      expect(Math.max(...all)).toBeCloseTo(1, 9); expect(all.filter(v => v > 0).length).toBeLessThan(3);
    }
  });
  it('is fine close by, medium further out and simple in the distance', () => {
    expect(sizes(150, 0.5, NEAR, MEDIUM)).toEqual({ far: 0, medium: 0, near: 1 });
    expect(sizes(600, 0.5, NEAR, MEDIUM)).toEqual({ far: 0, medium: 1, near: 0 });
    expect(sizes(1250, 0.5, NEAR, MEDIUM)).toEqual({ far: 1, medium: 0, near: 0 });
  });
  it('changes at a distance of its own', () => { expect(sizes(340, 0, NEAR, MEDIUM).near).toBe(0); expect(sizes(340, 1, NEAR, MEDIUM).near).toBeGreaterThan(0.5); });
  it('stays simple when fine trees are off', () => { for (const d of [0, 100, 1000]) expect(sizes(d, 0.5, 0, 0)).toEqual({ far: 1, medium: 0, near: 0 }); });
});

describe('the kinds of trees', () => {
  it('fit each region, with bare ones only in winter', () => {
    for (const id of ids) {
      for (const list of KINDS[id]) expect(list.reduce((n, [, share]) => n + share, 0)).toBeCloseTo(1, 9);
      for (let v = 0; v < 1; v += 0.01) {
        expect(['spruce', 'pine']).toContain(kindOf(id, true, v)); expect(['spruce', 'pine']).not.toContain(kindOf(id, false, v));
        expect(kindOf(id, false, v) === 'bare').toBe(!!REGIONS[id].winter);
        expect(SORTS[sortOf(id, true, v)].kind).toBe(kindOf(id, true, v)); expect(SORTS[sortOf(id, false, v)].kind).toBe(kindOf(id, false, v));
      }
    }
  });
  it('are about as large as the simple shapes they grow out of', () => {
    for (const kind of kinds) for (const g of [mediumTree(kind), ...Array.from({ length: FORMS[kind] }, (_, f) => nearTree(kind, f))]) {
      g.computeBoundingBox(); const { min, max } = g.boundingBox!, tall = kind === 'spruce' || kind === 'pine' ? 22 : 17;
      expect(max.y, kind).toBeGreaterThan(tall * 0.85); expect(max.y, kind).toBeLessThan(tall * 1.25); expect(min.y).toBeLessThan(1.5);
      // The corners of the leaf pictures are clear, so the middle of each face says how wide a tree looks. The simple ones are 9 and 13.6 m wide.
      const p = g.attributes.position, mids = Array.from({ length: p.count / 3 }, (_, i) => (p.getX(i * 3) + p.getX(i * 3 + 1) + p.getX(i * 3 + 2)) / 3), wide = Math.max(...mids) - Math.min(...mids);
      expect(wide, kind).toBeGreaterThan(4.5); expect(wide, kind).toBeLessThan(15.5);
    }
  });
  it('are light enough for thousands of them', () => {
    const count = (g: THREE.BufferGeometry) => g.attributes.position.count / 3;
    for (const kind of kinds) { expect(count(mediumTree(kind)), kind).toBeLessThan(90); for (let f = 0; f < FORMS[kind]; f++) expect(count(nearTree(kind, f)), kind).toBeLessThan(600); }
  });
});

describe('the woods around the camera', () => {
  const cam = { x: 500, y: 150, z: 500 };
  it('take over every tree that is near enough, just where it stood', () => {
    const f = new FineTrees(false, BLOCK, END), group = new THREE.Group(), woods = grove(); f.ease(true, 9); f.update(group, woods, 1, cam);
    const list = spots(shown(group)), near = (r: number) => { let n = 0; for (let x = 12; x < BLOCK; x += 25) for (let z = 12; z < BLOCK; z += 25) if (Math.hypot(x - 500, 50, z - 500) < r) n++; return n; };
    // Each stands in the medium list, and those close by in the near one as well.
    expect(list.filter(p => p.length() < NEAR)).toHaveLength(near(NEAR) * 2);
    expect(list.filter(p => p.length() < 1200)).toHaveLength(near(1200) + near(NEAR + 40));
    for (const p of list) { expect(p.y).toBeCloseTo(-50, 3); expect((p.x + 500 - 12) % 25).toBeCloseTo(0, 2); }
  });
  it('stay in place while the camera flies on, and are made again before they run out', () => {
    const f = new FineTrees(false, BLOCK, END), group = new THREE.Group(), woods = grove(); f.ease(true, 9);
    for (let z = 900; z > 100; z -= 7) {
      f.update(group, woods, 1, { ...cam, z }); const list = spots(shown(group));
      for (const p of list) expect(Math.abs((p.z + z - 12) / 25 - Math.round((p.z + z - 12) / 25))).toBeLessThan(0.001);
      let n = 0; for (let x = 12; x < BLOCK; x += 25) for (let q = 12; q < BLOCK; q += 25) if (Math.hypot(x - 500, 50, q - z) < NEAR) n++;
      expect(list.filter(p => p.length() < NEAR)).toHaveLength(n * 2);
    }
  });
  it('lose the trees that were felled', () => {
    const f = new FineTrees(false, BLOCK, END), group = new THREE.Group(), hole = (x: number, z: number) => Math.hypot(x - 500, z - 500) < 100; f.ease(true, 9);
    f.update(group, grove(), 1, cam); f.update(group, grove(hole), 2, cam);
    expect(spots(shown(group)).every(p => Math.hypot(p.x, p.z) >= 100)).toBe(true);
  });
  it('go back to simple ones slowly, and then leave nothing behind', () => {
    const f = new FineTrees(false, BLOCK, END), group = new THREE.Group(), woods = grove(); f.ease(true, 9); f.update(group, woods, 1, cam);
    f.ease(false, 0.5); f.update(group, woods, 1, cam); expect(group.children.length).toBeGreaterThan(0);
    f.ease(false, 2); f.update(group, woods, 1, cam); expect(group.children).toHaveLength(0);
  });
  it('are not there high above the ground', () => { const f = new FineTrees(false, BLOCK, END), group = new THREE.Group(); f.ease(true, 9); f.update(group, grove(), 1, { ...cam, y: 3000 }); expect(shown(group)).toHaveLength(0); });
});

it('on a tablet are fine only when the player asks for it', () => {
  expect(sceneryOf('auto', true)).toBe('simple'); expect(sceneryOf('fine', true)).toBe('fine'); expect(sceneryOf('auto', false)).toBe('auto'); expect(sceneryOf('simple', false)).toBe('simple');
});
