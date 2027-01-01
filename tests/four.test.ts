import { beforeAll, describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { FOUR, FOUR_LEVELS, Four } from '../src/sim/four';
import { LEVELS, type Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const levels = Object.keys(LEVELS) as Level[], flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
beforeAll(() => useRegion('lofoten'));
const idle = (seed: number, level: Level = 'pilot', edge = {}) => { const m = new Four(seed, undefined, level, edge), s = createFlight('runway'); for (let i = 0; i < 60 * 1200 && m.phase === 'strike'; i++) m.step(s, STEP); return m; };

describe('four from two fields', () => {
  it('has two sites too far apart for one pair, on dry land, and a safe place to meet', () => {
    for (const level of levels) for (let seed = 1; seed < 30; seed++) {
      const m = new Four(seed, undefined, level), r = FOUR_LEVELS[level], n = (what: string, side: number) => m.targets.filter(t => t.what === what && m.side[t.id] === side).length;
      expect([n('dump', 0), n('dump', 1), n('radar', 0), n('radar', 1), n('gun', 0), n('gun', 1)]).toEqual([r.dumps, r.dumps, r.radars, 1, r.guns, 1]); expect(r.need).toBeGreaterThan(r.dumps);
      expect(flat(m.sites[0], m.sites[1])).toBeGreaterThan(15000); for (const t of m.targets) expect(groundHeight(t.pos.x, t.pos.z)).toBeGreaterThan(0.5);
      for (const t of m.up) { expect(flat(t.pos, m.pair.meet)).toBeGreaterThan(15000); expect(flat(t.pos, m['hold'])).toBeGreaterThan(FOUR.clear); }
    }
  });
  it('is not won without you, however long it takes: Korp only burns what is at its own site', () => {
    for (const level of levels) for (let seed = 1; seed < 4; seed++) { const m = idle(seed, level); expect(m.phase).toBe('strike'); expect(m.burnt).toBeLessThan(m.rules.need); expect(m.pair.met).toBe(false); expect(m.standing(0).length).toBe(m.rules.dumps); expect(m.targets.filter(t => t.gone).every(t => t.theirs)).toBe(true); }
  }, 60000);
  it('gives Korp the hit when its bomb lands beside the target, and needs no wingman for that', () => {
    const m = new Four(2), t = m.targets.find(q => q.what === 'dump' && m.side[q.id] === 1)!;
    m.weapons.flying.push({ id: 950, age: 1, target: t.id, spent: false, kind: 'gbu', trail: [], wing: true, pair: true, pos: v3(t.pos.x + 22, t.pos.y + 3, t.pos.z), vel: v3(0, -200, 0) });
    const s = createFlight('runway'), hits = []; for (let i = 0; i < 30; i++) hits.push(...m.weapons.step(s, m['alive'](), -1, STEP));
    expect(hits.length).toBeGreaterThan(0); expect(hits.every(h => h.pair)).toBe(true);
  });
  it('stays open without anybody, and says who is missing', () => { const m = idle(1, 'pilot', { jets: 0 }); expect(m.phase).toBe('strike'); expect(m.burnt).toBe(0); expect(m.status).toContain('cannot come'); }, 30000);
  it('has Korp wait for you, and both sites warned by the first hit', () => {
    const m = new Four(2), s = createFlight('air'); s.flown = true; const at = (x: number, z: number, y = 3000) => { s.pos = v3(x, y, z); s.vel = v3(0, 0, -200); };
    for (let i = 0; i < 60 * 400 && !m.pair.met; i++) { at(m.pair.meet.x, m.pair.meet.z); m.step(s, STEP); } expect(m.pair.met).toBe(true); expect(m.meeting).toBe(false); expect(m.side[m.selected]).toBe(0);
    for (let i = 0; i < 60 * 60; i++) { at(0, 0); m.step(s, STEP); } expect(m.pair.going).toBe(false); expect(m.alarm).toBeNull();
    const [a] = m.sites; for (let i = 0; i < 60; i++) { at(a.x, a.z + FOUR.signal - 500, 200); m.step(s, STEP); } expect(m.pair.going).toBe(true);
    m['wound']({ target: 0, by: 'missile', kind: 'gbu', pos: a }); m.step(s, STEP); expect(m.alarm).not.toBeNull(); expect(m.calls.concat().some(c => c.text.includes('warned'))).toBe(true);
  }, 30000);
  it('leaves you all the time you need after the alarm, also to land for more weapons', () => {
    const m = new Four(2, undefined, 'pilot', { jets: 0 }), s = createFlight('runway'); s.flown = true; m['wound']({ target: 0, by: 'missile', kind: 'gbu', pos: m.sites[0] });
    m.weapons.rails.fill(null); expect(m.weapons.missiles).toBe(0);
    for (let i = 0; i < 60 * 1800; i++) m.step(s, STEP);
    expect(m.alarm).not.toBeNull(); expect(m.phase).toBe('strike'); expect(m.dumps).toBe(m.total - 1); expect(m.weapons.missiles).toBeGreaterThan(0);
  }, 60000);
  it('keeps Two away from the other site while Korp is there', () => { const m = new Four(1); m.pair.stage = 'attack'; expect(m.hunt.targets.every((t, i) => !t || m.side[i] === 0)).toBe(true); m.pair.stage = 'home'; expect(m.hunt.targets.some((t, i) => t && m.side[i] === 1)).toBe(true); });
  it('silences only the radars near the goal of a hunter', () => {
    const m = new Four(1), far = m.targets.find(t => t.radar && m.side[t.id] === 1)!, near = m.targets.find(t => t.radar && m.side[t.id] === 0)!; m['active'] = near.id;
    const shot = { id: 1, age: 5, target: far.id, spent: false, kind: 'arm' as const, trail: [], pos: v3(), vel: v3() }; m.weapons.flying.push(shot); expect(m.silent).toBe(false); shot.target = near.id; expect(m.silent).toBe(true);
  });
  it('has a briefing, loads, a clock and a debriefing', () => {
    for (const level of levels) for (const jets of [0, 1, 2]) { const task = { kind: 'four' as const, seed: 4, level, setup: { title: '', story: '', notes: [], start: 0, edge: { jets } } }, all = JSON.stringify(briefing(task)); expect(all).not.toMatch(/undefined|NaN|  | :/); expect(all.includes('Korp')).toBe(jets > 0); expect(all).toContain('no time limit'); expect(timeLeft(task, { rails: PRESETS.four![0].rails, pod: false })).toMatch(/no time limit/); }
    const run = new Sortie({ kind: 'four', seed: 1, level: 'pilot', wing: true }, { rails: PRESETS.four![0].rails, pod: false }), s = createFlight('air'); s.pos = v3(0, 2500, 0); s.flown = true; for (let i = 0; i < 300; i++) run.step(s, STEP);
    const r = run.report(s); expect(JSON.stringify(r)).not.toMatch(/undefined|NaN/); expect(r.paths.filter(p => p.who === 'friend').length).toBe(2);
  });
});
