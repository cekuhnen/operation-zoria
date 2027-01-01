import { beforeAll, describe, expect, it } from 'vitest';
import { Duel } from '../src/sim/duel';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { Hornets } from '../src/sim/hornets';
import { SubHunt } from '../src/sim/hunt';
import { Intercept } from '../src/sim/intercept';
import { loadout } from '../src/sim/loadout';
import { LowRaid } from '../src/sim/lowRaid';
import { len, v3 } from '../src/sim/math';
import { type Bidding, Sortie, type Task } from '../src/sim/sortie';
import { Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const go = (kind: Task['kind'], seed = 4, wing = true) => new Sortie({ kind, seed, level: 'pilot', wing }, loadout(4));
const gap = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => len(v3(a.x - b.x, a.y - b.y, a.z - b.z));
/** Fly straight on while Two works. */
function cruise(run: Sortie, s: Flight, seconds: number, each: () => boolean | void = () => {}) {
  for (let i = 0; i < seconds * 60; i++) { s.pos = v3(s.pos.x + s.vel.x * STEP, s.pos.y, s.pos.z + s.vel.z * STEP); run.step(s, STEP); if (each()) return i / 60; }
  return Infinity;
}
const line = (run: Sortie, s: Flight, order: Bidding) => run.orders(s).choices.find(c => c.order === order);
const heard = (run: Sortie) => run.radio.log.filter(c => c.from === 'TWO').map(c => c.text).join(' | ');
/** You and Two high over the mountains, the fighters some kilometres ahead. */
function duel(seed = 4) {
  const run = go('duel', seed), m = run.mission as Duel, w = run.wing!, s = createFlight('air');
  s.pos = v3(-15000, 4000, -15000); s.vel = v3(0, 0, -200); w.pos = v3(-15060, 4000, -14980); w.vel = { ...s.vel };
  m.fighters.forEach((b, i) => { b.pos = v3(-15000 + i * 3000, 4000, -26000); b.vel = v3(0, 0, 200); b.missiles = 0; });
  m.ally.pos = v3(20000, 6000, 20000);
  return { run, m, w, s };
}

describe('orders for Two', () => {
  it('offers what makes sense on each mission, always under the same number', () => {
    const s = createFlight('air'), keys = (run: Sortie) => run.orders(s).choices.map(c => `${c.key} ${c.order}`);
    expect(keys(go('duel'))).toEqual(['1 attack', '2 target', '3 look', '4 cover', '5 hold', '6 join', '7 home']);
    expect(keys(go('raid'))).toEqual(['1 attack', '2 target', '3 look', '5 hold', '6 join', '7 home']);
    expect(keys(go('duel', 4, false))).toEqual([]);
    useRegion('gotland');
    expect(keys(go('sub'))).toEqual(['5 hold', '6 join', '7 home', '8 ask']);
    expect(go('sub').orders(s).usual).toBe('ask');
    useRegion('lofoten');
    expect(keys(go('intercept'))).toEqual(['3 look', '5 hold', '6 join', '7 home']);
    useRegion('border');
    expect(keys(go('hornets')).at(-1)).toBe('9 helos');
    expect(keys(go('hornets', 4, false))).toEqual(['9 helos']);
    expect(keys(go('rooks')).at(-1)).toBe('8 search');
    useRegion('carpathians');
  });
  it('marks attack first, and coming back while Two is busy', () => {
    const { run, s } = duel();
    expect(run.orders(s).usual).toBe('attack');
    run.give('attack');
    expect([run.orders(s).usual, line(run, s, 'attack')!.now]).toEqual(['join', true]);
    run.give(run.orders(s).usual);
    expect(run.wing!.order).toBe('join');
  });
  it('says why something cannot be done', () => {
    const { run, w, s } = duel();
    w.missiles = 0;
    expect(line(run, s, 'attack')).toMatchObject({ can: false, note: 'No missiles left' });
    run.give('cover'); expect(w.order).toBe('join');
    w.hurt = true;
    expect(run.orders(s).choices.every(c => !c.can)).toBe(true);
    run.give('hold'); expect(w.order).toBe('join');
  });
  it('identifies your target and comes back without firing', () => {
    const { run, m, w, s } = duel();
    m.selected = 1;
    expect(m.sideOf(1)).toBe('unknown');
    run.give('look');
    m.radar.search = 'silent';
    expect(cruise(run, s, 120, () => m.sideOf(1) !== 'unknown')).toBeLessThan(120);
    cruise(run, s, 2);
    expect([m.sideOf(1), w.order, w.missiles]).toEqual(['hostile', 'join', 4]);
  });
  it('never fires at one of our own, even when told to attack it', () => {
    const { run, m, w, s } = duel(), i = m.fighters.length;
    m.fighters.forEach(b => { b.pos = v3(60000, 6000, 60000); });
    m.ally.pos = v3(-15000, 4500, -24000); m.ally.vel = v3(0, 0, 200); m.ally.mute = true;
    m.selected = i;
    run.give('target');
    cruise(run, s, 40, () => { m.selected = i; });
    expect([m.sideOf(i), w.missiles, m.own, w.order]).toEqual(['friend', 4, 0, 'join']);
    expect(heard(run)).toMatch(/I look at it before I fire.*I leave that one alone/);
  });
  it('attacks the target you chose, also when it is the only one you are after', () => {
    const run = go('raid'), m = run.mission, w = run.wing!, s = createFlight('air');
    if (m instanceof Intercept) throw new Error();
    const d = (m as unknown as { drones: { pos: typeof s.pos; gone: string }[] }).drones, n = 3;
    s.pos = v3(d[n].pos.x + 6000, d[n].pos.y + 700, d[n].pos.z); s.vel = v3(-90, 0, 0); w.pos = v3(s.pos.x, s.pos.y, s.pos.z + 90); w.vel = { ...s.vel };
    m.selected = n;
    run.give('target');
    m.selected = 0;
    const fired = new Set<number>();
    cruise(run, s, 120, () => { for (const x of m.weapons.flying) if (x.wing) fired.add(x.target); return w.order === 'join'; });
    expect([...fired]).toEqual([n]);
    expect(w.order).toBe('join');
  });
  it('protects you: stays close, goes for your attacker, and draws it away', () => {
    // Two flies by the same rules as the attacker and may be hit, so one fight says little.
    let fired = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { run, m, w, s } = duel(seed);
      m.fighters.forEach(b => { b.pos = v3(60000, 6000, 60000); });
      run.give('cover');
      cruise(run, s, 20);
      expect([w.order, w.target]).toEqual(['cover', -1]);
      expect(gap(w.pos, s.pos)).toBeLessThan(150);
      const b = m.fighters[0];
      // Still far away: Two does not leave you for it.
      b.pos = v3(s.pos.x, s.pos.y, s.pos.z + 18000); b.vel = v3(0, 0, -200); b.plan = 'attack';
      cruise(run, s, 1); expect(w.target).toBe(-1);
      b.pos = v3(s.pos.x, s.pos.y, s.pos.z + 3000); b.vel = v3(0, 0, -240);
      let turned = false;
      cruise(run, s, 40, () => { turned ||= m.missiles.some(x => x.target === 1) || w.target === 0 && (m as unknown as { prey(b: unknown, s: Flight): Flight }).prey(b, s) === w.body; });
      expect(turned).toBe(true);
      if (w.missiles < 4) fired++;
      expect(heard(run)).toMatch(/I see who is after you/);
    }
    expect(fired).toBeGreaterThanOrEqual(5);
  });
  it('waits where it is, safely above the ground', () => {
    const run = go('strike'), w = run.wing!, s = createFlight('air');
    s.pos = v3(-9000, 1800, -9000); s.vel = v3(150, 0, 0); w.pos = v3(-9000, 1800, -9060); w.vel = { ...s.vel };
    const at = { ...w.pos };
    run.give('hold');
    let far = 0, low = Infinity;
    cruise(run, s, 90, () => { far = Math.max(far, Math.hypot(w.pos.x - at.x, w.pos.z - at.z)); low = Math.min(low, w.pos.y - groundHeight(w.pos.x, w.pos.z)); });
    expect(far).toBeLessThan(5000); expect(low).toBeGreaterThan(150);
    expect((run.mission as Strike).missiles.some(m => m.target === 1)).toBe(false);
    run.give('join'); s.vel = v3(0, 0, -150); cruise(run, s, 150);
    expect(gap(w.pos, s.pos)).toBeLessThan(200);
  });
  it('flies home when sent, comes in to land, and can be called back', () => {
    const { run, m, w, s } = duel();
    m.fighters.forEach(b => { b.pos = v3(60000, 6000, 60000); });
    run.give('home');
    cruise(run, s, 110);
    expect(Math.hypot(w.pos.x, w.pos.z)).toBeLessThan(6000);
    expect([w.hurt, w.doing]).toEqual([false, 'On final approach']);
    run.give('join'); expect(w.order).toBe('join');
  });
  it('tells a decoy from a drone', () => {
    const run = go('low', 7), m = run.mission as LowRaid, w = run.wing!, s = createFlight('air'), told: string[] = [];
    for (const what of ['decoy', 'drone'] as const) {
      const f = m.flyers.find(f => f.what === what && !f.gone); if (!f) continue;
      s.pos = v3(f.pos.x + 3500, f.pos.y + 1200, f.pos.z); s.vel = v3(0, 0, 0.01); w.pos = v3(s.pos.x, s.pos.y, s.pos.z + 90); w.vel = v3(-200, 0, 0);
      cruise(run, s, 1, () => { m.selected = f.id; });
      m.selected = f.id;
      expect(m.inspect()).not.toBeNull();
      const look = m.inspect()!;
      run.give('look');
      cruise(run, s, 60, () => !look.open());
      expect(look.open()).toBe(false);
      expect(f.known).toBe(what === 'decoy');
      told.push(what);
    }
    expect(told.length).toBeGreaterThan(0);
  });
  it('identifies the bomber in the north, and leaves the signal to you', () => {
    useRegion('lofoten');
    const run = go('intercept'), m = run.mission as Intercept, w = run.wing!, s = createFlight('air');
    const b = m.bomber.pos; s.pos = v3(b.x * 0.75, b.y, b.z * 0.75); s.vel = v3(0, 0, 0.01); w.pos = v3(s.pos.x + 80, s.pos.y, s.pos.z); w.vel = v3(b.x / 500, 0, b.z / 500);
    expect(run.orders(s).usual).toBe('look');
    run.give('look');
    let near = Infinity;
    expect(cruise(run, s, 200, () => { near = Math.min(near, gap(w.pos, m.bomber.pos)); return m.phase === 'signal'; })).toBeLessThan(200);
    cruise(run, s, 2);
    expect([m.known, m.signalled, w.order]).toEqual([true, false, 'join']);
    expect(near).toBeGreaterThan(80);
    useRegion('carpathians');
  });
  it('are spoken by you, before the answer', () => {
    const { run, s } = duel(), yours = () => run.radio.log.filter(c => c.from === 'YOU').map(c => c.text);
    run.step(s, STEP);
    for (const [order, words] of [['attack', 'Two, attack at will'], ['cover', 'Two, protect me'], ['hold', 'Two, wait here'], ['join', 'Two, come back to me'], ['home', 'Two, fly home']] as const) {
      run.give(order); expect(yours().at(-1)).toBe(words);
      expect(run.radio.log.slice(-2).map(c => c.from)).toEqual(['YOU', 'TWO']);
    }
    // What Two cannot do is not ordered aloud.
    const n = yours().length; run.wing!.missiles = 0; run.give('cover'); expect(yours()).toHaveLength(n);
    useRegion('border');
    const helos = go('hornets', 4, false); Object.assign(helos.mission, { state: 'go' });
    helos.give('helos'); expect(helos.radio.log.at(-1)).toMatchObject({ from: 'YOU', text: 'Helicopters, land and wait' });
    useRegion('gotland');
    const sub = go('sub'), at = createFlight('air'), m = sub.mission as SubHunt; at.pos = v3(m.sub.pos.x, 300, m.sub.pos.z);
    sub.give('ask'); expect(sub.radio.log.map(c => c.text)).toContain('Two, suggest a spot for a buoy');
    expect(sub.mark(at)).toBe(''); expect(sub.radio.log.at(-1)).toMatchObject({ from: 'YOU', text: 'Helicopters, drop a buoy on my mark' });
    const said = sub.radio.log.length; expect(sub.mark(at)).toBe(''); expect(sub.radio.log).toHaveLength(said);
    useRegion('carpathians');
  });
  it('calls the helicopters from the same list', () => {
    useRegion('border');
    const run = go('hornets', 4, false), m = run.mission as Hornets, s = createFlight('air');
    Object.assign(m, { state: 'go' });
    run.give('helos'); expect(m.down).toBe(true);
    expect(line(run, s, 'helos')!.text).toMatch(/go on/);
    useRegion('carpathians');
  });
});
