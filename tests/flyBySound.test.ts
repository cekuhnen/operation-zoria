import { describe, expect, it } from 'vitest';
import { type Heard, Passing, around } from '../src/audio/passing';
import { v3 } from '../src/sim/math';

const DT = 1 / 60, SIDE = 29;
/** Fly straight past at this speed. The camera goes ahead again as in the game, unless `stay`. */
function fly(speed: number, seconds: number, stay = false) {
  const pass = new Passing(), out: (Heard & { t: number; x: number; total: number })[] = [];
  let ear = 260;
  for (let t = 0; t < seconds; t += DT) {
    const x = speed * t;
    if (!stay && Math.hypot(ear - x, SIDE) > 420) ear = x + 260;
    const h = pass.hear(t, v3(x, 1000, 0), v3(speed, 0, 0), v3(ear, 1000, SIDE));
    out.push({ ...h, t, x: x - ear, total: h.gas + h.spool });
  }
  return out;
}

describe('a jet that flies past', () => {
  it('roars behind and sings ahead', () => {
    const ahead = around(100, 1, 250), behind = around(100, -1, 250);
    expect(behind.gas).toBeGreaterThan(4 * ahead.gas);
    expect(ahead.spool).toBeGreaterThan(4 * behind.spool);
  });
  it('is loudest just after it has passed, never before', () => {
    for (const speed of [120, 200, 250, 300]) {
      const top = fly(speed, 500 / speed, true).reduce((a, b) => b.gas > a.gas ? b : a);
      expect(top.x, `${speed}`).toBeGreaterThan(0);
      expect(top.x, `${speed}`).toBeLessThan(110);
      expect(top.gas, `${speed}`).toBeGreaterThan(0.6);
    }
  });
  it('changes its pitch once, downwards, and not like a siren', () => {
    const p = fly(250, 2.6, true).map(h => h.pitch);
    for (let i = 1; i < p.length; i++) expect(p[i]).toBeLessThanOrEqual(p[i - 1] + 1e-6);
    expect(p[0] / p.at(-1)!).toBeGreaterThan(1.2);
    expect(p[0] / p.at(-1)!).toBeLessThan(1.6);
  });
  it('is silent at the moment the pitch goes back up for a new place of the camera', () => {
    for (const speed of [150, 250, 320]) {
      const all = fly(speed, 12);
      let back = 0;
      for (let i = 1; i < all.length; i++) if (all[i].pitch > all[i - 1].pitch + 0.05) { back++; expect(all[i].total, `${speed}`).toBeLessThan(0.03); }
      expect(back, `${speed}`).toBeGreaterThan(0);
    }
  });
  it('never jumps in loudness', () => {
    const all = fly(250, 12);
    for (let i = 1; i < all.length; i++) expect(Math.abs(all[i].gas - all[i - 1].gas)).toBeLessThan(0.16);
  });
  it('is not heard before it arrives when it is faster than sound', () => {
    for (const h of fly(400, 1.2, true)) if (h.x < 0) expect(h.total).toBe(0);
  });
  it('sounds steady to someone who stands beside a jet that stands still', () => {
    const pass = new Passing();
    for (let t = 0; t < 1; t += DT) expect(pass.hear(t, v3(), v3(), v3(30, 0, 0)).pitch).toBe(1);
  });
});
