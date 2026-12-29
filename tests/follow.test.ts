import { describe, expect, it } from 'vitest';
import { createFlight } from '../src/sim/flight';
import { FOLLOW, Follow, callIt } from '../src/sim/follow';
import { loadout } from '../src/sim/loadout';
import { type Vec3, dot, len, norm, v3 } from '../src/sim/math';
import { type Missile, Weapons } from '../src/sim/weapons';

const DT = 1 / 60;
const shot = (more: Partial<Missile> = {}): Missile => ({ id: 0, age: 1, target: 0, spent: false, kind: 'ir', trail: [], pos: v3(0, 3000, 0), vel: v3(0, 0, -600), ...more });
const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const burst = (pos: Vec3, size = 14, more = {}) => ({ pos, size, age: 0, ...more });

describe('the view that follows a weapon', () => {
  it('takes the newest of your own weapons, and each one only once', () => {
    const f = new Follow(), a = shot(), b = shot({ id: 1 });
    expect(f.next([])).toBeNull();
    expect(f.next([a, shot({ wing: true }), shot({ pair: true }), shot({ post: true }), shot({ far: true })])).toBe(a);
    f.start(a);
    expect(f.next([a])).toBeNull();
    expect(f.next([a, b])).toBe(b);
    expect(f.next([shot({ spent: true })])).toBeNull();
  });

  it('flies a little behind and above it and looks where it goes', () => {
    const f = new Follow(), m = shot();
    f.start(m);
    const s = f.update(m.pos, DT)!, off = sub(s.eye, m.pos);
    expect(off.z).toBeCloseTo(FOLLOW.back); expect(off.y).toBeCloseTo(FOLLOW.up); expect(len(off)).toBeLessThan(10);
    expect(norm(sub(s.look, s.eye)).z).toBeLessThan(-0.95);
  });

  it('keeps a steady picture while a bomb turns to fall straight down', () => {
    const f = new Follow(), m = shot({ kind: 'gbu', vel: v3(0, 0, -200) });
    f.start(m);
    let up = f.update(m.pos, DT)!.up;
    for (let i = 0; i <= 240; i++) {
      const a = Math.min(1, i / 180) * Math.PI / 2; m.vel = v3(0, -200 * Math.sin(a), -200 * Math.cos(a));
      const s = f.update(m.pos, DT)!, way = norm(sub(s.look, s.eye));
      expect(dot(s.up, up)).toBeGreaterThan(0.99); expect(Math.abs(dot(way, s.up))).toBeLessThan(0.2);
      up = s.up;
    }
  });

  it('draws back at the explosion, stays a few seconds, and then lets go', () => {
    const f = new Follow(), m = shot(), old = burst(m.pos, 90), all = [old];
    f.start(m, all); f.update(m.pos, DT, all);
    m.spent = true; all.push(burst({ ...m.pos }));
    let t = 0, s = f.update(m.pos, DT, all), last = s!;
    while (s) { last = s; t += DT; s = f.update(m.pos, DT, all); }
    expect(t).toBeCloseTo(FOLLOW.stay, 1);
    // Drawn back for the new explosion, not for the larger one that was there before.
    expect(len(sub(last.eye, m.pos))).toBeGreaterThan(FOLLOW.least); expect(len(sub(last.eye, m.pos))).toBeLessThan(FOLLOW.least * 1.1);
    expect(len(sub(last.look, m.pos))).toBeLessThan(0.1);
    expect(f.weapon).toBeNull();
  });

  it('swings round to see an explosion from the side after a dive', () => {
    const f = new Follow(), m = shot({ kind: 'gbu', vel: v3(0, 0, -200) }), all: ReturnType<typeof burst>[] = [];
    f.start(m); f.update(m.pos, DT);
    m.vel = v3(0, -200, 0); for (let i = 0; i < 120; i++) f.update(m.pos, DT);
    m.spent = true; all.push(burst(m.pos, 42));
    let s = f.update(m.pos, DT, all)!;
    for (let t = 0; t < 2; t += DT) { const next = f.update(m.pos, DT, all)!; expect(dot(next.up, s.up)).toBeGreaterThan(0.99); s = next; }
    const way = norm(sub(s.look, s.eye));
    // Still from where it came, and with room between the camera and the ground.
    expect(way.z).toBeLessThan(-0.7); expect(way.y).toBeGreaterThan(-0.7); expect(s.eye.y - m.pos.y).toBeGreaterThan(20);
  });

  it('makes room for the larger explosion if the target went off just before the bomb', () => {
    const f = new Follow(), m = shot(), all = [burst(m.pos, 24)];
    f.start(m); m.spent = true;
    f.update(m.pos, DT, all); all.push(burst(m.pos, 42));
    let s = f.update(m.pos, DT, all)!; for (let t = 0; t < 2; t += DT) s = f.update(m.pos, DT, all)!;
    expect(len(sub(s.eye, m.pos))).toBeGreaterThan(42 * FOLLOW.far);
  });

  it('goes along with the fire of an aircraft that blew up', () => {
    const f = new Follow(), m = shot(), b = burst({ ...m.pos }, 14, { vel: v3(200, 0, 0) });
    f.start(m); m.spent = true;
    f.update(m.pos, DT, [b]); b.age = 2;
    const s = f.update(m.pos, DT, [b])!;
    expect(s.look.x).toBeGreaterThan(100); expect(s.look.x).toBeLessThan(200);
  });

  it('leaves soon where a weapon ended without an explosion, and waits while the game is paused', () => {
    const f = new Follow(), m = shot();
    f.start(m); m.spent = true;
    for (let i = 0; i < 600; i++) expect(f.update(m.pos, 0)).not.toBeNull();
    let t = 0; while (f.update(m.pos, DT)) t += DT;
    expect(t).toBeCloseTo(FOLLOW.miss, 1);
  });

  it('follows a bomb from the jet to the ground, although nothing is left of it there', () => {
    const w = new Weapons(loadout(4), undefined, 'mk'), jet = createFlight('air'), f = new Follow();
    w.hang({ rails: [null, 'mk', null, null, null, null, null, null].slice(0, w.load.rails.length) as typeof w.load.rails, pod: false });
    w.step(jet, [null], 0, DT); w.choose('mk', null);
    expect(w.launch(jet, 0)).toBe(true);
    const m = f.next(w.flying)!, all: ReturnType<typeof burst>[] = [];
    expect(callIt(m)).toBe('bomb');
    f.start(m);
    let after = 0;
    for (let i = 0; i < 60 * 120; i++) {
      w.step(jet, [null], 0, DT); for (const b of w.bangs.splice(0)) all.push(burst(b.pos, b.size));
      if (!f.update(m.pos, DT, all)) break;
      if (!w.flying.includes(m)) after += DT;
    }
    expect(all).toHaveLength(1); expect(after).toBeCloseTo(FOLLOW.stay, 1);
  });
});
