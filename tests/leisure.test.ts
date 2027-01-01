import { describe, expect, it } from 'vitest';
import { Leisure } from '../src/render/leisure';

const run = (l: Leisure, fps: number, seconds: number) => { for (let t = 0; t < seconds; t += 1 / fps) l.step(1 / fps); return l; };
/** A computer that is fast without the extra and slow with it: how often is it tried, and how long is it slow in all? */
function struggle(l: Leisure, seconds: number) {
  let tries = 0, slow = 0, was = true;
  for (let t = 0; t < seconds;) { const dt = l.full ? 1 / 30 : 1 / 60; if (l.full) slow += dt; l.step(dt); t += dt; if (l.full && !was) tries++; was = l.full; }
  return { tries, slow };
}

// Patience and first wait as the game uses them.
for (const [what, patience, first] of [['mirrors', 2, 3], ['fine trees', 3.5, 8], ['fine shadows', 5, 5]] as const) describe(what, () => {
  const make = () => new Leisure(patience, first);
  it('are all drawn while the computer keeps up', () => {
    expect(run(make(), 60, 60).full).toBe(true);
    expect(run(make(), 120, 60).full).toBe(true);
  });
  it('do not mind a short stutter', () => {
    const l = make();
    for (let i = 0; i < 20; i++) { run(l, 12, 0.5); expect(l.full).toBe(true); run(l, 60, 2); }
  });
  it('are cut back on a slow computer, and stay so', () => {
    expect(run(make(), 25, patience + 1).full).toBe(false);
    expect(run(make(), 25, 60).full).toBe(false);
  });
  it('come back soon after the game lay behind another window, however often', () => {
    const l = make();
    for (let i = 0; i < 6; i++) { run(l, 15, 30); expect(l.full).toBe(false); run(l, 60, first + 1); expect(l.full).toBe(true); run(l, 60, 30); }
  });
  it('are tried less and less often where they are too much', () => {
    const { tries, slow } = struggle(make(), 1200);
    expect(tries).toBeGreaterThan(3); expect(tries).toBeLessThan(12);
    expect(slow).toBeLessThan(30);
  });
});

it('shadows that are too much do not keep the mirrors slow for long', () => {
  const mirrors = new Leisure(2, 3), shadows = new Leisure(5, 5);
  let both = 0;
  for (let t = 0; t < 1200;) { const dt = shadows.full ? 1 / 30 : 1 / 60; mirrors.step(dt); shadows.step(dt); t += dt; if (mirrors.full) both += dt; }
  expect(both / 1200).toBeGreaterThan(0.9);
});
