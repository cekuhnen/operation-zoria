import { describe, expect, it } from 'vitest';
import { type Bandit, flyTowards } from '../src/sim/bandit';
import { BURDEN, JETS, burden, gripenWith, hardest, heft, laden, russian, weigh } from '../src/sim/burden';
import { DUEL, Duel } from '../src/sim/duel';
import { type Controls, type Flight, type Heft, STEP, createFlight, step } from '../src/sim/flight';
import { TANK } from '../src/sim/fuel';
import { Intercept } from '../src/sim/intercept';
import { KINDS, type Loadout, PRESETS, loadout, standardLoad } from '../src/sim/loadout';
import { len, v3 } from '../src/sim/math';
import { Raid } from '../src/sim/raid';
import { FIELD } from '../src/sim/terrain';
import { Weapons } from '../src/sim/weapons';
import { Radio } from '../src/sim/radio';
import { WING, Wingman } from '../src/sim/wingman';
import { Sortie } from '../src/sim/sortie';
import { useRegion } from './heights';

const hands = (o: Partial<Controls> = {}): Controls => ({ pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false, ...o });
const up = (load?: Heft): Flight => { const s = createFlight('air'); s.pos.y = 3000; s.load = load; return s; };
const run = (s: Flight, c: Controls, seconds: number) => { for (let i = 0; i < seconds * 60; i++) step(s, c); return s; };
const every = KINDS.flatMap(k => (PRESETS[k] ?? []).map(p => ({ name: `${k}: ${p.name}`, load: { rails: p.rails, pod: true } as Loadout })));
const heaviest = every.reduce((a, b) => burden(a.load).kg > burden(b.load).kg ? a : b), most = heft(burden(heaviest.load), 'gripen', TANK.normal);

describe('the weight and drag of a load', () => {
  it('adds up what hangs there, and goes with what is launched', () => {
    expect(burden(loadout(0))).toEqual({ kg: 0, area: 0 });
    expect(burden({ rails: ['gbu', 'gbu', 'sdb', null, null, null, 'ir', null], pod: true }).kg).toBe(2 * 230 + 4 * 125 + 147 + 88 + 200);
    const w = new Weapons(loadout(4)), s = createFlight('air'), before = w.burden.kg;
    w.lock = 1; w.launch(s, 0);
    expect(before - w.burden.kg).toBe(BURDEN.ir.kg);
    const bombs = new Weapons({ rails: [null, null, 'mk', null, null, null, null, null], pod: false }, undefined, 'mk'), full = bombs.burden.kg;
    bombs.launch(s, 0);
    expect(full - bombs.burden.kg).toBe(BURDEN.mk.kg);
  });
  it('leaves an empty jet exactly as it was', () => {
    const a = up(), b = up({ mass: 1, drag: 0 });
    for (const c of [hands({ pitch: 1, roll: 0.3 }), hands({ burner: true }), hands({ pitch: -0.5, throttle: 0.2 })]) { run(a, c, 4); run(b, c, 4); }
    expect([a.pos, a.vel, a.att]).toEqual([b.pos, b.vel, b.att]);
  });
  it('makes the jet slower, and its hardest turn wider', () => {
    const fast = (l?: Heft) => len(run(up(l), hands(), 90).vel), hard = (l?: Heft) => { const s = up(l); s.vel.z = -280; let g = 0; for (let i = 0; i < 120; i++) { step(s, hands({ pitch: 1 })); g = Math.max(g, s.g); } return g; };
    const some = heft(burden(standardLoad('strike')), 'gripen', TANK.normal);
    expect(fast(some)).toBeLessThan(fast() - 3);
    expect(fast(most)).toBeLessThan(fast(some) - 3);
    expect(hard(some)).toBeLessThan(hard() - 0.3);
    expect(hardest(most)).toBeGreaterThan(5);
  });
  it('still lets every ready-made load take off without the afterburner, with room to spare', () => {
    for (const { name, load } of every) {
      const s = createFlight('runway'); s.load = heft(burden(load), 'gripen', TANK.full);
      const from = s.pos.z;
      for (let i = 0; i < 60 * 60 && s.onGround && !s.crashed; i++) step(s, hands({ gear: true, pitch: len(s.vel) > 75 * Math.sqrt(s.load.mass) ? 0.6 : 0 }));
      expect(s.crashed, name).toBeNull();
      expect(from - s.pos.z, name).toBeLessThan(FIELD.halfLength * 1.6);
    }
  });
});

describe('the same rule for everybody', () => {
  it('reaches your jet in every mission, armed or not', () => {
    useRegion('carpathians');
    for (const kind of KINDS) {
      const l = { ...standardLoad(kind), pod: true }, m = new Sortie({ kind, seed: 3, level: 'pilot' }, l), s = createFlight('runway');
      s.fuel = m.fuel;
      m.step(s, STEP);
      expect(s.load, kind).toEqual(heft(burden(l), 'gripen', s.fuel));
    }
    const s = createFlight('air'); s.fuel = TANK.normal; new Intercept(1).step(s, STEP);
    expect(s.load).toEqual({ mass: 1, drag: 0 });
  });
  it('slows down Two, until the missiles are gone', () => {
    const pull = (n: number) => laden(gripenWith(n, 'ag', TANK.normal), 60, 420);
    expect(pull(0)).toEqual([60, 420]);
    expect(pull(2)[0]).toBeLessThan(pull(1)[0]);
    expect(pull(2)[1]).toBeLessThan(pull(1)[1]);
    expect(gripenWith(2, 'ag', 900)).toEqual(heft(burden(loadout(2, false, 'ag')), 'gripen', 900));
  });
  it('slows down an Su-35 in speed and turns', () => {
    const fly = (load: Heft | undefined, want: (b: Bandit) => ReturnType<typeof v3>, seconds: number) => {
      const b = { pos: v3(0, 4000, 0), vel: v3(0, 0, -260), up: v3(0, 1, 0), roll: 0, g: 1, throttle: 1, brake: false, load } as Bandit;
      let g = 0;
      for (let i = 0; i < seconds * 60; i++) { flyTowards(b, want(b), 7, STEP); g = Math.max(g, b.g); }
      return { v: len(b.vel), g };
    };
    const ahead = () => v3(0, 0, -1), side = (b: Bandit) => v3(-b.vel.z / len(b.vel), 0, b.vel.x / len(b.vel));
    expect(fly(russian(3, JETS.su35.fuel), ahead, 40).v).toBeLessThan(fly(undefined, ahead, 40).v - 1);
    expect(fly(russian(3, JETS.su35.fuel), side, 4).g).toBeLessThan(fly(undefined, side, 4).g);
    expect(fly({ mass: 1, drag: 0 }, side, 4)).toEqual(fly(undefined, side, 4));
  });
  it('weighs an Su-35 by the missiles it still has', () => {
    useRegion('carpathians');
    const m = new Duel(2, loadout(4), 'veteran'), s = createFlight('air');
    m.step(s, STEP);
    expect(m.fighters[0].load).toEqual(russian(m.fighters[0].missiles, m.fighters[0].fuel));
    m.fighters[0].missiles = 0; m.step(s, STEP);
    expect(m.fighters[0].load!.drag).toBe(0);
  });
  it('comes back when the ground crew loads the jet again', () => {
    const m = new Raid(1, loadout(2)), s = Object.assign(createFlight('runway'), { flown: true, fuel: TANK.normal });
    m.weapons.lock = 1; m.weapons.launch(createFlight('air'), -1);
    m.step(s, STEP);
    expect(s.load!.mass).toBeCloseTo(1 + 88 / 10000, 6);
    for (let i = 0; i < 60 * 40; i++) m.step(s, STEP);
    expect(s.load!.mass).toBeCloseTo(1 + 176 / 10000, 6);
  });
});

describe('the weight of the fuel', () => {
  const none = { kg: 0, area: 0 };
  it('is counted from the usual tanks, with which the jet flies as it always did', () => {
    expect(heft(none, 'gripen', TANK.normal)).toEqual({ mass: 1, drag: 0 });
    expect(heft(none, 'gripen', TANK.full).mass).toBeCloseTo(1.14, 6);
    expect(heft(none, 'gripen', 500).mass).toBeCloseTo(0.85, 6);
    expect(weigh(burden(heaviest.load), 'gripen', TANK.full)).toBeLessThan(16500);
  });
  it('makes a light jet quicker, but never lets it pull more than 9 G', () => {
    const [light, usual, full] = [500, TANK.normal, TANK.full].map(f => heft(none, 'gripen', f));
    const gain = (l: Heft) => len(run(up(l), hands(), 10).vel);
    expect(gain(light)).toBeGreaterThan(gain(usual) + 3);
    expect(gain(usual)).toBeGreaterThan(gain(full) + 3);
    expect([hardest(light), hardest(usual)]).toEqual([9, 9]);
    expect(hardest(full)).toBeLessThan(8);
  });
  it('goes down as you burn it in a mission, and up at the hose', () => {
    useRegion('carpathians');
    const m = new Sortie({ kind: 'raid', seed: 3, level: 'pilot' }, loadout(2)), s = createFlight('air');
    s.fuel = 1500; m.step(s, STEP);
    const light = s.load!.mass;
    s.fuel = 1000; m.step(s, STEP);
    expect(light - s.load!.mass).toBeCloseTo(0.05, 3);
    Object.assign(s, createFlight('runway'), { flown: true, fuel: 1000 });
    for (let i = 0; i < 1200; i++) m.step(s, STEP);
    expect(s.load!.mass).toBeGreaterThan(light);
  });
  it('is the same for Two, who fills up as you do and burns it', () => {
    const two = new Sortie({ kind: 'raid', seed: 3, level: 'pilot', wing: true }, { ...loadout(2), full: true }).wing!;
    expect(two.fuel).toBe(TANK.full);
    const s = createFlight('air'), w = new Wingman(new Radio(), true);
    for (let i = 0; i < 60 * 60; i++) w.step(s, null, [], STEP);
    expect(TANK.normal - w.fuel).toBeGreaterThan(15);
    expect(TANK.normal - w.fuel).toBeLessThan(80);
    w.fuel = WING.reserve; w.step(s, null, [], STEP);
    expect(w.fuel).toBe(WING.reserve);
  });
  it('is the same for an Su-35, which gets lighter through the fight', () => {
    const m = new Duel(2, loadout(4), 'pilot'), s = createFlight('air'), b = m.fighters[0];
    m.step(s, STEP);
    const before = b.load!.mass;
    for (let i = 0; i < 60 * 60 && !b.gone; i++) { s.pos.y = 5000; m.step(s, STEP); }
    expect(before).toBeGreaterThan(1);
    expect(before - b.load!.mass).toBeGreaterThan(0.004);
    expect(russian(0, DUEL.reserve).mass).toBeCloseTo(1 - 3700 / 24700, 6);
  });
});
