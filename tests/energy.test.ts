import { beforeAll, describe, expect, it } from 'vitest';
import { Duel } from '../src/sim/duel';
import { STEP, createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { AIR, type Missile, SAM, SEEKERS, type Seeker, Weapons, carries, flyMissile, running } from '../src/sim/weapons';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const H = 6000;
const missile = (z = 0, speed = 255): Missile => ({ id: 1, age: 0, target: 0, spent: false, trail: [], pos: v3(0, H, z), vel: v3(0, 0, -speed) });
/** Does it catch a fighter `range` ahead that comes closer at `vz`, and turns round and runs if it is warned? */
function catches(by: Seeker, range: number, vz: number, runs: boolean) {
  const m = missile(), t = { pos: v3(0, H, -range), vel: v3(0, 0, vz) }, away = running(-vz, Math.abs(vz));
  for (let i = 0; i < 60 * 70; i++) {
    if (runs) t.vel = v3(0, 0, -away(i * STEP));
    t.pos.z += t.vel.z * STEP;
    if (!flyMissile(m, t, by.turn, STEP, by)) return false;
    if (Math.abs(m.pos.z - t.pos.z) < 15) return true;
  }
  return false;
}
const jet = (h = H, speed = 230) => { const s = createFlight('air'); s.pos = v3(0, h, 0); s.vel = v3(0, 0, -speed); return s; };
const fighter = (range: number, vz: number, h = H) => ({ pos: v3(0, h, -range), vel: v3(0, 0, vz) });
const with_ = (kind: 'ir' | 'rdr') => { const w = new Weapons(loadout(4)); w.kind = kind; return w; };

describe('missile energy', () => {
  it('keeps its promise: inside the sure reach running does not help, well outside it does', () => {
    for (const kind of ['ir', 'rdr'] as const) for (const vz of [230, -230]) {
      const sure = with_(kind).sure(jet(), fighter(7000, vz))!;
      expect(catches(SEEKERS[kind], sure, vz, true), `${kind} ${vz} at ${sure}`).toBe(true);
      expect(catches(SEEKERS[kind], sure * 1.4, vz, true), `${kind} ${vz} beyond`).toBe(false);
    }
  });
  it('reaches a target that does not run from much further', () => {
    const w = with_('rdr'), t = fighter(20000, 230), sure = w.sure(jet(), t)!;
    expect(w.reach(jet(), t)![1]).toBeGreaterThan(sure * 1.4);
    expect(catches(SEEKERS.rdr, sure * 1.4, 230, false)).toBe(true);
  });
  it('goes further from high up, from a fast jet, and at something that comes closer', () => {
    const sure = (h: number, speed: number, vz: number) => with_('rdr').sure(jet(h, speed), fighter(9000, vz, h))!;
    expect(sure(9000, 230, -230)).toBeGreaterThan(sure(1000, 230, -230) * 1.2);
    expect(sure(H, 330, -230)).toBeGreaterThan(sure(H, 180, -230));
    expect(sure(H, 230, 230)).toBeGreaterThan(sure(H, 230, -230));
  });
  it('loses speed by turning, and ends when it is too slow', () => {
    const end = (turning: boolean) => {
      const m = missile(); let i = 0, at6 = 0;
      for (; i < 60 * 60; i++) { const t = { pos: v3(turning ? Math.sin(i / 60) * 3000 : 0, H, m.pos.z - 3000), vel: v3() }; if (!flyMissile(m, t, AIR.turn, STEP)) break; if (i === 360) at6 = Math.hypot(m.vel.x, m.vel.y, m.vel.z); }
      return { m, time: i / 60, at6 };
    };
    const a = end(false), b = end(true);
    expect([a.m.tired, b.m.tired]).toEqual([true, true]);
    expect(b.at6).toBeLessThan(a.at6 - 50); expect(b.time).toBeLessThan(a.time);
  });
  it('does not change weapons for the ground', () => {
    for (const k of ['ag', 'arm', 'asm', 'gbu', 'sdb', 'mk'] as const) expect(SEEKERS[k].energy).toBeUndefined();
    expect(with_('ir').sure(jet(), { ...fighter(3000, 0), is: 'ground' })).toBeNull();
  });
  it('says LONG SHOT until the target cannot get away', () => {
    const say = (range: number) => { const w = with_('ir'), s = jet(), t = fighter(range, 230); w.offer = () => {}; for (let i = 0; i < 120; i++) w.step(s, [t], 0, STEP); return w.status(s, t, 0); };
    expect([say(7800), say(4000)]).toEqual(['LONG SHOT', 'LOCK']);
  });
});

describe('running from missiles', () => {
  /** A heat seeker `range` behind you, just launched. */
  const hunted = (range: number, runs: boolean, speed = 300) => {
    const m = new Duel(1), s = jet(H, speed); m.fighters.forEach(b => { b.gone = 'left'; }); m.phase = 'home';
    m.missiles.push(missile(range)); const said = m.threats(s)[0].outrun, advice = m.alert(s);
    for (let i = 0; i < 60 * 60 && m.missiles.some(x => !x.spent) && !m.struck; i++) { if (runs) s.pos.z -= speed * STEP; m.step(s, STEP); }
    return { said, advice, struck: m.struck, log: m.log };
  };
  it('works from far away, and the display says so', () => {
    const far = hunted(6400, true), near = hunted(2500, true);
    expect([far.said, far.struck]).toEqual([true, 0]); expect(far.advice).toMatch(/keep straight on/); expect(near.advice).toMatch(/Turn hard/); expect(far.log).toContain('Outran a missile');
    expect([near.said, near.struck]).toEqual([false, 1]);
  });
  it('an air defence missile carries further than a heat seeker', () => {
    expect(carries(SAM, 90, 0, 200, 3000, () => 0)).toBeGreaterThan(carries(AIR, 90, 0, 200, 3000, () => 0));
  });
  it('is what a warned fighter does on Pilot, but not on Cadet', () => {
    for (const [level, plan] of [['pilot', true], ['cadet', false]] as const) {
      const m = new Duel(3, loadout(4), level), s = jet(), b = m.fighters[0]; m.fighters.length = 1; let ran = false;
      Object.assign(b, { pos: v3(0, H, -20000), vel: v3(0, 0, 230) });
      m.weapons.flying.push({ ...missile(), kind: 'rdr' }); m.weapons.tracks[0] = { pos: b.pos, vel: b.vel, age: 0 };
      for (let i = 0; i < 300; i++) { m.step(s, STEP); ran ||= b.plan === 'run'; }
      expect(ran).toBe(plan);
    }
  });
});
