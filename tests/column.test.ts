import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Armour, HEIGHTS } from '../src/render/armour';
import { COLUMN, COLUMN_LEVELS, Column, ROAD } from '../src/sim/column';
import { STEP, createFlight } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { PRESETS, STORES, type Store, loadout, standardLoad } from '../src/sim/loadout';
import { fromHeadingPitch, len, v3 } from '../src/sim/math';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { fly, say } from './columnPilot';
import { useRegion } from './heights';

const LEVELS = ['cadet', 'pilot', 'veteran'] as const;

describe('balance', () => {
  // Only on request: BALANCE='pilot|alone' npx vitest run tests/column.test.ts -t balance
  it.skipIf(!process.env.BALANCE)('of many missions', () => {
    const [level, two, load, height] = process.env.BALANCE!.split('|'), n = Number(process.env.SEEDS ?? 12), all = Array.from({ length: n }, (_, k) => fly(k + 1, level as Level, { two: two === 'two', ...(load ? { load } : {}), ...(height ? { height: Number(height) } : {}) }));
    const lines = all.map((r, k) => `  ${k + 1}: ${say(r)}`), won = all.filter(r => r.m.phase === 'home').length;
    writeFileSync(process.env.OUT ?? 'balance.txt', `${process.env.BALANCE}: won ${won} of ${n}\n${lines.join('\n')}\n`);
  }, 120000);
});

type Inner = { wound(h: object): void };
const idle = () => { const s = createFlight('air'); s.pos = v3(0, 3000, 0); return s; };
const make = (level: Level = 'pilot', seed = 1, load = loadout(4, false, 'ag')) => { useRegion('gotland'); return new Column(seed, load, level); };
const first = (m: Column, what: string) => m.vehicles.find(v => v.what === what && !v.gone)!;
/** `way` and `off` as the vehicle sees them: right, up, ahead. */
function hit(m: Column, id: number, by: 'gun' | 'missile', o: { kind?: Store; way?: [number, number, number]; off?: [number, number, number] } = {}) {
  const h = m.vehicles[id].heading, turn = ([x, y, z]: [number, number, number]) => v3(Math.cos(h) * x + Math.sin(h) * z, y, Math.sin(h) * x - Math.cos(h) * z);
  (m as unknown as Inner).wound({ target: id, by, kind: o.kind, pos: v3(), off: turn(o.off ?? [0, 0, 0]), way: turn(o.way ?? [0, -0.2, 1]) });
}
const rounds = (m: Column, id: number, o: Parameters<typeof hit>[3] = {}) => { let n = 0; while (!m.vehicles[id].gone && n < 40) { hit(m, id, 'gun', o); n++; } return n; };

describe('the road', () => {
  it('runs over dry land, 700 m or more from every mapped house', () => {
    useRegion('gotland');
    const file = readFileSync('public/terrain/gotland-houses.bin'), h = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const town = (JSON.parse(readFileSync('public/terrain/gotland-map.json', 'utf8')) as { buildings?: number[][] }).buildings ?? [];
    let near = Infinity, low = Infinity;
    for (let i = 1; i < ROAD.length; i++) for (let k = 0; k < 8; k++) {
      const x = ROAD[i - 1][0] + (ROAD[i][0] - ROAD[i - 1][0]) * k / 8, z = ROAD[i - 1][1] + (ROAD[i][1] - ROAD[i - 1][1]) * k / 8;
      low = Math.min(low, groundHeight(x, z));
      for (let j = 0; j < h.length; j += 2) near = Math.min(near, Math.hypot((h[j] & 0x3ffff) - 1e5 - x, (h[j + 1] & 0x3ffff) - 1e5 - z));
      for (const b of town) near = Math.min(near, Math.hypot(b[3] / 10 - x, b[4] / 10 - z));
    }
    expect(near).toBeGreaterThan(690);
    expect(low).toBeGreaterThan(10);
  });
  it('is followed in line and in time, until too much armour has got through', () => {
    const lengths = new Set<string>();
    for (const level of LEVELS) for (const seed of [1, 2, 3, 4]) {
      const m = make(level, seed), s = idle(), due = m.left;
      expect(m.vehicles.map(v => v.what).sort()).toEqual([...COLUMN_LEVELS[level].order].sort());
      expect(m.vehicles[0].what).toBe('apc');
      lengths.add(m.vehicles.map(v => v.what).join());
      let was = m.vehicles.map(v => ({ ...v.pos }));
      for (let i = 0; i < 60 * 960 && m.phase === 'strike'; i++) {
        m.step(s, STEP); s.pos = v3(0, 3000, 0);
        if (i % 60) continue;
        m.vehicles.forEach((v, k) => { expect(len(v3(v.pos.x - was[k].x, 0, v.pos.z - was[k].z)), 'nothing jumps').toBeLessThan(14); });
        was = m.vehicles.map(v => ({ ...v.pos }));
        if (!m.through) expect(m.vehicles[0].pos.y - groundHeight(m.vehicles[0].pos.x, m.vehicles[0].pos.z)).toBeCloseTo(1.4, 3);
      }
      expect(m.phase).toBe('failed');
      expect(m.through).toBe(m.rules.through + 1);
      expect(m.time).toBeGreaterThan(due - 5);
      expect(m.failure).toContain('got through');
    }
    expect(lengths.size, 'a different order every time').toBeGreaterThan(8);
  }, 60000);
});

describe('what stops them', () => {
  it('a short burst for a truck, several good hits for a carrier', () => {
    const m = make();
    expect(rounds(m, first(m, 'truck').id)).toBeLessThanOrEqual(2);
    const n = rounds(m, first(m, 'apc').id);
    expect(n).toBeGreaterThanOrEqual(4); expect(n).toBeLessThanOrEqual(7);
  }, 60000);
  it('the cannon does nothing to a tank, except to its engine from behind', () => {
    const m = make(), t = first(m, 'tank');
    for (const way of [[0, -0.3, -1], [1, -0.2, 0], [-1, -0.2, 0.2], [0, -1, 0.1]] as [number, number, number][]) expect(rounds(m, t.id, { way })).toBe(40);
    expect(t.frame.whole).toBe(true);
    expect(m.news).toContain('from behind');
    const n = rounds(m, t.id, { way: [0, -0.3, 1] });
    expect(n).toBeGreaterThanOrEqual(4); expect(n).toBeLessThanOrEqual(6);
    expect(t.end).toBe('stuck');
    expect(m.news).toContain('crew has left');
  });
  it('one missile or bomb for anything, but two small bombs for a tank', () => {
    for (const kind of ['ag', 'gbu', 'mk', 'sdb'] as const) for (const what of ['tank', 'apc', 'truck', 'sam', 'flak', 'pickup']) {
      const m = make(), v = first(m, what);
      hit(m, v.id, 'missile', { kind });
      expect(v.gone, `${kind} ${what}`).toBe(!(kind === 'sdb' && what === 'tank'));
      if (!v.gone) { hit(m, v.id, 'missile', { kind }); expect(v.gone).toBe(true); }
    }
  });
  it('a radar or a gun that is hit is silent, but the vehicle drives on', () => {
    const m = make(), v = first(m, 'flak');
    for (let k = 0; k < 9 && v.armed; k++) v.frame.harm('guns', 0.1), hit(m, v.id, 'gun', { off: [0, 2.2, 0.3], way: [1, 0, 0] });
    expect(v.armed).toBe(false); expect(v.gone).toBe(false);
  });
  it('suggests tanks for missiles, and carriers for the cannon', () => {
    const m = make('pilot', 1, loadout(1, false, 'ag')), s = idle(), best = () => m.vehicles[(m as unknown as { best(s: object): number }).best(s)].what;
    expect(best()).toBe('tank');
    (m.weapons as unknown as { left: number[] }).left.fill(0);
    expect(best()).toBe('apc');
  });
});

describe('losing the first vehicle', () => {
  it('makes them leave the road and wait, and then drive on past the wreck', () => {
    const m = make('pilot', 2), s = idle(), run = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) { m.step(s, STEP); s.pos = v3(0, 3000, 0); } };
    run(5);
    hit(m, 0, 'missile', { kind: 'ag' });
    expect(m.news).toContain('scatters');
    run(20);
    const up = m.vehicles.filter(v => !v.gone);
    expect(up.every(v => len(v.vel) < 0.5 && Math.abs(v.side) > 6)).toBe(true);
    expect(up.some(v => v.side > 0) && up.some(v => v.side < 0)).toBe(true);
    const left = m.left;
    run(COLUMN.halt);
    expect(m.halt).toBe(0);
    expect(up.every(v => len(v.vel) > 5)).toBe(true);
    // The wait has bought time.
    expect(m.left).toBeGreaterThan(left - COLUMN.halt);
    run(40);
    expect(up.filter(v => Math.abs(v.road - m.vehicles[0].road) > 60).every(v => Math.abs(v.side) < 0.5)).toBe(true);
    expect(up.every((v, k) => !k || up[k - 1].road - v.road > 15)).toBe(true);
  });
  it('happens only for the first one', () => {
    const m = make();
    hit(m, 5, 'missile', { kind: 'ag' });
    expect(m.halt).toBe(0);
  });
});

describe('the escort', () => {
  it('its radar sees you high up, and not low down', () => {
    const m = make(), s = idle(), r = first(m, 'sam'), at = (over: number) => { s.pos = v3(r.pos.x + 6000, r.pos.y + over, r.pos.z); return m.visible(s); };
    expect(at(1500)).toBe(true);
    expect(at(70)).toBe(false);
    hit(m, r.id, 'missile', { kind: 'arm' });
    expect(at(1500)).toBe(false);
  });
  const near = (burning: boolean, range: number, level: Level = 'pilot') => {
    const m = make(level), s = idle(), v = first(m, 'pickup');
    for (const o of m.vehicles) if (o !== v && o.what !== 'tank') { o.gone = true; o.end = 'burnt'; }
    for (let i = 0; i < 60 * 6; i++) { s.pos = v3(v.pos.x, v.pos.y + 200, v.pos.z + range); s.vel = v3(0, 0, -200); s.burning = burning; m.step(s, STEP); if (m.missiles.length) break; }
    return { m, s, v };
  };
  it('its shoulder-fired missiles come without a radar warning, and from further away when the afterburner is lit', () => {
    const { m, s } = near(false, 2500);
    expect(m.missiles).toHaveLength(1);
    expect(m.watched(s)).toBeNull();
    expect(m.news).toContain('Smoke trail');
    expect(m.alert(s)).toMatch(/Heat seeker, \d+ o'clock.*flares/);
    expect(near(false, 3700).m.missiles).toHaveLength(0);
    expect(near(true, 3700).m.missiles).toHaveLength(1);
  });
  it('one shoulder-fired missile breaks parts, never a whole sound jet', () => {
    let struck = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const m = make('veteran', seed), s = idle(), a = seed * 0.8, v = first(m, 'pickup');
      for (const o of m.vehicles) if (o !== v && o.what !== 'tank') { o.gone = true; o.end = 'burnt'; }
      v.missiles = 1;
      s.pos = v3(v.pos.x + Math.sin(a) * 2500, v.pos.y + 400, v.pos.z + Math.cos(a) * 2500); s.vel = v3(200, 0, 0); s.att = fromHeadingPitch(Math.PI / 2, 0);
      for (let i = 0; i < 60 * 14 && !m.struck; i++) { s.pos.x += s.vel.x * STEP; m.step(s, STEP); }
      struck += m.struck;
      expect(s.crashed, `seed ${seed}`).toBeNull();
      if (m.struck) expect(m.damage.faults.length).toBeGreaterThan(0);
    }
    expect(struck).toBeGreaterThan(12);
  });
});

describe('the mission', () => {
  it('can be won with the standard load on Cadet and Pilot, with missiles and cannon', () => {
    for (const level of ['cadet', 'pilot'] as const) for (const seed of [1, 2]) {
      const r = fly(seed, level);
      expect(r.m.phase, `${level} ${seed}: ${say(r)}`).toBe('home');
      expect(r.m.shot.gun).toBeGreaterThan(0);
      expect(r.m.weapons.rounds).toBeGreaterThanOrEqual(0);
    }
  }, 60000);
  it('can also be won from high up, once the radar is silent', () => {
    const r = fly(2, 'pilot', { load: 'Radar, then bombs', height: 1800 });
    expect(r.m.phase, say(r)).toBe('home');
  }, 30000);
  it('sends you home when the armour is stopped, and scores at most 100', () => {
    useRegion('gotland');
    const run = new Sortie({ kind: 'column', seed: 1, level: 'pilot' }, standardLoad('column')), m = run.mission as Column, s = createFlight('runway');
    m.vehicles.forEach(v => hit(m, v.id, 'missile', { kind: 'ag' }));
    s.flown = true; s.touchdown = 1;
    for (let i = 0; i < 120 && m.phase !== 'done'; i++) run.step(s, STEP);
    const r = run.report(s);
    expect(m.phase).toBe('done'); expect(r.success).toBe(true); expect(r.score).toBe(100);
    expect(run.result(r).ground).toBe(COLUMN_LEVELS.pilot.order.length);
  });
  it('is an invented crisis, and its briefing gives the right numbers', () => {
    useRegion('gotland');
    for (const level of LEVELS) {
      const b = briefing({ kind: 'column', level }), n = (w: string) => COLUMN_LEVELS[level].order.filter(o => o === w).length, word = (k: number) => ['no', 'one', 'two', 'three', 'four', 'five'][k];
      expect(b.situation).toMatch(/Fictional scenario\.$/);
      expect(b.situation.toLowerCase()).toContain(`${word(n('tank'))} tank`);
      expect(b.situation).toContain(`${word(n('apc'))} armoured carrier`);
      expect(b.situation).toContain(`${word(n('truck'))} supply truck`);
      expect(b.rules).toContain('no houses');
    }
    expect(timeLeft({ kind: 'column', seed: 1, level: 'pilot' }, standardLoad('column'))).toMatch(/gets through \d+:\d\d/);
    for (const p of PRESETS.column!) for (const w of p.rails) if (w) expect(STORES[w]).toBeTruthy();
  });
});

describe('the models', () => {
  it('stand on the ground, whatever they are', () => {
    for (const kind of Object.keys(HEIGHTS) as (keyof typeof HEIGHTS)[]) {
      const a = new Armour(kind); a.update(0); a.group.updateMatrixWorld(true);
      let low = Infinity;
      a.group.traverse(o => { const at = (o as unknown as { geometry?: { getAttribute(n: string): { count: number; getY(i: number): number } } }).geometry?.getAttribute('position'); if (at && o.parent === a.group && !o.position.y) for (let i = 0; i < at.count; i++) low = Math.min(low, at.getY(i)); });
      expect(low, kind).toBeCloseTo(-HEIGHTS[kind], 2);
    }
  });
});
