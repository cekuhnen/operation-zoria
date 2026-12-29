import { beforeAll, describe, expect, it } from 'vitest';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import { clamp, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { wrap180 } from '../src/sim/nav';
import { relative } from '../src/sim/radar';
import { LOAD_TIME, type Loadout, loadout } from '../src/sim/loadout';
import { LEVELS, type Level } from '../src/sim/levels';
import { Sortie } from '../src/sim/sortie';
import { Raid, stepDrone } from '../src/sim/raid';
import { STATION, groundHeight, region } from '../src/sim/terrain';
import { GUN, MISSILE, Weapons, leadDirection } from '../src/sim/weapons';
import { another } from './another';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const RAD = Math.PI / 180;

/** Flies the whole raid with stick, throttle, trigger and launch button, using what the displays show. */
function fly(seed: number, load: Loadout, minutes = 25) {
  const s = createFlight('runway'), sortie = new Sortie({ kind: 'raid', place: region.id, seed, level: 'pilot' }, load), m = sortie.mission as Raid;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: true };
  let extend = false, trimX = 0, trimY = 0;
  for (let i = 0; i < 60 * 60 * minutes && !s.crashed && m.phase === 'defend'; i++) {
    const f = m.fix(s)!, r = relative(s, f.pos);
    m.weapons.trigger = false;
    const floor = Math.max(...[0, 1, 2, 3, 4, 5, 6].map(t => groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t))) + 110;
    if (s.onGround) c.pitch = len(s.vel) > 74 ? 0.6 : 0;
    else if (s.pos.y < 520 && m.time < 40) { c.pitch = s.vel.y < 15 ? 0.2 : 0; c.roll = 0; }
    else {
      c.gear = false;
      if (m.weapons.locked && m.weapons.missiles) { if (!m.launch(s)) another(m, s); continue; }
      if (r.range < 260 || (r.range < 1500 && Math.abs(r.azimuth) > 0.7)) extend = true;
      if (r.range > 4500) extend = false;
      const lead = leadDirection(s, f), gunRun = !extend && r.range < 4000;
      const aim = gunRun ? v3(s.pos.x + lead.x * 1e4, s.pos.y + lead.y * 1e4, s.pos.z + lead.z * 1e4) : f.pos;
      const a = relative(s, aim), bank = Math.asin(clamp(-axes(s.att).right.y, -1, 1));
      const track = Math.atan2(s.vel.x, -s.vel.z), to = Math.atan2(aim.x - s.pos.x, -(aim.z - s.pos.z));
      const turn = extend ? 0 : wrap180((to - track) / RAD) * RAD;
      const path = Math.atan2(s.vel.y, Math.hypot(s.vel.x, s.vel.z));
      const wantY = Math.max(f.pos.y + (extend ? 250 : 60), floor + 60);
      const close = gunRun && Math.abs(a.azimuth) < 0.3;
      // Nobody keeps aiming slightly beside the mark: correct what is left over.
      trimX = close ? clamp(trimX + a.azimuth * STEP * 6, -0.3, 0.3) : 0; trimY = close ? clamp(trimY + a.elevation * STEP * 9, -0.3, 0.3) : 0;
      c.roll = clamp((clamp(close ? a.azimuth * 7 + trimX : turn * 3, -1.05, 1.05) - bank) * (close ? 2.5 : 1.6), -1, 1);
      c.pitch = close ? clamp(a.elevation * 9 + trimY, -0.4, 0.6) : clamp((clamp((wantY - s.pos.y) / 900, -0.2, 0.3) - path) * 2, -0.4, 0.6);
      if (s.pos.y + s.vel.y * 3 < floor - 60) c.pitch = 0.7;
      const speed = !extend && r.range < 6500 && !m.weapons.missiles ? 115 : 230;
      c.throttle = clamp(0.5 + (speed - len(s.vel)) * 0.05, 0, 1);
      c.brake = len(s.vel) > speed + 20;
      m.weapons.trigger = gunRun && r.range < 1000 && m.weapons.onTarget(s, f);
    }
    step(s, c);
    sortie.step(s, STEP);
  }
  return { s, m, sortie };
}

describe('drones', () => {
  it.each(['carpathians', 'odesa'] as const)('follow the ground to the power station without crashing, whatever the seed: %s', id => {
    useRegion(id);
    for (let seed = 0; seed < 12; seed++) for (const d of new Raid(seed).drones) {
      let low = Infinity, t = 0;
      while (Math.hypot(d.pos.x - STATION.x, d.pos.z - STATION.z) > 60 && t < 1200) {
        stepDrone(d, STEP); t += STEP;
        if (Math.hypot(d.pos.x - STATION.x, d.pos.z - STATION.z) > 1200) low = Math.min(low, d.pos.y - groundHeight(d.pos.x, d.pos.z));
      }
      expect(t).toBeLessThan(1000);
      expect(low).toBeGreaterThan(30);
    }
    useRegion('carpathians');
  });
});

describe('weapons', () => {
  const setup = (range: number, off = 0) => {
    const s = createFlight('air');
    Object.assign(s, { pos: v3(0, 2000, 0), vel: v3(0, 0, -120), att: fromHeadingPitch(0, 0) });
    return { s, w: new Weapons(), t: { pos: v3(Math.sin(off) * range, 2000, -Math.cos(off) * range), vel: v3(30, 0, -40) } };
  };
  const run = (w: Weapons, s: Flight, t: { pos: { x: number; y: number; z: number }; vel: { x: number; y: number; z: number } }, seconds: number) => {
    const hits = [];
    for (let i = 0; i < seconds * 60; i++) {
      t.pos = v3(t.pos.x + t.vel.x * STEP, t.pos.y + t.vel.y * STEP, t.pos.z + t.vel.z * STEP);
      s.pos = v3(s.pos.x + s.vel.x * STEP, s.pos.y, s.pos.z + s.vel.z * STEP);
      hits.push(...w.step(s, [t], 0, STEP));
    }
    return hits;
  };
  it('cannon hits when the nose is on the lead mark, and misses when aimed straight at a crossing target', () => {
    for (const range of [300, 600, 1000]) {
      const good = setup(range), lead = leadDirection(good.s, good.t);
      good.s.att = fromHeadingPitch(Math.atan2(lead.x, -lead.z), Math.asin(lead.y));
      good.w.trigger = true;
      expect(run(good.w, good.s, good.t, 0.3).length + run(good.w, good.s, good.t, 1).length).toBeGreaterThan(1);
      const bad = setup(range);
      bad.w.trigger = true;
      expect(run(bad.w, bad.s, bad.t, 0.3)).toHaveLength(0);
    }
  });
  it('helps with aiming only part of the way: more on Cadet, less far away, and the sight tells the truth', () => {
    const half = (level: Level, range: number) => {
      let widest = 0;
      for (let off = 0; off < 3; off += 0.05) {
        const s = createFlight('air'), w = new Weapons(undefined, LEVELS[level]), t = { pos: v3(0, 2000, -range), vel: v3(0, 0, -50) };
        Object.assign(s, { pos: v3(0, 2000, 0), vel: v3(0, 0, -150) });
        const lead = leadDirection(s, t);
        s.att = fromHeadingPitch(Math.atan2(lead.x, -lead.z) + off * RAD, Math.asin(lead.y));
        const said = w.onTarget(s, t);
        w.trigger = true;
        const hits = run(w, s, t, 0.3).length; w.trigger = false;
        const share = (hits + run(w, s, t, 2).length) / w.used.rounds, edge = Math.abs(off * RAD - w.cone(range)) < 0.004;
        if (share > 0.5) widest = off;
        if (!edge) expect(share > 0.5).toBe(said);
      }
      return widest;
    };
    const near = (['cadet', 'pilot', 'veteran'] as const).map(l => half(l, 400)), far = (['cadet', 'pilot', 'veteran'] as const).map(l => half(l, 1000));
    console.log('degrees off that still hit, 400 m', near.map(x => x.toFixed(2)).join(' '), '1000 m', far.map(x => x.toFixed(2)).join(' '));
    for (const x of [near, far]) { expect(x[0]).toBeGreaterThan(x[1]); expect(x[1]).toBeGreaterThan(x[2]); }
    near.forEach((x, i) => expect(x).toBeGreaterThan(far[i]));
    expect(far[1]).toBeLessThan(0.6);
  });
  it('cannon runs dry after its 120 rounds', () => {
    const { s, w, t } = setup(5000, 3);
    w.trigger = true;
    run(w, s, t, 6.5);
    expect(w.rounds).toBe(0);
    expect(w.bullets).toHaveLength(0);
  });
  it('missile needs a lock, then hits', () => {
    for (const range of [600, 2500, 6000]) {
      const { s, w, t } = setup(range, 0.3);
      expect(w.launch(s, 0)).toBe(false);
      run(w, s, t, MISSILE.lockTime + 0.1);
      expect(w.launch(s, 0)).toBe(true);
      expect(run(w, s, t, 14).some(h => h.by === 'missile')).toBe(true);
    }
  });
  it('gives no lock out of range, behind, or through a mountain', () => {
    for (const [range, off] of [[9500, 0], [3000, 2.5], [200, 0]]) {
      const { s, w, t } = setup(range, off);
      expect(w.sees(s, t)).toBe(false);
    }
    const s = createFlight('air');
    Object.assign(s, { pos: v3(4698, 1500, 62500), att: fromHeadingPitch(Math.PI, 0) });
    expect(new Weapons().sees(s, { pos: v3(4698, 1500, 68500), vel: v3() })).toBe(false);
  });
});

describe('drone raid', () => {
  for (const seed of [1, 2, 3, 77, 4096]) it(`can be stopped with missiles and cannon, seed ${seed}`, () => {
    const { s, m, sortie } = fly(seed, loadout(4));
    expect(s.crashed).toBeNull();
    expect(m.phase).toBe('home');
    expect(m.arrived).toBeLessThanOrEqual(m.allowed);
    expect(m.shot.missile).toBeGreaterThan(0);
    expect(m.shot.gun).toBeGreaterThan(0);
    Object.assign(s, { onGround: true, vel: v3(), pos: v3(0, 431, 0) });
    sortie.step(s, STEP);
    expect(m.phase).toBe('done');
    const r = sortie.report(s);
    expect(r.success).toBe(true);
    expect(r.score).toBe(r.lines.reduce((n, l) => n + l.points, 0));
    expect(r.events[0].text).toBe('Took off');
    expect(r.events.at(-1)!.text).toBe('Landed');
    expect(r.events.filter(e => e.text.startsWith('Drone shot down'))).toHaveLength(m.shot.gun + m.shot.missile);
    expect(r.paths).toHaveLength(7);
    expect(r.paths[0].points.length).toBeGreaterThan(100);
  });
  it('is lost if nobody comes, once more than one drone gets through', () => {
    const s = createFlight('runway'), m = new Raid(5);
    for (let i = 0; i < 60 * 1200 && m.phase === 'defend'; i++) m.step(s, STEP);
    expect(m.phase).toBe('failed');
    expect(m.arrived).toBe(m.allowed + 1);
  });
  it('rearms piece by piece after a landing in mid-raid, back to the chosen load', () => {
    const s = createFlight('runway'), m = new Raid(6, loadout(3));
    s.flown = true; m.weapons.rounds = 3; m.weapons.rails.fill(null);
    const wait = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) m.step(s, STEP); };
    wait(LOAD_TIME.cannon + 0.5);
    expect([m.weapons.rounds, m.weapons.missiles]).toEqual([GUN.rounds, 0]);
    wait(LOAD_TIME.missile * 3 + 0.5);
    expect(m.weapons.rails).toEqual(loadout(3).rails);
    expect(m.weapons.full).toBe(true);
  });
  it('explains why a missile will not fire', () => {
    const s = createFlight('air'), m = new Raid(7);
    expect(m.launch(s)).toMatch(/No lock/);
    m.weapons.rails.fill(null);
    expect(m.launch(s)).toMatch(/No missiles/);
  });
});

describe('the raid near Odesa', () => {
  it('can be flown from the runway to the last drone', () => {
    useRegion('odesa');
    const ends = [1, 2, 3].map(seed => { const { s, m } = fly(seed, loadout(4)); return !s.crashed && m.phase === 'home' && m.arrived <= m.allowed; });
    useRegion('carpathians');
    expect(ends).toEqual([true, true, true]);
  });
});
