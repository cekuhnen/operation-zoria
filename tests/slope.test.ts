import { expect, it } from 'vitest';
import { CORNER, DESK, FACE, SLOPE, THROTTLE, onPanel } from '../src/cockpit/seat';

it('joins the pedestals to the consoles in one line that falls and widens towards the pilot', () => {
  const p = onPanel(CORNER.x, CORNER.down + 0.102, 0.022), face = { x: p.x * CORNER.near, y: p.y * CORNER.near, z: p.z * CORNER.near }, { fold, half, to } = SLOPE;
  expect(fold.y).toBeLessThan(face.y); expect(DESK.y).toBeLessThan(fold.y);
  expect(fold.z).toBeGreaterThan(face.z); expect(to).toBeGreaterThan(fold.z);
  expect(half).toBeGreaterThan(FACE.x * CORNER.near); expect(half).toBeLessThan(DESK.w / 2);
  // Each fold is flatter than the one before.
  const steep = (a: { y: number; z: number }, b: { y: number; z: number }) => (a.y - b.y) / (b.z - a.z);
  expect(steep(face, fold)).toBeGreaterThan(steep(fold, { y: DESK.y, z: to }));
});
it('starts ahead of the throttle at full power', () => { expect(SLOPE.to).toBeLessThan(THROTTLE.full); });
