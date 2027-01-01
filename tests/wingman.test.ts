import { beforeAll, describe, expect, it } from 'vitest';
import { type Campaign, aftermath, kindOf, stateOf } from '../src/sim/campaign';
import { Duel } from '../src/sim/duel';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { Intercept } from '../src/sim/intercept';
import { loadout } from '../src/sim/loadout';
import { len, v3 } from '../src/sim/math';
import { Radio } from '../src/sim/radio';
import { Raid } from '../src/sim/raid';
import { Sortie, type Task } from '../src/sim/sortie';
import { Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const go = (kind: Task['kind'], seed = 4) => new Sortie({ kind, seed, level: 'pilot', wing: true }, loadout(4));
const gap = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => len(v3(a.x - b.x, a.y - b.y, a.z - b.z));
/** Hold a steady course while the wingman does the work. */
function cruise(sortie: Sortie, s: Flight, seconds: number, each: () => void = () => {}) {
  for (let i = 0; i < seconds * 60; i++) { s.pos = v3(s.pos.x + s.vel.x * STEP, s.pos.y, s.pos.z + s.vel.z * STEP); sortie.step(s, STEP); each(); }
}
const heard = (sortie: Sortie) => { const all = new Set<string>(); return { all, note: () => sortie.radio.calls.forEach(c => all.add(`${c.from}: ${c.text}`)) }; };

describe('wingman', () => {
  it('waits over the airfield while you are on the ground, then joins you without coming too close', () => {
    const sortie = go('raid'), s = createFlight('runway'), w = sortie.wing!;
    for (let i = 0; i < 60 * 60; i++) sortie.step(s, STEP);
    expect(Math.hypot(w.pos.x, w.pos.z)).toBeLessThan(4000);
    expect(w.pos.y - groundHeight(w.pos.x, w.pos.z)).toBeGreaterThan(200);
    Object.assign(s, { onGround: false, flown: true, pos: v3(0, 1500, -9000), vel: v3(0, 0, -200) });
    let near = Infinity;
    const h = heard(sortie);
    cruise(sortie, s, 130, () => { near = Math.min(near, gap(w.pos, s.pos)); h.note(); });
    expect(gap(w.pos, s.pos)).toBeLessThan(110);
    expect(near).toBeGreaterThan(30);
    expect([...h.all].join()).toMatch(/TWO: On your left wing. Press J/);
  });
  it('attacks only when told, leaves your target to you, and has four missiles', () => {
    const sortie = go('raid'), m = sortie.mission as Raid, w = sortie.wing!, s = createFlight('air'), d = m.drones[0].pos, h = heard(sortie);
    s.pos = v3(d.x + 6000, d.y + 700, d.z); s.vel = v3(-90, 0, 0); w.pos = v3(s.pos.x, s.pos.y, s.pos.z + 90); w.vel = { ...s.vel };
    cruise(sortie, s, 5);
    expect(w.missiles).toBe(4);
    w.command(true);
    const yours = m.selected;
    cruise(sortie, s, 3);
    expect(w.target).not.toBe(yours);
    s.vel = v3(100, 0, 0);
    let low = Infinity;
    cruise(sortie, s, 300, () => { h.note(); low = Math.min(low, w.pos.y - groundHeight(w.pos.x, w.pos.z)); });
    expect(low).toBeGreaterThan(80);
    expect([w.missiles, w.order, m.weapons.used.missiles]).toEqual([0, 'join', 0]);
    expect(m.shot.wing).toBe(w.kills);
    expect(w.kills).toBeGreaterThan(0);
    expect(m.shot.gun + m.shot.missile).toBe(0);
    expect([...h.all].join()).toMatch(/Missile away.*rails are empty/s);
    expect(sortie.result(sortie.report(s)).drones).toBe(0);
  });
  it('turns around in an arc, never by dropping out of the sky', () => {
    for (const h of [0, 1, 2, 3, 4, 5]) {
      const sortie = go('raid'), w = sortie.wing!, s = createFlight('air');
      s.pos = v3(20000, 1500, -10000); s.vel = v3(200, 0, 0);
      w.pos = v3(14000, 1500, -10000); w.vel = v3(-230 * Math.cos(h / 5), 0, 230 * Math.sin(h / 5));
      let slow = Infinity, dive = 0;
      cruise(sortie, s, 25, () => { slow = Math.min(slow, len(w.vel)); dive = Math.min(dive, w.vel.y); });
      expect(slow).toBeGreaterThan(120);
      expect(dive).toBeGreaterThan(-60);
      expect(w.vel.x).toBeGreaterThan(150);
    }
  });
  it('comes back when told', () => {
    const { wing: w } = go('duel');
    w!.command(true); expect(w!.order).toBe('attack');
    w!.command(true); expect(w!.order).toBe('join');
    w!.command(false); expect(w!.order).toBe('join');
  });
  it('stays unarmed and beside you in Norway, clear of the bomber', () => {
    useRegion('lofoten');
    const sortie = go('escorts'), m = sortie.mission as Intercept, w = sortie.wing!, s = createFlight('air'), b = m.bomber.pos;
    s.pos = v3(b.x, b.y, b.z);
    s.vel = v3(0, 0, -150);
    w.command(true);
    expect([w.armed, w.missiles, w.order]).toEqual([false, 0, 'join']);
    let near = Infinity;
    const h = m.bomber.heading;
    w.pos = v3(b.x - Math.cos(h) * 1500, b.y, b.z - Math.sin(h) * 1500); w.vel = v3(Math.sin(h) * 200, 0, -Math.cos(h) * 200);
    for (let i = 0; i < 60 * 60; i++) {
      // Fly beside the bomber, 120 m off its left wing.
      const v = v3(Math.sin(h) * m.bomber.speed, 0, -Math.cos(h) * m.bomber.speed);
      s.vel = v; s.pos = v3(m.bomber.pos.x - Math.cos(h) * 120, m.bomber.pos.y, m.bomber.pos.z - Math.sin(h) * 120);
      sortie.step(s, STEP);
      if (i > 60 * 40) near = Math.min(near, gap(w.pos, m.bomber.pos));
    }
    expect(near).toBeGreaterThan(80);
    expect(gap(w.pos, s.pos)).toBeLessThan(200);
    useRegion('carpathians');
  });
  it('can be hit, goes home with heavy damage, and comes in to land there', () => {
    const sortie = go('duel'), m = sortie.mission as Duel, w = sortie.wing!, s = createFlight('air'), h = heard(sortie);
    s.pos = v3(-15000, 4000, -15000); s.vel = v3(0, 0, -200); w.pos = v3(-15100, 4000, -14950); w.vel = { ...s.vel };
    w.hit(w.damage.harm('left', 0.4) ? ['left'] : [], 1); expect([w.hurt, w.damage.state('left')]).toEqual([false, 1]);
    cruise(sortie, s, 4, h.note);
    w.hit(w.damage.harm('engine', 0.8) ? ['engine'] : [], 1);
    cruise(sortie, s, 4, h.note);
    expect([w.hurt, w.order]).toEqual([true, 'join']);
    w.command(true); expect(w.order).toBe('join');
    expect([...h.all].join()).toMatch(/Left wing hit, losing fuel. I can go on.*I am hit, engine badly damaged. Still flying, going home/);
    expect(sortie.outcome(s, sortie.report(s)).wing).toBe(true);
    expect(m.struck).toBe(0);
    s.vel = v3(); s.onGround = true;
    cruise(sortie, s, 110);
    expect(Math.hypot(w.pos.x, w.pos.z)).toBeLessThan(9000);
    expect(w.landing).not.toBeNull();
  });
  it('draws a fighter away when attacking the one that is not after you', () => {
    const sortie = go('duel'), m = sortie.mission as Duel, w = sortie.wing!, s = createFlight('air');
    s.pos = v3(-15000, 4000, -15000); s.vel = v3(0, 0, -200);
    w.pos = v3(-14000, 4000, -15000); w.vel = { ...s.vel };
    m.fighters.forEach((b, i) => { b.pos = v3(-15000 + i * 3000, 4000, -21000); b.vel = v3(0, 0, 230); b.missiles = 0; });
    w.command(true);
    let after = 0;
    cruise(sortie, s, 20, () => { const b = m.fighters[w.target]; if (b && !b.gone && b.plan === 'attack') after++; });
    expect(after).toBeGreaterThan(0);
  });
  it('draws the radar\'s fire in the ground strike while you hide', () => {
    const sortie = go('strike'), m = sortie.mission as Strike, w = sortie.wing!; w.load({ ag: 2 });
    const s = createFlight('air'), r = m.sites.find(t => t.what === 'radar')!.pos;
    s.vel = v3(0, 0, 0.01); s.pos = v3(r.x, groundHeight(r.x, r.z + 12000) + 20, r.z + 12000);
    w.pos = v3(r.x, r.y + 900, r.z + 7000); w.vel = v3(0, 0, -200);
    w.command(true);
    let fired = false;
    cruise(sortie, s, 25, () => { fired ||= m.missiles.some(x => x.target === 1); });
    expect([fired, m.struck, m.threat(s)]).toEqual([true, 0, null]);
    expect(m.log).not.toContain('Missile fired at you');
  });
  it('is optional', () => {
    expect(new Sortie({ kind: 'duel', seed: 1, level: 'pilot' }, loadout(4)).wing).toBeNull();
  });
});

describe('radio', () => {
  it('never talks over itself, repeats itself, or passes on old news', () => {
    const r = new Radio();
    r.say('TWO', 'one'); r.say('TWO', 'two'); r.say('TWO', 'one');
    r.step(STEP); expect(r.calls.map(c => c.text)).toEqual(['one']);
    for (let t = 0; t < 3; t += STEP) r.step(STEP);
    expect([r.calls.map(c => c.text), r.sent]).toEqual([['one', 'two'], 2]);
    for (let i = 0; i < 9; i++) r.say('GROUND', `call ${i}`);
    for (let t = 0; t < 30; t += STEP) r.step(STEP);
    expect(r.sent).toBeLessThan(9);
    expect(r.calls).toEqual([]);
  });
  it('lets urgent calls through at once', () => {
    const r = new Radio();
    r.say('GROUND', 'a'); r.step(STEP); r.say('GROUND', 'b'); r.say('TWO', 'Missile', true); r.step(STEP);
    expect(r.calls.at(-1)!.text).toBe('Missile');
  });
  it('warns you of each missile once, with the direction', () => {
    const sortie = go('duel'), m = sortie.mission as Duel, s = createFlight('air'), h = heard(sortie);
    s.pos = v3(-15000, 4000, -15000); s.vel = v3(0, 0, -200);
    (m as unknown as { launchAtYou(p: object, v: object): void }).launchAtYou(v3(-15000, 4000, -11500), v3(0, 0, -260));
    cruise(sortie, s, 3, h.note);
    expect([...h.all].filter(t => /Missile on you/.test(t))).toEqual(["TWO: Missile on you, 6 o'clock"]);
  });
  it('has ground control give the bearing after take-off', () => {
    const sortie = go('raid'), s = createFlight('air'), h = heard(sortie);
    cruise(sortie, s, 1, h.note);
    expect([...h.all].join()).toMatch(/GROUND: Contact bearing \d{3}, \d+ kilometres/);
  });
});

it('a damaged wingman misses the next campaign mission, and only that one', () => {
  const c: Campaign = { id: 'old', level: 'pilot', seed: 5, outcomes: [] }, o = (n: number, wing = false) => ({ kind: kindOf(n), score: 80, goal: true, crashed: false, hits: 0, launchers: 0, depot: false, ...(wing ? { wing } : {}) });
  const two = { ...c, outcomes: [o(1), o(2)] }, hurt = { ...c, outcomes: [...two.outcomes, o(3, true)] };
  expect(aftermath(two, hurt).join()).toMatch(/miss the next mission/);
  expect(stateOf(hurt).next!.setup).toMatchObject({ wing: false, notes: expect.arrayContaining([expect.stringMatching(/alone/)]) });
  expect(stateOf({ ...hurt, outcomes: [...hurt.outcomes, o(4)] }).next!.setup.wing).toBeUndefined();
});
