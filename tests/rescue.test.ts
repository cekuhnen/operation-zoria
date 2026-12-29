import { beforeAll, describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { LEVELS, type Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { FIELDS, RESCUE, RESCUE_LEVELS, Rescue } from '../src/sim/rescue';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';
import { abroad, houses } from './landmarks';

const levels = Object.keys(LEVELS) as Level[];
beforeAll(() => useRegion('border'));
/** Circles beside the rescue helicopter, out of reach of everything. */
const fly = (m: Rescue, seconds: number, each = () => {}) => { const s = createFlight('air'); s.flown = true; for (let i = 0; i < seconds * 60 && m.phase === 'strike'; i++) { s.pos = v3(m.helo.pos.x, m.helo.pos.y + 400, m.helo.pos.z); s.vel = v3(0, 0, 200); m['shots'] = 0; m.step(s, STEP); each(); } return s; };
const clear = (m: Rescue, what: (id: number) => boolean) => m.targets.forEach(t => { if (!t.gone && what(t.id)) m['lose'](t, 'a test'); });
const quiet = () => { const m = new Rescue(1, undefined, 'pilot', { calm: true }); clear(m, () => true); return m; };

describe('the fields', () => {
  it('lie in Ukraine, far from every mapped house', () => {
    const near = houses();
    FIELDS.forEach((f, site) => {
      const m = new Rescue(1, undefined, 'veteran', { site });
      expect(near(f.at)).toBeGreaterThan(2500); expect(abroad(f.at) % 2).toBe(0);
      for (const t of m.targets) if (t.what === 'gun') expect(near([t.pos.x, t.pos.z])).toBeGreaterThan(490);
      for (const r of f.radars) expect(near(r)).toBeGreaterThan(490);
      // The helicopter lands and flies over ground, never through it.
      for (let out = 0; out < RESCUE.wait; out += 200) expect(groundHeight(...m.on(out, 0))).toBeGreaterThan(0);
    });
  }, 60000);
  it('hold what each level promises, and show only what is known', () => {
    for (const level of levels) for (let seed = 1; seed < 8; seed++) {
      const m = new Rescue(seed, undefined, level), r = RESCUE_LEVELS[level], guns = m.targets.filter(t => t.what === 'gun');
      expect([m.searchers.length, guns.length, m.nests.length, m.flyers.length]).toEqual([r.parties.reduce((a, b) => a + b, 0), r.seen + r.hidden, r.seen, r.hunters]);
      for (const t of guns) if (!t.known) { expect(m.offers(t.id)).toBe(false); expect(m.hunt.targets[t.id]).toBeNull(); }
      m.targets.forEach((t, i) => expect(t.id).toBe(i));
    }
  });
});

describe('the rescue', () => {
  it('waits for you, and is lost if you stay home', () => {
    for (const level of levels) { const m = new Rescue(1, undefined, level), s = createFlight('air'); s.flown = true; for (let i = 0; i < 60 * 1200 && m.phase === 'strike'; i++) { s.pos = v3(0, 400, 0); s.vel = v3(0, 0, -200); m.step(s, STEP); } expect([m.phase, m.met, m.state]).toEqual(['failed', false, 'wait']); expect(m.failure).toMatch(/searchers/); }
  });
  it('flies in, stands beside the pilot, and brings them back over the line', () => {
    const m = quiet(), seen = new Set<string>(); let low = Infinity;
    fly(m, 900, () => { seen.add(m.state); if (m.helo.out > 1000) low = Math.min(low, m.helo.pos.y - groundHeight(m.helo.pos.x, m.helo.pos.z)); });
    expect([m.phase, m.state, m.hits]).toEqual(['home', 'safe', 0]); expect([...seen]).toEqual(expect.arrayContaining(['in', 'ground', 'back'])); expect(low).toBeGreaterThan(8); expect(m.stood).toBeGreaterThan(RESCUE.load);
  });
  it('stops in front of a gun that it knows of, and goes on once it is silent', () => {
    const m = new Rescue(1, undefined, 'cadet', { calm: true }); clear(m, id => m.targets[id].what === 'radar'); fly(m, 120);
    const gun = m.nests[0], d = Math.hypot(gun.pos.x - m.helo.pos.x, gun.pos.z - m.helo.pos.z); expect(d).toBeGreaterThan(RESCUE.gun.range); expect(m.hits).toBe(0); expect(m.state).toBe('in');
    const was = m.helo.out; clear(m, id => id === gun.id); fly(m, 20); expect(m.helo.out).toBeLessThan(was - 300);
  });
  it('is hit by a gun that nobody has found, which then is known', () => {
    const m = [1, 2, 3, 4, 5, 6].map(seed => { const r = new Rescue(seed, undefined, 'pilot', { calm: true }); clear(r, id => r.targets[id].known); return r; }); let hits = 0;
    for (const r of m) { r['maybe'] = () => false; fly(r, 300); hits += r.hits; expect(r.targets.every(t => t.known)).toBe(true); } expect(hits).toBeGreaterThan(0);
  });
  it('is attacked by helicopters that miss while they run from your missile', () => {
    let free = 0, chased = 0;
    for (let seed = 1; seed < 7; seed++) for (const run of [false, true]) { const m = new Rescue(seed); clear(m, () => true); if (run) m['chased'] = () => true; fly(m, 700); if (run) chased += m.hits; else free += m.hits; }
    expect(free).toBeGreaterThan(5); expect(chased).toBeLessThan(free / 3);
  }, 30000);
  it('never lets you aim at your own side', () => { const m = new Rescue(1), others = m.others(createFlight('air')); for (const name of ['LELEKA', 'PILOT']) expect(others.find(o => o.name === name)).toMatchObject({ side: 'friend' }); expect(others.filter(o => o.name === 'LELEKA' || o.name === 'PILOT').every(o => !('id' in o))).toBe(true); });
  it('is explained with every load and at every level', () => {
    for (const level of levels) for (const setup of [undefined, { title: 'x', story: 'y', notes: [], start: 0, edge: { calm: true } }]) {
      expect(JSON.stringify(briefing({ kind: 'rescue', level, setup }))).not.toMatch(/undefined|NaN/);
      for (const p of PRESETS.rescue!) { const load = { rails: [...p.rails], pod: false }, run = new Sortie({ kind: 'rescue', seed: 3, level }, load), s = createFlight('runway'); expect(timeLeft({ kind: 'rescue', seed: 3, level }, load)).toMatch(/searchers/); expect(JSON.stringify([run.report(s), run.result(run.report(s)), run.outcome(s, run.report(s))])).not.toMatch(/undefined|NaN/); }
    }
  });
});
