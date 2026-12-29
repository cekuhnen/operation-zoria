import { beforeAll, describe, expect, it } from 'vitest';
import { gather, hueOf } from '../src/cockpit/contacts';
import { Duel } from '../src/sim/duel';
import { STEP, createFlight } from '../src/sim/flight';
import { IDENTITY } from '../src/sim/identity';
import { loadout } from '../src/sim/loadout';
import { fromHeadingPitch, v3 } from '../src/sim/math';
import { Sortie, briefing } from '../src/sim/sortie';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const H = 6000, ALLY = 2;
type Way = 'towards' | 'across' | 'away';
/** You face north with your own aircraft ahead and both fighters far away behind you. */
function meet(o: { mute?: boolean; range?: number; way?: Way; search?: 'wide' | 'narrow' | 'silent'; enemy?: boolean } = {}) {
  const m = new Duel(3, loadout(4), 'pilot'), s = createFlight('air'), range = o.range ?? 20000, vel = { towards: v3(0, 0, 200), across: v3(200, 0, 0), away: v3(0, 0, -200) }[o.way ?? 'towards'];
  Object.assign(s, { pos: v3(0, H, 0), vel: v3(0, 0, -200), att: fromHeadingPitch(0, 0) });
  const i = o.enemy ? 0 : ALLY, put = (t: { pos: object; vel: object }, p: object, v: object) => { t.pos = p; t.vel = v; };
  const hold = () => { m.fighters.forEach((b, k) => { put(b, v3(k * 2000, H, 40000), v3(0, 0, 200)); }); put(m.ally, v3(20000, H, 40000), v3(0, 0, 200)); put(o.enemy ? m.fighters[0] : m.ally, v3(0, H, -range), vel); m.ally.vel = o.enemy ? v3(0, 0, 200) : vel; };
  m.ally.mute = !!o.mute; m.radar.search = o.search ?? 'wide'; m.selected = i;
  hold();
  const run = (seconds: number) => { for (let n = 0; n < seconds * 60; n++) { hold(); m.step(s, STEP); } return m.sideOf(i); };
  return { m, s, i, run };
}

describe('finding out who it is', () => {
  it('a friend answers from far away, but only while your radar holds it', () => {
    const a = meet({ range: 30000 }); expect(a.run(6)).toBe('friend'); expect(a.m.log).toContain('Identified one of our own Gripens when its transponder answered');
    expect(meet({ range: 30000, search: 'silent' }).run(12)).toBe('unknown');
  });
  it('no answer proves nothing: a broken transponder and an enemy look the same', () => {
    const a = meet({ mute: true, range: 30000 }), b = meet({ enemy: true, range: 30000 });
    expect([a.run(8), b.run(8)]).toEqual(['unknown', 'unknown']);
    expect([a.m.known[ALLY].silent, b.m.known[0].silent]).toEqual([true, true]);
    expect(a.m.fix(a.s)!.name).toBe(b.m.fix(b.s)!.name);
  });
  it('the radar reads the type from ahead or behind, further in the narrow search, and not from the side', () => {
    const side = (way: Way, search: 'wide' | 'narrow', range = IDENTITY.radar * 1.3) => meet({ mute: true, way, search, range }).run(12);
    expect([side('towards', 'wide', 14000), side('across', 'wide', 14000), side('towards', 'wide'), side('towards', 'narrow'), side('away', 'narrow')]).toEqual(['friend', 'unknown', 'unknown', 'friend', 'friend']);
  });
  it('the camera and your eyes work with the radar silent', () => {
    expect(meet({ range: 7000, way: 'across', search: 'silent' }).run(3)).toBe('friend');
    expect(meet({ enemy: true, range: 7000, way: 'across', search: 'silent' }).run(3)).toBe('hostile');
    expect(meet({ range: 9500, way: 'across', search: 'silent' }).run(6)).toBe('unknown');
    const near = meet({ range: 2000, way: 'across', search: 'silent' }); near.m.selected = 0; near.run(2); expect(near.m.sideOf(ALLY)).toBe('friend');
  });
});

describe('what it means for your weapons', () => {
  it('asks once before it fires at something unknown', () => {
    const { m, s, run } = meet({ mute: true, range: 5000, way: 'across' });
    m.weapons.offer = () => {}; m.weapons.kind = 'ir'; run(0.1); m.weapons.lock = 1;
    expect(m.launch(s)).toMatch(/who that is/); expect(m.weapons.flying).toHaveLength(0);
    expect(m.launch(s)).toBe(''); expect([m.weapons.flying.length, m.blind]).toEqual([1, 1]);
  });
  it('drops a friend from your targets, and calls a radar missile back', () => {
    const { m, run } = meet({ range: 7000, way: 'across' });
    m.weapons.flying.push({ id: 1, age: 0, target: ALLY, spent: false, kind: 'rdr', trail: [], pos: v3(0, H, -500), vel: v3(0, 0, -300) });
    run(3); expect(m.weapons.flying.every(q => q.target !== ALLY)).toBe(true);
    expect(m.selected).not.toBe(ALLY); expect(m.pick(ALLY)).toBe(false); expect(m.hunt.targets[ALLY]).toBeNull();
    for (let i = 0; i < 4; i++) { m.next(); expect(m.selected).not.toBe(ALLY); }
  });
  it('shooting down your own ends the mission', () => {
    const { m, s } = meet(); const hit = (by: 'gun' | 'missile') => (m as unknown as { wound(h: object): void }).wound({ target: ALLY, by, off: v3(), way: v3(0, 0, 1) });
    hit('gun'); expect([m.phase, m.own, m.sideOf(ALLY)]).toEqual(['defend', 1, 'friend']);
    for (let i = 0; i < 6; i++) hit('missile'); m.step(s, STEP);
    expect([m.phase, m.ally.gone]).toEqual(['failed', 'shot']); expect(m.failure).toMatch(/own Gripens.*ejected/);
  });
  it('shows unknown in amber, an enemy in red and a friend in green', () => {
    const { m, s, run } = meet({ range: 7000, way: 'across' }); run(0.5);
    const hue = () => hueOf(gather(m.radar, m.others(s), m.fix(s), m.selected).find(c => c.id === ALLY)!), before = hue(); run(3);
    expect([before, hue(), hueOf({ side: 'hostile' })]).toEqual(['#ffb84d', '#8ff0c4', '#ff6a4d']);
  });
});

describe('your own aircraft', () => {
  it('flies home past the airfield and leaves, and is no win or loss', () => {
    const m = new Duel(4), s = createFlight('runway'); let low = Infinity;
    for (let i = 0; i < 60 * 700 && !m.ally.gone; i++) { m.step(s, STEP); low = Math.min(low, Math.hypot(m.ally.pos.x, m.ally.pos.z)); }
    expect(m.ally.gone).toBe('left'); expect(low).toBeGreaterThan(2500); expect(low).toBeLessThan(4500); expect(m.phase).toBe('defend');
  });
  it('always answers on Cadet, and is sometimes silent on the other levels', () => {
    const mute = (l: 'cadet' | 'pilot' | 'veteran') => Array.from({ length: 60 }, (_, i) => new Duel(i + 1, loadout(4), l).ally.mute).filter(Boolean).length;
    expect(mute('cadet')).toBe(0); expect(mute('pilot')).toBeGreaterThan(10); expect(mute('veteran')).toBeGreaterThan(mute('pilot')); expect(mute('veteran')).toBeLessThan(60);
  });
  it('is in the briefing, and careless shots cost points', () => {
    const task = { kind: 'duel', seed: 4, level: 'pilot' } as const, sortie = new Sortie(task, loadout(4)), m = sortie.mission as Duel, s = createFlight('runway');
    expect(briefing(task).rules).toMatch(/Identify before you fire/);
    Object.assign(m, { phase: 'done', shot: { gun: 2, missile: 0, wing: 0 }, blind: 1 }); s.touchdown = 1;
    expect(sortie.report(s).score).toBe(90);
  });
});
