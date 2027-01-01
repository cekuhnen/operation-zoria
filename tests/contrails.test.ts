import { describe, expect, it } from 'vitest';
import { STEP } from '../src/sim/flight';
import { type Vec3, qmul, v3 } from '../src/sim/math';
import type { Flyer, Wisp } from '../src/sim/vapour';
import { CONTRAIL, Contrails } from '../src/sim/contrails';

/** Flies at 250 m/s and turns `rate` radians a second. */
function fly(seconds: number, { kind = 'su35', height = 7000, rate = 0, trails = new Contrails(), climb = 0 } = {}) {
  let heading = 0, f: Flyer = { key: 'a', kind, pos: v3(0, height, 0), att: { x: 0, y: 0, z: 0, w: 1 } };
  const path: Vec3[] = [];
  const on = (n: number) => { for (let i = 0; i < n; i++) { trails.step([f], STEP); path.push(f.pos); heading += rate * STEP; f = { ...f, pos: v3(f.pos.x + Math.sin(heading) * 250 * STEP, f.pos.y + climb * STEP, f.pos.z - Math.cos(heading) * 250 * STEP), att: qmul({ x: 0, y: Math.sin(-heading / 2), z: 0, w: Math.cos(heading / 2) }, { x: 0, y: 0, z: 0, w: 1 }) }; } };
  on(Math.round(seconds / STEP));
  return { trails, path, on, get f() { return f; }, get shown() { return trails.show([f], 1); } };
}
const off = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const length = (l: Wisp[]) => l.slice(1).reduce((s, p, i) => s + off(p, l[i]), 0);

describe('condensation trails', () => {
  it('form only in the cold air high up, more the higher you are', () => {
    expect(fly(5, { height: 3500 }).shown).toEqual([]);
    const most = (height: number) => Math.max(...fly(5, { height }).shown[0].map(p => p.much));
    expect(most(4500)).toBeCloseTo(0.5); expect(most(6000)).toBe(1);
  });
  it('come from jets, the Bears and transports, not from drones, missiles or helicopters', () => {
    for (const kind of ['gripen', 'f35', 'f16', 'su35', 'su57', 'su34', 'su24', 'mig31', 'mig29', 'redmig29', 'su25', 'redsu25']) expect(fly(2, { kind }).shown).toHaveLength(1);
    expect(fly(2, { kind: 'tu95' }).shown).toHaveLength(4); expect(fly(2, { kind: 'tp84' }).shown).toHaveLength(2);
    for (const kind of ['drone', 'cruise', 'missile', 'helo', 'long']) expect(fly(2, { kind }).shown).toEqual([]);
  });
  it('leave a gap behind the jet and stay in the air for a minute and a half', () => {
    const r = fly(60), [line] = r.shown;
    for (const p of line) if (off(p, r.f.pos) < 25) expect(p.much).toBe(0);
    expect(line.some(p => p.much === 1 && off(p, r.f.pos) < 200)).toBe(true);
    expect(length(line)).toBeGreaterThan(14500);
    r.on(100 / STEP); expect(length(r.shown[0])).toBeLessThan((CONTRAIL.life + 2) * 250);
  });
  it('bend with the turn: every part lies where the jet flew, with few points', () => {
    const r = fly(60, { rate: 0.35 }), [line] = r.shown;
    for (let i = 1; i < line.length; i++) for (const k of [0, 0.5]) {
      const a = line[i - 1], b = line[i], p = v3(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
      expect(Math.min(...r.path.map(q => off(p, q)))).toBeLessThan(5);
    }
    expect(line.length).toBeLessThan(400); expect(fly(60).shown[0].length).toBeLessThan(60);
  });
  it('the four of a Bear draw together into two', () => {
    const lines = fly(40, { kind: 'tu95' }).shown, at = (i: number) => lines.map(l => l.at(i)!.x);
    expect(at(-1)[1] - at(-1)[0]).toBeGreaterThan(6); expect(at(0)[1] - at(0)[0]).toBeLessThan(0.5); expect(at(0)[2] - at(0)[1]).toBeGreaterThan(14);
  });
  it('stay behind when the jet dives out of the cold, is shot down or is gone', () => {
    const r = fly(20, { height: 5200, climb: -100 }), old = r.shown;
    expect(old).toHaveLength(1); expect(Math.min(...old[0].map(p => p.y))).toBeGreaterThan(3990);
    const s = fly(20), before = length(s.shown[0]);
    s.trails.step([{ ...s.f, dead: true }], STEP); for (let i = 0; i < 300; i++) s.trails.step([], STEP);
    expect(length(s.trails.show([], 1)[0])).toBeGreaterThan(before - 60);
    for (let i = 0; i < 95 / STEP; i++) s.trails.step([], STEP);
    expect(s.trails.show([], 1)).toEqual([]);
  });
  it('do not draw a line across a jump', () => {
    const r = fly(5); r.trails.step([{ ...r.f, pos: v3(50000, 7000, 0) }], STEP);
    for (const l of r.trails.show([], 1)) expect(length(l)).toBeLessThan(1300);
  });
});
