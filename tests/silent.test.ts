import { beforeAll, describe, expect, it } from 'vitest';
import { forTouch } from '../src/input/wording';
import { STEP, createFlight } from '../src/sim/flight';
import { isArmed, loadout, missileCount, standardLoad } from '../src/sim/loadout';
import { fromHeadingPitch, len, v3 } from '../src/sim/math';
import { CABLE, SILENT, SilentShip } from '../src/sim/silent';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';
import { sail } from './silentPilot';

beforeAll(() => useRegion('baltic'));
const LEVELS = ['cadet', 'pilot', 'veteran'] as const;
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Hangs in the air at one place, seen from the ship: `ahead` metres towards its bow. */
const beside = (m: SilentShip, id: number, ahead: number, height = 150) => {
  const s = createFlight('air'), v = m.ships[id], l = len(v.vel);
  s.pos = v3(v.pos.x + v.vel.x / l * ahead, height, v.pos.z + v.vel.z / l * ahead);
  s.att = fromHeadingPitch(v.heading + (ahead > 0 ? Math.PI : 0), 0); s.vel = v3();
  return s;
};

describe('silent ship', () => {
  it('sails every ship over open water, apart from the others, for as long as a mission can last', () => {
    for (const level of LEVELS) for (let seed = 1; seed <= 25; seed++) {
      const m = new SilentShip(seed, loadout(0), level), names = new Set(m.ships.map(v => v.name));
      expect(names.size).toBe(m.ships.length);
      expect(m.ships.filter(v => v.guilty)).toEqual([m.target]);
      for (let t = 0; t < 1500; t += 60) {
        for (const v of m.ships) expect(groundHeight(v.pos.x, v.pos.z), `${level} ${seed} ${v.kind}`).toBeLessThanOrEqual(0);
        for (const v of m.ships) for (const o of m.ships) if (o.id < v.id) expect(flat(v.pos, o.pos), `${level} ${seed}`).toBeGreaterThan(300);
        m.prepare(60);
      }
    }
  });
  it('reaches the cable exactly when the time is up, and then the mission is lost', () => {
    for (const level of LEVELS) for (let seed = 1; seed < 9; seed++) {
      const m = new SilentShip(seed, loadout(0), level), { from, to } = CABLE, run = flat(from, to);
      expect(m.area.reach).toBeGreaterThan(flat(m.target.pos, m.area.pos));
      m.prepare(m.left - 0.5);
      const p = m.target.pos;
      expect(Math.abs((p.x - from.x) * (to.z - from.z) - (p.z - from.z) * (to.x - from.x)) / run).toBeLessThan(20);
      const s = createFlight('runway');
      for (let i = 0; i < 60; i++) m.step(s, STEP);
      expect(m.phase).toBe('failed');
    }
  });
  it('lays the cable from coast to coast', () => {
    const { from, to } = CABLE;
    for (const p of [from, to]) expect(groundHeight(p.x, p.z)).toBeGreaterThan(0);
    for (let k = 0.05; k < 0.95; k += 0.02) expect(groundHeight(from.x + (to.x - from.x) * k, from.z + (to.z - from.z) * k), k.toFixed(2)).toBeLessThanOrEqual(0);
  });
  it('rules out an honest cargo ship only by the name on its stern', () => {
    const m = new SilentShip(4), v = m.ships.find(q => !q.signal && !q.guilty && q.kind === 'freighter')!;
    v.known = v.told = true; m.selected = v.id;
    expect(m.launch(beside(m, v.id, -1500))).toContain('Too far');
    expect(m.launch(beside(m, v.id, -500, 450))).toContain('Too high');
    expect(m.pictures).toBe(0);
    m.launch(beside(m, v.id, 500)); expect(v.cleared).toBe(false);
    m.step(beside(m, v.id, 500), 1);
    m.launch(beside(m, v.id, -500));
    expect(v.cleared).toBe(true); expect(m.news).toContain(v.name); expect(m.calls[0]).toContain(v.name); expect(m.phase).toBe('search');
  });
  it('proves the right one with two pictures in either order, and then stops it', () => {
    for (const order of [[-500, 500], [500, -500]]) {
      const m = new SilentShip(4);
      m.selected = m.target.id;
      m.launch(beside(m, m.target.id, order[0])); expect(m.phase).toBe('identify');
      m.step(beside(m, m.target.id, order[0]), 1);
      m.launch(beside(m, m.target.id, order[0])); expect(m.phase).toBe('identify');
      m.step(beside(m, m.target.id, order[0]), 1);
      const s = beside(m, m.target.id, order[1]);
      m.launch(s); expect(m.phase).toBe('home');
      for (let i = 0; i < 100; i++) m.step(createFlight('runway'), 1);
      expect(m.target.speed).toBe(0);
    }
  });
  it('ends when you fly into a ship', () => {
    const m = new SilentShip(4), s = beside(m, 0, 0, 10);
    m.step(s, STEP);
    expect(s.crashed).toContain('ship');
  });
  it('is unarmed, briefed as invented, and says the right buttons on a touch screen', () => {
    const b = briefing({ kind: 'silent', level: 'pilot' });
    expect(isArmed('silent')).toBe(false); expect(missileCount(standardLoad('silent'))).toBe(0);
    expect(b.situation).toContain('Fictional'); expect(b.place).toBe('Northern Latvia'); expect(b.task).toHaveLength(3);
    expect(forTouch(b.task[1])).toContain('Tap PHOTO for a picture'); expect(forTouch(b.task[0])).toContain('TARGET changes');
    expect(timeLeft({ kind: 'silent', seed: 1, level: 'pilot' }, loadout(0))).toContain('15:00');
  });
  it('lets Two name two ships, and runs through to the report', () => {
    const run = new Sortie({ kind: 'silent', seed: 4, level: 'pilot', wing: true }, loadout(4, true)), m = run.mission as SilentShip, w = run.wing!;
    expect(missileCount(run.load)).toBe(0);
    m.ships.forEach(v => { v.known = true; }); m.time = 300;
    w.pos = v3(m.area.pos.x, 300, m.area.pos.z);
    run.order(); expect(m.tips).toBe(SILENT.two - 1); expect(m.ships.filter(v => v.told && !v.signal)).toHaveLength(1);
    m.selected = m.target.id;
    let s = beside(m, m.target.id, -500); m.launch(s); run.step(s, STEP);
    for (let i = 0; i < 60; i++) { s = beside(m, m.target.id, 500); run.step(s, STEP); }
    m.launch(s); s.flown = true; run.step(s, STEP);
    expect(m.phase).toBe('home');
    s.pos = v3(0, 61.9, 0); s.vel = v3(); s.onGround = true; s.gear = true;
    for (let i = 0; i < 60 && m.phase === 'home'; i++) run.step(s, STEP);
    const r = run.report(s);
    expect(m.phase).toBe('done'); expect(r.success).toBe(true); expect(r.events.map(e => e.text)).toEqual(expect.arrayContaining(['Photographed the painted-over name', 'Photographed the anchor in the water'])); expect(r.score).toBeGreaterThan(75); expect(r.score).toBeLessThanOrEqual(100);
  });
  it('can be won on every level', () => {
    for (const level of LEVELS) for (const seed of [1, 2, 3]) { const { s, m } = sail(seed, level); expect(`${level} ${seed} ${s.crashed || m.phase}`).toBe(`${level} ${seed} home`); }
  }, 60000);
});
