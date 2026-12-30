import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { casement } from '../src/render/casement';
import { Stuff } from '../src/render/matter';

describe('the window of the ready room', () => {
  const at = { left: -1, right: 1, low: 1, high: 2.2, z: 0 }, b = new Stuff(), glow = new Stuff(); casement(b, glow, at);
  const g = b.geometry(), p = g.getAttribute('position'), mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));

  it('has two handles, and each is fixed to the bar of its sash', () => {
    // The levers reach furthest into the room
    const far = [...Array(p.count).keys()].filter(i => p.getZ(i) > 0.08), xs = far.map(i => p.getX(i));
    for (const side of [-1, 1]) {
      const x = xs.filter(q => Math.sign(q) === side); expect(x.length).toBeGreaterThan(0);
      const mid = (Math.min(...x) + Math.max(...x)) / 2;
      // Straight through the middle of the handle there is steel at the lever, at the plate and at the frame, with no way through to the outside
      const hits = new THREE.Raycaster(new THREE.Vector3(mid, 1.47, 1), new THREE.Vector3(0, 0, -1)).intersectObject(mesh).map(h => h.point.z);
      expect(hits.some(z => z > 0.09)).toBe(true); expect(hits.some(z => z > 0.045 && z < 0.055)).toBe(true); expect(hits.some(z => z < 0.02)).toBe(true);
    }
  });

  it('leaves the glass free', () => {
    for (const x of [-0.67, 0, 0.67]) expect(new THREE.Raycaster(new THREE.Vector3(x, 1.6, 1), new THREE.Vector3(0, 0, -1)).intersectObject(mesh)).toHaveLength(0);
  });
});
