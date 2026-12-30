import { describe, expect, it } from 'vitest';
import { type Flight, GEAR_HEIGHT, STEP, axes, createFlight } from '../src/sim/flight';
import { Duel } from '../src/sim/duel';
import { LANDING, onStripNow } from '../src/sim/landing';
import { SHELTERS } from '../src/sim/shelter';
import { loadout } from '../src/sim/loadout';
import { type Vec3, len, v3 } from '../src/sim/math';
import { Sortie, type Task } from '../src/sim/sortie';
import { FIELD, REGIONS, type Region, groundHeight } from '../src/sim/terrain';
import type { Wingman } from '../src/sim/wingman';
import { useRegion } from './heights';

const off = (a: Vec3, b: Vec3) => len(v3(a.x - b.x, a.y - b.y, a.z - b.z)), above = (p: Vec3) => p.y - Math.max(0, groundHeight(p.x, p.z));
/** A mission in which nothing happens: everybody else is far away. You wait high in the south-west. */
function calm(region: Region['id'] = 'carpathians', kind: Task['kind'] = 'duel') {
  useRegion(region);
  const run = new Sortie({ kind, seed: 4, level: 'pilot', wing: true }, loadout(4)), s = createFlight('air'), m = run.mission as Duel;
  s.pos = v3(-30000, 6000, 30000); s.vel = v3(0, 0, -0.01);
  if (m instanceof Duel) { for (const b of m.fighters) b.gone = 'left'; m.ally.gone = 'left'; }
  return { run, s, m, w: run.wing! };
}
/** Fly on until something is so, or the time is over. Returns the seconds. */
function until(run: Sortie, s: Flight, seconds: number, done: () => boolean, each: () => void = () => {}) {
  for (let i = 0; i < seconds * 60; i++) { run.step(s, STEP); each(); if (done()) return i / 60; }
  return Infinity;
}
const said = (run: Sortie, who = 'TWO') => run.radio.log.filter(c => c.from === who).map(c => c.text).join(' | ');
const parked = (w: Wingman) => w.landing?.stage === 'parked';
/** You, standing somewhere on the airfield after a landing. */
const stand = (s: Flight, x: number, z: number) => Object.assign(s, { pos: v3(x, FIELD.elevation + GEAR_HEIGHT, z), vel: v3(), onGround: true, flown: true, gear: true, wheels: 1 });
/** What must hold on every landing. */
function watch(w: Wingman) {
  const seen = { touch: null as Vec3 | null, sink: 0, speed: 0, wheels: 0, jump: 0, low: Infinity, slope: 0, off: 0 };
  let was = { ...w.pos }, vy = w.vel.y, last = w.landed;
  return { seen, look: () => {
    seen.jump = Math.max(seen.jump, off(was, w.pos) / STEP - Math.max(len(w.vel), 60));
    if (w.landed && !last) Object.assign(seen, { touch: { ...w.pos }, sink: -vy, speed: len(w.vel), wheels: w.gear });
    // Away from the way in it keeps well clear of the hills.
    if (!w.landed && Math.abs(w.pos.z) > FIELD.halfLength + 2500) seen.low = Math.min(seen.low, above(w.pos));
    if (w.landed) seen.off = Math.max(seen.off, Math.abs(w.pos.y - FIELD.elevation - GEAR_HEIGHT));
    was = { ...w.pos }; vy = w.vel.y; last = w.landed;
  } };
}

describe('wingmen land', () => {
  it.each((Object.keys(REGIONS) as Region['id'][]).flatMap(r => [[r, 'south', 1], [r, 'north', -1]] as const))('at home in %s, from the %s', (region, _, end) => {
    for (const side of [1, -1]) {
      const { run, s, w } = calm(region);
      w.pos = v3(side * 7000, 2500, end * 9000); w.vel = v3(0, 0, -200);
      run.give('home');
      const { seen, look } = watch(w);
      expect(until(run, s, 420, () => parked(w), look)).toBeLessThan(420);
      expect(w.landing!.rounds).toBe(0);
      expect(Math.abs(seen.touch!.x)).toBeLessThan(6); expect(Math.abs(seen.touch!.z)).toBeLessThan(1300); expect(Math.abs(seen.touch!.z)).toBeGreaterThan(600);
      expect(seen.sink).toBeLessThan(2); expect(seen.speed).toBeLessThan(82); expect(seen.wheels).toBe(1);
      expect(seen.low).toBeGreaterThan(60); expect(seen.jump).toBeLessThan(5); expect(seen.off).toBeLessThan(0.01);
      expect([Math.round(w.pos.x / 3), Math.round(w.pos.z / 3)]).toEqual([LANDING.stand / 3, SHELTERS[1] / 3]);
      expect(len(w.vel)).toBe(0);
      expect(Math.abs(axes(w.att).fwd.x)).toBeGreaterThan(0.99);
    }
  }, 60000);
  it('takes no more orders on the ground, and nothing there hurts it', () => {
    const { run, s, w } = calm();
    run.give('home');
    until(run, s, 420, () => parked(w));
    expect(run.orders(s).choices).toEqual([]);
    run.give('join'); w.hit(['fuselage', 'fuselage', 'fuselage'], 0);
    until(run, s, 5, () => false);
    expect([parked(w), w.hurt, w.down]).toEqual([true, false, false]);
    expect(said(run)).toMatch(/Turning in to land.*Wheels are down.*Leaving the runway.*Parked/);
    expect(run.report(s).facts.find(f => f[0] === 'Your wingman')).toBeTruthy();
  });
  it('comes back to you when you call it off final', () => {
    const { run, s, w } = calm();
    run.give('home');
    until(run, s, 300, () => w.landing?.stage === 'final' && Math.abs(w.pos.z) < 4000);
    run.give('join');
    let low = Infinity;
    until(run, s, 60, () => false, () => { low = Math.min(low, above(w.pos)); });
    expect([w.landing, w.gear]).toEqual([null, 0]); expect(low).toBeGreaterThan(50);
  });
  it('lands damaged without an order, and the fire is put out', () => {
    const { run, s, w } = calm();
    w.hit(w.damage.harm('engine', 0.8) ? ['engine'] : [], 1);
    expect(w.hurt).toBe(true);
    until(run, s, 420, () => w.landing?.stage === 'final' && above(w.pos) < 30);
    w.damage.fire = 0;
    expect(until(run, s, 200, () => parked(w))).toBeLessThan(200);
    expect(w.damage.fire).toBeNull(); expect(w.down).toBe(false);
    expect(run.report(s).facts.find(f => f[0] === 'Your wingman')![1]).toMatch(/^Landed safely with damage/);
  });
  it('goes around while you stand on the runway, and lands once you are off it', () => {
    const { run, s, w } = calm();
    run.give('home');
    until(run, s, 300, () => w.landing?.stage === 'final');
    stand(s, 0, 200);
    let low = Infinity;
    expect(until(run, s, 200, () => w.landing?.stage === 'around')).toBeLessThan(200);
    until(run, s, 120, () => false, () => { low = Math.min(low, off(w.pos, s.pos)); });
    expect(said(run)).toMatch(/runway is not free. Going around/);
    expect([w.landing!.stage, w.landing!.rounds]).toEqual(['wait', 1]); expect(low).toBeGreaterThan(40);
    stand(s, 90, -500);
    expect(until(run, s, 400, () => parked(w))).toBeLessThan(400);
  });
  it('lets you land first when you are on final', () => {
    const { run, s, w } = calm();
    run.give('home');
    until(run, s, 300, () => w.landing?.stage === 'final');
    const end = w.landing!.end;
    s.pos = v3(0, FIELD.elevation + 200, end * 5000); s.vel = v3(0, -4, -end * 75);
    run.step(s, STEP);
    expect(w.landing!.coming).toBe(false);
    expect(said(run)).toMatch(/You go first/);
    until(run, s, 20, () => false);
    expect(w.landing!.coming).toBe(false);
  });
  it('two wingmen come down one after the other, the damaged one first', () => {
    const { run, s } = calm('lapland', 'geese'), [two, three] = run.wings;
    expect(run.wings).toHaveLength(2);
    three.hurt = true;
    run.give('home');
    let near = Infinity, both = false; const order: string[] = [];
    const t = until(run, s, 700, () => parked(two) && parked(three), () => {
      near = Math.min(near, off(two.pos, three.pos)); both ||= onStripNow(two.pos) && onStripNow(three.pos);
      for (const w of run.wings) if (w.landed && !order.includes(w.who.name)) order.push(w.who.name);
    });
    expect(t).toBeLessThan(700); expect(order).toEqual(['Three', 'Two']); expect(both).toBe(false); expect(near).toBeGreaterThan(25);
  }, 60000);
});

describe('the end of a mission', () => {
  const home = (waits: boolean) => { const c = calm(); c.run.waits = waits; c.m.phase = 'home'; c.w.pos = v3(-1700, FIELD.elevation + 900, 0); return c; };
  it('comes at once where nobody asked it to wait', () => { const { run, s, m } = home(false); stand(s, 0, 0); until(run, s, 1, () => false); expect(m.phase).toBe('done'); });
  it('comes soon when you stay on the runway', () => {
    const { run, s, m } = home(true); stand(s, 0, 0);
    run.step(s, STEP); expect(run.ending).toMatch(/Roll off the runway/);
    const t = until(run, s, 60, () => m.phase === 'done'); expect(t).toBeGreaterThan(10); expect(t).toBeLessThan(20);
  });
  it('waits beside the runway until your wingman has landed after you', () => {
    const { run, s, m, w } = home(true); stand(s, 90, -500);
    const t = until(run, s, 420, () => m.phase === 'done');
    expect(t).toBeLessThan(420); expect(parked(w)).toBe(true);
    expect(run.report(s).success).toBe(true);
  });
  it('comes when you have seen enough', () => { const { run, s, m } = home(true); stand(s, 90, -500); until(run, s, 30, () => false); expect(m.phase).toBe('home'); run.leave(); run.step(s, STEP); expect(m.phase).toBe('done'); });
  it('takes them back to your wing when you take off again', () => {
    const { run, s, w } = home(true); stand(s, 90, -500); until(run, s, 20, () => false); expect(w.landing).not.toBeNull();
    Object.assign(s, { onGround: false, pos: v3(0, 2500, -9000), vel: v3(0, 0, -200) }); until(run, s, 2, () => false); expect(w.landing).toBeNull();
  });
});
