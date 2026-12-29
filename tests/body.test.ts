import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BONES, type Handling, type Limb, REST, SQUEEZE, bend, handles, joints, pose, read } from '../src/cockpit/body';
import PILOT from '../src/cockpit/pilot.json';
import { layout } from '../src/cockpit/layout';
import { Head } from '../src/cockpit/head';
import { BACK, DESK, FOCAL, LINER, PANEL, THROTTLE, toStage } from '../src/cockpit/seat';
import { type Vec3, len, rotate, v3 } from '../src/sim/math';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z), [, cy] = layout.hud.center;
/** The angle in the middle joint of a limb, in degrees: 180 is straight. */
const angle = ([a, m, b]: Limb) => { const u = sub(a, m), v = sub(b, m); return Math.acos((u.x * v.x + u.y * v.y + u.z * v.z) / len(u) / len(v)) * 180 / Math.PI; };
/** Every way to hold the controls, from one end to the other. */
const ALL: Handling[] = [-1, 0, 1].flatMap(pitch => [-1, 0, 1].flatMap(roll => [-1, 0, 1].flatMap(yaw => [0, 0.3, 0.6, 1].map(throttle => ({ pitch, roll, yaw, throttle })))));

const file = readFileSync('public/pilot/body.bin'), model = read(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer), { head } = model;
const trigger = { at: new THREE.Vector3(...head.extra.trigger), axis: new THREE.Vector3(...head.extra.trigger_axis) }, rest = pose(REST, 0, trigger);
/** Every point of the model for this way to hold the controls, moved as the graphics card does it. */
function points(h: Handling, visit: (p: Vec3, i: number) => void) {
  const now = pose(h, 0, trigger), move = BONES.map(b => now[b].clone().multiply(rest[b].clone().invert()).elements), at = (i: number, k: number) => head.low[k] + model.place[i * 4 + k] / 65535 * (head.high[k] - head.low[k]);
  for (let i = 0; i < head.points; i++) {
    const p = [at(i, 0), at(i, 1), at(i, 2)], q = [0, 0, 0];
    for (let j = 0; j < 4; j++) { const w = model.weight[i * 4 + j] / 255; if (!w) continue; const m = move[model.bone[i * 4 + j]]; for (let k = 0; k < 3; k++) q[k] += w * (m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]); }
    visit(v3(q[0], q[1], q[2]), i);
  }
}

describe('the pilot\'s own body', () => {
  it('keeps the length of its bones, and bends towards the given side', () => {
    const a = v3(0, 0, 0), b = v3(0.3, -0.1, -0.2), m = bend(a, b, 0.27, 0.25, v3(0, -1, 0));
    expect(len(sub(m, a))).toBeCloseTo(0.27); expect(len(sub(b, m))).toBeCloseTo(0.25);
    expect(m.y).toBeLessThan(-0.05);
    for (const h of ALL) {
      const { arms, legs } = joints(h);
      for (const [r, j, e] of arms) { expect(len(sub(j, r))).toBeCloseTo(PILOT.upper); expect(len(sub(e, j))).toBeCloseTo(PILOT.fore); }
      for (const [r, j, e] of legs) { expect(len(sub(j, r))).toBeCloseTo(PILOT.thigh); expect(len(sub(e, j))).toBeCloseTo(PILOT.shin); }
    }
  });
  it('has the proportions of a grown person', () => {
    // Each bone gives the height of its owner. They must all belong to about the same person.
    const tall = [PILOT.upper / 0.186, PILOT.fore / 0.146, PILOT.thigh / 0.245, PILOT.shin / 0.246];
    for (const t of tall) { expect(t).toBeGreaterThan(1.68); expect(t).toBeLessThan(1.88); }
    const { arms: [[l], [r]], legs: [, [hip]] } = joints(REST), trunk = r.y - hip.y;
    expect(r.x - l.x).toBeGreaterThan(0.34); expect(r.x - l.x).toBeLessThan(0.42);
    expect(trunk).toBeGreaterThan(0.37); expect(trunk).toBeLessThan(0.5);
  });
  it('never bends a joint further than a person can', () => {
    for (const h of ALL) {
      const { arms, legs } = joints(h);
      for (const a of arms) { expect(angle(a)).toBeGreaterThan(45); expect(angle(a)).toBeLessThan(160); }
      for (const l of legs) { expect(angle(l)).toBeGreaterThan(90); expect(angle(l)).toBeLessThan(150); }
    }
  });
  it('has room for its elbows', () => {
    for (const h of ALL) for (const [, e] of joints(h).arms) {
      expect(Math.abs(e.x) + 0.05).toBeLessThan(LINER.at(-1)![0] + 0.01);
      // Above the console, or beside it, and in front of the wall behind the seat
      if (Math.abs(e.x) > DESK.x - DESK.w / 2 + 0.03) expect(e.y).toBeGreaterThan(DESK.y + 0.02);
      expect(e.z).toBeLessThan(0.3);
    }
  });
  it('is sculpted for the pose it has in the game', () => {
    // If this fails, run tools/pilot/build.sh.
    const { about: _, ...numbers } = PILOT;
    expect(head.made).toEqual({ ...numbers, throttle: [-DESK.x, DESK.y, THROTTLE.idle, THROTTLE.full] });
    expect(model.index.reduce((a, b) => Math.max(a, b), 0)).toBeLessThan(head.points);
    for (let i = 0; i < head.points; i++) expect(model.weight[i * 4] + model.weight[i * 4 + 1] + model.weight[i * 4 + 2] + model.weight[i * 4 + 3]).toBe(255);
  });
  it('closes its finger on the trigger when firing', () => {
    // The blade of the trigger, on the stick
    const blade = new THREE.Vector3(0, 0.245, -0.036).applyMatrix4(handles(REST).stick), close = pose(REST, SQUEEZE, trigger).trigger.multiply(rest.trigger.clone().invert()), finger = BONES.indexOf('trigger');
    let far = 0, nearer = 0;
    for (let i = 0; i < head.points; i++) if (model.bone[i * 4] === finger && model.weight[i * 4] > 250) {
      const p = new THREE.Vector3(...[0, 1, 2].map(k => head.low[k] + model.place[i * 4 + k] / 65535 * (head.high[k] - head.low[k])) as [number, number, number]), away = p.distanceTo(trigger.at);
      if (away > far) { far = away; nearer = p.distanceTo(blade) - p.clone().applyMatrix4(close).distanceTo(blade); }
    }
    expect(nearer).toBeGreaterThan(0.001); expect(nearer).toBeLessThan(0.006);
  });
  it('rests its right arm over the thigh, never in it', () => {
    const main = (i: number) => BONES[model.bone[i * 4]];
    for (const h of ALL.filter(a => a.throttle === 0.6)) {
      const [hip, knee] = joints(h).legs[1], d = sub(knee, hip), long = len(d), a = new THREE.Vector3(d.x, d.y, d.z).divideScalar(long), u = new THREE.Vector3(1, 0, 0).addScaledVector(a, -a.x).normalize(), w = a.clone().cross(u);
      // The thigh as a tube: how thick it is for each stretch along it and each side of it
      const spot = (p: Vec3) => { const q = new THREE.Vector3(p.x - hip.x, p.y - hip.y, p.z - hip.z), s = q.dot(a), x = q.dot(u), y = q.dot(w); return { s, r: Math.hypot(x, y), key: Math.floor(s / 0.02) * 100 + Math.floor((Math.atan2(y, x) + Math.PI) / 0.2) }; };
      const thick = new Map<number, number[]>(), arm: Vec3[] = [];
      points(h, (p, i) => {
        const b = main(i);
        if (b === 'thighR') { const { s, r, key } = spot(p); if (s > 0 && s < long) thick.set(key, [...thick.get(key) ?? [], r]); }
        else if (b === 'upperR' || b === 'foreR' || b === 'handR' || b === 'trigger') arm.push(p);
      });
      let deep = 0;
      for (const p of arm) { const { s, r, key } = spot(p), t = thick.get(key); if (t && s > 0 && s < long) deep = Math.max(deep, t.reduce((x, y) => x + y) / t.length - r); }
      // Cloth on cloth gives a little.
      expect(deep, JSON.stringify(h)).toBeLessThan(0.012);
    }
  });
  it('never shows the pilot the own neck, wherever the head turns', () => {
    // The end of the collar, where the head would be
    const neck: Vec3[] = []; points(REST, (p, i) => { if (BONES[model.bone[i * 4]] === 'torso' && p.y > -0.205 && Math.hypot(p.x, p.z - 0.105) < 0.075) neck.push(p); });
    expect(neck.length).toBeGreaterThan(50);
    const check = (head: Head, what: string) => {
      const { q, lean } = head, back = { x: -q.x, y: -q.y, z: -q.z, w: q.w }, f = FOCAL * head.zoom, cy2 = head.middle(cy); let seen = 0;
      for (const p of neck) { const v = rotate(back, sub(p, lean)); if (v.z > -0.03) continue; const x = 960 - f * v.x / v.z, y = cy2 + f * v.y / v.z; if (x > 0 && x < 1920 && y > 0 && y < 1080) seen++; }
      expect(seen, what).toBe(0);
    };
    for (const sitting of [true, false]) for (const look of ['front', 'left', 'right', 'rear', 'down'] as const) for (let yaw = -150; yaw <= 150; yaw += 10) for (let pitch = -90; pitch <= 80; pitch += 10) {
      const head = new Head(); head.back = sitting; head.turn(look, 1 / 60, true);
      head.drag(yaw * Math.PI / 180 - head.pose.yaw, pitch * Math.PI / 180 - head.pose.pitch);
      for (let i = 0; i < 60; i++) head.turn(look, 1 / 30);
      check(head, `${look} ${yaw} ${pitch}`);
    }
  });
  it('stays out of the forward view, leaning forward or sitting back', () => {
    const [w, high] = [1920, 1080];
    for (const h of [REST, ...ALL.filter(a => a.pitch && a.roll && a.yaw && (a.throttle === 0 || a.throttle === 1))]) {
      let seen = 0;
      points(h, p => {
        // Behind the eye, or behind the instrument panel, where only the tips of the boots go
        if (p.z > -0.02 || p.z < PANEL.z) return;
        const [x, y] = toStage(p), bx = w / 2 + (x - w / 2) * BACK.zoom, by = BACK.middle + (y - cy) * BACK.zoom;
        if ((x > 0 && x < w && y < high) || (bx > 0 && bx < w && by < high)) seen++;
      });
      expect(seen).toBe(0);
    }
  });
});
