import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import { HUNT, SubHunt, WATERS } from '../src/sim/hunt';
import type { Level } from '../src/sim/levels';
import { loadout, missileCount } from '../src/sim/loadout';
import { clamp, len, norm, v3 } from '../src/sim/math';
import { Sortie, briefing } from '../src/sim/sortie';
import { BEACHES, Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { another } from './another';
import { useRegion } from './heights';

beforeAll(() => useRegion('gotland'));
type How = 'low' | 'high';

/** A fair pilot with the real stick, throttle, trigger, missile and flare buttons. Comes in low, or high in plain sight. */
function fly(seed: number, level: Level, how: How, minutes = 9, load = 4) {
  const s: Flight = createFlight('air'), m = new Strike(seed, loadout(load, false, 'ag'), level, {}, true);
  m.prepare(60);
  s.pos = v3(0, 900, 0);
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  let i = 0, fired = 0, away = 0;
  for (; i < 3600 * minutes && !s.crashed && m.phase === 'strike'; i++) {
    const { right, up, fwd } = axes(s.att), f = m.fix(s)!, dx = f.pos.x - s.pos.x, dz = f.pos.z - s.pos.z, d = Math.hypot(dx, dz);
    const missile = m.threat(s), low = how === 'low' ? 35 : 1500;
    if (missile && missile.range < 1800 && i % 40 === 0) m.drop(s);
    // Climb a little to fire, turn away after passing, and hug the ground under threat.
    if (d < 1500) away = 9 * 60; else if (away) away--;
    let floor = -Infinity;
    for (let t = 0; t < 9; t += 0.5) floor = Math.max(floor, groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) - t * 6);
    const pop = !away && d < 6500 && m.weapons.missiles && !missile ? 45 : 0;
    const want = away ? norm(v3(fwd.x + right.x * 0.1, 0, fwd.z + right.z * 0.1)) : v3(dx / d, 0, dz / d);
    if (missile) { const k = v3(s.pos.x - missile.pos.x, 0, s.pos.z - missile.pos.z), n = norm(k); want.x = n.x * 0.3 - n.z; want.z = n.z * 0.3 + n.x; }
    let y = clamp((floor + (missile ? 30 : low + pop) - s.pos.y) / 700, -0.12, 0.35);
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


/** Hunts with what the pilot can see: the measured distances, the marker and the cross. */
function hunt(seed: number, level: Level, minutes = 16) {
  const s: Flight = createFlight('air'), m = new SubHunt(seed, loadout(0, true), level);
  m.prepare(60);
  const a = m.area.pos, r = Math.hypot(a.x, a.z), c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  s.pos = v3(a.x * (1 - 9000 / r), 300, a.z * (1 - 9000 / r));
  const plan = [[0, 0], [0, -2600], [2300, -1300], [2300, 1300], [0, 2600], [-2300, 1300], [-2300, -1300]].map(([x, z]) => v3(a.x + x, 0, a.z + z));
  let i = 0, drops = 0, last = 0, out = false, goal: ReturnType<typeof v3> | null = null;
  for (; i < 3600 * minutes && !s.crashed && m.phase !== 'home' && m.phase !== 'failed'; i++) {
    const { right, up, fwd } = axes(s.att), f = m.fix(s)!, mark = m.mark(s) ?? s.pos;
    const apart = (p: { x: number; z: number }, q: { x: number; z: number }) => Math.hypot(p.x - q.x, p.z - q.z);
    let to = f.pos;
    if (m.phase === 'search' && f.source !== 'SONAR') {
      if (m.store !== 'buoy') m.next();
      if (!goal) {
        // One spot of the pattern at a time: close to the buoys that hear it, and not far from here.
        const h = m.hearing, cost = (p: typeof to) => apart(p, mark) * 0.5 + h.reduce((n, b) => n + Math.abs(apart(b.pos, p) - b.heard!), 0);
        goal = plan.filter(p => ![...m.buoys, ...m.drops, ...m.jobs.map(j => ({ pos: j.at }))].some(b => apart(b.pos, p) < 1200)).sort((p, q) => cost(p) - cost(q))[0] ?? v3(a.x, 0, a.z);
        out = false;
      }
      to = goal;
      if (apart(to, mark) < 300 && m.stock.buoy) { m.launch(s); drops++; goal = null; }
    } else {
      goal = null;
      if (m.phase === 'search') { if (m.store !== 'charge') m.next(); const gap = apart(to, mark); if (gap < 110 && gap > last && !m.drops.length && !m.jobs.length) m.launch(s); last = gap; }
    }
    const dx = to.x - s.pos.x, dz = to.z - s.pos.z;
    // A point inside the turning circle can never be reached by turning: fly straight out first.
    const l = Math.hypot(fwd.x, fwd.z), across = (dx * -fwd.z + dz * fwd.x) / l, ahead = (dx * fwd.x + dz * fwd.z) / l, off = Math.atan2(across, ahead);
    const inside = (r: number) => Math.hypot(Math.abs(across) - r, ahead) < r && Math.abs(off) > 0.35;
    const D = apart(mark, s.pos), range = Math.hypot(dx, dz);
    out = m.phase === 'search' ? range < (out ? D + 1400 : D * 0.95) : out ? inside(2700) : inside(2000);
    const bank = Math.asin(clamp(-right.y, -1, 1)), wantBank = out ? 0 : clamp(off * 9, -1.15, 1.15);
    const y = clamp((210 - s.pos.y) / 700, -0.12, 0.3);
    c.roll = clamp((wantBank - bank) * 2, -1, 1);
    c.pitch = clamp((y - s.vel.y / len(s.vel)) * 3 + (1 / Math.max(up.y, 0.35) - 1) * 0.12, -0.4, 0.8);
    c.throttle = clamp(0.8 + (190 - len(s.vel)) * 0.02, 0, 1);
    step(s, c);
    m.step(s, STEP);
  }
  return { s, m, time: i / 60, drops };
}

/** Landing at home, for the end of a mission. */
const land = (s: Flight) => { s.pos = v3(0, 41.6 + 1.9, 0); s.vel = v3(); s.onGround = true; s.gear = true; };

describe('ship strike', () => {
  it('sails three ships over open water to an empty beach, and never close to a house', () => {
    const file = readFileSync('public/terrain/gotland-houses.bin'), h = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    BEACHES.forEach((b, site) => {
      let near = Infinity;
      for (let i = 0; i < h.length; i += 2) near = Math.min(near, Math.hypot((h[i] & 0x3ffff) - 1e5 - b.at[0], (h[i + 1] & 0x3ffff) - 1e5 - b.at[1]));
      expect(near).toBeGreaterThan(1100);
      const m = new Strike(1, loadout(4, false, 'ag'), 'pilot', { site }, true);
      const wet = () => { for (const t of m.sites) expect(groundHeight(t.pos.x, t.pos.z), `${site} ${t.what}`).toBeLessThanOrEqual(0); };
      for (wet(); m.left > 1; wet()) m.prepare(20 * Math.min(1, m.left / 20));
      expect(Math.hypot(m.sites[1].pos.x - b.at[0], m.sites[1].pos.z - b.at[1])).toBeLessThan(700);
    });
  });
  it('is lost when the ships arrive', () => {
    const m = new Strike(1, loadout(4, false, 'ag'), 'cadet', {}, true), s = createFlight('runway');
    m.left = 1;
    for (let i = 0; i < 120; i++) m.step(s, STEP);
    expect(m.phase).toBe('failed');
    expect(m.failure).toContain('reached the beach');
  });
  it('lets the wingman sink a ship on request', () => {
    const run = new Sortie({ kind: 'ships', seed: 4, level: 'pilot', wing: true }, loadout(4, false, 'ag')), m = run.mission as Strike, s = createFlight('air'), w = run.wing!, t = m.sites[1].pos;
    s.pos = v3(t.x - 16000, 300, t.z); s.vel = v3(200, 0, 0); s.flown = true; w.pos = v3(t.x - 7000, 200, t.z); w.vel = v3(200, 0, 0);
    run.step(s, STEP); run.order();
    for (let i = 0; i < 60 * 80 && !m.sites.some(x => x.gone); i++) run.step(s, STEP);
    expect(w.kills).toBeGreaterThan(0);
  }, 30000);
  it('needs two missiles for the warship and one for a landing ship', () => {
    const m = new Strike(1, loadout(4, false, 'ag'), 'pilot', {}, true), hit = (target: number) => (m as unknown as { wound(h: object): void }).wound({ target, by: 'missile', pos: v3() });
    const war = m.sites.findIndex(t => t.what === 'warship');
    hit(0); expect(m.sites[0].gone).toBe(true);
    hit(war); expect(m.sites[war].gone).toBe(false);
    hit(war); expect(m.sites[war].gone).toBe(true);
  });
  it('can be won by flying low, on every level', () => {
    for (const level of ['cadet', 'pilot', 'veteran'] as const) for (const seed of [1, 2]) expect(fly(seed, level, 'low').m.phase).toBe('home');
  }, 60000);
});

describe('submarine hunt', () => {
  it('starts in open water with room to move', () => {
    for (const [x, z] of WATERS) for (let a = 0; a < 6.28; a += 0.2) for (let r = 0; r <= HUNT.area; r += 500) expect(groundHeight(x + Math.sin(a) * r, z + Math.cos(a) * r)).toBeLessThanOrEqual(0);
    for (let seed = 1; seed < 12; seed++) {
      const m = new SubHunt(seed), s = createFlight('runway');
      for (let i = 0; i < 700; i++) { m.prepare(1); expect(groundHeight(m.sub.pos.x, m.sub.pos.z)).toBeLessThanOrEqual(0); }
      m.step(s, STEP);
    }
  });
  it('gives distances only, and the place from three buoys that are not in one line', () => {
    const m = new SubHunt(3), s = createFlight('runway'), drop = (x: number, z: number) => { const p = m.sub.pos; m.release('buoy', v3(p.x + x, 40, p.z + z), v3()); for (let i = 0; i < 480; i++) m.step(s, STEP); };
    drop(-1500, 0); expect(m.hearing).toHaveLength(1);
    expect(Math.abs(m.hearing[0].heard! - Math.hypot(m.buoys[0].pos.x - m.sub.pos.x, m.buoys[0].pos.z - m.sub.pos.z))).toBeLessThan(80);
    drop(1500, 0); drop(500, 0);
    expect(m.hearing).toHaveLength(3); expect(m.located).toBe(false); expect(m.fix(s)!.source).toBe('SEARCH');
    drop(0, 1800); expect(m.located).toBe(true);
    const f = m.fix(s)!; expect(f.source).toBe('SONAR'); expect(Math.hypot(f.pos.x - m.sub.pos.x, f.pos.z - m.sub.pos.z)).toBeLessThan(60);
  });
  it('has a helicopter drop a buoy where the cross was', () => {
    const m = new SubHunt(3), s = createFlight('air');
    s.pos = v3(m.sub.pos.x + 2500, 180, m.sub.pos.z); s.vel = v3(200, 0, 0);
    const mark = m.mark(s)!; expect(m.launch(s)).toBe('');
    for (let i = 0; i < 9000 && !m.buoys.length; i++) m.step(s, STEP);
    expect(Math.hypot(m.buoys[0].pos.x - mark.x, m.buoys[0].pos.z - mark.z)).toBeLessThan(25);
  });
  it('can be won on every level', () => {
    for (const level of ['cadet', 'pilot', 'veteran'] as const) expect(hunt(2, level).m.phase).toBe('home');
  }, 60000);
  it('is lost when time runs out', () => {
    const m = new SubHunt(3), s = createFlight('runway');
    m.left = 0.5; for (let i = 0; i < 60; i++) m.step(s, STEP);
    expect(m.phase).toBe('failed');
  });
  it('runs through briefing, wingman and report', () => {
    const task = { kind: 'sub', seed: 3, level: 'pilot', wing: true } as const;
    expect(briefing(task as never).situation).toContain('Fictional');
    const run = new Sortie(task as never, loadout(4)), m = run.mission as SubHunt, s = createFlight('air'), w = run.wing!;
    // The jet carries no weapons here, whatever was asked for.
    expect(missileCount(run.load)).toBe(0);
    s.pos = v3(m.area.pos.x - 6000, 300, m.area.pos.z); s.vel = v3(200, 0, 0); s.flown = true; w.pos = v3(s.pos.x, 310, s.pos.z - 62); w.vel = v3(200, 0, 0);
    for (let i = 0; i < 60; i++) run.step(s, STEP);
    run.order();
    for (let i = 0; i < 60 * 90 && !m.buoys.length; i++) { s.pos.x += s.vel.x * STEP * 0.2; run.step(s, STEP); }
    expect(m.buoys).toHaveLength(1); expect(m.buoys[0].two).toBe(true); expect(m.tips).toBe(HUNT.two - 1);
    m.release('charge', v3(m.sub.pos.x, 20, m.sub.pos.z), v3()); m.release('charge', v3(m.sub.pos.x, 20, m.sub.pos.z), v3());
    for (let i = 0; i < 60 * 20; i++) { s.pos = v3(m.sub.pos.x + 200, 120, m.sub.pos.z); run.step(s, STEP); }
    expect(m.phase).toBe('home');
    land(s); for (let i = 0; i < 60 * 30 && m.phase === 'home'; i++) run.step(s, STEP);
    expect(m.phase).toBe('done'); expect(run.report(s).success).toBe(true);
  }, 30000);
});
