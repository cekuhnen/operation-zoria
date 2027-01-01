import { describe, expect, it } from 'vitest';
import { gripenHung } from '../src/sim/burden';
import { STEP, createFlight, step } from '../src/sim/flight';
import { hung, loadout } from '../src/sim/loadout';
import { type Vec3, len, v3 } from '../src/sim/math';
import { Sortie, placeOf } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import type { Hunt } from '../src/sim/wingman';
import { useRegion } from './heights';

const off = (a: Vec3, b: Vec3) => len(v3(a.x - b.x, a.y - b.y, a.z - b.z));
/** Over the column with Two on your wing, both at `v` m/s, and the first vehicle `ahead` metres in front of you. Nobody hurts Two. */
function wing(v: number, ahead: number) {
  const task = { kind: 'column' as const, seed: 1, level: 'pilot' as const, wing: true };
  useRegion(placeOf(task));
  const run = new Sortie(task, loadout(4)), m = run.mission as unknown as { hunt: Hunt; alive(): ({ pos: Vec3 } | null)[] }, s = createFlight('air'), two = run.wing!, at = m.alive()[0]!.pos;
  Object.assign(s, { flown: true, onGround: false, pos: v3(at.x, groundHeight(at.x, at.z) + 1400, at.z + ahead), vel: v3(0, 0, -v) });
  two.pos = v3(s.pos.x - 62, s.pos.y + 5, s.pos.z + 12); two.vel = { ...s.vel }; two.hit = () => {}; two.damage.harm = () => false;
  const seen = { gain: 0, loss: 0, /** Between the speed shown and the way really flown, in m/s. */ wrong: 0 };
  const fly = (seconds: number, done = () => false) => {
    for (let i = 0; i < seconds * 60 && !done(); i++) {
      const was = { ...two.pos }, before = len(two.vel);
      s.pos.z -= v * STEP; s.vel = v3(0, 0, -v); run.step(s, STEP);
      const now = len(two.vel), change = (now - before) / STEP;
      seen.gain = Math.max(seen.gain, change); seen.loss = Math.max(seen.loss, -change); seen.wrong = Math.max(seen.wrong, Math.abs(off(two.pos, was) / STEP - now));
    }
  };
  return { run, s, two, seen, fly, order: () => two.tell('target', { hunt: m.hunt, mark: 0, look: null }) };
}
/** Your own jet with the same load, from `v` m/s with full throttle and afterburner: metres a second gained in `seconds`. */
function yours(v: number, seconds: number) {
  const s = createFlight('air'); s.pos = v3(0, 3000, 0); s.vel = v3(0, 0, -v); s.power = 1;
  for (let i = 0; i < seconds * 60; i++) { s.load = gripenHung(hung({ ag: 4 }), s.fuel); s.vel.y = 0; step(s, { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: true, brake: false, gear: false }); }
  return len(s.vel) - v;
}

describe('the speed of a wingman', () => {
  it('grows no faster than yours after an order to attack', () => {
    for (const v of [150, 200, 225]) {
      const { two, seen, fly, order } = wing(v, 12000);
      fly(5); order(); expect(two.order).toBe('target');
      fly(4); expect(len(two.vel) - v, `${v} m/s`).toBeLessThan(yours(v, 4) * 1.15); expect(len(two.vel)).toBeGreaterThan(v + 8);
      fly(25); expect(seen.gain).toBeLessThan(12);
    }
  });
  it('is not lost faster than air brakes, a hard turn and a climb allow, and the displays show what it really flies', () => {
    for (const ahead of [9000, -4000]) {
      const { two, seen, fly, order } = wing(225, ahead);
      fly(5); order(); fly(150);
      expect(two.order).toBe('join');
      expect(seen.gain).toBeLessThan(15); expect(seen.loss).toBeLessThan(25); expect(seen.wrong).toBeLessThan(0.01);
    }
  });
  it('brings it back to your wing from 5 km behind without flying past you, and then the afterburner is out', () => {
    const { s, two, fly } = wing(225, 30000);
    two.pos.z += 5000;
    let lit = false, past = Infinity;
    fly(110, () => { lit ||= two.thrusts; past = Math.min(past, two.pos.z - s.pos.z); return false; });
    expect(lit).toBe(true); expect(two.thrusts).toBe(false); expect(past).toBeGreaterThan(5); expect(off(two.pos, s.pos)).toBeLessThan(70);
  });
  it('is worth less with a hit engine, and the wing carries less when slow', () => {
    const gained = (worn: number) => { const { two, fly, order } = wing(150, 12000); if (worn) { const d = two.damage, state = d.state.bind(d); d.state = p => p === 'engine' ? 1 : state(p); } fly(2); order(); fly(8); expect(worn && two.thrusts).toBeFalsy(); return len(two.vel) - 150; };
    expect(gained(1)).toBeLessThan(gained(0) * 0.5);
    const { two } = wing(225, 12000), at = (v: number) => two.engine.lift({ pos: v3(0, 1500, 0), vel: v3(0, 0, -v) });
    expect(at(100)).toBeLessThan(40); expect(at(220)).toBeGreaterThan(88);
  });
});
