import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gather } from '../src/cockpit/contacts';
import { STEP, createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { LowRaid } from '../src/sim/lowRaid';
import { type Vec3, fromHeadingPitch, v3 } from '../src/sim/math';
import { EYES, FADE, eyesOn } from '../src/sim/memory';
import { Raid } from '../src/sim/raid';
import { Range } from '../src/sim/range';
import { useRegion } from './heights';

const DEG = Math.PI / 180;
type Jet = ReturnType<typeof createFlight>;
/** The jet hangs in the air where it is put. */
const run = (m: Range | Raid | LowRaid, s: Jet, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds * 60); i++) { each?.(); m.step(s, STEP); } };
const off = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);
afterEach(() => useRegion('carpathians'));

describe('what the eyes see of a drone', () => {
  beforeEach(() => useRegion('carpathians'));
  it('is everything near, except behind the tail', () => {
    const s = createFlight('air'); s.pos = v3(0, 4000, 0); s.att = fromHeadingPitch(0, 0);
    const at = (deg: number, d: number) => eyesOn(s, v3(Math.sin(deg * DEG) * d, 4000, -Math.cos(deg * DEG) * d));
    for (const a of [0, 90, -90, 140, -140]) expect(at(a, 1000), String(a)).toBe(true);
    for (const a of [160, 180, -160]) expect(at(a, 300), String(a)).toBe(false);
    expect(at(0, EYES.drone + 100)).toBe(false);
  });
});

describe('the drone drill on the range', () => {
  beforeEach(() => useRegion('gotland'));
  /** All drones found by radar, then the jet turns its tail to them. */
  const lost = () => {
    const s = createFlight('air'), m = new Range('drones', 'pilot', 7); m.place(s);
    run(m, s, 5);
    expect(m.fix(s)!.source).toBe('RADAR'); expect(m.traces).toHaveLength(0); expect(m.others(s)).toHaveLength(4);
    s.att = fromHeadingPitch(-Math.PI / 2, 0);
    return { s, m };
  };
  it('remembers drones where they were last known, and the marks fade', () => {
    const { s, m } = lost(); run(m, s, 9);
    const f = m.fix(s)!, was = { ...f.pos }, before = m.traces.find(t => t.chosen)!;
    expect(f).toMatchObject({ source: 'SEARCH', name: 'DRONE', mark: { live: false } });
    expect(m.traces).toHaveLength(5); expect(m.others(s)).toHaveLength(0);
    // Nothing on the radar page, and nothing solid on the map.
    expect(gather(m.radar, m.others(s), f, m.selected)).toHaveLength(0);
    run(m, s, 20);
    expect(m.fix(s)!.pos).toEqual(was);
    expect(off(m.things[m.selected].pos, was)).toBeGreaterThan(900);
    expect(m.traces.find(t => t.chosen)!.fade!).toBeLessThan(before.fade! - 0.3);
    expect(m.pick(m.traces.find(t => !t.chosen)!.id)).toBe(true);
  });
  it('forgets them in the end, and then the tower calls out where to look', () => {
    const { s, m } = lost(); run(m, s, FADE + 8);
    expect(m.traces).toHaveLength(0);
    const f = m.fix(s)!; expect(f.source).toBe('GROUND');
    expect(off(f.pos, m.things[m.selected].pos)).toBeLessThan(520);
  });
  it('shows them again as soon as the radar finds them', () => {
    const { s, m } = lost(); run(m, s, 15);
    s.att = fromHeadingPitch(Math.PI / 2, 0); run(m, s, 3);
    expect(m.fix(s)!.source).toBe('RADAR'); expect(m.traces).toHaveLength(0); expect(m.others(s)).toHaveLength(4);
  });
  it('starts with a clean map when new drones come, and has no marks in other drills', () => {
    const { s, m } = lost(); run(m, s, 10); m.cycle(s, 'drones'); expect(m.traces).toHaveLength(0);
    m.cycle(s, 'bombers'); run(m, s, 1); expect(m.traces).toHaveLength(0);
  });
});

describe('the drone raids', () => {
  beforeEach(() => useRegion('carpathians'));
  it('report the chosen drone from the ground, and the others fade', () => {
    const m = new Raid(1, loadout(4), 'pilot'), s = createFlight('air'), d = m.drones[0];
    const hang = () => { s.pos = v3(d.pos.x, d.pos.y + 1500, d.pos.z + 5000); };
    s.att = fromHeadingPitch(0, -0.2); run(m, s, 4, hang); m.pick(0);
    expect(m.fix(s)!.source).toBe('RADAR'); expect(m.traces).toHaveLength(0);
    const held = m.others(s).length; expect(held).toBeGreaterThan(0);
    s.att = fromHeadingPitch(Math.PI, 0); run(m, s, 10, hang);
    expect(m.selected).toBe(0); expect(m.fix(s)!.source).toBe('GROUND');
    expect(m.traces.length).toBeGreaterThanOrEqual(held); expect(m.traces.some(t => t.id === 0)).toBe(false);
    m.drones[m.traces[0].id].gone = 'shot'; const n = m.traces.length; run(m, s, 0.1, hang); expect(m.traces).toHaveLength(n);
  });
  it('low in the valleys lead back to the last place first, and only then to the circle', () => {
    const m = new LowRaid(4, loadout(4), 'pilot'), s = createFlight('air'), f = m.flyers[0];
    for (const q of m.flyers) if (q !== f && q.gone !== 'later') q.gone = 'shot';
    const hang = () => { s.pos = v3(f.pos.x, f.pos.y + 600, f.pos.z + 3000); };
    s.att = fromHeadingPitch(0, -0.15); run(m, s, 3, hang); m.pick(0);
    expect(m.fix(s)!.source).not.toBe('SEARCH');
    s.att = fromHeadingPitch(Math.PI, 0); run(m, s, 10, hang);
    expect(m.fix(s)).toMatchObject({ source: 'SEARCH', mark: { live: false } }); expect(m.traces).toHaveLength(1);
    run(m, s, FADE, hang);
    expect(m.fix(s)!.source).toBe('SEARCH'); expect(m.fix(s)!.mark).toBeUndefined(); expect(m.traces).toHaveLength(0);
  });
});
