import { describe, expect, it } from 'vitest';
import { Passing } from '../src/audio/passing';
import { BARRIER, Barrier, soundSpeed } from '../src/sim/barrier';
import { STEP, createFlight, step } from '../src/sim/flight';
import { len, v3 } from '../src/sim/math';
import { type Flyer, Vapour } from '../src/sim/vapour';

/** Speeds up evenly from one Mach number to another, and stays there. */
function through(from: number, to: number, seconds: number, after = 0) {
  const b = new Barrier(), much: number[] = []; let passed = 0;
  for (let t = 0; t < seconds + after; t += STEP) { if (b.step(from + (to - from) * Math.min(1, t / seconds), STEP)) passed++; much.push(b.much); }
  return { b, much, passed };
}
const FULL = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: true, brake: false, gear: false };

describe('the speed of sound', () => {
  it('is slower in the cold air high up', () => { expect(soundSpeed(0)).toBeCloseTo(340, 0); expect(soundSpeed(8000)).toBeCloseTo(308, 0); });
  it('is passed once, with the cloud at its fullest', () => {
    const { much, passed } = through(0.9, 1.2, 12);
    expect(passed).toBe(1); expect(Math.max(...much)).toBeGreaterThan(0.95); expect(much[0]).toBe(0); expect(much.at(-1)).toBe(0);
  });
  it('shows nothing below it', () => { const { much, passed } = through(0.5, 0.98, 10); expect(passed).toBe(0); expect(Math.max(...much)).toBe(0); });
  it('lets the cloud go even if the jet gets no faster', () => { expect(through(0.95, 1.01, 3, 10).much.at(-1)).toBe(0); });
  it('does not boom again while the speed trembles around it, only after real slowing', () => {
    const { b } = through(0.95, 1.01, 3); let n = 0;
    for (let i = 0; i < 600; i++) if (b.step(1 + 0.015 * Math.sin(i / 9), STEP)) n++;
    expect(n).toBe(0);
    b.step(BARRIER.ready - 0.01, STEP); expect(b.step(1.001, STEP)).toBe(true);
  });
  it('was passed long ago by a jet that is already fast when first seen', () => { const b = new Barrier(); expect(b.step(1.02, STEP)).toBe(false); expect(b.much).toBe(0); });
  it('is within reach of the Gripen low down, and the cloud stands for some seconds', () => {
    const s = createFlight('air'); s.pos.y = 500; s.vel = v3(0, 0, -300); s.fuel = 1500;
    const b = new Barrier(); let passed = 0, seen = 0;
    for (let t = 0; t < 45; t += STEP) { step(s, FULL); if (b.step(len(s.vel) / soundSpeed(s.pos.y), STEP)) passed++; if (b.much > 0.5) seen += STEP; }
    expect(passed).toBe(1); expect(seen).toBeGreaterThan(3); expect(seen).toBeLessThan(10);
  });
});

/** Speeds up in level flight at this height; what is shown at its fullest. */
function cone(height: number, damp: number, more: Partial<Flyer> = {}) {
  const v = new Vapour(), c = soundSpeed(height); let z = 0, top = 0;
  for (let t = 0; t < 8; t += STEP) {
    const f: Flyer = { key: 'you', kind: 'gripen', pos: v3(0, height, z), att: { x: 0, y: 0, z: 0, w: 1 }, ...more };
    v.step([f], STEP, () => damp); z -= c * (0.94 + 0.02 * t) * STEP;
    const [one] = v.show([f], 1).cones ?? []; if (one) top = Math.max(top, one.much);
  }
  return { top, end: v.show([], 1).cones };
}
describe('the cloud at the speed of sound', () => {
  it('is full in damp air and still there in dry air', () => { expect(cone(300, 1).top).toBeGreaterThan(0.9); expect(cone(9000, 0).top).toBeGreaterThan(0.4); expect(cone(9000, 0).top).toBeLessThan(0.6); });
  it('holds for other fighters too, but not for wrecks', () => { for (const kind of ['su35', 'su57', 'mig29', 'redmig29', 'mig31', 'su34']) expect(cone(300, 1, { key: 'x', kind }).top, kind).toBeGreaterThan(0.9); expect(cone(300, 1, { dead: true }).top).toBe(0); });
});

describe('the boom from the ground', () => {
  /** Straight past someone who stands 29 m beside the way. */
  const past = (speed: number) => { const p = new Passing(), out: number[] = []; for (let t = 0; t < 3; t += STEP) { const x = speed * t - 400; if (p.hear(t, v3(x, 500, 0), v3(speed, 0, 0), v3(0, 500, 29)).boom) out.push(x); } return out; };
  it('comes once, just after a jet faster than sound has passed', () => { for (const speed of [345, 360, 420]) { const all = past(speed); expect(all, `${speed}`).toHaveLength(1); expect(all[0]).toBeGreaterThan(0); expect(all[0]).toBeLessThan(60); } });
  it('never comes from a slower one', () => { for (const speed of [200, 300, 335]) expect(past(speed)).toHaveLength(0); });
});

describe('the boom of another jet', () => {
  /** A MiG-29 flies straight north past someone, `speed` metres a second at each moment. When the booms come, in seconds, and how. */
  function heard(speed: (t: number) => number, ear: (t: number) => { x: number; z: number }, seconds = 12, key = 'x') {
    const v = new Vapour(), out: { t: number; metres: number; wait: number; z: number }[] = []; let z = 0;
    for (let t = 0; t < seconds; t += STEP) {
      v.step([{ key, kind: 'redmig29', pos: v3(0, 3000, z), att: { x: 0, y: 0, z: 0, w: 1 } }], STEP, () => 1);
      const e = ear(t); for (const s of v.shocks(v3(e.x, 3000, e.z))) out.push({ t, z, ...s });
      z -= speed(t) * STEP;
    }
    return out;
  }
  const c = soundSpeed(3000);
  it('comes just after it has gone past, and once', () => {
    const all = heard(() => c * 1.1, () => ({ x: 300, z: -2000 }));
    expect(all).toHaveLength(1); expect(all[0].wait).toBe(0); expect(all[0].z).toBeLessThan(-2000); expect(all[0].z).toBeGreaterThan(-2300);
  });
  it('comes late to someone behind a jet that gets that fast far away', () => {
    const all = heard(t => c * (0.95 + 0.02 * t), () => ({ x: 0, z: 3000 }), 6);
    expect(all).toHaveLength(1); expect(all[0].metres).toBeGreaterThan(3500); expect(all[0].wait).toBeCloseTo(all[0].metres / c, 5);
  });
  it('does not repeat beside a jet you fly along with', () => { expect(heard(() => c * 1.002, t => ({ x: 40, z: -c * 1.002 * t + 3 * Math.sin(t * 5) }), 4.5).length).toBeLessThanOrEqual(1); });
  it('is silent below the speed of sound, too far off, and for your own jet, which has its own', () => {
    expect(heard(() => c * 0.98, () => ({ x: 300, z: -2000 }))).toHaveLength(0);
    expect(heard(() => c * 1.1, () => ({ x: 20000, z: -2000 }))).toHaveLength(0);
    expect(heard(() => c * 1.1, () => ({ x: 300, z: -2000 }), 12, 'you')).toHaveLength(0);
  });
});
