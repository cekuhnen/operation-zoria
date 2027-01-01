import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Debris } from '../src/render/debris';
import { Gripen } from '../src/render/gripen';
import type { Standing } from '../src/render/standing';
import { MockSu34, Su34 } from '../src/render/su34';
import { Su35 } from '../src/render/su35';
import { Airfield } from '../src/sim/airfield';
import { Airframe, GRIPEN, PARKED, type Part, type Plan, SU34, SU35 } from '../src/sim/airframe';
import { v3 } from '../src/sim/math';
import { parkedLook } from '../src/sim/parked';
import { Structures } from '../src/sim/structures';
import { useRegion } from './heights';

const whole = (f: Airframe) => f.plan.every(s => f.state(s.part) === 0), none = { patch() {} };

describe('how a parked jet looks', () => {
  it('shows each hit where it went in, and nothing before', () => {
    const f = new Airframe(PARKED), see = () => parkedLook(f, SU34, false);
    expect(see().whole).toBe(true); expect(see()).toBe(see());
    f.round(v3(-4.4, 1, -2), v3(0, -1, 0.2), 0.12);
    expect(see().whole).toBe(false); expect(whole(see())).toBe(true); expect(see().marks.length).toBe(1);
    f.harm('left', 0.4); expect(see().faults).toEqual(['left']);
    f.harm('electrics', 0.45); expect(see().state('electrics')).toBe(1); expect(see().state('right')).toBe(0);
  });
  it('shows a hit on the engine on the side where it was', () => {
    for (const [x, hit, other] of [[-1.4, 'engine', 'engine2'], [1.4, 'engine2', 'engine']] as const) {
      const f = new Airframe(PARKED); for (let i = 0; i < 4; i++) f.round(v3(x, 1, -7), v3(0, -1, 0), 0.12);
      const see = parkedLook(f, SU35, false); expect(see.state(hit)).toBe(1); expect(see.state(other)).toBe(0);
    }
    const f = new Airframe(PARKED); f.harm('engine', 0.5); expect(parkedLook(f, PARKED, false).state('engine')).toBe(1);
  });
  it('breaks where it was hit worst when it blows up', () => {
    const lost = (plan: Plan, as: Plan, p?: Part) => { const f = new Airframe(plan); if (p) f.harm(p, 0.8); const see = parkedLook(f, as, true); expect(see.plan.every(s => see.state(s.part) > 0)).toBe(true); return see.lost; };
    expect([lost(PARKED, SU34, 'left'), lost(PARKED, SU34, 'right'), lost(PARKED, SU34, 'warhead'), lost(PARKED, SU34, 'engine'), lost(PARKED, SU34, 'electrics'), lost(PARKED, SU34)]).toEqual(['left', 'right', 'fuselage', 'fuselage', null, null]);
    expect([lost(GRIPEN, GRIPEN, 'right'), lost(GRIPEN, GRIPEN, 'fuel'), lost(PARKED, PARKED, 'left')]).toEqual(['right', 'fuselage', 'left']);
  });
  it('never changes what the mission counts', () => {
    const f = new Airframe(PARKED); f.harm('left', 0.5); const was = PARKED.map(s => f.condition(s.part));
    parkedLook(f, SU34, true); parkedLook(f, SU34, false); expect(PARKED.map(s => f.condition(s.part))).toEqual(was); expect(f.lost).toBeNull();
  });
});

const JETS: [string, () => Standing | Su35, Plan][] = [['su34', () => new Su34(), SU34], ['su35', () => new Su35(), SU35], ['mocksu34', () => new MockSu34(), PARKED]];
describe.each(JETS)('a parked %s', (_, make, plan) => {
  const jet = make(), { meshes } = (jet as unknown as { damage: { meshes: THREE.Mesh[] } }).damage, clean = meshes.map(m => m.geometry);
  const show = (f: Airframe | undefined, gone = false) => { jet.hurt(f && parkedLook(f, plan, gone), gone); jet.update(0, gone, true, false, true); };
  /** Square metres of skin that are left. */
  const skin = () => { const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let all = 0; for (const m of meshes) { const p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); all += b.sub(a).cross(c.sub(a)).length() / 2; } } return all; };
  const tall = () => { jet.group.updateMatrixWorld(true); return new THREE.Box3().setFromObject(meshes[0], true); };
  const full = skin();

  it('loses skin wherever it is hit', () => {
    for (const { part } of PARKED) {
      const f = new Airframe(PARKED); show(f); meshes.forEach((m, i) => expect(m.geometry).toBe(clean[i]));
      f.harm(part, 0.5); show(f);
      // Over its bombs the skin is only torn open, and nothing falls.
      if (part !== 'warhead' || plan === PARKED) { expect(full - skin(), part).toBeGreaterThan(0.1); expect(jet.shed.splice(0).some(s => s.mesh), part).toBe(true); } else expect(meshes[0].geometry).not.toBe(clean[0]);
      jet.shed.length = 0;
    }
  });
  it('lies there in pieces when it has blown up, and the next one is whole', () => {
    const f = new Airframe(PARKED); show(f); f.harm('left', 0.8); show(f, true);
    const box = tall();
    expect(full - skin()).toBeGreaterThan(8); expect(box.min.y).toBeLessThan(-2); expect(jet.shed.splice(0).filter(s => s.mesh).length).toBeGreaterThan(2);
    show(new Airframe(PARKED)); expect(skin()).toBeCloseTo(full, 3); expect(tall().max.y).toBeGreaterThan(box.max.y);
  });
  it('tears in the same places whether it lies there or still stands', () => {
    const f = new Airframe(PARKED), g = new Airframe(PARKED); show(f); f.harm('left', 0.8); show(f, true); const first = skin();
    show(g); g.harm('right', 0.8); show(g, true); show(f, true); expect(skin()).toBeCloseTo(first, 3); jet.shed.length = 0;
  });
});

describe('pieces of a jet on the ground', () => {
  it('drop beside it and stay there', () => {
    const jet = new Su34(), f = new Airframe(PARKED), d = new Debris(), pos = v3(0, 302.4, 0), turn = new THREE.Quaternion(), eye = new THREE.Vector3(20, 305, 0), ground = { y: 300, burnt: true };
    jet.hurt(parkedLook(f, SU34, false)); d.take('a', pos, turn, jet.shed, 0, ground); f.harm('left', 0.8); jet.hurt(parkedLook(f, SU34, true), true); d.take('a', pos, turn, jet.shed, 0.1, ground);
    expect(d.count.large).toBeGreaterThan(3);
    for (let t = 0.1; t < 60; t += 1 / 30) d.update(t, eye);
    expect(d.count.large).toBeGreaterThan(2); expect(d.count.small).toBe(0);
    for (const m of d.group.children.filter(c => c instanceof THREE.Mesh && !(c instanceof THREE.InstancedMesh))) { const b = new THREE.Box3().setFromObject(m); expect(b.min.y + eye.y).toBeGreaterThan(299); expect(b.min.y + eye.y).toBeLessThan(300.6); expect(m.position.clone().add(eye).setY(0).length()).toBeLessThan(40); }
    d.update(0, eye); expect(d.count.large).toBe(0);
  });
  it('are never too many, and the large ones stay', () => {
    const d = new Debris(), turn = new THREE.Quaternion(), eye = new THREE.Vector3(0, 320, 100);
    for (let k = 0; k < 7; k++) {
      const jet = new MockSu34(), f = new Airframe(PARKED), pos = v3(k * 92, 302.4, 0), ground = { y: 300, burnt: true };
      jet.hurt(parkedLook(f, PARKED, false)); f.harm('left', 0.8); jet.hurt(parkedLook(f, PARKED, true), true); d.take(`m${k}`, pos, turn, jet.shed, k, ground); d.update(k, eye);
    }
    for (let t = 7; t < 40; t += 1 / 20) d.update(t, eye);
    const wide = d.group.children.filter(c => c instanceof THREE.Mesh && !(c instanceof THREE.InstancedMesh)).map(c => { c.updateMatrixWorld(); return new THREE.Box3().setFromObject(c).getSize(new THREE.Vector3()).length(); });
    expect(wide.length).toBeLessThanOrEqual(50); expect(wide.filter(w => w > 5).length).toBeGreaterThanOrEqual(7);
  });
});

describe('the Gripens at home', () => {
  const field = () => { useRegion('gotland'); const s = new Structures(none); return { s, b: s.list.find(q => q.jet === 0)! }; };
  it('take each round where it went in, and lose nothing large while they stand', () => {
    const { s, b } = field(), { x, y, z } = b.pos;
    const jet = new Gripen(); jet.hurt(parkedLook(b.frame!, GRIPEN, false));
    // This one stands with its nose to the west, so its wings point north and south.
    for (let i = 0; i < 9; i++) s.meet(v3(x + 3, y + 9, z + 2.8), v3(x + 3, y, z + 2.8))!.hit!(v3(x + 3, y + 2.5, z + 2.8));
    expect(b.since).toBeNull(); expect(b.frame!.faults[0]).toBe('left'); expect(b.frame!.lost).toBeNull(); expect(b.frame!.marks.length).toBe(9);
    expect(jet.shed.length).toBe(0); jet.hurt(parkedLook(b.frame!, GRIPEN, false)); expect(jet.shed.length).toBeGreaterThan(0);
  });
  it('are marked by a bomb beside them', () => {
    const { s, b } = field(); s.blast(v3(b.pos.x, b.pos.y, b.pos.z + 11), 20);
    expect(b.left).toBeLessThan(1); expect(b.frame!.whole).toBe(false); expect(b.frame!.marks.length).toBeGreaterThan(5);
  });
});

describe('an Su-35 that takes off with holes in it', () => {
  const m = () => { useRegion('border'); return new Airfield(4); };
  it('keeps them in the air, and one that was not hit is as new', () => {
    const a = m(), t = a.alerts[0], s = a['scramble'];
    t.frame.harm('left', 0.45); t.frame.pepper(v3(-4, 0, 0));
    s.off(0, t.pos, v3(0, 0, -80), parkedLook(t.frame, SU35, false));
    expect(s.fighters[0].frame.faults).toEqual(['left']); expect(s.fighters[0].frame.marks.length).toBeGreaterThan(5);
    const b = m(); b['scramble'].off(0, b.alerts[0].pos, v3(0, 0, -80), parkedLook(b.alerts[0].frame, SU35, false)); expect(b['scramble'].fighters[0].frame.whole).toBe(true);
  });
});
