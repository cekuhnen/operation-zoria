import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { loadout } from '../src/sim/loadout';
import { len, v3 } from '../src/sim/math';
import { POSITIONS, ROOKS, ROOK_LEVELS, Rooks } from '../src/sim/rooks';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';
import { abroad, houses } from './landmarks';

beforeAll(() => { useRegion('border'); });
afterAll(() => { useRegion('carpathians'); });
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const start = (seed: number, level: Level = 'pilot') => new Rooks(seed, loadout(4), level);
/** You circle over the airfield, far from all of it. */
const away = () => { const s = createFlight('air'); s.flown = true; return s; };
const run = (m: Rooks, seconds: number, s = away(), each?: () => void) => { for (let t = 0; t < seconds && (m.phase === 'defend'); t += STEP) { s.pos = v3(0, 2500, 9000); s.vel = v3(200, 0, 0); m.step(s, STEP); each?.(); } return s; };
const some = (level: Level, ok: (m: Rooks) => boolean) => { for (let n = 1; n < 60; n++) { const m = start(n, level); if (ok(m)) return m; } throw new Error('no such flight'); };

describe('the rooks', () => {
  it('attack positions on our side, away from homes', () => {
    const away = houses();
    for (const p of POSITIONS) { expect(abroad([p.at.x, p.at.z]) % 2, p.name).toBe(0); expect(away([p.at.x, p.at.z]), p.name).toBeGreaterThan(2500); }
  });
  it('always start on the Russian side', () => {
    for (let n = 1; n < 40; n++) for (const b of start(n, 'veteran').rooks) if (!b.ours) expect(abroad([b.pos.x, b.pos.z]) % 2, `flight ${n}`).toBe(1);
  });
  it('come from somewhere else on each flight, and from the same place after a restart', () => {
    const from = (n: number) => { const m = start(n), b = m.rooks[0]; return `${Math.round(b.pos.x)} ${Math.round(b.pos.z)}`; };
    expect(new Set(Array.from({ length: 12 }, (_, n) => from(n + 1))).size).toBe(12);
    expect(from(5)).toBe(from(5));
    const goals = new Set(Array.from({ length: 12 }, (_, n) => start(n + 1).positions[0].name));
    expect(goals.size).toBeGreaterThan(3);
  });
  it('fly low, and only inside the circle that people report', () => {
    for (const seed of [1, 2, 3]) {
      const m = start(seed);
      let high = 0, count = 0, told = 0;
      run(m, 240, away(), () => {
        for (const c of m.circles) { told++; for (const b of m.rooks) if (b.group === c.group && !b.gone && b.state !== 'home') expect(flat(b.pos, c.pos)).toBeLessThan(c.reach); }
        for (const b of m.rooks) if (!b.gone) { count++; high += b.pos.y - groundHeight(b.pos.x, b.pos.z); expect(b.pos.y).toBeGreaterThan(groundHeight(b.pos.x, b.pos.z)); }
      });
      expect(told).toBeGreaterThan(1000);
      expect(high / count).toBeLessThan(220);
    }
  });
  it('win if nobody stops them', () => {
    const m = start(2);
    run(m, 700);
    expect(m.phase).toBe('failed'); expect(m.drops).toBe(ROOK_LEVELS.pilot.allow + 1); expect(m.failure).toMatch(/troops/);
  });
  it('never tell you more than has been heard: no name, no place before the first report', () => {
    const m = start(3), s = away();
    m.step(s, STEP);
    expect(m.fix(s)!.source).toBe('FLY TO'); expect(m.circles).toEqual([]); expect(m.sweep()).toBeNull(); expect(m.others(s)).toEqual([]);
    run(m, 130, s);
    expect(m.fix(s)!.source).toBe('SEARCH'); expect(m.sweep()).not.toBeNull();
    expect(m.calls.some(c => /very low, heard about \d+ km .* of position \w+, heading/.test(c.text))).toBe(true);
    expect(m.title(0)).toBe('HOSTILE');
  });
  it('swerve when they notice you, lose time by it, and then press on', () => {
    const m = start(4), s = away(), b = m.rooks[0];
    run(m, 170, s);
    expect(b.gone).toBe(''); expect(b.state).toBe('in');
    const seen = new Set<string>();
    for (let t = 0; t < 40; t += STEP) { const v = len(b.vel); s.pos = v3(b.pos.x - b.vel.x / v * 1200, b.pos.y + 300, b.pos.z - b.vel.z / v * 1200); s.vel = { ...b.vel }; m.step(s, STEP); seen.add(b.state); if (b.gone) break; }
    expect([...seen].some(x => x === 'dodge' || x === 'turn')).toBe(true);
  });
  it('are armoured: one that is badly hit turns back, and that counts', () => {
    const m = some('pilot', q => q.rooks.length === 2), s = away();
    run(m, 160, s);
    for (const b of m.rooks) { b.frame.round(v3(1.05, -0.1, 1.8), v3(0, 0, -1), 99); m['wound']({ target: b.id, by: 'gun', off: v3(), way: v3(0, 0, -1) } as never); if (!b.gone && b.state !== 'home') m['quits'](b, 'x'); }
    run(m, 3, s);
    expect(m.coming).toEqual([]); expect(m.phase).toBe('home'); expect(m.drops).toBe(0);
  });
  it('may be one of ours on veteran only, and shooting it down loses the mission', () => {
    for (const level of ['cadet', 'pilot'] as const) for (let n = 1; n < 25; n++) expect(start(n, level).rooks.some(b => b.ours)).toBe(false);
    const m = some('veteran', q => q.rooks.some(b => b.ours)), s = away(), b = m.rooks.find(q => q.ours)!;
    while (b.gone) run(m, 5, s);
    expect(m.sideOf(b.id)).toBe('unknown'); expect(m.title(0)).toBe('UNKNOWN');
    expect(m.hunt.targets[b.id]).toBeNull();
    m['crash'](b, 'blast');
    expect(m.phase).toBe('failed'); expect(m.failure).toMatch(/our own/);
  });
  it('gives Two an area to search, and Two tells you what it finds', () => {
    const go = new Sortie({ kind: 'rooks', seed: 2, level: 'pilot', wing: true }, loadout(4)), m = go.mission as Rooks, s = away(), said: string[] = [];
    const radio = go.radio.say.bind(go.radio);
    go.radio.say = ((from: never, text: string, ...more: never[]) => { said.push(`${from}: ${text}`); return radio(from, text, ...more); }) as never;
    let found = false, fast = 0;
    for (let t = 0; t < 330 && m.phase === 'defend' && !found; t += STEP) {
      s.pos = v3(2000, 2500, 6000); s.vel = v3(200, 0, 0); s.fuel = 2000; go.step(s, STEP);
      if (m.called && go.wing!.order === 'join') go.give('search');
      if (go.wing!.order === 'look') fast = Math.max(fast, len(go.wing!.vel));
      found = m.rooks.some(b => m.shared(b.id));
    }
    expect(found, said.join('\n')).toBe(true);
    // Straight there, but no faster than you could.
    expect(fast).toBeGreaterThan(270); expect(fast).toBeLessThan(350);
    go.step(s, STEP);
    expect(said.some(t => /^TWO: I have (them|something)/.test(t)), said.join('\n')).toBe(true);
    const i = m.rooks.findIndex(b => m.shared(b.id)); m.pick(i);
    expect(m.fix(s)!.source).toBe('GROUND');
  });
  it('sends Two to the new area when a second pair is heard, because you are still busy with the first', () => {
    const m = some('pilot', q => q.rooks.length === 4), s = away();
    while (!m.circles.length) run(m, 5, s);
    m.pick(0);
    const look = m.sweep()!, near = (k: number) => flat(look.spot()!.pos, m.circle(k)!.pos);
    expect(near(0)).toBeLessThan(m.circle(0)!.reach);
    while (m.circles.length < 2 && m.phase === 'defend') run(m, 5, s);
    expect(near(1)).toBeLessThan(m.circle(1)!.reach); expect(near(0)).toBeGreaterThan(m.circle(0)!.reach);
  });
  it('come one pair after the other, not both at once', () => {
    const m = some('pilot', q => q.rooks.length === 4), s = away(), heard: number[] = [];
    run(m, 330, s, () => { for (const k of [0, 1]) if (heard[k] === undefined && m.rooks.some(b => b.group === k && b.gone !== 'later')) heard[k] = m.time; });
    expect(heard[0]).toBeGreaterThan(100); expect(heard[1] - heard[0]).toBeGreaterThan(ROOKS.second[0] - 2);
  });
  it('leaves nobody waiting: the first pair is heard soon, and the second soon after', () => {
    for (let n = 1; n < 20; n++) { const m = start(n), due = m['due'] as number[]; expect(due[0]).toBeLessThanOrEqual(ROOKS.first[1]); if (due[1]) expect(due[1] - due[0]).toBeLessThanOrEqual(ROOKS.second[1]); }
  });
});
