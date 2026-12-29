import { beforeEach, describe, expect, it } from 'vitest';
import { type Surface, impact, seen, SPLASHED, splash } from '../src/render/fire';
import { Waters } from '../src/render/waters';
import { createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { fromHeadingPitch, v3 } from '../src/sim/math';
import { groundHeight } from '../src/sim/terrain';
import { GUN, IMPACT, type Target, Weapons, landing, leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';

const STEP = 1 / 60;
/** Dive at a point, fire for a moment and look at what the rounds leave. */
function strafe(x: number, z: number, up: number, steep: number, targets: Target[] = [], seconds = 6) {
  const w = new Weapons(loadout(0)), s = createFlight('runway'), top = groundHeight(x, z) + up;
  s.pos = v3(x, top, z); s.att = fromHeadingPitch(0, -steep); s.vel = v3(0, 0, -200); s.onGround = false;
  if (targets[0]) { const l = leadDirection(s, targets[0]); s.att = fromHeadingPitch(Math.atan2(l.x, -l.z), Math.asin(l.y)); }
  const marks = new Map<object, { x: number; y: number; z: number; metal: boolean }>();
  let hits = 0, most = 0;
  for (let t = 0; t < seconds; t += STEP) {
    w.trigger = t < 1;
    hits += w.step(s, targets, 0, STEP).length;
    for (const m of w.impacts) marks.set(m, { ...m.pos, metal: !!m.metal });
    most = Math.max(most, w.impacts.length);
  }
  return { w, marks: [...marks.values()], hits, most, fired: w.used.rounds };
}

describe('where cannon rounds strike', () => {
  beforeEach(() => useRegion('lofoten'));
  it('leaves one mark for every round, exactly on the ground', () => {
    const { marks, fired } = strafe(0, 1000, 300, 0.35);
    expect(fired).toBeGreaterThan(20);
    expect(marks).toHaveLength(fired);
    for (const m of marks) expect(m.y).toBeCloseTo(groundHeight(m.x, m.z), 6);
  });
  it('finds the place between two steps, not somewhere under the ground', () => {
    const p = landing(v3(0, groundHeight(0, 0) + 5, 0), v3(20, groundHeight(20, 0) - 15, 0))!;
    expect(p.x).toBeGreaterThan(4.8); expect(p.x).toBeLessThan(5.2);
    expect(landing(v3(0, 500, 0), v3(20, 490, 0))).toBeNull();
  });
  it('shows rounds that land beyond the range of the cannon too', () => {
    const { marks, fired } = strafe(0, 1000, 900, 0.32);
    expect(900 / Math.sin(0.32)).toBeGreaterThan(GUN.life * (GUN.speed + 200));
    expect(marks).toHaveLength(fired);
  });
  it('forgets old marks', () => {
    const { w } = strafe(0, 1000, 300, 0.35, [], 2 + IMPACT.life);
    expect(w.impacts).toHaveLength(0);
  });
  it('sparks on a vehicle instead of the ground behind it', () => {
    const t: Target = { pos: v3(0, groundHeight(0, -700) + 1.5, -700), vel: v3(), reach: 6, is: 'ground' };
    const { marks, hits } = strafe(0, 300, 300, 0, [t]);
    expect(hits).toBeGreaterThan(3);
    const metal = marks.filter(m => m.metal);
    expect(metal).toHaveLength(hits);
    for (const m of metal) expect(Math.hypot(m.x - t.pos.x, m.y - t.pos.y, m.z - t.pos.z)).toBeLessThan(2);
  });
});

describe('what a round throws up', () => {
  const draw = (on: Surface, age: number, far = 300) => {
    const puffs: number[][] = [], sparks: number[][] = [];
    impact({ pos: v3(100, 20, -50), vel: v3(0, -400, -1100), age }, on, v3(100, 20, far - 50), (...p) => { puffs.push(p); }, (...p) => { sparks.push(p); });
    return { puffs, sparks, top: Math.max(0, ...puffs.filter(p => p[5] > 0.35).map(p => p[1])) };
  };
  it('sends a white fountain several metres up from water, without sparks', () => {
    let top = 0;
    for (let t = 0.02; t < IMPACT.life; t += 0.05) {
      const d = draw('water', t);
      expect(d.sparks).toHaveLength(0);
      for (const p of d.puffs) { expect(p[7]).toBeGreaterThan(1.7); expect(p[4]).toBe(0); }
      top = Math.max(top, d.top);
    }
    expect(top).toBeGreaterThan(5); expect(top).toBeLessThan(14);
    expect(draw('water', 0.05).top).toBeLessThan(2);
    expect(draw('water', 3.2).top).toBeLessThan(2.5);
  });
  it('flashes, sparks and throws up brown earth on land', () => {
    expect(draw('earth', 0.03).puffs.some(p => p[4] > 1)).toBe(true);
    expect(draw('earth', 0.1).sparks.length).toBeGreaterThan(3);
    expect(draw('earth', 1).sparks).toHaveLength(0);
    expect(draw('earth', 0.6).puffs.some(p => p[7] < 0.5 && p[1] > 1)).toBe(true);
    expect(draw('rock', 0.1).sparks.length).toBeGreaterThan(draw('earth', 0.1).sparks.length);
  });
  it('has its true size close by and is drawn much larger far away', () => {
    for (const far of [20, 150, 300, 320]) expect(seen(far)).toBe(1);
    expect(seen(500)).toBeGreaterThan(2.4); expect(seen(600)).toBeGreaterThan(3.5); for (const far of [700, 900, 3000]) expect(seen(far)).toBe(4);
    for (let far = 0; far < 5000; far += 10) { expect(seen(far + 10)).toBeGreaterThanOrEqual(seen(far)); expect(seen(far)).toBeLessThanOrEqual(4); }
    // The fountain itself, not only the number
    expect(draw('water', 0.7, 150).top).toBeCloseTo(draw('water', 0.7, 300).top, 6);
    expect(draw('water', 0.7, 700).top).toBeGreaterThan(draw('water', 0.7, 300).top * 3.9);
    expect(draw('earth', 0.4, 700).top).toBeGreaterThan(draw('earth', 0.4, 300).top * 3.9);
  });
  it('is gone at the end of its life, and never goes below the surface', () => {
    for (const on of ['earth', 'rock', 'snow', 'water', 'metal'] as const) {
      expect(Math.max(0, ...draw(on, IMPACT.life - 0.02).puffs.map(p => p[5]))).toBeLessThan(0.02);
      for (let t = 0; t < IMPACT.life; t += 0.07) { const d = draw(on, t, 2500); for (const p of [...d.puffs, ...d.sparks]) expect(p[1]).toBeGreaterThan(-0.3); for (const p of d.puffs) expect(p.every(Number.isFinite)).toBe(true); }
    }
  });
});

describe('a bomb in the water', () => {
  const draw = (age: number, size = 42) => { const puffs: number[][] = []; splash({ id: 3, pos: v3(100, 20, -50), age, size, water: true }, v3(100, 20, 600), size, (...p) => { puffs.push(p); }); return { puffs, top: Math.max(0, ...puffs.filter(p => p[5] > 0.35).map(p => p[1])) }; };
  it('throws up a tall white column that falls back, and nothing burns', () => {
    const tops: number[] = [];
    for (let t = 0.02; t < SPLASHED; t += 0.1) {
      const d = draw(t); tops.push(d.top);
      for (const p of d.puffs) { expect(p.every(Number.isFinite)).toBe(true); expect(p[1]).toBeGreaterThan(-0.3); expect(p[7]).toBeGreaterThan(1.5); if (t > 0.2) expect(p[4]).toBe(0); }
    }
    const most = Math.max(...tops), at = tops.indexOf(most) / 10;
    expect(most).toBeGreaterThan(55); expect(most).toBeLessThan(90); expect(at).toBeGreaterThan(2); expect(at).toBeLessThan(4.5);
    expect(draw(9).top).toBeLessThan(10);
  });
  it('is smaller for a small bomb, and gone at the end', () => {
    expect(draw(2, 22).top).toBeLessThan(draw(3, 42).top * 0.7);
    expect(Math.max(...draw(SPLASHED - 0.02).puffs.map(p => p[5]))).toBeLessThan(0.02);
  });
});

describe('water inland', () => {
  it('knows a lake and a river from the bank beside them', () => {
    const w = new Waters({ credit: '', date: '', rivers: [[20, 0, 0, 1000, 0]], lakes: [{ rings: [4], p: [3000, 3000, 4000, 3000, 4000, 4000, 3000, 4000], t: [0, 1, 2, 0, 2, 3] }] });
    expect([w.at(500, 0), w.at(500, 9), w.at(500, 12), w.at(3200, 3700), w.at(3700, 3200), w.at(2990, 3500), w.at(50000, 0)]).toEqual([true, true, false, true, true, false, false]);
  });
});
