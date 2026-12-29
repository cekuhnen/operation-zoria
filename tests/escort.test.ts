import { beforeAll, describe, expect, it } from 'vitest';
import { gather, hueOf } from '../src/cockpit/contacts';
import { Su24 } from '../src/render/su24';
import { ESCORT, Escort } from '../src/sim/escort';
import { STEP, createFlight } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { standardLoad } from '../src/sim/loadout';
import { fromHeadingPitch, len, v3 } from '../src/sim/math';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { escort } from './escortPilot';
import { useRegion } from './heights';

beforeAll(() => useRegion('odesa'));
const task = (level: Level = 'pilot') => ({ kind: 'bombers', seed: 4, level }) as const;
const hit = (m: Escort, i: number, by: 'gun' | 'missile', n = 1) => { for (let k = 0; k < n; k++) (m as unknown as { wound(h: object): void }).wound({ target: m.known.length + i, by, off: v3(), way: v3(0, 0, 1) }); };

describe('the bombers', () => {
  it('fly out over the sea, launch and come home smoothly when nobody attacks', () => {
    for (const seed of [1, 2, 3]) {
      const m = new Escort(seed), s = createFlight('runway');
      for (const b of m.fighters) b.gone = 'left';
      let low = Infinity, gap = Infinity, wide = 0;
      expect(groundHeight(m.point.x, m.point.z)).toBe(0);
      for (let i = 0; i < 3600 * 14 && m.launches < 2; i++) {
        m.step(s, STEP);
        const [a, b] = m.bombers;
        low = Math.min(low, a.pos.y - groundHeight(a.pos.x, a.pos.z)); wide = Math.max(wide, len(v3(a.pos.x - b.pos.x, a.pos.y - b.pos.y, a.pos.z - b.pos.z))); gap = Math.min(gap, len(v3(a.pos.x - b.pos.x, a.pos.y - b.pos.y, a.pos.z - b.pos.z)));
      }
      expect([m.launches, m.released.length]).toEqual([2, 4]);
      expect(low).toBeGreaterThan(2000); expect(gap).toBeGreaterThan(40); expect(wide).toBeLessThan(400);
      for (let i = 0; i < 600; i++) m.step(s, STEP);
      expect(m.phase).toBe('home');
    }
  });
  it('are lost if you leave them alone', () => {
    for (const seed of [1, 2]) { const { m } = escort(seed, 'pilot', { how: 'away' }); expect(m.phase).toBe('failed'); expect(m.failure).toMatch(/shot down|launch point/); }
  }, 20000);
  it('turn back when badly hit, and one of two may be lost, but none on Veteran', () => {
    const end = (level: Level) => { const m = new Escort(4, standardLoad('bombers'), level), s = createFlight('runway'); hit(m, 1, 'missile', 6); m.step(s, STEP); return [m.lost, m.phase]; };
    expect(end('pilot')).toEqual([1, 'defend']); expect(end('veteran')).toEqual([1, 'failed']);
    const m = new Escort(4), s = createFlight('runway');
    m.bombers[0].frame.harm('hydraulics', 1); hit(m, 0, 'gun'); m.step(s, STEP);
    expect([m.bombers[0].hurt, m.bombers[0].leg, m.bombers[1].leg]).toEqual([true, 'home', 'out']);
  });
  it('are friends on every display, never a target, and hitting them is noticed', () => {
    const m = new Escort(4), s = createFlight('air');
    m.step(s, STEP);
    const ours = gather(m.radar, m.others(s), m.fix(s), m.selected).filter(c => c.name.startsWith('BOMBER'));
    expect(ours.map(c => [c.id, hueOf(c)])).toEqual([[null, '#8ff0c4'], [null, '#8ff0c4']]);
    for (let i = 0; i < 6; i++) { m.next(); expect(m.selected).toBeLessThan(m.fighters.length); }
    expect(m.hunt.targets.slice(m.fighters.length).some(Boolean)).toBe(false);
    hit(m, 0, 'gun'); expect(m.own).toBe(1);
  });
});

describe('the fighters', () => {
  /** One fighter attacks the bombers from behind; you are `range` metres to its side. */
  const scene = (range: number) => {
    const m = new Escort(4, standardLoad('bombers'), 'cadet'), s = createFlight('air'), b = m.bombers[0], [f] = m.fighters;
    m.step(s, STEP);
    const v = b.vel, k = 1 / len(v), hold = () => { Object.assign(s, { pos: v3(f.pos.x - v.z * k * range, f.pos.y, f.pos.z + v.x * k * range), vel: { ...v }, att: fromHeadingPitch(Math.atan2(v.x, -v.z), 0) }); };
    f.pos = v3(b.pos.x - v.x * 20, b.pos.y, b.pos.z - v.z * 20); f.vel = { ...v };
    return { m, s, f, after: (seconds: number) => { for (let i = 0; i < seconds * 60; i++) { hold(); m.damage.repair(); m.step(s, STEP); s.crashed = null; } const { drawn } = m as unknown as { drawn: Set<number> }; return drawn.has(0); } };
  };
  it('go for the bombers, turn on you when you come close, and lose interest after a while', () => {
    expect(scene(12000).after(1)).toBe(false);
    const near = scene(3500); expect(near.after(1)).toBe(true); expect(near.after(ESCORT.keen + 1)).toBe(false);
  });
  it('are not known before they attack', () => {
    const m = new Escort(4), s = createFlight('runway');
    m.step(s, STEP);
    expect(m.fighters.some(b => m.shows(b))).toBe(false);
    expect(m.fix(s)).toMatchObject({ source: 'FLY TO', name: 'BOMBERS' });
    expect(m.objective(s)).toMatch(/pass over in \d:\d\d/);
  });
});

describe('the whole mission', () => {
  it('can be won by a fair pilot who stays with the bombers', () => {
    const won = [1, 2, 3, 4].filter(seed => { const { m, seen } = escort(seed, 'cadet'); expect(seen.ground).toBeGreaterThan(1000); expect(seen.jump).toBeLessThan(6); return m.phase === 'home'; });
    expect(won.length).toBeGreaterThanOrEqual(3);
  }, 30000);
  it('is briefed for every level, with the time the bombers pass', () => {
    for (const level of ['cadet', 'pilot', 'veteran'] as const) { const b = briefing(task(level)); expect(b.task).toHaveLength(3); expect(b.place).toBe('Odesa coast, Ukraine'); }
    expect(briefing(task('veteran')).task[2]).toMatch(/Both bombers must come home/);
    expect(timeLeft(task(), standardLoad('bombers'))).toMatch(/pass over your airfield \d:\d\d after/);
  });
  it('gives a perfect flight 100 and saves the fighters', () => {
    const run = new Sortie(task(), standardLoad('bombers')), m = run.mission as Escort, s = createFlight('runway');
    for (const b of m.bombers) Object.assign(b, { launched: true, state: 'safe' });
    Object.assign(m, { phase: 'done', shot: { gun: 1, missile: 2, wing: 0 } }); s.touchdown = 1;
    const r = run.report(s);
    expect([r.score, r.success]).toEqual([100, true]);
    expect(run.result(r)).toMatchObject({ kind: 'bombers', fighters: 3 });
  });
  it('does not call bombers home while they are still in the air', () => {
    const run = new Sortie(task(), standardLoad('bombers')), s = createFlight('air');
    s.crashed = 'You collided with a bomber';
    const r = run.report(s);
    expect(r.lines[0].text).toBe('0 of 2 bombers brought home'); expect(r.facts).toContainEqual(['Bomber 1', 'Still in the air']);
  });
  it('draws the bomber at its true size', () => {
    const { x, z } = new Su24().size();
    expect(z).toBeGreaterThan(21.5); expect(z).toBeLessThan(23.2); expect(x).toBeGreaterThan(10.4); expect(x).toBeLessThan(17.6);
  });
});
