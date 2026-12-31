import { beforeAll, describe, expect, it } from 'vitest';
import { type Part, inside } from '../src/sim/airframe';
import { BearHunt } from '../src/sim/bearHunt';
import { bomberAttitude, bomberVelocity, createBomber } from '../src/sim/bomber';
import { STEP, createFlight } from '../src/sim/flight';
import { standardLoad } from '../src/sim/loadout';
import { type Vec3, len, norm, scale, v3 } from '../src/sim/math';
import { EXHAUSTS, clearance } from '../src/sim/outline';
import { BEAR, airframe, batter, outlineOf, running } from '../src/sim/tu95';
import { HOMING, type Hit, type Missile, type Target, Weapons } from '../src/sim/weapons';
import { useRegion } from './heights';

type Bear = { b: ReturnType<typeof createBomber>; f: ReturnType<typeof airframe> };
const fresh = (): Bear => ({ b: createBomber(v3(0, 5000, 0), 0, BEAR.speed), f: airframe() });
/** A missile that comes from there: the angle round the bomber, 0 from behind, and how far above. */
const incoming = (kind: 'ir' | 'rdr', pos: Vec3, angle: number, up: number, id: number): Missile => {
  const from = v3(Math.sin(angle) * 3500, up * 3500, Math.cos(angle) * 3500);
  return { id, age: 3, target: 0, spent: false, kind, pair: true, trail: [], pos: v3(pos.x + from.x, pos.y + from.y, pos.z + from.z), vel: scale(norm(scale(from, -1)), 900) };
};
/** Flies one at the bomber until it goes off. `at`: where, as the bomber sees it. */
function shoot({ b, f }: Bear, kind: 'ir' | 'rdr', angle: number, up = 0.1, id = 0) {
  const w = new Weapons(), s = createFlight('air'), t: Target & { frame: typeof f } = { pos: b.pos, vel: bomberVelocity(b), reach: 13, frame: f, outline: outlineOf(b) };
  s.pos = v3(0, 9000, 0); w.flying.push(incoming(kind, b.pos, angle, up, id));
  let hit: Hit | undefined;
  for (let i = 0; i < 600 && !hit; i++) { b.pos.z -= BEAR.speed * STEP; hit = w.step(s, [t], 0, STEP)[0]; }
  if (!hit) throw new Error('it missed');
  return { hit, w, at: inside(bomberAttitude(b), hit.off!), worse: batter(f, bomberAttitude(b), t.vel, hit, (id % 5) / 4) };
}
const ANGLES = Array.from({ length: 24 }, (_, i) => i / 24 * Math.PI * 2);

describe('a radar missile at the Tu-95', () => {
  it('goes off beside the skin, not inside and not at the middle', () => {
    const shots = ANGLES.map((a, i) => shoot(fresh(), 'rdr', a, 0.1, i));
    // One that only passes by goes off where it is nearest, which may be a little further out.
    for (const { at } of shots) { expect(clearance(at)).toBeGreaterThan(0.5); expect(clearance(at)).toBeLessThan(HOMING.near + 2); }
    expect(shots.filter(s => clearance(s.at) <= HOMING.near).length).toBeGreaterThan(shots.length * 0.8);
    expect(shots.filter(s => len(s.at) > 9).length).toBeGreaterThan(shots.length / 2);
  });
  it('damages more than the fuselage: both wings and the tail as well', () => {
    const hurt = new Map<Part, number>();
    for (let n = 0; n < 4; n++) ANGLES.forEach((a, i) => { const t = fresh(); shoot(t, 'rdr', a + n * 0.05, 0.1 - n * 0.08, i + n * 24); for (const p of t.f.plan) if (t.f.condition(p.part) < 0.8) hurt.set(p.part, (hurt.get(p.part) ?? 0) + 1); });
    for (const p of ['fuselage', 'left', 'right', 'tail'] as const) expect(hurt.get(p) ?? 0, p).toBeGreaterThan(4);
    expect(hurt.get('fuselage')!).toBeLessThan(80);
  });
  it('throws splinters at the side it went off on', () => {
    const hit = (off: Vec3) => { const f = airframe(); batter(f, { x: 0, y: 0, z: 0, w: 1 }, v3(0, 0, -200), { target: 0, by: 'missile', kind: 'rdr', pos: v3(), off, way: v3(0, 0, -700) }, 0.5); return f; };
    const left = hit(v3(-19, 3, 8)), right = hit(v3(19, 3, 8));
    expect(left.condition('left')).toBeLessThan(0.65); expect(left.condition('right')).toBe(1); expect(right.condition('right')).toBeLessThan(0.65); expect(right.condition('left')).toBe(1);
    expect(left.marks.length).toBeGreaterThan(5); expect(left.marks.length).toBeLessThanOrEqual(BEAR.torn); expect(left.marks.filter(m => m.at.x < -8).length).toBeGreaterThan(left.marks.length * 0.7); expect(left.marks.some(m => m.at.x > 3)).toBe(false);
  });
});

describe('a heat seeker at the Tu-95', () => {
  it('flies to an engine from every side, breaks it, and leaves the fuselage alone', () => {
    const met = new Set<Part>();
    for (const up of [0.15, -0.15]) ANGLES.forEach((a, i) => {
      const t = fresh(), { at } = shoot(t, 'ir', a, up, i), near = [...EXHAUSTS].sort((p, q) => len(v3(p.at.x - at.x, p.at.y - at.y, p.at.z - at.z)) - len(v3(q.at.x - at.x, q.at.y - at.y, q.at.z - at.z)))[0];
      expect(len(v3(near.at.x - at.x, near.at.y - at.y, near.at.z - at.z))).toBeLessThan(5);
      expect(t.f.state(near.part)).toBe(2); expect(running(t.f)).toBe(3); expect(t.f.state('fuselage')).toBe(0); met.add(near.part);
    });
    expect(met.size).toBe(4);
  });
  it('goes for one that still runs', () => {
    const t = fresh(); t.f.harm('engine', 1); t.f.harm('engine2', 1);
    for (let i = 0; i < 6; i++) { const { at } = shoot({ b: createBomber(v3(0, 5000, 0), 0, BEAR.speed), f: t.f }, 'ir', -0.6, 0.1, i); expect(at.x).toBeGreaterThan(3); if (running(t.f) < 2) break; }
    expect(running(t.f)).toBeLessThan(2);
  });
});

describe('both', () => {
  beforeAll(() => useRegion('lofoten'));
  it('need two to five, never only one', () => {
    for (const kind of ['ir', 'rdr'] as const) ANGLES.forEach((a, i) => {
      const t = fresh(); let n = 0;
      while (!t.f.lost && running(t.f) >= 2 && n < 9) shoot(t, kind, a, 0.1, i + n++ * 7);
      expect(n, `${kind} ${i}`).toBeGreaterThanOrEqual(2); expect(n, `${kind} ${i}`).toBeLessThanOrEqual(5);
    });
  });
  it('are seen to go off beside it, though it flies on', () => {
    for (const kind of ['ir', 'rdr'] as const) {
      const m = new BearHunt(4, standardLoad('bear')), s = createFlight('runway'); for (const b of m.fighters) b.gone = 'left';
      const a = Math.atan2(-m.bear.vel.x, -m.bear.vel.z), q = incoming(kind, m.bear.pos, a + 1, 0.1, 3); m['tried'].add(q.id); m.weapons.flying.push({ ...q, target: m.prize });
      let seen = null; for (let i = 0; i < 600 && !seen; i++) { m.step(s, STEP); seen = m.blasts[0] ?? null; }
      expect(seen, kind).not.toBeNull(); expect(m.bear.gone).toBe(''); expect(len(v3(seen!.pos.x - m.bear.pos.x, seen!.pos.y - m.bear.pos.y, seen!.pos.z - m.bear.pos.z))).toBeLessThan(35);
    }
  });
});
