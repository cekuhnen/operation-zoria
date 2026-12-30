import { describe, expect, it } from 'vitest';
import { PLACES, isLand, project } from '../src/screens/europe';
import { DRAMATIC, STEP_SECONDS } from '../src/audio/theme';
import { dawnLook } from '../src/render/sky';
import { ABOVE_FROM, BAR, INTRO_SECONDS, SUN_SIDE, TITLE_AT, introAt, musicAt } from '../src/sim/intro';
import { contactAt, passes } from '../src/screens/scope';
import { type Quat, type Vec3, rotate, v3 } from '../src/sim/math';
import { cloudBase, cloudTop } from '../src/sim/skies';
import { LEVELS, type Level } from '../src/sim/levels';
import { MAX_PILOTS, PilotLog, type Result, best, totals } from '../src/sim/pilots';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const store = (start: Record<string, string> = {}) => { const data = { ...start }; return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } }; };
const flight = (o: Partial<Result> = {}): Result => ({ kind: 'raid', seed: 1, level: 'pilot', success: true, score: 80, grade: 'Very good', seconds: 600, date: '2026-12-24T20:00:00.000Z', note: 'Very good', drones: 5, ...o });

describe('pilot log', () => {
  it('saves pilots and results, and finds them again', () => {
    const s = store(), log = new PilotLog(s);
    expect(log.create('  Anna   Berg ', 'cadet')).toBe('');
    log.add(flight()); log.add(flight({ score: 95 })); log.add(flight({ success: false, score: 99, drones: 1 }));
    const again = new PilotLog(s);
    expect([again.current!.name, again.current!.level, again.problem]).toEqual(['Anna Berg', 'cadet', '']);
    expect(best(again.current, 'raid')!.score).toBe(95);
    expect(best(again.current, 'intercept')).toBeNull();
    expect(totals(again.current!)).toEqual({ flown: 3, completed: 2, drones: 11, fighters: 0, ground: 0, ships: 0, subs: 0, boats: 0, minutes: 30, average: 88 });
  });
  it('refuses empty, repeated and too many names', () => {
    const log = new PilotLog(store());
    expect(log.create('   ', 'pilot')).toMatch(/name/);
    for (let i = 0; i < MAX_PILOTS; i++) expect(log.create(`P${i}`, 'pilot')).toBe('');
    expect(log.create('One more', 'pilot')).toMatch(/room/);
    log.remove(log.pilots[0].id);
    expect(log.create('p1', 'pilot')).toMatch(/already/);
  });
  it('keeps results from two open tabs', () => {
    const s = store(), a = new PilotLog(s);
    a.create('Anna', 'pilot');
    const b = new PilotLog(s);
    a.add(flight({ seed: 1 })); b.add(flight({ seed: 2 })); a.add(flight({ seed: 3 }));
    expect(new PilotLog(s).current!.results.map(r => r.seed)).toEqual([1, 2, 3]);
  });
  it('never destroys a log it cannot read', () => {
    for (const raw of ['{broken', '{"version":1,"pilots":[{"id":"x"}]}', 'null']) {
      const s = store({ 'meridian-pilots': raw }), log = new PilotLog(s);
      expect(log.problem).toMatch(/copy of the original/);
      expect(Object.entries(s.data).find(([k]) => k.includes('damaged'))![1]).toBe(raw);
      expect(log.create('New', 'pilot')).toBe('');
    }
    const newer = '{"version":9,"pilots":[]}', s = store({ 'meridian-pilots': newer }), log = new PilotLog(s);
    log.create('New', 'pilot');
    expect(s.data['meridian-pilots']).toBe(newer);
    expect(log.saving).toBe(false);
  });
  it('still works for the session when saving is blocked or full', () => {
    const full = new PilotLog({ getItem: () => null, setItem: () => { throw new Error('full'); } });
    full.create('Anna', 'pilot'); full.add(flight());
    expect(full.current!.results).toHaveLength(1);
    expect(full.problem).toMatch(/Saving failed/);
    const none = new PilotLog(null);
    none.create('Anna', 'pilot'); none.add(flight());
    expect(none.current!.results).toHaveLength(1);
  });
});

describe('map of Europe', () => {
  it('has cities on land', () => {
    const cities: Record<string, [number, number]> = { Oslo: [10.8, 60], Stockholm: [17.8, 59.3], Helsinki: [24.9, 60.3], Tallinn: [24.8, 59.3], Riga: [24.2, 56.9], Vilnius: [25.3, 54.7], Warsaw: [21, 52.2], Kyiv: [30.5, 50.4], Lviv: [24, 49.8], Berlin: [13.4, 52.5], Paris: [2.3, 48.9], London: [-0.1, 51.5], Dublin: [-6.4, 53.3], Madrid: [-3.7, 40.4], Rome: [12.6, 41.9], Athens: [23.75, 38], Ankara: [32.9, 39.9], Bucharest: [26.1, 44.4], Copenhagen: [12.4, 55.7], Reykjavik: [-21.7, 64.1], Murmansk: [33.1, 68.9], Visby: [18.4, 57.6], Simferopol: [34.1, 45], Moscow: [37.6, 55.75], Perm: [56.2, 58], Cairo: [31.2, 30] };
    for (const [name, at] of Object.entries(cities)) expect(isLand(at), name).toBe(true);
  });
  it('has open water where the seas are', () => {
    const seas: Record<string, [number, number]> = { 'North Sea': [3, 56], Baltic: [19.5, 56], Bothnia: [20, 62.5], 'Gulf of Finland': [26, 59.9], 'Gulf of Riga': [23.6, 57.6], 'Norwegian Sea': [5, 67], 'Black Sea': [34, 43.3], Azov: [36.8, 46.1], Adriatic: [15.5, 43], Tyrrhenian: [12, 40], Aegean: [25, 39], Biscay: [-5, 45.5], 'Irish Sea': [-5, 53.8], Ladoga: [31.6, 60.6], 'White Sea': [38, 65.4], Caspian: [51, 42.5], 'East Mediterranean': [29, 33.5], Kattegat: [11.4, 56.8] };
    for (const [name, at] of Object.entries(seas)) expect(isLand(at), name).toBe(false);
  });
  it('has every region on land and inside the picture', () => {
    for (const p of PLACES) { expect(isLand(p.at), p.name).toBe(true); for (const v of project(p.at)) { expect(v).toBeGreaterThan(0.05); expect(v).toBeLessThan(0.95); } }
  });
});

describe('opening film', () => {
  const each = (from: number, to: number, see: (t: number) => void) => { for (let t = from; t < to; t += 0.05) see(t); };
  const apart = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  it('goes from the scope to the runway and into the cloud, each scene on a bar', () => {
    useRegion('lofoten');
    const seen: string[] = [], starts: number[] = [];
    each(0, INTRO_SECONDS, t => { const f = introAt(t); if (f.scene !== seen[seen.length - 1]) { seen.push(f.scene); starts.push(t - f.at); } });
    expect(seen).toEqual(['scope', 'lamps', 'door', 'cockpit', 'runway', 'climb', 'air']);
    for (const s of starts.slice(1)) { const bars = musicAt(s) / 16 / STEP_SECONDS; expect(bars).toBeCloseTo(Math.round(bars)); }
    each(0, ABOVE_FROM, t => { const f = introAt(t); for (const p of [f.own.pos, f.eye]) expect(p.y - groundHeight(p.x, p.z)).toBeGreaterThan(1); if (f.scene === 'runway' || f.scene === 'climb') expect(apart(f.eye, f.own.pos)).toBeGreaterThan(12); });
    // It leaves the ground on the runway, and the last thing you see is the inside of the cloud.
    expect(introAt(ABOVE_FROM - BAR - 0.05).own.pos.y).toBeGreaterThan(introAt(ABOVE_FROM - 2 * BAR + 0.05).own.pos.y + 5);
    const last = introAt(ABOVE_FROM - 0.9); expect(last.eye.y).toBeGreaterThan(cloudBase()); expect(last.eye.y).toBeLessThan(cloudTop());
    expect(dawnLook(0, SUN_SIDE, (cloudBase() + cloudTop()) / 2).far).toBeLessThan(200); expect(dawnLook(0, SUN_SIDE).far).toBeGreaterThan(50000);
  });
  it('has one contact on the scope, which comes south', () => {
    const met = passes(ABOVE_FROM - 5 * BAR); expect(met.length).toBeGreaterThanOrEqual(2); expect(met[0]).toBeLessThan(1.9);
    expect(contactAt(met[1]).z).toBeGreaterThan(contactAt(met[0]).z);
  });
  it('stays above the clouds and every mountain, camera included', () => {
    useRegion('lofoten');
    each(ABOVE_FROM, INTRO_SECONDS, t => { const f = introAt(t); for (const p of [f.own.pos, f.bear!.pos, f.eye]) { expect(p.y).toBeGreaterThan(cloudTop() + 100); expect(p.y - groundHeight(p.x, p.z)).toBeGreaterThan(100); } });
  });
  it('brings you up beside the bomber without ever touching it or the camera', () => {
    expect(apart(introAt(ABOVE_FROM + 0.5).own.pos, introAt(ABOVE_FROM + 0.5).bear!.pos)).toBeGreaterThan(300);
    each(ABOVE_FROM, INTRO_SECONDS, t => { const f = introAt(t); expect(apart(f.own.pos, f.bear!.pos)).toBeGreaterThan(40); expect(apart(f.eye, f.own.pos)).toBeGreaterThan(15); expect(apart(f.eye, f.bear!.pos)).toBeGreaterThan(35); });
    expect(apart(introAt(TITLE_AT).own.pos, introAt(TITLE_AT).bear!.pos)).toBeLessThan(70);
  });
  it('moves the way it points', () => {
    for (const t of [17, 20.5, 23, 28, 32, 50]) { const a = introAt(t).own, b = introAt(t + 0.1).own; expect(Math.sin(a.heading - Math.atan2(b.pos.x - a.pos.x, -(b.pos.z - a.pos.z)))).toBeCloseTo(0, 1); }
  });
  it('flies without a jerk: no sudden roll, pitch, turn or pull, and it banks towards the bomber before it slides there', () => {
    useRegion('lofoten');
    const dt = 0.05, turnBetween = (a: Quat, b: Quat) => 2 * Math.acos(Math.min(1, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w)));
    const speed = (t: number) => { const a = introAt(t).own.pos, b = introAt(t + dt).own.pos; return v3((b.x - a.x) / dt, (b.y - a.y) / dt, (b.z - a.z) / dt); };
    each(ABOVE_FROM - 2 * BAR, INTRO_SECONDS - 0.2, t => {
      if (introAt(t).scene !== introAt(t + 2 * dt).scene) return;
      const [a, b, c] = [0, dt, 2 * dt].map(d => introAt(t + d).own.att);
      expect(turnBetween(a, b) / dt, `turning at ${t}`).toBeLessThan(0.7);
      expect(Math.abs(turnBetween(b, c) - turnBetween(a, b)) / dt / dt, `starting to turn at ${t}`).toBeLessThan(2.5);
      expect(apart(speed(t), speed(t + dt)) / dt, `pull at ${t}`).toBeLessThan(25);
    });
    expect(rotate(introAt(26).own.att, v3(1, 0, 0)).y).toBeGreaterThan(0.15); expect(rotate(introAt(32).own.att, v3(1, 0, 0)).y).toBeLessThan(-0.15);
  });
  it('only ever gets lighter, and shows the title and the sun on the peak of the music', () => {
    each(0, INTRO_SECONDS - 0.1, t => expect(introAt(t + 0.05).dawn).toBeGreaterThanOrEqual(introAt(t).dawn));
    const peak = DRAMATIC.findIndex(b => (b.push ?? 0) >= 0.8) * 16 * STEP_SECONDS;
    expect(musicAt(TITLE_AT)).toBeCloseTo(peak);
    expect(introAt(TITLE_AT - 0.1).title).toBe(0); expect(introAt(TITLE_AT + 1).title).toBe(1);
    expect(dawnLook(introAt(TITLE_AT - 1).dawn, SUN_SIDE).light.y).toBeLessThan(-0.05);
    expect(dawnLook(introAt(TITLE_AT + 15).dawn, SUN_SIDE).light.y).toBeGreaterThan(0);
  });
  it('ends with the music', () => {
    expect(musicAt(INTRO_SECONDS)).toBeCloseTo(DRAMATIC.length * 16 * STEP_SECONDS);
  });
});

it('levels run from easy to hard', () => {
  const order: Level[] = ['cadet', 'pilot', 'veteran'], [a, b, c] = order.map(l => LEVELS[l]);
  for (const k of ['assist', 'hits', 'gap'] as const) { expect(a[k]).toBeGreaterThan(b[k]); expect(b[k]).toBeGreaterThan(c[k]); }
  for (const k of ['identify', 'press'] as const) { expect(a[k]).toBeLessThan(b[k]); expect(b[k]).toBeLessThan(c[k]); }
});
