import { describe, expect, it } from 'vitest';
import { gather } from '../src/cockpit/contacts';
import { DUEL, Duel } from '../src/sim/duel';
import { createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { type Echo, INFRARED, RADAR, Radar, warmth } from '../src/sim/radar';
import { cloudBase } from '../src/sim/skies';
import { SEEKERS, Weapons } from '../src/sim/weapons';

const up = () => { const s = createFlight('air'); s.pos = v3(0, 6000, 0); s.vel = v3(0, 0, -220); return s; };
const at = (deg: number, range: number, vel = v3(0, 0, -200)): Echo => ({ pos: v3(Math.sin(deg * Math.PI / 180) * range, 6000, -Math.cos(deg * Math.PI / 180) * range), vel });
const run = (r: Radar, list: Echo[], seconds: number, s = up()) => { for (let t = 0; t < seconds; t += 1 / 60) r.step(s, list, 1 / 60); return r; };
/** How often a target is refreshed in ten seconds. */
const passes = (search: Radar['search']) => { const r = new Radar(), s = up(); r.search = search; let n = 0; for (let i = 0; i < 600; i++) { r.step(s, [at(0, 30000)], 1 / 60); if (r.tracks[0]?.age === 0) n++; } return n; };

describe('ways of searching', () => {
  it('refreshes a target more often in the narrow search, and misses what lies beside it', () => {
    expect(passes('narrow')).toBeGreaterThan(passes('wide') * 2);
    const list = [at(5, 30000), at(50, 30000)], wide = run(new Radar(), list, 5), narrow = new Radar();
    narrow.search = 'narrow'; run(narrow, list, 5);
    expect(wide.tracks.map(Boolean)).toEqual([true, true]);
    expect([!!narrow.tracks[0], !!narrow.tracks[1]]).toEqual([true, false]);
  });
  it('looks further in the narrow search', () => {
    const far = [{ ...at(0, 11000), range: 10000 }], r = new Radar();
    expect(!!run(new Radar(), far, 5).tracks[0]).toBe(false);
    r.search = 'narrow';
    expect(!!run(r, far, 5).tracks[0]).toBe(true);
  });
  it('turns the strip to where the target is thought to be, but never past the edge', () => {
    const r = new Radar(); r.search = 'narrow'; r.cue = at(45, 30000).pos;
    expect(!!run(r, [at(45, 30000)], 3).track).toBe(true);
    expect(r.middle + r.half).toBeLessThanOrEqual(RADAR.halfWidth + 1e-9);
  });
  it('finds warm things when silent, with the right direction and a guess at the distance', () => {
    const r = new Radar(); r.search = 'silent'; const t = run(r, [at(20, 15000)], 3).track!;
    expect(r.emits).toBe(false); expect(t.ir).toBe(true);
    expect(Math.atan2(t.pos.x, -t.pos.z) * 180 / Math.PI).toBeCloseTo(20, 0);
    expect(Math.abs(Math.hypot(t.pos.x, t.pos.z) / 15000 - 1)).toBeLessThan(INFRARED.error + 0.05);
  });
  it('sees a fighter further from behind than from ahead', () => {
    const s = up(); expect(warmth(s, at(0, 20000))).toBeGreaterThan(warmth(s, at(0, 20000, v3(0, 0, 200))) * 1.8);
  });
  it('sees no heat through a closed layer of cloud, while the radar does', () => {
    const low = { pos: v3(0, cloudBase() - 100, -9000), vel: v3(0, 0, -200) }, r = new Radar();
    r.overcast = true; expect(!!run(r, [low], 3).track).toBe(true);
    const q = new Radar(); q.overcast = true; q.search = 'silent'; expect(!!run(q, [low], 3).track).toBe(false);
  });
  it('falls back to infrared when the radar breaks, and to nothing without electrics', () => {
    const r = new Radar(); r.lost = true; expect(run(r, [at(0, 9000)], 3).track!.ir).toBe(true);
    const q = new Radar(); q.lost = q.dead = true; expect(run(q, [at(0, 9000)], 3).track ?? null).toBe(null);
  });
  it('draws what only the infrared sensor holds as a hollow mark', () => {
    const r = new Radar(); r.search = 'silent'; run(r, [at(0, 9000)], 3);
    expect(gather(r, [], null, 0)[0]).toMatchObject({ held: false, source: 'IR' });
  });
  it('locks a heat seeker without the radar, but no radar missile', () => {
    const s = up(), t = at(0, 4000), w = new Weapons(loadout(4)), r = new Radar();
    r.search = 'silent'; run(r, [t], 3); w.tracks = r.tracks;
    w.kind = 'ir'; expect(w.sees(s, t, 0)).toBe(true);
    w.kind = 'rdr'; expect(w.sees(s, t, 0)).toBe(false); expect(SEEKERS.rdr.min).toBeLessThan(4000);
  });
});

describe('fighters that listen', () => {
  /** You 18 km behind one fighter, flying the same way. */
  const chase = (search: Radar['search'], gap = 18000) => {
    const m = new Duel(5, loadout(4), 'pilot'), s = up(); m.fighters.length = 1; m.radar.search = search;
    Object.assign(m.fighters[0], { pos: v3(0, 6000, -gap), vel: v3(0, 0, -230) }); s.pos = v3(0, 6000, 0);
    return { m, s, b: m.fighters[0] };
  };
  it('notices a working radar, and not a silent one behind it', () => {
    for (const [search, plan] of [['wide', 'attack'], ['silent', 'patrol']] as const) {
      const { m, s, b } = chase(search); m.step(s, 1 / 60); m.step(s, 1 / 60);
      expect(b.plan).toBe(plan);
    }
  });
  it('sees you by eye when you come close, even if silent', () => {
    const { m, s, b } = chase('silent', 3000); for (let i = 0; i < 30; i++) m.step(s, 1 / 60);
    expect(b.plan).not.toBe('patrol');
  });
  it('turns across the beam when a radar missile locks on, and only then', () => {
    for (const kind of ['rdr', 'ir'] as const) {
      const { m, s, b } = chase('narrow'); m.weapons.kind = kind; let across = false;
      m.weapons.offer = () => {};
      for (let i = 0; i < 60 * 4; i++) { m.weapons.lock = 1; m.step(s, 1 / 60); across ||= b.plan === 'across'; }
      expect(across).toBe(kind === 'rdr');
    }
  });
  it('warns you when its radar follows you and when it locks on', () => {
    const { m, s, b } = chase('wide', 15000); b.vel = v3(0, 0, 230);
    for (let i = 0; i < 20; i++) m.step(s, 1 / 60);
    expect(m.watched(s)?.air).toBe(true); expect(m.held).toBe(false);
    b.pos = v3(0, 6000, s.pos.z - DUEL.watch.lock + 1500); b.vel = v3(0, 0, 230);
    for (let i = 0; i < 20; i++) m.step(s, 1 / 60);
    expect(m.held).toBe(true);
  });
});
