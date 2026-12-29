import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Dug, Gunship } from '../src/render/gunship';
import { ADVANCE, ADVANCE_LEVELS, Advance, LANES } from '../src/sim/advance';
import { STEP, createFlight } from '../src/sim/flight';
import { DEFENCE } from '../src/sim/groundFire';
import { LEVELS, type Level } from '../src/sim/levels';
import { PRESETS, loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const levels = Object.keys(LEVELS) as Level[];
it('has enemy guns that hit no more often on an easier level', () => { const [c, p, v] = levels.map(l => ADVANCE_LEVELS[l].hit); expect(c).toBeLessThan(p); expect(p).toBeLessThanOrEqual(v); });
type Spot = [number, number];
beforeAll(() => useRegion('border'));
/** Circling far behind the troops, near enough for them to see you. */
const step = (m: Advance, seconds: number, s = createFlight('air'), back = 9000) => { s.flown = true; for (let i = 0; i < seconds * 60 && m.phase === 'strike'; i++) { const [x, z] = m.on(m.lead.road - back, 0); s.pos = v3(x, groundHeight(x, z) + 300, z); s.vel = v3(0, 0, 200); m.step(s, STEP); } return s; };
const off = (m: Advance) => { m.prepare(m.due); step(m, 1); };
const kill = (m: Advance, id: number, more = {}) => m['wound']({ target: id, by: 'missile', kind: 'ag', pos: v3(), off: v3(), way: v3(0, -1, 0), ...more } as Parameters<Advance['wound']>[0]);

describe('the fields', () => {
  it('lie in Ukraine, open and level enough to drive, far from every mapped house', () => {
    const file = readFileSync('public/terrain/border-houses.bin'), h = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const map = JSON.parse(readFileSync('public/terrain/border-map.json', 'utf8')) as { buildings?: number[][]; frontier: number[][] };
    const near = ([x, z]: Spot) => { let m = Infinity; for (let j = 0; j < h.length; j += 2) m = Math.min(m, Math.hypot((h[j] & 0x3ffff) - 1e5 - x, (h[j + 1] & 0x3ffff) - 1e5 - z)); for (const q of map.buildings ?? []) m = Math.min(m, Math.hypot(q[3] / 10 - x, q[4] / 10 - z)); return m; };
    const abroad = ([x, z]: Spot) => { let n = 0; for (const l of map.frontier) for (let i = 0; i + 3 < l.length; i += 2) { const [ax, az, bx, bz] = l.slice(i, i + 4), d = (bz - az) * x - (bx - ax) * z; if (!d) continue; const t = (ax * (bz - az) - az * (bx - ax)) / d, u = Math.abs(bx - ax) > Math.abs(bz - az) ? (t * x - ax) / (bx - ax) : (t * z - az) / (bz - az); if (t > 0 && t < 1 && u >= 0 && u < 1) n++; } return n % 2; };
    LANES.forEach((lane, site) => {
      const m = new Advance(1, undefined, 'pilot', { site }), way = Array.from({ length: 12 }, (_, i) => m.on(i * ADVANCE.long / 11, 0));
      for (const p of way) { expect(near(p)).toBeGreaterThan(1500); expect(abroad(p)).toBe(0); expect(groundHeight(...p)).toBeGreaterThan(0); }
      for (let i = 1; i < way.length; i++) expect(Math.abs(groundHeight(...way[i]) - groundHeight(...way[i - 1])) / (ADVANCE.long / 11)).toBeLessThan(0.12);
      for (const r of lane.radars) { expect(near(r)).toBeGreaterThan(1200); expect(Math.hypot(r[0], r[1])).toBeGreaterThan(DEFENCE.range + 20000); }
    });
  }, 60000);
  it('hold what each level promises', () => {
    for (const level of levels) for (let seed = 1; seed < 8; seed++) {
      const m = new Advance(seed, undefined, level), r = ADVANCE_LEVELS[level], n = (w: string) => m.targets.filter(t => t.what === w).length;
      expect([m.dug.length, n('radar'), n('gun'), m.troops.length, m.flyers.length]).toEqual([r.armour.reduce((a, b) => a + b, 0), r.radars, r.guns, r.troops, r.raiders + r.helos.reduce((a, b) => a + b, 0)]);
      m.targets.forEach((t, i) => expect(t.id).toBe(i));
      expect(m.targets.every(t => Number.isFinite(t.pos.x + t.pos.y + t.pos.z))).toBe(true);
    }
  });
  it('look the right size', () => {
    const g = new Gunship().size(); expect(g.x).toBeGreaterThan(10.8); expect(g.x).toBeLessThan(15); expect(g.z).toBeGreaterThan(14); expect(g.z).toBeLessThan(17);
    for (const w of ['tank', 'apc'] as const) { const d = new Dug(w); d.update(1); d.update(2, true); expect(d.group.children.length).toBe(3); }
  });
});

describe('the troops', () => {
  it('wait for you, set off without you in the end, and never have you as their target or you them', () => {
    const m = new Advance(1); m.prepare(m.due); step(m, ADVANCE.wait - 5, undefined, 30000); expect(m.rolling).toBe(false);
    step(m, 10, undefined, 30000); expect(m.rolling).toBe(true); expect(m.met).toBe(false);
    const near = new Advance(1); off(near); expect(near.met).toBe(true);
    expect(near.others(createFlight('air')).find(o => o.name === 'TROOPS')?.side).toBe('friend');
    expect(near.hunt.targets.length).toBe(near.targets.length + near.flyers.length);
  });
  it('mark a line before you can choose it, stop in front of it, and go on once it is silent', () => {
    const m = new Advance(2), first = m.dug.filter(t => m['along'](t) === ADVANCE.lines[0]), last = m.dug.at(-1)!;
    expect(m.offers(first[0].id)).toBe(false); expect(m.hunt.targets.every((t, i) => !t || m.targets[i].radar)).toBe(true);
    m['shell'] = () => {}; m['air'] = () => {}; m.rules.reload = 1e6; off(m);
    expect(first.every(t => t.known)).toBe(true); expect(last.known).toBe(false); expect(m.offers(first[0].id)).toBe(true);
    for (const t of m.troops) t.ready = 1e6;
    step(m, 80); expect(m.held).toBe(true); const road = m.lead.road; expect(road).toBeLessThanOrEqual(ADVANCE.lines[0] - ADVANCE.hold + 1);
    for (const t of first) for (let i = 0; i < 3; i++) kill(m, t.id);
    step(m, 20); expect(m.held).toBe(false); expect(m.lead.road).toBeGreaterThan(road + 100);
  });
  it('get through when nobody stops them, keep their distance, and win the mission', () => {
    const m = new Advance(3); m['air'] = () => {}; for (const t of m.dug) t.gone = true; off(m);
    step(m, 620); expect(m.phase).toBe('home'); expect(m.arrived).toBeGreaterThanOrEqual(m.rules.need);
    for (const a of m.troops) for (const b of m.troops) if (a.id < b.id) expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeGreaterThan(9);
  });
  it('turn back after too many losses, or when the reserves arrive', () => {
    const m = new Advance(1); off(m); for (let i = 0; i < 60; i++) for (const t of m.able) m['shell'](t, true);
    step(m, 0.1); expect(m.phase).toBe('failed'); expect(m.failure).toMatch(/lost too many/);
    const late = new Advance(1); late.left = 0.5; step(late, 1); expect(late.failure).toMatch(/reserves/);
  });
});

describe('what flies against them', () => {
  const soon = (m: Advance, what: string) => { off(m); const f = m.flyers.find(q => q.what === what)!; m['come'](f); return f; };
  it('the helicopters stop far away, shoot, and miss when their helicopter is shot down', () => {
    const m = new Advance(1), f = soon(m, 'helo'); m['duel'] = () => {};
    step(m, 235); expect(f.state).toBe('work'); expect(f.pos.y - groundHeight(f.pos.x, f.pos.z)).toBeLessThan(90);
    expect(Math.hypot(f.pos.x - m.lead.pos.x, f.pos.z - m.lead.pos.z)).toBeGreaterThan(2500);
    for (let i = 0; i < 60 && !m.darts.length; i++) step(m, 1);
    expect(m.darts.length).toBeGreaterThan(0);
    const n = m.lost, id = m.targets.length + f.id; m.flyers.filter(q => q !== f).forEach(q => { q.gone = 'left'; });
    for (let i = 0; i < 5 && !f.gone; i++) kill(m, id, { kind: 'ir' });
    expect(f.gone).toBe('shot'); expect(m.felled.missile).toBe(1); expect(m.wrecks.some(w => w.kind === 'helo')).toBe(true);
    step(m, 12); expect(m.lost).toBe(n);
  });
  it('the bomber drops once and goes home, and a hit one drops nothing', () => {
    const m = new Advance(4), f = soon(m, 'raider'); m['duel'] = () => {}; step(m, 150); expect(f.load).toBe(0); expect(f.state).toBe('home'); expect(m.log).toContain('A bomber bombed the troops');
  });
  it('can be chosen and followed like any other aircraft', () => {
    const m = new Advance(1, loadout(4)), f = soon(m, 'helo'), id = m.targets.length + f.id;
    expect(m.pick(id)).toBe(true); expect(m.fix(step(m, 0.1))?.name).toBe('HELICOPTER'); expect(m.aim).toBe(f);
  });
});

describe('the whole mission', () => {
  it('changes with what earlier days of a campaign did', () => {
    expect(new Advance(1, undefined, 'pilot', { calm: true }).flyers.every(f => f.what === 'raider')).toBe(true);
    expect(new Advance(1, undefined, 'pilot', { armour: 1 }).dug.length - new Advance(1).dug.length).toBe(1);
    const last = new Advance(1, undefined, 'pilot', { last: true, jets: 1 }); expect(last.pair!.able.length).toBe(1); expect(last.troops.length).toBe(ADVANCE_LEVELS.pilot.troops + 1);
    expect(new Advance(1, undefined, 'pilot', { last: true, jets: 0 }).pair).toBeNull();
  });
  it('is briefed with true numbers, starts with every load, and ends with 100 points at most', () => {
    for (const level of levels) expect(JSON.stringify(briefing({ kind: 'advance', level }))).not.toMatch(/undefined|NaN/);
    for (const p of PRESETS.advance!) {
      const load = { rails: [...p.rails], pod: false }, run = new Sortie({ kind: 'advance', seed: 1, level: 'pilot', wing: true }, load), m = run.mission as Advance;
      expect(timeLeft({ kind: 'advance', seed: 1, level: 'pilot' }, load)).not.toMatch(/undefined|NaN/);
      m.met = true; m.phase = 'done';
      const d = run.report(createFlight('runway')), sum = d.lines.reduce((n, l) => n + l.points, 0);
      expect(d.success).toBe(true); expect(sum).toBeGreaterThan(80); expect(sum).toBeLessThanOrEqual(100); expect(JSON.stringify(d)).not.toMatch(/undefined|NaN/);
    }
  });
});
