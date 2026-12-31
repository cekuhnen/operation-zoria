import { beforeAll, describe, expect, it } from 'vitest';
import { Damage } from '../src/sim/damage';
import { type PageState, Pages } from '../src/cockpit/pages';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { EARS, holds } from '../src/sim/listening';
import { type Loadout, loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Radar } from '../src/sim/radar';
import { Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const id = (m: Strike, what: string) => m.sites.find(t => t.what === what)!.id;
/** Stay there for a while, `south` and `east` of the radar, in metres. */
function stay(m: Strike, s: Flight, south: number, east: number, up: number, seconds = 0.5) {
  const r = m.sites[id(m, 'radar')].pos, x = r.x + east, z = r.z + south, y = Math.max(r.y, groundHeight(x, z)) + up;
  for (let t = 0; t < seconds; t += STEP) { s.pos = v3(x, y, z); s.vel = v3(0, 0, -200); m.step(s, STEP); }
}
const make = (load?: Loadout, sea = false) => ({ m: new Strike(1, load, 'pilot', { site: 0 }, sea), s: createFlight('air') });

describe('hearing radars early in the ground strike', () => {
  it('knows nothing of the defences at first, and of launchers and depot only where to look', () => {
    const { m, s } = make();
    expect([m.traces, m.bearings, m.pick(id(m, 'radar')), m.pick(id(m, 'gun')), m.pick(id(m, 'depot'))]).toEqual([[], [], false, false, false]);
    expect(m.others(s).some(o => o.name === 'SAM RADAR' || o.name === 'GUN')).toBe(false);
  });
  it('hears the SAM long before it sees you: first a direction, then a place that always holds it', () => {
    const { m, s } = make(), r = id(m, 'radar'), pos = m.sites[r].pos;
    stay(m, s, 25000, 0, 3000);
    expect(m.sees).toBe(false); expect(m.watched(s)).toBeNull();
    expect(m.bearings.map(b => [b.name, b.mode, b.placed])).toEqual([['SAM RADAR', 'SEARCH', false]]);
    expect(Math.abs(m.bearings[0].angle)).toBeLessThanOrEqual(EARS.error + 1e-6);
    const wide = m.trace(r)!; expect(wide.reach).toBeGreaterThan(1000); expect(m.found(r)).toBe(false);
    let last = wide.reach;
    for (const [z, x] of [[18000, 9000], [9500, 12000], [2000, 12000]]) { stay(m, s, z, x, 3000); const t = m.trace(r)!; expect(holds(t.shape, pos)).toBe(true); expect(t.reach).toBeLessThanOrEqual(last); last = t.reach; }
    expect(last).toBeLessThan(wide.reach / 3);
  });
  it('does not hear through hills or on the ground, and remembers with an age', () => {
    const { m, s } = make(), r = id(m, 'radar');
    stay(m, s, 25000, 0, 3000);
    const y = s.pos.y; s.pos.y = -500; const at = { ...s.pos };
    for (let t = 0; t < 10; t += STEP) { s.pos = { ...at, y: groundHeight(at.x, at.z) - 50 }; m.step(s, STEP); }
    expect(y).toBeGreaterThan(0); expect(m.bearings).toHaveLength(0);
    const t = m.trace(r)!; expect(t.live).toBe(false); expect(t.age).toBeGreaterThan(8); expect(t.said).toBeUndefined();
    const parked = make(), run = createFlight('runway');
    for (let i = 0; i < 120; i++) parked.m.step(run, STEP);
    expect(parked.m.traces).toHaveLength(0);
  });
  it('names what the SAM does: search, track, launch', () => {
    const { m, s } = make(), r = id(m, 'radar'), said = () => m.bearings.find(b => b.id === r)?.mode;
    const seen = new Set<string | undefined>();
    stay(m, s, 12000, 0, 2500); seen.add(said()); expect(said()).toBe('SEARCH');
    for (let i = 0; i < 100 && !m.missiles.length; i++) { stay(m, s, 6000, 0, 1500, 0.2); if (!m.missiles.length) seen.add(said()); }
    expect([...seen]).toEqual(['SEARCH', 'TRACK']); expect(said()).toBe('LAUNCH');
  });
  it('tells guns from the SAM, and from closer only', () => {
    const { m, s } = make(), g = id(m, 'gun');
    stay(m, s, 25000, 0, 3000); expect(m.bearings.some(b => b.name === 'GUN')).toBe(false);
    stay(m, s, 9000, 0, 3000); expect(m.bearings.find(b => b.id === g)).toMatchObject({ name: 'GUN', mode: 'SEARCH' });
    stay(m, s, 2500, 0, 1500); expect(m.bearings.find(b => b.id === g)).toMatchObject({ mode: 'TRACK', placed: true });
    expect(m.trace(g)!.said).toBe('GUN TRACK');
  });
  it('lets a radar hunter lock on what it hears, and other missiles only on a place', () => {
    for (const [kind, ok] of [['arm', true], ['ag', false]] as const) {
      const { m, s } = make(loadout(4, false, kind)), r = id(m, 'radar');
      stay(m, s, 9000, 0, 2500); expect(m.pick(r)).toBe(true); expect(m.found(r)).toBe(false);
      s.att = createFlight('air').att; stay(m, s, 9000, 0, 2500, 5);
      if (ok) expect(m.weapons.lock).toBeGreaterThan(0); else { expect(m.weapons.lock).toBe(0); expect(m.launch(s)).toMatch(/only roughly/); }
    }
  });
  it('offers a radar hunter for a radar it hears, but never lets another weapon lock on it', () => {
    const { m, s } = make({ rails: ['ag', null, 'arm', null, null, null, null, null], pod: false }), r = id(m, 'radar');
    stay(m, s, 9000, 0, 2500); expect(m.weapons.kind).toBe('ag'); m.pick(r); stay(m, s, 9000, 0, 2500);
    expect(m.weapons.kind).toBe('arm'); m.weapons.choose('ag');
    stay(m, s, 9000, 0, 2500, 5); expect([m.weapons.kind, m.weapons.lock, m.found(r)]).toEqual(['ag', 0, false]);
  });
  it('leaves the ship strike as it was', () => {
    const { m, s } = make(undefined, true), w = id(m, 'warship');
    for (let i = 0; i < 60; i++) m.step(s, STEP);
    expect([m.near, m.traces, m.bearings, m.pick(w), m.fix(s)?.name]).toEqual([null, [], [], true, 'WARSHIP']);
  });
});

describe('the ground page', () => {
  const words = (m: Strike, s: Flight, o: Partial<PageState> = {}) => {
    const out: string[] = [], pages = new Pages(), radar = new Radar(), c = new Proxy({} as Record<string, unknown>, { get: (q, k) => k in q ? q[k as string] : k === 'fillText' ? (t: string) => { out.push(t); } : k === 'measureText' ? (t: string) => ({ width: t.length * 10 }) : () => undefined, set: (q, k, v) => { q[k as string] = v; return true; } });
    radar.search = 'silent'; // Without the painted ground, which needs a real canvas.
    pages.radar(c as unknown as CanvasRenderingContext2D, { x: 0, y: 0, w: 480, h: 480 }, { s, heading: 0, radar, lost: false, contacts: [], friends: [], allies: [], ally: null, arms: m.weapons, aim: m.aim, selected: m.selected, recalled: m.traces.find(t => t.chosen), threats: [], watched: null, aimed: 0, flares: 20, jam: null, damage: new Damage(), mates: [], ...o }, 'ground');
    return { out, targets: pages.spots.flatMap(q => (q.what as { target?: number }).target ?? []) };
  };
  it('shows the chosen radar while you only hear it, and that the radar hunter has it', () => {
    const { m, s } = make(loadout(4, false, 'arm')), r = id(m, 'radar');
    stay(m, s, 9000, 0, 2500); m.pick(r); s.att = createFlight('air').att; stay(m, s, 9000, 0, 2500, 5);
    expect([m.found(r), m.weapons.locked]).toEqual([false, true]);
    const { out, targets } = words(m, s);
    expect(out).toContain('SAM RADAR'); expect(out).toContain('HEARD NOW'); expect(out).toContain('ARM LOCK'); expect(targets).toEqual([r]);
    expect(out.some(t => /NONE CHOSEN|NO CONTACT/.test(t))).toBe(false);
    expect(words(m, s, { recalled: null }).out).toContain('NO CONTACT');
  });
});

describe('the threats page', () => {
  const words = (o: Partial<PageState>) => {
    const out: string[] = [], c = new Proxy({} as Record<string, unknown>, { get: (q, k) => k in q ? q[k as string] : k === 'fillText' ? (t: string) => { out.push(t); } : k === 'measureText' ? (t: string) => ({ width: t.length * 10 }) : () => undefined, set: (q, k, v) => { q[k as string] = v; return true; } });
    new Pages().threat(c as unknown as CanvasRenderingContext2D, { x: 0, y: 0, w: 480, h: 480 }, { s: createFlight('air'), heading: 0, radar: new Radar(), lost: false, contacts: [], friends: [], allies: [], ally: null, arms: null, aim: null, selected: -1, threats: [], watched: null, aimed: 0, flares: 20, jam: null, damage: new Damage(), mates: [], ...o });
    return out;
  };
  const b = { id: 1, half: EARS.half };
  it('names each radar it hears, the most urgent first, and gives its direction', () => {
    const w = words({ heard: [{ ...b, name: 'GUN', angle: 0, mode: 'SEARCH' }, { ...b, name: 'SAM RADAR', angle: Math.PI / 2, mode: 'TRACK' }] });
    expect(w.filter(t => t === 'GUN SEARCH')).toHaveLength(1); expect(w.filter(t => t === 'SAM RADAR TRACK')).toHaveLength(2);
    expect(w).toContain("3 O'CLOCK"); expect(w).toContain('2 HEARD');
  });
  it('stays as it was where radars have no such names', () => {
    expect(words({ heard: [{ ...b, name: 'RADAR 1', angle: 0 }] })).toEqual(words({}));
  });
});
