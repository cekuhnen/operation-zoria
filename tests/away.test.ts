import { describe, expect, it } from 'vitest';
import { Centre, more } from '../src/cockpit/away';
import { FAR, Head } from '../src/cockpit/head';
import { FOCAL, SCREEN, fromRest, onPanel, straight, toScreen, toStage } from '../src/cockpit/seat';
import { ours } from '../src/input/faceGuard';
import { type Quat, type Vec3, rotate, v3 } from '../src/sim/math';

const DEG = Math.PI / 180, DT = 1 / 30;
const about = (axis: Vec3, deg: number): Quat => { const s = Math.sin(deg * DEG / 2); return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(deg * DEG / 2) }; };
const X = v3(1, 0, 0), Y = v3(0, 1, 0), Z = v3(0, 0, 1);
/** A face as the camera sees it: turned to the player's left, up, and at a place in centimetres. The camera itself may be turned as well. */
function seen(left: number, up: number, at = v3(0, 0, -45), camera: Quat[] = []): number[] {
  const all = (v: Vec3, qs: Quat[]) => qs.reduce((p, q) => rotate(q, p), v);
  const [x, y, z] = [X, Y, Z].map(v => all(v, [about(X, -up), about(Y, left), ...camera])), t = all(at, camera);
  return [x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, t.x, t.y, t.z, 1];
}
function after(middle: number[], then: number[], seconds = 1.5) {
  const c = new Centre(); let t = 0;
  for (let i = 0; i < 15; i++) c.add(middle, t += DT);
  for (let i = 0; i < seconds / DT; i++) c.add(then, t += DT);
  return c.away!;
}

describe('the player\'s own head', () => {
  it('turns the pilot further, the same way, and does nothing for small movements', () => {
    const at = (deg: number) => after(seen(0, 0), seen(deg, 0)).yaw / DEG;
    expect(at(2)).toBeCloseTo(0); expect(at(16)).toBeGreaterThan(40); expect(at(16)).toBeLessThan(55);
    expect(at(-16)).toBeCloseTo(-at(16)); expect(at(60)).toBeCloseTo(120);
    expect(after(seen(0, 0), seen(0, 12)).pitch).toBeGreaterThan(10 * DEG);
    expect(after(seen(0, 0), seen(0, -12)).pitch).toBeLessThan(-10 * DEG);
  });
  it('never jumps: a little more turning is a little more view', () => {
    for (let a = 0; a < 40; a += 0.1) { const d = more(a + 0.1, 2.5, 1.2, 4) - more(a, 2.5, 1.2, 4); expect(d).toBeGreaterThanOrEqual(0); expect(d).toBeLessThan(0.41); }
  });
  it('leans the way the player leans, and only as far as the straps allow', () => {
    // The player's right is the camera's left.
    const right = after(seen(0, 0), seen(0, 0, v3(-7, 0, -45))), near = after(seen(0, 0), seen(0, 0, v3(0, 0, -36))), up = after(seen(0, 0), seen(0, 0, v3(0, 5, -45)));
    expect(right.x).toBeGreaterThan(0.05); expect(near.z).toBeLessThan(-0.05); expect(up.y).toBeGreaterThan(0.02);
    const far = after(seen(0, 0), seen(0, 0, v3(40, 40, -120)));
    expect(far.x).toBeCloseTo(-0.12); expect(far.y).toBeCloseTo(0.05); expect(far.z).toBeCloseTo(0.04);
  });
  it('does not mind where on the tablet the camera is', () => {
    // On the short side the camera sees the player from beside, and a stand tips it.
    const camera = [about(Y, 24), about(X, 15), about(Z, 4)], plain = after(seen(0, 0), seen(14, -8, v3(-5, 2, -42)));
    const aside = after(seen(0, 0, undefined, camera), seen(14, -8, v3(-5, 2, -42), camera));
    for (const k of ['yaw', 'pitch', 'x', 'y', 'z'] as const) expect(aside[k]).toBeCloseTo(plain[k], 5);
  });
  it('keeps the view still while the measurement shakes', () => {
    const c = new Centre(); let t = 0, least = Infinity, most = -Infinity;
    for (let i = 0; i < 15; i++) c.add(seen(0, 0), t += DT);
    for (let i = 0; i < 200; i++) { c.add(seen(12 + 0.4 * Math.sin(i * 2.1), 0), t += DT); if (i > 100) { least = Math.min(least, c.away!.yaw); most = Math.max(most, c.away!.yaw); } }
    expect((most - least) / DEG).toBeLessThan(1.2);
  });
});

describe('the pilot\'s head with tracking', () => {
  const guided = (away: { yaw?: number; pitch?: number; x?: number; y?: number; z?: number }, look: 'front' | 'left' = 'front') => {
    const h = new Head(); h.back = true; h.turn(look, 0, true); h.guide({ yaw: 0, pitch: 0, x: 0, y: 0, z: 0, ...away });
    for (let i = 0; i < 90; i++) h.turn(look, 1 / 60);
    return h;
  };
  it('follows, and glides back when the face is gone', () => {
    const h = guided({ yaw: 0.7, x: 0.1 });
    expect(h.away).toBeCloseTo(0.7, 2); expect(rotate(h.q, v3(0, 0, -1)).x).toBeLessThan(0); expect(h.resting).toBe(false);
    h.guide(null);
    let before = h.away;
    for (let i = 0; i < 240; i++) { h.turn('front', 1 / 60); expect(h.away).toBeLessThanOrEqual(before + 1e-6); expect(before - h.away).toBeLessThan(0.05); before = h.away; }
    expect(h.resting).toBe(true);
  });
  it('adds to the chosen view, but stops at the shoulder', () => {
    const f = rotate(guided({ yaw: 2 }, 'left').q, v3(0, 0, -1));
    expect(Math.atan2(-f.x, -f.z)).toBeCloseTo(FAR);
  });
  it('leans without turning, and never far enough to leave the seat', () => {
    const h = guided({ x: 0.12, y: 0.05, z: -0.12 }), l = h.lean;
    expect(l.x).toBeCloseTo(0.12); expect(l.z).toBeCloseTo(-0.12); expect(h.away).toBeCloseTo(0);
    for (const yaw of [-2, -1, 0, 1, 2]) for (const pitch of [-1.2, 0, 1]) for (const x of [-0.12, 0.12]) { const e = guided({ yaw, pitch, x, z: 0.04 }).lean; expect(Math.abs(e.x)).toBeLessThan(0.33); expect(e.z).toBeLessThan(0.15); }
  });
  it('finds what a finger touches wherever the head is', () => {
    for (const away of [{}, { yaw: 0.35 }, { yaw: -0.3, pitch: -0.25, x: 0.1, y: -0.04 }, { x: -0.12, z: -0.12 }]) {
      const h = guided(away), seenBy = { zoom: h.zoom, middle: h.middle(270), q: h.q }, f = FOCAL * h.zoom;
      const q = h.q, home = { x: -q.x, y: -q.y, z: -q.z, w: q.w }, l = h.lean;
      const onStage = (p: Vec3): [number, number] => { const d = rotate(home, v3(p.x - l.x, p.y - l.y, p.z - l.z)); return [toStage(v3(0, 0, -1))[0] - f * d.x / d.z, seenBy.middle + f * d.y / d.z]; };
      for (const [i, j] of [[-0.4, -0.4], [0, 0], [0.45, 0.3]]) {
        const p = onPanel(i * SCREEN.w, SCREEN.down + j * SCREEN.h), rest = toScreen(...toStage(p))!, now = toScreen(...straight(...onStage(p), seenBy)!, l)!;
        expect(now.x).toBeCloseTo(rest.x, 3); expect(now.y).toBeCloseTo(rest.y, 3);
      }
      const mirror = v3(0.3, 0.1, -0.62), m = fromRest(straight(...onStage(mirror), seenBy)!, l), at = toStage(mirror);
      expect(m[0]).toBeCloseTo(at[0], 3); expect(m[1]).toBeCloseTo(at[1], 3);
    }
  });
});

it('lets the face finder reach nothing but the game', () => {
  const home = 'https://192.168.1.5:5443/assets/worker.js';
  expect(ours('/face/face_landmarker.task', home)).toBe(true);
  expect(ours('https://192.168.1.5:5443/assets/a.wasm', home)).toBe(true);
  for (const u of ['https://odml.pa.googleapis.com/v1/log', '//example.com/a', 'http://192.168.1.5:5443/a', 'https://192.168.1.5/a']) expect(ours(u, home)).toBe(false);
});
