import { describe, expect, it } from 'vitest';
import { Centre, USUAL, more, onlyTurned, readReach } from '../src/cockpit/away';
import { Calibration } from '../src/cockpit/calibration';
import { FAR, Head } from '../src/cockpit/head';
import { FOCAL, SCREEN, fromRest, onPanel, straight, toScreen, toStage } from '../src/cockpit/seat';
import { ours } from '../src/input/faceGuard';
import { type Quat, type Vec3, rotate, v3 } from '../src/sim/math';

const DEG = Math.PI / 180, DT = 1 / 30;
const about = (axis: Vec3, deg: number): Quat => { const s = Math.sin(deg * DEG / 2); return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(deg * DEG / 2) }; };
const X = v3(1, 0, 0), Y = v3(0, 1, 0), Z = v3(0, 0, 1);
/** A face as the camera sees it: turned to the player's left, up, and at a place in centimetres. The camera itself may be turned as well. */
function seen(left: number, up: number, at = v3(0, 0, -45), camera: Quat[] = [], tilt = 0): number[] {
  const all = (v: Vec3, qs: Quat[]) => qs.reduce((p, q) => rotate(q, p), v);
  const [x, y, z] = [X, Y, Z].map(v => all(v, [about(Z, -tilt), about(X, -up), about(Y, left), ...camera])), t = all(at, camera);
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
    expect(at(3.5)).toBeCloseTo(0); expect(at(19)).toBeGreaterThan(40); expect(at(19)).toBeLessThan(50); expect(at(30)).toBeGreaterThan(80);
    expect(at(-16)).toBeCloseTo(-at(16)); expect(at(60)).toBeCloseTo(120);
    expect(after(seen(0, 0), seen(0, 12)).pitch).toBeGreaterThan(10 * DEG);
    expect(after(seen(0, 0), seen(0, -12)).pitch).toBeLessThan(-10 * DEG);
  });
  it('never jumps: a little more turning is a little more view', () => {
    for (let a = 0; a < 40; a += 0.1) { const d = more(a + 0.1, 4, 1.2, 4) - more(a, 4, 1.2, 4); expect(d).toBeGreaterThanOrEqual(0); expect(d).toBeLessThan(0.41); }
  });
  it('leans the way the player leans, and only as far as the straps allow', () => {
    // The player's right is the camera's left.
    const right = after(seen(0, 0), seen(0, 0, v3(-7, 0, -45))), near = after(seen(0, 0), seen(0, 0, v3(0, 0, -36))), up = after(seen(0, 0), seen(0, 0, v3(0, 5, -45)));
    expect(right.x).toBeGreaterThan(0.1); expect(near.z).toBeLessThan(-0.05); expect(up.y).toBeGreaterThan(0.02);
    const far = after(seen(0, 0), seen(0, 0, v3(40, 40, -120)));
    expect(far.x).toBeCloseTo(-0.18); expect(far.y).toBeCloseTo(0.05); expect(far.z).toBeCloseTo(0.04);
  });
  it('tilts the way the player tilts, whichever way the face points, and does nothing for a small tilt', () => {
    const at = (tilt: number, left = 0, up = 0) => after(seen(0, 0), seen(left, up, undefined, [], tilt)).roll! / DEG;
    expect(at(3)).toBeCloseTo(0); expect(at(20)).toBeGreaterThan(13); expect(at(20)).toBeLessThan(18);
    expect(at(-20)).toBeCloseTo(-at(20)); expect(at(80)).toBeCloseTo(30);
    expect(at(20, 25, -10)).toBeCloseTo(at(20)); expect(at(0, 25, 15)).toBeCloseTo(0);
  });
  it('holds the view quite still while the head only trembles, also when turned', () => {
    const c = new Centre(), all: number[] = []; let t = 0;
    for (let i = 0; i < 15; i++) c.add(seen(0, 0), t += DT);
    for (let i = 0; i < 200; i++) { c.add(seen(20 + 0.4 * Math.sin(i * 0.9), 0), t += DT); if (i > 100) all.push(c.away!.yaw); }
    expect(Math.max(...all) - Math.min(...all)).toBeLessThan(1e-6);
  });
  it('leaves out a single wrong face', () => {
    const c = new Centre(); let t = 0;
    for (let i = 0; i < 40; i++) c.add(seen(0, 0), t += DT);
    c.add(seen(50, 30, v3(9, 9, -30), [], 40), t += DT);
    for (let i = 0; i < 10; i++) { c.add(seen(0, 0), t += DT); for (const v of Object.values(c.away!)) expect(v).toBeCloseTo(0, 6); }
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

describe('fitting it to the player', () => {
  it('leaves out leaning and tilting without fine tracking', () => {
    expect(onlyTurned({ yaw: 1, pitch: -0.5, roll: 0.3, x: 0.1, y: 0.04, z: -0.1 })).toEqual({ yaw: 1, pitch: -0.5, roll: 0, x: 0, y: 0, z: 0 });
  });
  it('turns the pilot as far for a short reach as for the usual one, each side by itself, and still rests in the middle', () => {
    const at = (deg: number, reach = USUAL) => { const c = new Centre(); c.reach = reach; let t = 0; for (let i = 0; i < 15; i++) c.add(seen(0, 0), t += DT); for (let i = 0; i < 60; i++) c.add(seen(deg, 0), t += DT); return c.away!.yaw; };
    const own = { ...USUAL, left: 20 };
    expect(at(20.5, own)).toBeCloseTo(at(30.5), 1); expect(at(-20, own)).toBeCloseTo(at(-20)); expect(at(3.5, own)).toBeCloseTo(0);
  });
  it('measures every side after a moment of holding still, and only the side it asked for', () => {
    const c = new Calibration(), hold = (yaw: number, pitch: number, seconds: number) => { for (let i = 0; i < seconds * 60; i++) { const done = c.next({ yaw, pitch }, 1 / 60); if (done) return done; } return null; };
    expect(hold(0, 0, 0.5)).toBeNull(); expect(hold(0, 0, 2)).toBe('ahead');
    expect(hold(3, 0, 3)).toBeNull(); expect(hold(-25, 0, 3)).toBeNull(); expect(hold(10, 20, 3)).toBeNull();
    // Still turning: it waits until the head rests.
    for (let a = 5; a < 26; a += 0.2) expect(c.next({ yaw: a, pitch: 0 }, 1 / 60)).toBeNull();
    expect(hold(26, 2, 2)).toBe('left'); expect(c.reach).toBeNull();
    expect(hold(-33, 0, 2)).toBe('right'); expect(hold(0, 8, 2)).toBe('up'); expect(hold(0, -18, 2)).toBe('down');
    // Eight degrees up are too few to work with.
    expect(c.reach).toEqual({ left: 26, right: 33, up: 12, down: 18 });
  });
  it('counts from where the head rested ahead', () => {
    const c = new Calibration(); for (let i = 0; i < 90 && !c.next({ yaw: 6, pitch: -5 }, 1 / 60); i++);
    for (let i = 0; i < 90 && !c.next({ yaw: 32, pitch: -5 }, 1 / 60); i++);
    for (let i = 0; i < 90 && !c.next({ yaw: -18, pitch: -5 }, 1 / 60); i++);
    for (let i = 0; i < 90 && !c.next({ yaw: 6, pitch: 12 }, 1 / 60); i++);
    for (let i = 0; i < 90 && !c.next({ yaw: 6, pitch: -21 }, 1 / 60); i++);
    expect(c.reach).toEqual({ left: 26, right: 24, up: 17, down: 16 });
  });
  it('starts the wait again when the face is lost', () => {
    const c = new Calibration(); for (let i = 0; i < 50; i++) c.next({ yaw: 0, pitch: 0 }, 1 / 60);
    c.next(null, 1 / 60); expect(c.held).toBe(0);
  });
  it('reads a kept reach, and nothing from a broken one', () => {
    expect(readReach(JSON.stringify(USUAL))).toEqual(USUAL); expect(readReach('{"left":1,"right":99,"up":20,"down":20}')).toEqual({ left: 18, right: 50, up: 20, down: 20 });
    for (const bad of [null, '', 'null', '{', '3', '{"left":20}']) expect(readReach(bad)).toBeNull();
  });
});

describe('the pilot\'s head with tracking', () => {
  const guided = (away: { yaw?: number; pitch?: number; roll?: number; x?: number; y?: number; z?: number }, look: 'front' | 'left' = 'front') => {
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
  it('tilts to the left shoulder, taking the eye that way, and comes back', () => {
    const h = guided({ roll: 0.4 }), up = rotate(h.q, v3(0, 1, 0));
    expect(up.x).toBeCloseTo(-Math.sin(0.4), 2); expect(h.lean.x).toBeLessThan(-0.03); expect(h.away).toBeCloseTo(0); expect(h.resting).toBe(false);
    h.guide(null); for (let i = 0; i < 240; i++) h.turn('front', 1 / 60);
    expect(h.resting).toBe(true);
  });
  it('leans without turning, and never far enough to leave the seat', () => {
    const h = guided({ x: 0.12, y: 0.05, z: -0.12 }), l = h.lean;
    expect(l.x).toBeCloseTo(0.12); expect(l.z).toBeCloseTo(-0.12); expect(h.away).toBeCloseTo(0);
    for (const yaw of [-2, -1, 0, 1, 2]) for (const pitch of [-1.2, 0, 1]) for (const roll of [-0.52, 0, 0.52]) for (const x of [-0.18, 0.18]) { const e = guided({ yaw, pitch, roll, x, z: 0.04 }).lean; expect(Math.abs(e.x)).toBeLessThan(0.33); expect(e.z).toBeLessThan(0.15); }
  });
  it('finds what a finger touches wherever the head is', () => {
    for (const away of [{}, { yaw: 0.35 }, { yaw: -0.3, pitch: -0.25, x: 0.1, y: -0.04 }, { x: -0.18, z: -0.12 }, { yaw: 0.3, roll: 0.4, x: 0.15 }]) {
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
