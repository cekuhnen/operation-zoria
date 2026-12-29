import { beforeAll, describe, expect, it } from 'vitest';
import { STEP } from '../src/sim/flight';
import { len, v3 } from '../src/sim/math';
import { groundHeight } from '../src/sim/terrain';
import { Unit } from '../src/sim/unmanned';
import { type Loss, type Wreck, fall, wreckOf } from '../src/sim/wreck';
import { useRegion } from './heights';

beforeAll(() => useRegion('odesa'));
const LEVEL = { x: 0, y: 0, z: 0, w: 1 };
/** Shot down in level flight this high above the ground. Every step of the way down. */
function path(kind: Wreck['kind'], how: Loss, speed: number, height = 160) {
  const w = wreckOf({ key: 'x', kind, frame: new Unit('drone'), pos: v3(0, groundHeight(0, 0) + height, 0), vel: v3(0, 0, -speed), att: LEVEL, bank: 0, how, side: 1, size: 14 });
  const out: { t: number; v: number; drop: number; steep: number }[] = [], top = w.pos.y;
  for (let t = STEP; t < 120; t += STEP) { const down = fall(w, STEP); out.push({ t, v: len(w.vel), drop: top - w.pos.y, steep: Math.atan2(-w.vel.y, Math.hypot(w.vel.x, w.vel.z)) * 57.3 }); if (down) break; }
  return { w, out, at: (t: number) => out[Math.min(out.length - 1, Math.round(t / STEP))], slowest: Math.min(...out.map(o => o.v)), last: out.at(-1)! };
}
const KINDS = [['drone', 50], ['decoy', 50], ['jet', 100], ['cruise', 195], ['su35', 230]] as const;

describe('what was shot down', () => {
  it('never stops in the air', () => {
    for (const [kind, speed] of KINDS) for (const how of ['engine', 'guidance', 'break'] as const) {
      const p = path(kind, how, speed);
      if (process.env.SHOW) console.log(kind, how, [1, 2, 3, 5, 7, 9, 12].map(t => `${t}s ${p.at(t).v.toFixed()}m/s ${p.at(t).drop.toFixed()}m ${p.at(t).steep.toFixed()}°`).join(' | '), `end ${p.last.t.toFixed(1)}s`);
      expect(p.w.down, `${kind} ${how}`).toBe(true);
      expect(p.slowest, `${kind} ${how}`).toBeGreaterThan(speed * 0.8);
    }
  });
  it('flies on almost level for seconds without its engine, then comes down at a slant', () => {
    const p = path('drone', 'engine', 50);
    expect(p.at(3).drop).toBeLessThan(12);
    expect(p.last.t).toBeGreaterThan(8); expect(p.last.t).toBeLessThan(25);
    expect(p.last.steep).toBeGreaterThan(25); expect(p.last.steep).toBeLessThan(60);
  });
  it('dives and rolls with a broken wing, faster than it flew', () => {
    const p = path('drone', 'break', 50, 300);
    expect(Math.abs(p.w.bank)).toBeGreaterThan(Math.PI * 2);
    expect(p.last.v).toBeGreaterThan(55);
    expect(p.last.steep).toBeGreaterThan(40);
  });
});
