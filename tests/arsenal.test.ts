import { describe, expect, it } from 'vitest';
import { Duel } from '../src/sim/duel';
import { STEP, createFlight } from '../src/sim/flight';
import { HUNTED } from '../src/sim/groundFire';
import { KINDS, PRESETS, RAILS, STORES, type Store, allowed, choices, loadingTime, loadout } from '../src/sim/loadout';
import { len, v3 } from '../src/sim/math';
import { Raid } from '../src/sim/raid';
import { Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { Weapons, bombMark } from '../src/sim/weapons';
import { load, strikeWith } from './arms';
import { useRegion } from './heights';

/** One target only, the jet flying north towards it, `dist` away. */
function alone(what: string, name: string, dist: number, height: number, sea = false) {
  const m = new Strike(3, load(sea ? 'ships' : 'strike', name), 'cadet', {}, sea), s = createFlight('air'), i = m.sites.findIndex(t => t.what === what), t = m.sites[i];
  m.sites.forEach(x => { if (x !== t) x.gone = true; });
  m.selected = i;
  s.vel = v3(0, 0, -220); s.pos = v3(t.pos.x, Math.max(0, groundHeight(t.pos.x, t.pos.z)) + height, t.pos.z + dist);
  const run = (seconds: number, stop = () => false) => { for (let k = 0; k < seconds * 60 && !stop(); k++) { s.pos.z -= 220 * STEP; m.step(s, STEP); } };
  return { m, s, t, run };
}

describe('loads', () => {
  it('only offer what fits the station and the mission', () => {
    for (const kind of KINDS) for (const p of PRESETS[kind] ?? []) expect(allowed(kind, { rails: p.rails, pod: false }).rails, `${kind} ${p.name}`).toEqual(p.rails);
    RAILS.forEach((r, i) => { if (r.at === 'tip') for (const k of KINDS) expect(choices(k, i).filter(w => w !== 'ir')).toEqual([]); });
    expect(RAILS.length + 1).toBeLessThanOrEqual(10);
    expect(choices('sub', 3)).toEqual([]);
    expect(allowed('raid', loadout(4, false, 'ag'))).toEqual(loadout(0));
  });
  it('count racks and pairs, and bigger stores take longer', () => {
    const w = new Weapons({ rails: ['mk', null, 'sdb', 'sdb', null, null, null, null], pod: false });
    expect([w.count('mk'), w.count('sdb')]).toEqual([2, 8]);
    expect(loadingTime(loadout(4, false, 'asm'))).toBe(4 * STORES.asm.time);
  });
});

describe('choosing a weapon', () => {
  it('happens by itself, and one key overrides it', () => {
    useRegion('carpathians');
    const m = new Strike(1, { rails: ['gbu', null, 'sdb', null, 'arm', null, null, null], pod: false }), s = createFlight('air');
    s.pos = v3(0, 6000, 0);
    m.step(s, STEP); expect(m.weapons.kind).toBe('gbu');
    m.switch(); m.step(s, STEP); expect(m.weapons.kind).toBe('sdb');
    while (!m.sites[m.selected].radar) m.next();
    m.weapons.cycle();
    const seen = new Set<Store>(); for (let i = 0; i < 4; i++) { m.switch(); m.step(s, STEP); seen.add(m.weapons.kind); }
    expect([...seen].sort()).toEqual(['arm', 'gbu', 'sdb']);
    // The choice stays with the next target too, even if it makes no sense there.
    while (m.weapons.kind !== 'arm') m.switch();
    while (m.sites[m.selected].what !== 'launcher') m.next();
    m.step(s, STEP); expect(m.weapons.kind).toBe('arm');
  });
  it('allows everything on board for any target, and says at launch that it makes no sense', () => {
    useRegion('carpathians');
    const m = new Strike(1, { rails: ['mk', 'gbu', 'arm', 'asm', 'ffar', null, 'ir', 'rdr'], pod: false }), w = m.weapons, s = createFlight('air');
    s.pos = v3(0, 6000, 0); m.step(s, STEP);
    while (m.sites[m.selected].what !== 'launcher') m.next();
    const seen = new Set<Store>(); for (let i = 0; i < 7; i++) { m.switch(); m.step(s, STEP); seen.add(w.kind); }
    expect([...seen].sort()).toEqual(['arm', 'asm', 'ffar', 'gbu', 'ir', 'mk', 'rdr']);
    for (const [kind, why] of [['arm', /only for radars, not for this/], ['asm', /only for ships/], ['ir', /only for targets in the air/]] as const) {
      expect(w.choose(kind)).toBe(true); for (let i = 0; i < 300; i++) w.step(s, [m.aim], 0, STEP);
      expect([w.kind, w.locked, w.status(s, m.aim, 0)]).toEqual([kind, false, 'WRONG TARGET']);
      expect(m.launch(s)).toMatch(why); expect([w.count(kind), w.flying.length]).toEqual([1, 0]);
    }
    expect(w.choose('sdb')).toBe(false);
  });
  it('does not drop a plain bomb on an aircraft, nor throw one at it', () => {
    const m = new Raid(1, { rails: ['mk', null, null, null, null, null, 'ir', null], pod: false }, 'pilot'), w = m.weapons, s = createFlight('air');
    expect(w.choose('mk')).toBe(true); m.step(s, STEP);
    expect(m.aim).not.toBeNull(); expect(m.launch(s)).toMatch(/only for targets on the ground or at sea, not for this drone/);
    expect([w.kind, w.count('mk'), w.toss]).toEqual(['mk', 2, null]);
  });
});

describe('each weapon', () => {
  for (const height of [300, 2500]) it(`plain bombs land where the cross is, from ${height} m`, () => {
    useRegion('carpathians');
    const { m, s, t, run } = alone('launcher', 'Plain bombs', 7000, height);
    m.step(s, STEP); expect(m.weapons.kind).toBe('mk');
    let last = Infinity;
    run(30, () => { const b = bombMark(s)!, gap = Math.hypot(b.x - t.pos.x, b.z - t.pos.z), past = gap > last && gap < 60; last = gap; return past; });
    expect(m.launch(s)).toBe(''); run(30);
    expect(t.gone).toBe(true);
  });
  it('guided bombs reach further from higher up', () => {
    useRegion('carpathians');
    const reach = [500, 2500].map(h => { const { m, s, t, run } = alone('launcher', 'Radar, then bombs', 9000, h); run(38, () => m.weapons.locked); const d = Math.hypot(t.pos.x - s.pos.x, t.pos.z - s.pos.z); expect(m.launch(s)).toBe(''); run(45); expect(t.gone).toBe(true); return d; });
    expect(reach[1]).toBeGreaterThan(reach[0] * 2);
  });
  it('glide bombs reach furthest, but one is not enough for the depot', () => {
    useRegion('carpathians');
    const { m, s, t, run } = alone('depot', 'Glide bombs', 14000, 2500);
    run(30, () => m.weapons.locked);
    expect(m.weapons.kind).toBe('sdb'); expect(Math.hypot(t.pos.x - s.pos.x, t.pos.z - s.pos.z)).toBeGreaterThan(9000);
    m.launch(s); run(80); expect(t.gone).toBe(false); expect(m.news).toMatch(/not destroyed/);
  });
  it('a radar hunter silences the radar while it flies, from beyond its reach', () => {
    useRegion('carpathians');
    const { m, s, t, run } = alone('radar', 'Radar, then bombs', 13000, 2500);
    run(4, () => m.weapons.locked);
    expect(m.weapons.kind).toBe('arm'); expect(m.launch(s)).toBe('');
    expect(m.silent).toBe(false); run(4); expect(m.silent).toBe(true); expect(m.watched(s)).toBeNull();
    run(40, () => m.weapons.flying.every(q => q.spent)); expect(m.silent).toBe(true); run(HUNTED.wait + 0.5); expect(m.silent).toBe(false);
    expect(typeof t.gone).toBe('boolean');
  });
  it('an anti-ship missile skims the water and sinks a ship from 20 km', () => {
    useRegion('gotland');
    const { m, s, t, run } = alone('landing', 'Anti-ship', 20000, 800, true);
    run(3, () => m.weapons.locked); expect(m.launch(s)).toBe('');
    const q = m.weapons.flying[0]; run(45); expect(q.pos.y).toBeLessThan(25);
    run(60, () => t.gone); expect(t.gone).toBe(true);
  });
  it('an anti-ship missile stays in view above the nose while its booster burns, then comes down', () => {
    useRegion('gotland');
    for (const height of [100, 300, 800]) {
      const { m, s, run } = alone('landing', 'Anti-ship', 20000, height, true);
      run(3, () => m.weapons.locked); expect(m.launch(s)).toBe('');
      const q = m.weapons.flying[0], down = () => Math.atan2(s.pos.y - q.pos.y, s.pos.z - q.pos.z) * 180 / Math.PI;
      for (let i = 0; i < 8; i++) { run(1); if (i) { expect(s.pos.z - q.pos.z, `${height} m`).toBeGreaterThan(50); if (i < 6) expect(down(), `${height} m after ${i + 1} s`).toBeLessThan(5); } }
      expect(len(q.vel)).toBeLessThan(280.01);
      // Booster smoke is still there after 8 seconds, with thin exhaust in front of it.
      expect(q.trail.some(p => !p.faint)).toBe(true); expect(q.trail.at(-1)!.faint).toBe(true);
    }
  });
  it('an anti-ship missile fired from high up and close still hits', () => {
    useRegion('gotland');
    for (const [dist, height] of [[4500, 800], [9000, 2500]]) {
      const { m, s, t, run } = alone('landing', 'Anti-ship', dist, height, true);
      run(3, () => m.weapons.locked); expect(m.launch(s)).toBe('');
      run(60, () => t.gone); expect(t.gone, `${dist} m, from ${height} m`).toBe(true);
    }
  });
  it('a radar missile needs your radar, and reaches a fighter 20 km away', () => {
    useRegion('carpathians');
    // On Cadet the fighter does not run from it.
    const m = new Duel(2, load('duel', 'Near and far'), 'cadet'), s = createFlight('air'), b = m.fighters[0];
    s.pos = v3(-15000, 5000, 15000); s.vel = v3(0, 0, -220);
    m.fighters.forEach((f, i) => { f.pos = v3(-15000 + i * 400, 5000, -5000); f.vel = v3(0, 0, 220); });
    m.selected = 0;
    for (let i = 0; i < 60 * 5 && !m.weapons.locked; i++) m.step(s, STEP);
    expect(m.weapons.kind).toBe('rdr'); expect(m.weapons.locked).toBe(true);
    // Nobody has identified it yet, so it takes a second press.
    expect(m.launch(s)).toMatch(/who that is/); expect(m.launch(s)).toBe('');
    const q = m.weapons.flying[0]; let near = Infinity;
    for (let i = 0; i < 60 * 30 && !q.spent; i++) { m.step(s, STEP); near = Math.min(near, len(v3(q.pos.x - b.pos.x, q.pos.y - b.pos.y, q.pos.z - b.pos.z))); }
    expect(near).toBeLessThan(900);
  });
});

describe('every ground load can win', () => {
  for (const [name, height] of [['Radar, then bombs', 2500], ['Glide bombs', 2500], ['Plain bombs', 1500]] as const) it(name, () => {
    useRegion('carpathians');
    expect(strikeWith(1, 'cadet', name, height).m.phase).toBe('home');
  }, 30000);
  it('Anti-ship', () => { useRegion('gotland'); expect(strikeWith(1, 'cadet', 'Anti-ship', 90, true).m.phase).toBe('home'); }, 30000);
});
