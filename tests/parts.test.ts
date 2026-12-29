import { beforeAll, describe, expect, it } from 'vitest';
import type { Part } from '../src/sim/airframe';
import { Friend, YAVIR } from '../src/sim/pair';
import { type Campaign, aftermath, goodCampaign, kindOf, stateOf } from '../src/sim/campaign';
import type { Duel } from '../src/sim/duel';
import { STEP, createFlight } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { loadout } from '../src/sim/loadout';
import { LowRaid } from '../src/sim/lowRaid';
import { len, v3 } from '../src/sim/math';
import { Radio } from '../src/sim/radio';
import { RAID, Raid } from '../src/sim/raid';
import { Sortie } from '../src/sim/sortie';
import { type Site, Strike } from '../src/sim/strike';
import { STATION, groundHeight } from '../src/sim/terrain';
import { type Unmanned, Unit } from '../src/sim/unmanned';
import type { Hit } from '../src/sim/weapons';
import { WING, Wingman } from '../src/sim/wingman';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const LEVEL = { x: 0, y: 0, z: 0, w: 1 };
/** One round that flies straight ahead (-z) and passes this far right of and above the middle. */
const round = (x: number, y = 0, target = 0): Hit => ({ target, by: 'gun', pos: v3(), off: v3(x, y, 0), way: v3(0, 0, -1) });
const across = (ahead: number): Hit => ({ target: 0, by: 'gun', pos: v3(), off: v3(0, 0, -ahead), way: v3(1, 0, 0) });
const quiet = () => createFlight('runway');

describe('drones and cruise missiles', () => {
  it('fly on after one round, and what fails depends on where they are hit', () => {
    for (const what of ['drone', 'jet', 'cruise'] as Unmanned[]) for (const x of [-1, 0, 1]) expect(new Unit(what).strike(round(x), LEVEL, 1).fate).toBe('');
    const end = (what: Unmanned, hit: () => Hit) => { const u = new Unit(what); let fate = '', n = 0; while (!fate && n < 20) { fate = u.strike(hit(), LEVEL, 1).fate; n++; } return [fate, n]; };
    expect(end('drone', () => round(0))).toEqual(['engine', 2]);
    expect(end('drone', () => round(-1))).toEqual(['break', 2]);
    expect(end('drone', () => across(1.1))).toEqual(['blast', 2]);
    expect(end('cruise', () => across(3))).toEqual(['guidance', 2]);
    // Foam gives way at once.
    expect(end('decoy', () => round(1))).toEqual(['break', 1]);
  });
  it('are slower with a damaged engine, and fall once their fuel is gone', () => {
    const engine = new Unit('drone'), tank = new Unit('drone');
    engine.harm('engine', 0.5); tank.harm('fuel', 0.5);
    let t = 0, fate = '';
    for (; !fate && t < 300; t += STEP) { expect(engine.step(STEP)).toBe(''); fate = tank.step(STEP); }
    expect(engine.pace).toBeCloseTo(0.7);
    expect(fate).toBe('engine');
    expect(t).toBeGreaterThan(60); expect(t).toBeLessThan(120);
  });
  it('slow down in the raid itself, and lose the time', () => {
    const m = new Raid(3), s = quiet(), d = m.drones[0];
    d.body.harm('engine', 0.5);
    for (let i = 0; i < 600; i++) m.step(s, STEP);
    expect(Math.hypot(d.vel.x, d.vel.z)).toBeCloseTo(RAID.speed * 0.7, 0);
    const low = new LowRaid(3, loadout(0)), f = low.flyers[0], was = low.timeTo(f);
    f.body.harm('engine', 0.5);
    for (let i = 0; i < 600; i++) low.step(s, STEP);
    expect(low.timeTo(f)).toBeGreaterThan(was * 1.2);
  });
  it('fall as a wreck, count at once, and burn where they land', () => {
    const m = new Raid(4), s = quiet(), d = m.drones[0], n = m.left, wound = (h: Hit) => (m as unknown as { damage(h: Hit): void }).damage(h);
    d.vel = v3(0, 0, -50);
    wound(round(0)); expect([m.left, m.news]).toEqual([n, 'Its engine is smoking. It is slower now']);
    wound(round(0)); expect([m.left, m.shot.gun, m.wrecks.length]).toEqual([n - 1, 1, 1]);
    expect(m.log.at(-1)).toBe('Drone shot down by cannon: its engine stopped');
    const w = m.wrecks[0], high = w.pos.y;
    let t = 0, smoke = 0;
    for (; m.wrecks.length && t < 60; t += STEP) { m.step(s, STEP); smoke = Math.max(smoke, m.smoke.length); }
    expect(w.pos.y).toBeLessThan(high);
    expect(Math.abs(w.pos.y - groundHeight(w.pos.x, w.pos.z))).toBeLessThan(0.1);
    expect(t).toBeGreaterThan(3); expect(t).toBeLessThan(30);
    expect(smoke).toBeGreaterThan(20);
    expect(m.blasts.some(b => len(v3(b.pos.x - w.pos.x, b.pos.y - w.pos.y, b.pos.z - w.pos.z)) < 1)).toBe(true);
    expect(m.arrived).toBe(0);
  });
  it('miss the power station with damaged guidance', () => {
    for (const what of ['drone', 'cruise'] as const) {
      const m = new LowRaid(6, loadout(0), 'pilot'), s = quiet(), f = m.flyers.find(q => q.what === what)!;
      f.gone = ''; f.body.harm('electrics', 0.5); f.along = f.route.length - 25 * (what === 'drone' ? 50 : 195);
      let near = Infinity;
      for (let i = 0; i < 60 * 60 && !(f.gone && !m.wrecks.length); i++) { m.step(s, STEP); for (const w of m.wrecks) if (w.key === `flyer${f.id}`) near = Math.hypot(w.pos.x - STATION.x, w.pos.z - STATION.z); }
      expect([f.gone, m.arrived]).toEqual(['shot', 0]);
      expect(near).toBeGreaterThan(200);
    }
  });
  it('are still brought down by one missile', () => {
    for (const what of ['drone', 'decoy', 'jet', 'cruise'] as Unmanned[]) for (let i = 0; i < 40; i++) expect(new Unit(what).strike({ target: 0, by: 'missile', pos: v3(), off: v3(Math.sin(i) * 8, Math.cos(i * 2) * 4, Math.cos(i) * 8) }, LEVEL, 0.9).fate).not.toBe('');
  });
});

describe('vehicles and ships', () => {
  const at = (sea: boolean, what: Site['what'], level: Level = 'pilot') => {
    const m = new Strike(2, loadout(4, false, 'ag'), level, { surprise: !sea }, sea), t = m.sites.find(q => q.what === what)!;
    t.heading = 0;
    return { m, t, hit: (h: Partial<Hit> = {}) => (m as unknown as { wound(h: Hit): void }).wound({ target: t.id, by: 'gun', pos: v3(), way: v3(0, -0.3, -1), off: v3(), ...h }) };
  };
  it('take a few cannon rounds, more or less as many as before', () => {
    for (const [sea, what, least, most] of [[false, 'launcher', 2, 6], [false, 'gun', 2, 5], [false, 'truck', 2, 6], [false, 'radar', 2, 6], [false, 'depot', 5, 20], [true, 'landing', 12, 30], [true, 'warship', 35, 80]] as const) {
      const { m, t, hit } = at(sea, what);
      let n = 0;
      while (!t.gone && n < 200) { hit({ off: v3(Math.sin(n * 2.4) * 3, Math.cos(n * 2.4) * 2, 0) }); n++; }
      expect(n, what).toBeGreaterThanOrEqual(least); expect(n, what).toBeLessThanOrEqual(most);
      expect(m.sites[t.id].gone).toBe(true);
    }
  });
  it('lose what is hit first: a radar aims more slowly, a gun fires less', () => {
    const aimed = (hurt: boolean) => {
      const { m, t } = at(false, 'radar'), s = createFlight('air');
      if (hurt) t.frame.harm('radar', 0.4);
      for (let i = 0; i < 60 * 3; i++) { s.pos = v3(t.pos.x, t.pos.y + 1500, t.pos.z + 6000); s.vel = v3(-200, 0, 0); m.step(s, STEP); }
      return m.aimed;
    };
    expect(aimed(false)).toBeGreaterThan(0.2);
    expect(aimed(true) / aimed(false)).toBeCloseTo(1 / 1.6, 1);
  });
  it('a landing ship without its engine stays out at sea and no longer counts', () => {
    useRegion('gotland');
    const { m, t, hit } = at(true, 'landing'), s = quiet(), n = m.launchers;
    t.frame.harm('engine', 0.68);
    hit({ off: v3(0, -2, 0), way: v3(0, 0, -1) });
    expect([t.adrift, t.gone, m.launchers]).toEqual([true, false, n - 1]);
    const x = t.pos.x, other = m.sites.find(q => q.what === 'landing' && q !== t)!, y = other.pos.x;
    for (let i = 0; i < 60; i++) m.step(s, STEP);
    expect(t.pos.x).toBe(x); expect(other.pos.x).not.toBe(y);
    for (const q of m.sites) if (q.what === 'landing') q.adrift = true;
    m.step(s, STEP);
    expect(m.phase).toBe('home');
    useRegion('carpathians');
  });
  it('a warship can lose its guns and its radar and still float', () => {
    const { t, hit } = at(true, 'warship');
    t.frame.harm('guns', 0.69); t.frame.harm('radar', 0.69);
    hit({ off: v3(0, 2, 0), way: v3(0, 0, 1) }); hit({ off: v3(0, 7, 0), way: v3(1, 0, 0) });
    expect([t.armed, t.radar, t.gone]).toEqual([false, false, false]);
  });
});

describe('the allied MiG-29s', () => {
  it('are slower with a hit engine, whichever it is', () => {
    const top = (...hits: [Part, number][]) => { const j = new Friend(0, YAVIR, v3(), v3()); for (const [p, by] of hits) j.frame.harm(p, by); return j.limits[1]; };
    expect(top()).toBeGreaterThan(300);
    expect(top(['engine', 0.4])).toBeLessThan(255); expect(top(['engine2', 0.4])).toBe(top(['engine', 0.4]));
    expect(top(['engine', 0.8])).toBeLessThan(top(['engine', 0.4])); expect(top(['engine', 0.8], ['engine2', 0.4])).toBeLessThan(top(['engine', 0.8]));
  });
});

describe('the wingman', () => {
  const hurt = (w: Wingman, p: Part, by: number) => w.hit(w.damage.harm(p, by) ? [p] : [], 1);
  it('goes on with light damage, and goes home with heavy damage', () => {
    const light = new Wingman(new Radio(), true), heavy = new Wingman(new Radio(), true), two = new Wingman(new Radio(), true);
    hurt(light, 'left', 0.4); hurt(heavy, 'left', 0.8); hurt(two, 'tail', 0.4); hurt(two, 'radar', 0.4);
    expect([light.hurt, heavy.hurt, two.hurt]).toEqual([false, true, true]);
    light.command(true); heavy.command(true);
    expect([light.order, heavy.order]).toEqual(['attack', 'join']);
  });
  it('goes home when too much fuel has leaked out', () => {
    const w = new Wingman(new Radio(), true), s = createFlight('air');
    hurt(w, 'fuel', 0.4);
    let t = 0;
    for (; !w.hurt && t < 300; t += STEP) w.step(s, null, [], STEP);
    expect(t).toBeCloseTo(WING.spare / 6, 0);
  });
  it('is slower on a damaged engine, and puts out a fire', () => {
    const w = new Wingman(new Radio(), true), s = createFlight('air');
    hurt(w, 'engine', 0.4);
    s.vel = v3(0, 0, -300); w.pos = v3(s.pos.x, s.pos.y + 1500, s.pos.z + 3000); w.vel = v3(0, 0, -300);
    for (let i = 0; i < 600; i++) { s.pos.z += s.vel.z * STEP; w.step(s, null, [], STEP); }
    expect(len(w.vel)).toBeLessThan(241);
    w.hit(w.damage.harm('fuel', 1) ? ['fuel'] : [], 0.5);
    expect([w.damage.fire, w.hurt]).toEqual([0, true]);
    for (let i = 0; i < 60 * 9; i++) w.step(s, null, [], STEP);
    expect([w.damage.fire, w.down]).toEqual([null, false]);
  });
  it('is shot down when a wing or the fuselage breaks, on the way home too, or by a fire that wins', () => {
    const s = createFlight('air'), wing = new Wingman(new Radio(), true), late = new Wingman(new Radio(), true), fire = new Wingman(new Radio(), true);
    hurt(wing, 'left', 1); expect([wing.down, wing.hurt]).toEqual([true, true]);
    hurt(late, 'fuselage', 0.8); expect([late.hurt, late.down]).toEqual([true, false]);
    hurt(late, 'fuselage', 0.2); expect(late.down).toBe(true);
    fire.hit(fire.damage.harm('fuel', 1) ? ['fuel'] : [], 0.1);
    for (let i = 0; i < 60 * 7; i++) fire.step(s, null, [], STEP);
    expect(fire.down).toBe(false);
    for (let i = 0; i < 60 * 2; i++) fire.step(s, null, [], STEP);
    expect(fire.down).toBe(true);
  });
  it('ejects: the jet falls, the parachute comes down slowly, and only ground control still talks', () => {
    const sortie = new Sortie({ kind: 'duel', seed: 1, level: 'pilot', wing: true }, loadout(4)), m = sortie.mission as Duel, w = sortie.wing!, s = createFlight('air'), said: string[] = [];
    const run = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) { sortie.step(s, STEP); for (const c of sortie.radio.calls) if (!said.includes(`${c.from}: ${c.text}`)) said.push(`${c.from}: ${c.text}`); } };
    s.pos = v3(-15000, 4000, -15000); s.vel = v3(0, 0, -200); w.pos = v3(-15060, 3000, -15000);
    run(0.1); hurt(w, 'right', 1); run(0.1);
    expect(m.wrecks.map(q => [q.key, q.kind])).toEqual([['two', 'gripen']]);
    const high = m.chute!.y;
    run(10);
    expect(high - m.chute!.y).toBeCloseTo(70, 0);
    sortie.order(); run(50);
    expect(m.wrecks).toEqual([]);
    const from = said.findIndex(t => /Ejecting/.test(t));
    expect(from).toBeGreaterThanOrEqual(0);
    expect(said.slice(from + 1).filter(t => t.startsWith('TWO'))).toEqual([]);
    expect(said).toContain('GROUND: Two is out and has a good parachute. Rescue is on its way');
    expect(m.log).toContain('Two was shot down and ejected');
    const r = sortie.report(s);
    expect(r.facts).toContainEqual(['Your wingman', 'Shot down, but ejected safely']);
    expect(sortie.outcome(s, r)).toMatchObject({ wing: true, lost: true });
  });
  it('misses two missions of a campaign after losing the jet, and one after damage', () => {
    for (const story of ['valley', 'island'] as const) {
      const at = (...hits: ('' | 'wing' | 'lost')[]): Campaign => ({ id: 'x', level: 'pilot', seed: 5, ...(story === 'island' ? { story } : {}), outcomes: hits.map((h, i) => ({ kind: kindOf(i + 1, story), score: 80, goal: true, crashed: false, hits: 0, launchers: 0, depot: false, ...(h ? { wing: true } : {}), ...(h === 'lost' ? { lost: true } : {}) })) });
      const flies = (c: Campaign) => { expect(goodCampaign(c)).toBe(true); return stateOf(c).next!.setup.wing !== false; };
      expect([flies(at('', 'wing')), flies(at('', 'wing', ''))]).toEqual([false, true]);
      expect([flies(at('lost')), flies(at('lost', '')), flies(at('lost', '', ''))]).toEqual([false, false, true]);
      expect(aftermath(at(''), at('', 'lost')).join()).toMatch(/shot down but got out unhurt/);
    }
  });
  it('is described in the debriefing', () => {
    const sortie = new Sortie({ kind: 'duel', seed: 1, level: 'pilot', wing: true }, loadout(4)), s = createFlight('air');
    hurt(sortie.wing!, 'engine', 0.8);
    expect(sortie.report(s).facts).toContainEqual(['Your wingman', 'Flew home safely with damage: engine badly damaged']);
  });
});
