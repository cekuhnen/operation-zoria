import { beforeAll, describe, expect, it } from 'vitest';
import { gather } from '../src/cockpit/contacts';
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
      expect(m.phase, level).toBe('defend'); expect(m.drops).toBe(0); expect(m.inbound.length).toBeGreaterThanOrEqual(2);
      wait(m, 420);
      expect(m.phase, level).toBe('failed'); expect(m.drops).toBe(r.allow + 1);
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
      b.pos = v3(m.goal.x, m.goal.y + 9000, m.goal.z); m['quits'](b, 'gone');
      // Turning round costs speed, and a heavy jet gets it back slowly.
      wait(m, 95);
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

describe('what you know of them', () => {
  const near = (m: GlideHunt) => { const s = away(), b = m.bombers[0], d = v3(m.goal.x - b.pos.x, 0, m.goal.z - b.pos.z), l = Math.hypot(d.x, d.z); s.pos = v3(b.pos.x + d.x / l * 50000, 7000, b.pos.z + d.z / l * 50000); const h = Math.atan2(-d.x, d.z); s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; s.vel = v3(-d.x / l * 200, 0, -d.z / l * 200); return s; };
  const hostile = (m: GlideHunt, s: ReturnType<typeof away>) => gather(m.radar, m.others(s), m.fix(s), m.selected, i => m.offers(i)).filter(q => q.side !== 'friend');
  it('is an area at first: no target, no contact and no mark, but a circle that holds them at every moment', () => {
    for (const level of levels) for (const seed of [1, 2, 3, 4]) {
      const m = new GlideHunt(seed, undefined, level), s = away(); m.prepare(40);
      // Looking away from them, so that only the reports count.
      s.att = { x: 0, y: 1, z: 0, w: 0 };
      for (let i = 0; i < 200 * 60; i++) {
        s.pos = v3(0, 300, 5000); m.step(s, STEP);
        if (i % 30) continue;
        expect(m.selected).toBe(-1); expect(hostile(m, s)).toEqual([]); expect(m.traces).toEqual([]); expect(m.offers(m.prize)).toBe(false);
        const c = m.circles.find(c => c.wave === 0)!;
        for (const b of m.bombers.filter(b => b.wave === 0)) expect(Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z)).toBeLessThan(c.reach);
        expect(c.reach).toBeLessThan(13000); expect(c.report.age).toBeLessThanOrEqual(GLIDE.report.every + 0.1);
      }
    }
  }, 60000);
  it('stays where it was reported until the next report', () => {
    const m = new GlideHunt(2); wait(m, 1); const a = m.circles[0]; wait(m, 10); const b = m.circles[0]; wait(m, 12); const c = m.circles[0];
    expect(b.pos).toEqual(a.pos); expect(b.reach).toBeGreaterThan(a.reach); expect(c.pos).not.toEqual(a.pos); expect(c.reach).toBeLessThan(b.reach);
  });
  it('becomes contacts once your radar has them, and the first target is yours to choose', () => {
    const m = new GlideHunt(1), s = near(m), at = { ...s.pos };
    for (let i = 0; i < 300; i++) { s.pos = { ...at }; m.step(s, STEP); }
    expect(m.found(m.prize)).toBe(true); expect(m.circles.some(c => c.wave === 0)).toBe(false); expect(hostile(m, s).length).toBeGreaterThan(0); expect(m.selected).toBe(-1);
    m.next(s); expect(m.selected).toBeGreaterThanOrEqual(0); expect(['RADAR', 'VISUAL']).toContain(m.fix(s)?.source);
    // Out of sight again: a mark for a while, then the circle returns.
    for (let i = 0; i < 300; i++) m.step(Object.assign(s, { pos: v3(0, 300, 5000), att: { x: 0, y: 1, z: 0, w: 0 } }), STEP);
    for (let i = 0; i < 600 && m.radar.tracks.some(Boolean); i++) m.step(Object.assign(s, { pos: v3(0, 300, 5000) }), STEP);
    for (let i = 0; i < 60; i++) m.step(Object.assign(s, { pos: v3(0, 300, 5000) }), STEP);
    expect(m.fix(s)?.mark).toBeTruthy();
    for (let i = 0; i < (GLIDE.keep + 2) * 60; i++) m.step(Object.assign(s, { pos: v3(0, 300, 5000) }), STEP);
    expect(m.selected).toBe(-1); expect(m.circles.some(c => c.wave === 0)).toBe(true);
  });
  it('leads to the area after the meeting point, and says so when you fire too early', () => {
    const m = new GlideHunt(1, undefined, 'pilot', { jets: 0 }), s = away(); wait(m, 1);
    expect(m.fix(s)).toMatchObject({ source: 'SEARCH', name: 'AREA' }); expect(m.launch(s)).toMatch(/No contact yet/);
  });
  it('tells of the second wave later, by radio', () => {
    const m = new GlideHunt(1); wait(m, 1);
    expect(m.circles.map(c => c.wave)).toEqual([0]); expect(m.calls.filter(c => /^Report: /.test(c.text)).length).toBe(1);
    for (let t = 0; t < 400 && !m.circles.some(c => c.wave === 1); t += 5) wait(m, 5);
    expect(m.circles.map(c => c.wave)).toContain(1); expect(m.calls.filter(c => /^New report: two jets, high/.test(c.text)).length).toBe(1); expect(m.phase).toBe('defend');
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
  it('is briefed without giving away how long a bomber keeps trying', () => { for (const level of levels) { const b = briefing({ kind: 'glide', level }); expect(JSON.stringify(b)).not.toMatch(/undefined|NaN/); expect(b.expect).not.toContain(`${GLIDE_LEVELS[level].patience} seconds`); } });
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
