import { describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { type Vec3, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { type Target, Weapons, leadDirection, leadPath, travel } from '../src/sim/weapons';

const G = 9.81, SPEED = 220;
const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

/** A fighter crossing ahead that holds a level turn of so many G, and you flying straight behind it. */
function scene(range: number, g: number, tilt = 0) {
  const s = createFlight('air'), w = new Weapons(undefined, { assist: 0, bend: 0 });
  Object.assign(s, { pos: v3(0, 3000, 0), vel: v3(0, 0, -200), att: fromHeadingPitch(0, 0) });
  const t: Target = { pos: v3(0, 3000, -range), vel: v3(0, 0, 0) }, rate = g * G / SPEED;
  let a = 0.4;
  const place = () => { t.vel = v3(Math.sin(a) * SPEED * Math.cos(tilt), Math.sin(a) * SPEED * Math.sin(tilt), -Math.cos(a) * SPEED); };
  place();
  const go = (seconds: number) => {
    let hits = 0;
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      a += rate * STEP; place();
      t.pos = v3(t.pos.x + t.vel.x * STEP, t.pos.y + t.vel.y * STEP, t.pos.z + t.vel.z * STEP);
      s.pos = v3(s.pos.x, s.pos.y, s.pos.z + s.vel.z * STEP);
      hits += w.step(s, [t], 0, STEP).length;
    }
    return hits;
  };
  return { s, w, t, go };
}
/** Share of a short burst that hits when the nose is held on this mark. */
function burst(range: number, g: number, tilt: number, turning: boolean) {
  const { s, w, t, go } = scene(range, g, tilt);
  go(0.8);
  let hits = 0;
  w.trigger = true;
  for (let i = 0; i < 18; i++) { const l = leadDirection(s, turning ? w.led(t) : t); s.att = fromHeadingPitch(Math.atan2(l.x, -l.z), Math.asin(l.y)); hits += go(STEP); }
  w.trigger = false;
  return (hits + go(2)) / w.used.rounds;
}

describe('gunsight', () => {
  it('meets a fighter that turns hard, where a sight that ignores the turn misses', () => {
    for (const tilt of [0, 0.9]) for (const range of [500, 700, 900]) {
      const now = burst(range, 7, tilt, true), old = burst(range, 7, tilt, false);
      console.log(`${range} m, 7 G, plane ${tilt}: with the turn ${now.toFixed(2)}, without ${old.toFixed(2)}`);
      expect(now).toBeGreaterThan(0.6);
      expect(old).toBeLessThan(0.1);
    }
  });
  it('still hits a fighter that flies straight', () => { for (const range of [500, 900]) expect(burst(range, 0, 0, true)).toBeGreaterThan(0.6); });
  it('foresees a steady turn along its arc', () => {
    const rate = 7 * G / SPEED, r = SPEED / rate, p = travel({ pos: v3(), vel: v3(0, 0, -SPEED), acc: v3(7 * G, 0, 0) }, 1.5);
    expect(len(sub(p, v3(r * (1 - Math.cos(rate * 1.5)), 0, -r * Math.sin(rate * 1.5))))).toBeLessThan(0.01);
  });
  it('draws a path from the target to the aim point, bent only when the target turns', () => {
    const bend = (g: number) => {
      const { s, w, t, go } = scene(700, g);
      go(0.8);
      const path = leadPath(s, w.led(t)), a = path[0], b = path[path.length - 1], m = path[path.length / 2 | 0], lead = leadDirection(s, w.led(t));
      expect(len(sub(b, lead))).toBeLessThan(1e-9);
      const to = sub(t.pos, s.pos), d = len(to);
      expect(len(sub(a, v3(to.x / d, to.y / d, to.z / d)))).toBeLessThan(0.01);
      return len(sub(m, v3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)));
    };
    expect(bend(7)).toBeGreaterThan(3 * bend(0));
  });
  it('forgets the turn when you change the target', () => {
    const { s, w, t, go } = scene(700, 7);
    go(0.8);
    expect(len(w.led(t).acc!)).toBeGreaterThan(6 * G);
    w.step(s, [null, { pos: v3(300, 3000, -900), vel: v3(0, 0, -200) }], 1, STEP);
    expect(len(w.led(t).acc!)).toBe(0);
  });
});
