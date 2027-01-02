import { beforeAll, describe, expect, it } from 'vitest';
import { bomberVelocity } from '../src/sim/bomber';
import { STEP, createFlight } from '../src/sim/flight';
import { len, v3 } from '../src/sim/math';
import type { Level } from '../src/sim/levels';
import { PRESETS, standardLoad } from '../src/sim/loadout';
import { BEAR, BearHunt } from '../src/sim/bearHunt';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import type { Hit } from '../src/sim/weapons';
import { useRegion } from './heights';
import { chase } from './bearPilot';

beforeAll(() => useRegion('lofoten'));
const LEVELS: Level[] = ['cadet', 'pilot', 'veteran'];
const task = (level: Level = 'pilot') => ({ kind: 'bear', place: 'lofoten', seed: 4, level }) as const;
/** Without fighters, with somebody who waits on the runway. */
const alone = (level: Level = 'pilot', seed = 4) => { const m = new BearHunt(seed, standardLoad('bear'), level); for (const b of m.fighters) b.gone = 'left'; return { m, s: createFlight('runway') }; };
const strike = (m: BearHunt, h: Partial<Hit>) => (m as unknown as { wound(h: Hit): void }).wound({ target: m.prize, by: 'missile', pos: m.bear.pos, off: v3(), way: m.bear.vel, ...h });
const run = (m: BearHunt, s: ReturnType<typeof createFlight>, seconds: number, until = () => false) => { for (let i = 0; i < seconds * 60 && !until(); i++) m.step(s, STEP); };
/** Put yourself beside the bomber: metres ahead of it, to its right and above it. */
const beside = (m: BearHunt, ahead: number, right: number, above = 0) => {
  const s = createFlight('air'), h = m.bear.body.heading, p = m.bear.pos;
  s.pos = v3(p.x + Math.sin(h) * ahead + Math.cos(h) * right, p.y + above, p.z - Math.cos(h) * ahead + Math.sin(h) * right); s.vel = { ...m.bear.vel };
  return s;
};

describe('the bomber', () => {
  it('flies smoothly to its launch line and gets there when the clock says', () => {
    for (const level of LEVELS) {
      const { m, s } = alone(level), said = m.toLine;
      let jump = 0, was = { ...m.bear.vel }, t = 0;
      for (; t < 700 && !m.launches; t += STEP) { m.step(s, STEP); jump = Math.max(jump, len(v3(m.bear.vel.x - was.x, m.bear.vel.y - was.y, m.bear.vel.z - was.z))); was = { ...m.bear.vel }; }
      expect(Math.abs(t - said)).toBeLessThan(5);
      expect(jump).toBeLessThan(1);
      expect(said).toBeGreaterThan(400);
    }
  });
  it('gives less time on a higher level', () => { const [a, b, c] = LEVELS.map(l => alone(l).m.toLine); expect(a).toBeGreaterThan(b); expect(b).toBeGreaterThan(c); });
  it('is slowed down by every engine that stops, which moves the launch back, and comes down with only one left', () => {
    const { m, s } = alone(), left = [m.toLine];
    for (const e of ['engine', 'engine2'] as const) { m.bear.frame.harm(e, 2); run(m, s, 40); left.push(m.toLine); }
    expect(m.engines).toBe(2);
    expect(left[1]).toBeGreaterThan(left[0]); expect(left[2]).toBeGreaterThan(left[1]);
    m.bear.frame.harm('engine3', 2); strike(m, { by: 'gun' });
    expect(m.bear.gone).toBe('shot');
  });
  it('survives one missile of either kind, and falls to two to four', () => {
    for (const kind of ['ir', 'rdr'] as const) {
      const need: number[] = [];
      for (let seed = 1; seed < 21; seed++) { const { m } = alone('pilot', seed); let n = 0; while (!m.bear.gone && n < 9) { strike(m, { kind, off: v3(m.bear.vel.z > 0 ? 6 : -6, 0, 0) }); n++; } need.push(n); }
      expect(Math.min(...need)).toBeGreaterThanOrEqual(2); expect(Math.max(...need)).toBeLessThanOrEqual(4);
    }
  });
  it('falls to the cannon alone within the rounds on board, and sooner after a missile', () => {
    const rounds = (hit: boolean) => { const { m } = alone(); if (hit) strike(m, { kind: 'rdr' }); let n = 0; while (!m.bear.gone && n < 500) { strike(m, { by: 'gun', off: v3(0, 0, (n % 9) - 4) }); n++; } return n; };
    expect(rounds(false)).toBeLessThan(110); expect(rounds(true)).toBeLessThan(rounds(false));
  });
  it('carries its size to the gunsight', () => { const { m } = alone(); expect(m.fix(beside(m, 900, 0))?.reach).toBe(m.bear.reach); });
  it('is locked by a radar missile only from much nearer than a fighter is', () => { expect(alone().m.bear.faint).toBeLessThan(0.7); });
});

describe('its defences', () => {
  it('the tail gun fires behind it and nowhere else', () => {
    const fired = (ahead: number, right: number, above = 0) => { const { m } = alone(); m.bear.vel = bomberVelocity(m.bear.body); for (let i = 0; i < 360; i++) { const s = beside(m, ahead, right, above); m.step(s, STEP); } return m.bursts; };
    expect(fired(-900, 0)).toBeGreaterThan(0);
    expect(fired(0, 900)).toBe(0); expect(fired(900, 0)).toBe(0); expect(fired(-300, 0, -800)).toBe(0); expect(fired(-2500, 0)).toBe(0);
  });
  it('its gunner needs one to two seconds to find you before the first burst, and again once you were out of sight', () => {
    /** Seconds until it fires, after the seconds spent behind it and then beside it. */
    const wait = (seed: number, behind = 0, away = 0) => {
      const { m } = alone('pilot', seed); m.bear.vel = bomberVelocity(m.bear.body);
      const fly = (seconds: number, ahead: number, right: number) => { for (let i = 0; i < seconds * 60; i++) m.step(beside(m, ahead, right), STEP); };
      fly(behind, -900, 0); expect(m.bursts).toBe(0); fly(away, 0, 900);
      let i = 0; while (!m.bursts && i < 600) { m.step(beside(m, -900, 0), STEP); i++; }
      return i / 60;
    };
    const first = Array.from({ length: 12 }, (_, i) => wait(i + 1)), [least, most] = BEAR.gun.find;
    expect([least, most]).toEqual([1, 2]);
    expect(Math.min(...first)).toBeGreaterThanOrEqual(least); expect(Math.max(...first)).toBeLessThanOrEqual(most + 0.05);
    expect(Math.max(...first) - Math.min(...first)).toBeGreaterThan(0.3);
    // Out of sight for longer than a second it starts again; for a moment only, it does not.
    for (let seed = 1; seed <= 12; seed++) { expect(wait(seed, 0.8, 1.5)).toBeGreaterThanOrEqual(least); expect(wait(seed, 0.8, 0.3)).toBeLessThan(first[seed - 1] - 0.8); }
  });
  it('warns you there, and stops once the gun is broken', () => {
    const { m } = alone(), s = beside(m, -900, 0);
    expect(m.alert(s)).toMatch(/^Tail gun!/);
    m.bear.frame.harm('guns', 2);
    expect(m.alert(s)).not.toMatch(/Tail gun/);
  });
  it('one fighter on Cadet and two above, and they leave you alone far from the bomber with a silent radar', () => {
    expect(LEVELS.map(l => new BearHunt(4, standardLoad('bear'), l).fighters.length)).toEqual([1, 2, 2]);
    const m = new BearHunt(4, standardLoad('bear')), s = createFlight('air');
    m.radar.search = 'silent'; run(m, s, 60);
    expect(m.fighters.every(b => b.plan === 'patrol')).toBe(true);
  });
});

describe('the cruise missiles', () => {
  /** Everything launched, with the bomber on its way home. */
  const launched = () => { const { m, s } = alone(); run(m, s, 700, () => m.launches === BEAR.cruise.count); return { m, s }; };
  it('leave one by one, stay low without touching the ground, and end the mission at the airfield', () => {
    const { m, s } = alone(), at: number[] = [];
    let low = Infinity, high = 0;
    for (let t = 0; t < 1000 && m.phase === 'defend'; t += STEP) {
      m.step(s, STEP);
      if (m.launches > at.length) at.push(t);
      const c = m.cruise[0];
      if (c && !c.gone && Math.hypot(c.pos.x, c.pos.z) > 3000) low = Math.min(low, c.pos.y - Math.max(0, groundHeight(c.pos.x, c.pos.z)));
      if (c && !c.gone && t > at[0] + 120) high = Math.max(high, c.pos.y);
    }
    expect(at).toHaveLength(4);
    for (let i = 1; i < 4; i++) expect(at[i] - at[i - 1]).toBeCloseTo(BEAR.cruise.gap.pilot, 0);
    expect(low).toBeGreaterThan(20); expect(high).toBeLessThan(1500);
    expect(m.failure).toBe('A cruise missile hit your airfield');
  });
  it('are no longer launched once the bomber is down', () => {
    const { m, s } = alone(); run(m, s, 700, () => m.launches === 2);
    m.bear.frame.harm('engine', 2); m.bear.frame.harm('engine2', 2); m.bear.frame.harm('engine3', 2); strike(m, { by: 'gun' });
    run(m, s, 60); expect([m.bear.gone, m.launches]).toEqual(['shot', 2]);
  });
  it('stopped all four, the mission is still won, for fewer points', () => {
    const { m, s } = launched();
    for (const c of m.cruise) for (let i = 0; i < 9 && !c.gone; i++) strike(m, { target: m.prize + 1 + c.id, kind: 'ir' });
    m.step(s, STEP);
    expect(m.phase).toBe('home');
    expect(m.objective(s)).toMatch(/All its missiles are stopped/);
  });
});

describe('the whole mission', () => {
  it('is briefed for every level, says that the crisis is invented, and what the clock is', () => {
    for (const level of LEVELS) { const b = briefing(task(level)); expect(b.task).toHaveLength(3); expect(b.situation).toMatch(/Fictional scenario/); expect(b.expect).toMatch(/jams your radar/); }
    expect(briefing(task('cadet')).situation).toMatch(/bombing mission against your airfield.*with one Su-35/);
    const left = PRESETS.bear!.map(p => timeLeft(task(), { rails: p.rails, pod: false }));
    expect(left[0]).toMatch(/launch line \d:\d\d after/); expect(left[0]).not.toBe(left[2]);
  });
  it('gives a perfect flight 100, and less if anything was launched', () => {
    const score = (launches: number) => {
      const run = new Sortie(task(), standardLoad('bear')), m = run.mission as BearHunt, s = createFlight('runway');
      for (let i = 0; i < launches; i++) m.cruise.push({ id: i, gone: 'shot' } as never);
      Object.assign(m, { phase: 'done', downed: 'missile', shot: { gun: 0, missile: 2, wing: 0 } }); m.bear.gone = 'shot'; s.touchdown = 1;
      const r = run.report(s); expect(r.success).toBe(true); return r.score;
    };
    expect(score(0)).toBe(100); expect(score(2)).toBe(90);
  });
  it('is usually won by going for the bomber, on Cadet and on Pilot', () => {
    expect([1, 2, 3, 4].filter(seed => chase(seed, 'cadet', { how: 'dash' }).m.phase === 'home').length).toBeGreaterThanOrEqual(3);
    expect([1, 2, 3, 4, 5, 6].filter(seed => chase(seed, 'pilot', { how: 'dash' }).m.phase === 'home').length).toBeGreaterThanOrEqual(3);
  }, 40000);
  it('is lost by staying at home, and by chasing only the fighters on Pilot', () => {
    expect(chase(1, 'pilot', { how: 'away' }).m.failure).toMatch(/hit your airfield/);
    expect([1, 2, 3, 4].filter(seed => chase(seed, 'pilot', { how: 'fighters' }).m.phase === 'home').length).toBeLessThanOrEqual(1);
  }, 40000);
});
