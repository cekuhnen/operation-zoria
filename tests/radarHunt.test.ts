import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { type Store, loadout, standardLoad } from '../src/sim/loadout';
import { fromHeadingPitch, len, v3 } from '../src/sim/math';
import { holds } from '../src/sim/listening';
import { clearLine } from '../src/sim/radar';
import { NETS, RADARS, RADAR_LEVELS, RadarHunt, type Unit } from '../src/sim/radarHunt';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';
import { fly, say } from './radarPilot';

const LEVELS = ['cadet', 'pilot', 'veteran'] as const;
type Inner = { wound(h: object): void };
const make = (level: Level = 'pilot', seed = 1, load = loadout(4, false, 'ag')) => { useRegion('carpathians'); return new RadarHunt(seed, load, level); };
/** Far away and high: nobody shoots, and nothing is found by eye. */
const idle = () => { const s = createFlight('air'); s.pos = v3(60000, 6000, -60000); return s; };
const hit = (m: RadarHunt, id: number, kind: Store = 'ag') => (m as unknown as Inner).wound({ target: id, by: 'missile', kind, pos: v3(), off: v3(), way: v3(0, -1, 0) });
const radars = (m: RadarHunt) => m.units.filter(u => u.what === 'radar');
/** Seconds pass while the jet hangs in one place. */
function wait(m: RadarHunt, s: ReturnType<typeof idle>, seconds: number, each?: (t: number) => boolean | void) {
  const at = { ...s.pos };
  for (let i = 0; i < seconds * 60; i++) { s.pos = { ...at }; m.step(s, STEP); if (each?.(i / 60)) return i / 60; }
  return seconds;
}
/** A missile of yours in the air, on its way to this radar for a long time. */
function threaten(m: RadarHunt, u: Unit, s: ReturnType<typeof idle>, kind: Store = 'arm') {
  s.pos = v3(u.pos.x, u.pos.y + 3000, u.pos.z + 9000); s.vel = v3(0, 0, -230); s.att = fromHeadingPitch(0, -0.3); s.onGround = false;
  for (let k = 0; k < 6 && m.weapons.kind !== kind; k++) m.switch();
  wait(m, s, 0.5);
  for (let k = 0; k < 10 && m.selected !== u.id; k++) m.next();
  for (let i = 0; i < 60 * 8 && !m.weapons.flying.length; i++) { const p = { ...s.pos }; m.step(s, STEP); s.pos = p; if (m.weapons.locked) m.launch(s); }
}

describe('balance', () => {
  // Only on request: BALANCE='pilot|alone' npx vitest run tests/radarHunt.test.ts -t balance
  it.skipIf(!process.env.BALANCE)('of many missions', () => {
    const [level, two, load, close] = process.env.BALANCE!.split('|'), n = Number(process.env.SEEDS ?? 12), all = Array.from({ length: n }, (_, k) => fly(k + 1, level as Level, { two: two === 'two', ...(load ? { load } : {}), ...(close ? { close: Number(close) } : {}) }));
    const lines = all.map((r, k) => `  ${k + 1}: ${say(r)}${process.env.LOG ? '\n' + r.run.events.map(e => `       ${e.time.toFixed(0)} ${e.text}`).join('\n') : ''}`), won = all.filter(r => r.m.phase === 'home').length;
    writeFileSync(process.env.OUT ?? 'balance.txt', `${process.env.BALANCE}: won ${won} of ${n}\n${lines.join('\n')}\n`);
  }, 120000);
});

describe('the meadows', () => {
  it('are real open ground, 700 m or more from every mapped house, and never in a forest', () => {
    useRegion('carpathians');
    const file = readFileSync('public/terrain/carpathians-houses.bin'), h = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const town = (JSON.parse(readFileSync('public/terrain/carpathians-map.json', 'utf8')) as { buildings?: number[][] }).buildings ?? [];
    const cover = gunzipSync(readFileSync('public/terrain/carpathians-cover.bin')), n = Math.sqrt(cover.length / 2), size = 200000 / n;
    let near = Infinity, steep = 0, wood = 0;
    for (const w of NETS.flat()) for (let i = 1; i < w.way.length; i++) for (let k = 0; k <= 4; k++) {
      const [ax, az] = w.way[i - 1], [bx, bz] = w.way[i], x = ax + (bx - ax) * k / 4, z = az + (bz - az) * k / 4;
      // 1 is forest and 0 is water.
      if (cover[Math.floor((z + 1e5) / size) * n + Math.floor((x + 1e5) / size)] >> 5 < 2) wood++;
      steep = Math.max(steep, Math.hypot(groundHeight(x + 60, z) - groundHeight(x - 60, z), groundHeight(x, z + 60) - groundHeight(x, z - 60)) / 120);
      for (let j = 0; j < h.length; j += 2) near = Math.min(near, Math.hypot((h[j] & 0x3ffff) - 1e5 - x, (h[j + 1] & 0x3ffff) - 1e5 - z));
      for (const b of town) near = Math.min(near, Math.hypot(b[3] / 10 - x, b[4] / 10 - z));
    }
    expect(near).toBeGreaterThan(700);
    expect(steep).toBeLessThan(0.47);
    expect(wood).toBe(0);
  }, 60000);
  it('leave room to move: three places to stand, 150 m or more apart', () => {
    for (const w of NETS.flat()) {
      const long = (a: number, b: number) => w.way.slice(a + 1, b + 1).reduce((n, p, i) => n + Math.hypot(p[0] - w.way[a + i][0], p[1] - w.way[a + i][1]), 0);
      expect(long(0, w.mid)).toBeGreaterThan(150);
      expect(long(w.mid, w.way.length - 1)).toBeGreaterThan(150);
    }
  });
  it('hold the right number of radars, guns and pickups, standing on the ground', () => {
    for (const level of LEVELS) for (const seed of [1, 2, 3, 4, 5]) {
      const m = make(level, seed), n = (w: string) => m.units.filter(u => u.what === w).length;
      expect([n('radar'), n('flak'), n('pickup')]).toEqual([RADAR_LEVELS[level].radars, RADAR_LEVELS[level].guns, 1]);
      for (const u of m.units) { const up = u.pos.y - groundHeight(u.pos.x, u.pos.z); expect(up).toBeGreaterThan(0.5); expect(up).toBeLessThan(2.5); }
    }
  });
});

describe('the radars', () => {
  it('take turns: never two on at once, and on Pilot they hand over by themselves', () => {
    const m = make('pilot', 3), s = idle(), used = new Set<number>();
    wait(m, s, 400, () => { const on = radars(m).filter(u => u.radar); expect(on.length).toBeLessThan(2); if (on[0]) used.add(on[0].id); });
    expect(used.size).toBeGreaterThan(1);
  });
  it('switch off when you fire, another takes over, and the first drives to a new place', () => {
    for (const level of LEVELS) {
      const m = make(level, 2, { rails: standardLoad('radars').rails, pod: false }), s = idle(), u = m.active!, from = { ...u.pos };
      threaten(m, u, s);
      expect(m.weapons.flying, level).toHaveLength(1);
      // The missile itself is not the point here: it never arrives.
      m.weapons.flying[0].pos = v3(u.pos.x, u.pos.y + 9000, u.pos.z + 60000);
      const off = wait(m, s, 20, () => { if (m.weapons.flying[0]) m.weapons.flying[0].pos = v3(u.pos.x, u.pos.y + 9000, u.pos.z + 60000); return !u.radar; });
      expect(off).toBeLessThan(RADARS.notice + 1);
      expect(u.state).toBe('packing');
      m.weapons.flying.length = 0;
      s.pos = v3(60000, 6000, -60000);
      wait(m, s, RADAR_LEVELS[level].cover + 1);
      expect(m.active, level).toBeTruthy(); expect(m.active).not.toBe(u);
      wait(m, s, 240, () => u.state === 'ready' || u.state === 'on');
      expect(['ready', 'on']).toContain(u.state);
      expect(len(v3(u.pos.x - from.x, 0, u.pos.z - from.z)), level).toBeGreaterThan(100);
    }
  });
  it('go on moving when you have destroyed one, and what you remember of one always holds it', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const m = make('veteran', seed), s = idle(), { pos } = m.area; let traced = 0;
      // Twice a second.
      const check = (t: number) => { if (Math.round(t * 60) % 30) return; for (const u of m.standing) { const k = m.trace(u); if (!k) continue; traced++; expect(holds(k.shape, u.pos), `seed ${seed}, ${u.name}`).toBe(true); } };
      s.onGround = false; s.pos = v3(pos.x + 6000, 5000, pos.z + 9000);
      wait(m, s, 120, check);
      hit(m, m.active?.id ?? 0); hit(m, m.units.findIndex(u => u.gone)); s.pos = v3(pos.x - 7000, 5000, pos.z + 2000); wait(m, s, 1);
      expect(m.standing).toHaveLength(2);
      wait(m, s, 200, check);
      expect(traced).toBeGreaterThan(100);
    }
  });
  it('hide from you: no place, no lock and no attack by Two until something sees them', () => {
    const m = make('pilot', 1), s = idle(), u = radars(m).find(r => !r.radar)!;
    wait(m, s, 1);
    expect(m.trace(u)).toBeNull();
    expect(m.found(u.id)).toBe(false);
    expect(m.hunt.targets[u.id]).toBeNull();
    expect(m.pick(u.id)).toBe(false);
    s.pos = v3(u.pos.x, u.pos.y + 700, u.pos.z + 1200); s.att = fromHeadingPitch(0, 0); s.onGround = false;
    wait(m, s, 0.5);
    expect(m.found(u.id)).toBe(true);
    expect(m.pick(u.id)).toBe(true);
    expect(m.fix(s)!.source).toBe('VISUAL');
    expect(m.hunt.targets[u.id]).toBeTruthy();
    // Out of sight it is a memory: older, wider, and nothing to aim a ground missile at.
    s.pos = v3(60000, 6000, -60000); s.onGround = true; wait(m, s, 20);
    const k = m.trace(u)!;
    expect(k.live).toBe(false); expect(k.age).toBeGreaterThan(19); expect(k.reach).toBeGreaterThan(200);
    expect(m.fix(s)).toMatchObject({ source: 'SEARCH', name: u.name, mark: { live: false } });
    s.onGround = false; expect(m.launch(s)).toMatch(/only roughly/);
  });
  it('are useless to a radar hunter once they have driven away', () => {
    const m = make('pilot', 2, { rails: standardLoad('radars').rails, pod: false }), s = idle(), u = m.active!;
    threaten(m, u, s);
    const shot = m.weapons.flying[0];
    wait(m, s, 60, () => { if (!shot.spent) shot.pos = v3(u.pos.x, u.pos.y + 3000, u.pos.z + 9000); shot.age = Math.min(shot.age, 10); return shot.target < 0; });
    expect(shot.target).toBe(-1);
    expect(u.gone).toBe(false);
  });
  it('lose you low down in the mountains and see you high up', () => {
    const m = make('pilot', 1), s = idle(), u = m.active!, at = (up: number) => { const x = u.pos.x + 900, z = u.pos.z + 5000; s.pos = v3(x, groundHeight(x, z) + up, z); s.onGround = false; return m.visible(s); };
    expect(at(4000)).toBe(true);
    const x = u.pos.x + 30000; s.pos = v3(x, groundHeight(x, u.pos.z) + 80, u.pos.z);
    expect(m.visible(s)).toBe(false);
  });
});

describe('the search', () => {
  it('begins with an area that holds every meadow, and nothing chosen', () => {
    for (const level of LEVELS) for (let seed = 1; seed <= 12; seed++) {
      const m = make(level, seed), s = createFlight('runway'), { pos, reach } = m.area;
      for (const u of m.units) for (const [x, z] of u.track.way) expect(Math.hypot(x - pos.x, z - pos.z)).toBeLessThan(reach);
      wait(m, s, 5);
      expect(m.selected).toBe(-1); expect(m.traces).toHaveLength(0); expect(m.bearings).toHaveLength(0); expect(m.others(s)).toHaveLength(0);
      expect(m.fix(s)).toMatchObject({ source: 'FLY TO', name: 'AREA' }); expect(m.circles).toHaveLength(1);
      m.next(); expect(m.selected).toBe(-1); expect(m.news).toMatch(/Nothing found yet/);
    }
  });
  it('hears a direction first, and finds the place where directions cross', () => {
    const m = make('cadet', 1), s = idle(), u = m.active!, from = (x: number, z: number) => { s.pos = v3(u.pos.x + x, 5000, u.pos.z + z); s.onGround = false; wait(m, s, 1); return m.trace(u)!; };
    const one = from(0, 14000);
    expect(one.live).toBe(true); expect(one.reach).toBeGreaterThan(3000);
    expect(m.selected).toBe(-1);
    expect(m.bearings[0].angle).toBeCloseTo(0, 1);
    const two = from(14000, 0);
    expect(two.reach).toBeLessThan(1200);
    expect(Math.hypot(two.pos.x - u.pos.x, two.pos.z - u.pos.z)).toBeLessThan(two.reach);
    // Crossed directions are good enough for a radar hunter, not for anything else.
    expect(m.found(u.id)).toBe(false);
  });
  it('hears nothing behind a mountain', () => {
    const m = make('pilot', 1), s = idle(), u = m.active!;
    s.onGround = false;
    for (let k = 0; k < 40; k++) { const a = k * Math.PI / 20, x = u.pos.x + Math.sin(a) * 12000, z = u.pos.z + Math.cos(a) * 12000; s.pos = v3(x, groundHeight(x, z) + 80, z); if (!clearLine(v3(u.pos.x, u.pos.y + RADARS.mast, u.pos.z), s.pos)) break; }
    wait(m, s, 2);
    expect(m.bearings).toHaveLength(0); expect(m.trace(u)).toBeNull();
  });
  it('never says how far away a radar is that it only hears', () => {
    const m = make('pilot', 1), s = idle(), u = m.active!;
    s.onGround = false; s.pos = v3(u.pos.x, 5000, u.pos.z + 9000);
    wait(m, s, 1);
    const w = m.watched(s)!;
    expect(w.rough).toBe(true);
    expect(m.alert(s)).toMatch(/sees you from \d+ o'clock\./);
  });
  it('tells by radio which radar is on and in which direction, not where', () => {
    const m = make('pilot', 3), s = idle(); s.onGround = false;
    wait(m, s, 21);
    expect(m.calls[0]).toMatchObject({ from: 'GROUND' }); expect(m.calls[0].text).toMatch(/^Radar \d is on, (north|south|east|west)(-(east|west))? of you$/);
  });
  it('leaves the next target to you', () => {
    const m = make('cadet', 1), s = idle(), u = m.active!;
    s.onGround = false; s.pos = v3(u.pos.x, 5000, u.pos.z + 9000); wait(m, s, 1);
    m.next(); expect(m.selected).toBe(u.id);
    hit(m, u.id); hit(m, u.id); wait(m, s, 1);
    expect(u.gone).toBe(true); expect(m.selected).toBe(-1);
  });
  it('shades exactly the ground on which a radar in a known place would lose you', () => {
    const m = make('pilot', 1), s = idle(), u = m.active!, y = 110;
    s.onGround = false; s.pos = v3(u.pos.x, u.pos.y + 700, u.pos.z + 1200); wait(m, s, 0.5);
    s.pos.y = groundHeight(s.pos.x, s.pos.z) + y;
    for (let i = 0; i < 400 && !m.cover.version; i++) m.shade(s);
    const c = m.cover; let safe = 0, seen = 0, wrong = 0;
    expect(c.version).toBe(1);
    c.cells.forEach((v, i) => {
      if (!v || i % 7) return;
      const x = c.corner.x + (i % c.n + 0.5) * 250, z = c.corner.z + (Math.floor(i / c.n) + 0.5) * 250;
      s.pos = v3(x, groundHeight(x, z) + 120, z);
      const now = m.visible(s); if (v === 1) safe++; else seen++;
      if (now !== (v === 2)) wrong++;
    });
    expect(safe).toBeGreaterThan(100); expect(seen).toBeGreaterThan(20);
    // Your place in its mark is a few metres off, which matters right at an edge.
    expect(wrong / (safe + seen)).toBeLessThan(0.05);
  });
});

describe('the pickup', () => {
  it('fires heat seekers without a radar warning', () => {
    const m = make('pilot', 1), s = idle(), v = m.units.find(u => u.what === 'pickup')!;
    for (const u of m.units) if (u !== v && u.what !== 'radar') { u.gone = true; u.end = 'burnt'; }
    for (const u of radars(m)) { u.radar = false; u.state = 'driving'; u.goal = u.road; u.busy = 0; }
    s.pos = v3(v.pos.x, v.pos.y + 900, v.pos.z + 2300); s.onGround = false; s.burning = false;
    wait(m, s, 8, () => { for (const u of radars(m)) { u.radar = false; u.state = 'packing'; u.busy = 99; } return m.missiles.length > 0; });
    expect(m.missiles).toHaveLength(1);
    expect(m.threat(s)!.heat).toBe(true);
    expect(m.watched(s)).toBeNull();
    expect(m.news).toContain('Smoke trail');
  });
});

describe('the mission', () => {
  it('can be won with the standard load on Cadet and Pilot', () => {
    for (const [level, seed] of [['cadet', 1], ['cadet', 4], ['pilot', 1], ['pilot', 2]] as const) { const r = fly(seed, level); expect(r.m.phase, `${level} ${seed}: ${say(r)}`).toBe('home'); }
  }, 60000);
  it('is lost when the helicopters can wait no longer', () => {
    const m = make('cadet'), s = idle();
    m.prepare(RADAR_LEVELS.cadet.time - 2);
    wait(m, s, 3);
    expect(m.phase).toBe('failed');
    expect(m.failure).toContain('2 radars were still in action');
  });
  it('sends you home when every radar is out, and scores at most 100', () => {
    useRegion('carpathians');
    const run = new Sortie({ kind: 'radars', seed: 1, level: 'pilot' }, standardLoad('radars')), m = run.mission as RadarHunt, s = createFlight('runway');
    m.units.forEach(u => { hit(m, u.id); hit(m, u.id); hit(m, u.id); });
    expect(m.standing).toHaveLength(0);
    s.flown = true; s.touchdown = 1;
    for (let i = 0; i < 120 && m.phase !== 'done'; i++) run.step(s, STEP);
    const r = run.report(s);
    expect(m.phase).toBe('done'); expect(r.success).toBe(true); expect(r.score).toBe(100);
    expect(run.result(r).ground).toBe(m.units.length);
  });
  it('has a briefing with the right numbers for each level', () => {
    useRegion('carpathians');
    const word = (k: number) => ['no', 'one', 'two', 'three'][k];
    for (const level of LEVELS) {
      const b = briefing({ kind: 'radars', level }), l = RADAR_LEVELS[level];
      expect(b.situation).toContain(`${word(l.radars)} air defence radars`);
      expect(b.situation).toContain(`${l.time / 60} minutes`);
      expect(b.expect.toLowerCase()).toContain(`${l.guns === 1 ? 'a' : word(l.guns)} gun`);
      expect(b.rules).toContain('far from any house');
    }
    expect(timeLeft({ kind: 'radars', seed: 1, level: 'pilot' }, standardLoad('radars'))).toMatch(/can wait \d+:\d\d/);
  });
});
