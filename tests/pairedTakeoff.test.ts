import { describe, expect, it } from 'vitest';
import { type Controls, type Flight, STEP, createFlight, step } from '../src/sim/flight';
import { HOME, KINDS, type Kind, standardLoad } from '../src/sim/loadout';
import { type Vec3, len, v3 } from '../src/sim/math';
import { planOf } from '../src/sim/plan';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const off = (a: Vec3, b: Vec3) => len(v3(a.x - b.x, a.y - b.y, a.z - b.z)), above = (p: Vec3) => p.y - Math.max(0, groundHeight(p.x, p.z));
const ready = (kind: Kind) => {
  useRegion(HOME[kind]);
  const run = new Sortie({ kind, seed: 1, level: 'pilot', wing: true }, standardLoad(kind)), s = createFlight('runway');
  s.fuel = run.fuel; run.lineUp(s);
  return { run, s };
};
/** Full power down the runway until you are this high above it. */
function lift(run: Sortie, s: Flight, height: number, each = () => {}) {
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: true, brake: false, gear: true }, floor = s.pos.y;
  for (let i = 0; i < 90 * 60 && s.pos.y < floor + height && !s.crashed; i++) { c.pitch = len(s.vel) > 80 && s.vel.y < 25 ? 0.3 : 0; if (s.pos.y > floor + 40) c.gear = false; step(s, c); run.step(s, STEP); each(); }
}
/** From there on low over the ground at 200 m/s, first through a turn at 3 G. */
function low(run: Sortie, s: Flight, seconds: number, turn: number, height: number, each: () => void) {
  let h = Math.atan2(s.vel.x, -s.vel.z), left = Math.abs(turn);
  for (let i = 0; i < seconds * 60; i++) {
    const d = Math.min(left, 0.147 * STEP); left -= d; h += Math.sign(turn) * d;
    const x = s.pos.x + Math.sin(h) * 200 * STEP, z = s.pos.z - Math.cos(h) * 200 * STEP, want = Math.max(0, groundHeight(x, z)) + height, y = s.pos.y + Math.max(-40 * STEP, Math.min(60 * STEP, want - s.pos.y));
    s.vel = v3(Math.sin(h) * 200, (y - s.pos.y) / STEP, -Math.cos(h) * 200); s.pos = v3(x, y, z);
    run.step(s, STEP); each();
  }
}

describe('taking off together', () => {
  it.each(KINDS)('stands beside you, rolls with you and comes up with you: %s', kind => {
    const { run, s } = ready(kind), wings = run.wings; let near = Infinity, early = false;
    expect(wings.length).toBeGreaterThan(0);
    for (const w of wings) { expect(w.grounded).toBe(true); expect(off(w.pos, s.pos)).toBeLessThan(20); }
    expect(planOf(run, s).parties[0].does).toBe('Takes off with you');
    lift(run, s, 500, () => { for (const w of wings) { near = Math.min(near, off(w.pos, s.pos)); early ||= s.onGround && !w.grounded; } });
    expect(s.crashed).toBeNull(); expect(early).toBe(false); expect(near).toBeGreaterThan(14);
    for (const w of wings) { expect(w.grounded).toBe(false); expect(w.gear).toBe(0); expect(off(w.pos, s.pos)).toBeLessThan(200); }
  }, 60000);
  it('nobody stands there when you fly alone', () => { useRegion('border'); const run = new Sortie({ kind: 'train', seed: 1, level: 'pilot' }, standardLoad('train')); run.lineUp(createFlight('runway')); expect(run.wings).toHaveLength(0); });
  it.each([['corridor', 1.5], ['train', -1.5], ['radars', 3], ['four', -3], ['low', 0]] as [Kind, number][])('stays with you when you turn away low: %s, %d radians', (kind, turn) => {
    const { run, s } = ready(kind), w = run.wing!; let near = Infinity, least = Infinity, far = 0, t = 0, wheels = 0;
    lift(run, s, 90);
    low(run, s, 70, turn, 90, () => { t += STEP; near = Math.min(near, off(w.pos, s.pos)); least = Math.min(least, above(w.pos)); if (t > 5) wheels = Math.max(wheels, w.gear); if (t > 40) far = Math.max(far, off(w.pos, s.pos)); });
    expect(least).toBeGreaterThan(25); expect(near).toBeGreaterThan(14); expect(far).toBeLessThan(400); expect(wheels).toBe(0);
  });
});
