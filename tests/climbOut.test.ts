import { describe, expect, it } from 'vitest';
import { CANOPY, ClimbOut, type Heard, type Pose } from '../src/sim/climbOut';
import { forTouch } from '../src/input/wording';

const SEAT: Pose = { eye: { x: 0, y: 0.62, z: -3.92 }, yaw: 0, pitch: 0, fov: 63.7, middle: 540 }, STEP = 1 / 60;
/** The whole way out, picture by picture. */
function watch(c: ClimbOut) {
  const poses: Pose[] = [], heard: Heard[] = []; let t = 0;
  for (; !c.done && t < 60; t += STEP) { heard.push(...c.step(STEP)); if (!c.seated) poses.push(c.pose(SEAT)); }
  return { poses, heard, t };
}

describe('climbing out of the parked jet', () => {
  it('opens the canopy and puts the ladder there before you get up', () => {
    const c = new ClimbOut();
    while (c.seated) c.step(STEP);
    expect(c.open).toBe(1); expect(c.ladder).toBe(1); expect(CANOPY.ladder + CANOPY.set).toBeLessThan(CANOPY.up);
  });
  it('takes about twelve seconds and is heard in order', () => {
    const { t, heard } = watch(new ClimbOut());
    expect(t).toBeGreaterThan(9); expect(t).toBeLessThan(15);
    expect(heard.slice(0, 4)).toEqual(['latch', 'motor', 'open', 'ladder']); expect(heard.slice(4)).toEqual(Array(6).fill('step'));
  });
  it('starts where you sit and moves without a jump', () => {
    const { poses } = watch(new ClimbOut());
    expect(Math.hypot(poses[0].eye.x, poses[0].eye.y - 0.62, poses[0].eye.z + 3.92)).toBeLessThan(0.02);
    for (let i = 1; i < poses.length; i++) {
      const a = poses[i - 1], b = poses[i];
      expect(Math.hypot(b.eye.x - a.eye.x, b.eye.y - a.eye.y, b.eye.z - a.eye.z) / STEP).toBeLessThan(3);
      expect(Math.abs(b.yaw - a.yaw) / STEP).toBeLessThan(3); expect(Math.abs(b.pitch - a.pitch) / STEP).toBeLessThan(3);
    }
  });
  it('goes over the sill, not through the side of the jet, and ends on the floor beside it', () => {
    const { poses } = watch(new ClimbOut());
    for (const { eye } of poses) if (eye.x > 0.35 && eye.x < 1) expect(eye.y).toBeGreaterThan(0.8);
    expect(poses.at(-1)!.eye.x).toBeGreaterThan(4); expect(poses.at(-1)!.eye.y).toBeLessThan(-0.5);
  });
  it('does not move the camera for those who asked for less motion', () => {
    for (const c of [new ClimbOut(false, true), new ClimbOut(true)]) { const { poses, heard } = watch(c), a = poses[0].eye, b = poses.at(-1)!.eye; expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(0.3); expect(heard).not.toContain('step'); }
  });
  it('names the button on a touch screen', () => expect(forTouch('Press O to open the canopy, or look right (3) and pull the handle')).toBe('Tap CANOPY to open the canopy'));
});
