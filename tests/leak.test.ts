import { describe, expect, it } from 'vitest';
import { LEAK } from '../src/sim/armed';
import { Duel } from '../src/sim/duel';
import { STEP, createFlight } from '../src/sim/flight';
import { type Vec3, dot, len, v3 } from '../src/sim/math';
import { sub } from '../src/sim/border';

/** The stream behind a holed left wing after two seconds at 250 m/s, turning at so many radians a second. */
function stream(turn: number) {
  const m = new Duel(1), s = createFlight('runway');
  m.damage.harm('left', 0.5); s.onGround = false; s.flown = true;
  let heading = 0; s.pos = v3(0, 4000, 0);
  for (let t = 0; t < 2; t += STEP) {
    heading += turn * STEP;
    s.pos = v3(s.pos.x + Math.sin(heading) * 250 * STEP, 4000, s.pos.z - Math.cos(heading) * 250 * STEP);
    s.att = { x: 0, y: Math.sin(-heading / 2), z: 0, w: Math.cos(heading / 2) };
    m.step(s, STEP);
  }
  return { line: m.mist().find(l => len(sub(l.at(-1)!, s.pos)) < 15)!, fwd: v3(Math.sin(heading), 0, -Math.cos(heading)) };
}
/** Metres that the stream lies off the line straight behind the wing, so far back. Plus: toward the inside of the turn. */
function off({ line, fwd }: { line: Vec3[]; fwd: Vec3 }, back: number) {
  const root = line.at(-1)!, p = [...line].reverse().find(q => -dot(sub(q, root), fwd) > back)!, d = sub(p, root);
  return d.x * -fwd.z + d.z * fwd.x;
}
describe('leaking fuel', () => {
  it('streams straight back in level flight', () => {
    const s = stream(0);
    expect(Math.abs(off(s, 20))).toBeLessThan(0.1); expect(Math.abs(off(s, 150))).toBeLessThan(0.1);
  });
  it('bends plainly close behind the wing in a hard turn, and settles further back', () => {
    const s = stream(0.35), at = [10, 20, 40, 80, 150].map(b => off(s, b));
    expect(at[1]).toBeGreaterThan(6);
    for (let i = 1; i < 4; i++) expect(at[i]).toBeGreaterThan(at[i - 1]);
    // Far back it follows the true path again.
    expect(at[4]).toBeLessThan(1.7 * 160 ** 2 / 2 / (250 / 0.35));
  });
  it('bends the other way in the other turn', () => { expect(off(stream(-0.35), 20)).toBeLessThan(-6); });
  it('is gone after a moment', () => { expect(stream(0).line.length).toBeLessThanOrEqual(LEAK.life / STEP + 70); });
});
