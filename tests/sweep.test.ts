import { beforeAll, describe, expect, it } from 'vitest';
import { type Controls, type Flight, STEP, createFlight, step } from '../src/sim/flight';
import { GEESE, GEESE_LEVELS, WildGeese } from '../src/sim/geese';
import { type Level, LEVELS } from '../src/sim/levels';
import { loadout } from '../src/sim/loadout';
import { len, v3 } from '../src/sim/math';
import { planOf } from '../src/sim/plan';
import { Sortie } from '../src/sim/sortie';
import type { Sweep } from '../src/sim/sweep';
import { useRegion } from './heights';

beforeAll(() => useRegion('lofoten'));
const off = (a: { x: number; y: number; z: number }, b: typeof a) => len(v3(a.x - b.x, a.y - b.y, a.z - b.z));
/** You circle nowhere: you simply stay at the meeting point, and nothing can hurt you. */
function hold(m: WildGeese, until: () => boolean, most = 700, each: () => void = () => {}) {
  const s = createFlight('air'); s.flown = true;
  for (let i = 0; i < most * 60 && m.phase === 'defend' && !until(); i++) {
    s.pos = v3(m.cover.meet.x + 1000, 5000, m.cover.meet.z); s.vel = v3(0, 0, 200);
    for (const q of m.missiles) if (q.target === 0) q.target = -1;
    m.damage.repair(); m.step(s, STEP); each();
  }
  return s;
}
const start = (seed: number, level: Level = 'pilot') => { const m = new WildGeese(seed, undefined, level); m.prepare(100); return m; };

describe('the F-35s go ahead', () => {
  it('against several fighters, fewer when fewer F-35s can come', () => {
    for (const level of Object.keys(LEVELS) as Level[]) {
      const sum = (jets?: number) => new WildGeese(1, undefined, level, { jets }).fighters.length, all = GEESE_LEVELS[level].guards.reduce((a, b) => a + b, 0);
      expect(sum()).toBe(all); expect(all).toBeGreaterThanOrEqual(3); expect(sum(1)).toBeLessThan(all); expect(sum(0)).toBe(2);
    }
  });
  it('while STEER keeps you at HOLD, until they call you in good time', () => {
    // A fight that the F-35s survive, since they are the ones who call.
    const m = start(3), s = hold(m, () => m.cover.stage === 'attack', 300);
    expect(m.fix(s)?.name).toBe('HOLD'); expect(m.waiting).toBe(true); expect(m.objective(s)).toContain('Hold here');
    let told = '', least = Infinity;
    hold(m, () => !!m.freed[0], 400, () => { for (const c of m.calls.splice(0)) told += `${c.text}\n`; least = m.toLine; });
    hold(m, () => false, 0.1); told += m.calls.map(c => c.text).join('\n');
    expect(m.waiting).toBe(false); expect(m.fix(s)?.name).not.toBe('HOLD'); expect(told).toMatch(/Go for the bombers now|bombers are yours/); expect(least).toBeGreaterThan(GEESE.last - 2);
  }, 60000);
  it('and turn gently at the meeting point, whether they go ahead or wait for you', () => {
    for (const late of [false, true]) {
      const m = start(1), s = createFlight('air'); s.flown = true; let worst = 0, gap = Infinity, after = 0, was = m.cover.jets.map(j => ({ ...j.vel }));
      for (let i = 0; i < 300 * 60 && after < 40; i++) {
        s.pos = v3(m.cover.meet.x + (late ? 20000 : 1000), 6000, m.cover.meet.z); s.vel = v3(0, 0, 200); m.step(s, STEP);
        for (const j of m.cover.jets) { const o = was[j.id]; worst = Math.max(worst, len(v3((j.vel.x - o.x) / STEP, (j.vel.y - o.y) / STEP + 9.81, (j.vel.z - o.z) / STEP)) / 9.81); }
        was = m.cover.jets.map(j => ({ ...j.vel })); gap = Math.min(gap, off(m.cover.jets[0].pos, m.cover.jets[1].pos));
        if (m.cover.stage !== 'inbound') after += STEP;
      }
      expect(m.cover.stage).toBe(late ? 'wait' : 'attack'); expect(worst).toBeLessThan(3.6); expect(gap).toBeGreaterThan(45);
    }
  }, 60000);
  it('but you may go in whenever you like', () => {
    const m = start(1), s = hold(m, () => m.waiting, 300);
    m.pick(m.prize); expect(m.waiting).toBe(false); expect(m.fix(s)?.name).not.toBe('HOLD');
  }, 60000);
  it('and never leave you waiting for somebody who is gone', () => {
    const m = start(1); hold(m, () => m.waiting, 300);
    for (const j of m.cover.jets) j.lost = true;
    hold(m, () => false, 1); expect(m.waiting).toBe(false); expect(m.freed[0]).toBe('lost'); expect(m.calls.some(c => c.text.includes('go in now'))).toBe(true);
  }, 60000);
  it('into real dogfights, which missiles alone do not decide', () => {
    let missile = 0, gun = 0, long = 0, low = Infinity;
    for (let seed = 1; seed <= 10; seed++) {
      const m = start(seed), c = m.cover as Sweep, wound = m['wound'].bind(m); let fought = 0;
      m['wound'] = h => { const f = m.fighters[h.target], was = f && !f.gone && !m['crippled'](f); wound(h); if (was && h.pair && (f.gone || m['crippled'](f))) { if (h.by === 'gun') gun++; else missile++; } };
      hold(m, () => false, 480, () => { if (c.fighting) fought += STEP; for (const j of c.jets) if (j.flying) low = Math.min(low, j.pos.y); });
      if (fought > 60) long++;
    }
    expect(low).toBeGreaterThan(0); expect(gun + missile).toBeGreaterThan(4); expect(gun / (gun + missile), `${gun} by cannon, ${missile} by missile`).toBeGreaterThan(0.45); expect(long).toBeGreaterThanOrEqual(7);
  }, 180000);
  it('and keep the fight ahead of the bombers, where you see it from behind', () => {
    let n = 0, behind = 0, ahead = 0, calls = 0, near = Infinity;
    for (let seed = 1; seed <= 4; seed++) {
      const m = start(seed), s = createFlight('air'); s.flown = true; let i = 0;
      // You fly to wherever HOLD is, at 250 m/s.
      s.pos = v3(m.cover.meet.x, 6000, m.cover.meet.z);
      for (; i < 480 * 60 && m.phase === 'defend' && !m.freed[0]; i++) {
        const h = m.fix(s)!, to = v3(h.pos.x - s.pos.x, h.pos.y - s.pos.y, h.pos.z - s.pos.z), d = len(to) || 1, v = Math.min(250, d);
        s.vel = v3(to.x / d * v, to.y / d * v, to.z / d * v); s.pos = v3(s.pos.x + s.vel.x * STEP, s.pos.y + s.vel.y * STEP, s.pos.z + s.vel.z * STEP);
        for (const q of m.missiles) if (q.target === 0) q.target = -1;
        m.damage.repair(); m.step(s, STEP);
        calls += m.calls.splice(0).filter(c => c.text.startsWith('Come closer')).length;
        if (i % 60 || !(m.cover as Sweep).fighting || !m.coming.length) continue;
        const along = (p: { x: number; z: number }) => (p.x - m.coming[0].pos.x) * m['course'].x + (p.z - m.coming[0].pos.z) * m['course'].z;
        for (const j of m.cover.jets) if (j.able && j.body) { const a = along(j.pos); n++; if (a < 0) behind++; if (a > 6000 && a < 26000) ahead++; near = Math.min(near, off(j.pos, s.pos)); }
      }
    }
    expect(calls).toBe(4); expect(n).toBeGreaterThan(100); expect(behind / n).toBeLessThan(0.05); expect(ahead / n).toBeGreaterThan(0.75); expect(near).toBeGreaterThan(3000);
  }, 60000);
  it('and the plan says that you wait for them', () => {
    const run = new Sortie({ kind: 'geese', seed: 1, level: 'pilot', wing: true }, loadout(4)), m = run.mission as WildGeese, s = hold(m, () => m.waiting, 400), p = planOf(run, s);
    expect(p.steps.map(q => q.key)).toEqual(expect.arrayContaining(['meet', 'wait', 'job'])); expect(p.steps[p.at].key).toBe('wait');
  }, 60000);
});

describe('taking off beside Two', () => {
  const ready = () => { const run = new Sortie({ kind: 'geese', seed: 1, level: 'pilot', wing: true }, loadout(4)), s = createFlight('runway'); run.lineUp(s); return { run, s, w: run.wing! }; };
  const fly = (run: Sortie, s: Flight, seconds: number, throttle: (t: number) => number, brake = (_t: number) => false, each = () => {}) => {
    const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0, burner: false, brake: false, gear: true };
    for (let i = 0; i < seconds * 60; i++) { const t = i * STEP, v = len(s.vel); c.throttle = throttle(t); c.brake = brake(t); c.burner = c.throttle === 1 && v < 160; c.pitch = v > 75 && s.vel.y < 25 ? 0.3 : 0; if (s.pos.y > 80) c.gear = false; step(s, c); run.step(s, STEP); each(); }
  };
  it('Two waits, rolls with you and is on your wing soon after', () => {
    const { run, s, w } = ready();
    fly(run, s, 4, () => 0); expect(w.grounded).toBe(true); expect(len(w.vel)).toBeLessThan(0.1); expect(w.gear).toBe(1);
    let near = Infinity, wide = 0, apart = 0, ahead = false;
    fly(run, s, 45, () => 1, undefined, () => { near = Math.min(near, off(w.pos, s.pos)); if (s.onGround) { apart = Math.max(apart, w.pos.z - s.pos.z); wide = Math.max(wide, Math.abs(w.pos.x)); ahead ||= !w.grounded; } });
    expect(s.crashed).toBeNull(); expect(near).toBeGreaterThan(14); expect(wide).toBeLessThan(20); expect(apart).toBeLessThan(16); expect(ahead).toBe(false);
    expect(w.grounded).toBe(false); expect(w.gear).toBe(0); expect(off(w.pos, s.pos)).toBeLessThan(120);
  });
  it('Two stops when you stop, and starts again with you', () => {
    const { run, s, w } = ready();
    fly(run, s, 24, t => t < 6 ? 1 : 0, t => t > 6); expect(len(s.vel)).toBeLessThan(0.5); expect(w.grounded).toBe(true); expect(len(w.vel)).toBeLessThan(1); expect(off(w.pos, s.pos)).toBeGreaterThan(14);
    fly(run, s, 10, () => 1); expect(len(w.vel)).toBeGreaterThan(20);
  });
  it('an order sends Two off alone', () => {
    const { run, s, w } = ready(); w.tell('home', { hunt: null, mark: -1, look: null });
    fly(run, s, 30, () => 0); expect(w.grounded).toBe(false); expect(w.pos.y).toBeGreaterThan(s.pos.y + 30);
  });
});
