import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FuelStore, buildField } from '../src/render/field';
import { Mig29 } from '../src/render/mig29';
import { MockSu34, Su34 } from '../src/render/su34';
import { ALARM, Airfield, FIELDS, FIELD_LEVELS, PLAN } from '../src/sim/airfield';
import type { Mark, What } from '../src/sim/border';
import { STEP, createFlight } from '../src/sim/flight';
import { DEFENCE } from '../src/sim/groundFire';
import { LEVELS, type Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { Wingman } from '../src/sim/wingman';
import { Radio } from '../src/sim/radio';
import { useRegion } from './heights';

const levels = Object.keys(LEVELS) as Level[];
type Spot = [number, number];
beforeAll(() => useRegion('border'));
const all = (m: Airfield, w: What) => m.targets.filter(t => t.what === w);
const hit = (m: Airfield, t: Mark, kind: 'gbu' | 'ag' | 'sdb' = 'gbu', more = {}) => m['wound']({ target: t.id, by: 'missile', kind, pos: { ...t.pos }, off: v3(), way: v3(0, -1, 0), ...more } as Parameters<Airfield['wound']>[0]);
/** Nobody but the airfield: you are far away on your own side. */
const away = () => { const s = createFlight('air'); s.pos = v3(0, 3000, 5000); s.vel = v3(0, 0, 200); s.flown = true; return s; };
const wait = (m: Airfield, seconds: number, s = away()) => { for (let i = 0; i < seconds * 60; i++) { s.pos = v3(0, 3000, 5000); m.step(s, STEP); } };

describe('the airfields', () => {
  it('are invented ones on level fields in Russia, far from every mapped house, and you meet on your own side', () => {
    const file = readFileSync('public/terrain/border-houses.bin'), h = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const map = JSON.parse(readFileSync('public/terrain/border-map.json', 'utf8')) as { buildings?: number[][]; frontier: number[][] };
    const near = ([x, z]: Spot) => { let m = Infinity; for (let j = 0; j < h.length; j += 2) m = Math.min(m, Math.hypot((h[j] & 0x3ffff) - 1e5 - x, (h[j + 1] & 0x3ffff) - 1e5 - z)); for (const q of map.buildings ?? []) m = Math.min(m, Math.hypot(q[3] / 10 - x, q[4] / 10 - z)); return m; };
    const crossings = ([x, z]: Spot) => { let n = 0; for (const l of map.frontier) for (let i = 0; i + 3 < l.length; i += 2) { const [ax, az, bx, bz] = l.slice(i, i + 4), side = (px: number, pz: number) => x * pz - z * px, on = (px: number, pz: number) => (bx - ax) * (pz - az) - (bz - az) * (px - ax); if (side(ax, az) * side(bx, bz) < 0 && on(0, 0) * on(x, z) < 0) n++; } return n; };
    for (const p of FIELDS) {
      expect(near(p.at)).toBeGreaterThan(1800); expect(crossings(p.at) % 2).toBe(1); expect(crossings(p.meet) % 2).toBe(0);
      const a = p.turn * Math.PI / 180, heights = [-1, -0.5, 0, 0.5, 1].map(k => groundHeight(p.at[0] + Math.sin(a) * k * PLAN.long / 2, p.at[1] - Math.cos(a) * k * PLAN.long / 2));
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(35);
      for (const e of [-1, 1]) expect(near([p.at[0] + Math.sin(a) * e * PLAN.long / 2, p.at[1] - Math.cos(a) * e * PLAN.long / 2])).toBeGreaterThan(900);
      for (const r of p.radars) { expect(near(r)).toBeGreaterThan(490); expect(Math.hypot(r[0] - p.meet[0], r[1] - p.meet[1])).toBeGreaterThan(DEFENCE.range); }
    }
  }, 60000);
  it('hold what each level promises', () => {
    for (const level of levels) for (let seed = 1; seed < 10; seed++) {
      const m = new Airfield(seed, undefined, level), r = FIELD_LEVELS[level];
      expect([all(m, 'bomber').length, all(m, 'mock').length, all(m, 'gun').length, all(m, 'radar').length, all(m, 'fuel').length, all(m, 'runway').length, all(m, 'alert').length]).toEqual([r.parked, r.mock, r.guns, r.radars, 1, 1, m.scramble.fighters.length]);
      expect(r.need).toBeLessThanOrEqual(r.parked);
      m.targets.forEach((t, i) => expect(t.id).toBe(i));
    }
  });
  it('look the right size, and a wooden jet differs from a real one', () => {
    const s = new Su34().size(), w = new MockSu34().size(), g = new Mig29().size();
    expect(s.z).toBeGreaterThan(22.5); expect(s.z).toBeLessThan(24); expect(s.x).toBeGreaterThan(14.4); expect(s.x).toBeLessThan(15.2);
    expect(Math.abs(w.z - s.z)).toBeLessThan(1); expect(Math.abs(w.x - s.x)).toBeLessThan(1);
    expect(g.z).toBeGreaterThan(16.4); expect(g.z).toBeLessThan(17.8); expect(g.x).toBeGreaterThan(11); expect(g.x).toBeLessThan(11.8);
    expect(new FuelStore().group.children.length).toBe(1);
    expect(buildField({ x: FIELDS[0].at[0], z: FIELDS[0].at[1], lie: 1 }).children.length).toBe(1);
  });
});

describe('the parked jets', () => {
  it('are only jets until you have looked, and Two bombs none of them by guesswork', () => {
    const m = new Airfield(2);
    expect(m['label'](all(m, 'bomber')[0])).toBe('JET'); expect(m['label'](all(m, 'mock')[0])).toBe('JET');
    m.pair.stage = 'home';
    expect(m.hunt.targets.every((t, i) => !t || m.targets[i].radar)).toBe(true);
    for (const t of all(m, 'bomber')) t.known = true;
    // Nobody attacks what nobody has found.
    expect(m.hunt.targets.some(Boolean)).toBe(false);
    for (const t of all(m, 'bomber')) m['spotted'].add(t.id);
    expect(m.hunt.targets.filter((t, i) => t && m.targets[i].what === 'bomber').length).toBe(all(m, 'bomber').length);
  });
  it('count when they are real, and a bomb on wood is wasted', () => {
    const m = new Airfield(1);
    hit(m, all(m, 'mock')[0]);
    expect([m.wasted, m.burnt]).toEqual([1, 0]);
    for (const t of all(m, 'bomber').slice(0, m.rules.need)) hit(m, t);
    expect(m.burnt).toBe(m.rules.need);
    wait(m, 0.1);
    expect(m.phase).toBe('home');
  });
  it('burn with the fuel store beside them', () => {
    const m = new Airfield(3, undefined, 'cadet'), f = all(m, 'fuel')[0];
    hit(m, f); wait(m, 7);
    expect(f.gone).toBe(true); expect(m.burnt).toBe(2);
  });
  it('stay where they are, however long you take', () => { const m = new Airfield(1); wait(m, 1800); expect(m.phase).toBe('strike'); expect(m.toGo).toBe(m.rules.need); }, 30000);
  it('are shot by Yavir without a word about Two, even when you fly alone', () => {
    const m = new Airfield(1);
    hit(m, all(m, 'radar')[0], 'gbu', { wing: true, pair: true });
    expect(m.shot).toEqual({ gun: 0, missile: 0, wing: 0, pair: 1 }); expect(m.log.at(-1)).toContain('Yavir');
    m.wing = new Wingman(new Radio(), true);
    hit(m, all(m, 'bomber')[0], 'gbu', { wing: true });
    expect(m.wing!.kills).toBe(1);
  });
});

describe('the alarm', () => {
  it('sounds when something burns and brings the fighters up', () => {
    const m = new Airfield(1); m.pair.stage = 'home';
    hit(m, all(m, 'bomber')[0]); wait(m, 0.1);
    expect(m.alarm).not.toBeNull();
    wait(m, m.rules.scramble - 5); expect(m.started).toBe(0);
    wait(m, 5 + ALARM.off / ALARM.push + ALARM.apart + 3);
    expect(m.started).toBe(m.alerts.length); expect(m.scramble.up.length).toBe(m.alerts.length);
    expect(m.scramble.up.every(b => b.pos.y > groundHeight(b.pos.x, b.pos.z))).toBe(true);
  });
  it('brings nobody up from a runway with a hole in it, or from burnt fighters', () => {
    for (const what of ['runway', 'alert'] as const) {
      const m = new Airfield(1); m.pair.stage = 'home';
      for (const t of all(m, what)) hit(m, t);
      wait(m, m.rules.scramble + 60);
      expect(m.started, what).toBe(0); expect(m.cut).toBe(what === 'runway');
    }
  });
  it('lets the fighters be chosen and shot down like any other', () => {
    const m = new Airfield(1); m.pair.stage = 'home';
    hit(m, all(m, 'bomber')[0]); wait(m, m.rules.scramble + 45);
    const b = m.scramble.up[0], n = m.targets.length + b.id;
    expect(m.pick(n)).toBe(true); expect(m.fix(away())?.name).toBe('HOSTILE');
    for (let i = 0; i < 6 && !b.gone; i++) m['wound']({ target: n, by: 'missile', pos: { ...b.pos }, off: v3() } as Parameters<Airfield['wound']>[0]);
    expect(b.gone).toBe('shot'); expect(m.scramble.shot.missile).toBe(1);
  });
});

describe('the whole mission', () => {
  it('is briefed with true numbers, as a military target only', () => {
    for (const level of levels) {
      const b = briefing({ kind: 'airfield', level }), text = JSON.stringify(b);
      expect(text).not.toMatch(/undefined|NaN|\bno (gun|radar)/); expect(b.rules).toMatch(/house/);
      expect(/wood/.test(b.expect)).toBe(FIELD_LEVELS[level].mock > 0);
    }
  });
  it('can start with every suggested loadout, and ends with 100 points at most', () => {
    for (const p of PRESETS.airfield!) {
      const load = { rails: [...p.rails], pod: false }, run = new Sortie({ kind: 'airfield', seed: 1, level: 'pilot', wing: true }, load), m = run.mission as Airfield;
      expect(timeLeft({ kind: 'airfield', seed: 1, level: 'pilot' }, load)).not.toMatch(/undefined|NaN/);
      for (const t of all(m, 'bomber')) { t.known = true; t.gone = true; }
      m.phase = 'done';
      const d = run.report(createFlight('runway')), sum = d.lines.reduce((n, l) => n + l.points, 0);
      expect(d.success).toBe(true); expect(sum).toBeGreaterThan(80); expect(sum).toBeLessThanOrEqual(100); expect(JSON.stringify(d)).not.toMatch(/undefined|NaN/);
    }
  });
});
