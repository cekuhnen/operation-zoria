import { beforeAll, describe, expect, it } from 'vitest';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { FIRST_MARK } from '../src/sim/pair';
import type { Level } from '../src/sim/levels';
import { loadout } from '../src/sim/loadout';
import { len, v3 } from '../src/sim/math';
import { NORTHWESTER, NORTHWESTER_LEVELS, Northwester, type Strength } from '../src/sim/northwester';
import { useRegion } from './heights';

const make = (seed = 1, level: Level = 'pilot', edge: Strength = {}) => new Northwester(seed, loadout(4), level, edge);
const you = (x = -9000, z = 9000) => { const s = createFlight('air'); s.pos = v3(x, 1500, z); s.vel = v3(0, 0, 200); s.flown = true; return s; };
/** Stays in one place, over the sea behind the airfield unless told otherwise, for this long. */
const wait = (m: Northwester, seconds: number, s: Flight = you(), each: () => void = () => {}) => { const at = { ...s.pos }; for (let i = 0; i < seconds * 60 && m.phase === 'defend'; i++) { s.pos = { ...at }; m.step(s, STEP); each(); } return s; };
const jets = (m: Northwester) => m.covers.flatMap(g => g.jets);
/** Both sides are in their fight, without flying there. */
const fighting = (m: Northwester) => { for (const g of m.holders) { g.stage = 'attack'; g.merged = true; for (const j of g.jets) j.pos = { ...m.arena(g.side) }; } };
const away = (a: { pos: { x: number; y: number; z: number } }, p: { x: number; y: number; z: number }) => len(v3(a.pos.x - p.x, a.pos.y - p.y, a.pos.z - p.z));

describe('Northwester: who is there', () => {
  beforeAll(() => useRegion('lofoten'));
  it('has four pairs, each jet with a number of its own, and meets Falk first', () => {
    const m = make();
    expect(m.covers.map(g => g.squad.name)).toEqual(['Falk', 'Haukka', 'Korp']);
    expect(jets(m).map(j => j.mark)).toEqual([0, 1, 2, 3, 4, 5].map(i => FIRST_MARK + i));
    expect(m.fix(you())).toMatchObject({ name: 'MEET', pos: m.falk.meet });
  });
  it('has the bombers and fighters of each level, half of the first ones on each side', () => {
    for (const level of ['cadet', 'pilot', 'veteran'] as const) {
      const m = make(1, level), r = NORTHWESTER_LEVELS[level];
      expect([0, 1].map(w => m.bears.filter(b => b.wave === w).length)).toEqual(r.waves);
      expect(m.fighters).toHaveLength(r.ahead + r.beside[0] + r.beside[1]);
      expect(m.foes('left')).toHaveLength(r.ahead / 2); expect(m.foes('right')).toHaveLength(r.ahead / 2);
    }
  });
  it('sends both waves to their launch line on time, the second one from another side', () => {
    const m = make(), r = m.rules, from = (w: number) => { const b = m.bears.find(q => q.wave === w)!; return Math.atan2(b.pos.x, -b.pos.z) * 180 / Math.PI; }, near = (w: number) => Math.min(...m.bears.filter(b => b.wave === w).map(b => Math.hypot(b.pos.x, b.pos.z)));
    expect(from(1) - from(0)).toBeCloseTo(NORTHWESTER.turn, 0);
    expect((near(1) - near(0)) / 200).toBeCloseTo(r.gap, -1);
  });
  it('puts Falk\'s fight in sight of the middle and Haukka\'s far from it', () => {
    const m = make(), l = m.arena('left'), r = m.arena('right'), mid = m['spot'](m['front'], 0);
    expect(Math.hypot(l.x - mid.x, l.z - mid.z)).toBeLessThan(15000); expect(Math.hypot(r.x - mid.x, r.z - mid.z)).toBeGreaterThan(20000);
  });
  it('can leave a pair or some bombers out', () => {
    const m = make(1, 'pilot', { without: ['haukka'], bombers: 3 });
    expect(m.haukka.able).toHaveLength(0); expect(m.falk.able).toHaveLength(2); expect(m.bears).toHaveLength(3);
  });
});

describe('Northwester: sides', () => {
  beforeAll(() => useRegion('lofoten'));
  it('keeps the fighters of one side to the pair that holds it', () => {
    const m = make(), at = (side: string) => m.fighters.find(b => m.flank[b.id] === side)!;
    expect(m['meets'](at('left'), m.falk)).toBe(true); expect(m['meets'](at('left'), m.haukka)).toBe(false);
    expect(m['meets'](at('middle'), m.falk)).toBe(false); expect(m['meets'](at('middle'), m.korp)).toBe(false);
  });
  it('asks for help once on Pilot, names the side first, and leaves if nobody comes', () => {
    const m = make(), said: string[] = []; fighting(m);
    let asked = 0, gone = 0, loose = 0;
    wait(m, 330, you(), () => {
      said.push(...m.calls.splice(0).filter(c => c.from).map(c => c.text));
      // Nobody falls in this test.
      for (const b of m.fighters) { b.plan = b.plan === 'leave' ? 'patrol' : b.plan; }
      if (!asked && m.asked) asked = m['clock']; if (!gone && m.holders.some(g => g.state === 'gone')) gone = m['clock']; if (!loose && m.loose.size) loose = m['clock'];
    });
    expect(said.filter(t => t.includes('Can you help')).length).toBeGreaterThanOrEqual(1);
    for (const t of said) expect(t).toMatch(/^(Left|Right|Coast|Middle): /);
    expect(gone - asked).toBeGreaterThanOrEqual(40); expect(loose - asked).toBeGreaterThanOrEqual(60);
  });
  it('stays in the fight when you come', () => {
    const m = make(); fighting(m); const g = m.falk; g.state = 'trouble'; g.left = 30;
    wait(m, 0.1, you()); expect(g.state).toBe('trouble');
    const s = you(); s.pos = { ...g.jets[0].pos, y: g.jets[0].pos.y + 500 }; m.step(s, STEP);
    expect(g.state).toBe('helped'); expect(m.helped).toBe(1); expect(g.stage).toBe('attack');
  });
  it('sends the fighters of an open side to you, and only then lets two attack at once', () => {
    const m = make(); wait(m, 0.1); const s = you(-30000, -60000), four = m.fighters.slice(0, 4);
    m['at'] = s; four.forEach((b, i) => { b.pos = v3(s.pos.x + 3000 + i * 500, 1500, s.pos.z); m.flank[b.id] = 'middle'; });
    const press = () => four.filter(b => m['presses'](b, s)).length;
    expect(press()).toBe(1); for (const b of four) m.loose.add(b.id); expect(press()).toBe(2);
    expect(m['alongside'](four[0])?.pos).toEqual(s.pos);
  });
  it('comes to help you in the middle once its own side is clear', () => {
    const m = make(); fighting(m); wait(m, 0.1);
    for (const b of m.foes('left')) b.gone = 'left';
    const b = m.fighters.find(q => m.flank[q.id] === 'middle')!, s = you(); s.pos = v3(m.falk.jets[0].pos.x + 9000, 6000, m.falk.jets[0].pos.z); b.pos = v3(s.pos.x + 4000, 6000, s.pos.z);
    m.step(s, STEP); m.step(s, STEP);
    expect(m.falk.state).toBe('clear'); expect(m.falk.supports).toBe(true); expect(m['meets'](b, m.falk)).toBe(true);
  });
  it('lets the pairs speak one after the other', () => {
    const m = make(), at: number[] = []; fighting(m); let t = 0;
    for (let i = 0; i < 4; i++) m['waiting'].push({ from: 'FALK', text: `Left: ${i}`, urgent: true });
    wait(m, 20, you(), () => { t += STEP; if (m.calls.splice(0).some(c => /^Left: \d$/.test(c.text))) at.push(t); });
    expect(at).toHaveLength(4); at.slice(1).forEach((x, i) => expect(x - at[i]).toBeGreaterThanOrEqual(NORTHWESTER.gap - 0.05));
  });
});

describe('Northwester: Korp and the way home', () => {
  beforeAll(() => useRegion('lofoten'));
  const launched = (m: Northwester) => { for (let i = 0; i < 3; i++) m['send']('cruise', v3(4000 + i * 300 - m['course'].x * 22000, 90, -m['course'].z * 22000), v3(m['course'].x * 195, 0, m['course'].z * 195), 0); };
  it('stops cruise missiles at the coast, and none of them while it is with you', () => {
    for (const forward of [false, true]) {
      const m = make(); launched(m); if (forward) { expect(m.summon()).toBe(''); expect(m.korp.forward).toBe(true); }
      wait(m, 100);
      if (forward) expect(m.stopped.pair).toBe(0); else { expect(m.stopped.pair).toBeGreaterThanOrEqual(2); expect(m.log).toContain('Cruise missile stopped by Korp'); }
    }
  });
  it('goes back to the coast when told again', () => {
    const m = make(), s = you(); m.summon(); wait(m, 90, s); const out = Math.hypot(m.korp.jets[0].pos.x, m.korp.jets[0].pos.z);
    expect(out).toBeGreaterThan(20000); m.summon(); wait(m, 120, s);
    expect(m.korp.forward).toBe(false); expect(Math.hypot(m.korp.jets[0].pos.x, m.korp.jets[0].pos.z)).toBeLessThan(15000);
  });
  it('flies home with you when it is over', () => {
    const m = make(); fighting(m); wait(m, 0.1);
    for (const b of m.bears) b.gone = 'shot'; for (const b of m.fighters) b.gone = 'left';
    const s = you(); s.pos = v3(-m['course'].x * 55000, 5000, -m['course'].z * 55000); s.vel = v3(m['course'].x * 220, 0, m['course'].z * 220);
    let slowest = Infinity;
    for (let i = 0; i < 205 * 60; i++) { s.pos = v3(s.pos.x + s.vel.x * STEP, s.pos.y, s.pos.z + s.vel.z * STEP); m.step(s, STEP); if (i > 60) slowest = Math.min(slowest, ...jets(m).map(j => len(j.vel))); }
    // Nobody crawls through the air to wait for you.
    expect(slowest).toBeGreaterThan(110);
    expect(m.phase).toBe('home'); for (const g of m.covers) { expect(g.able.length).toBeGreaterThan(0); for (const j of g.able) expect(away(j, s.pos), g.squad.name).toBeLessThan(1500); }
  });
});
