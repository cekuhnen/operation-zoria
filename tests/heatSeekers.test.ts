import { beforeAll, describe, expect, it } from 'vitest';
import { Airframe, MIG29, MIG31, SU35, type Part, inside } from '../src/sim/airframe';
import { banditAttitude } from '../src/sim/bandit';
import { DUEL, Duel } from '../src/sim/duel';
import { STEP, createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { type Vec3, len, norm, scale, v3 } from '../src/sim/math';
import { HOMING, type Hit, type Missile } from '../src/sim/weapons';
import { friends } from './friends';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const ways = [v3(0, 0, -8), v3(0, 0, 8), v3(7, 0, 0), v3(-7, 0, 0), v3(0, 7, 0), v3(3, -5, 2)];
const strike = (seed: number, kind: 'ir' | 'rdr', off: Vec3, again = 0) => {
  const m = new Duel(seed, loadout(4), 'pilot'), b = m.fighters[0], h: Hit = { target: 0, by: 'missile', kind, pos: b.pos, off, way: b.vel };
  for (let i = 0; i <= again; i++) { m['flash'](h); m['wound'](h); }
  return { m, b, f: b.frame };
};
const engines = (f: Airframe) => (['engine', 'engine2'] as Part[]).map(p => f.state(p));
/** A missile a little behind that fighter, on its way to it. */
const chasing = (b: { pos: Vec3; vel: Vec3 }, id: number, kind: 'ir' | 'rdr'): Missile => ({ id, age: 3, target: 0, spent: false, kind, trail: [], pos: sub(b.pos, scale(norm(b.vel), 700)), vel: scale(norm(b.vel), 800) });
/** Its decoys never work. */
const helpless = (m: Duel) => { for (const b of m.fighters) b.judged.has = () => true; };

describe('a heat seeker at a fighter', () => {
  it('stops an engine, from whichever side it comes', () => {
    for (let seed = 1; seed < 12; seed++) for (const off of ways) expect(Math.max(...engines(strike(seed, 'ir', off).f))).toBe(2);
  });
  it('goes off at the exhaust of the nearest engine that still runs, on every kind of fighter', () => {
    for (const plan of [SU35, MIG29, MIG31]) {
      const f = new Airframe(plan), left = f.exhaust(v3(-6, 0, 0))!, right = f.exhaust(v3(6, 0, 0))!;
      expect(left.x).toBeLessThan(0); expect(right.x).toBeGreaterThan(0); expect(left.z).toBeLessThan(plan.find(s => s.part === 'engine')!.at[2]);
      f.harm('engine', 1); expect(f.exhaust(v3(-6, 0, 0))).toEqual(right); f.harm('engine2', 1); expect(f.exhaust(v3(-6, 0, 0))).toBeNull();
    }
  });
  it('puts it out of the fight every time, and a second one brings it down', () => {
    for (let seed = 1; seed < 40; seed++) { const { m, b } = strike(seed, 'ir', ways[seed % ways.length]); expect(b.gone === 'shot' || m['crippled'](b)).toBe(true); expect(strike(seed, 'ir', ways[seed % ways.length], 1).b.gone).toBe('shot'); }
  });
  it('usually breaks it up, but some burn or limp home, and you are told that it was an engine', () => {
    const all = Array.from({ length: 200 }, (_, i) => strike(i + 1, 'ir', ways[i % ways.length])), down = all.filter(r => r.b.gone).length, home = all.filter(r => !r.b.gone && r.f.fire === null);
    expect(down).toBeGreaterThan(140); expect(down).toBeLessThan(190); expect(home.length).toBeGreaterThan(0);
    for (const r of home) expect(r.m.news).toMatch(/^Hits on one engine.*turning for home$/);
  });
  it('is not what a radar missile does: that one hurts what it goes off beside', () => {
    const all = ways.map((off, i) => strike(i + 1, 'rdr', off).f); expect(all.filter(f => Math.max(...engines(f)) === 2).length).toBeLessThan(2);
    expect(DUEL.shock).toEqual([0.5, 1.5]);
  });
});

describe('a missile that hits a fighter', () => {
  it('is seen to go off, a heat seeker at the back of the jet', () => {
    for (const kind of ['ir', 'rdr'] as const) for (let seed = 1; seed < 9; seed++) {
      const { m, b } = strike(seed, kind, v3(0, 0, 0)), seen = m.blasts.find(q => q.size === HOMING.size)!;
      expect(seen, kind).toBeDefined(); expect(len(sub(seen.pos, b.pos))).toBeLessThan(12);
      if (kind === 'ir') expect(inside(banditAttitude(b), sub(seen.pos, b.pos)).z).toBeLessThan(-7);
    }
    const m = new Duel(1, loadout(4), 'pilot'), s = createFlight('air'); s.pos = v3(0, 3000, 0); m.step(s, STEP);
    helpless(m); m.weapons.flying.push(chasing(m.fighters[0], 70, 'rdr'));
    let n = 0; for (let i = 0; i < 240 && !n; i++) { m.step(s, STEP); n = m.blasts.filter(q => q.size === HOMING.size).length; } expect(n).toBe(1);
  });
  it('is seen once by both players, whoever fired it', () => {
    for (const from of [0, 1]) {
      const w = friends('duel', 3, 'pilot'); w.airborne(v3(6000, 3000, 0), v3(200, 0, -80)); for (let i = 0; i < 180; i++) w.tick();
      const me = w.sides[from]; w.sides.forEach(q => helpless(q.m)); me.m.weapons.flying.push(chasing(me.m.fighters[0], 70, 'rdr'));
      const seen = w.sides.map(() => new Set<number>());
      for (let i = 0; i < 240; i++) { w.tick(); w.sides.forEach((q, k) => { for (const b of q.m.blasts) if (b.size === HOMING.size) seen[k].add(b.id); }); }
      expect(seen.map(q => q.size), `fired by ${from}`).toEqual([1, 1]);
    }
  }, 20000);
});
