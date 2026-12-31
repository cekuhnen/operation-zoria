import { beforeAll, describe, expect, it } from 'vitest';
import { aboutAlly, allies, called, flies, gather } from '../src/cockpit/contacts';
import { type PageState, Pages } from '../src/cockpit/pages';
import { Advance } from '../src/sim/advance';
import { Armed } from '../src/sim/armed';
import { Column } from '../src/sim/column';
import { CONTRAIL } from '../src/sim/contrails';
import { Damage } from '../src/sim/damage';
import { STEP, createFlight } from '../src/sim/flight';
import { GroundFire } from '../src/sim/groundFire';
import type { Other } from '../src/sim/intercept';
import { Joint } from '../src/sim/joint';
import { type Kind, PRESETS, loadout } from '../src/sim/loadout';
import { fromHeadingPitch, len, v3 } from '../src/sim/math';
import type { Pair } from '../src/sim/pair';
import { planOf } from '../src/sim/plan';
import { Radar } from '../src/sim/radar';
import { RadarHunt } from '../src/sim/radarHunt';
import { Sortie, placeOf } from '../src/sim/sortie';
import { Strike } from '../src/sim/strike';
import { useRegion } from './heights';

/** A canvas that only remembers the words written on it. */
function paper() {
  const words: string[] = [];
  const c = new Proxy({} as Record<string, unknown>, { get: (o, k) => k in o ? o[k as string] : k === 'fillText' ? (t: string) => { words.push(t); } : k === 'measureText' ? (t: string) => ({ width: t.length * 10 }) : () => undefined, set: (o, k, v) => { o[k as string] = v; return true; } });
  return { c: c as unknown as CanvasRenderingContext2D, words };
}
const BOX = { x: 0, y: 0, w: 480, h: 480 };
/** What a radar page lets you tap, and what it says. */
function page(kind: 'air' | 'ground', o: Pick<PageState, 's' | 'contacts' | 'allies'> & Partial<PageState>) {
  const pages = new Pages(), { c, words } = paper(), radar = new Radar();
  radar.search = 'silent'; // Without the painted ground, which needs a real canvas.
  pages.reach.show(kind, -1, null);
  pages.radar(c, BOX, { heading: 0, radar, lost: false, friends: [], ally: null, arms: null, aim: null, selected: -1, threats: [], watched: null, aimed: 0, flares: null, jam: null, damage: new Damage(), mates: [], ...o }, kind);
  const taps = pages.spots.map(q => q.what as { ally?: string; target?: number });
  return { words, allies: taps.flatMap(q => q.ally ?? []), targets: taps.flatMap(q => q.target ?? []) };
}

describe('which radar page shows what', () => {
  beforeAll(() => useRegion('lofoten'));
  const s = createFlight('air'); s.pos = v3(0, 3000, 0); s.att = fromHeadingPitch(0, 0);
  const jet = { name: 'FALK 1', side: 'friend' as const, pos: v3(500, 5000, -9000), vel: v3(0, 0, -230) }, dump = { id: 0, name: 'SUPPLIES', pos: v3(-500, 0, -9000), vel: v3() }, foe = { id: 1, name: 'SU-35', side: 'hostile' as const, pos: v3(900, 4000, -9000), vel: v3(0, 0, 200) };
  const contacts = gather({ tracks: [] }, [dump, foe, jet], null, null), ours = allies([], [jet], [{ name: 'FALK', pos: jet.pos, side: 'friend' }]);
  it('shows aircraft on AIR and what stands on the ground on GND, whatever the target is', () => {
    const air = page('air', { s, contacts, allies: ours }), ground = page('ground', { s, contacts, allies: ours });
    expect([air.allies, air.targets]).toEqual([['FALK'], [1]]); expect([ground.allies, ground.targets]).toEqual([[], [0]]);
  });
  it('does not count friends as contacts to choose, and says how far the one you look for is', () => {
    const only = contacts.filter(q => q.side === 'friend');
    expect(page('air', { s, contacts: only, allies: ours }).words).toContain('NO CONTACT');
    const found = page('air', { s, contacts: only, allies: ours, ally: 'FALK' });
    expect(found.words).toContain('FALK'); expect(found.words).toContain('9.0 KM');
  });
  it('says what the friend you look for flies and how fast, as for a target', () => {
    const typed = { ...jet, type: 'F-35' }, list = allies([{ who: { voice: 'TWO' }, pos: v3(300, 3000, -1400), vel: v3(0, 0, -140) }], [typed], [{ name: 'FALK', pos: jet.pos, side: 'friend' }, { name: 'TROOPS', pos: v3(5), side: 'friend' }]);
    expect(list.map(aboutAlly)).toEqual(['GRIPEN 504 KM/H', 'F-35 828 KM/H', '']);
    const ahead = page('air', { s, contacts: [], allies: list, ally: 'FALK' });
    expect(ahead.words).toContain('F-35 828 KM/H'); expect(ahead.words).toContain('COLD');
    const behind = allies([{ who: { voice: 'TWO' }, pos: v3(0, 3000, 1400), vel: v3(0, 0, -140) }], [], []), away = page('air', { s, contacts: [], allies: behind, ally: 'TWO' });
    expect(away.words).toContain('GRIPEN 504 KM/H'); expect(away.words).toContain('OUTSIDE RADAR');
  });
  it('takes a drone just above the ground for an aircraft, and a lorry or a boat not', () => {
    expect([flies({ pos: v3(0, 5, 0), vel: v3(50) }), flies({ pos: v3(0, 0, 0), vel: v3(22) })]).toEqual([true, false]);
  });
});

describe('troops on the ground', () => {
  beforeAll(() => useRegion('border'));
  const scene = (edit: (m: Advance) => void = () => {}) => {
    const m = new Advance(1); edit(m);
    const s = createFlight('air'), at = m.lead.pos; s.pos = v3(at.x, at.y + 500, at.z + 3000); s.att = fromHeadingPitch(0, 0);
    return { m, s, contacts: gather(m.radar, m.others(s), null, m.selected), list: allies([], m.others(s), [{ name: 'TROOPS', pos: at, side: 'friend' }]) };
  };
  /** How many marks the close look draws, and what it says. Every mark is filled once, moved to its place first. */
  const close = (o: ReturnType<typeof scene>, ally: string | null, contacts = o.contacts) => {
    const pages = new Pages(), { c, words } = paper(), radar = new Radar(), turned: number[] = []; radar.search = 'silent'; pages.expand = true;
    c.rotate = a => { turned.push(a); };
    pages.radar(c, BOX, { s: o.s, contacts, allies: o.list, ally, heading: 0, radar, lost: false, friends: [], arms: null, aim: null, selected: -1, threats: [], watched: null, aimed: 0, flares: null, jam: null, damage: new Damage(), mates: [] }, 'ground');
    return { words, turned, taps: pages.spots.map(q => q.what) };
  };
  it('are one mark that says how many are left', () => {
    const all = scene(), n = all.m.troops.length;
    expect(page('ground', { s: all.s, contacts: all.contacts, allies: all.list }).words).toContain(`${n}x`);
    expect(page('ground', { s: all.s, contacts: all.contacts, allies: all.list, ally: 'TROOPS' }).words).toContain(`TROOPS ${n}x`);
    const less = scene(m => { m.troops[0].gone = true; });
    expect(less.list.map(called)).toEqual([`TROOPS ${n - 1}x`]);
  });
  it('show each vehicle as an arrow in the close look, also while they stand', () => {
    const o = scene(), { words, turned, taps } = close(o, 'TROOPS');
    expect(o.m.troops.every(t => len(t.vel) === 0)).toBe(true);
    expect(words).toContain('CLOSE LOOK'); expect(words).toContain('0.5 KM  [EXP]'); expect(turned).toEqual(o.m.troops.map(t => t.heading));
    expect(taps.some(t => 'expand' in t)).toBe(true); expect(taps.some(t => 'target' in t && t.target === null)).toBe(false);
    expect(close(scene(m => { m.troops[3].gone = true; }), 'TROOPS').turned).toHaveLength(o.m.troops.length - 1);
  });
  it('all fit in the close look, however far apart they are', () => {
    const o = scene(m => { m.troops[7].pos = v3(m.troops[7].pos.x, m.troops[7].pos.y, m.troops[7].pos.z + 500); }), { words, turned } = close(o, 'TROOPS');
    expect(words).not.toContain('0.5 KM  [EXP]'); expect(turned).toHaveLength(o.m.troops.length);
  });
  it('open the close look only when you chose them, and before your target', () => {
    const o = scene(), tank = { id: 0, name: 'TANK', pos: v3(o.s.pos.x, 0, o.s.pos.z - 9000), vel: v3(), held: true, chosen: true, source: 'RADAR' as const }, both = [...o.contacts, tank];
    expect(close(o, null).words).not.toContain('CLOSE LOOK');
    expect(close(o, null, both).words).toContain('TANK'); expect(close(o, null, both).turned).toHaveLength(0);
    expect(close(o, 'TROOPS', both).words).toContain(`TROOPS ${o.m.troops.length}x`); expect(close(o, 'TROOPS', both).turned).toHaveLength(o.m.troops.length);
  });
});

describe('in every mission', () => {
  for (const kind of new Set([...Object.keys(PRESETS), 'intercept', 'escorts', 'sub', 'silent'] as Kind[])) it(`${kind}: friends in the air are on AIR and can be chosen, ground targets are on GND`, () => {
    const task = { kind, seed: 2, level: 'pilot' as const, wing: true };
    useRegion(placeOf(task));
    const run = new Sortie(task, loadout(4)), m = run.mission, s = createFlight('air');
    s.flown = true;
    const seen = (m.others(s) as Other[]).filter(o => o.side === 'friend' && o.name), list = allies(run.wings, m.others(s), planOf(run, s).parties);
    const contacts = gather(m.radar, m.others(s), m.fix(s), m instanceof Armed ? m.selected : null);
    for (const f of [...seen, ...run.wings]) {
      const mine = list.find(q => q.pos === f.pos) ?? list.find(q => 'name' in f && f.name!.startsWith(q.name))!;
      expect(mine, 'name' in f ? f.name : 'wingman').toBeDefined();
      // Whoever flies in a group or beside you has a type. A helicopter or lorry may say it in its name.
      if (len(f.vel) > 100) expect(mine.type, mine.name).toBeTruthy();
      // From 6 km south of it, looking at it.
      const near = createFlight('air'); near.pos = v3(mine.pos.x, mine.pos.y + 200, mine.pos.z + 6000); near.att = fromHeadingPitch(0, 0);
      const right = flies(mine) ? 'air' : 'ground', wrong = flies(mine) ? 'ground' : 'air';
      expect(page(right, { s: near, contacts, allies: list }).allies).toContain(mine.name);
      expect(page(wrong, { s: near, contacts, allies: list }).allies).not.toContain(mine.name);
    }
    const below = m instanceof Strike ? m.sites : m instanceof Column || m instanceof RadarHunt ? (m as unknown as { up: Other[] }).up : m instanceof GroundFire && 'targets' in m ? m.targets : [];
    if (m instanceof GroundFire) expect(below.length).toBeGreaterThan(0);
    for (const t of below) expect(flies(t), `target ${t.id}`).toBe(false);
  });
});

describe('friendly groups fly as high as their job asks for', () => {
  const LOW = ['four', 'airfield', 'advance'], HIGH = ['corridor', 'glide', 'geese', 'northwester', 'night'];
  for (const kind of [...LOW, ...HIGH] as Kind[]) it(`${kind}: ${LOW.includes(kind) ? 'low, because radars see them or they come as a surprise' : 'high, on patrol or hard to see for radars'}`, () => {
    const task = { kind, seed: 1, level: 'pilot' as const, wing: true, ...(kind === 'advance' ? { setup: { title: '', story: '', notes: [], start: 0, edge: { last: true, jets: 2 } } } : {}) };
    useRegion(placeOf(task));
    const run = new Sortie(task, loadout(4)), m = run.mission, s = createFlight('runway'), heights: number[] = [];
    const jets = () => m instanceof Joint ? m.covers.flatMap(g => [...g.jets]) : 'pair' in m && m.pair ? [...(m.pair as Pair).jets] : [];
    expect(jets().length).toBeGreaterThan(1);
    // Dogfights and dodging missiles may lead them lower.
    for (let i = 0; i < 300 * 60; i++) { m.step(s, STEP); if (i % 60 === 0) for (const j of jets()) if (j.able && !j.evading && !j.body) heights.push(j.pos.y); }
    expect(heights.length).toBeGreaterThan(100);
    // The high ones leave condensation trails, the low ones none.
    expect(heights.filter(y => LOW.includes(kind) ? y < CONTRAIL.cold[0] : y > CONTRAIL.cold[1] - 300).length / heights.length).toBeGreaterThan(0.9);
  });
});
