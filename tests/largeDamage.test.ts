import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Shed } from '../src/render/debris';
import { CargoJet, GlobalEye } from '../src/render/globaleye';
import { Gunship } from '../src/render/gunship';
import { Hind } from '../src/render/hind';
import { type Hurt, gash } from '../src/render/jetDamage';
import { CRAFT, type Large, lookOf } from '../src/render/largeDamage';
import { Helicopter } from '../src/render/ships';
import { Tp84 } from '../src/render/tp84';
import { Airframe, type Part, type State } from '../src/sim/airframe';
import { v3 } from '../src/sim/math';

interface Craft { group: THREE.Group; shed: Shed[]; hurt(f?: Airframe): void }
interface Inner { damage: { meshes: THREE.Mesh[]; holes: THREE.InstancedMesh } }
const ALL: Record<Large, () => Craft> = { tp84: () => new Tp84(), globaleye: () => new GlobalEye(), cargojet: () => new CargoJet(), gunship: () => new Gunship(), hind: () => new Hind(), helo: () => new Helicopter() };
const HARM = [0, 0.45, 0.75], [A, B, C] = [0, 1, 2].map(() => new THREE.Vector3());

describe.each(Object.keys(ALL) as Large[])('damage to a %s', kind => {
  const craft = ALL[kind](), look = lookOf(CRAFT[kind]), { meshes } = (craft as unknown as Inner).damage, whole = meshes.map(m => m.geometry), large = ['tp84', 'globaleye', 'cargojet'].includes(kind);
  /** One that has been seen whole, and then loses these parts. */
  const hit = (parts: Partial<Record<Part, number>>) => { const f = new Airframe(look.plan); craft.hurt(f); craft.shed.length = 0; for (const [p, k] of Object.entries(parts)) f.harm(p as Part, k); craft.hurt(f); return f; };
  /** Each triangle of the skin as it is now: its middle and its size. */
  const each = (see: (x: number, y: number, z: number, size: number) => void) => { for (const m of meshes) { const p = m.geometry.getAttribute('position'), o = m.position; for (let i = 0; i < p.count; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2); const x = (A.x + B.x + C.x) / 3 + o.x, y = (A.y + B.y + C.y) / 3 + o.y, z = (A.z + B.z + C.z) / 3 + o.z; see(x, y, z, B.sub(A).cross(C.sub(A)).length() / 2); } } };
  const skin = (is: (x: number, y: number, z: number) => boolean = () => true) => { let all = 0; each((x, y, z, size) => { if (is(x, y, z)) all += size; }); return all; };
  const full = skin();

  it('leaves it exactly as it was while nothing has hit it', () => {
    craft.hurt(undefined); craft.hurt(new Airframe(look.plan));
    meshes.forEach((m, i) => expect(m.geometry).toBe(whole[i])); expect(craft.shed.length).toBe(0);
  });

  it('shows every part that is hit, and more once it has failed', () => {
    const open = (h: Hurt) => skin((x, y, z) => gash(look.tears, x, y, z, h) > 0.05);
    for (const { part } of look.plan) {
      const seen = ([1, 2] as State[]).map(s => { const f = hit({ [part]: HARM[s] }); expect(f.state(part)).toBe(s); return open(f) + Math.max(0, full - skin()); });
      expect(seen[0], part).toBeGreaterThan(large ? 0.4 : 0.06); expect(seen[1], part).toBeGreaterThan(seen[0] * 1.4);
    }
  });

  it('looks the same however it got there', () => {
    const now = () => meshes.map(m => [...m.geometry.getAttribute('position').array]), apart = (a: ReturnType<typeof now>, b: ReturnType<typeof now>) => Math.max(...a.map((p, n) => p.reduce((most, v, i) => Math.max(most, Math.abs(v - b[n][i])), 0)));
    hit({ left: HARM[2], engine: HARM[1], tail: HARM[2] }); const at = now();
    hit({ fuselage: HARM[2], electrics: HARM[1] }); expect(apart(now(), at)).toBeGreaterThan(0.05);
    const g = new Airframe(look.plan); craft.hurt(g); g.harm('tail', HARM[1]); craft.hurt(g); g.harm('left', HARM[2]); craft.hurt(g); g.harm('tail', 0.3); g.harm('engine', HARM[1]); craft.hurt(g);
    expect(apart(now(), at)).toBe(0);
  });

  it('loses a wing with all that hangs on it, and keeps the other one', () => {
    const { root, zone, rows } = CRAFT[kind].wing, slack = CRAFT[kind].edge, far = rows[rows.length - 1][0], on = (sign: number) => skin((x, y, z) => x * sign > root + slack && x * sign < far + 1 && zone(x * sign, y, z));
    const body = () => skin(x => x < root - slack);
    craft.hurt(undefined); const before = on(1), kept = body(); expect(before).toBeGreaterThan(1);
    const f = hit({ right: 1 }); expect(f.lost).toBe('right');
    expect(on(1)).toBe(0); expect(on(-1)).toBeGreaterThan(before * 0.95);
    const wing = craft.shed.filter(s => s.mesh && s.at.x > root); expect(Math.max(...wing.map(s => s.size))).toBeGreaterThan(large ? 9 : 1.5);
    // The body itself stays. Dented edges may measure a little more or less.
    expect(Math.abs(body() / kept - 1)).toBeLessThan(0.01);
  });

  it('loses its tail when the back breaks', () => {
    hit({ fuselage: 1 }); const { z } = CRAFT[kind].stern, slack = CRAFT[kind].edge;
    expect(skin((_, __, c) => c > z + slack)).toBe(0);
    const ahead = (_: number, __: number, c: number) => c < z - slack, now = skin(ahead); craft.hurt(undefined); expect(now).toBeGreaterThan(skin(ahead) * 0.97);
    hit({ fuselage: 1 }); expect(Math.max(...craft.shed.filter(s => s.mesh).map(s => s.size))).toBeGreaterThan(large ? 6 : 3);
  });

  it('throws off its pieces once', () => {
    const f = hit({ tail: HARM[2] }); expect(craft.shed.splice(0).filter(s => s.mesh).length).toBeGreaterThan(0);
    craft.hurt(f); craft.hurt(undefined); craft.hurt(f); expect(craft.shed.length).toBe(0);
  });

  it('shows where rounds went in, close to its skin', () => {
    const f = new Airframe(look.plan); craft.hurt(f);
    for (const { at } of look.plan) f.round(v3(at[0], at[1] + 0.2, at[2]), v3(0.2, -0.6, 0.7), 0.05);
    expect(f.marks.length).toBe(look.plan.length);
    for (let k = 0; k < 12; k++) craft.hurt(f);
    const { holes } = (craft as unknown as Inner).damage, box = new THREE.Box3().setFromBufferAttribute(whole[0].getAttribute('position') as THREE.BufferAttribute).expandByScalar(0.05), m = new THREE.Matrix4(), p = new THREE.Vector3();
    expect(holes.count).toBeGreaterThan(look.plan.length / 2);
    for (let i = 0; i < holes.count; i++) { holes.getMatrixAt(i, m); expect(box.containsPoint(p.setFromMatrixPosition(m))).toBe(true); }
  });
});

it('stops the propellers of the dead engines of a Tp 84 only', () => {
  const plane = new Tp84(), f = new Airframe(CRAFT.tp84.plan), { props } = plane as unknown as { props: THREE.Mesh[] }, turning = () => { const was = props.map(p => p.rotation.z); time += 0.05; plane.update(time); return props.map((p, i) => p.rotation.z !== was[i]); };
  let time = 5; plane.hurt(f); plane.update(time); expect(turning()).toEqual([true, true, true, true]);
  f.harm('engine', HARM[2]); plane.hurt(f); expect(turning()).toEqual(props.map(p => p.position.x > 0));
  plane.hurt(undefined); expect(turning()).toEqual([true, true, true, true]);
});
