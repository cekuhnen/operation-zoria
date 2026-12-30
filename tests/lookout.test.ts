import { describe, expect, it } from 'vitest';
import { airbase, beside } from '../src/render/airbase';
import { Gaze, REACH } from '../src/screens/lookout';

const settle = (g: Gaze, head: Parameters<Gaze['update']>[1] = null) => { for (let i = 0; i < 120; i++) g.update(1 / 60, head); return g.now; };

describe('looking out of the window', () => {
  it('pulls the view along with the mouse: to the right shows what lies to the left', () => {
    const g = new Gaze(); g.drag(0.3, 0); expect(settle(g).yaw).toBeGreaterThan(0.2);
    g.drag(-0.6, 0); expect(settle(g).yaw).toBeLessThan(-0.2);
  });
  it('never turns past the wall, however far you drag and turn your head together', () => {
    const g = new Gaze(); g.drag(9, 9); const n = settle(g, { yaw: 2, pitch: 1, x: 0, y: 0, z: 0 });
    expect(n.yaw).toBeCloseTo(REACH.left, 3); expect(n.pitch).toBeCloseTo(REACH.up, 3);
  });
  it('turns while an arrow key is held, and stops when it is let go', () => {
    const g = new Gaze(); expect(g.key('KeyW', true)).toBe(false); expect(g.key('ArrowLeft', true)).toBe(true);
    for (let i = 0; i < 30; i++) g.update(1 / 60, null);
    g.key('ArrowLeft', false); const yaw = settle(g).yaw; expect(yaw).toBeCloseTo(0.5, 1); expect(settle(g).yaw).toBeCloseTo(yaw, 3);
  });
  it('answers a tap too short for any picture', () => { const g = new Gaze(); g.key('ArrowRight', true); g.key('ArrowRight', false); expect(settle(g).yaw).toBeCloseTo(-0.05, 3); });
  it('follows the head, leaning too, and comes back when the face is lost', () => {
    const g = new Gaze(), n = { ...settle(g, { yaw: 0.8, pitch: 0, x: 0.1, y: 0, z: 0 }) };
    expect(n.yaw).toBeCloseTo(0.48, 2); expect(n.x).toBeCloseTo(0.25, 2); expect(settle(g).yaw).toBeCloseTo(0, 3);
  });
});

describe('the base outside', () => {
  const all = airbase((left, behind) => [left, 113 + behind]);
  it('has shelters two and one in line with yours, seventy metres apart', () => {
    expect(all.berths).toEqual([{ x: 70, z: 113, number: 2 }, { x: 140, z: 113, number: 1 }]);
  });
  it('leaves room for the pavement between the buildings and the trees', () => {
    for (const s of all.strips) { const x = (s.from[0] + s.to[0]) / 2, z = (s.from[1] + s.to[1]) / 2; expect(beside(s, x, z)).toBeCloseTo(-s.half); expect(all.room(x, z)).toBeLessThan(0); }
    expect(all.room(70, 130)).toBeLessThan(0); expect(all.room(0, 20)).toBeGreaterThan(20);
  });
});
