import { beforeAll, describe, expect, it } from 'vitest';
import { STEP, axes } from '../src/sim/flight';
import { clamp, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { atBars, inPlace, linedUp, next, nextOut, placeOf } from '../src/sim/parking';
import { SHELTER, SHELTERS } from '../src/sim/shelter';
import { BAD, GOOD, type Line, type Side, friends } from './friends';
import { useRegion } from './heights';

/** Both begin in their shelters. Nobody flies by himself: the tests hold the stick. */
function start(kind: 'duel' | 'geese', line: Line = GOOD) {
  const w = friends(kind, 1, 'pilot', line);
  for (const q of w.sides) { q.idle = true; q.run.depart(q.s); q.run.waits = true; Object.assign(q.c, { throttle: 0, burner: false }); }
  const go = (seconds: number, each: (q: Side, i: number) => void = () => {}, until = () => false) => { let t = 0; for (; t < seconds && !until(); t += STEP) w.tick(each); return t; };
  return { ...w, go, near: () => apart(w.sides.map(q => q.s.pos)) };
}
const apart = (p: { x: number; z: number }[]) => Math.min(...p.flatMap((a, i) => p.slice(i + 1).map(b => Math.hypot(a.x - b.x, a.z - b.z))));
/** Follows the line of text, and keeps the distance when the text says so. `far`: how far up the runway to stop. */
function drive({ s, run, c }: Side, far = 1110) {
  const back = s.flown, { at, what } = back ? next(s) : nextOut(s), { fwd } = axes(s.att), dx = at.x - s.pos.x, dz = at.z - s.pos.z, off = Math.atan2(dx, -dz) - Math.atan2(fwd.x, -fwd.z), a = Math.atan2(Math.sin(off), Math.cos(off)), v = len(s.vel), d = Math.hypot(dx, dz);
  const stop = (s.door ?? 1) < 1 && s.pos.x > 225 || run.behind(s) || !back && linedUp(s) && s.pos.z < far || inPlace(s), in_ = what === placeOf(s).name && s.pos.x > 205;
  const want = stop ? 0 : in_ ? 240 - s.pos.x < 2 ? 0 : Math.min(6, 2 + (240 - s.pos.x) / 10) : Math.abs(a) > 0.3 || d < 110 || atBars(s) ? 6 : 13;
  c.yaw = clamp(c.yaw + clamp((Math.abs(a) < 0.03 ? 0 : Math.sign(a)) - c.yaw, -6 * STEP, 6 * STEP), -1, 1);
  c.throttle = v < want - 0.5 ? 0.25 : 0; c.brake = v > want + 0.5 || want === 0;
}
beforeAll(() => useRegion('lofoten'));

describe('two players start in their shelters', () => {
  it.each([['duel', GOOD], ['duel', BAD], ['geese', GOOD]] as const)('and take off together: %s', (kind, line) => {
    const w = start(kind, line), [a, b] = w.sides; let near = Infinity;
    expect([a.s.pos.z, b.s.pos.z]).toEqual([SHELTER.z, SHELTERS[1]]);
    expect([a.link.partner.pos.z, b.link.partner.pos.z]).toEqual([SHELTERS[1], SHELTER.z]);
    // Two lets Lead go first.
    w.go(240, (q, i) => { if (i === 0 || a.s.pos.x < 180 && a.s.pos.z > 1050) drive(q); near = Math.min(near, w.near()); expect(q.run.holding && q.m.time > 0).toBe(false); }, () => !a.run.holding && !b.run.holding);
    for (const q of w.sides) { expect(q.s.crashed).toBeNull(); expect(q.run.holding).toBe(false); expect(linedUp(q.s)).toBe(true); }
    expect(near).toBeGreaterThan(11); expect(b.s.pos.x).toBeLessThan(-9); expect(Math.abs(a.s.pos.x)).toBeLessThan(4);
    expect(Math.abs(a.m.time - b.m.time)).toBeLessThan(0.5);
    for (const [q, o] of [[a, b], [b, a]]) expect(Math.hypot(q.link.partner.pos.x - o.s.pos.x, q.link.partner.pos.z - o.s.pos.z)).toBeLessThan(2);
    if (kind === 'geese') { const [, three] = a.run.wings, seen = b.run.wings[1]; expect(three.taxi).toBeNull(); expect(three.pos.x).toBeGreaterThan(9); expect(Math.hypot(three.pos.x - seen.pos.x, three.pos.z - seen.pos.z)).toBeLessThan(2); }
  }, 60000);
  it('see each other\'s doors, and are told what to wait for', () => {
    const w = start('duel'), [a, b] = w.sides;
    w.go(9); expect(a.link.partner.door).toBe(1); expect(b.link.partner.door).toBe(1);
    w.go(200, (q, i) => { if (!i) drive(q, 1130); }, () => linedUp(a.s) && len(a.s.vel) === 0);
    expect(a.run.joining).toMatch(/^Roll forward/); expect(b.run.joining).toBe('');
    w.go(20, (q, i) => { if (!i) drive(q); }); expect(a.run.joining).toMatch(/^Wait here for Two/);
    // Your friend may take as long as they like.
    w.go(90); expect([a.run.holding, b.run.holding, a.m.time, b.m.time]).toEqual([true, true, 0, 0]);
    // Whoever takes off begins it for both.
    a.c.brake = false; a.c.throttle = 1; w.go(20, () => {}, () => !a.run.holding); w.go(0.5);
    expect([a.run.holding, b.run.holding]).toEqual([false, false]);
  }, 60000);
  it('also when Two goes first, or skips the way', () => {
    const w = start('geese'), [a, b] = w.sides;
    w.go(150, (q, i) => { if (i) drive(q); }, () => linedUp(b.s) && len(b.s.vel) === 0);
    expect(b.run.joining).toMatch(/^Wait here for Lead and Three/); expect(a.run.wings[1].pos.z).toBe(SHELTERS[0]);
    w.go(1); expect([a.run.holding, b.run.holding]).toEqual([true, true]);
    const q = start('duel'), [c, d] = q.sides; d.run.hurry(d.s); q.go(2); expect(d.s.pos.x).toBeCloseTo(-15, 0); expect(c.link.partner.pos.x).toBeCloseTo(-15, 0); expect(c.run.holding).toBe(true);
    c.run.hurry(c.s); q.go(1); expect([c.run.holding, d.run.holding]).toEqual([false, false]); expect(q.near()).toBeGreaterThan(12);
  }, 60000);
  it('go on without a jet lost on the way, and without a friend who leaves', () => {
    const w = start('duel'), [a, b] = w.sides; w.go(2);
    b.s.crashed = 'You drove into a building'; w.go(1);
    expect([b.out, a.link.partner.down, a.run.holding, b.run.holding]).toEqual([true, true, true, true]);
    w.go(200, (q, i) => { if (!i) drive(q); }, () => !a.run.holding); w.go(1);
    expect([a.run.holding, b.run.holding, a.m.phase]).toEqual([false, false, 'defend']);
    const v = start('duel'), [c] = v.sides; v.go(2); c.link.close(); c.run.link = null; v.sides[1].done = true;
    v.go(200, q => drive(q), () => !c.run.holding); expect(c.run.holding).toBe(false); expect(c.s.crashed).toBeNull();
  }, 60000);
  it('drive back into their own shelters after the landing', () => {
    const w = start('duel'), [a, b] = w.sides; for (const q of w.sides) q.run.hurry(q.s); w.go(1);
    for (const f of a.m.fighters) f.gone = 'left'; for (const f of b.m.fighters) f.gone = 'left';
    w.sides.forEach((q, i) => { q.m.ally.gone = 'left'; q.m.phase = 'home'; Object.assign(q.s, { flown: true, pos: v3(0, q.s.pos.y, 700 - i * 400), att: fromHeadingPitch(0, 0), vel: v3(0, 0, -15) }); });
    w.go(300, q => drive(q), () => inPlace(a.s) && inPlace(b.s));
    for (const [q, name] of [[a, 'shelter 3'], [b, 'shelter 2']] as const) { expect(q.s.crashed).toBeNull(); expect(placeOf(q.s).name).toBe(name); expect(inPlace(q.s)).toBe(true); expect(q.run.ending).toMatch(name); expect(q.m.phase).toBe('home'); }
  }, 60000);
});
