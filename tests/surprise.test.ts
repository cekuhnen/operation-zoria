import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { Cover, FIELD, MEADOW } from '../src/render/cover';
import { type WaterData, Waters } from '../src/render/waters';
import { type Campaign, type Outcome, goodCampaign, newCampaign } from '../src/sim/campaign';
import { DUEL, Duel } from '../src/sim/duel';
import { STEP, createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Raid, STORE } from '../src/sim/raid';
import { Sortie, briefing } from '../src/sim/sortie';
import { SITES, STRIKE, Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { VALLEY, stepFor, valleyState } from '../src/sim/valley';
import { useRegion } from './heights';
import { scouted } from './scouted';

beforeAll(() => useRegion('carpathians'));
const parked = () => createFlight('runway');
const raid = (seed = 1, wing = false) => { const q = new Sortie({ kind: 'raid', seed, level: 'pilot', wing, setup: { title: '', story: '', notes: [], start: 0, drones: [3, 3], surprise: true } }, loadout(4)); return { q, m: q.mission as Raid, s: parked() }; };
const strike = (place = 0, seed = 1) => { const q = new Sortie({ kind: 'strike', seed, level: 'pilot', setup: { title: '', story: '', notes: [], start: 0, site: place, surprise: true } }, loadout(4, false, 'ag')); return { q, m: q.mission as Strike, s: parked() }; };
const run = (q: Sortie, s: ReturnType<typeof parked>, seconds: number, until = () => false) => { let i = 0; for (; i < seconds * 60 && !until(); i++) q.step(s, STEP); return i / 60; };
const heard = (q: Sortie) => q.radio.calls.map(c => c.text).join(' ');

describe('two late drones', () => {
  it('stay hidden until half the raid is over, then fly at the weapons store and leave time to act', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { q, m, s } = raid(seed);
      run(q, s, 5);
      expect([m.twist, m.left, m.late]).toEqual(['waiting', 6, 0]);
      expect(q.report(s).facts.some(([k]) => /store/.test(k))).toBe(false);
      m.drones.slice(0, 3).forEach(d => { d.gone = 'shot'; });
      run(q, s, 1);
      expect([m.twist, m.late, m.left]).toEqual(['open', 2, 5]);
      expect(heard(q)).toMatch(/weapons store/);
      m.drones.slice(3, 6).forEach(d => { d.gone = 'shot'; });
      let low = Infinity;
      const time = run(q, s, 900, () => { for (const d of m.drones) if (d.late && Math.hypot(d.pos.x - STORE.x, d.pos.z - STORE.z) > 1200) low = Math.min(low, d.pos.y - groundHeight(d.pos.x, d.pos.z)); return m.twist !== 'open'; });
      expect(low).toBeGreaterThan(30);
      expect(time).toBeGreaterThan(400); expect(time).toBeLessThan(600);
      // The power station is untouched, so the mission itself is not lost.
      expect([m.twist, m.arrived, m.phase === 'failed']).toEqual(['missed', 0, false]);
      run(q, s, 30, () => m.phase === 'home');
      expect(m.phase).toBe('home');
      expect(q.report(s).facts).toContainEqual(['Your weapons store', 'Hit']);
    }
  });
  it('are won by stopping both, and count apart from the raid', () => {
    const { q, m, s } = raid();
    m.drones.slice(0, 6).forEach((d, i) => { d.gone = i ? 'shot' : 'arrived'; });
    run(q, s, 0.1);
    m.drones.slice(6).forEach(d => { d.gone = 'shot'; });
    run(q, s, 0.1);
    expect([m.twist, m.phase]).toEqual(['won', 'home']);
    expect(q.report(s).lines[0].text).toBe('5 of 6 drones stopped');
  });
  it('can be left to Two, who goes for them first', () => {
    const { q, m, s } = raid(3, true), w = q.wing!;
    Object.assign(s, { onGround: false, flown: true, pos: v3(0, 1500, 12000), vel: v3(0, 0, -150) });
    m.drones.slice(0, 3).forEach(d => { d.gone = 'shot'; });
    run(q, s, 0.1);
    q.order();
    for (let i = 0; i < 60 * 260 && m.late; i++) { s.pos = v3(0, 1500, 12000); m.radar.step(s, [], 0); q.step(s, STEP); if (i === 60) expect(m.drones[w.target].late).toBe(true); }
    expect([m.late, w.kills]).toEqual([0, 2]);
  });
});

describe('the truck with a new launcher', () => {
  it('comes over open fields, far from houses, and never through water', () => {
    const file = readFileSync('public/terrain/carpathians-houses.bin'), h = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const town = (JSON.parse(readFileSync('public/terrain/carpathians-map.json', 'utf8')) as { buildings: number[][] }).buildings;
    const water = new Waters(JSON.parse(readFileSync('public/terrain/carpathians-water.json', 'utf8')) as WaterData);
    const cover = existsSync('public/terrain/carpathians-cover.bin') ? new Cover(new Uint8Array(gunzipSync(readFileSync('public/terrain/carpathians-cover.bin'))), null) : null;
    for (const p of SITES) {
      const a = p.way * Math.PI / 180, spots = Array.from({ length: 27 }, (_, i) => [p.main[0] + Math.sin(a) * i * 100, p.main[1] - Math.cos(a) * i * 100]);
      let near = Infinity;
      for (let i = 0; i < h.length; i += 2) { const x = (h[i] & 0x3ffff) - 1e5, z = (h[i + 1] & 0x3ffff) - 1e5; if (Math.hypot(x - p.main[0], z - p.main[1]) < 4000) for (const [u, v] of spots) near = Math.min(near, Math.hypot(x - u, z - v)); }
      for (const b of town) for (const [u, v] of spots) near = Math.min(near, Math.hypot(b[3] / 10 - u, b[4] / 10 - v));
      console.log('truck way', p.main.join(), 'nearest house', Math.round(near));
      expect(near).toBeGreaterThan(500);
      for (let d = 0; d <= 2600; d += 4) expect(water.wet(p.main[0] + Math.sin(a) * d, p.main[1] - Math.cos(a) * d)).toBe(false);
      if (cover) for (const [x, z] of spots) expect([FIELD, MEADOW]).toContain(cover.kind(x, z));
    }
  });
  it('sets off with the first loss, drives on the ground, and arrives after about four minutes', () => {
    for (let place = 0; place < 5; place++) {
      const { q, m, s } = strike(place), t = scouted(m).sites.at(-1)!;
      run(q, s, 3);
      expect([m.twist, t.trip, m.others(s).length]).toEqual(['waiting', 'later', m.others(s).length]);
      m.next(); for (let i = 0; i < 12; i++) { expect(m.selected).not.toBe(t.id); m.next(); }
      m.sites.forEach(x => { if (x.what === 'launcher') x.gone = true; });
      const time = run(q, s, 400, () => { if (t.trip === 'moving') expect(t.pos.y - groundHeight(t.pos.x, t.pos.z)).toBeCloseTo(2, 3); return m.twist === 'missed'; });
      expect(time).toBeGreaterThan(200); expect(time).toBeLessThan(270);
      expect(Math.hypot(t.pos.x - SITES[place].main[0], t.pos.z - SITES[place].main[1])).toBeLessThan(STRIKE.truck.stop + 5);
      expect([m.phase, m.launchers]).toEqual(['home', 0]);
      // Once it is there it is no target any more.
      expect(m.sites[m.selected]?.what).not.toBe('truck');
    }
  });
  it('can be stopped, and steering points to it once the launchers are gone', () => {
    const { q, m, s } = strike(), t = m.sites.at(-1)!;
    m.sites.forEach(x => { if (x.what === 'launcher' || x.what === 'depot') x.gone = true; });
    run(q, s, 1);
    expect([m.twist, m.more, m.selected, m.fix(s)]).toMatchObject(['open', true, -1, { source: 'FLY TO', name: 'TRUCK', pos: t.pos }]);
    expect(m.objective(s)).toMatch(/truck.*4:0/i);
    t.gone = true;
    run(q, s, 0.1);
    expect([m.twist, m.more]).toEqual(['won', false]);
  });
});

describe('the waiting transport', () => {
  it('lands if the sky is clear in time, and turns back if not', () => {
    const go = (clear: boolean) => {
      const m = new Duel(1, loadout(4), 'pilot', true), s = parked();
      m.step(s, STEP); expect(m.twist).toBe('waiting');
      Object.assign(s, { onGround: false, pos: v3(m.fighters[0].pos.x - 9000, 3000, m.fighters[0].pos.z) });
      m.step(s, STEP); expect(m.twist).toBe('open');
      if (clear) { m.fighters.forEach(b => { b.gone = 'shot'; }); m.shot.gun = 2; } else m.wait = STEP / 2;
      s.onGround = true; m.step(s, STEP);
      return [m.twist, m.phase];
    };
    expect(go(true)).toEqual(['won', 'home']);
    expect(go(false)).toEqual(['missed', 'defend']);
    expect(DUEL.transport.time).toBe(240);
  });
});

describe('surprises in the campaign', () => {
  const start = (seed: number): Campaign => ({ ...newCampaign('pilot'), seed });
  const day = (o: Partial<Outcome> & { fly: string }): Outcome => ({ kind: o.fly === 'raid' ? 'raid' : o.fly === 'fighters' ? 'duel' : 'strike', score: 80, goal: true, crashed: false, hits: 0, launchers: o.fly.startsWith('site') ? 3 : 0, depot: false, two: 'with', loose: 0, spent: {}, ...o });
  /** The first campaign that has a surprise in this kind of mission on its second day. */
  const find = (kind: string) => { for (let seed = 0; seed < 400; seed++) { const c = { ...start(seed), outcomes: [day({ fly: 'raid' })] }, t = valleyState(c).threats.find(x => x.kind === kind && x.step.setup.surprise); if (t) return { c, id: t.id }; } throw new Error(kind); };
  const total = (c: Campaign) => Object.values(valleyState(c).stock).reduce((a, n) => a + n!, 0);
  const next = (c: Campaign, o: Partial<Outcome> & { fly: string }): Campaign => ({ ...c, outcomes: [...c.outcomes, day(o)] });

  it('come on about half the days, never on the first or last, and the briefing does not tell', () => {
    let n = 0, all = 0;
    for (let seed = 0; seed < 60; seed++) for (let d = 0; d < VALLEY.days; d++) {
      const v = valleyState({ ...start(seed), outcomes: Array.from({ length: d }, () => day({ fly: 'raid' })) });
      for (const t of v.threats) { if (d === 0 || d === 6 || t.kind === 'low' || t.kind === 'raid' && v.fighters) { expect(t.step.setup.surprise).toBeUndefined(); continue; } all++; n += +!!t.step.setup.surprise;
        const step = stepFor(v, { fly: t.id, two: 'with' })!; expect(JSON.stringify(briefing({ kind: t.kind, level: 'pilot', setup: step.setup })) + step.setup.notes).not.toMatch(/surprise|truck|transport is waiting|weapons store/i); }
    }
    expect(n / all).toBeGreaterThan(0.4); expect(n / all).toBeLessThan(0.6);
  });
  it('change what the next day brings', () => {
    const r = find('raid');
    expect(total(next(r.c, { fly: r.id, twist: 'won' }))).toBeGreaterThan(total(next(r.c, { fly: r.id, twist: 'missed' })));
    expect(valleyState(next(r.c, { fly: r.id, twist: 'missed' })).news.join()).toMatch(/weapons store/);
    const s = find('strike'), name = s.id.slice(4), left = (c: Campaign) => valleyState(c).sites.find(x => x.name === name)?.launchers ?? 0;
    expect([left(next(s.c, { fly: s.id, twist: 'won' })), left(next(s.c, { fly: s.id, twist: 'missed' })), left(next(s.c, { fly: s.id, twist: 'missed', launchers: 1, goal: false }))]).toEqual([0, 1, 3]);
    expect(valleyState(next(s.c, { fly: s.id, twist: 'missed' })).news.join()).not.toMatch(/not harmed|is gone/);
    const f = find('duel');
    expect(total(next(f.c, { fly: f.id, twist: 'won' })) - total(next(f.c, { fly: f.id, twist: 'missed' }))).toBe(4);
  });
  it('are refused in a saved campaign where there was none', () => {
    const r = find('raid');
    expect(goodCampaign(next(r.c, { fly: r.id, twist: 'won' }))).toBe(true);
    expect(goodCampaign(next(r.c, { fly: r.id }))).toBe(true);
    expect(goodCampaign(next(r.c, { fly: r.id, twist: 'maybe' as never }))).toBe(false);
    expect(goodCampaign({ ...start(1), outcomes: [day({ fly: 'raid', twist: 'won' })] })).toBe(false);
  });
  it('are carried from the flight into the campaign', () => {
    const { q, m, s } = raid();
    (q.task as { step?: unknown }).step = { campaign: 'x', number: 2, orders: { fly: 'raid', two: 'with' } };
    expect(q.outcome(s, q.report(s)).twist).toBeUndefined();
    m.drones.slice(0, 5).forEach(d => { d.gone = 'shot'; });
    run(q, s, 0.1);
    // Still on their way when the flight ends: nobody stopped them. They are not part of the raid.
    expect(q.outcome(s, q.report(s))).toMatchObject({ twist: 'missed', loose: 1 });
  });
});
