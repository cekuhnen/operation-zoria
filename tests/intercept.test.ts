import { recaller } from './recall';
import { beforeAll, describe, expect, it, onTestFinished } from 'vitest';
import { bomberVelocity, createBomber, fromBomber, hitsBomber, stepBomber } from '../src/sim/bomber';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import { Intercept, RULES } from '../src/sim/intercept';
import { clamp, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { wrap180 } from '../src/sim/nav';
import { type Fighter, PRESS, seenFrom, stepFighter } from '../src/sim/fighter';
import { groundHeight } from '../src/sim/terrain';
import { Radar, clearLine } from '../src/sim/radar';
import { useRegion } from './heights';

beforeAll(() => useRegion('lofoten'));
const rad = Math.PI / 180;

/** Flies towards a moving point using only stick and throttle, like a careful player. */
function chase(s: Flight, c: Controls, point: { x: number; y: number; z: number }, vel: { x: number; y: number; z: number }, lean = 0) {
  const e = v3(point.x - s.pos.x, point.y - s.pos.y, point.z - s.pos.z), d = len(e) || 1, close = Math.min(d * 0.07, 110) / d;
  // Far away, fly straight at it; close in, match its speed and slide into place.
  const want = d > 5000 ? v3(e.x / d * 260, e.y / d * 260, e.z / d * 260) : v3(vel.x + e.x * close, vel.y + e.y * close, vel.z + e.z * close);
  const track = Math.atan2(s.vel.x, -s.vel.z), turn = wrap180((Math.atan2(want.x, -want.z) - track) / rad) * rad;
  const climb = clamp(Math.atan2(want.y, Math.hypot(want.x, want.z)), -0.3, 0.3) - Math.atan2(s.vel.y, Math.hypot(s.vel.x, s.vel.z));
  const right = axes(s.att).right, bank = Math.asin(clamp(-right.y, -1, 1));
  c.roll = clamp((clamp(turn * 3, -0.9, 0.9) + lean - bank) * 1.5, -1, 1);
  c.pitch = clamp(climb * 1.5, -0.3, 0.4);
  const fast = len(want) - len(s.vel);
  c.throttle = clamp(0.5 + Math.max(fast, 95 - len(s.vel)) * 0.06, 0, 1);
  c.brake = fast < -15 && len(s.vel) > 110;
}
const hands = (): Controls => ({ pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: true });

describe('bomber', () => {
  it('turns smoothly to a new heading without losing height', () => {
    const b = createBomber(v3(0, 5000, 0), 0, 150);
    b.wantHeading = Math.PI / 2;
    let steepest = 0;
    for (let i = 0; i < 120 * 60; i++) { stepBomber(b, v3(1e6, 0, 0), STEP); steepest = Math.max(steepest, Math.abs(b.bank)); }
    expect(b.heading).toBeCloseTo(Math.PI / 2, 1);
    expect(steepest).toBeLessThan(23 * rad);
    expect(b.pos.y).toBeCloseTo(5000, 0);
  });
  it('is solid where it should be, and nowhere else', () => {
    const b = createBomber(v3(0, 5000, 0), 0, 150);
    expect(hitsBomber(b, v3(0, 5000, 10))).toBe(true);
    expect(hitsBomber(b, v3(-15, 5000, 7))).toBe(true);
    expect(hitsBomber(b, v3(-60, 5000, 0))).toBe(false);
    expect(hitsBomber(b, v3(0, 5020, 0))).toBe(false);
    expect(fromBomber(b, v3(-100, 5000, -50))).toEqual({ ahead: 50, right: -100, above: 0 });
  });
});

describe('radar', () => {
  const at = (x: number, y: number, z: number) => ({ pos: v3(x, y, z), vel: v3() });
  const look = (target: ReturnType<typeof at>, y = 4000) => {
    const s = createFlight('air'), r = new Radar();
    s.pos = v3(-60000, y, 0);
    for (let i = 0; i < 120; i++) r.step(s, [target], STEP);
    return r.track;
  };
  it('sees ahead but not behind or beyond range', () => {
    expect(look(at(-60000, 4000, -50000))).not.toBeNull();
    expect(look(at(-60000, 4000, 50000))).toBeNull();
    expect(look(at(-60000, 4000, -95000))).toBeNull();
  });
  it('is blocked by mountains', () => {
    expect(clearLine(v3(7804, 300, 28000), v3(7804, 300, 38000))).toBe(false);
    expect(clearLine(v3(7804, 3000, 28000), v3(7804, 3000, 38000))).toBe(true);
  });
  it('forgets a lost contact after a few seconds', () => {
    const s = createFlight('air'), r = new Radar();
    s.pos = v3(-60000, 4000, 0);
    for (let i = 0; i < 120; i++) r.step(s, [at(-60000, 4000, -30000)], STEP);
    expect(r.track).not.toBeNull();
    for (let i = 0; i < 420; i++) r.step(s, [], STEP);
    expect(r.track).toBeNull();
  });
});

describe('intercept', () => {
  for (const place of ['lofoten', 'gotland', 'baltic', 'lapland'] as const) for (const fighters of [false, true]) for (const seed of place !== 'lofoten' ? [1, 2, 3] : [1, 2, 3, 77, 4096]) it(`can be flown from take-off to escort, seed ${seed}${fighters ? ', with fighters' : ''}${place !== 'lofoten' ? `, ${place}` : ''}`, () => {
    if (place !== 'lofoten') { useRegion(place); onTestFinished(() => useRegion('lofoten')); }
    const s = createFlight('runway'), c = hands(), m = new Intercept(seed, fighters, false, 'pilot', place), phases = new Set<string>(), recall = recaller();
    for (let i = 0; i < 60 * 700 && !s.crashed && m.phase !== 'home' && m.phase !== 'failed'; i++) {
      phases.add(m.phase);
      const b = m.bomber, sn = Math.sin(b.heading), cs = Math.cos(b.heading), f = recall(m.fix(s));
      if (s.onGround) c.pitch = Math.abs(s.vel.z) > 74 ? 0.6 : 0;
      else if (s.pos.y < 400) { c.pitch = s.vel.y < 15 ? 0.2 : 0; c.roll = 0; }
      else {
        c.gear = false;
        const spot = v3(f.pos.x + sn * 60 - cs * 130, f.pos.y + 15, f.pos.z - cs * 60 - sn * 130);
        const lean = m.phase === 'signal' && m.inPosition(s.pos) ? Math.sign(Math.sin(i / 60 * 1.6)) * 0.45 : 0;
        chase(s, c, spot, f.vel, lean);
      }
      step(s, c);
      m.step(s, STEP);
    }
    expect(s.crashed).toBeNull();
    expect(m.phase).toBe('home');
    expect([...phases]).toEqual(['find', 'identify', 'signal', 'turning', 'escort']);
    expect(m.closest).toBeGreaterThan(35);
    expect(Math.hypot(m.bomber.pos.x, m.bomber.pos.z)).toBeGreaterThan(RULES.border);
    if (fighters) {
      expect(m.escorts!.passes).toBeGreaterThan(0);
      expect(m.escorts!.closest).toBeGreaterThan(15);
      expect(m.escorts!.closest).toBeLessThan(40);
    }
    // Then the landing closes the mission.
    Object.assign(s, { onGround: true, vel: v3(), pos: v3(0, 32.6, 0), att: fromHeadingPitch(0, 0) });
    m.step(s, STEP);
    expect(m.phase).toBe('done');
  });
  it('is lost if nobody meets the bomber', () => {
    const s = createFlight('runway'), m = new Intercept(5);
    for (let i = 0; i < 60 * 600; i++) m.step(s, STEP);
    expect(m.phase).toBe('failed');
  });
  it('does not accept a signal from the wrong side', () => {
    const m = new Intercept(6), b = m.bomber, right = v3(Math.cos(b.heading), 0, Math.sin(b.heading));
    expect(m.inPosition(v3(b.pos.x + right.x * 120, b.pos.y, b.pos.z + right.z * 120))).toBe(false);
    expect(m.inPosition(v3(b.pos.x - right.x * 120, b.pos.y, b.pos.z - right.z * 120))).toBe(true);
  });
  it('gives the same mission for the same seed', () => {
    expect(new Intercept(9).bomber).toEqual(new Intercept(9).bomber);
    expect(bomberVelocity(new Intercept(9).bomber)).not.toEqual(bomberVelocity(new Intercept(10).bomber));
  });
});

describe('fighter escorts', () => {
  /** Put the jet on the bomber's left wing and fly it with the given extra lean for a while. */
  const alongside = (seconds: number, lean: (t: number) => number, each: (m: Intercept, s: Flight, t: number) => void = () => {}) => {
    const m = new Intercept(11, true), s = createFlight('air'), c = hands(), b = m.bomber;
    c.gear = false;
    const spot = () => v3(b.pos.x + Math.sin(b.heading) * 20 - Math.cos(b.heading) * 150, b.pos.y + 10, b.pos.z - Math.cos(b.heading) * 20 - Math.sin(b.heading) * 150);
    Object.assign(s, { pos: spot(), vel: bomberVelocity(b), att: fromHeadingPitch(b.heading, 0), gear: false });
    for (let i = 0; i < seconds * 60 && !s.crashed; i++) {
      chase(s, c, spot(), bomberVelocity(b), lean(i / 60));
      step(s, c); m.step(s, STEP); each(m, s, i / 60);
    }
    return { m, s };
  };
  it('keeps one behind and presses close with the other, taking turns, without ever hitting a steady pilot', () => {
    const close = new Set<number>();
    const { m, s } = alongside(120, () => 0, (m, s) => m.escorts!.pair.forEach((f, i) => {
      const r = seenFrom(s, f.pos);
      if (Math.abs(r.right) < PRESS.gap + 6 && Math.abs(r.ahead) < 25) close.add(i);
    }));
    expect(s.crashed).toBeNull();
    expect([...close].sort()).toEqual([0, 1]);
    expect(m.escorts!.passes).toBeGreaterThan(3);
    expect(m.escorts!.closest).toBeGreaterThan(18);
  });
  it('dodges when the pilot swerves hard towards or away from it', () => {
    for (const towards of [1, -1]) for (const roll of [0.3, 0.6, 1]) for (const pitch of [0, 0.4, 1]) for (const wait of [2, 5, 8]) {
      const m = new Intercept(11, true), s = createFlight('air'), c = hands(), b = m.bomber;
      const spot = () => v3(b.pos.x + Math.sin(b.heading) * 20 - Math.cos(b.heading) * 150, b.pos.y + 10, b.pos.z - Math.cos(b.heading) * 20 - Math.sin(b.heading) * 150);
      Object.assign(s, { pos: spot(), vel: bomberVelocity(b), att: fromHeadingPitch(b.heading, 0), gear: false });
      c.gear = false;
      let pressed = 0, side = 1;
      for (let i = 0; i < 60 * 40 && pressed < wait + 6 && !s.crashed; i++) {
        if (m.escorts!.stage === 'press' || pressed >= wait) pressed += STEP;
        if (pressed < wait) {
          chase(s, c, spot(), bomberVelocity(b));
          side = Math.sign(m.escorts!.pair.map(f => seenFrom(s, f.pos)).sort((p, q) => Math.abs(p.ahead) - Math.abs(q.ahead))[0].right);
        } else { c.roll = pressed < wait + 1 ? side * towards * roll : 0; c.pitch = pitch; }
        step(s, c); m.step(s, STEP);
      }
      expect(pressed).toBeGreaterThan(wait);
      expect(s.crashed ?? '').not.toMatch(/fighter/);
    }
  });
  it('leaves room to rock the wings', () => {
    const { m, s } = alongside(60, t => t < 4 ? 0 : Math.sign(Math.sin(t * 1.6)) * 0.45);
    expect(s.crashed).toBeNull();
    expect(['turning', 'escort', 'home']).toContain(m.phase);
  });
  it('stays with the bomber until someone comes near, and goes home with it', () => {
    const m = new Intercept(12, true), s = createFlight('runway');
    const spread = () => Math.max(...m.escorts!.pair.map((f: Fighter) => len(v3(f.pos.x - m.bomber.pos.x, f.pos.y - m.bomber.pos.y, f.pos.z - m.bomber.pos.z))));
    for (let i = 0; i < 60 * 60; i++) m.step(s, STEP);
    expect(m.escorts!.engaged).toBe(false);
    expect(spread()).toBeLessThan(300);
    const after = alongside(150, t => t < 20 ? 0 : t < 40 ? Math.sign(Math.sin(t * 1.6)) * 0.45 : 0).m;
    expect(after.escorts!.engaged).toBe(false);
    const [f] = after.escorts!.pair;
    expect(len(v3(f.pos.x - after.bomber.pos.x, f.pos.y - after.bomber.pos.y, f.pos.z - after.bomber.pos.z))).toBeLessThan(300);
  });
  it('pulls up over a mountain even when its goal is behind and below the summit', () => {
    for (const speed of [120, 220]) {
      const f: Fighter = { pos: v3(7804, 700, 24000), vel: v3(0, 0, speed), bank: 0 };
      let low = Infinity;
      for (let i = 0; i < 60 * 60; i++) {
        stepFighter(f, v3(7804, 300, Math.min(42000, 24500 + i * speed / 60)), v3(0, 0, speed), [], STEP);
        low = Math.min(low, f.pos.y - groundHeight(f.pos.x, f.pos.z));
      }
      expect(low).toBeGreaterThan(0);
    }
  });
  it('stays within sane speeds when led on a twisting chase', () => {
    let slow = Infinity, fast = 0;
    alongside(90, t => Math.sin(t * 0.7) * 0.9, m => m.escorts!.pair.forEach(f => {
      slow = Math.min(slow, len(f.vel)); fast = Math.max(fast, len(f.vel));
      expect(Number.isFinite(f.pos.x + f.bank)).toBe(true);
    }));
    expect(slow).toBeGreaterThan(84); expect(fast).toBeLessThan(421);
  });
});
