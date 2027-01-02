import { type Mesh, Vector3 } from 'three';
import { Ship } from '../src/render/ships';
import { WAKE, Wakes } from '../src/render/wakes';
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOATS, BOAT_LEVELS, Boats, SEAS } from '../src/sim/boats';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { loadout, standardLoad } from '../src/sim/loadout';
import { clamp, fromHeadingPitch, len, norm, scale, v3 } from '../src/sim/math';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';

type Place = 'odesa' | 'gotland';
const LEVELS = ['cadet', 'pilot', 'veteran'] as const;

/** A fair pilot with the real stick, throttle, trigger, missile and flare buttons, who knows only what the displays show. */
function fly(seed: number, level: Level, o: { missiles?: number; two?: boolean; place?: Place; minutes?: number } = {}) {
  useRegion(o.place ?? 'odesa');
  const load = loadout(o.missiles ?? 2, false, 'ag'), run = new Sortie({ kind: 'boats', place: o.place ?? 'odesa', seed, level, wing: o.two ?? false }, load), m = run.mission as Boats, s: Flight = createFlight('air');
  // As if just after take-off, half a minute into the mission.
  m.prepare(30);
  s.pos = v3(0, groundHeight(0, 0) + 300, -2500); s.vel = v3(200, 0, 0); s.flown = true;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  let i = 0, away = 0, fired = -999, passes = 0, low = Infinity;
  for (; i < 3600 * (o.minutes ?? 14) && !s.crashed && m.phase === 'defend'; i++) {
    const { right, up, fwd } = axes(s.att), f = m.fix(s)!, to = v3(f.pos.x - s.pos.x, f.pos.y - s.pos.y, f.pos.z - s.pos.z), d = len(to), flatD = Math.hypot(to.x, to.z) || 1, missile = m.threat(s), seen = f.source !== 'SEARCH';
    if (run.wing && run.wing.order !== 'attack' && run.wing.missiles && seen && i % 120 === 0) run.order();
    if (missile && missile.range < 1700 && i % 45 === 0) m.drop(s);
    if (away) away--;
    const ahead = (to.x * fwd.x + to.z * fwd.z) / flatD, sink = -s.vel.y;
    // Break off before the water comes too close, fly out and come back.
    if (!away && seen && (d < 420 || (d < 1800 && ahead < 0.2) || s.pos.y < 45 + sink * 1.1)) { away = 60 * 11; passes++; }
    let want = away ? v3(fwd.x, 0, fwd.z) : v3(to.x / flatD, 0, to.z / flatD), climb = clamp((180 - s.pos.y) / 600, -0.15, 0.3), gain = 2.5;
    const guns = !away && seen && !missile && d < 3200 && ahead > 0.6 && m.weapons.rounds > 0;
    if (missile) { const n = norm(v3(s.pos.x - missile.pos.x, 0, s.pos.z - missile.pos.z)); want = v3(n.x * 0.3 - n.z, 0, n.z * 0.3 + n.x); climb = clamp((220 - s.pos.y) / 500, -0.05, 0.3); }
    if (s.pos.y < 45 + sink * 1.1) climb = 0.3;
    const l = Math.hypot(s.vel.x, s.vel.z), turn = Math.atan2((want.z * s.vel.x - want.x * s.vel.z) / l, (want.x * s.vel.x + want.z * s.vel.z) / l), bank = Math.asin(clamp(-right.y, -1, 1));
    c.roll = clamp((clamp(turn * gain, -1.15, 1.15) - bank) * 2, -1, 1);
    c.pitch = clamp((climb - s.vel.y / len(s.vel)) * 4 + (1 / Math.max(up.y, 0.35) - 1) * 0.12, -0.4, 0.8);
    if (guns && s.pos.y > 45 + sink * 1.1) {
      // Bank towards the lead mark and pull it down onto the nose, as anyone does with the display.
      const a = leadDirection(s, f), h = Math.hypot(a.x, a.z), g = Math.hypot(fwd.x, fwd.z), az = Math.atan2((a.z * fwd.x - a.x * fwd.z) / h / g, (a.x * fwd.x + a.z * fwd.z) / h / g), rise = a.x * up.x + a.y * up.y + a.z * up.z, side = a.x * right.x + a.y * right.y + a.z * right.z;
      c.roll = clamp((clamp(Math.atan(az * 30), -1.2, 1.2) - bank) * 2.5, -1, 1);
      c.pitch = clamp(rise * 7, -0.4, 0.8);
      // The rudder takes out the last degree.
      c.yaw = Math.abs(side) < 0.05 ? clamp(side * 15, -1, 1) : 0;
    } else c.yaw = 0;
    c.throttle = clamp(0.8 + ((flatD > 5000 ? 270 : 175) - len(s.vel)) * 0.02, 0, 1);
    if (m.weapons.locked && m.weapons.missiles && i - fired > 90 && !m.weapons.flying.some(q => !q.spent && q.target === m.selected)) { fired = i; m.launch(s); }
    m.weapons.trigger = seen && d < 1150 && m.weapons.onTarget(s, { ...f, reach: BOATS.reach });
    step(s, m.damage.limit(c));
    run.step(s, STEP);
    low = Math.min(low, s.pos.y);
  }
  return { s, m, run, time: i / 60, passes, low };
}
const say = (r: ReturnType<typeof fly>) => `${r.m.phase} ${r.s.crashed ?? ''} t=${r.time.toFixed(0)} left=${r.m.left} hits=${r.m.arrived} gun=${r.m.shot.gun} msl=${r.m.shot.missile} two=${r.m.shot.wing} rounds=${r.m.weapons.used.rounds} passes=${r.passes} struck=${r.m.struck} dodged=${r.m.dodged}`;

describe('balance', () => {
  // Only on request: BALANCE=pilot npx vitest run tests/boats.test.ts -t balance
  it.skipIf(!process.env.BALANCE)('of many missions', () => {
    const [level, two, missiles = '2', place = 'odesa'] = process.env.BALANCE!.split(','), n = Number(process.env.SEEDS ?? 12), all = Array.from({ length: n }, (_, k) => fly(k + 1, level as Level, { two: two === 'two', missiles: Number(missiles), place: place as Place }));
    const lines = all.map((r, k) => `  ${k + 1}: ${say(r)}`), won = all.filter(r => r.m.phase === 'home').length;
    writeFileSync(process.env.OUT ?? 'balance.txt', `${process.env.BALANCE}: won ${won} of ${n}\n${lines.join('\n')}\n`);
  }, 120000);
});

type Inner = { wound(h: object): void };
const idle = () => { const s = createFlight('air'); s.pos = v3(0, 3000, 0); return s; };
const make = (place: Place, level: Level = 'pilot', seed = 1) => { useRegion(place); return new Boats(seed, loadout(2, false, 'ag'), level); };

describe.each(['odesa', 'gotland'] as const)('drone boats near %s', place => {
  it('stay on open water all the way, and reach the ship if nobody stops them', () => {
    for (const level of LEVELS) for (const seed of [1, 2, 3]) {
      const m = make(place, level, seed), s = idle();
      expect(m.boats).toHaveLength(BOAT_LEVELS[level].groups[0] + BOAT_LEVELS[level].groups[1]);
      expect(m.boats.filter(b => b.missiles)).toHaveLength(BOAT_LEVELS[level].armed);
      for (let i = 0; i < 60 * 960 && m.phase === 'defend'; i++) {
        m.step(s, STEP);
        s.pos = v3(0, 3000, 0);
        if (i % 600 === 0) for (const p of [m.ship, ...m.boats]) expect(groundHeight(p.pos.x, p.pos.z), `${level} ${seed}`).toBeLessThanOrEqual(0);
      }
      expect(m.phase).toBe('failed');
      expect(m.arrived).toBe(m.allowed + 1);
      expect(m.failure).toContain('crew is safe');
    }
  }, 60000);
  it('can be won with the standard load on Cadet and Pilot, mostly by cannon', () => {
    for (const level of ['cadet', 'pilot'] as const) for (const seed of [1, 2]) {
      const r = fly(seed, level, { place });
      expect(r.m.phase, `${level} ${seed}: ${say(r)}`).toBe('home');
      expect(r.m.shot.gun).toBeGreaterThan(r.m.shot.missile);
    }
  }, 60000);
  it('is briefed for that place, and only Ukraine is a real war', () => {
    const task = { kind: 'boats', place, seed: 3, level: 'pilot' } as const, b = briefing(task);
    useRegion(place);
    expect(/fictional scenario/i.test(b.situation)).toBe(place === 'gotland');
    expect(b.situation).toContain(SEAS[place]!.name);
    expect(timeLeft(task, standardLoad('boats'))).toMatch(/ship|ferry/);
  });
});

describe('finding them', () => {
  it('starts with circles that always hold the whole group', () => {
    const m = make('odesa'), s = idle();
    expect(m.circles).toHaveLength(2);
    for (let i = 0; i < 60 * 300; i++) {
      m.step(s, STEP); s.pos = v3(0, 3000, 0);
      if (i % 60 === 0) for (const c of m.circles) for (const b of m.boats.filter(b => b.group === c.group && !b.gone)) expect(Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z)).toBeLessThan(c.reach);
    }
    expect(m.fix(s)!.source).toBe('SEARCH');
  });
  it('shows a boat once you are close, and Two attacks only what someone has found', () => {
    const m = make('odesa'), s = idle();
    m.step(s, STEP);
    expect(m.hunt.targets.some(Boolean)).toBe(false);
    s.pos = v3(m.boats[0].pos.x, 250, m.boats[0].pos.z + 2500); s.vel = v3(0, 0, -200);
    for (let i = 0; i < 30; i++) m.step(s, STEP);
    expect(m.fix(s)!.source).not.toBe('SEARCH');
    expect(m.circles).toHaveLength(1);
    expect(m.hunt.targets.some(Boolean)).toBe(true);
  });
});

describe('stopping them', () => {
  const hit = (m: Boats, target: number, by: 'gun' | 'missile', off = v3()) => (m as unknown as Inner).wound({ target, by, pos: v3(), off, way: v3(0, -1, 0) });
  /** A spot on the boat, in the world: metres ahead of its middle. */
  const ahead = (m: Boats, i: number, z: number) => scale(norm(m.boats[i].vel), z);
  it('takes one missile, or a few rounds, never one round', () => {
    const m = make('odesa');
    hit(m, 0, 'missile'); expect(m.boats[0].gone).toBe('sunk');
    hit(m, 1, 'gun', ahead(m, 1, 1.9)); expect(m.boats[1].gone).toBe('');
    hit(m, 1, 'gun', ahead(m, 1, 1.9)); expect(m.boats[1].gone).toBe('sunk');
    expect(m.shot).toEqual({ gun: 1, missile: 1, wing: 0 });
  });
  it('leaves a boat without an engine adrift, and harmless', () => {
    const m = make('odesa'), s = idle();
    hit(m, 0, 'gun', ahead(m, 0, -2.4)); expect(m.news).toContain('engine');
    hit(m, 0, 'gun', ahead(m, 0, -2.4)); expect(m.boats[0].gone).toBe('adrift');
    for (let i = 0; i < 60 * 20; i++) m.step(s, STEP);
    expect(len(m.boats[0].vel)).toBeLessThan(0.5);
    expect(m.left).toBe(6);
  });
  it('sends you home when the last one is stopped, and scores at most 100', () => {
    useRegion('odesa');
    const run = new Sortie({ kind: 'boats', seed: 1, level: 'pilot' }, standardLoad('boats')), m = run.mission as Boats, s = createFlight('runway');
    m.boats.forEach((_, i) => hit(m, i, 'missile'));
    s.flown = true; s.touchdown = 1;
    for (let i = 0; i < 120 && m.phase !== 'done'; i++) run.step(s, STEP);
    const r = run.report(s);
    expect(m.phase).toBe('done'); expect(r.success).toBe(true); expect(r.score).toBe(100);
    expect(run.result(r).boats).toBe(7);
  });
});

describe('the missile boat', () => {
  const near = (burning: boolean, range: number) => {
    const m = make('odesa'), s = idle(), b = m.boats.find(b => b.missiles)!;
    for (const o of m.boats) if (o !== b) o.gone = 'sunk';
    for (let i = 0; i < 60 * 6; i++) { s.pos = v3(b.pos.x, 300, b.pos.z + range); s.vel = v3(0, 0, -200); s.burning = burning; m.step(s, STEP); if (m.missiles.length) return { m, s, b }; }
    return { m, s, b };
  };
  it('fires at you up close, and from further away when the afterburner is lit', () => {
    expect(near(false, 2500).m.missiles).toHaveLength(1);
    expect(near(false, 3700).m.missiles).toHaveLength(0);
    expect(near(true, 3700).m.missiles).toHaveLength(1);
  });
  it('is recognised at the latest by its launch, and warns you with a clock direction', () => {
    const { m, s, b } = near(true, 3700);
    expect(b.known).toBe(true);
    expect(m.alert(s)).toMatch(/Missile, \d+ o'clock/);
  });
  it('hits less hard than a large missile: one never brings a sound jet down', () => {
    let struck = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const m = make('odesa', 'veteran', seed), s = idle(), a = seed * 0.8, b = m.boats.find(b => b.missiles)!;
      for (const o of m.boats) if (o !== b) o.gone = 'sunk';
      b.missiles = 1;
      s.pos = v3(b.pos.x + Math.sin(a) * 2500, 400, b.pos.z + Math.cos(a) * 2500); s.vel = v3(200, 0, 0); s.att = fromHeadingPitch(Math.PI / 2, 0);
      for (let i = 0; i < 60 * 14 && !m.struck; i++) { s.pos.x += s.vel.x * STEP; m.step(s, STEP); }
      struck += m.struck;
      expect(s.crashed, `seed ${seed}`).toBeNull();
    }
    // Flying straight on without flares is a sure way to be hit.
    expect(struck).toBeGreaterThan(12);
  });
});

describe('the wake', () => {
  it('is not part of the hull, or it would swing round with it in a turn', () => {
    const b = new Ship('missileboat'), p = new Vector3(); let back = 0;
    b.update(0); b.group.updateMatrixWorld(true);
    b.group.traverse(c => { const at = (c as Mesh).geometry?.getAttribute('position'); if (at) for (let i = 0; i < at.count; i++) back = Math.max(back, p.fromBufferAttribute(at, i).applyMatrix4(c.matrixWorld).length()); });
    expect(back).toBeLessThan(6);
  });
  /** Runs a boat for some seconds with this turn rate. */
  const run = (w: Wakes, seconds: number, turn: number, b = { x: 30000, z: 9000, h: 0.4, t: 10 }) => {
    for (let i = 0; i < seconds * 60; i++) {
      b.t += 1 / 60; b.h += turn / 60; b.x += Math.sin(b.h) * 22 / 60; b.z -= Math.cos(b.h) * 22 / 60;
      w.update([{ key: 'boat0', pos: v3(b.x, 0.9, b.z), ahead: { x: Math.sin(b.h), z: -Math.cos(b.h) }, still: false, grow: 1 }], v3(b.x, 300, b.z), b.t);
    }
    return b;
  };
  it('stays in the water where the boat left it', () => {
    const w = new Wakes({}), b = run(w, 1, 0), before = w.trail('boat0').slice(0, -1).map(m => ({ ...m }));
    run(w, 3, 0.7, b);
    const now = w.trail('boat0'), kept = before.filter(m => b.t - m.at < WAKE.life);
    expect(kept.length).toBeGreaterThan(50);
    for (const m of kept) expect(now).toContainEqual(m);
    // The new part follows the curve: every mark is as far from the middle of the turn as the stern was.
    const r = 22 / 0.7, cx = b.x + Math.cos(b.h) * r, cz = b.z + Math.sin(b.h) * r;
    for (const m of now.filter(m => b.t - m.at < 2.5)) expect(Math.abs(Math.hypot(m.x - cx, m.z - cz) - r)).toBeLessThan(1);
  });
  it('fades behind a boat that has stopped, and starts afresh in another flight', () => {
    const w = new Wakes({}), b = run(w, 2, 0), stop = (t: number) => w.update([{ key: 'boat0', pos: v3(b.x, 0.9, b.z), ahead: { x: 0, z: -1 }, still: true, grow: 1 }], v3(0, 0, 0), t);
    for (let t = b.t; t < b.t + WAKE.life + 1; t += 0.1) stop(t);
    expect(w.trail('boat0').every(m => m.much === 0)).toBe(true);
    run(w, 1, 0, { x: 0, z: 0, h: 0, t: 0 });
    expect(w.trail('boat0').every(m => Math.hypot(m.x, m.z) < 400)).toBe(true);
  });
});
