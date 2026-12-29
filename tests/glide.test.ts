import { beforeAll, describe, expect, it } from 'vitest';
import { F16 } from '../src/render/f16';
import { STEP, createFlight } from '../src/sim/flight';
import { GLIDE, GLIDE_LEVELS, GlideHunt } from '../src/sim/glideHunt';
import { LEVELS, type Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { len, v3 } from '../src/sim/math';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { useRegion } from './heights';

const levels = Object.keys(LEVELS) as Level[];
beforeAll(() => useRegion('border'));
const away = () => { const s = createFlight('air'); s.pos = v3(0, 3000, 5000); s.vel = v3(0, 0, 200); s.flown = true; return s; };
const wait = (m: GlideHunt, seconds: number) => { const s = away(); for (let i = 0; i < seconds * 60; i++) { s.pos = v3(0, 3000, 5000); m.step(s, STEP); } };
const strike = (m: GlideHunt, i: number, more = {}) => m['wound']({ target: m.prize + i, by: 'missile', kind: 'rdr', pos: { ...m.bombers[i].pos }, off: v3(), ...more } as Parameters<GlideHunt['wound']>[0]);

describe('the glide bombers', () => {
  it('reach their line in the promised time, and the position is lost when too many drop', () => {
    for (const level of levels) {
      const m = new GlideHunt(3, undefined, level), r = GLIDE_LEVELS[level];
      expect(m.bombers.length).toBe(r.waves.reduce((a, b) => a + b, 0)); expect(Math.abs(m.toLine - r.time)).toBeLessThan(12);
      expect(r.allow).toBeLessThan(m.bombers.length);
      wait(m, r.time + 60);
      expect(m.phase, level).toBe('failed'); expect(m.drops).toBe(r.allow + 1); expect(m.falling.length).toBeGreaterThan(0);
    }
  }, 60000);
  it('fall when they are hit hard enough, and whoever is crippled gives up', () => {
    const m = new GlideHunt(1), b = m.bombers[0];
    for (let i = 0; i < 6 && !b.gone; i++) strike(m, 0);
    expect(b.gone).toBe('shot'); expect(m.felled.missile).toBe(1);
    expect(m.wrecks.some(w => w.kind === 'su34')).toBe(true);
    m['quits'](m.bombers[1], 'gone'); expect(m.turned).toBe(1); expect(m.coming.length).toBe(2);
  });
  it('cannot run home fast on a smoking engine', () => {
    const speed = (hit: number) => {
      const m = new GlideHunt(1), b = m.bombers[0];
      if (hit) b.frame.harm('engine', hit);
      b.pos = v3(m.goal.x, m.goal.y + 9000, m.goal.z); m['quits'](b, 'gone'); wait(m, 30);
      expect([b.gone, b.state]).toEqual(['', 'home']);
      return len(b.vel);
    };
    const whole = speed(0), smoking = speed(0.4), dead = speed(0.8);
    expect(whole).toBeGreaterThan(300); expect(smoking).toBeLessThan(255); expect(dead).toBeLessThan(215);
  });
  it('are won against when nobody is coming any more', () => {
    const m = new GlideHunt(1, undefined, 'cadet'); wait(m, 0.1);
    for (const b of m.bombers) m['quits'](b, 'gone');
    wait(m, 0.1); expect(m.phase).toBe('home'); expect(m.cover.stage).toBe('home');
  });
  it('leave the shots of others to others', () => {
    const m = new GlideHunt(2);
    for (let i = 0; i < 6 && !m.bombers[0].gone; i++) strike(m, 0, { wing: true, pair: true });
    for (let i = 0; i < 6 && !m.bombers[1].gone; i++) strike(m, 1, { wing: true, post: true });
    expect([m.felled.pair, m.felled.post, m.felled.wing, m.felled.missile]).toEqual([1, 1, 0, 0]);
  });
});

describe('the F-16s', () => {
  it('look like the real size', () => { const { x, z } = new F16().size(); expect(z).toBeGreaterThan(14.5); expect(z).toBeLessThan(15.8); expect(x).toBeGreaterThan(9.3); expect(x).toBeLessThan(10.2); });
  it('wait at the meeting point, go in without you, and cannot do it alone', () => {
    const m = new GlideHunt(1), s = away();
    expect(m.fix(s)?.name).toBe('MEET');
    expect(Math.hypot(m.cover.meet.x - GLIDE.meet.x, m.cover.meet.z - GLIDE.meet.z)).toBeLessThan(1);
    wait(m, m.cover.due + 100);
    expect(m.cover.met).toBe(false); expect(m.cover.stage).not.toBe('wait'); expect(m.cover.stage).not.toBe('inbound');
    wait(m, 500); expect(m.phase).toBe('failed');
  }, 60000);
  it('are shown as friends and can never be chosen', () => {
    const m = new GlideHunt(1); wait(m, 1);
    expect(m.others(away()).filter(o => o.side === 'friend').length).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 12; i++) { m.next(); expect(m.fix(away())?.name).not.toMatch(/Kalyna|F-16/i); }
  });
});

describe('the whole mission', () => {
  it('is briefed with true numbers', () => { for (const level of levels) { const b = briefing({ kind: 'glide', level }); expect(JSON.stringify(b)).not.toMatch(/undefined|NaN/); expect(b.expect).toContain(`${GLIDE_LEVELS[level].patience} seconds`); } });
  it('can start with every suggested loadout, and ends with 100 points at most', () => {
    for (const p of PRESETS.glide!) {
      const load = { rails: [...p.rails], pod: false }, run = new Sortie({ kind: 'glide', seed: 1, level: 'pilot', wing: true }, load), m = run.mission as GlideHunt;
      expect(timeLeft({ kind: 'glide', seed: 1, level: 'pilot' }, load)).not.toMatch(/undefined|NaN/);
      for (const b of m.bombers) b.gone = 'shot';
      m.phase = 'done';
      const d = run.report(createFlight('runway')), sum = d.lines.reduce((n, l) => n + l.points, 0);
      expect(d.success).toBe(true); expect(sum).toBeGreaterThan(80); expect(sum).toBeLessThanOrEqual(100); expect(JSON.stringify(d)).not.toMatch(/undefined|NaN/);
    }
  });
});
