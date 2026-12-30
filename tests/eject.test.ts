import { beforeEach, describe, expect, it } from 'vitest';
import type { Mesh } from 'three';
import { forTouch } from '../src/input/wording';
import { Gripen } from '../src/render/gripen';
import { EJECTED, Ejection, SEAT } from '../src/sim/eject';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import { standardLoad } from '../src/sim/loadout';
import { fromHeadingPitch, len, qmul, scale, v3 } from '../src/sim/math';
import type { Duel } from '../src/sim/duel';
import { FALL } from '../src/sim/underFire';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const hands = (over: Partial<Controls> = {}): Controls => ({ pitch: 0, roll: 0, yaw: 0, throttle: 0.6, burner: false, brake: false, gear: false, ...over });
const over = { x: 0, y: 0, z: 1, w: 0 };
/** A jet this high above the ground, pointing and flying along this pitch. */
const jet = (height: number, pitch = 0, speed = 210, upsideDown = false): Flight => {
  const s = createFlight('air'), att = fromHeadingPitch(0, pitch);
  s.pos.y = Math.max(0, groundHeight(s.pos.x, s.pos.z)) + height; s.vel = scale(axes(att).fwd, speed); s.att = upsideDown ? qmul(att, over) : att;
  return s;
};
/** Leave it, and let both go on until the scene ends. */
function leave(s: Flight, c = hands()) {
  const out = new Ejection(s, c); let top = out.pos.y, hardest = 0, was = out.vel;
  while (!out.over) { step(s, out.controls, undefined, STEP); out.step(s, STEP); top = Math.max(top, out.pos.y); hardest = Math.max(hardest, len(v3(out.vel.x - was.x, out.vel.y - was.y, out.vel.z - was.z)) / STEP); was = out.vel; }
  return { out, top, hardest };
}

describe('ejecting', () => {
  beforeEach(() => useRegion('gotland'));

  it('works standing still on the runway', () => {
    const s = createFlight('runway'), from = s.pos.y, { out, top } = leave(s);
    expect(top - from).toBeGreaterThan(40); expect(top - from).toBeLessThan(120);
    expect(out.fate).toBe('safe');
    // The empty jet stays where it stood.
    expect(len(s.vel)).toBe(0); expect(s.crashed).toBeNull();
  });
  it('throws you clear of the jet, and leaves you under an open parachute', () => {
    const s = jet(2000), { out } = leave(s);
    expect(out.open).toBe(1); expect(out.vel.y).toBeCloseTo(-SEAT.chute, 0); expect(out.fate).toBeNull();
    expect(len(v3(s.pos.x - out.pos.x, s.pos.y - out.pos.y, s.pos.z - out.pos.z))).toBeGreaterThan(500);
    expect(['safe', 'sea']).toContain(out.finish(s));
  });
  it('passes well over the fin at every speed', () => {
    for (const speed of [70, 140, 210, 330]) {
      const s = jet(2000, 0, speed), out = new Ejection(s, hands()); let near = Infinity;
      for (let t = 0; t < 4; t += STEP) {
        step(s, out.controls, undefined, STEP); out.step(s, STEP);
        const { up, fwd } = axes(s.att), d = v3(out.pos.x - s.pos.x, out.pos.y - s.pos.y, out.pos.z - s.pos.z), back = -(d.x * fwd.x + d.y * fwd.y + d.z * fwd.z);
        if (back > 2 && back < 8) near = Math.min(near, d.x * up.x + d.y * up.y + d.z * up.z);
      }
      expect(near, `${speed} m/s`).toBeGreaterThan(3.5);
    }
  });
  it('is too late upside down or in a dive close to the ground, but not a little higher', () => {
    expect(leave(jet(50, 0, 150, true)).out.fate).toBe('hurt');
    expect(leave(jet(120, -0.9)).out.fate).toBe('hurt');
    expect(leave(jet(1200, 0, 150, true)).out.finish(jet(1200))).not.toBe('hurt');
    expect(leave(jet(50)).out.fate).not.toBe('hurt');
  });
  it('lets the empty jet roll off and go down', () => {
    const s = jet(1500), out = new Ejection(s, hands()); for (let t = 0; t < 120 && !s.crashed; t += STEP) { step(s, out.controls, undefined, STEP); out.step(s, STEP); }
    expect(s.crashed).not.toBeNull(); expect(out.wrecked).not.toBeNull();
  });
  it('shows an end to every scene within a quarter of a minute or so', () => {
    for (const h of [5, 60, 400, 3000, 9000]) expect(leave(jet(h)).out.time, `${h} m`).toBeLessThan(17);
  });
  it('is written down once in the debriefing, and costs the jet', () => {
    for (const kind of ['duel', 'raid', 'strike'] as const) {
      const run = new Sortie({ kind, seed: 1, level: 'pilot', wing: true }, standardLoad(kind)), s = jet(3000), out = new Ejection(s, hands());
      run.eject(s, out);
      while (!out.over) { step(s, out.controls, undefined, STEP); run.step(s, STEP); out.step(s, STEP); }
      out.finish(s); s.crashed = EJECTED;
      const r = run.report(s);
      expect(r.success).toBe(false); expect(r.headline).toBe('Mission lost. You ejected');
      expect(r.events.filter(e => e.text === EJECTED).length, kind).toBe(1);
      expect(r.facts.find(f => f[0] === EJECTED)?.[1]).toMatch(/^From 3000 m\. (Landed|Picked up)/);
      expect(run.result(r).note).toBe(EJECTED); expect(run.outcome(s, r).crashed).toBe(true);
      // The wingman waits near you and does not follow the empty jet into the ground.
      expect(run.wing!.down).toBe(false); expect(run.wing!.order).toBe('hold');
    }
  }, 30000);
  it('leaves the wingmen on the ground when you eject on the runway', () => {
    const run = new Sortie({ kind: 'geese', seed: 1, level: 'pilot', wing: true }, standardLoad('geese')), s = createFlight('runway'); run.lineUp(s);
    const out = new Ejection(s, hands()), at = run.wings.map(w => ({ ...w.pos })); run.eject(s, out);
    while (!out.over) { step(s, out.controls, undefined, STEP); run.step(s, STEP); out.step(s, STEP); }
    run.wings.forEach((w, i) => expect(len(v3(w.pos.x - at[i].x, 0, w.pos.z - at[i].z))).toBeLessThan(2));
    expect(run.radio.log.map(c => c.from)).toEqual(['GROUND']);
  });
  it('takes canopy and pilot off the empty jet, from every view', () => {
    const g = new Gripen(), seen = () => { let n = 0; g.group.traverseVisible(o => { if ((o as Mesh).isMesh) n++; }); return n; };
    g.fromSeat = false; const whole = seen(); g.left = true; g.fromSeat = false; const bare = seen();
    // Frames, pilot and glass go; the windscreen and its frame come in their place.
    expect(whole - bare).toBe(1);
    g.left = false; g.fromSeat = false; expect(seen()).toBe(whole);
  });
  it('names the button on a touch screen', () => {
    expect(forTouch('9 s left, or press Shift+E twice to eject')).toBe('9 s left, or tap EJECT twice to eject');
    expect(forTouch('Press Shift+E again to eject')).toBe('Tap EJECT again to eject');
    expect(forTouch('Your parachute is open\nPress any key to go on')).toBe('Your parachute is open\nTap to go on');
  });
});

describe('a jet that was shot down', () => {
  beforeEach(() => useRegion('lofoten'));
  /** Broken by a missile at this height. */
  const broken = (height: number) => {
    const run = new Sortie({ kind: 'duel', seed: 1, level: 'pilot', wing: true }, standardLoad('duel')), m = run.mission as Duel, s = jet(height);
    run.step(s, STEP);
    m.damage.harm('left', 9);
    m.missiles.push({ id: 5000, age: 1, target: 0, spent: false, trail: [], pos: { ...s.pos }, vel: { ...s.vel } });
    run.step(s, STEP);
    return { run, m, s };
  };
  const tick = ({ run, m, s }: ReturnType<typeof broken>, c = hands({ pitch: 1 })) => { step(s, m.damage.limit(c), undefined, STEP); run.step(s, STEP); };

  it('falls for a few seconds, does not obey the stick, and then blows up', () => {
    const w = broken(4000), { m, s } = w, high = s.pos.y; let t = 0;
    expect(m.doom?.why).toMatch(/^You were shot down by a missile/); expect(s.crashed).toBeNull();
    expect(m.launch(s)).toMatch(/Eject/); expect(m.drop(s)).toMatch(/Eject/);
    while (!s.crashed && t < 20) { m.weapons.trigger = true; tick(w); t += STEP; }
    expect(t).toBeCloseTo(FALL, 0); expect(s.pos.y).toBeLessThan(high - 50);
    expect(m.weapons.used.rounds).toBe(0);
    const r = w.run.report(s);
    expect(r.headline).toBe('Mission lost. You were shot down by a missile');
    expect(r.events.map(e => e.text)).toContain('Your jet was broken by a missile');
  });
  it('gives the same reason when the ground comes first', () => {
    const w = broken(60); let t = 0; while (!w.s.crashed && t < 20) { tick(w); t += STEP; }
    expect(t).toBeLessThan(FALL); expect(w.s.crashed).toMatch(/shot down by a missile/);
  });
  it('can be left in time, also after a moment of fright', () => {
    for (const wait of [0.5, 2, 4, 5.5]) {
      const w = broken(3000), { m, s, run } = w; for (let t = 0; t < wait; t += STEP) tick(w);
      expect(s.crashed, `${wait} s`).toBeNull();
      const out = new Ejection(s, hands()); run.eject(s, out);
      while (!out.over) { step(s, m.damage.limit(out.controls), undefined, STEP); run.step(s, STEP); out.step(s, STEP); }
      expect(out.finish(s), `${wait} s`).not.toBe('hurt');
      s.crashed = EJECTED; expect(run.report(s).headline).toBe('Mission lost. You ejected');
    }
  });
  it('tells a touch screen the same', () => {
    expect(forTouch('The jet is lost! Press Shift+E to eject: 5 s')).toBe('The jet is lost! Tap EJECT to eject: 5 s');
  });
});
