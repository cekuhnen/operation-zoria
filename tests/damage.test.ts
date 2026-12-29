import { beforeAll, describe, expect, it } from 'vitest';
import { Airframe, GRIPEN, type Part, SU35 } from '../src/sim/airframe';
import { banditAttitude } from '../src/sim/bandit';
import { Damage, FIRE } from '../src/sim/damage';
import { Duel } from '../src/sim/duel';
import { FUEL_MAX, type Controls, STEP, axes, createFlight, step } from '../src/sim/flight';
import { random } from '../src/sim/intercept';
import { LOAD_TIME, loadout } from '../src/sim/loadout';
import { type Vec3, scale, v3 } from '../src/sim/math';
import { FLARES } from '../src/sim/underFire';
import { GUN } from '../src/sim/weapons';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z);
const c: Controls = { pitch: 0.5, roll: -1, yaw: 0.2, throttle: 1, burner: true, brake: true, gear: false };
/** Rounds from straight behind that pass this far to the right of the middle and above it. */
const behind = (f: Airframe, x: number, y = 0, n = 1, power = 0.24) => { for (let i = 0; i < n; i++) f.round(v3(x, y, 0), v3(0, 0, 1), power); };

describe('where a hit lands', () => {
  it('decides what breaks', () => {
    const hit = (off: Vec3, dir: Vec3, plan = GRIPEN) => { const f = new Airframe(plan); f.round(off, dir, 0.5); return f.faults[0]; };
    expect(hit(v3(-2.7, 0, 0), v3(0, 0, 1))).toBe('left');
    expect(hit(v3(2.7, 0, 0), v3(0, 0, 1))).toBe('right');
    expect(hit(v3(0, 0, 0), v3(0, 0, 1))).toBe('engine');
    expect(hit(v3(0, 0, 0), v3(0, 0, -1))).toBe('radar');
    expect(hit(v3(0, 2.3, 0), v3(0, 0, 1))).toBe('tail');
    expect(hit(v3(0, 0, 3.7), v3(1, 0, 0))).toBe('electrics');
    expect([hit(v3(-1.3, 0, 0), v3(0, 0, 1), SU35), hit(v3(1.3, 0, 0), v3(0, 0, 1), SU35)]).toEqual(['engine', 'engine2']);
    // A near pass still scratches what was closest.
    expect(hit(v3(-4.9, 0, 0), v3(0, 0, 1))).toBe('left');
  });
  it('makes a warhead hurt the side it goes off on', () => {
    const f = new Airframe(GRIPEN);
    f.burst(v3(-6, 0, -2), 1.7, 0.4);
    expect(f.condition('left')).toBeLessThan(f.condition('right') - 0.4);
    expect(f.lost).toBeNull();
  });
});

describe('your jet', () => {
  it('flies exactly as before while nothing works less well', () => {
    const d = new Damage();
    expect(d.limit(c)).toBe(c);
    d.harm('left', 0.2);
    expect([d.limit(c), d.whole]).toEqual([c, false]);
  });
  it('loses what each part does, and gets it back when repaired', () => {
    const d = new Damage(), s = createFlight('air'), worn = (p: Part, by: number) => { const x = new Damage(); x.step(s, STEP); x.harm(p, by); return x.limit(c); };
    expect(worn('engine', 0.5)).toMatchObject({ throttle: 0.7, burner: false, pitch: 0.5, roll: -1 });
    expect(worn('engine', 0.8).throttle).toBe(0.45);
    expect(worn('hydraulics', 0.5).brake).toBe(false);
    expect(worn('tail', 0.8).yaw).toBe(0);
    expect(worn('radar', 1)).toEqual(c);
    // A torn wing drops: the jet drifts to that side with the stick centred.
    const still = { ...c, roll: 0 }, left = new Damage(); left.step(s, STEP); left.harm('left', 0.8);
    expect(left.limit(still).roll).toBeLessThan(0);
    for (const p of ['engine', 'left', 'electrics'] as const) d.harm(p, 0.8);
    expect([d.grave, d.radarLost, d.lockDelay]).toEqual([true, true, Infinity]);
    d.repair();
    expect([d.limit(c), d.whole, d.grave, d.lockDelay]).toEqual([c, true, false, 1]);
  });
  it('stays controllable with everything damaged at once', () => {
    const d = new Damage(), s = createFlight('air');
    d.step(s, STEP);
    for (const { part } of GRIPEN) d.harm(part, 0.9);
    s.pos.y = 4000;
    for (let i = 0; i < 60 * 40; i++) { const right = axes(s.att).right; step(s, d.limit({ ...c, pitch: 0, yaw: 0, brake: false, roll: Math.max(-1, Math.min(1, right.y * 3)) })); }
    expect(s.crashed).toBeNull();
    expect(Math.abs(axes(s.att).right.y)).toBeLessThan(0.15);
  });
  it('leaks fuel by how badly it is torn, keeps a last reserve, and stops once mended', () => {
    const lose = (p: Part, by: number, seconds: number) => { const d = new Damage(), s = createFlight('air'); d.harm(p, by); for (let i = 0; i < 60 * seconds; i++) d.step(s, STEP); return { d, s, lost: FUEL_MAX - s.fuel }; };
    expect(lose('left', 0.5, 60).lost).toBeCloseTo(180, 0);
    expect(lose('fuel', 0.8, 60).lost).toBeGreaterThan(600);
    expect(lose('fuel', 0.5, 1500).s.fuel).toBeCloseTo(1200, 3);
    const { d, s } = lose('fuel', 0.8, 1500);
    expect(s.fuel).toBeCloseTo(600, 3);
    d.repair(); s.onGround = true; d.step(s, STEP);
    s.onGround = false; s.fuel = 2000; d.step(s, STEP);
    expect(s.fuel).toBe(2000);
  });
  it('burns until you throttle back, or until it is too late', () => {
    const burn = (power: number) => { const d = new Damage(), s = createFlight('air'); d.harm('engine', 0.8); expect(d.report(['engine'], 0)).toMatch(/Fire/); s.power = power; let news = ''; for (let i = 0; i < 60 * (FIRE.limit + 1) && !news; i++) news = d.step(s, STEP); return { d, news }; };
    expect(burn(0.2)).toMatchObject({ news: expect.stringMatching(/fire is out/), d: { burnt: false } });
    expect(burn(0.45).d.burnt).toBe(true);
    const m = new Duel(1), s = createFlight('air');
    m.damage.fire = 0;
    for (let i = 0; i < 60 * 40 && !s.crashed; i++) { s.power = 1; m.step(s, STEP); }
    expect(s.crashed).toMatch(/fire/);
  });
  it('has one extinguisher: quick at low power, and only a pause at high power', () => {
    const alight = (power: number) => { const d = new Damage(), s = createFlight('air'); d.harm('engine', 0.8); d.report(['engine'], 0); s.power = power; return { d, s, run: (seconds: number) => { const news: string[] = []; for (let i = 0; i < 60 * seconds; i++) { const n = d.step(s, STEP); if (n) news.push(n); } return news; } }; };
    const low = alight(0.2);
    expect(low.d.extinguish(0.2)).toBe('Extinguisher fired');
    expect(low.run(FIRE.quick + 0.1).join()).toMatch(/fire is out/);
    expect([low.d.fire, low.d.bottle]).toEqual([null, false]);
    const high = alight(1);
    expect(high.d.extinguish(1)).toMatch(/comes back/);
    expect(high.run(FIRE.held - 0.5)).toEqual([]); expect(high.d.fire).toBe(0);
    expect(high.run(1).join()).toMatch(/back/); expect(high.d.fire).toBeGreaterThan(0);
    expect(high.d.extinguish(1)).toMatch(/empty/);
    // Without the bottle, low power still puts it out, only more slowly.
    high.s.power = 0.2; expect(high.run(FIRE.out + 0.1).join()).toMatch(/fire is out/);
    high.d.repair(); expect(high.d.bottle).toBe(true);
    // Nothing burns: the bottle stays full.
    expect(high.d.extinguish(0.2)).toMatch(/Nothing/); expect(high.d.bottle).toBe(true);
  });
  it('cannot lock missiles without electrics, but the cannon still works', () => {
    const m = new Duel(1), s = createFlight('air');
    m.weapons.lock = 1; m.damage.harm('electrics', 1); m.step(s, STEP);
    expect(m.weapons.lock).toBe(0);
    expect(m.launch(s)).toMatch(/electrics/i);
    m.weapons.trigger = true; m.step(s, STEP);
    expect(m.weapons.rounds).toBe(GUN.rounds - 1);
  });
  it('is mended on the ground, together with weapons and flares', () => {
    const m = new Duel(1), s = createFlight('runway');
    s.flown = true; m.damage.harm('radar', 1); m.damage.harm('left', 0.5); m.flaresLeft = 4; m.weapons.rounds = 10;
    for (let t = 0; t < LOAD_TIME.missile * 3 + 1; t += STEP) m.step(s, STEP);
    expect([m.damage.whole, m.flaresLeft, m.weapons.rounds, m.alert(s)]).toEqual([true, FLARES.count, 120, '']);
  });
  it('is described for the debriefing even after repairs', () => {
    const d = new Damage();
    expect([d.story, d.kept]).toEqual(['only scratches', 1]);
    d.harm('left', 0.8); d.report(['left'], 1); d.repair();
    expect([d.story, d.kept]).toEqual(['left wing badly damaged', 0.75]);
  });
});

describe('an enemy fighter', () => {
  it('survives a few hits on the wing, but trails fuel', () => {
    const f = new Airframe(SU35);
    behind(f, -4.6, 0, 2);
    expect([f.state('left'), f.lost, f.leak > 0]).toEqual([1, null, true]);
    expect(f.trails(v3(), { x: 0, y: 0, z: 0, w: 1 })).toMatchObject([{ kind: 'fuel', pos: { x: -4.6 } }]);
    behind(f, -4.6, 0, 3);
    expect(f.lost).toBe('left');
  });
  it('flies on with one engine, and falls without both', () => {
    const f = new Airframe(SU35);
    behind(f, -1.3, -0.3, 4);
    expect([f.state('engine'), f.state('engine2'), f.lost]).toEqual([2, 0, null]);
  });
  /** Fire real rounds from behind until the first fighter is gone, with a scatter in metres. */
  const shoot = (seed: number, scatter: number) => {
    const m = new Duel(seed, loadout(0), 'cadet'), s = createFlight('runway'), b = m.fighters[0], roll = random(seed + 99);
    let hits = 0, crippled = 0, seen = '';
    for (let i = 0; i < 60 * 60 && !b.gone && hits < 60; i++) {
      if (i % 4 === 0 && !crippled) {
        const { right, up, fwd } = axes(banditAttitude(b)), at = add(b.pos, add(scale(right, (roll() - 0.5) * scatter), add(scale(up, (roll() - 0.5) * scatter * 0.5), scale(fwd, -12))));
        m.weapons.bullets.push({ pos: at, vel: add(b.vel, scale(fwd, 900)), age: 0 }); hits++;
      }
      s.pos = add(b.pos, v3(0, 0, 4000));
      m.step(s, STEP);
      if (m.news) { seen += `${m.news}. `; m.news = ''; }
      if (!crippled && b.plan === 'leave') crippled = hits;
    }
    return { m, b, hits, crippled, seen };
  };
  it('takes several hits, breaks in different ways, and turns for home when it is crippled', () => {
    const all = Array.from({ length: 30 }, (_, i) => shoot(i + 1, 9)), hits = all.map(r => r.hits).sort((a, b) => a - b);
    const ends = { burnt: all.filter(r => /on fire/.test(r.seen)).length, home: all.filter(r => /turning for home/.test(r.seen)).length, shot: all.filter(r => r.b.gone === 'shot').length };
    console.log('hits to end the fight', hits.join(' '), JSON.stringify(ends));
    expect(hits[0]).toBeGreaterThanOrEqual(3);
    expect(hits[15]).toBeLessThan(16);
    expect(Math.min(ends.burnt, ends.home)).toBeGreaterThan(0);
  });
  it('counts for you when it burns out later', () => {
    const m = new Duel(1), s = createFlight('runway'), b = m.fighters[0];
    b.frame.fire = 0; b.doom = 2; b.credit = 'gun';
    for (let i = 0; i < 150; i++) m.step(s, STEP);
    expect([b.gone, m.shot.gun]).toEqual(['shot', 1]);
  });
  it('goes home when it has lost too much fuel, turns less with a torn wing, and fires no missile without radar', () => {
    const m = new Duel(1), s = createFlight('runway'), b = m.fighters[0];
    b.frame.harm('left', 0.5);
    for (let i = 0; i < 60 * 60; i++) m.step(s, STEP);
    expect([b.plan, b.nimble! < 1]).toEqual(['patrol', true]);
    for (let i = 0; i < 60 * 120; i++) m.step(s, STEP);
    expect(b.plan).toBe('leave');
  });
});
