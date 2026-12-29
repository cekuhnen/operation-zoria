import { beforeAll, describe, expect, it } from 'vitest';
import { banditAttitude, noseOf } from '../src/sim/bandit';
import { DUEL, Duel } from '../src/sim/duel';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { loadout } from '../src/sim/loadout';
import { clamp, cross, dot, len, norm, rotate, v3 } from '../src/sim/math';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { FIELD, groundHeight } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
type How = 'straight' | 'weave' | 'fight';
const sub = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

/** Flies with the real stick, throttle, trigger, missile and flare buttons. 'fight' is a fair, not brilliant, pilot. */
function fly(seed: number, level: Level, how: How, minutes = 10) {
  const s: Flight = createFlight('air'), m = new Duel(seed, loadout(4), level);
  m.prepare(60);
  s.pos = v3(6000, 3000, 0);
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  const seen = { gap: 0, ground: Infinity, fast: 0, slow: Infinity, jump: 0 };
  let i = 0;
  for (; i < 3600 * minutes && !s.crashed && m.phase === 'defend'; i++) {
    const { right, up, fwd } = axes(s.att), f = m.fix(s)!;
    let want = how === 'fight' ? norm(sub(f.pos, s.pos)) : v3(1, 0, 0);
    if (how === 'weave') want = norm(v3(Math.cos(i / 400), 0, Math.sin(i / 400)));
    m.weapons.trigger = false;
    if (how === 'fight') {
      const d = len(sub(f.pos, s.pos)), lead = leadDirection(s, f);
      if (d < 1500) want = lead;
      m.weapons.trigger = d < 1000 && !m.weapons.doubt && m.weapons.onTarget(s, f);
      if (m.weapons.locked && !m.weapons.long && !m.weapons.doubt && m.weapons.missiles && i % 60 === 0) m.launch(s);
      const t = m.threat(s);
      if (t) { const k = m.missiles.find(x => !x.spent && x.target === 0)!, to = norm(sub(k.pos, s.pos)); want = norm(cross(to, v3(0, 1, 0))); if (t.range < 1500 && i % 40 === 0) m.drop(s); }
    }
    // Clear the ground first
    for (let t = 1; t < 9; t++) if (s.pos.y + s.vel.y * t < groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) + 250) { want = norm(v3(fwd.x, 0.6, fwd.z)); break; }
    const x = dot(want, right), y = dot(want, up), z = dot(want, fwd), off = Math.acos(clamp(z, -1, 1));
    const bank = off > 0.06 ? Math.atan2(x, y + 0.02) : Math.asin(clamp(-right.y, -1, 1)) * -0.5 + x * 3;
    c.roll = clamp(bank * 1.6, -1, 1);
    c.pitch = clamp(off * (Math.abs(bank) < 0.9 ? 2.2 : 0.2) * (y < 0 && off < 0.3 ? -0.5 : 1), -0.4, 0.8);
    c.burner = len(s.vel) < 190; c.throttle = 1;
    const before = m.fighters.map(b => banditAttitude(b));
    step(s, m.damage.limit(c));
    m.step(s, STEP);
    m.fighters.forEach((b, k) => {
      if (b.gone) return;
      const a = banditAttitude(b);
      seen.jump = Math.max(seen.jump, 1 - Math.abs(a.x * before[k].x + a.y * before[k].y + a.z * before[k].z + a.w * before[k].w));
      seen.ground = Math.min(seen.ground, b.pos.y - groundHeight(b.pos.x, b.pos.z));
      seen.fast = Math.max(seen.fast, len(b.vel)); seen.slow = Math.min(seen.slow, len(b.vel));
    });
  }
  return { s, m, seen, time: i / 60 };
}

/** Start next to one fighter that sits behind you and wants to fire. */
function chased(seed = 1, level: Level = 'veteran') {
  const s = createFlight('air'), m = new Duel(seed, loadout(4), level);
  s.pos = v3(-15000, 4000, -15000); s.vel = v3(0, 0, -220);
  m.fighters.forEach((b, i) => { b.pos = v3(-15000 + i * 9000, 4000, -13000 + i * 9000); b.vel = v3(0, 0, -230); });
  return { s, m };
}

describe('enemy fighters', () => {
  it('fly believably: smooth, clear of the ground and inside the speed of a real fighter', () => {
    for (const how of ['weave', 'fight'] as const) for (const seed of [1, 2, 3]) {
      const { seen } = fly(seed, 'veteran', how, 4);
      expect(seen.ground).toBeGreaterThan(80);
      expect(seen.jump).toBeLessThan(0.002);
      expect(seen.fast).toBeLessThan(420);
      expect(seen.slow).toBeGreaterThan(80);
    }
  }, 60000);
  it('point where they fly, with the canopy on the side they pull towards', () => {
    const b = new Duel(1).fighters[0];
    b.vel = v3(200, 0, 0); b.up = v3(0, 0, 1); b.g = 1;
    const a = banditAttitude(b);
    expect(dot(rotate(a, v3(0, 0, -1)), v3(1, 0, 0))).toBeGreaterThan(0.99);
    expect(dot(rotate(a, v3(0, 1, 0)), v3(0, 0, 1))).toBeGreaterThan(0.99);
  });
  it('are beaten by a fair pilot on Cadet, and give a harder fight on Veteran', () => {
    const wins = (l: Level) => Array.from({ length: 18 }, (_, i) => i + 1).filter(seed => fly(seed, l, 'fight').m.phase === 'home').length;
    const easy = wins('cadet'), hard = wins('veteran');
    console.log('dogfights won of 18: cadet', easy, 'veteran', hard);
    // Over 72 seeds 85 % are won: 18 of them scatter by two or three around 15.
    expect(easy).toBeGreaterThanOrEqual(12);
    expect(hard).toBeLessThan(easy);
  }, 30000);
  it('shoot down a pilot who only flies straight on', () => {
    expect(fly(2, 'veteran', 'straight').s.crashed).toMatch(/shot down by/);
  });
  it('fire the cannon only where the nose points, even if you slip aside during a burst', () => {
    const burst = (aside: number) => {
      const { s, m } = chased(), b = m.fighters[0], a = aside * Math.PI / 180;
      b.vel = v3(0, 0, -230); b.up = v3(0, 1, 0); b.g = 1; b.plan = 'attack'; b.burst = DUEL.gun.burst;
      s.vel = { ...b.vel }; s.pos = v3(b.pos.x + Math.sin(a) * 600, b.pos.y, b.pos.z - Math.cos(a) * 600);
      for (let i = 0; i < 60; i++) m['shoot'](b, s, STEP);
      const to = norm(sub(s.pos, b.pos)), angle = (p: typeof to, q: typeof to) => Math.acos(clamp(dot(p, q), -1, 1)), ways = m.bullets.map(q => norm(sub(q.vel, b.vel)));
      return { rounds: ways.length, nose: Math.max(...ways.map(w => angle(w, noseOf(b)))), side: Math.min(...ways.map(w => w.x)), you: Math.min(...ways.map(w => angle(w, to))) };
    };
    const off = burst(20), on = burst(0);
    expect(off.rounds).toBeGreaterThan(8); expect(on.rounds).toBeGreaterThan(8);
    expect(off.nose).toBeLessThan(DUEL.gun.fixed + 1e-6); expect(on.nose).toBeLessThan(DUEL.gun.fixed + 1e-6);
    // They still lean towards you, and still reach you when you are in front.
    expect(off.side).toBeGreaterThan(0); expect(off.you).toBeGreaterThan(0.3); expect(on.you).toBeLessThan(0.03);
  });
  it('hold their fire while you are on the ground or low over your own airfield', () => {
    const s = createFlight('runway'), m = new Duel(3, loadout(4), 'veteran');
    for (let i = 0; i < 60 * 300; i++) { m.step(s, STEP); expect(m.bullets.length + m.missiles.length).toBe(0); }
    s.onGround = false; s.vel = v3(0, 0, -100);
    for (let i = 0; i < 60 * 60; i++) { s.pos = v3(500, FIELD.elevation + 300, 0); m.step(s, STEP); }
    expect([m.struck, s.crashed]).toEqual([0, null]);
  });
  it('go home when low on fuel, and that is not a win if you did nothing', () => {
    const s = createFlight('runway'), m = new Duel(3);
    for (let i = 0; i < 60 * 1300 && m.phase === 'defend'; i++) m.step(s, STEP);
    expect(m.phase).toBe('failed');
  });
  it('cannot run away fast on a smoking engine', () => {
    const speed = (hit: number) => {
      const { s, m } = chased(1, 'cadet'), b = m.fighters[0];
      if (hit) b.frame.harm('engine', hit);
      // Two parts hit send it home, so all of them fly the same way.
      b.frame.harm('radar', 0.5); b.frame.harm('tail', 0.5);
      b.vel = v3(0, 0, -262);
      for (let i = 0; i < 60 * 60; i++) { m.damage.repair(); s.pos = v3(b.pos.x, b.pos.y + 500, b.pos.z + 6000); m.step(s, STEP); }
      expect([b.gone, b.plan]).toEqual(['', 'leave']);
      return len(b.vel);
    };
    const whole = speed(0), smoking = speed(0.4), dead = speed(0.8);
    expect(whole).toBeGreaterThan(310);
    expect(smoking).toBeLessThan(262);
    expect(dead).toBeLessThan(smoking - 15);
  });
  it('turn for home when damaged, and driving them off counts', () => {
    const { s, m } = chased(1, 'cadet');
    m.fighters[0].frame.harm('engine', 1);
    s.pos = v3(6000, 3000, 0);
    for (let i = 0; i < 60 * 300 && m.phase === 'defend'; i++) { m.damage.repair(); m.step(s, STEP); }
    expect([m.phase, m.driven]).toEqual(['home', 1]);
    expect(m.smoke.length).toBeGreaterThan(0);
  });
});

describe('missiles and flares', () => {
  const underFire = (seed: number) => {
    const { s, m } = chased(seed);
    for (let i = 0; i < 60 * 30 && !m.missiles.some(x => !x.spent); i++) { s.pos = v3(s.pos.x, s.pos.y, s.pos.z - 220 / 60); m.step(s, STEP); }
    expect(m.missiles.length).toBeGreaterThan(0);
    return { s, m };
  };
  it('come from behind with a warning that says where to look', () => {
    const { s, m } = underFire(1), t = m.threat(s)!;
    expect([5, 6, 7]).toContain(t.clock);
    expect(m.alert(s)).toMatch(/Missile, \d+ o'clock/);
  });
  it('say high or low, and show a second one behind the nearest', () => {
    const m = new Duel(1), s = createFlight('air');
    const put = (id: number, x: number, y: number, z: number, more = {}) => m.missiles.push({ id, age: 1, target: 0, spent: false, trail: [], pos: v3(s.pos.x + x, s.pos.y + y, s.pos.z + z), vel: v3(0, 0, -600), ...more });
    put(1, 0, 0, 3000); put(2, 1000, 900, 0); put(3, -500, -500, 0, { spent: true }); put(4, 300, 0, 0, { target: 1 });
    const t = m.threats(s);
    expect(t.map(x => [x.clock, x.level])).toEqual([[3, 'high'], [6, '']]);
    expect(m.threat(s)).toEqual(t[0]);
    expect(m.alert(s)).toMatch(/Missile, 3 o'clock high, 1\.3 km/);
    // Rolled upside down, what was high to the right is low to the left.
    s.att = { x: 0, y: 0, z: 1, w: 0 };
    expect([m.threat(s)!.clock, m.threat(s)!.level]).toEqual([9, 'low']);
  });
  it('follow flares more often when the afterburner is off', () => {
    const fooled = (burning: boolean) => {
      let n = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const m = new Duel(seed), s = createFlight('air');
        s.burning = burning;
        m.missiles.push({ id: 1, age: 1, target: 0, spent: false, trail: [], pos: v3(s.pos.x, s.pos.y, s.pos.z + 1000), vel: v3(0, 0, -600) });
        m.drop(s); if (!m.threat(s)) n++;
      }
      return n;
    };
    const cold = fooled(false), hot = fooled(true);
    expect(cold).toBeGreaterThan(25); expect(cold).toBeLessThan(50); expect(hot).toBeLessThan(cold);
  });
  it('run out: 20 flares, two at a time', () => {
    const m = new Duel(1), s = createFlight('air');
    let n = 0;
    while (!m.drop(s) && n < 99) { n++; for (let i = 0; i < 30; i++) m.step(s, STEP); }
    expect(n).toBe(10);
  });
});

describe('the dogfight mission', () => {
  const task = { kind: 'duel', seed: 4, level: 'pilot' } as const;
  it('is briefed, and tells how soon they arrive', () => {
    expect(briefing(task).task).toHaveLength(3);
    expect(timeLeft(task, loadout(0))).toMatch(/reach your area \d:\d\d after/);
    expect(timeLeft(task, loadout(6, true))).toMatch(/fighters/);
    expect(new Sortie(task, loadout(4)).paths).toHaveLength(3);
  });
  it('scores a perfect flight 100, and saves what was shot down', () => {
    const sortie = new Sortie(task, loadout(4)), m = sortie.mission as Duel, s = createFlight('runway');
    Object.assign(m, { phase: 'done', shot: { gun: 2, missile: 0, wing: 0 } }); s.touchdown = 1;
    const r = sortie.report(s);
    expect([r.score, r.success]).toEqual([100, true]);
    expect(sortie.result(r)).toMatchObject({ drones: 0, fighters: 2 });
  });
});

describe('the dogfight in the newer regions', () => {
  it.each(['odesa', 'lapland'] as const)('can be fought and won over %s', id => {
    useRegion(id);
    const ends = [1, 2, 3, 4].map(seed => fly(seed, 'cadet', 'fight')).map(({ s, m }) => `${m.phase} ${s.crashed ?? ''}`);
    useRegion('carpathians');
    console.log(id, 'dogfights', ends.join(', '));
    expect(ends.filter(e => e.startsWith('home')).length).toBeGreaterThanOrEqual(2);
  });
});
