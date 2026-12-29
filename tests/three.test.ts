import { beforeAll, describe, expect, it } from 'vitest';
import { allies } from '../src/cockpit/contacts';
import { type Controls, STEP, createFlight, step } from '../src/sim/flight';
import type { WildGeese } from '../src/sim/geese';
import { type Kind, loadout } from '../src/sim/loadout';
import { type Vec3, len, v3 } from '../src/sim/math';
import { FIRST_MARK } from '../src/sim/pair';
import { planOf } from '../src/sim/plan';
import { Sortie } from '../src/sim/sortie';
import { useRegion } from './heights';

beforeAll(() => useRegion('lofoten'));
const off = (a: Vec3, b: Vec3) => len(v3(a.x - b.x, a.y - b.y, a.z - b.z));
const start = (kind: Kind = 'geese', wing = true) => new Sortie({ kind, seed: 1, level: 'pilot', wing }, loadout(4));
/** High over the sea, with both on your wings. Nobody shoots at you. */
function up() {
  const run = start(), m = run.mission as WildGeese, s = createFlight('air'); s.flown = true; s.onGround = false; s.pos = v3(-9000, 5000, -9000); s.vel = v3(0, 0, -220);
  run.wings.forEach(w => { w.pos = v3(s.pos.x + w.who.side * 62, 5000, -8980); w.vel = { ...s.vel }; });
  const fly = (seconds: number, each = () => {}) => { for (let i = 0; i < seconds * 60; i++) { s.pos = v3(s.pos.x, s.pos.y, s.pos.z + s.vel.z * STEP); m.missiles.forEach(q => { if (q.target === 0) q.target = -1; }); run.step(s, STEP); each(); } };
  fly(3);
  return { run, m, s, fly, two: run.wings[0], three: run.wings[1] };
}
const choice = (run: Sortie, s: ReturnType<typeof createFlight>, order: string) => run.orders(s).choices.find(c => c.order === order);

describe('Three', () => {
  it('comes along in Wild geese only, and not when you fly alone', () => {
    expect(start().wings.map(w => w.who.name)).toEqual(['Two', 'Three']); expect(start('geese', false).wings).toHaveLength(0);
    useRegion('lapland'); expect(start('night').wings.map(w => w.who.name)).toEqual(['Two']); useRegion('lofoten');
  });
  it('takes off on your other side, and nobody comes near anybody', () => {
    const run = start(), s = createFlight('runway'); run.lineUp(s);
    const [two, three] = run.wings, c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: true, brake: false, gear: true };
    expect(three.pos.x - s.pos.x).toBeCloseTo(15); expect(two.pos.x - s.pos.x).toBeCloseTo(-15); expect(three.grounded).toBe(true);
    let near = Infinity;
    for (let i = 0; i < 60 * 45; i++) { c.pitch = len(s.vel) > 75 && s.vel.y < 25 ? 0.3 : 0; c.burner = len(s.vel) < 160; if (s.pos.y > 80) c.gear = false; step(s, c); run.step(s, STEP); near = Math.min(near, off(two.pos, three.pos), off(three.pos, s.pos)); }
    expect(s.crashed).toBeNull(); expect(near).toBeGreaterThan(14); expect(three.grounded).toBe(false); expect(off(three.pos, s.pos)).toBeLessThan(120);
  });
  it('flies on your right wing', () => { const { s, three, fly } = up(); fly(20); expect(three.pos.x - s.pos.x).toBeGreaterThan(40); expect(off(three.pos, s.pos)).toBeLessThan(90); });
  it('circles above Two near the field, so that they never meet', () => {
    const { two, three, fly } = up(); let near = Infinity;
    two.order = 'home'; three.order = 'home'; fly(200, () => near = Math.min(near, off(two.pos, three.pos)));
    expect(near).toBeGreaterThan(30);
  });
  it('has its own number for enemy missiles, and is hit alone', () => {
    const { m, two, three, fly, s } = up();
    expect(new Set([0, two.who.mark, three.who.mark, ...m.cover.jets.map(j => j.mark)]).size).toBe(5); expect(three.who.mark).toBeLessThan(FIRST_MARK);
    m['roll'] = () => 0.99;
    m['launchAtYou'](v3(three.pos.x, three.pos.y, three.pos.z + 700), v3(0, 0, -800), three.who.mark); fly(3);
    expect(three.damage.whole).toBe(false); expect(two.damage.whole).toBe(true); expect(m.damage.whole).toBe(true); expect(s.crashed).toBeNull();
  });
  it('hangs under its own parachute when its jet is lost, while Two flies on', () => {
    const { run, m, three, two, fly, s } = up();
    three['eject'](); fly(2);
    expect([...m.chutes.keys()]).toEqual([2]); expect(two.down).toBe(false); expect(run.radio.log.some(l => l.from === 'GROUND' && l.text.startsWith('Three is out'))).toBe(true);
    expect(run.orders(s).title).toBe('Orders for Two'); expect(choice(run, s, 'whom')).toBeUndefined();
    expect(planOf(run, s).parties.find(p => p.name === 'THREE')?.bad).toBe(true);
  });
  it('gets the credit for its own kills', () => {
    const { m, two, three } = up();
    for (let i = 0; i < 20 && !m.bears[0].gone; i++) m['wound']({ target: m.prize, by: 'missile', wing: true, mate: 2, pos: { ...m.bears[0].pos } });
    expect(m.bears[0].gone).toBe('shot'); expect(three.kills).toBe(1); expect(two.kills).toBe(0); expect(m.log.at(-1)).toContain('Three');
  });
});

describe('orders for two wingmen', () => {
  it('go to both, or to the one you choose', () => {
    const { run, s, two, three } = up();
    expect(run.orders(s).title).toBe('Orders for Two and Three');
    run.give('hold'); expect([two.order, three.order]).toEqual(['hold', 'hold']);
    run.give('whom'); expect(run.orders(s).title).toBe('Orders for Two'); run.give('join'); expect([two.order, three.order]).toEqual(['join', 'hold']);
    run.give('whom'); expect(run.orders(s).title).toBe('Orders for Three'); run.give('home'); expect([two.order, three.order]).toEqual(['join', 'home']);
    run.give('whom'); expect(run.orders(s).title).toBe('Orders for Two and Three');
  });
  it('leave out whoever cannot carry them out', () => {
    const { run, s, two, three } = up();
    two.missiles = 0; run.give('cover'); expect([two.order, three.order]).toEqual(['join', 'cover']);
    expect(run.radio.log.some(l => l.text.includes('rails are empty'))).toBe(false); expect(choice(run, s, 'cover')?.can).toBe(true);
    three.missiles = 0; expect(choice(run, s, 'cover')?.can).toBe(false);
  });
  it('send them after different targets', () => {
    const { run, m, two, three, fly } = up();
    m.bears.forEach((b, i) => { b.body.pos = v3(-14000 + i * 4000, 6000, -40000); });
    run.give('attack'); fly(1);
    expect(two.order).toBe('attack'); expect(three.order).toBe('attack'); expect(two.target).toBeGreaterThanOrEqual(0); expect(three.target).not.toBe(two.target);
  });
  it('are heard one after the other', () => {
    const { run, fly } = up(); run.give('attack'); fly(12);
    const said = run.radio.log.filter(l => l.text.endsWith('is attacking')).map(l => `${l.from} ${l.text}`);
    expect(said).toEqual(['TWO Two is attacking', 'THREE Three is attacking']);
  });
});

it('finds both among your friends, and names both in the plan and the debrief', () => {
  const { run, m, s } = up(), names = allies(run.wings, m.others(s), planOf(run, s).parties).map(a => a.name);
  expect(names.slice(0, 2)).toEqual(['TWO', 'THREE']); expect(names.filter(n => n === 'THREE')).toHaveLength(1);
  expect(planOf(run, s).parties.slice(0, 2).map(p => p.name)).toEqual(['TWO', 'THREE']);
  const facts = run.report(s).facts.map(f => f[0]); expect(facts).toContain('Two'); expect(facts).toContain('Three');
});

it('leaves its number to the helicopters and bombers of other missions, which missiles still follow', () => {
  useRegion('lapland');
  for (const kind of ['bombers', 'hornets'] as const) {
    if (kind === 'hornets') useRegion('border'); else useRegion('odesa');
    const m = start(kind).mission as unknown as { other(n: number): object | null; wings: { who: { mark: number } }[] };
    expect(m.wings.map(w => w.who.mark)).toEqual([1]); expect(m.other(2)).not.toBeNull();
  }
  useRegion('lofoten');
});
