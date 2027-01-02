import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { Pallet, Tp84 } from '../src/render/tp84';
import { Waters } from '../src/render/waters';
import { Escort } from '../src/sim/escort';
import { STEP, createFlight } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { HOME, standardLoad } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { TRANSPORT, ZONE } from '../src/sim/transport';
import { escort } from './escortPilot';
import { useRegion } from './heights';

beforeAll(() => useRegion('gotland'));
const task = (level: Level = 'pilot') => ({ kind: 'transport', seed: 4, level }) as const;
const make = (seed = 4, level: Level = 'pilot') => new Escort(seed, standardLoad('transport'), level, TRANSPORT);
const hit = (m: Escort, n = 1) => { for (let k = 0; k < n; k++) (m as unknown as { wound(h: object): void }).wound({ target: m.known.length, by: 'missile', off: v3(), way: v3(0, 0, 1) }); };

describe('the transport', () => {
  it('drops five pallets on dry open meadow, far from every mapped house, and flies home', () => {
    const file = readFileSync('public/terrain/gotland-houses.bin'), h = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const town = (JSON.parse(readFileSync('public/terrain/gotland-map.json', 'utf8')) as { buildings?: number[][] }).buildings ?? [];
    const cover = gunzipSync(readFileSync('public/terrain/gotland-cover.bin')), n = Math.sqrt(cover.length / 2), size = 200000 / n;
    // The land cover knows nothing of the lakes; those come from their own map.
    const lakes = new Waters(JSON.parse(readFileSync('public/terrain/gotland-water.json', 'utf8')));
    expect(lakes.at(27300, -18900)).toBe(true);
    for (const seed of [1, 2, 3]) {
      const m = make(seed), s = createFlight('runway');
      for (const b of m.fighters) b.gone = 'left';
      let low = Infinity, away = 0;
      for (let i = 0; i < 3600 * 14 && m.phase === 'defend'; i++) { m.step(s, STEP); const { pos } = m.bombers[0]; low = Math.min(low, pos.y - groundHeight(pos.x, pos.z)); if (m.released.length && !away) away = pos.y; }
      // With nobody left to attack it counts as safe at once, while the pallets are still in the air.
      for (let i = 0; i < 3600 * 1.5; i++) m.step(s, STEP);
      expect([m.phase, m.launches, m.released.length]).toEqual(['home', 1, 5]);
      // Low for the drop, but never dangerously so.
      expect(low).toBeGreaterThan(300); expect(away).toBeLessThan(520);
      for (const r of m.released) {
        expect(r.down).toBe(true); expect(r.pos.y).toBe(groundHeight(r.pos.x, r.pos.z)); expect(r.pos.y).toBeGreaterThan(3);
        expect(Math.hypot(r.pos.x - ZONE.x, r.pos.z - ZONE.z)).toBeLessThan(500);
        // 1 is forest and 0 is water.
        expect(cover[Math.floor((r.pos.z + 1e5) / size) * n + Math.floor((r.pos.x + 1e5) / size)] >> 5).toBeGreaterThan(1);
        for (const [dx, dz] of [[0, 0], [80, 0], [-80, 0], [0, 80], [0, -80]]) expect(lakes.at(r.pos.x + dx, r.pos.z + dz)).toBe(false);
        let near = Infinity;
        for (let j = 0; j < h.length; j += 2) near = Math.min(near, Math.hypot((h[j] & 0x3ffff) - 1e5 - r.pos.x, (h[j + 1] & 0x3ffff) - 1e5 - r.pos.z));
        for (const b of town) near = Math.min(near, Math.hypot(b[3] / 10 - r.pos.x, b[4] / 10 - r.pos.z));
        expect(near).toBeGreaterThan(700);
      }
    }
  }, 30000);
  it('goes on to the drop zone when badly hit, more slowly', () => {
    const m = make(), s = createFlight('runway'), b = m.bombers[0];
    for (const f of m.fighters) f.gone = 'left';
    b.frame.harm('hydraulics', 1); b.frame.harm('radar', 1); hit(m);
    expect([b.hurt, b.leg]).toEqual([true, 'out']);
    b.frame.fire = null; b.doomed = false;
    for (let i = 0; i < 3600; i++) m.step(s, STEP);
    expect(Math.hypot(b.vel.x, b.vel.z)).toBeCloseTo(TRANSPORT.hurt, 0);
    expect(m.phase).toBe('defend');
  });
  it('is the only one: losing it loses the mission on every level', () => {
    for (const level of ['cadet', 'pilot', 'veteran'] as const) { const m = make(4, level), s = createFlight('runway'); hit(m, 9); m.step(s, STEP); expect([m.phase, m.failure]).toEqual(['failed', 'The transport was shot down']); expect(m.wrecks[0].kind).toBe('tp84'); }
  });
  it('is lost if you leave it alone', () => {
    for (const seed of [1, 2]) expect(escort(seed, 'pilot', { how: 'away', kind: 'transport' }).m.phase).toBe('failed');
  }, 60000);
});

describe('the whole mission', () => {
  it('can be won by a fair pilot, and the fight begins before the drop', () => {
    let early = 0;
    const won = [1, 2, 3, 4].filter(seed => { const { m, seen } = escort(seed, 'cadet', { kind: 'transport', watch: m => { if (!m.launches && m.fighters.some(b => m.shows(b))) early |= 1 << seed; } }); expect(seen.jump).toBeLessThan(6); return m.phase === 'home'; });
    expect(won.length).toBeGreaterThanOrEqual(3); expect(early).toBe(30);
  }, 30000);
  it('sends the second fighter some way behind the first', () => {
    const m = make(), [a, b] = m.fighters, far = (p: { x: number; z: number }) => Math.hypot(p.x, p.z);
    expect(m.fighters).toHaveLength(3); expect(far(b.pos) - far(a.pos)).toBeGreaterThan(6000);
    expect(make(4, 'cadet').fighters).toHaveLength(2);
  });
  it('is briefed on Gotland as an invented crisis, never as bombers', () => {
    expect(HOME.transport).toBe('gotland');
    for (const level of ['cadet', 'pilot', 'veteran'] as const) { const b = briefing(task(level)); expect(b.place).toBe('Gotland, Sweden'); expect(b.situation).toMatch(/Fictional scenario/); expect(JSON.stringify(b)).not.toMatch(/bomber/i); }
    expect(timeLeft(task(), standardLoad('transport'))).toMatch(/transport passes your airfield \d:\d\d after/);
    const said: string[] = [];
    for (const how of ['guard', 'away'] as const) { const { m, run, s } = escort(3, 'pilot', { how, kind: 'transport', watch: (m, s) => { said.push(m.objective(s), m.alert(s)); } }), r = run.report(s); said.push(...m.log.map(String), ...r.lines.map(l => l.text), ...r.facts.flat(), m.failure); }
    expect(said.filter(t => /bomber|undefined/i.test(t))).toEqual([]);
  }, 60000);
  it('gives a perfect flight 100', () => {
    const run = new Sortie(task(), standardLoad('transport')), m = run.mission as Escort, s = createFlight('runway');
    Object.assign(m.bombers[0], { launched: true, state: 'safe' });
    Object.assign(m, { phase: 'done', shot: { gun: 1, missile: 2, wing: 0 } }); s.touchdown = 1;
    const r = run.report(s);
    expect([r.score, r.success]).toEqual([100, true]);
    expect(r.lines.map(l => l.text)).toEqual(expect.arrayContaining(['Transport brought home', 'Supplies dropped']));
    expect(run.result(r)).toMatchObject({ kind: 'transport', fighters: 3 });
  });
  it('draws the aircraft at its true size, and a parachute that collapses on the ground', () => {
    const { x, y, z } = new Tp84().size();
    expect(z).toBeGreaterThan(29.3); expect(z).toBeLessThan(30.3); expect(x).toBeGreaterThan(40); expect(x).toBeLessThan(41); expect(y).toBeGreaterThan(10); expect(y).toBeLessThan(11.7);
    const p = new Pallet(); p.update(0, false, true);
    expect(p.group.children.map(c => c.visible)).toEqual([true, false, true]);
  });
});
