import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FloatingBridge } from '../src/render/pontoon';
import { BRIDGE_LEVELS, Bridge, CROSSINGS, SPAN } from '../src/sim/bridge';
import type { Mark } from '../src/sim/border';
import { STEP, createFlight } from '../src/sim/flight';
import { LEVELS, type Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { useRegion } from './heights';
import { abroad, houses } from './landmarks';

const levels = Object.keys(LEVELS) as Level[];
beforeAll(() => useRegion('border'));
const hit = (m: Bridge, t: Mark, kind: 'gbu' | 'ag' | 'mk' | 'ffar') => m['wound']({ target: t.id, by: 'missile', kind, pos: { ...t.pos }, off: v3(), way: v3(0, -1, 0) } as Parameters<Bridge['wound']>[0]);
const wait = (m: Bridge, seconds: number) => { const s = createFlight('air'); s.flown = true; for (let i = 0; i < seconds * 60 && m.phase === 'strike'; i++) { s.pos = v3(0, 400, 0); s.vel = v3(0, 0, -200); m.step(s, STEP); } return s; };

describe('the crossings', () => {
  it('lie on real water in Russia, far from every mapped house', () => {
    const near = houses(), water = JSON.parse(readFileSync('public/terrain/border-water.json', 'utf8')) as unknown;
    expect(water).toBeTruthy();
    for (const c of CROSSINGS) {
      expect(near(c.at)).toBeGreaterThan(2000); expect(abroad(c.at) % 2).toBe(1);
      for (const p of [...c.far, ...c.near]) expect(near(p)).toBeGreaterThan(850);
      for (const r of c.radars) expect(near(r)).toBeGreaterThan(490);
    }
  }, 60000);
  it('lead the convoys up one bank, over the deck and down the other', () => {
    CROSSINGS.forEach((c, site) => {
      const m = new Bridge(1, undefined, 'pilot', { site }), mid = m.at((m.from + m.to) / 2);
      expect(Math.hypot(mid.x - c.at[0], mid.z - c.at[1])).toBeLessThan(1); expect(mid.y).toBeCloseTo(m.deck, 1);
      let last = m.at(0); for (let r = 20; r < m.length; r += 20) { const p = m.at(r); expect(Math.hypot(p.x - last.x, p.z - last.z)).toBeLessThan(21); expect(Math.abs(p.y - last.y)).toBeLessThan(9); last = p; }
    });
  });
  it('hold what each level promises', () => {
    for (const level of levels) for (let seed = 1; seed < 8; seed++) {
      const m = new Bridge(seed, undefined, level), r = BRIDGE_LEVELS[level], n = (w: string) => m.targets.filter(t => t.what === w).length;
      expect([n('bridge'), n('lorry'), n('flak'), n('radar'), n('gun')]).toEqual([1, r.first + r.second, r.escort * 2, r.radars, r.guns]);
      m.targets.forEach((t, i) => { expect(t.id).toBe(i); expect(Number.isFinite(t.pos.x + t.pos.y + t.pos.z)).toBe(true); });
      const guns = m.targets.filter(t => t.what === 'gun'); for (const a of guns) for (const b of guns) if (a !== b) expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeGreaterThan(100);
    }
  });
});

describe('the raid', () => {
  it('is lost when the second convoy arrives, after the first has crossed', () => {
    for (const level of levels) { const m = new Bridge(1, undefined, level); wait(m, 1200); expect(m.phase).toBe('failed'); expect(m.failure).toMatch(/second convoy/); expect(m.crossed).toBe(BRIDGE_LEVELS[level].first); }
  });
  it('is won with heavy bombs, and not with rockets', () => {
    const m = new Bridge(1); wait(m, 1); for (let i = 0; i < 6; i++) hit(m, m.bridge, 'ffar'); expect(m.bridge.gone).toBe(false);
    hit(m, m.bridge, 'gbu'); expect(m.bridge.gone).toBe(false); hit(m, m.bridge, 'gbu'); expect(m.bridge.gone).toBe(true);
    wait(m, 1); expect(m.phase).toBe('home'); expect(m.stuck).toBe(BRIDGE_LEVELS.pilot.first + BRIDGE_LEVELS.pilot.second);
  });
  it('gains time when a convoy loses a vehicle, but not without end', () => {
    const m = new Bridge(1), free = new Bridge(1); wait(m, 1); wait(free, 1);
    for (const t of m.lorries(1).slice(0, 5)) m['lose'](t, 'a test');
    wait(m, 1); wait(free, 1); expect(m.left - free.left).toBeGreaterThan(SPAN.halt); expect(m.left - free.left).toBeLessThanOrEqual(SPAN.most + 1);
  });
  it('keeps everybody off a broken bridge', () => {
    const m = new Bridge(1); hit(m, m.bridge, 'gbu'); hit(m, m.bridge, 'gbu'); wait(m, 1);
    const s = createFlight('air'); s.flown = true; for (let i = 0; i < 60 * 900; i++) { s.pos = v3(0, 400, 0); s.vel = v3(0, 0, -200); m.step(s, STEP); }
    expect(m.crossed).toBe(0); for (const t of m.lorries(1)) expect(Math.hypot(t.pos.x - m.bridge.pos.x, t.pos.z - m.bridge.pos.z)).toBeGreaterThan(m.place.wide / 2 + SPAN.bank);
  });
  it('takes down with it what stands on it', () => {
    const m = new Bridge(1), c = m.convoys[0]; wait(m, 1); while (c.head < m.from + 40) m['drive'](0.5); hit(m, m.bridge, 'gbu'); hit(m, m.bridge, 'gbu');
    const sunk = m.targets.filter(t => t.gone && t !== m.bridge); expect(sunk.length).toBeGreaterThan(0); for (const t of sunk) expect(t.pos.y).toBeLessThan(m.deck);
  });
  it('is explained with every load and at every level', () => {
    for (const level of levels) {
      const b = briefing({ kind: 'bridge', level }); expect(JSON.stringify(b)).not.toMatch(/undefined|NaN/);
      for (const p of PRESETS.bridge!) { const load = { rails: [...p.rails], pod: false }, run = new Sortie({ kind: 'bridge', seed: 3, level }, load), s = createFlight('runway'); expect(timeLeft({ kind: 'bridge', seed: 3, level }, load)).toMatch(/second convoy/); expect(JSON.stringify([run.report(s), run.result(run.report(s)), run.outcome(s, run.report(s))])).not.toMatch(/undefined|NaN/); }
    }
  });
});

describe('the model', () => {
  it('reaches from bank to bank and breaks in the middle', () => {
    for (const [what, wide] of [['bridge', 48], ['longbridge', 80]] as const) {
      const b = new FloatingBridge(what); b.update(0, false); const [whole, broken] = b.group.children; expect([whole.visible, broken.visible]).toEqual([true, false]);
      b.update(0, true); expect([whole.visible, broken.visible]).toEqual([false, true]); expect(wide).toBe(CROSSINGS.map(c => c.wide).filter(w => what === 'longbridge' || w < 60).sort((p, q) => q - p)[0]);
    }
  });
});
