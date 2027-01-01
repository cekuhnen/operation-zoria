import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { type Enemy, SHAPES, lookOf } from '../src/render/enemyDamage';
import { F16 } from '../src/render/f16';
import { F35 } from '../src/render/f35';
import { type Hurt, gash } from '../src/render/jetDamage';
import { Mig29 } from '../src/render/mig29';
import { Mig31 } from '../src/render/mig31';
import { Su24 } from '../src/render/su24';
import { Su25 } from '../src/render/su25';
import { Su34 } from '../src/render/su34';
import { Su35 } from '../src/render/su35';
import { Su57 } from '../src/render/su57';
import type { Shed } from '../src/render/debris';
import { Airframe, type Part, type State } from '../src/sim/airframe';
import { v3 } from '../src/sim/math';
import { airframe } from '../src/sim/tu95';

interface Jet { group: THREE.Group; shed: Shed[]; hurt(f?: Airframe): void }
interface Inner { damage: { meshes: THREE.Mesh[]; hung: THREE.Object3D[]; holes: THREE.InstancedMesh } }
const JETS: Record<Enemy, () => Jet> = { su35: () => new Su35(), su57: () => new Su57(), mig29: () => new Mig29(true), mig31: () => new Mig31(), su34: () => new Su34(), su25: () => new Su25(true), su24: () => new Su24(), f16: () => new F16(), f35: () => new F35() };
const HARM = [0, 0.45, 0.75];

describe.each(Object.keys(JETS) as Enemy[])('damage to a %s', kind => {
  /** The second engine, or the only one. */
  const other: Part = SHAPES[kind].plan.some(p => p.part === 'engine2') ? 'engine2' : 'engine';
  const jet = JETS[kind](), look = lookOf(SHAPES[kind]), { meshes, hung } = (jet as unknown as Inner).damage, whole = meshes.map(m => m.geometry);
  /** A jet that has been seen whole, and then loses these parts. */
  const hit = (parts: Partial<Record<Part, number>>) => { const f = new Airframe(look.plan); jet.hurt(f); jet.shed.length = 0; for (const [p, k] of Object.entries(parts)) f.harm(p as Part, k); jet.hurt(f); return f; };
  /** Corners of the model's skin for which this holds. */
  const corners = (is: (x: number, y: number, z: number) => boolean) => { let n = 0; meshes.forEach((m, i) => { const p = whole[i].getAttribute('position'), o = m.position; for (let k = 0; k < p.count; k++) if (is(p.getX(k) + o.x, p.getY(k) + o.y, p.getZ(k) + o.z)) n++; }); return n; };
  /** Square metres of skin, as it is now. */
  const skin = () => { const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let all = 0; for (const m of meshes) { const p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); all += b.cross(c).length() / 2; } } return all; };
  const full = skin();

  it('leaves it exactly as it was while nothing has hit it', () => {
    jet.hurt(undefined); jet.hurt(new Airframe(look.plan));
    meshes.forEach((m, i) => expect(m.geometry).toBe(whole[i])); expect(jet.shed.length).toBe(0);
  });

  it('shows every part that is hit, and more once it has failed', () => {
    const area = (h: Hurt) => { let all = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (const m of meshes) { const p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const x = (a.x + b.x + c.x) / 3 + m.position.x, y = (a.y + b.y + c.y) / 3 + m.position.y, z = (a.z + b.z + c.z) / 3 + m.position.z; if (gash(look.tears, x, y, z, h) > 0.05) all += b.sub(a).cross(c.sub(a)).length() / 2; } } return all; };
    for (const { part } of look.plan) {
      const seen = ([1, 2] as State[]).map(s => { const f = hit({ [part]: HARM[s] }); expect(f.state(part)).toBe(s); meshes.forEach((m, i) => expect(m.geometry).not.toBe(whole[i])); return area(f) + Math.max(0, full - skin()); });
      expect(seen[0], part).toBeGreaterThan(0.1); expect(seen[1], part).toBeGreaterThan(seen[0] * 1.4);
    }
  });

  it('looks the same however it got there', () => {
    const now = () => meshes.map(m => ({ at: m.geometry.getAttribute('position').array.slice(), hue: m.geometry.getAttribute('color').array.slice() }));
    // Metal that is gone has shrunk to a point: its colour does not matter.
    const apart = (a: ReturnType<typeof now>, b: ReturnType<typeof now>) => { let most = 0; a.forEach(({ at, hue }, n) => { for (let i = 0; i < at.length; i++) { const t = i - i % 9, gone = at[t] === at[t + 3] && at[t + 1] === at[t + 4] && at[t + 2] === at[t + 5]; most = Math.max(most, Math.abs(at[i] - b[n].at[i]), gone ? 0 : Math.abs(hue[i] - b[n].hue[i])); } }); return most; };
    hit({ left: HARM[2], [other]: HARM[1], tail: HARM[2] });
    const at = now(), f = hit({ fuselage: HARM[2], radar: HARM[1] });
    expect(apart(now(), at)).toBeGreaterThan(0.05); expect(f.lost).toBe(null);
    const g = new Airframe(look.plan); jet.hurt(g); g.harm('tail', HARM[1]); jet.hurt(g); g.harm('left', HARM[2]); jet.hurt(g); g.harm('tail', 0.3); g.harm(other, HARM[1]); jet.hurt(g);
    expect(apart(now(), at)).toBe(0);
  });

  it('loses a wing with all that hangs on it, and keeps the other one', () => {
    const f = hit({ right: 1 }), { x, root } = SHAPES[kind].wing;
    expect(f.lost).toBe('right');
    const far = (sign: number) => corners((a, b, c) => a * sign > root + 0.45 && c < SHAPES[kind].stern.z && look.torn(a, b, c, f)), all = corners((a, _, c) => a > root + 0.45 && c < SHAPES[kind].wing.trail[1] + 0.2);
    expect(corners((a, b, c) => a > x[1] - 0.05 && !look.torn(a, b, c, f))).toBe(0);
    expect(far(1)).toBeGreaterThan(all * 0.7); expect(far(-1)).toBe(0);
    for (const m of hung) expect(m.visible).toBe(m.position.x < root);
    const wing = jet.shed.filter(s => s.mesh && s.at.x > root); expect(Math.max(...wing.map(s => s.size))).toBeGreaterThan(3);
    jet.hurt(new Airframe(look.plan)); for (const m of hung) expect(m.visible).toBe(true);
  });

  it('loses its tail when the back breaks', () => {
    const f = hit({ fuselage: 1 }), z = SHAPES[kind].stern.z;
    // An engine beside the body stays, and so does the pod at the tip of a wing.
    expect(corners((a, b, c) => c > z + 0.8 && Math.abs(a) < SHAPES[kind].stern.wide && !look.torn(a, b, c, f))).toBe(0);
    expect(corners((a, b, c) => c < z - 0.8 && b < SHAPES[kind].fin.y[0] && look.torn(a, b, c, f))).toBe(0);
    expect(Math.max(...jet.shed.filter(s => s.mesh).map(s => s.size))).toBeGreaterThan(3);
  });

  it('throws off its pieces once', () => {
    const f = hit({ left: HARM[2] }); expect(jet.shed.splice(0).filter(s => s.mesh).length).toBeGreaterThan(0);
    jet.hurt(f); jet.hurt(undefined); jet.hurt(f); expect(jet.shed.length).toBe(0);
  });

  it('shows where rounds and splinters went in, close to its skin', () => {
    const f = new Airframe(look.plan); jet.hurt(f);
    for (const { at } of look.plan) f.round(v3(at[0], at[1] + 0.2, at[2]), v3(0.2, -0.6, 0.7), 0.05);
    f.burst(v3(3, -2, -7), 0.2, 0.02); expect(f.marks.length).toBe(look.plan.length + 14);
    for (let k = 0; k < 20; k++) jet.hurt(f);
    const { holes } = (jet as unknown as Inner).damage, box = new THREE.Box3().setFromBufferAttribute(whole[0].getAttribute('position') as THREE.BufferAttribute).expandByScalar(0.05), m = new THREE.Matrix4(), p = new THREE.Vector3();
    expect(holes.count).toBeGreaterThan(10);
    for (let i = 0; i < holes.count; i++) { holes.getMatrixAt(i, m); expect(box.containsPoint(p.setFromMatrixPosition(m))).toBe(true); }
  });
});

it('puts out the flame of a dead engine only', () => {
  const jet = new Su35(), f = new Airframe(SHAPES.su35.plan), flames = () => (jet as unknown as { flame: { group: THREE.Group } }).flame.group.children.filter(m => m.visible).map(m => Math.sign(m.position.x));
  jet.hurt(f); expect(flames()).toEqual([-1, -1, 1, 1]);
  f.harm('engine', 1); jet.hurt(f); expect(flames()).toEqual([1, 1]);
  f.harm('fuselage', 1); jet.hurt(f); expect(flames()).toEqual([]);
  jet.hurt(undefined); expect(flames().length).toBe(4);
});

it('blackens the one engine of an F-16 on both sides, and lets only the flag that is worn fall', () => {
  const f16 = lookOf(SHAPES.f16), f = new Airframe(SHAPES.f16.plan), soot = (x: number) => { let most = 0; f16.grime(x, -0.05, 6.8, f, k => { most = Math.max(most, k); }); return most; };
  expect(soot(-0.5)).toBe(0); f.harm('engine', HARM[2]); expect(soot(-0.5)).toBeGreaterThan(0.5); expect(soot(0.5)).toBeGreaterThan(0.5);
  // How much skin falls with the fins, with a flag and without any.
  const fall = (wear: (jet: F35) => void) => { const jet = new F35(), g = new Airframe(SHAPES.f35.plan); wear(jet); jet.hurt(g); g.harm('fuselage', 1); jet.hurt(g); return jet.shed.reduce((n, s) => n + (s.mesh ? s.mesh.geometry.getAttribute('position').count : 0), 0); };
  const bare = fall(j => { j.wear('norway'); (j as unknown as { flags: Record<string, THREE.Mesh> }).flags.norway.visible = false; }), norway = fall(j => j.wear('norway')), finland = fall(j => j.wear('finland')), both = fall(j => { for (const m of Object.values((j as unknown as { flags: Record<string, THREE.Mesh> }).flags)) m.visible = true; });
  expect(norway).toBeGreaterThan(bare); expect(finland).toBeGreaterThan(bare); expect(both - bare).toBe(norway - bare + finland - bare);
});

it('leaves the holes of a Tu-95 to its own account', () => {
  const f = airframe(); f.round(v3(0, 1, 0), v3(0, -1, 0), 0.1); f.burst(v3(0, 5, 0), 0.1, 0); expect(f.marks.length).toBe(0);
});
