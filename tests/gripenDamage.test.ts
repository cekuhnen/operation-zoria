import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Gripen } from '../src/render/gripen';
import { open, torn } from '../src/render/gripenDamage';
import { type Part, type State, GRIPEN } from '../src/sim/airframe';
import { Damage } from '../src/sim/damage';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';

type Inner = { damage: { meshes: THREE.Mesh[]; holes: THREE.InstancedMesh }; stores: Map<string, THREE.Mesh>[] };
const HARM = [0, 0.45, 0.75], jet = new Gripen(), { damage: shown, stores } = jet as unknown as Inner, body = jet.group.children[0] as THREE.Mesh, whole = shown.meshes.map(m => m.geometry);
/** A jet that has been seen whole, and then loses these parts. */
const hit = (parts: Partial<Record<Part, number>>) => { const d = new Damage(); jet.hurt(d); jet.shed.length = 0; for (const [p, k] of Object.entries(parts)) d.harm(p as Part, k); jet.hurt(d); return d; };
const spots = (g: THREE.BufferGeometry) => { const p = g.getAttribute('position').array, c = g.getAttribute('color').array; return { p: p.slice() as Float32Array, c: c.slice() as Float32Array }; };
/** Square metres of skin. */
function skin(m: THREE.Mesh) {
  const p = m.geometry.getAttribute('position'), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let all = 0;
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); all += b.cross(c).length() / 2; }
  return all;
}

it('leaves an undamaged jet exactly as it was', () => {
  jet.hurt(undefined); expect(shown.meshes.map(m => m.geometry)).toEqual(whole);
  jet.hurt(new Damage()); shown.meshes.forEach((m, i) => expect(m.geometry).toBe(whole[i]));
  expect(jet.shed.length).toBe(0);
});

it('cuts the skin finer without moving any of it', () => {
  hit({ radar: HARM[1] });
  // Only the nose is torn: everything else covers as much as before, moving parts in their places too.
  const areas = whole.map(g => skin(new THREE.Mesh(g)));
  shown.meshes.forEach((m, i) => {
    if (i) expect(skin(m)).toBeCloseTo(areas[i], 3);
    const a = new THREE.Box3().setFromBufferAttribute(whole[i].getAttribute('position') as THREE.BufferAttribute), b = new THREE.Box3().setFromBufferAttribute(m.geometry.getAttribute('position') as THREE.BufferAttribute);
    if (i) { expect(b.min.distanceTo(a.min)).toBeLessThan(1e-4); expect(b.max.distanceTo(a.max)).toBeLessThan(1e-4); }
  });
  expect(Math.abs(skin(body) - areas[0])).toBeLessThan(0.6);
});

it('shows every part that is hit, and more once it has failed', () => {
  for (const { part } of GRIPEN) {
    const seen = ([1, 2] as State[]).map(s => {
      const d = hit({ [part]: HARM[s] }); let broken = 0;
      expect(d.state(part)).toBe(s);
      shown.meshes.forEach((m, i) => { expect(m.geometry).not.toBe(whole[i]); const p = whole[i].getAttribute('position'), o = m.position; for (let k = 0; k < p.count; k++) { const at = [p.getX(k) + o.x, p.getY(k) + o.y, p.getZ(k) + o.z] as const; if (torn(...at, d) || open(...at, d) > 0) broken++; } });
      return broken;
    });
    expect(seen[0], part).toBeGreaterThan(5); expect(seen[1], part).toBeGreaterThan(seen[0]);
  }
});

it('looks the same however it got there', () => {
  hit({ left: HARM[2], engine: HARM[1], fuel: HARM[2] });
  const at = shown.meshes.map(m => spots(m.geometry));
  const d = hit({ tail: HARM[2], fuselage: HARM[1] }); jet.hurt(undefined);
  d.repair(); jet.hurt(d); shown.meshes.forEach((m, i) => expect(m.geometry).toBe(whole[i]));
  d.harm('fuel', HARM[1]); jet.hurt(d); d.harm('left', HARM[2]); jet.hurt(d); d.harm('engine', HARM[1]); jet.hurt(d); d.harm('fuel', 0.3); jet.hurt(d);
  shown.meshes.forEach((m, i) => { const now = spots(m.geometry); expect(now.p).toEqual(at[i].p); expect(now.c).toEqual(at[i].c); });
});

it('throws off real pieces once, and nothing for damage that is seen later', () => {
  const d = hit({ tail: HARM[2] }), pieces = jet.shed.splice(0).filter(s => s.mesh);
  expect(pieces.some(s => s.at.y > 1 && s.at.z > 3)).toBe(true);
  jet.hurt(d); jet.hurt(undefined); jet.hurt(d); expect(jet.shed.length).toBe(0);
  const old = new Damage(); old.harm('left', HARM[2]); jet.hurt(old); expect(jet.shed.length).toBe(0);
});

it('keeps the rails at the wingtips for as long as the wing holds, and loses them with it', () => {
  const at = (h: Parameters<typeof torn>[3]) => { const p = whole[0].getAttribute('position'); let gone = 0; for (let i = 0; i < p.count; i++) if (p.getX(i) < -4.13 && torn(p.getX(i), p.getY(i), p.getZ(i), h)) gone++; return gone; };
  expect(at({ state: () => 2, lost: null })).toBe(0); expect(at({ state: () => 2, lost: 'left' })).toBeGreaterThan(100);
  jet.setStores(loadout(4)); hit({ left: 1 });
  const hung = stores.flatMap(m => [...m.values()]); expect(hung.filter(m => m.position.x < -1.7).length).toBeGreaterThan(0);
  for (const m of hung) expect(m.visible).toBe(m.position.x > -1.7);
  jet.setStores(loadout(4)); for (const m of hung) expect(m.visible).toBe(m.position.x > -1.7);
  jet.hurt(new Damage()); for (const m of hung) expect(m.visible).toBe(true);
});

it('puts holes on the skin where rounds and splinters went in', () => {
  const d = new Damage(); jet.hurt(d);
  for (let i = 0; i < 6; i++) d.round(v3(-2 + i * 0.7, 0.4, -2 + i), v3(0.3, -0.3, 0.9), 0.05);
  d.burst(v3(4, -2, -4), 0.2, 0.02);
  expect(d.marks.length).toBe(20);
  for (let k = 0; k < 20; k++) jet.hurt(d);
  const n = shown.holes.count, m = new THREE.Matrix4(), p = new THREE.Vector3(), corners = whole[0].getAttribute('position'), box = new THREE.Box3().setFromBufferAttribute(corners as THREE.BufferAttribute).expandByScalar(0.05);
  expect(n).toBeGreaterThan(12);
  for (let i = 0; i < n; i++) { shown.holes.getMatrixAt(i, m); p.setFromMatrixPosition(m); expect(box.containsPoint(p)).toBe(true); expect(open(p.x, p.y, p.z, d)).toBeLessThanOrEqual(0.05); }
  for (let i = 0; i < 30; i++) d.burst(v3(0, 3, 0), 0.001, 0); expect(d.marks.length).toBe(60);
  d.repair(); expect(d.marks.length).toBe(0);
});

it('gives no holes to a jet that nothing can harm', () => {
  class Hard extends Damage { harm() { return false; } }
  const d = new Hard(); d.round(v3(), v3(0, 0, 1), 0.5); d.burst(v3(1, 0, 0), 1, 0.2); expect(d.marks.length).toBe(0);
});
