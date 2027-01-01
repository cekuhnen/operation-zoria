import { describe, expect, it } from 'vitest';
import type { Part } from '../src/sim/airframe';
import { ClimbOut, type Pose } from '../src/sim/climbOut';
import { Damage } from '../src/sim/damage';
import { v3 } from '../src/sim/math';
import { sightsOf, walk } from '../src/sim/walkRound';

const SEAT: Pose = { eye: { x: 0, y: 0.62, z: -3.92 }, yaw: 0, pitch: 0, fov: 63.7, middle: 540 }, STEP = 1 / 60;
const ALL: Part[] = ['radar', 'electrics', 'fuselage', 'left', 'right', 'fuel', 'hydraulics', 'tail', 'engine'];
/** A jet with these parts worn down. */
const hit = (parts: Part[], by = 0.5) => { const d = new Damage(); for (const p of parts) d.harm(p, by); return d; };
function watch(c: ClimbOut) {
  const poses: Pose[] = [], words = new Set<string>(); let t = 0;
  for (; !c.done && t < 200; t += STEP) { c.step(STEP); if (!c.seated) { poses.push(c.pose(SEAT)); words.add(c.words); } }
  return { poses, words, t };
}

describe('walking round a jet that was hit', () => {
  it('leaves everything as it was when nothing hit it', () => {
    expect(new ClimbOut(false, false, new Damage()).sights).toEqual([]);
    expect(watch(new ClimbOut(false, false, new Damage())).t).toBeCloseTo(watch(new ClimbOut()).t, 5);
  });
  it('stops at every damaged part that can be seen from the floor, and names it', () => {
    for (const p of ALL) { const { words } = watch(new ClimbOut(false, false, hit([p]))); if (p !== 'fuel') expect([...words].join(), p).toMatch(/: damaged/); }
    const { words, t } = watch(new ClimbOut(false, false, hit(ALL, 0.8)));
    expect([...words].filter(w => /badly damaged/.test(w))).toHaveLength(ALL.length - 1); expect(t).toBeLessThan(80);
  });
  it('looks back over the jet from the cockpit first', () => {
    const { poses } = watch(new ClimbOut(false, false, hit(['fuel'])));
    expect(poses.some(p => p.eye.y > 1.3 && Math.abs(p.yaw) > 2.8)).toBe(true);
  });
  it('stays outside the jet and inside the shelter, and never jumps', () => {
    for (const parts of [...ALL.map(p => [p]), ALL]) for (const by of [0.5, 0.8]) {
      const { poses } = watch(new ClimbOut(false, false, hit(parts, by)));
      for (let i = 1; i < poses.length; i++) {
        const { eye } = poses[i], was = poses[i - 1].eye;
        expect(Math.hypot(eye.x - was.x, eye.y - was.y, eye.z - was.z) / STEP).toBeLessThan(5.5);
        if (eye.y > 0) continue;
        expect(Math.abs(eye.x)).toBeLessThan(6.4); expect(eye.z).toBeGreaterThan(-11); expect(eye.z).toBeLessThan(12); expect(eye.y).toBeGreaterThan(-2);
        expect(Math.abs(eye.x) > 1.6 || eye.z < -8.9 || eye.z > 7).toBe(true);
      }
    }
  });
  it('shows holes in the skin where nothing else is broken', () => {
    const d = hit(['fuselage'], 0.05); d.marks.push({ at: v3(-0.9, 0, -3), way: v3(1, 0, 0) });
    expect(sightsOf(d)).toMatchObject([{ part: null }]); expect([...watch(new ClimbOut(false, false, d)).words]).toContain('Holes in the skin');
  });
  it('does not stop for holes that only show from above', () => {
    const d = hit(['fuselage'], 0.05); d.marks.push({ at: v3(0.7, 0.1, 1.8), way: v3(-1, 0, 0) }, { at: v3(0, 0.3, 0), way: v3(0, -1, 0) });
    expect(sightsOf(d)).toEqual([]);
  });
  it('goes from place to place without moving for those who asked for less motion', () => {
    const d = hit(['left', 'tail']), from = v3(4.6, -0.68, -6.2), s = sightsOf(d), eyes = new Set<string>();
    for (let t = 0; t < walk(s, from, 0, true).lasts; t += 0.1) { const { x, y, z } = walk(s, from, t, true).eye; eyes.add([x, y, z].map(v => v.toFixed(3)).join()); }
    expect(eyes.size).toBe(2);
  });
});
