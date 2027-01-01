import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { NEAR_BY, type Other, Rival } from '../src/audio/rival';
import { KIT, RATE } from '../src/audio/kit';
import { Su57 } from '../src/render/su57';
import { su35Surfaces } from '../src/render/surfaces';
import { v3 } from '../src/sim/math';
import { Shadow } from '../src/sim/shadow';
import { WINGS } from '../src/sim/vapour';

const jet = new Su57();
const middle = (m: THREE.Mesh) => { m.updateMatrixWorld(true); return new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()); };
const run = (open: Parameters<Su57['hatches']>[0], seconds = 2) => { for (let t = 0; t < seconds; t += 0.05) jet.hatches(open, 0.05); };

describe('the Su-57', () => {
  it('has the published size', () => {
    const s = jet.size(); expect(s.z).toBeGreaterThan(19.9); expect(s.z).toBeLessThan(20.3); expect(s.x).toBeGreaterThan(13.9); expect(s.x).toBeLessThan(14.3);
    // 4.6 m on its wheels
    const fin = new THREE.Box3().setFromObject(jet.parts.fin[0].mesh).max.y; expect(fin + 2.5).toBeGreaterThan(4.4); expect(fin + 2.5).toBeLessThan(4.8);
  });
  it('is the same on both sides, doors and all', () => {
    for (const [l, r] of [...Object.values(jet.parts), ...jet.doors.main, [jet.doors.side[0][0], jet.doors.side[1][1]], [jet.doors.side[0][1], jet.doors.side[1][0]]]) { const a = middle(l.mesh), b = middle(r.mesh); expect(a.x).toBeLessThan(0); expect(a.x).toBeCloseTo(-b.x, 1); expect(a.y).toBeCloseTo(b.y, 1); expect(a.z).toBeCloseTo(b.z, 1); }
  });
  it('swings every door down and outwards, and shuts it again', () => {
    const all = [...jet.doors.main, ...jet.doors.side].flat(), shut = all.map(d => middle(d.mesh)), low = (m: THREE.Mesh) => new THREE.Box3().setFromObject(m).min.y, flat = all.map(d => low(d.mesh));
    run({ main: true }); expect(jet.open).toEqual({ main: 1, side: 0 });
    for (const [k, d] of jet.doors.main.flat().entries()) { expect(low(d.mesh)).toBeLessThan(flat[k] - 0.3); expect(Math.abs(middle(d.mesh).x)).toBeGreaterThan(Math.abs(shut[k].x)); }
    run({ side: true }); expect(jet.open).toEqual({ main: 0, side: 1 });
    for (const [k, pair] of jet.doors.side.entries()) { const bay = (shut[4 + 2 * k].x + shut[5 + 2 * k].x) / 2; for (const [i, d] of pair.entries()) { expect(Math.abs(middle(d.mesh).x - bay)).toBeGreaterThan(Math.abs(shut[4 + 2 * k + i].x - bay) + 0.1); expect(Math.abs(new THREE.Box3().setFromObject(d.mesh).getCenter(new THREE.Vector3()).x)).toBeGreaterThan(2.1); } }
    run({}); all.forEach((d, k) => expect(middle(d.mesh).distanceTo(shut[k])).toBeLessThan(1e-6));
  });
  it('shows what is left in the bays, and nothing while they are shut', () => {
    const inner = jet as unknown as { inside: THREE.Group; stored: THREE.Object3D[] };
    expect(inner.inside.visible).toBe(false);
    run({ main: true, left: 2 }); expect(inner.inside.visible).toBe(true); expect(inner.stored.map(m => m.visible)).toEqual([true, true, false, false]); run({});
  });
  it('bends the front of its wing roots down and turns its whole fins', () => {
    const at = (k: 'root' | 'fin' | 'tail') => jet.parts[k].map(h => h.mesh.quaternion.clone()), before = { root: at('root'), fin: at('fin'), tail: at('tail') };
    for (let n = 0; n < 200; n++) jet.steer(su35Surfaces({ pitch: 1, roll: 0, yaw: 1, brake: false }), false, 0, 1 / 60);
    for (const k of ['root', 'fin', 'tail'] as const) at(k).forEach((q, i) => expect(q.angleTo(before[k][i]), k).toBeGreaterThan(0.1));
    const q = jet.parts.root[1].mesh.quaternion, nose = new THREE.Vector3(0, 0, -1).applyQuaternion(q); expect(nose.y).toBeLessThan(0);
  });
  it('draws its vapour from the tips of the real wings', () => { const w = WINGS.su57!, box = new THREE.Box3().setFromObject((jet as unknown as { body: THREE.Group }).body); expect(Math.abs(w.tip[0] - box.max.x)).toBeLessThan(0.1); });
  it('flies in its own mission as itself, with the doors of that moment', () => {
    const m = new Shadow(1), b = m.fighters[0]; expect(m.flies).toBe('su57'); expect(m.hatches(b)).toEqual({ main: false, side: false, left: m.jets[0].load });
    m.jets[0].doors = 3; expect(m.hatches(b).main).toBe(true); m.jets[0].doors = 0; m.jets[0].flank = 1; expect(m.hatches(b)).toMatchObject({ main: false, side: true });
  });
});

describe('the sound of another jet', () => {
  /** It comes from ahead and passes 80 m to the right; the listener flies towards it. */
  const pass = (own: number, his: number) => { const r = new Rival(), out: { z: number; roar: number; howl: number; side: number }[] = []; for (let t = 0; t < 14; t += 1 / 60) { const z = -3000 + (own + his) * t, j: Other = { pos: v3(80, 0, z - own * t), vel: v3(0, 0, his), power: 1, flame: false }; out.push({ z, ...r.hear(t, j, v3(0, 0, -own * t), v3(0, 0, -own), v3(1, 0, 0)) }); } return out; };
  it('roars behind you, never ahead, and only close by', () => {
    for (const [own, his] of [[100, 120], [220, 250]]) {
      const all = pass(own, his), top = all.reduce((a, b) => b.roar > a.roar ? b : a);
      expect(top.z).toBeGreaterThan(0); expect(top.roar).toBeGreaterThan(0.3); expect(top.side).toBeGreaterThan(0);
      for (const h of all.filter(h => Math.abs(h.z) > NEAR_BY)) expect(h.roar).toBe(0);
    }
    // Faster together than sound: nothing warns you.
    for (const h of pass(220, 250).filter(h => h.z < -50)) expect(h.roar + h.howl).toBeLessThan(0.01);
  });
  it('is deeper than your own engine', () => {
    const share = (b: Float32Array, hz: number) => { const k = 1 - Math.exp(-2 * Math.PI * hz / RATE); let low = 0, up = 0, all = 0; for (const v of b) { low += k * (v - low); up += (v - low) ** 2; all += v * v; } return up / all; };
    expect(share(KIT.twin.make()[0], 300)).toBeLessThan(share(KIT.roar.make()[0], 300));
    expect(share(KIT.howl.make()[0], 1000)).toBeLessThan(share(KIT.whine.make()[0], 1000));
  });
});
