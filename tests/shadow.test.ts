import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FJORDS, WAYS, wayOf } from '../src/sim/fjords';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { type Vec3, v3 } from '../src/sim/math';
import { SHADOW, SHADOW_LEVELS, Shadow, byAngle } from '../src/sim/shadow';
import { useRegion } from './heights';

beforeAll(() => { useRegion('lofoten'); });
afterAll(() => { useRegion('carpathians'); });
/** Some of these fly for many minutes, and the machines at GitHub are slow. */
const LONG = 60000;
const LEVELS: Level[] = ['cadet', 'pilot', 'veteran'];
/** You hang in the air at one place, looking one way (0 is north, 90 east). */
function hang(pos: Vec3, heading = 0): Flight { const s = createFlight('air'), h = heading * Math.PI / 360; s.pos = pos; s.vel = v3(); s.att = { x: 0, y: -Math.sin(h), z: 0, w: Math.cos(h) }; s.flown = true; return s; }
const far = () => hang(v3(-95000, 3000, 95000), 225);
/** Lets the mission run, until something is so or the time is up. */
function run(m: Shadow, s: Flight, seconds: number, until: () => boolean = () => false) { for (let i = 0; i < seconds / STEP && !until() && (m.phase === 'defend'); i++) m.step(s, STEP); }

describe('Shadow in the fjord, its rules', () => {
  it('destroys the post if nobody comes, at about the same time on every level', () => {
    for (const level of LEVELS) for (const seed of [1, 2, 3]) {
      const m = new Shadow(seed, undefined, level);
      run(m, far(), 1200);
      expect(m.phase, `${level} ${seed}`).toBe('failed');
      expect(m.failure).toContain('command post');
      expect(m.clock).toBeGreaterThan(700); expect(m.clock).toBeLessThan(880);
    }
  }, LONG);
  for (const level of LEVELS) it(`always leaves at least two true clues before it can fire, and a new one at least every two minutes between the islands: ${level}`, () => {
    for (let seed = 1; seed <= 12; seed++) {
      const m = new Shadow(seed, undefined, level), s = far();
      run(m, s, 1200, () => m.darts57.length > 0);
      const b = m.darts57.length ? m.jets.findIndex(j => j.fired) : 0, j = m.jets[b], own = m.reports.filter(r => r.of === b && r.told < m.clock).map(r => r.told), gate = j.start + j.lane.at[FJORDS[j.way].gate] / SHADOW.speed;
      expect(own.length, `${level} ${seed}`).toBeGreaterThanOrEqual(2);
      const late = [...own.filter(t => t > gate), m.clock]; let gap = 0;
      for (let i = 1; i < late.length; i++) gap = Math.max(gap, late[i] - late[i - 1]);
      expect(gap, `${level} ${seed} ${late.map(Math.round)}`).toBeLessThan(125);
    }
  }, LONG);
  it('takes only ways that were named, and different ones from flight to flight', () => {
    for (const level of LEVELS) {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 40; seed++) { const m = new Shadow(seed, undefined, level); expect(m.open.length).toBe(SHADOW_LEVELS[level].ways); for (const j of m.jets) { expect(m.open).toContain(j.way); seen.add(j.way); } if (m.jets.length > 1) expect(m.jets[0].way).not.toBe(m.jets[1].way); }
      expect(seen.size).toBe(WAYS.length);
    }
  });
  it('can be seen from behind much further away than from the front, and by everybody with its doors open', () => {
    for (const level of LEVELS) {
      const r = SHADOW_LEVELS[level].radar, deg = Math.PI / 180;
      expect([0, 25, 90, 155, 180].map(a => byAngle(a * deg, r))).toEqual([r[0], r[0], r[1], r[2], r[2]]);
      const m = new Shadow(1, undefined, level), b = m.fighters[0];
      b.vel = v3(0, 0, -240);
      expect(m.rangeOf(b, v3(b.pos.x, b.pos.y, b.pos.z - 9000))).toBe(r[0]);
      expect(m.rangeOf(b, v3(b.pos.x, b.pos.y, b.pos.z + 9000))).toBe(r[2]);
      m.jets[0].doors = 3;
      expect(m.rangeOf(b, v3(b.pos.x, b.pos.y, b.pos.z - 9000))).toBe(SHADOW.doors.range);
    }
  });
  it('hears a radar that looks at it and goes on by another way, but not one that is silent', () => {
    let turned = 0;
    for (let seed = 1; seed <= 12; seed++) for (const search of ['wide', 'silent'] as const) {
      const m = new Shadow(seed, undefined, 'pilot'), way = m.jets[0].way;
      // In its way, looking along it towards the sea.
      const { route, at } = wayOf(way), q = route.at(at[2] + 14000), s = hang(v3(q.pos.x, 4000, q.pos.z), Math.atan2(-q.dir.x, q.dir.z) * 180 / Math.PI);
      m.radar.search = search;
      run(m, s, 700, () => m.turned > 0 || m.jets[0].mode !== 'in' && m.jets[0].mode !== 'later');
      if (search === 'silent') expect(m.turned, `${seed} ${way}`).toBe(0);
      else if (m.turned) { turned++; expect(m.jets[0].way).not.toBe(way); }
    }
    expect(turned).toBeGreaterThanOrEqual(4);
  }, LONG);
  it('never changes its way on Cadet', () => { for (let seed = 1; seed <= 6; seed++) { const m = new Shadow(seed, undefined, 'cadet'), way = m.jets[0].way, p = wayOf(way).route.at(60000).pos; run(m, hang(v3(p.x, 4000, p.z)), 700); expect(m.jets[0].way).toBe(way); } });
  it('first flies faster with you behind it, then gives up its attack', () => {
    const m = new Shadow(1, undefined, 'pilot'), s = far(), j = m.jets[0], b = m.fighters[0];
    run(m, s, 600, () => j.mode === 'in' && j.along > 60000);
    let fast = 0;
    for (let i = 0; i < 40 / STEP && j.mode === 'in'; i++) { const v = Math.hypot(b.vel.x, b.vel.z); s.pos = v3(b.pos.x - b.vel.x / v * 1200, b.pos.y + 100, b.pos.z - b.vel.z / v * 1200); s.vel = { ...b.vel }; m.step(s, STEP); fast = Math.max(fast, v); }
    expect(fast).toBeGreaterThan(275);
    expect(j.mode).toBe('fight');
    expect(j.load).toBe(0);
    expect(m.quit).toBe(1);
  });
  it('does not tell you where it is, nor what it is, before somebody has seen it', () => {
    const m = new Shadow(2, undefined, 'pilot'), s = far();
    run(m, s, 500);
    expect(m.jets[0].mode).toBe('in');
    expect(m.hunt.targets.every(t => !t)).toBe(true);
    expect(m.traces).toEqual([]);
    expect(m.others(s)).toEqual([]);
    expect(m.fix(s)?.source).toMatch(/SEARCH|FLY TO/);
    expect(m.title(0)).toBe('HOSTILE');
  });
  it('corrects a report about one of our own', () => {
    for (const level of LEVELS) {
      const m = new Shadow(3, undefined, level);
      run(m, far(), 1200);
      const wrong = m.reports.filter(r => r.wrong);
      expect(wrong.length).toBe(SHADOW_LEVELS[level].wrong);
      for (const r of wrong) expect(m.calls.some(c => c.text.startsWith('Correction') && c.text.includes(r.place)) || r.told + SHADOW.correct > m.clock).toBe(true);
    }
  });
  it('remembers which fjords were searched, and forgets it again', () => {
    const m = new Shadow(1, undefined, 'pilot'), p = wayOf('middle').route.at(wayOf('middle').at[3]).pos, s = hang(v3(p.x, 4000, p.z + 9000));
    run(m, s, 120);
    const sum = () => m.searched.middle.reduce((a, b) => a + b, 0), was = sum();
    expect(was).toBeGreaterThan(0.15);
    expect(Math.max(...m.searched.east)).toBe(0);
    s.pos = v3(-95000, 3000, 95000);
    run(m, s, 60);
    expect(sum()).toBeLessThan(was);
  });
  it('is won once it is gone and nothing flies any more, whoever drove it off', () => {
    const m = new Shadow(1, undefined, 'pilot'), s = far();
    run(m, s, 300);
    m.fighters[0].gone = 'left';
    run(m, s, 1);
    expect(m.phase).toBe('home');
    expect(m.objective(s)).toContain('got away');
  });
});
