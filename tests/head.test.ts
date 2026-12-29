import { describe, expect, it } from 'vitest';
import { FAR, Head, type Look, reach, turned } from '../src/cockpit/head';
import { DESK, FOCAL, toStage } from '../src/cockpit/seat';
import { rotate, v3 } from '../src/sim/math';

const DT = 1 / 60;
const turnFor = (h: Head, look: Look, seconds: number) => { const seen = [h.pose.yaw]; for (let t = 0; t < seconds; t += DT) { h.turn(look, DT); seen.push(h.pose.yaw); } return seen; };

describe('the pilot\'s head', () => {
  it('turns softly, without overshooting, and comes to rest', () => {
    const h = new Head(), yaw = turnFor(h, 'left', 1.5);
    const steps = yaw.slice(1).map((v, i) => v - yaw[i]);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...steps)).toBeLessThan(0.15);
    expect(yaw[24]).toBeGreaterThan(Math.PI / 2 * 0.9);
    expect(h.pose.yaw).toBe(Math.PI / 2);
    turnFor(h, 'front', 1.5);
    expect(h.resting).toBe(true);
  });
  it('looks the right way for each view', () => {
    for (const [look, x, z] of [['front', 0, -1], ['left', -1, 0], ['right', 1, 0], ['rear', -0.64, 0.76], ['down', 0, -0.56]] as const) {
      const h = new Head(); h.turn(look, DT, true);
      const f = rotate(h.q, v3(0, 0, -1));
      expect(f.x).toBeCloseTo(x, 1); expect(f.z).toBeCloseTo(z, 1);
    }
  });
  it('looks back over the shoulder it is turned to, leaning that way, and never straight into the seat', () => {
    for (const [look, sign] of [['front', 1], ['left', 1], ['right', -1]] as const) {
      const h = new Head(); turnFor(h, look, 1.5); turnFor(h, 'rear', 1.5);
      expect(h.pose.yaw).toBeCloseTo(sign * 140 * Math.PI / 180);
      expect(Math.sign(h.lean.x)).toBe(-sign); expect(Math.abs(h.lean.x)).toBeGreaterThan(0.12);
      // Straight back is still at the edge of the picture, 96 degrees wide when sitting back
      expect(Math.PI - Math.abs(h.pose.yaw)).toBeLessThan(48 * Math.PI / 180);
    }
  });
  it('changes shoulders past the nose', () => {
    const h = new Head(); turnFor(h, 'left', 1.5); turnFor(h, 'rear', 1.5);
    const yaw = [...turnFor(h, 'right', 1.5), ...turnFor(h, 'rear', 1.5)];
    expect(Math.min(...yaw.map(Math.abs))).toBeLessThan(0.15);
    expect(yaw.at(-1)).toBeCloseTo(-140 * Math.PI / 180);
    expect(Math.max(...yaw.map(Math.abs))).toBeLessThan(FAR);
  });
  it('follows a target only as far as a pilot can turn', () => {
    const at = (deg: number, up = 0) => { const a = deg * Math.PI / 180, e = up * Math.PI / 180; return v3(-Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
    const yaw = (d: { x: number; z: number }) => Math.atan2(-d.x, -d.z) * 180 / Math.PI, far = FAR * 180 / Math.PI;
    expect(yaw(reach(at(60), at(0), 1).dir)).toBeCloseTo(60);
    expect(yaw(reach(at(175), at(140), 1).dir)).toBeCloseTo(far);
    // Just past the tail it stays at the same shoulder; well past it, it changes, by way of the nose
    expect(yaw(reach(at(-170), at(far), 1).dir)).toBeCloseTo(far);
    const swap = reach(at(-150), at(far), 1);
    expect(swap.side).toBe(-1); expect(yaw(swap.dir)).toBeCloseTo(0);
    expect(yaw(reach(at(-150), at(-10), swap.side).dir)).toBeCloseTo(-far);
    // High behind, the pilot tilts the head back and sees it
    expect(Math.abs(yaw(reach(at(180, 45), at(140, 40), 1).dir))).toBeCloseTo(180);
  });
  it('takes over any direction it follows, and finds its way back', () => {
    const from = new Head(); Object.assign(from.pose, { yaw: 2.2, pitch: 0.7, roll: -0.3 });
    const h = new Head(); h.follow(from.q, DT);
    expect(h.pose.yaw).toBeCloseTo(2.2); expect(h.pose.pitch).toBeCloseTo(0.7); expect(h.pose.roll).toBeCloseTo(-0.3);
    turnFor(h, 'front', 2);
    expect(h.resting).toBe(true);
  });
  it('keeps the head-up display on the world while turning', () => {
    const h = new Head(); Object.assign(h.pose, { yaw: 0.3, pitch: -0.05, roll: 0.1 });
    const m = turned(h.q, FOCAL, 960, 270, 400).slice(9, -1).split(',').map(Number);
    for (const [x, y] of [[960, 270], [700, 420], [1200, 100]]) {
      const w = m[3] * x + m[7] * y + m[15], at = [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w];
      const q = h.q, v = rotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, v3((x - 960) / FOCAL, (270 - y) / FOCAL, -1));
      expect(at[0]).toBeCloseTo(960 - FOCAL * v.x / v.z, 1);
      expect(at[1]).toBeCloseTo(400 + FOCAL * v.y / v.z, 1);
    }
  });
  it('turns anywhere by dragging, and glides back to the view it left', () => {
    for (const look of ['front', 'left', 'rear'] as const) {
      const h = new Head(); h.turn(look, DT, true);
      const before = rotate(h.q, v3(0, 0, -1));
      for (let i = 0; i < 40; i++) { h.drag(0.05, 0.1); h.turn(look, DT); }
      const up = rotate(h.q, v3(0, 0, -1)).y;
      expect(up).toBeGreaterThan(0.99); expect(up).toBeLessThan(1);
      expect(h.resting).toBe(false);
      h.release();
      const pitch: number[] = [];
      for (let i = 0; i < 180; i++) { h.turn(look, DT); pitch.push(rotate(h.q, v3(0, 0, -1)).y); }
      for (let i = 1; i < pitch.length; i++) expect(pitch[i]).toBeLessThanOrEqual(pitch[i - 1] + 1e-9);
      const after = rotate(h.q, v3(0, 0, -1));
      for (const k of ['x', 'y', 'z'] as const) expect(after[k]).toBeCloseTo(before[k], 5);
      expect(h.resting).toBe(look === 'front');
    }
  });
  it('moves the eye only as far as the neck does', () => {
    for (let yaw = -90; yaw <= 90; yaw += 15) for (let pitch = -90; pitch <= 80; pitch += 10) {
      const h = new Head(); h.drag(yaw * Math.PI / 180, pitch * Math.PI / 180); h.turn('front', DT);
      const { x, y, z } = h.lean, f = rotate(h.q, v3(0, 0, -1));
      expect(Math.hypot(x, y, z)).toBeLessThan(0.2);
      // The eye goes to the side the pilot looks to, unless the head is tilted far back, and looking down it goes down.
      if (f.y < 0.5) expect(x * f.x).toBeGreaterThanOrEqual(0); if (f.y < -0.1) expect(y).toBeLessThan(0);
    }
    const still = new Head(); expect(Math.hypot(still.lean.x, still.lean.y, still.lean.z)).toBeCloseTo(0);
  });
  it('looks less far down the more it is turned', () => {
    const down = [0, 90, 150].map(yaw => { const h = new Head(); h.drag(yaw * Math.PI / 180, -3); h.turn('front', DT); return Math.asin(rotate(h.q, v3(0, 0, -1)).y) * 180 / Math.PI; });
    [-75, -50, -8].forEach((v, i) => expect(down[i]).toBeCloseTo(v, 0));
  });
  it('stops at the shoulder however far you drag', () => {
    for (const sign of [1, -1]) {
      const h = new Head();
      for (let i = 0; i < 60; i++) { h.drag(sign * 0.3, 0); h.turn('front', DT); }
      const f = rotate(h.q, v3(0, 0, -1));
      expect(Math.atan2(-f.x, -f.z)).toBeCloseTo(sign * FAR);
      expect(Math.sign(h.lean.x)).toBe(-sign);
      h.release(); turnFor(h, 'front', 3);
      expect(h.resting).toBe(true);
    }
  });
  it('keeps the side consoles out of the forward view', () => {
    expect(toStage(v3(DESK.x - DESK.w / 2, DESK.y, DESK.from))[1]).toBeGreaterThan(1060);
  });
});
