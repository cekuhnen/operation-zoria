import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Gripen } from '../src/render/gripen';
import { STEP, createFlight } from '../src/sim/flight';
import { GUN_SMOKE, GunSmoke, drawn } from '../src/sim/gunSmoke';
import { type Vec3, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { type Bullet, MUZZLE, Weapons, muzzle } from '../src/sim/weapons';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
/** A jet that flies straight on and fires. */
function flying() {
  const s = createFlight('air'), w = new Weapons();
  Object.assign(s, { pos: v3(0, 3000, 0), vel: v3(0, 0, -200), att: fromHeadingPitch(0, 0), onGround: false });
  return { s, w, go: () => { s.pos = v3(s.pos.x, s.pos.y, s.pos.z - 200 * STEP); w.step(s, [], -1, STEP); } };
}

describe('the cannon', () => {
  it('sits low on the left side of the jet, in the groove of the model', () => {
    expect(MUZZLE.x).toBeLessThan(-0.4); expect(MUZZLE.y).toBeLessThan(-0.8);
    const jet = new Gripen(); jet.group.updateMatrixWorld(true);
    const skin = jet.group.children[0], look = (x: number, from: number, way: number) => new THREE.Raycaster(new THREE.Vector3(x, MUZZLE.y, from), new THREE.Vector3(0, 0, way)).intersectObject(skin, false)[0];
    // Looking back along the bore from far ahead, the first thing is the barrel: nothing stands in the way of the rounds.
    expect(look(MUZZLE.x, -20, 1).point.z).toBeGreaterThan(MUZZLE.z - 0.02);
    expect(look(MUZZLE.x, -20, 1).point.z).toBeLessThan(MUZZLE.z + 0.15);
  });
  it('fires from its muzzle, and the streak begins there', () => {
    const { s, w, go } = flying();
    w.trigger = true; go();
    const b = w.bullets[0], m = muzzle(s), d = drawn(b, 0, v3(0, 0, -200 * STEP));
    expect(m.x).toBeCloseTo(MUZZLE.x);
    // Its tail, seen from the moving jet
    const tail = v3(d.pos.x - d.vel.x * d.age, d.pos.y - d.vel.y * d.age, d.pos.z - (d.vel.z + 200) * d.age);
    expect(len(sub(tail, m))).toBeLessThan(0.05);
  });
});

describe('smoke behind the rounds', () => {
  it('reaches from the muzzle to the round, hangs in the air after it and then goes', () => {
    const { s, w, go } = flying(), smoke = new GunSmoke();
    w.trigger = true; go(); w.trigger = false;
    const from = muzzle(s), b = w.bullets[0]; smoke.step(w.bullets, STEP);
    for (let i = 0; i < 30; i++) { go(); smoke.step(w.bullets, STEP); }
    const [line] = smoke.show();
    expect(smoke.show()).toHaveLength(1);
    expect(len(sub(line[0], from))).toBeLessThan(0.05); expect(len(sub(line.at(-1)!, b.pos))).toBeLessThan(0.01);
    for (let i = 1; i < line.length; i++) expect(line[i].age).toBeLessThanOrEqual(line[i - 1].age);
    // It struck something: no longer flying, but the smoke is still there.
    const end = { ...b.pos };
    smoke.step([], STEP);
    expect(len(sub(smoke.show()[0].at(-1)!, end))).toBeLessThan(0.01);
    for (let t = 0; t < GUN_SMOKE.life + 0.1; t += STEP) smoke.step([], STEP);
    expect(smoke.show()).toHaveLength(0);
  });
  it('follows one round in three, however long they fly', () => {
    const { w, go } = flying(), smoke = new GunSmoke();
    w.trigger = true;
    for (let i = 0; i < 40; i++) { go(); smoke.step(w.bullets, STEP); }
    expect(w.bullets.length).toBeGreaterThan(12);
    expect(smoke.show()).toHaveLength(Math.ceil(w.bullets.length / GUN_SMOKE.among));
  });
  it('comes from the rounds that glow, one in three of each gun', () => {
    const smoke = new GunSmoke(), round = (mate?: number): Bullet => ({ pos: v3(0, 1000, 0), vel: v3(0, 0, -1200), age: STEP, ...(mate ? { mate } : {}) });
    const you: Bullet[] = [], two: Bullet[] = [], three: Bullet[] = [], foe: Bullet[] = [];
    // All of them fire in the same moments.
    for (let i = 0; i < 9; i++) { you.push(round()); two.push(round(2)); three.push(round(3)); foe.push(round()); smoke.step([...you, ...two, ...three], STEP, foe); }
    for (const gun of [you, two, three, foe]) expect(gun.map(b => smoke.glows(b))).toEqual([true, false, false, true, false, false, true, false, false]);
    expect(smoke.show()).toHaveLength(12);
  });
  it('keeps no more than a burst needs', () => {
    const smoke = new GunSmoke(), all: Bullet[] = [];
    for (let i = 0; i < 600; i++) {
      if (i % 2 === 0) all.push({ pos: v3(0, 1000, 0), vel: v3(0, 0, -1200), age: 0 });
      for (const b of all) { b.age += STEP; b.pos = v3(0, 1000, b.pos.z - 1200 * STEP); }
      while (all.length && all[0].age > 1.8) all.shift();
      smoke.step(all, STEP);
    }
    expect(smoke.show().reduce((n, l) => n + l.length, 0)).toBeLessThan(2200);
  });
});
