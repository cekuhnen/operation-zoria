import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Gripen } from '../src/render/gripen';
import { DroneModel } from '../src/render/arms';
import { Su35 } from '../src/render/su35';
import { Tu95 } from '../src/render/tu95';

it('matches the published size of the attack drone', () => {
  const s = new DroneModel().size();
  expect(Math.abs(s.x - 2.5)).toBeLessThan(0.05);
  expect(Math.abs(s.z - 3.5)).toBeLessThan(0.05);
});

it('matches the published length and span of the Su-35S', () => {
  const s = new Su35().size();
  expect(Math.abs(s.x - 15.3)).toBeLessThan(0.1);
  expect(Math.abs(s.z - 21.9)).toBeLessThan(0.1);
});

it('matches the published length and span of the Tu-95MS', () => {
  const s = new Tu95().size();
  expect(Math.abs(s.x - 50.1)).toBeLessThan(0.3);
  expect(Math.abs(s.z - 46.2)).toBeLessThan(0.3);
});

it('matches the published size of the Gripen E', () => {
  const s = new Gripen().size();
  expect(Math.abs(s.x - 8.6)).toBeLessThan(0.1);
  expect(Math.abs(s.z - 15.2)).toBeLessThan(0.1);
  expect(Math.abs(s.y - 4.5)).toBeLessThan(0.1);
});

it('has air intakes with nothing of the fuselage inside', () => {
  const jet = new Gripen(); jet.update(0, false, 0); jet.group.updateMatrixWorld(true);
  const body = jet.group.children[0] as THREE.Mesh, colour = body.geometry.getAttribute('color'), ray = new THREE.Raycaster(), out: string[] = [];
  let seen = 0;
  // From points across the opening, straight in and slanting to each side, up and down: only the dark tunnel may be there.
  for (const s of [-1, 1]) for (let x = 0.88; x < 1.2; x += 0.04) for (let y = -0.84; y < -0.05; y += 0.06) for (const [dx, dy] of [[0, 0], [-0.4, 0], [0.4, 0], [0, 0.3], [0, -0.3], [-0.15, 0.1]]) {
    ray.set(new THREE.Vector3(s * x, y, -3.05), new THREE.Vector3(s * dx, dy, 1).normalize());
    const hit = ray.intersectObject(jet.group, true)[0]; seen++;
    if (hit?.object !== body || hit.point.z > -1.5 || colour.getX(hit.face!.a) > 0.08) out.push([s * x, y, dx, dy].map(v => v.toFixed(2)).join(' '));
  }
  expect(seen).toBeGreaterThan(500);
  expect(out, `${out.length} of ${seen}`).toEqual([]);
});

it('folds the landing gear into the body and shuts the doors over it', () => {
  const jet = new Gripen(), box = (o: THREE.Object3D) => { jet.group.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o, true); };
  const { gear, doors } = jet as unknown as { gear: THREE.Group; doors: { part: { mesh: THREE.Mesh } }[] };
  jet.update(1, false, 0); expect(gear.visible).toBe(true); expect(box(gear).min.y).toBeCloseTo(-2.4, 1); expect(box(doors[0].part.mesh).min.y).toBeLessThan(-1.4);
  // Just before the end the legs are in and only the doors still move.
  jet.update(0.001, false, 0);
  jet.group.updateMatrixWorld(true);
  // The rays go straight down or sideways, so of the body only what lies beside the legs can stop them.
  const legs = box(gear), whole = (jet.group.children[0] as THREE.Mesh).geometry.getAttribute('position').array, beside: number[] = [];
  for (let i = 0; i < whole.length; i += 9) { const z = [whole[i + 2], whole[i + 5], whole[i + 8]]; if (Math.max(...z) >= legs.min.z - 0.01 && Math.min(...z) <= legs.max.z + 0.01) for (let k = i; k < i + 9; k++) beside.push(whole[k]); }
  const body = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(beside, 3)), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const skin = [body, ...doors.map(d => d.part.mesh)], ray = new THREE.Raycaster(), p = new THREE.Vector3(), seen = new Set<string>(), out: string[] = [];
  gear.traverse(o => {
    const g = (o as THREE.Mesh).geometry?.getAttribute('position');
    for (let i = 0; g && i < g.count; i++) {
      p.fromBufferAttribute(g as THREE.BufferAttribute, i).applyMatrix4(o.matrixWorld);
      p.x += 0.006; // Off the seam in the middle
      const key = p.toArray().map(v => Math.round(v * 25)).join();
      if (seen.has(key)) continue;
      seen.add(key);
      // Nothing may be seen from below or from the side.
      for (const [x, y] of [[0, -1], [Math.sign(p.x) || 1, 0]]) { ray.set(p, new THREE.Vector3(x, y, 0)); if (!ray.intersectObjects(skin, false).length) out.push(p.toArray().map(v => v.toFixed(2)).join(' ')); }
    }
  });
  expect(out, `${out.length} of ${seen.size}`).toEqual([]);
  jet.update(0, false, 0); expect(gear.visible).toBe(false);
  for (const d of doors) expect(box(d.part.mesh).min.y).toBeGreaterThan(-1.28);
});

it('rolls its wheels with the way it goes', () => {
  const jet = new Gripen(), { rims } = jet as unknown as { rims: { mesh: THREE.Mesh; r: number }[] }, main = rims.find(w => w.r === 0.36)!, at = (z: number) => ({ x: 0, y: 2.4, z });
  jet.update(1, false, 0); expect(rims.length).toBe(4);
  jet.roll(at(0), true, 1 / 60); expect(main.mesh.rotation.x).toBeCloseTo(0);
  // Forwards is -z: the top of the wheel goes that way too.
  jet.roll(at(-0.1), true, 1 / 60); expect(main.mesh.rotation.x).toBeCloseTo(-0.1 / 0.36);
  jet.roll(at(-0.1), true, 1 / 60); expect(main.mesh.rotation.x).toBeCloseTo(-0.1 / 0.36);
  // A new start elsewhere does not turn them; in the air they run on, and rest while paused.
  jet.roll(at(500), true, 1 / 60); expect(main.mesh.rotation.x).toBeCloseTo(-0.1 / 0.36);
  jet.roll(at(499.9), true, 1 / 60); const lift = main.mesh.rotation.x;
  jet.roll({ x: 0, y: 5, z: 499.8 }, false, 1 / 60); const air = main.mesh.rotation.x; expect(air).toBeLessThan(lift);
  jet.roll({ x: 0, y: 5, z: 499.8 }, false, 1 / 60); expect(main.mesh.rotation.x).toBe(air);
});
