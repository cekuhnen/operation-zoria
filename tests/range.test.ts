import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { STEP, axes, createFlight } from '../src/sim/flight';
import { DRILLS, DRILL_IDS, type DrillId, RANGE, Range } from '../src/sim/range';
import { LEVELS } from '../src/sim/levels';
import { len, v3 } from '../src/sim/math';
import { groundHeight } from '../src/sim/terrain';
import { GUN, type Hit } from '../src/sim/weapons';
import { useRegion } from './heights';

beforeAll(() => useRegion('gotland'));
const make = (drill: DrillId, level: 'cadet' | 'pilot' | 'veteran' = 'pilot') => { const s = createFlight('air'), m = new Range(drill, level, 7); m.place(s); return { s, m }; };
/** The jet hangs still in the air, unless it is moved. */
const run = (m: Range, s: ReturnType<typeof createFlight>, seconds: number, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { each?.(); s.time += STEP; m.step(s, STEP); } };
const strike = (m: Range, h: Partial<Hit> & { target: number }) => (m as unknown as { wound(h: Hit): void }).wound({ by: 'missile', kind: 'gbu', pos: v3(), off: v3(0, 0, 1), way: v3(0, 0, -200), ...h });
const targets = (m: Range) => (m as unknown as { alive(): ({ pos: { x: number; y: number; z: number } } | null)[] }).alive();

describe('the practice range', () => {
  it.each(DRILL_IDS)('%s: targets stand within reach, with weapons that fit them, and come again', drill => {
    const { s, m } = make(drill), first = m.left;
    expect(first).toBe(drill === 'fighters' ? LEVELS.pilot.foes : DRILLS[drill].what.length);
    expect(s.pos.y - groundHeight(s.pos.x, s.pos.z)).toBeGreaterThan(290);
    run(m, s, 0.1);
    const f = m.fix(s)!, w = m.weapons;
    expect(Math.hypot(f.pos.x - s.pos.x, f.pos.z - s.pos.z)).toBeLessThan(17000);
    // Ahead of the nose
    const { fwd } = axes(s.att);
    expect((f.pos.x - s.pos.x) * fwd.x + (f.pos.z - s.pos.z) * fwd.z).toBeGreaterThan(0);
    expect(w.suits(w.kind, m.aim!)).toBe(true);
    for (let n = 0; n < 40 && m.left; n++) targets(m).forEach((t, target) => { if (t) strike(m, { target, kind: m.surface ? 'gbu' : 'ir' }); });
    // A damaged fighter may be on its way home instead.
    run(m, s, 1);
    expect(m.left).toBe(0);
    expect(m.score).toBe(first);
    run(m, s, RANGE.again + 1);
    expect(m.left).toBe(first);
    expect(m.fix(s)).not.toBeNull();
  });
  it('never runs out of weapons, flares or fuel, and keeps the weapon you chose', () => {
    const { s, m } = make('bombs');
    run(m, s, 0.1);
    expect(m.weapons.choose('mk', m.aim)).toBe(true);
    for (let i = 0; i < 30; i++) { m.weapons.launch(s, m.selected); s.fuel = 10; m.drop(s); run(m, s, 0.5); expect(m.weapons.kind).toBe('mk'); }
    expect(m.weapons.used.missiles).toBe(30);
    expect(m.weapons.missiles).toBe(4);
    expect(m.flaresLeft).toBe(20);
    m.weapons.trigger = true;
    run(m, s, 20);
    expect(m.weapons.used.rounds).toBeGreaterThan(GUN.rounds * 3);
    expect(s.fuel).toBeGreaterThan(1000);
  });
  it('breaks nothing when you are hit, and puts you back in the air after a crash', () => {
    const { s, m } = make('defence');
    let struck = 0;
    const r = m.things.find(t => t.radar)!;
    // Sitting in view of the radar until its missiles arrive.
    run(m, s, 90, () => { const a = s.time * 0.05; s.pos = v3(r.pos.x + Math.cos(a) * 4000, r.pos.y + 1500, r.pos.z + Math.sin(a) * 4000); s.vel = v3(-Math.sin(a) * 200, 0, Math.cos(a) * 200); struck = m.struck; });
    expect(struck).toBeGreaterThan(0);
    expect(m.damage.whole).toBe(true);
    expect(s.crashed).toBeNull();
    s.pos.y = 0; s.vel = v3(); s.crashed = 'You flew into terrain';
    run(m, s, STEP);
    expect(s.crashed).toBeNull();
    expect(s.pos.y - groundHeight(s.pos.x, s.pos.z)).toBeGreaterThan(290);
    expect(len(s.vel)).toBeGreaterThan(150);
    expect(m.phase).toBe('fly');
  });
  it('has gunners in the tails of the bombers, who find you, hit you and break nothing', () => {
    const { s, m } = make('bombers'); m.things[1].gone = true;
    /** Hanging this far behind the first bomber, or beside it. */
    const hang = (behind: number, aside = 0) => () => { const b = m.things[0], v = b.vel, k = 1 / len(v); s.pos = v3(b.pos.x - v.x * k * behind - v.z * k * aside, b.pos.y, b.pos.z - v.z * k * behind + v.x * k * aside); s.vel = { ...v }; };
    let rounds = 0; const count = () => { rounds = Math.max(rounds, m.bullets.length); };
    run(m, s, 0.9, () => { hang(400)(); count(); }); expect(rounds).toBe(0); expect(m.alert(s)).toMatch(/^Tail gun!/);
    run(m, s, 20, () => { hang(400)(); count(); }); expect(rounds).toBeGreaterThan(3); expect(m.struck).toBeGreaterThan(0); expect(m.damage.whole).toBe(true);
    run(m, s, 3, hang(0, 600)); expect(m.bullets.length).toBe(0); expect(m.alert(s)).not.toMatch(/Tail gun/);
    m.things[0].frame.harm('guns', 1); rounds = 0; run(m, s, 5, () => { hang(400)(); count(); }); expect(rounds).toBe(0);
  });
  it('shoots a bomber down with the cannon without a fireball as large as the aircraft', () => {
    const { s, m } = make('bombers'); run(m, s, 0.1); m.things[0].frame.harm('left', 0.99);
    for (let i = 0; i < 6 && !m.things[0].gone; i++) (m as unknown as { batter(t: unknown, h: Hit): void }).batter(m.things[0], { target: 0, by: 'gun', pos: v3(), off: v3(), way: v3(0, -1, 0) }), m.things[0].frame.harm('left', 0.01);
    expect(m.things[0].gone).toBe(true); expect(Math.max(...m.blasts.map(b => b.size))).toBeLessThan(10);
    expect(len(v3(m.blasts[0].pos.x - m.things[0].pos.x, m.blasts[0].pos.y - m.things[0].pos.y, m.blasts[0].pos.z - m.things[0].pos.z))).toBeGreaterThan(10);
    expect(m.wrecks[0].frame.burning).toBe('engine');
  });
  it('lets the MiGs find you, fire at you and stay in the fight', () => {
    const { s, m } = make('fighters', 'veteran');
    let fired = 0;
    run(m, s, 240, () => { s.pos = v3(s.pos.x + s.vel.x * STEP, s.pos.y, s.pos.z + s.vel.z * STEP); const a = s.time * 0.05; s.vel = v3(Math.cos(a) * 200, 0, Math.sin(a) * 200); fired = Math.max(fired, m.missiles.length + m.bullets.length); });
    expect(fired).toBeGreaterThan(0);
    expect(m.left).toBe(2);
    expect(m.damage.whole).toBe(true);
  });
  it('goes through all drills in flight, and nothing chases the wrong target', () => {
    const { s, m } = make('fighters'), seen = new Set<DrillId>();
    for (let i = 0; i < DRILL_IDS.length; i++) {
      run(m, s, 1);
      seen.add(m.drill);
      m.weapons.launch(s, m.selected);
      m.cycle(s);
      expect(m.weapons.flying.every(x => x.target === -1)).toBe(true);
      expect(m.news).toContain(DRILLS[m.drill].name);
      const f = m.fix(s)!;
      expect(Math.hypot(f.pos.x - s.pos.x, f.pos.z - s.pos.z)).toBeLessThan(RANGE.keep + 2000);
    }
    expect(seen.size).toBe(DRILL_IDS.length);
    expect(m.drill).toBe('fighters');
  });
  it('keeps ships on open water, vehicles on dry land, and everything away from houses', () => {
    const file = readFileSync('public/terrain/gotland-houses.bin'), h = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    for (const drill of ['ships', 'tanks', 'bombs', 'defence'] as const) {
      const { s, m } = make(drill), at = m.things.map(t => ({ ...t.pos }));
      for (let k = 0; k < 12; k++) {
        for (const t of m.things) { const g = groundHeight(t.pos.x, t.pos.z); if (m.sea) expect(g).toBeLessThanOrEqual(0); else expect(g).toBeGreaterThan(5); }
        run(m, s, 60);
      }
      for (const p of at) {
        let near = Infinity;
        for (let j = 0; j < h.length; j += 2) near = Math.min(near, Math.hypot((h[j] & 0x3ffff) - 1e5 - p.x, (h[j + 1] & 0x3ffff) - 1e5 - p.z));
        expect(near, drill).toBeGreaterThan(drill === 'tanks' ? 690 : 1200);
      }
    }
  });
});
