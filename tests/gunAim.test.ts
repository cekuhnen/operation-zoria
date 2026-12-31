import { describe, expect, it } from 'vitest';
import { type Bandit, flyTowards } from '../src/sim/bandit';
import { Airframe } from '../src/sim/airframe';
import { type Controls, STEP, axes, createFlight, step } from '../src/sim/flight';
import { AIM, GunAim } from '../src/sim/gunAim';
import { LEVELS, type Level } from '../src/sim/levels';
import { type Vec3, clamp, cross, dot, fromHeadingPitch, len, norm, v3 } from '../src/sim/math';
import { type Throw, nudge } from '../src/sim/toss';
import { type Target, Weapons, leadDirection } from '../src/sim/weapons';

const DEG = Math.PI / 180, sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
type What = 'mig' | 'drone' | 'bomber';
const WHAT = { mig: { speed: 210, g: 4, reach: 6 }, drone: { speed: 55, g: 1.02, reach: 3.5 }, bomber: { speed: 190, g: 1.05, reach: 12 } };

/** A person on the arrow keys: each key is down or up, and what the eyes see reaches the fingers a quarter of a second late. */
function chase(what: What, level: Level, help: boolean, side: number, o: { range?: number; seconds?: number; is?: 'ship'; hands?: boolean; height?: number; off?: number } = {}) {
  const k = WHAT[what], s = createFlight('air'), w = new Weapons(undefined, help ? LEVELS[level] : { assist: LEVELS[level].assist, bend: LEVELS[level].bend }), aim = new GunAim(), y = o.height ?? 4000;
  Object.assign(s, { pos: v3(0, y, 0), vel: v3(0, 0, -(k.speed + 25)), att: fromHeadingPitch(0, 0.03) });
  const b: Bandit = { id: 0, pos: v3(Math.sin((o.off ?? 0) * DEG) * (o.range ?? 900), y + 20, -Math.cos((o.off ?? 0) * DEG) * (o.range ?? 900)), vel: v3(0, 0, -k.speed), up: v3(0, 1, 0), roll: 0, g: 1, throttle: 0.8, brake: false, frame: new Airframe([]), reach: k.reach, gone: '' };
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0.7, burner: false, brake: false, gear: false }, seen: [number, number][] = [];
  let hits = 0, near = Infinity, wild = 0, on = 0, n = 0;
  for (let i = 0; i < (o.seconds ?? 8) / STEP; i++) {
    const t: Target = { pos: { ...b.pos }, vel: { ...b.vel }, reach: k.reach, is: o.is }, { right, up, fwd } = axes(s.att), lead = leadDirection(s, w.led(t)), range = len(sub(b.pos, s.pos));
    // Up to the fight both turn; the target holds its G to one side.
    const f = norm(b.vel), out = norm(cross(f, v3(0, 1, 0))), a = Math.min(0.6, (k.g - 1) * 0.4);
    const z = dot(lead, fwd), x = dot(lead, right), h = dot(lead, up);
    seen.push([Math.abs(z) > 0 ? (Math.hypot(x, h) > 1.5 * DEG ? Math.atan2(x, Math.max(h, 0.02)) : Math.asin(clamp(-right.y, -1, 1)) * -0.7 + x * 6) : 0, h]);
    const [bank, high] = seen[Math.max(0, seen.length - 15)], keys = o.hands === false ? { r: 0, p: 0 } : { r: Math.abs(bank) > 0.15 ? Math.sign(bank) : 0, p: high > 0.008 ? 1 : high < -0.02 ? -1 : 0 };
    const ramp = (now: number, key: number) => { const rate = (key === 0 || key * now < 0 ? 6 : 2.8) * STEP; return now + clamp(key - now, -rate, rate); };
    c.roll = ramp(c.roll, keys.r); c.pitch = ramp(c.pitch, keys.p); c.throttle = clamp(0.6 + (k.speed + (range > 500 ? 40 : 0) - len(s.vel)) * 0.03, 0, 1);
    w.trigger = help || o.is ? range < 1500 : w.onTarget(s, t);
    const flown = aim.steer(s, c, w.trigger, w, t, 0, STEP); if (flown !== c) n++;
    step(s, flown);
    flyTowards(b, norm(v3(f.x + out.x * side * a, f.y, f.z + out.z * side * a)), k.g, STEP);
    hits += w.step(s, [t], 0, STEP).length;
    if (w.onTarget(s, t)) on++;
    near = Math.min(near, len(sub(b.pos, s.pos))); wild = Math.max(wild, Math.abs(s.g));
  }
  return { hits, used: w.used.rounds, near, wild, on: on * STEP, n, s, c };
}

describe('gun aim', () => {
  it('lets a person on the keyboard hit what was hard to hold on the mark', () => {
    for (const level of ['cadet', 'pilot', 'veteran'] as const) for (const what of ['mig', 'drone', 'bomber'] as const) {
      const sum = (help: boolean) => { const r = [-1, 1].flatMap(d => [500, 700, 900].map(range => chase(what, level, help, d, { range, off: d * 4 }))); return { hits: r.reduce((a, x) => a + x.hits, 0) / r.length, used: r.reduce((a, x) => a + x.used, 0) / r.length, on: r.reduce((a, x) => a + x.on, 0) / r.length, g: Math.max(...r.map(x => x.wild)), near: Math.min(...r.map(x => x.near)) }; };
      const a = sum(false), b = sum(true), say = (r: typeof a) => `${r.hits.toFixed(1)} hits of ${r.used.toFixed(0)}, ${r.on.toFixed(1)} s on, ${r.g.toFixed(1)} G, ${r.near.toFixed(0)} m`;
      console.log(`${level} ${what}: before ${say(a)} | now ${say(b)}`);
      expect(b.g).toBeLessThan(9.6);
      if (level !== 'veteran') { expect(b.hits).toBeGreaterThan(20); expect(b.hits).toBeGreaterThan(a.hits * 5); }
    }
  });
  it('does nothing unless you hold the trigger near an aircraft', () => {
    const c: Controls = { pitch: 0.2, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
    const ask = (o: { t?: Partial<Target> | null; trigger?: boolean; off?: number; range?: number; height?: number; dive?: boolean } = {}) => {
      const s = createFlight('air'), w = new Weapons(undefined, LEVELS.pilot), a = (o.off ?? 3) * DEG, d = o.range ?? 800, y = o.height ?? 4000;
      Object.assign(s, { pos: v3(0, y, 0), vel: v3(0, o.dive ? -150 : 0, -200), att: fromHeadingPitch(0, 0) });
      const t = o.t === null ? null : { pos: v3(Math.sin(a) * d, y, -Math.cos(a) * d), vel: v3(0, 0, -200), ...o.t };
      return { helped: new GunAim().steer(s, c, o.trigger ?? true, w, t, 0, STEP) !== c, w };
    };
    expect(ask().helped).toBe(true); expect(ask().w.holding).toBe(true);
    for (const o of [{ trigger: false }, { t: null }, { t: { is: 'ground' } }, { t: { is: 'ship' } }, { off: 25 }, { range: AIM.from + 200 }, { range: AIM.near - 20 }, { height: 300, dive: true }] as const) {
      const r = ask(o); expect(r.helped, JSON.stringify(o)).toBe(false); expect(r.w.holding).toBe(false);
    }
  });
  it('never flies you into the target, and lets the cannon wait only for a moment', () => {
    for (const side of [-1, 1]) expect(chase('drone', 'cadet', true, side, { hands: false, seconds: 12 }).near).toBeGreaterThan(40);
    const s = createFlight('air'), w = new Weapons(undefined, LEVELS.pilot), aim = new GunAim(), c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
    Object.assign(s, { pos: v3(0, 4000, 0), vel: v3(0, 0, -200), att: fromHeadingPitch(0, 0) });
    // The nose is stuck off the mark: after a while your finger decides.
    const t = { pos: v3(Math.sin(6 * DEG) * 800, 4000, -800), vel: v3(0, 0, -200) }; let held = 0;
    for (let i = 0; i < 180; i++) { aim.steer(s, c, true, w, t, 0, STEP); if (w.holding) held += STEP; }
    expect(held).toBeGreaterThan(1); expect(held).toBeLessThan(AIM.patience + 0.1);
  });
  it('leaves all the aiming to you once aim assist is switched off, also in the middle of a burst', () => {
    const s = createFlight('air'), w = new Weapons(undefined, LEVELS.cadet), aim = new GunAim(), c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
    Object.assign(s, { pos: v3(0, 4000, 0), vel: v3(0, 0, -200), att: fromHeadingPitch(0, 0) });
    // Half a degree off the mark, inside the help of a cadet, and too far off to hit without it.
    const t: Target = { pos: v3(Math.sin(0.5 * DEG) * 1000, 4000, -1000), vel: v3(0, 0, -200), reach: 3.5 }, side = () => { const b = w.bullets.at(-1)!; return Math.atan2(b.vel.x, -b.vel.z); };
    const shoot = () => { w.bullets.length = 0; w.trigger = true; for (let i = 0; i < 6; i++) w.step(s, [t], 0, STEP); return side(); };
    expect(aim.steer(s, c, true, w, t, 0, STEP)).not.toBe(c); expect(w.steered).toBe(true); w.holding = false;
    expect(w.onTarget(s, t)).toBe(true); const bent = shoot();
    w.unaided = true;
    expect(aim.steer(s, c, true, w, t, 0, STEP)).toBe(c); expect(w.steered).toBe(false); expect(w.holding).toBe(false); expect(aim.hand).toBe(0);
    expect(w.onTarget(s, t)).toBe(false); const straight = shoot();
    expect(bent).toBeGreaterThan(0.22 * DEG); expect(Math.abs(straight)).toBeLessThan(0.2 * DEG);
    expect(nudge({ beside: 10, range: 1000 } as Throw, w.help)).toBe(0);
    w.unaided = false;
    expect(aim.steer(s, c, true, w, t, 0, STEP)).not.toBe(c); expect(nudge({ beside: 10, range: 1000 } as Throw, w.help)).toBeGreaterThan(0);
  });
});
