import { beforeAll, describe, expect, it } from 'vitest';
import { Duel } from '../src/sim/duel';
import { STEP, createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { shotWord } from '../src/cockpit/cockpit';
import { BearHunt } from '../src/sim/bearHunt';
import { outlineOf } from '../src/sim/tu95';
import { createBomber } from '../src/sim/bomber';
import { Unit } from '../src/sim/unmanned';
import { AIR, type Missile, SAM, SEEKERS, type Seeker, Weapons, carries, SWAP, flyMissile, running, steady } from '../src/sim/weapons';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const H = 6000;
const missile = (z = 0, speed = 255): Missile => ({ id: 1, age: 0, target: 0, spent: false, trail: [], pos: v3(0, H, z), vel: v3(0, 0, -speed) });
/** Does it catch a fighter `range` ahead that comes closer at `vz`, and turns round and runs if it is warned? */
function catches(by: Seeker, range: number, vz: number, runs: boolean, best = false) {
  const m = missile(), t = { pos: v3(0, H, -range), vel: v3(0, 0, vz) }, away = running(-vz, Math.abs(vz), best);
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

describe('what cannot run', () => {
  const bear = (range: number, vz: number) => ({ ...fighter(range, vz), outline: outlineOf(createBomber(v3(0, H, -range), vz > 0 ? Math.PI : 0, 200)) });
  const word = (kind: 'ir' | 'rdr', t: ReturnType<typeof fighter>) => { const w = with_(kind); w.offer = () => {}; w.lock = 1; w.tracks = [{ pos: t.pos, vel: t.vel, age: 0 }]; w.step(jet(4042, 316), [t], 0, STEP); return w.status(jet(4042, 316), t, 0); };
  it('a bomber is sure from further away than a fighter, and the missile keeps that promise', () => {
    for (const kind of ['ir', 'rdr'] as const) for (const vz of [200, -200]) {
      const sure = with_(kind).sure(jet(), bear(7000, vz))!;
      expect(sure, `${kind} ${vz}`).toBeGreaterThan(with_(kind).sure(jet(), fighter(7000, vz))! * 1.15);
      expect(catches(SEEKERS[kind], sure, vz, true, true), `${kind} ${vz} at ${sure}`).toBe(true);
    }
  });
  it('says LOCK for a Tu-95 at 5.6 km that flies away, and LONG SHOT for a fighter there', () => {
    const at = (t: ReturnType<typeof fighter>) => ({ ...t, pos: v3(0, 4000, t.pos.z) });
    expect([word('ir', at(bear(5600, -200))), word('ir', at(fighter(5600, -200)))]).toEqual(['LOCK', 'LONG SHOT']);
  });
  it('knows the bomber of a mission and a cruise missile, but takes a fighter for a fighter', () => {
    const m = new BearHunt(1);
    expect([steady(m.bear), steady({ ...fighter(5000, -195), unit: new Unit('cruise') } as never), steady(m.fighters[0])]).toEqual([true, true, false]);
  });
  it('names the missile where the word is about it', () => {
    expect(['LOCK', 'LONG SHOT', 'UNKNOWN', 'NO WEAPON', 'TURN'].map(w => shotWord('IR', w))).toEqual(['IR LOCK', 'IR LONG SHOT', 'UNKNOWN', 'NO WEAPON', 'TURN']);
  });
});

describe('which missile the game picks', () => {
  const big = (range: number, vz = -200) => ({ ...fighter(range, vz), outline: outlineOf(createBomber(v3(0, H, -range), vz > 0 ? Math.PI : 0, 200)) });
  const cruise = (range: number, vz = -195) => ({ ...fighter(range, vz), unit: new Unit('cruise') }), drone = (range: number, vz = -50) => ({ ...fighter(range, vz), unit: new Unit('drone') });
  /** Two radar missiles and two heat seekers. */
  const both = () => new Weapons({ ...loadout(4), rails: ['ir', 'rdr', 'rdr', 'ir'] });
  type Make = (range: number, vz?: number) => ReturnType<typeof fighter>;
  /** Flies from far to near, or back, and notes the missile and the word at each distance once the lock had time to settle. */
  const along = (make: Make, ranges: number[], { vz, track = 'radar', w = both() }: { vz?: number; track?: 'radar' | 'heat' | 'none'; w?: Weapons } = {}) => ranges.map(range => {
    const s = jet(), t = make(range, vz);
    w.tracks = track === 'none' ? [null] : [{ pos: t.pos, vel: t.vel, age: 0, ...(track === 'heat' ? { ir: true } : {}) }];
    for (let i = 0; i < 60 * 4; i++) w.step(s, [t], 0, STEP);
    return `${w.kind} ${w.status(s, t, 0)}`;
  });
  const down = (from: number, to: number) => Array.from({ length: Math.round((from - to) / 200) + 1 }, (_, i) => from - i * 200);
  it('keeps the radar missile for a bomber and a cruise missile down to 2 km', () => {
    for (const make of [big, cruise] as Make[]) for (const vz of [200, -200]) {
      const said = along(make, down(10000, 2200), { vz });
      expect(new Set(said)).toEqual(new Set(['rdr LOCK']));
      expect(along(make, [2200, 1900, 1200], { vz })).toEqual(['rdr LOCK', 'ir LOCK', 'ir LOCK']);
    }
  });
  it('goes from RDR LOCK to IR LOCK with a fighter, and never through a worse word', () => {
    for (const vz of [230, -230]) {
      const said = along(fighter as Make, down(10000, 1000), { vz }), at = said.indexOf('ir LOCK'), sure = with_('ir').sure(jet(), fighter(5000, vz))!;
      expect(new Set(said.slice(0, at))).toEqual(new Set(['rdr LOCK'])); expect(new Set(said.slice(at))).toEqual(new Set(['ir LOCK']));
      expect(Math.abs(10000 - at * 200 - sure)).toBeLessThan(200);
    }
  });
  it('does not jump to and fro at the edge', () => {
    const w = both(), sure = with_('ir').sure(jet(), fighter(5000, -230))!;
    expect(along(fighter as Make, [sure - 50, sure + 50, sure - 50, sure + 300, sure * SWAP.back + 200], { vz: -230, w }).map(x => x.split(' ')[0])).toEqual(['ir', 'ir', 'ir', 'ir', 'rdr']);
    expect(along(big as Make, [1950, 2050, 2700], { w: both() }).map(x => x.split(' ')[0])).toEqual(['ir', 'ir', 'rdr']);
  });
  it('takes the heat seeker where the radar missile is no use, and for a slow drone', () => {
    for (const track of ['heat', 'none'] as const) expect(along(big as Make, [5000], { track }), track).toEqual(['ir LOCK']);
    expect(along(((r: number) => ({ ...big(r), faint: 0.15 })) as Make, [5000])).toEqual(['ir LOCK']);
    expect(along(drone as Make, [5000])).toEqual(['ir LOCK']);
  });
  it('waits for the first pass of the radar before it gives up on it', () => {
    const w = both(), t = big(5000); w.tracks = [null];
    for (let i = 0; i < 60 * 2; i++) w.step(jet(), [t], 0, STEP);
    expect(w.kind).toBe('rdr'); for (let i = 0; i < 60; i++) w.step(jet(), [t], 0, STEP); expect(w.kind).toBe('ir');
  });
  it('leaves the choice of the pilot alone, and takes what is left', () => {
    const w = both(); w.choose('ir'); expect(along(big as Make, [5000], { w })).toEqual(['ir LOCK']);
    w.choose('rdr'); expect(along(fighter as Make, [3000], { w })).toEqual(['rdr LOCK']);
    const last = both(); while (last.has('rdr')) { last.rails[last.rails.indexOf('rdr')] = null; } expect(along(big as Make, [5000], { w: last })).toEqual(['ir LOCK']);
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
