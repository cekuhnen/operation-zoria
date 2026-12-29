import { expect, it } from 'vitest';
import { Gripen } from '../src/render/gripen';
import { glowing, opening } from '../src/render/nozzle';

/** Inner radius of the rear edge after two seconds at this power. */
const settled = (power: number | null, burning = false) => {
  const jet = new Gripen(); jet.update(0, false, 0, 0);
  for (let t = 0; t < 4; t += 0.05) jet.update(0, burning, t, power);
  const p = jet.nozzle.mesh.geometry.getAttribute('position'); let r = Infinity;
  for (let i = 0; i < p.count; i++) if (p.getZ(i) > 6.57) r = Math.min(r, Math.hypot(p.getX(i), p.getY(i) + 0.34));
  return r;
};

it('closes the nozzle as the throttle goes forward and opens it for the afterburner', () => {
  const idle = settled(0), half = settled(0.5), full = settled(1), burner = settled(1, true);
  expect(idle).toBeGreaterThan(half + 0.04); expect(half).toBeGreaterThan(full + 0.04);
  expect(burner).toBeGreaterThan(full + 0.08);
  // The flame, 0.44 m in radius, has to fit through it.
  expect(burner).toBeGreaterThan(0.44);
  expect(opening(null, false)).toBe(1);
});

it('glows as long as the engine runs, brighter with more power', () => {
  expect(glowing(null, false)).toBe(0);
  expect(glowing(0, false)).toBeGreaterThan(0.2);
  expect(glowing(1, false)).toBeGreaterThan(glowing(0, false)); expect(glowing(1, true)).toBeGreaterThan(glowing(1, false));
  const jet = new Gripen(); jet.update(1, false, 0); expect(jet.nozzle.glow).toBe(0);
});

it('moves the petals smoothly instead of in one step', () => {
  const jet = new Gripen(); jet.update(0, false, 10, 1); expect(jet.nozzle.open).toBe(0);
  jet.update(0, true, 10.05, 1); expect(jet.nozzle.open).toBeGreaterThan(0); expect(jet.nozzle.open).toBeLessThan(0.2);
  // Nothing moves while the game is paused.
  const { open, glow } = jet.nozzle; jet.update(0, true, 10.05, 1); expect(jet.nozzle.open).toBe(open); expect(jet.nozzle.glow).toBe(glow);
});
