import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { POD, SENSOR } from '../src/render/forms';
import { Gripen } from '../src/render/gripen';
import { POD_SEAT, podMesh } from '../src/render/pod';

const corners = () => { const p = podMesh().geometry.getAttribute('position'); return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]); };

describe('the sensor pod', () => {
  it('has the size of a real Litening: 2.20 m long and 406 mm thick', () => {
    const all = corners(), z = all.map(p => p[2]), low = Math.min(...all.map(p => p[1])), left = Math.min(...all.map(p => p[0]));
    expect(Math.max(...z) - Math.min(...z)).toBeCloseTo(2.2, 1);
    expect(low).toBeCloseTo(-0.203, 2); expect(left).toBeCloseTo(-0.203, 1);
    expect(SENSOR.r * 2).toBeCloseTo(0.406, 3);
  });
  it('has its scoop on the right, in the model and in the outline', () => {
    const wide = (s: number) => Math.max(...corners().map(p => p[0] * s)), xs = POD.slice(1, -1).split('L').map(p => Number(p.split(' ')[0]));
    expect(wide(1)).toBeCloseTo(SENSOR.scoop.out, 2); expect(wide(1) - wide(-1)).toBeGreaterThan(0.05);
    expect(xs.every(Number.isFinite)).toBe(true); expect(Math.max(...xs)).toBeGreaterThan(-Math.min(...xs)); expect(Math.max(...xs)).toBeLessThan(0.55);
  });
  it('hangs on a pylon that reaches the air intake, and not inside it', () => {
    const jet = new Gripen(), ray = new THREE.Raycaster(); jet.group.updateMatrixWorld(true);
    for (const z of [-0.5, 0, 0.5]) {
      ray.set(new THREE.Vector3(POD_SEAT.x, -3, POD_SEAT.z + z), new THREE.Vector3(0, 1, 0));
      const skin = ray.intersectObject(jet.group, true).filter(h => h.object !== jet.group.children.find(c => c.position.y === POD_SEAT.y))[0].point.y;
      expect(skin).toBeGreaterThan(POD_SEAT.y + SENSOR.r + 0.1); expect(skin).toBeLessThan(POD_SEAT.y + 0.45);
    }
  });
});
