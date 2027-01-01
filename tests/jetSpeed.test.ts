import { describe, expect, it } from 'vitest';
import { Engine, PLANTS, type Plant } from '../src/sim/engine';
import { type Fighter, stepFighter } from '../src/sim/fighter';
import { STEP, createFlight } from '../src/sim/flight';
import { type Kind, loadout } from '../src/sim/loadout';
import { type Vec3, len, v3 } from '../src/sim/math';
import { PAIR } from '../src/sim/pair';
import { Sortie, placeOf } from '../src/sim/sortie';
import { useRegion } from './heights';

type Jet = { pos: Vec3; vel: Vec3; body?: unknown; gone?: unknown; flying?: boolean };
type Any = { cover?: { meet: Vec3; jets: Jet[] }; pair?: { meet: Vec3; jets: Jet[] }; strikers?: { jets: Jet[] }; bombers?: Jet[]; rooks?: Jet[]; damage?: { repair(): void } };
/** You wait where the allies meet you. Returns the most speed anybody in `who` gains and loses in a second, and how many were watched. A dogfight has its own rules of flight. */
function watch(kind: Kind, who: (m: Any) => Jet[], seconds: number, seed = 1) {
  const task = { kind, seed, level: 'pilot' as const, wing: true }; useRegion(placeOf(task));
  const run = new Sortie(task, loadout(4)), m = run.mission as unknown as Any, s = createFlight('air'), at = m.cover?.meet ?? m.pair?.meet ?? v3(0, 0, -9000), was = new Map<Jet, number>(), met = new Set<Jet>();
  s.flown = true;
  let gain = 0, loss = 0;
  for (let i = 0; i < seconds * 60; i++) {
    s.pos = v3(at.x + 1000, 6000, at.z); s.vel = v3(0, 0, 200); m.damage?.repair(); run.step(s, STEP);
    for (const j of who(m)) {
      if (j.body || j.gone || j.flying === false) { was.delete(j); continue; }
      const now = len(j.vel), before = was.get(j); was.set(j, now); met.add(j);
      if (before !== undefined) { gain = Math.max(gain, (now - before) / STEP); loss = Math.max(loss, (before - now) / STEP); }
    }
  }
  return { gain, loss, met: met.size };
}
/** Level at `height` with full power from 200 m/s: the speed after `seconds`. */
function reaches(plant: Plant, height: number, seconds: number, ...states: number[]) {
  useRegion('gotland');
  const f: Fighter = { pos: v3(0, height, 0), vel: v3(0, 0, -200), bank: 0 }, e = new Engine(plant).set({ mass: 1, drag: 0 }, ...states);
  for (let i = 0; i < seconds * 60; i++) { f.pos.x = f.pos.z = 0; stepFighter(f, f.pos, v3(0, 0, -500), [], STEP, 60, 500, 0, 0, undefined, e); }
  return len(f.vel);
}

describe('the speed of the other jets', () => {
  it.each([
    ['F-35s with you', 'geese', (m: Any) => m.cover!.jets, 460], ['F-35s against radars', 'corridor', (m: Any) => m.pair!.jets, 480], ['F-16s', 'glide', (m: Any) => m.cover!.jets, 420],
    ['Su-34s', 'glide', (m: Any) => m.bombers!, 440], ['MiG-29s', 'airfield', (m: Any) => m.pair!.jets, 400], ['Gripens from another field', 'four', (m: Any) => m.pair!.jets, 460], ['Su-25s', 'rooks', (m: Any) => m.rooks!, 400],
  ] as const)('changes only as engine, drag and height allow: %s', (_, kind, who, seconds) => {
    const r = watch(kind, who, seconds);
    expect(r.met).toBeGreaterThan(0); expect(r.gain).toBeLessThan(16); expect(r.loss).toBeLessThan(28);
  }, 60000);
  it('ends about where each type is known to end, and much sooner without the afterburner', () => {
    for (const k of ['f35', 'f16', 'mig29'] as const) {
      const whole = reaches(PLANTS[k], 1000, 60), hit = reaches(PLANTS[k], 1000, 60, 1, 1);
      expect(whole, k).toBeGreaterThan(300); expect(whole, k).toBeLessThan(400); expect(hit, k).toBeLessThan(300); expect(hit, k).toBeLessThan(whole - 40);
    }
    // No afterburner, and 975 km/h in the book.
    expect(reaches(PLANTS.su25, 200, 120)).toBeGreaterThan(245); expect(reaches(PLANTS.su25, 200, 120)).toBeLessThan(285);
    expect(reaches(PLANTS.su34, 9000, 60)).toBeGreaterThan(270); expect(reaches(PLANTS.su34, 9000, 60)).toBeLessThan(400);
  });
});

it('friendly jets turn near the enemy so that they stay fast', () => {
  for (const kind of ['f35', 'f16', 'mig29', 'gripen'] as const) {
    // Half a turn, high up and with the afterburner.
    const engine = new Engine(PLANTS[kind]).set({ mass: 1, drag: 0 }, 0), at = { pos: v3(0, 6500, 0), vel: v3(0, 0, -260) };
    engine.power = 1;
    for (let t = 0, turned = 0; turned < Math.PI; t += STEP) { const v = len(at.vel); turned += PAIR.firm.pull / v * STEP; at.vel = v3(0, 0, -v - engine.along(at, 60, 40, Math.hypot(PAIR.firm.pull, 9.81), STEP) * STEP); }
    expect(len(at.vel), kind).toBeGreaterThan(200);
  }
});
