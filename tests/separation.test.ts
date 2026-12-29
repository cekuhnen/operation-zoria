import { beforeAll, describe, expect, it } from 'vitest';
import { STEP, axes, createFlight, step } from '../src/sim/flight';
import { RAILS, type Store } from '../src/sim/loadout';
import { type Vec3, dot, len, v3 } from '../src/sim/math';
import { SEEKERS, Weapons } from '../src/sim/weapons';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const CARRIED: [Store, number[]][] = [['ir', [2, 3, 4, 5, 6, 7]], ['rdr', [0, 1, 2, 3, 4, 5]], ['ag', [2, 3, 4, 5]], ['arm', [2, 3, 4, 5]], ['asm', [2, 3, 4, 5]]];
const STICKS = { level: [0, 0], pull: [1, 0], push: [-1, 0], left: [0, -1], right: [0, 1] };

/** Launch from one station at a target `side` and `high` radians off the nose. How far ahead of the jet's middle the missile is when it first bends, and the smallest gap to the jet's skin. */
function leave(kind: Store, rail: number, side: number, high: number, [pitch, roll]: number[]) {
  const s = createFlight('air'); s.pos = v3(0, 4000, 0);
  const w = new Weapons({ rails: RAILS.map((_, i) => i === rail ? kind : null), pod: false }), far = SEEKERS[kind].max * 0.5;
  const c = { pitch, roll, yaw: 0, throttle: 0.8 } as unknown as Parameters<typeof step>[1];
  const { right, up, fwd } = axes(s.att), at = (o: Vec3) => v3(dot(o, axes(s.att).right), dot(o, axes(s.att).up), dot(o, axes(s.att).fwd));
  const x = Math.sin(side) * Math.cos(high) * far, y = Math.sin(high) * far, z = Math.cos(side) * Math.cos(high) * far;
  const pos = v3(s.pos.x + right.x * x + up.x * y + fwd.x * z, s.pos.y + right.y * x + up.y * y + fwd.y * z, s.pos.z + right.z * x + up.z * y + fwd.z * z);
  const t = { pos, vel: v3(), ...(kind === 'ir' || kind === 'rdr' ? {} : { is: kind === 'asm' ? 'ship' as const : 'ground' as const, emits: kind === 'arm' }) };
  w.kind = kind; w.lock = 1; w.tracks[0] = { pos, vel: v3(), age: 0 } as never;
  expect(w.launch(s, 0)).toBe(true);
  const m = w.flying[0], start = { ...m.vel };
  let bent = Infinity, gap = Infinity;
  for (let i = 0; i < 90; i++) {
    step(s, { ...c }); w.step(s, [t], 0, STEP);
    const p = at(sub(m.pos, s.pos));
    if (bent === Infinity && dot(m.vel, start) / len(m.vel) / len(start) < Math.cos(0.004)) bent = p.z;
    // Its body, 1.5 m either way, against the fuselage in front of the wings: 8 m long, 0.9 m round.
    for (const o of [-1.5, 0, 1.5]) if (p.z + o > 1 && p.z + o < 8.5) gap = Math.min(gap, Math.hypot(p.x, p.y) - 0.9);
  }
  return { bent, gap };
}

describe('a missile leaves the jet', () => {
  it('flies straight until it is well clear, whatever the stick does and wherever the target is', () => {
    for (const [kind, rails] of CARRIED) {
      let bent = Infinity, gap = Infinity;
      for (const r of rails) for (const a of [-0.8, 0, 0.8]) for (const b of [-0.8, 0, 0.8]) for (const c of Object.values(STICKS)) {
        const q = leave(kind, r, a * SEEKERS[kind].cone, b * SEEKERS[kind].cone, c);
        bent = Math.min(bent, q.bent); gap = Math.min(gap, q.gap);
      }
      console.log(`${kind} bends ${bent.toFixed(1)} m ahead, gap ${gap.toFixed(2)} m`);
      expect(bent, `${kind} bends`).toBeGreaterThan(25);
      expect(gap, `${kind} gap`).toBeGreaterThan(0.3);
    }
  });
});
