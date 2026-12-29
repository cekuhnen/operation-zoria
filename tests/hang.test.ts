import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Gripen } from '../src/render/gripen';
import { storeMesh } from '../src/render/stores';
import { KINDS, RAILS, STORES, type Store, TOP, choices, seat } from '../src/sim/loadout';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), WEAPONS = Object.keys(STORES) as Store[];
const ray = new THREE.Raycaster();
const hits = (o: THREE.Object3D, from: THREE.Vector3, way: THREE.Vector3, far = Infinity) => { ray.set(from, way); ray.far = far; return ray.intersectObject(o, true); };
/** Along the middle of a store: the places that reach its full height, where its lugs or its rack touch the pylon. */
function lugs(w: Store) {
  const m = storeMesh(w), at: number[] = [];
  for (let z = -1.5; z <= 1.5; z += 0.01) { const y = hits(m, V(0, 2, z), V(0, -1, 0))[0]?.point.y; if (y !== undefined && y > TOP[w] - 0.004) at.push(z); }
  return at;
}
const jet = () => { const j = new Gripen(); j.update(1, false, 0); j.group.updateMatrixWorld(true); return j.group; };
const pairs = RAILS.flatMap((_, i) => WEAPONS.filter(w => KINDS.some(k => choices(k, i).includes(w))).map(w => [i, w] as const));

describe('what hangs under the jet', () => {
  it('is as high as the table says', () => {
    for (const w of WEAPONS) {
      const m = storeMesh(w); let top = -1;
      for (let z = -1.5; z <= 1.5; z += 0.01) top = Math.max(top, hits(m, V(0, 2, z), V(0, -1, 0))[0]?.point.y ?? -1);
      expect(Math.abs(top - TOP[w]), w).toBeLessThan(0.003);
    }
  });
  it('touches its pylon with every lug', () => {
    const j = jet();
    for (const [i, w] of pairs) {
      const { x, y, z, roll } = seat(i, w), up = V(-Math.sin(roll), Math.cos(roll), 0), at = lugs(w);
      expect(at.length, w).toBeGreaterThan(2);
      // A rack or a long lug may reach past the shoe at its ends; its middle and most of it may not.
      const gaps = at.map(d => hits(j, V(x, y, z + d), up)[0]?.distance ?? 9).map(d => Math.abs(d - TOP[w]));
      expect(gaps.filter(g => g < 0.006).length / gaps.length, `${w} at ${RAILS[i].name}`).toBeGreaterThan(0.75);
    }
  });
  it('has its fins clear of the jet and its landing gear', () => {
    // Left and right are mirror images.
    const j = jet();
    for (const [i, w] of pairs) if (i % 2) {
      const { x, y, z, roll } = seat(i, w), m = storeMesh(w), p = m.geometry.getAttribute('position'), turn = new THREE.Matrix4().makeRotationZ(roll), seen = new Set<string>();
      for (let k = 0; k < p.count; k++) {
        const v = V(p.getX(k), p.getY(k), p.getZ(k)), from = V(x, y, z + v.z), d = V(v.x, v.y, 0).applyMatrix4(turn), l = d.length();
        const key = v.toArray().map(q => q.toFixed(2)).join();
        if (l < TOP[w] + 0.03 || seen.has(key)) continue;
        seen.add(key);
        const hit = hits(j, from, d.normalize(), l)[0];
        expect(hit?.distance, `${w} at ${RAILS[i].name}, ${v.toArray().map(q => q.toFixed(2))}`).toBeUndefined();
      }
    }
  }, 90000);
});
