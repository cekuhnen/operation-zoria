import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BONES, REST, handless, pose, read } from '../src/cockpit/body';
import PILOT from '../src/cockpit/pilot.json';
import { FLOOR, MIDDLE, handle, handleLine, stand, standing } from '../src/render/coffee';
import MUG from '../src/render/mug.json';
import { REACH } from '../src/screens/lookout';
import type { Vec3 } from '../src/sim/math';

const long = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const load = (name: string) => { const f = readFileSync(`public/pilot/${name}`); return read(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer); };
const model = load('body.bin'), { head } = model, rest = pose(REST, 0, { at: new THREE.Vector3(), axis: new THREE.Vector3(1, 0, 0) }), now = stand();
/** The hand that holds the mug, seen from the bar of the handle. */
const grip = load('mug.bin'), hand = Array.from({ length: grip.head.points }, (_, i) => new THREE.Vector3(...[0, 1, 2].map(k => grip.head.low[k] + grip.place[i * 4 + k] / 65535 * (grip.head.high[k] - grip.head.low[k])) as [number, number, number]).applyMatrix4(handle().invert()));
/** Every point of the standing model, moved as the graphics card does it, with the bone it mostly belongs to. */
const points = (() => {
  const move = BONES.map(b => now[b].clone().multiply(rest[b].clone().invert())), all: { p: THREE.Vector3; bone: string }[] = [], q = new THREE.Vector3();
  for (let i = 0; i < head.points; i++) {
    const at = new THREE.Vector3(...[0, 1, 2].map(k => head.low[k] + model.place[i * 4 + k] / 65535 * (head.high[k] - head.low[k])) as [number, number, number]), p = new THREE.Vector3();
    for (let j = 0; j < 4; j++) p.addScaledVector(q.copy(at).applyMatrix4(move[model.bone[i * 4 + j]]), model.weight[i * 4 + j] / 255);
    all.push({ p, bone: BONES[model.bone[i * 4]] });
  }
  return all;
})();
const of = (...bones: string[]) => points.filter(q => bones.includes(q.bone)).map(q => q.p);

describe('the pilot who stands at the window with a mug', () => {
  it('has the same bones as in the seat', () => {
    const { arms, legs } = standing();
    for (const [a, b, c] of arms) { expect(long(a, b)).toBeCloseTo(PILOT.upper); expect(long(b, c)).toBeCloseTo(PILOT.fore); }
    for (const [a, b, c] of legs) { expect(long(a, b)).toBeCloseTo(PILOT.thigh); expect(long(b, c)).toBeCloseTo(PILOT.shin); }
  });
  it('stands flat on the floor with both boots', () => {
    for (const foot of ['footL', 'footR']) {
      const p = of(foot), low = Math.min(...p.map(q => q.y)), sole = p.filter(q => q.y < low + 0.02);
      expect(low - FLOOR).toBeCloseTo(0, 2);
      expect(Math.max(...sole.map(q => q.z)) - Math.min(...sole.map(q => q.z))).toBeGreaterThan(0.2);
    }
  });
  it('has a hand sculpted for this very mug', () => {
    // If this fails, run tools/pilot/mug.sh.
    const { about: _, ...numbers } = MUG; expect(grip.head.made).toEqual(numbers);
    expect(new THREE.Vector3(0, 1, 0).transformDirection(handle()).y).toBeCloseTo(1);
  });
  it('closes the hand round the handle, and never reaches into the mug', () => {
    const line = handleLine().getSpacedPoints(120), away = (p: THREE.Vector3) => Math.min(...line.map(q => q.distanceTo(p))) - MUG.bar, bar = hand.filter(p => p.distanceTo(new THREE.Vector3(0, p.y, 0)) < 0.025 && Math.abs(p.y) < MUG.arm - MUG.corner);
    for (const p of hand) if (Math.abs(p.y) < MUG.half) expect(Math.hypot(p.x, p.z - MIDDLE)).toBeGreaterThan(MUG.radius);
    // Glove on every side of the bar, at the height of each finger
    for (const y of [-0.025, -0.01, 0.01, 0.025]) { const sides = new Set(bar.filter(p => Math.abs(p.y - y) < 0.006).map(p => Math.floor((Math.atan2(p.x, p.z) + Math.PI) / (Math.PI / 2)) % 4)); expect(sides.size).toBe(4); }
    // Leather gives way a little, but the handle does not go through the fingers; and the thumb lies on its upper arm.
    const near = hand.map(away); expect(Math.min(...near)).toBeGreaterThan(-0.0045);
    expect(Math.min(...hand.filter(p => p.y > MUG.arm + MUG.bar - 0.002 && p.z < -0.005).map(away))).toBeLessThan(0.004);
  });
  it('hides the hand that belongs to the stick, and nothing else', () => {
    const shown = new Set(handless(model)), main = (i: number) => BONES[model.bone[i * 4]]; let gone = 0;
    for (let i = 0; i < head.points; i++) { if (['handR', 'trigger'].includes(main(i))) expect(shown.has(i)).toBe(main(i) === 'handR' && model.uv[i * 2] >= 65535 / 4 && shown.has(i)); if (!shown.has(i)) { gone++; expect(['handR', 'trigger', 'foreR']).toContain(main(i)); } }
    expect(gone).toBeGreaterThan(3000);
  });
  it('is only found by looking down', () => {
    const c = new THREE.Vector3(0, MUG.half, MIDDLE).applyMatrix4(handle()), down = Math.atan2(-c.y, Math.hypot(c.x, c.z));
    expect(down).toBeGreaterThan(43 * Math.PI / 360); expect(down).toBeLessThan(REACH.down);
  });
});
