import { beforeAll, describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { GEESE_LEVELS, WildGeese, geeseRules } from '../src/sim/geese';
import type { Heavies } from '../src/sim/heavies';
import { LEVELS, type Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { LongNight, NIGHT, NIGHT_LEVELS } from '../src/sim/longNight';
import { v3 } from '../src/sim/math';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { FIELD } from '../src/sim/terrain';
import { useRegion } from './heights';

const levels = Object.keys(LEVELS) as Level[];
/** Far behind the airfield, out of everybody's way. */
const wait = (m: Heavies, seconds: number) => { const s = createFlight('air'); s.vel = v3(0, 0, 200); s.flown = true; for (let i = 0; i < seconds * 60 && m.phase === 'defend'; i++) { s.pos = v3(-9000, 1500, 9000); m.step(s, STEP); } return s; };
const hit = (m: Heavies, n: number, more = {}) => m['wound']({ target: n, by: 'missile', pos: v3(), off: v3(), ...more } as Parameters<Heavies['wound']>[0]);

describe('wild geese', () => {
  beforeAll(() => useRegion('lofoten'));
  it('come in two waves of four to six, at their line in the promised time', () => {
    for (const level of levels) {
      const m = new WildGeese(3, undefined, level), r = GEESE_LEVELS[level], n = r.waves.reduce((a, b) => a + b, 0);
      expect(n).toBeGreaterThanOrEqual(4); expect(n).toBeLessThanOrEqual(6);
      expect(m.bears.length).toBe(n); expect(new Set(m.bears.map(b => b.wave)).size).toBe(2);
      expect(Math.abs(m.toLine - r.time)).toBeLessThan(15);
    }
  });
  it('win when nobody stops them', () => {
    const m = new WildGeese(3); wait(m, 900);
    expect(m.phase).toBe('failed'); expect(m.failure).toContain('airfield'); expect(m.launches).toBeGreaterThan(3); expect(m.scars.length).toBeGreaterThan(0);
  }, 60000);
  it('turn back after one good hit, without launching, and fall after more', () => {
    const m = new WildGeese(1);
    hit(m, m.prize);
    expect(m.bears[0].state).toBe('home'); expect(m.turned).toBe(1); expect(m.bears[0].gone).toBe('');
    for (let i = 0; i < 9 && !m.bears[0].gone; i++) hit(m, m.prize);
    expect(m.bears[0].gone).toBe('shot'); expect(m.turned).toBe(0); expect(m.felled.missile).toBe(1);
    expect(m.wrecks.some(w => w.kind === 'tu95')).toBe(true);
  });
  it('turn back after one radar missile, wherever it strikes, and you are told whose it was', () => {
    for (let seed = 1; seed <= 12; seed++) for (const off of [v3(8, 0, 0), v3(-8, 0, 0), v3(0, 0, -8), v3(0, 0, 8), v3(0, 8, 0)]) {
      const m = new WildGeese(seed); hit(m, m.prize, { kind: 'rdr', off });
      expect(m.bears[0].state).toBe('home'); expect(m.news).toMatch(/^Your missile hit a bomber\. It .* turns for home$/);
    }
    const m = new WildGeese(1); hit(m, m.prize, { kind: 'rdr', wing: true, mate: 1 }); expect(m.news).toMatch(/^Two's missile hit a bomber/);
    const g = new WildGeese(1); hit(g, g.prize, { by: 'gun' }); expect(g.bears[0].state).toBe('in');
  });
  it('are over once every bomber is stopped and nothing flies any more', () => {
    const m = new WildGeese(1);
    for (const b of m.bears) for (let i = 0; i < 9 && b.state === 'in'; i++) hit(m, m.prize + b.id);
    wait(m, 0.1); expect(m.phase).toBe('home'); expect(m.cover.stage).toBe('home');
  });
  it('leave the shots of others to others', () => {
    const m = new WildGeese(2);
    for (let i = 0; i < 9 && !m.bears[0].gone; i++) hit(m, m.prize, { wing: true, post: true });
    for (let i = 0; i < 9 && !m.bears[1].gone; i++) hit(m, m.prize + 1, { wing: true, pair: true });
    expect([m.felled.post, m.felled.pair, m.felled.missile]).toEqual([1, 1, 0]);
  });
  it('are fewer after earlier losses, from the largest wave first, but never none', () => {
    expect(geeseRules('veteran', { bombers: 4 }).waves).toEqual([2, 2]); expect(geeseRules('pilot', { bombers: 4 }).waves).toEqual([2, 2]);
    expect(geeseRules('pilot', { bombers: 0 }).waves).toEqual([1]);
    expect(new WildGeese(1, undefined, 'pilot', { bombers: 0, jets: 0 }).bears.length).toBe(1);
  });
  it('are met together with the F-35s, and the meeting point returns once a chosen target is gone', () => {
    const m = new WildGeese(1), s = createFlight('air'); s.pos = v3(0, 3000, 0);
    expect(m.fix(s)?.name).toBe('MEET');
    m.pick(m.prize); expect(m.fix(s)).toMatchObject({ name: 'HOSTILE', side: 'hostile' });
    for (let i = 0; i < 12 && !m.bears[0].gone; i++) hit(m, m.prize);
    wait(m, 0.1); expect(m.fix(s)?.name).toBe('MEET');
    for (let i = 0; i < 14; i++) { m.next(); expect(m.fix(s)?.name).not.toMatch(/Falk|F-35/); }
  });
});

describe('the long night', () => {
  beforeAll(() => useRegion('lapland'));
  it('brings drones, then cruise missiles, then bombers, each reported in time', () => {
    for (const level of levels) {
      const m = new LongNight(2, undefined, level), r = NIGHT_LEVELS[level];
      expect(m.inbound.length).toBe(r.drones + r.decoys); expect(m.inbound.every(f => f.what !== 'cruise')).toBe(true);
      expect(m.fighters.some(b => m.shows(b))).toBe(false); expect(m['contact'](m.prize)).toBeNull();
      const first = Math.min(...m.danger.map(f => m.arrives(f))); expect(Math.abs(first - NIGHT.drones.arrive)).toBeLessThan(15);
      m.prepare(NIGHT.cruise.arrive - NIGHT.cruise.told + 1); expect(m.flyers.filter(f => f.what === 'cruise' && m.inbound.includes(f)).length).toBe(r.cruise);
      m.prepare(r.line - NIGHT.told - (NIGHT.cruise.arrive - NIGHT.cruise.told)); expect(m['contact'](m.prize)).not.toBeNull();
    }
  });
  it('never shows a decoy for what it is until somebody is near', () => {
    const m = new LongNight(2), f = m.flyers.find(q => q.what === 'decoy')!, s = createFlight('air');
    expect(m['nameOf'](m.first + f.id)).toBe('DRONE');
    s.pos = v3(f.pos.x, f.pos.y + 300, f.pos.z + 1500); s.vel = v3(0, 0, -200); s.flown = true; m.pick(m.first + f.id); m.step(s, STEP);
    expect(f.known).toBe(true); expect(m['nameOf'](m.first + f.id)).toBe('DECOY'); expect(m.danger).not.toContain(f); expect(m.selected).not.toBe(m.first + f.id);
  });
  it('loses the airfield when nobody flies, and a decoy never does harm', () => {
    const first = new LongNight(2); wait(first, 1200);
    expect(first.phase).toBe('failed'); expect(first.places[0].hits).toBe(first.places[0].stands + 1);
    const m = new LongNight(2); m.places[0].stands = 99; wait(m, 560);
    expect(m.log.filter(t => t.includes('decoy came down')).length).toBeGreaterThan(0);
    expect(m.places[0].hits + m.places[1].hits).toBe(m.flyers.filter(f => f.gone === 'hit' && f.what !== 'decoy').length);
  }, 60000);
  it('goes on without the radar station, but the ground sees less', () => {
    const m = new LongNight(2); m.places[1].hits = m.places[1].stands + 1;
    expect(m.dark).toBe(true); wait(m, 6); const a = JSON.stringify(m['picture'].place(m.first)); wait(m, 12); expect(JSON.stringify(m['picture'].place(m.first))).toBe(a);
    expect(m.phase).toBe('defend');
  });
  it('brings a third, better fighter for veterans only, and the briefing says how many', () => {
    const words = { cadet: 'with an Su-35.', pilot: 'with two Su-35s.', veteran: 'with three Su-35s.' };
    for (const level of levels) {
      const m = new LongNight(2, undefined, level);
      expect(m.fighters).toHaveLength(NIGHT_LEVELS[level].foes);
      expect(briefing({ kind: 'night', level }).situation).toContain(words[level]);
      const same = m['skill'].hurt === LEVELS[level].hurt && m['skill'].aim === LEVELS[level].aim && m['skill'].flare === LEVELS[level].flare;
      expect(same, level).toBe(level !== 'veteran');
    }
    expect(new WildGeese(3, undefined, 'veteran')['skill']).toBe(LEVELS.veteran);
  });
  it('has its radar station on land, away from the airfield', () => { const p = new LongNight(1).places[1].pos; expect(p.y).toBeGreaterThan(FIELD.elevation + 15); expect(Math.hypot(p.x, p.z)).toBeGreaterThan(8000); });
});

describe('both of them', () => {
  it('have a briefing, loads and a time for each level and group', () => {
    for (const kind of ['geese', 'night'] as const) { useRegion(kind === 'geese' ? 'lofoten' : 'lapland'); for (const level of levels) for (const jets of [0, 1, 2]) {
      const task = { kind, seed: 4, level, setup: { title: '', story: '', notes: [], start: 0, edge: { jets } } }, b = briefing(task), all = JSON.stringify(b);
      expect(all).not.toMatch(/undefined|NaN|\(U\)|sends Two|rogue/); expect(b.task.length).toBeGreaterThan(3); if (kind === 'night') expect(all.includes('no jet left')).toBe(jets === 0);
      expect(PRESETS[kind]!.length).toBeGreaterThan(2); expect(timeLeft(task, { rails: PRESETS[kind]![0].rails, pod: false })).toMatch(/\d:\d\d/);
    } }
  });
  it('end in a debriefing with tracks', () => {
    for (const kind of ['geese', 'night'] as const) {
      useRegion(kind === 'geese' ? 'lofoten' : 'lapland');
      const run = new Sortie({ kind, seed: 1, level: 'pilot', wing: true }, { rails: PRESETS[kind]![0].rails, pod: false }), s = createFlight('air'); s.pos = v3(0, 2500, 0); s.flown = true;
      for (let i = 0; i < 600; i++) run.step(s, STEP);
      const r = run.report(s); expect(JSON.stringify(r)).not.toMatch(/undefined|NaN|null,null/); expect(r.paths.some(p => p.who === 'bomber')).toBe(true);
    }
  });
});
