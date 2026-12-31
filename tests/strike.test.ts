import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { LOAD_TIME, loadout } from '../src/sim/loadout';
import { clamp, len, norm, v3 } from '../src/sim/math';
import { SITES, Strike } from '../src/sim/strike';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { FLARES, radarBeat } from '../src/sim/underFire';
import { another } from './another';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
type How = 'low' | 'high';

/** A fair pilot with the real stick, throttle, trigger, missile and flare buttons. Comes in low, or high in plain sight. */
function fly(seed: number, level: Level, how: How, minutes = 9) {
  const s: Flight = createFlight('air'), m = new Strike(seed, loadout(4, false, 'ag'), level, { site: seed % 5 });
  m.prepare(60);
  s.pos = v3(0, 900, 0);
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  let i = 0, fired = 0, away = 0;
  for (; i < 3600 * minutes && !s.crashed && m.phase === 'strike'; i++) {
    const { right, up, fwd } = axes(s.att), f = m.fix(s)!, dx = f.pos.x - s.pos.x, dz = f.pos.z - s.pos.z, d = Math.hypot(dx, dz);
    const missile = m.threat(s), low = how === 'low' ? 75 : 1500;
    if (missile && missile.range < 1800 && i % 40 === 0) m.drop(s);
    // Climb a little to fire, turn away after passing, and hug the ground under threat.
    if (d < 1500) away = 9 * 60; else if (away) away--;
    let floor = -Infinity;
    for (let t = 0; t < 9; t += 0.5) floor = Math.max(floor, groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) - t * 6);
    const pop = !away && d < 6500 && m.weapons.missiles && !missile ? 90 : 0;
    const want = away ? norm(v3(fwd.x + right.x * 0.1, 0, fwd.z + right.z * 0.1)) : v3(dx / d, 0, dz / d);
    if (missile) { const k = v3(s.pos.x - missile.pos.x, 0, s.pos.z - missile.pos.z), n = norm(k); want.x = n.x * 0.3 - n.z; want.z = n.z * 0.3 + n.x; }
    let y = clamp((floor + (missile ? 60 : low + pop) - s.pos.y) / 700, -0.12, 0.35);
    const aim = f.pos.y - s.pos.y;
    if (pop && Math.abs(Math.atan2(aim, d)) > 0.35) y = aim / d;
    const x = want.x * right.x + want.z * right.z, z = want.x * fwd.x + want.z * fwd.z, turn = Math.atan2(x, z);
    const bank = Math.asin(clamp(-right.y, -1, 1)), wantBank = clamp(turn * 2.5, -1.15, 1.15);
    c.roll = clamp((wantBank - bank) * 2, -1, 1);
    c.pitch = clamp((y - s.vel.y / len(s.vel)) * 3 + (1 / Math.max(up.y, 0.35) - 1) * 0.12, -0.4, 0.8);
    c.throttle = clamp(0.8 + (230 - len(s.vel)) * 0.02, 0, 1);
    if (m.weapons.locked && m.weapons.missiles && i - fired > 90 && !m.weapons.flying.some(q => !q.spent && q.target === m.selected)) { fired = i; if (!m.launch(s)) another(m, s); }
    m.weapons.trigger = d < 1200 && m.weapons.onTarget(s, f);
    step(s, m.damage.limit(c));
    m.step(s, STEP);
  }
  return { s, m, time: i / 60 };
}

it('a radar ticks faster the closer it is to firing', () => {
  expect([radarBeat(0), radarBeat(0.5) > radarBeat(0.2), radarBeat(1), radarBeat(3)]).toEqual([1.2, true, 8.2, 8.2]);
});

describe('targets', () => {
  it('stand far from every real building, on fairly level ground', () => {
    const file = readFileSync('public/terrain/carpathians-houses.bin'), h = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const town = (JSON.parse(readFileSync('public/terrain/carpathians-map.json', 'utf8')) as { buildings: number[][] }).buildings;
    const near = (x: number, z: number) => {
      let d = Infinity;
      for (let i = 0; i < h.length; i += 2) d = Math.min(d, Math.hypot((h[i] & 0x3ffff) - 1e5 - x, (h[i + 1] & 0x3ffff) - 1e5 - z));
      for (const b of town) d = Math.min(d, Math.hypot(b[3] / 10 - x, b[4] / 10 - z));
      return d;
    };
    for (const s of SITES) { expect(near(...s.main)).toBeGreaterThan(1300); expect(near(...s.second)).toBeGreaterThan(1150); }
    // The vehicles spread out around those points by 550 m at most.
    for (let seed = 0; seed < 40; seed++) for (const t of new Strike(seed, loadout(4, false, 'ag'), 'veteran').sites) {
      expect(Math.min(...SITES.flatMap(s => [s.main, s.second]).map(([x, z]) => Math.hypot(t.pos.x - x, t.pos.z - z)))).toBeLessThan(551);
      expect(Math.abs(groundHeight(t.pos.x + 12, t.pos.z) - groundHeight(t.pos.x - 12, t.pos.z))).toBeLessThan(4);
    }
  });
  it('always include three launchers, a radar and a depot, with more guns at higher levels', () => {
    const count = (l: Level, what: string) => new Strike(1, loadout(4, false, 'ag'), l).sites.filter(t => t.what === what).length;
    for (const l of ['cadet', 'pilot', 'veteran'] as const) expect([count(l, 'launcher'), count(l, 'radar'), count(l, 'depot')]).toEqual([3, 1, 1]);
    expect([count('cadet', 'gun'), count('pilot', 'gun'), count('veteran', 'gun')]).toEqual([1, 2, 3]);
  });
  it('are hit by guided missiles from low down and from high up', () => {
    let hits = 0, n = 0;
    for (const above of [120, 600, 2500]) for (let seed = 1; seed <= 5; seed++) {
      const m = new Strike(seed, loadout(4, false, 'ag')), s = createFlight('air'), t = m.sites[0].pos;
      m.sites.forEach(x => { if (x.what === 'gun' || x.what === 'radar') x.gone = true; });
      s.vel = v3(0, 0, -200); s.pos = v3(t.x, 0, t.z + 4500); s.pos.y = groundHeight(s.pos.x, s.pos.z) + above;
      m.weapons.lock = 1; expect(m.launch(s)).toBe(''); n++;
      for (let i = 0; i < 60 * 16; i++) m.step(s, STEP);
      if (m.sites[0].gone) hits++;
    }
    expect(hits).toBeGreaterThanOrEqual(n - 1);
  });
});

describe('air defences', () => {
  const at = (m: Strike, out: number, up: number) => {
    const r = m.sites.find(t => t.what === 'radar')!.pos, s = createFlight('air');
    s.pos = v3(r.x, 0, r.z + out); s.pos.y = Math.max(r.y, groundHeight(r.x, r.z + out)) + up; s.vel = v3(-200, 0, 0);
    return s;
  };
  it('see you high up, and lose you near the ground', () => {
    const m = new Strike(1);
    expect(m.visible(at(m, 7000, 1500))).toBe(true);
    expect(m.visible(at(m, 7000, 40))).toBe(false);
    expect(m.visible(at(m, 20000, 1500))).toBe(false);
  });
  it('warn before they fire, and their missile goes blind when you hide', () => {
    const m = new Strike(1, undefined, 'pilot', { site: 2 }), s = at(m, 6000, 1500), hold = { ...s.pos };
    let warned = 0;
    for (let i = 0; i < 60 * 20 && !m.missiles.length; i++) { s.pos = { ...hold }; if (m.watched(s)) warned += STEP; m.step(s, STEP); }
    expect(warned).toBeGreaterThan(4);
    expect(m.threat(s)).not.toBeNull();
    s.pos.y = groundHeight(s.pos.x, s.pos.z) + 30;
    for (let i = 0; i < 60 * 2.5; i++) m.step(s, STEP);
    expect([m.threat(s), m.struck, m.dodged]).toEqual([null, 0, 1]);
  });
  it('fall silent when the radar is destroyed', () => {
    const m = new Strike(1), s = at(m, 6000, 1500);
    m.sites.find(t => t.what === 'radar')!.gone = true;
    for (let i = 0; i < 60 * 30; i++) m.step(s, STEP);
    expect([m.missiles.length, m.watched(s)]).toEqual([0, null]);
  });
  it('punish a high attack far more than a low one', () => {
    const run = (how: How) => Array.from({ length: 24 }, (_, i) => fly(i + 1, 'pilot', how));
    const low = run('low'), high = run('high'), won = (r: typeof low) => r.filter(x => x.m.phase === 'home').length;
    expect(won(low)).toBeGreaterThanOrEqual(20);
    expect(won(high)).toBeLessThan(won(low) - 4);
  }, 30000);
});

describe('the strike mission', () => {
  const task = { kind: 'strike', seed: 4, level: 'pilot' } as const;
  it('has no time limit: the launchers stay, but landing ships still arrive', () => {
    const m = new Strike(1), s = createFlight('runway');
    for (let i = 0; i < 60 * 1800; i++) m.step(s, STEP);
    expect([m.phase, m.launchers]).toEqual(['strike', 3]); expect(m.objective(s)).not.toMatch(/\d:\d\d|Infinity|NaN/);
    const ships = new Strike(1, undefined, 'pilot', {}, true); for (let i = 0; i < 60 * 700 && ships.phase === 'strike'; i++) ships.step(s, STEP);
    expect([ships.phase, ships.failure]).toEqual(['failed', '3 landing ships reached the beach before you could stop them']);
  });
  it('stays on a launcher after a shot, hit or miss, and keeps a target you picked', () => {
    const m = new Strike(1), s = createFlight('air'), what = () => m.sites[m.selected].what;
    s.pos = v3(m.sites[0].pos.x, m.sites[0].pos.y + 800, m.sites[0].pos.z + 4500);
    m.sites[1].gone = m.sites[2].gone = true;
    m.weapons.lock = 1; expect(m.launch(s)).toBe('');
    m.step(s, STEP); expect(what()).toBe('launcher');
    m.weapons.flying[0].spent = true;
    m.step(s, STEP); expect(what()).toBe('launcher');
    m.next(); m.step(s, STEP); expect(what()).not.toBe('launcher');
  });
  it('leaves the second target to you', () => {
    const sortie = new Sortie(task, loadout(4, false, 'ag')), m = sortie.mission as Strike, s = createFlight('runway');
    m.sites.forEach(t => { if (t.what === 'launcher') t.gone = true; });
    sortie.step(s, STEP);
    expect(m.phase).toBe('home');
    expect(m.objective(s)).toMatch(/depot/);
    s.touchdown = 1; m.phase = 'done';
    expect(sortie.report(s).score).toBe(85);
    m.sites.find(t => t.what === 'depot')!.gone = true;
    const r = sortie.report(s);
    expect([r.score, r.success, sortie.result(r).ground]).toEqual([100, true, 4]);
  });
  it('is briefed, and says that there is no time limit', () => {
    expect(briefing(task).task).toHaveLength(3);
    expect(timeLeft(task, loadout(0))).toBe('There is no time limit.');
  });
  it('rearms and repairs at home before the job is done', () => {
    const m = new Strike(1), s = createFlight('runway');
    s.flown = true; m.damage.harm('radar', 1); m.damage.harm('left', 0.5); m.flaresLeft = 4; m.weapons.rails[2] = m.weapons.rails[5] = null;
    for (let t = 0; t < LOAD_TIME.missile * 4 + 1; t += STEP) m.step(s, STEP);
    expect([m.damage.whole, m.flaresLeft, m.weapons.missiles, m.phase]).toEqual([true, FLARES.count, 4, 'strike']);
  });
});
