import { describe, expect, it } from 'vitest';
import { Head, turned } from '../src/cockpit/head';
import { displayBox, layout } from '../src/cockpit/layout';
import { BACK, FOCAL, SCREEN, onPanel, toStage } from '../src/cockpit/seat';
import { rotate, v3 } from '../src/sim/math';

const DT = 1 / 60, [cx, cy] = layout.hud.center;
const sit = (back: boolean, h = new Head()) => { h.back = back; for (let t = 0; t < 2; t += DT) h.turn('front', DT); return h; };
/** Where a point of the cockpit is on the stage, for this head. */
const seen = (h: Head, p: [number, number]) => [cx + (p[0] - cx) * h.zoom, h.middle(cy) + (p[1] - cy) * h.zoom];

describe('sitting back', () => {
  it('eases to a wider view and back to exactly the usual one', () => {
    const h = sit(true);
    expect(h.zoom).toBe(BACK.zoom); expect(h.middle(cy)).toBeCloseTo(BACK.middle); expect(h.resting).toBe(true);
    sit(false, h);
    expect(h.zoom).toBe(1); expect(h.middle(cy)).toBe(cy); expect(h.resting).toBe(true);
  });
  it('stays while looking around', () => {
    const h = sit(true);
    for (const look of ['left', 'rear', 'front'] as const) { for (let i = 0; i < 90; i++) h.turn(look, DT); expect(h.zoom).toBe(BACK.zoom); }
  });
  it('keeps the head-up display on the world', () => {
    const h = sit(true); Object.assign(h.pose, { yaw: 0.2, pitch: -0.05 });
    const now = h.middle(cy), f = FOCAL * h.zoom, m = turned(h.q, FOCAL, cx, cy, now, f).slice(9, -1).split(',').map(Number), q = h.q;
    for (const [x, y] of [[960, 270], [700, 420], [1200, 100]]) {
      const w = m[3] * x + m[7] * y + m[15], v = rotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, v3((x - cx) / FOCAL, (cy - y) / FOCAL, -1));
      expect((m[0] * x + m[4] * y + m[12]) / w).toBeCloseTo(cx - f * v.x / v.z, 1);
      expect((m[1] * x + m[5] * y + m[13]) / w).toBeCloseTo(now + f * v.y / v.z, 1);
    }
  });
  it('shows the whole panel with room around it, and text that can be read', () => {
    const h = sit(true), [left, right] = [-0.5, 0.5].map(k => seen(h, toStage(onPanel(k * SCREEN.w, SCREEN.down)))[0]);
    expect(seen(h, toStage(onPanel(0, SCREEN.down + SCREEN.h / 2)))[1]).toBeLessThan(1000);
    // The usual 20 pixel lettering of the main display, in a 1440x900 window, whose picture is 810 lines high
    const scale = (right - left) / displayBox(layout.display.path).w;
    expect(20 * scale * 810 / 1080).toBeGreaterThan(10.5);
  });
});
