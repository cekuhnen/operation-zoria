import { Mesh, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Airframe, SU35, type Part } from '../src/sim/airframe';
import { BearHunt } from '../src/sim/bearHunt';
import { bomberAttitude, createBomber, stepBomber } from '../src/sim/bomber';
import { STEP, axes, createFlight } from '../src/sim/flight';
import { standardLoad } from '../src/sim/loadout';
import { type Vec3, dot, fromHeadingPitch, v3 } from '../src/sim/math';
import { bearOutline, outside, through, touch } from '../src/sim/outline';
import { BEAR, airframe, batter, giving, handle, outlineOf } from '../src/sim/tu95';
import { type Hit, type Target, Weapons, leadDirection } from '../src/sim/weapons';
import { GunAim } from '../src/sim/gunAim';
import { LEVELS } from '../src/sim/levels';
import { Debris } from '../src/render/debris';
import { Tu95 } from '../src/render/tu95';

const FAR = v3(0, 1e7, 0), level = { x: 0, y: 0, z: 0, w: 1 };
const first = (off: Vec3, dir: Vec3) => through(off, dir)?.parts[0];
const flown = (parts: Part[], seconds: number, each?: (b: ReturnType<typeof createBomber>) => void) => {
  const b = createBomber(v3(0, 5000, 0), 0, BEAR.speed), f = airframe();
  for (const p of parts) f.harm(p, 0.8);
  for (let t = 0; t < seconds; t += STEP) { handle(b, f); stepBomber(b, FAR, STEP); each?.(b); }
  return b;
};

describe('where a round strikes the Tu-95', () => {
  it('reaches every part from the side, from behind and from below', () => {
    const side = v3(1, 0, 0), ahead = v3(0, 0, 1), up = v3(0, 1, 0);
    expect(first(v3(0, 5, -20), side)).toBe('tail'); expect(first(v3(0, 0.2, -23.4), side)).toBe('guns'); expect(first(v3(0, 0, 3), side)).not.toBeUndefined();
    expect(first(v3(-22, -0.6, 0), ahead)).toBe('left'); expect(first(v3(22, -0.6, 0), ahead)).toBe('right'); expect(first(v3(0, 0.2, 0), ahead)).toBe('guns');
    expect(first(v3(-13, -0.6, 0), up)).toBe('engine'); expect(first(v3(-6.4, -0.6, 3), up)).toBe('engine2'); expect(first(v3(6.4, -0.6, 3), up)).toBe('engine3'); expect(first(v3(13, -0.6, 0), up)).toBe('engine4');
    expect(first(v3(0, 0, 18), up)).toBe('radar'); expect(first(v3(0, 0, -2.5), up)).toBe('fuel'); expect(first(v3(0, 0, -9), up)).toBe('hydraulics');
  });
  it('misses where there is only air', () => { expect(through(v3(12, 0, 15), v3(0, 1, 0))).toBeNull(); expect(through(v3(20, 4, 0), v3(0, 0, 1))).toBeNull(); });
  it('is not stopped by a tail gun that is already gone', () => { expect(through(v3(0, 0.2, 0), v3(0, 0, 1), p => p === 'guns')!.parts).not.toContain('guns'); });
  it('lies where the bomber is drawn', () => {
    const box = new Tu95().size(), hits = (from: Vec3, to: Vec3) => !!touch(from, to, bearOutline(() => level));
    const reach = (at: (d: number) => [Vec3, Vec3]) => { let d = 40; while (d > 0 && !hits(...at(d))) d -= 0.1; return d; };
    // The tips are swept far back.
    expect(Math.abs(reach(d => [v3(d, 30, 12), v3(d, -30, 12)]) - box.x / 2)).toBeLessThan(1);
    expect(Math.abs(reach(d => [v3(0, 30, d), v3(0, -30, d)]) - 24.2)).toBeLessThan(1); expect(Math.abs(reach(d => [v3(0, 30, -d), v3(0, -30, -d)]) - 22)).toBeLessThan(1);
  });
  it('banks and turns with it', () => {
    const b = createBomber(v3(), 1.1, 200); b.bank = 0.4;
    const att = bomberAttitude(b), o = outlineOf(b), tip = outside(att, v3(22, -0.6, -11)), down = outside(att, v3(0, 5, 0));
    expect(touch(v3(tip.x + down.x, tip.y + down.y, tip.z + down.z), v3(tip.x - down.x, tip.y - down.y, tip.z - down.z), o)).not.toBeNull();
    expect(touch(v3(22, 5, 11), v3(22, -5, 11), o)).toBeNull();
  });
  it('shows a flash on the skin that flies along', () => {
    const w = new Weapons(), b = createBomber(v3(0, 5000, 0), 0, 200), t: Target = { pos: b.pos, vel: v3(0, 0, -200), reach: 13, outline: outlineOf(b) }, s = createFlight('air');
    s.pos = v3(0, 9000, 0);
    w.bullets.push({ pos: v3(-40, 5005, 20), vel: v3(1000, 0, -200), age: 0 });
    let hits: Hit[] = [];
    for (let i = 0; i < 10 && !hits.length; i++) { b.pos.z -= 200 * STEP; hits = w.step(s, [t], 0, STEP); }
    expect(hits.length).toBe(1);
    const m = w.impacts[0], z = m.pos.z;
    expect(Math.abs(m.pos.x)).toBeLessThan(1); expect(m.drift).toEqual(t.vel);
    w.step(s, [null], 0, STEP); expect(m.pos.z - z).toBeCloseTo(-200 * STEP, 3);
  });
});

describe('what damage does to the Tu-95', () => {
  const gun = (off: Vec3, way: Vec3): Hit => ({ target: 0, by: 'gun', pos: v3(), off, way });
  it('keeps a mark for every hole, up to a limit', () => {
    const f = airframe(); for (let i = 0; i < 5; i++) batter(f, level, v3(0, 0, -200), gun(v3(20, 5, 10), v3(0, -1, 0)), 0);
    expect(f.marks.length).toBe(5); expect(Math.abs(f.marks[0].at.y)).toBeLessThan(1.5);
    for (let i = 0; i < 200; i++) f.marks.length < BEAR.marks && batter(f, level, v3(0, 0, -200), gun(v3(20, 5, 10), v3(0, -1, 0)), 0);
    expect(f.marks.length).toBeLessThanOrEqual(BEAR.marks);
  });
  it('hangs towards a torn wing and is slower, but holds its course', () => {
    const whole = flown([], 120), left = flown(['left'], 120), right = flown(['right'], 120);
    expect(left.bank).toBeLessThan(-0.08); expect(right.bank).toBeGreaterThan(0.08); expect(left.speed).toBeLessThan(whole.speed * 0.9);
    expect(Math.abs(Math.sin(left.heading))).toBeLessThan(0.1);
  });
  it('wanders without its tail', () => {
    const sway = (p: Part[]) => { let most = 0; flown(p, 90, b => { most = Math.max(most, Math.abs(b.bank)); }); return most; };
    expect(sway([])).toBe(0); expect(sway(['tail'])).toBeGreaterThan(0.1);
  });
  it('turns back when it has lost too much fuel, and launches nothing more', () => {
    const m = new BearHunt(4, standardLoad('bear')), s = createFlight('runway');
    for (const b of m.fighters) b.gone = 'left';
    m.bear.frame.harm('fuel', 0.8);
    for (let t = 0; t < 200 && m.phase === 'defend'; t += STEP) m.step(s, STEP);
    expect(m.turned).toBe(true); expect(m.launches).toBe(0); expect(m.phase).toBe('home'); expect(m.objective(s)).toContain('turned back');
  });
  it('can be locked from further away without power for its jammer', () => {
    const m = new BearHunt(4, standardLoad('bear')), was = m.bear.faint!;
    m.bear.frame.harm('electrics', 0.8); (m as unknown as { wound(h: Hit): void }).wound({ ...gun(v3(20, 5, 10), v3(0, -1, 0)), target: m.prize });
    expect(m.bear.faint).toBeGreaterThan(was);
  });
  it('is drawn torn, and whole again for the next one', () => {
    const t = new Tu95(), f = airframe(), body = t.group.children.flatMap(c => c instanceof Mesh ? [c] : []).sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count)[0], now = () => body.geometry.getAttribute('position').array.slice(), was = now();
    f.harm('left', 0.8); f.harm('tail', 0.8); t.hurt(f); expect(now()).not.toEqual(was);
    t.hurt(undefined); expect(now()).toEqual(was);
  });
});

describe('how it burns and gives way', () => {
  const burnt = (hurt: [Part, number][]) => { const f = airframe(); for (const [p, k] of hurt) f.harm(p, k); f.fire = 0; return f; };
  it('burns where it was hit, and the fire stays there', () => {
    for (const e of ['engine', 'engine2', 'engine3', 'engine4'] as const) {
      const f = burnt([[e, 0.8]]), at = f.trails(v3(), level).find(t => t.kind === 'fire')!;
      expect(at.part).toBe(e);
      f.harm(e === 'engine' ? 'engine4' : 'engine', 1); expect(f.burning).toBe(e);
      // The other broken engine still smokes.
      expect(f.trails(v3(), level).filter(t => t.kind === 'smoke').length).toBe(1);
    }
    expect(burnt([['fuel', 0.8]]).burning).toBe('fuel'); expect(burnt([['left', 1]]).burning).toBe('engine'); expect(burnt([['right', 1]]).burning).toBe('engine4');
    const su = new Airframe(SU35); su.harm('engine2', 0.8); su.fire = 0; expect(su.burning).toBe('engine2');
  });
  it('bursts at the broken place, and only a warhead makes that large', () => {
    const f = airframe(); f.harm('right', 1);
    const gun = giving(f, level, v3(0, 5000, 0), 'break', 'gun'), missile = giving(f, level, v3(0, 5000, 0), 'break', 'missile');
    expect(gun.pos.x).toBeGreaterThan(12); expect(gun.size).toBeLessThan(10); expect(missile.size).toBeGreaterThan(gun.size * 2); expect(missile.pos).toEqual(gun.pos);
  });
});

describe('what comes off it', () => {
  const hit = (f: Airframe, off: Vec3, way: Vec3, n: number) => { for (let i = 0; i < n; i++) batter(f, level, v3(0, 0, -200), { target: 0, by: 'gun', pos: v3(), off, way }, 0); };
  it('throws scraps for every shell, and loses its rudder, a wing or its whole tail in one piece', () => {
    const t = new Tu95(), f = airframe(); t.hurt(f); expect(t.shed.length).toBe(0);
    hit(f, v3(-20, 5, 9), v3(0, -1, 0), 1); t.hurt(f); expect(t.shed.length).toBeGreaterThan(1); expect(t.shed.every(s => !s.mesh)).toBe(true);
    t.shed.length = 0; t.hurt(f); expect(t.shed.length).toBe(0);
    f.harm('tail', 0.5); t.hurt(f); const rudder = t.shed.filter(s => s.mesh); expect(rudder.length).toBe(1); expect(rudder[0].at.z).toBeGreaterThan(17);
    t.shed.length = 0; f.harm('left', 1); t.hurt(f); const wing = t.shed.filter(s => s.mesh).sort((a, b) => b.size - a.size)[0]; expect(wing.size).toBeGreaterThan(8); expect(wing.at.x).toBeLessThan(-15);
    const g = airframe(), other = new Tu95(); other.hurt(g); g.harm('fuselage', 1); other.hurt(g);
    const tail = other.shed.filter(s => s.mesh).sort((a, b) => b.size - a.size)[0]; expect(tail.size).toBeGreaterThan(14); expect(tail.at.z).toBeGreaterThan(14);
  });
  it('is not shed twice when another model takes over, and not at all by old damage', () => {
    const a = new Tu95(), b = new Tu95(), f = airframe(); a.hurt(f); f.harm('tail', 0.5); a.hurt(f); expect(a.shed.some(s => s.mesh)).toBe(true);
    b.hurt(f); expect(b.shed.length).toBe(0);
    const old = airframe(); old.harm('left', 1); b.hurt(old); expect(b.shed.length).toBe(0);
  });
  it('falls behind the bomber and is gone in the end', () => {
    const t = new Tu95(), f = airframe(), d = new Debris(), q = new Quaternion(), pos = v3(0, 4000, 0), eye = new Vector3(0, 4000, 0);
    let time = 1; const tick = () => { time += STEP; pos.z -= 200 * STEP; t.hurt(f); d.take('b', pos, q, t.shed, time); d.update(time, eye); };
    tick(); tick(); f.harm('left', 1); tick(); expect(d.count.large).toBeGreaterThan(0); expect(d.count.small).toBeGreaterThan(30);
    for (let i = 0; i < 120; i++) tick();
    const wing = d.group.children.filter(c => c instanceof Mesh).sort((a, b) => a.position.y - b.position.y)[0]; expect(wing.position.y).toBeLessThan(-5); expect(wing.position.z).toBeGreaterThan(pos.z); expect(wing.position.z).toBeLessThan(0);
    for (let i = 0; i < 30 * 60; i++) tick(); expect(d.count).toEqual({ large: 0, small: 0 });
  });
});

describe('the gun help on something this large', () => {
  /** Behind it, with the nose where a round would meet this place on it. */
  const aim = (spot: Vec3, o: { trigger?: boolean; off?: Vec3 } = {}) => {
    const w = new Weapons(undefined, LEVELS.pilot), b = createBomber(v3(0, 5000, 0), 0, 200), f = airframe(), t: Target & { frame: Airframe } = { pos: b.pos, vel: v3(0, 0, -200), reach: 13, outline: outlineOf(b), frame: f }, s = createFlight('air');
    Object.assign(s, { pos: v3(0, 5030, 800), vel: v3(0, 0, -200) });
    const point = (p: Vec3) => { const d = leadDirection(s, { ...t, pos: v3(t.pos.x + p.x, t.pos.y + p.y, t.pos.z - p.z) }); s.att = fromHeadingPitch(Math.atan2(d.x, -d.z), Math.asin(d.y)); };
    point(spot); w.trigger = !!o.trigger; w.step(s, [t], 0, STEP);
    return { w, t, s, f, point, part: () => w.spot ? t.outline!.spots[w.spot.n].part : null };
  };
  it('goes for the part you point at', () => {
    for (const s of outlineOf(createBomber(v3(), 0, 200)).spots.filter(q => ['engine', 'engine2', 'engine3', 'engine4', 'left', 'right', 'tail'].includes(q.part))) {
      const { w, t, s: you, part } = aim(s.at); expect(part()).toBe(s.part);
      expect(dot(leadDirection(you, w.aimed(t)), axes(you.att).fwd)).toBeGreaterThan(0.99999); expect(w.onTarget(you, t)).toBe(true);
    }
  });
  it('comes to the middle from far off, and moves on when you push it over', () => {
    const a = aim(v3(-60, 0, 0), { trigger: true }); expect(a.part()).toBeNull();
    a.point(v3(0, 0, 0)); a.w.step(a.s, [a.t], 0, STEP); expect(a.part()).not.toBeNull();
    a.point(v3(-5.5, 0, 2)); a.w.step(a.s, [a.t], 0, STEP); expect(a.part()).toBe('engine2');
    a.point(v3(-8, 0, 2)); a.w.step(a.s, [a.t], 0, STEP); expect(a.part()).toBe('engine2');
    a.f.harm('engine2', 1); a.w.step(a.s, [a.t], 0, STEP); expect(a.part()).toBe('engine');
  });
  it('flies the nose onto an engine, not onto the middle', () => {
    const a = aim(v3(9, 0, 2), { trigger: true }), help = new GunAim(), c = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
    a.w.trigger = false; a.w.step(a.s, [a.t], 0, STEP); expect(a.part()).toBe('engine3');
    const you = help.steer(a.s, c, true, a.w, a.t, 0, STEP); expect(you.yaw).toBeLessThan(0);
    // The middle lies much further to the left.
    a.w.spot = null; expect(new GunAim().steer(a.s, c, true, a.w, a.t, 0, STEP).yaw).toBeLessThan(you.yaw);
  });
});
