import { describe, expect, it } from 'vitest';
import { EYES, Eyes, type Sight } from '../src/cockpit/eyes';
import { SILL, overSill } from '../src/cockpit/head';
import { v3 } from '../src/sim/math';

const ME = v3(0, 3000, 0), NOSE = v3(0, 0, -1);
/** A target this many degrees off the nose, to the right, or above. */
const at = (deg: number, range = 2000, key: Sight['key'] = 1, up = false, place = false): Sight => {
  const a = deg * Math.PI / 180, off = Math.sin(a) * range;
  return { key, place, at: v3(up ? 0 : off, 3000 + (up ? off : 0), -Math.cos(a) * range) };
};
const see = (e: Eyes, s: Sight | null) => e.update(s, ME, NOSE, v3(0, 1, 0));

describe('following the target with the eyes', () => {
  it('does nothing until it is switched on, and stops when it is switched off', () => {
    const e = new Eyes(); expect(see(e, at(90))).toBe(false);
    e.start(at(90)); expect(see(e, at(90))).toBe(true);
    e.stop(); expect(see(e, at(90))).toBe(false);
  });
  it('stays on from one target to the next', () => {
    const e = new Eyes(); e.start(at(90)); see(e, at(90));
    expect(see(e, null)).toBe(false); expect(e.on).toBe(true);
    expect(see(e, at(120, 3000, 2))).toBe(true);
  });
  it('can be switched on before there is a target', () => {
    const e = new Eyes(); e.start(null);
    expect(see(e, null)).toBe(false); expect(see(e, at(60))).toBe(true);
  });
  it('looks ahead through the head-up display when the target is in front, without nodding at the edge', () => {
    for (const up of [false, true]) {
      const e = new Eyes(), mid = (EYES.enter + EYES.leave) / 2; e.start(at(60, 2000, 1, up));
      expect([60, mid, EYES.enter - 1, mid, EYES.leave + 1, mid].map(d => see(e, at(d, 2000, 1, up)))).toEqual([true, true, false, false, true, true]);
    }
  });
  it('looks ahead while the floor of the cockpit hides the target', () => {
    const e = new Eyes(), below = (deg: number): Sight => ({ key: 1, place: false, at: v3(Math.cos(deg * Math.PI / 180) * 2000, 3000 - Math.sin(deg * Math.PI / 180) * 2000, 0) }), mid = (EYES.clear + EYES.under) / 2;
    e.start(below(20));
    expect([20, mid, 80, 90, mid, 20].map(d => see(e, below(d)))).toEqual([true, true, false, false, false, true]);
    expect(e.update(below(80), ME, NOSE, null)).toBe(true);
  });
  it('never looks down into the cockpit, but still to the right side', () => {
    for (const x of [-1, 1]) {
      const d = overSill(v3(x, -1, 0));
      expect(Math.asin(d.y)).toBeCloseTo(SILL); expect(Math.sign(d.x)).toBe(x); expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1);
    }
    expect(overSill(v3(1, 0.5, 0))).toEqual(v3(1, 0.5, 0));
    expect(overSill(v3(0, -1, 0)).z).toBeLessThan(0);
  });
  it('leaves distant targets and places alone, unless the player asked for that one', () => {
    const e = new Eyes(); e.start(at(90, 60000));
    expect(see(e, at(90, 60000))).toBe(true);
    expect(see(e, at(90, 60000, 2))).toBe(false);
    expect(see(e, at(90, 60000))).toBe(false);
    expect(see(e, at(90, 5000, 'FLY TO', false, true))).toBe(false);
    expect(see(e, at(90, EYES.near - 100, 2))).toBe(true);
    expect(see(e, at(90, EYES.near + 100, 2))).toBe(true);
    expect(see(e, at(90, EYES.far + 100, 2))).toBe(false);
    const p = new Eyes(), place = at(90, 60000, 'FLY TO', false, true); p.start(place); expect(see(p, place)).toBe(true);
  });
});
