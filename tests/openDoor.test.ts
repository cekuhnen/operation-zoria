import { beforeAll, describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { LEVELS, type Level } from '../src/sim/levels';
import { v3 } from '../src/sim/math';
import { DOORS, OPEN, OPEN_LEVELS, OpenDoor } from '../src/sim/openDoor';
import { Radio } from '../src/sim/radio';
import { SHERSHEN, looksInto } from '../src/sim/shershen';
import { groundHeight } from '../src/sim/terrain';
import { Wingman } from '../src/sim/wingman';
import { useRegion } from './heights';
import { abroad, houses } from './landmarks';

const levels = Object.keys(LEVELS) as Level[];
beforeAll(() => useRegion('border'));
type Way = { /** No fighters come. */ calm?: boolean; each?: () => void; until?: () => boolean };
/** Stays high above the helicopters, where nothing here can reach you. */
const fly = (m: OpenDoor, seconds: number, o: Way = {}) => {
  const s = createFlight('air'); s.flown = true;
  for (let i = 0; i < seconds * 60 && m.phase === 'strike' && !o.until?.(); i++) { if (o.calm) m['waveAt'] = Infinity; const p = m.lead.pos; s.pos = v3(p.x, p.y + 9000, p.z); s.vel = v3(0, 0, -200); s.crashed = ''; m.step(s, STEP); o.each?.(); }
  return s;
};
const make = (site = 0, level: Level = 'pilot', seed = 1) => new OpenDoor(seed, undefined, level, { site });
const opened = (site = 0, level: Level = 'pilot') => { const m = make(site, level); fly(m, 900, { calm: true, until: () => m.door === 'open' }); return m; };
const full = (m: OpenDoor) => m.targets.filter(t => m.full.has(t.id) && !t.gone);
const burn = (m: OpenDoor) => full(m).forEach(t => m['lose'](t, 'a test'));

describe('the ground', () => {
  it('lies in open land, the depot and its radars in Russia, start and end in Ukraine', () => {
    const near = houses();
    for (const g of DOORS) {
      for (const p of [...g.radars, g.spare, g.depot]) { expect(near(p), g.name).toBeGreaterThan(1900); expect(abroad(p) % 2).toBe(1); }
      for (const p of [g.legs[0][0], g.exit]) { expect(abroad(p) % 2, g.name).toBe(0); expect(near(p)).toBeGreaterThan(640); }
    }
  }, 60000);
  it('hides them all the way, until one rises to shoot', () => {
    for (const [site, g] of DOORS.entries()) {
      const m = make(site); let from = 0;
      g.radars.forEach((radar, leg) => {
        const to = m['ends'][leg];
        for (const q of g.radars.slice(leg)) { let n = 0, seen = 0; for (let r = from; r <= to; r += 50) { n++; if (looksInto(q, m.on(r), SHERSHEN.height)) seen++; } expect(seen / n, `${g.name} ${leg}`).toBeLessThan(0.03); }
        expect(looksInto(radar, m.on(to), SHERSHEN.height)).toBe(false); expect(looksInto(radar, m.on(to), SHERSHEN.peek)).toBe(true);
        from = to;
      });
      expect(looksInto(g.spare, g.wait, SHERSHEN.height)).toBe(false); expect(looksInto(g.spare, g.wait, SHERSHEN.peek)).toBe(true);
    }
  });
  it('holds what each level promises', () => {
    for (const level of levels) for (let seed = 1; seed < 9; seed++) {
      const m = new OpenDoor(seed, undefined, level), r = OPEN_LEVELS[level], of = (what: string) => m.targets.filter(t => t.what === what).length;
      expect([of('bunker'), m.full.size, m.lorries.length, of('gun'), m.up.length, m.sites.length, m.hinds.length, m.hunters.fighters.length]).toEqual([r.bunkers, r.full, r.full + r.bait, r.guns, 2, 2, SHERSHEN.count, r.waves.reduce((a, b) => a + b)]);
      m.targets.forEach((t, i) => expect(t.id).toBe(i));
      // Nobody knows of the radar that comes later.
      expect([m.offers(m.spare.id), m.hunt.targets[m.spare.id], m.circles.length]).toEqual([false, null, 2]);
    }
  });
});

describe('the door', () => {
  it('is opened by the helicopters alone when no fighter comes, and they come home', () => {
    for (const site of [0, 1, 2]) {
      const m = make(site, 'cadet'); fly(m, 900, { calm: true, until: () => m.state === 'safe' });
      expect([m.phase, m.door === 'shut', m.byThem, m.living.length, m.hits], DOORS[site].name).toEqual(['strike', false, 2, 4, 0]);
      burn(m); fly(m, 1); expect(m.phase).toBe('home');
    }
  });
  it('closes again after a warning', () => {
    const m = opened(), at = m.openedAt!; let warned = 0;
    expect(m.up.length).toBe(0);
    fly(m, 200, { calm: true, each: () => { if (!warned && m.calls.some(c => /setting up/.test(c.text))) warned = m.time; }, until: () => m.door === 'closed' });
    expect(m.time - at).toBeCloseTo(OPEN_LEVELS.pilot.open, 0); expect(m.time - warned).toBeCloseTo(OPEN.warn, 0);
    expect([m.up.length, m.circles.length, m.offers(m.spare.id)]).toEqual([1, 1, true]);
  });
  it('stays open when you keep the helicopters there, at every place', () => {
    for (const site of [0, 1, 2]) {
      const m = opened(site); m.left = Infinity; m.shelter(); expect(m.asked).toBe(true);
      fly(m, 260, { calm: true, until: () => m.spare.gone });
      expect([m.spare.gone, m.byThem], DOORS[site].name).toEqual([true, 3]);
      fly(m, 1, { calm: true }); expect([m.door, m.up.length, m.state]).toEqual(['open', 0, 'back']);
      fly(m, 400, { calm: true, until: () => m.state === 'safe' }); expect([m.state, m.living.length]).toEqual(['safe', 4]);
    }
  });
  it('lets them go home when you say so, and does not keep them without missiles', () => {
    const m = opened(); m.shelter(); m.shelter(); expect([m.asked, m.state]).toEqual([false, 'back']);
    const e = opened(); e.hinds.forEach(h => { h.load = 0; }); e.shelter(); expect(e.asked).toBe(false);
  });
  it('is yours to open when they have no missiles left', () => {
    const m = make(); fly(m, 60, { calm: true }); m.hinds.forEach(h => { h.load = 0; });
    fly(m, 400, { calm: true, until: () => m.empty }); expect([m.empty, m.door]).toEqual([true, 'shut']);
    m.targets.slice(0, 2).forEach(t => m['lose'](t, 'a test')); fly(m, 5, { calm: true }); expect(m.door).toBe('open');
  });
  it('is worth waiting for: a radar that works has most bombs shot down', () => {
    const drop = (m: OpenDoor) => { const s = m.site; for (let i = 0; i < 100; i++) m.weapons.flying.push({ id: 5000 + i, age: 2, target: -1, spent: false, kind: 'gbu', trail: [], pos: v3(s.x, s.y + 900, s.z), vel: v3(0, -100, 0) }); m['intercept'](); m['intercept'](); return m.stopped; };
    expect(drop(make())).toBeGreaterThan(65); expect(drop(make())).toBeLessThan(95); expect(drop(opened())).toBe(0);
  });
});

describe('the helicopters', () => {
  it('mark one full bunker if three are left, and climb for it', () => {
    for (const [site, g] of DOORS.entries()) {
      const m = opened(site); let high = 0;
      fly(m, 60, { calm: true, until: () => m.marked >= 0, each: () => { for (const h of m.living) high = Math.max(high, h.pos.y - groundHeight(h.pos.x, h.pos.z)); } });
      expect(m.full.has(m.marked), g.name).toBe(true); expect(m.targets[m.marked].known).toBe(true); expect(high).toBeGreaterThan(g.see - 5);
    }
    const few = make(); few.hinds.slice(0, 2).forEach(h => { h.lost = true; });
    fly(few, 900, { calm: true, until: () => few.door === 'open' }); fly(few, 40, { calm: true }); expect([few.marked, few.state]).toEqual([-1, 'back']);
  });
  it('are needed: with fewer than two left it is lost', () => {
    const m = make(); fly(m, 5, { calm: true }); m.hinds.slice(0, 3).forEach(h => { h.lost = true; }); fly(m, 1, { calm: true });
    expect(m.phase).toBe('failed'); expect(m.failure).toMatch(/Only one/);
  });
  it('turn home when the depot burns early, and that is a win once they are back', () => {
    const m = make(); fly(m, 60, { calm: true }); burn(m); fly(m, 600, { calm: true }); expect([m.phase, m.door]).toEqual(['home', 'shut']);
  });
});

describe('the depot', () => {
  it('is lost when the shells leave', () => {
    const m = make(); fly(m, 1100, { calm: true }); expect(m.phase).toBe('failed'); expect(m.failure).toMatch(/three full bunkers/);
  });
});

describe('Two', () => {
  const withTwo = (m: OpenDoor) => { const w = new Wingman(new Radio(), true); m.wings = [w]; return w; };
  it('carries missiles for the fighters and bombs for the depot, and neither turns into the other', () => {
    const m = make(), w = withTwo(m); fly(m, 1, { calm: true });
    expect([Object.keys(m.hunt.carries)[0], w.missiles]).toEqual(['ir', OPEN.two.ir]);
    w.missiles = 1; fly(m, 900, { calm: true, until: () => m.marked >= 0 }); fly(m, 1, { calm: true });
    expect([Object.keys(m.hunt.carries)[0], w.missiles]).toEqual(['gbu', OPEN.two.gbu]); expect(m.hunt.targets.map((t, i) => t ? i : -1).filter(i => i >= 0)).toEqual([m.marked]);
    w.order = 'cover'; fly(m, 1, { calm: true }); expect([Object.keys(m.hunt.carries)[0], w.missiles]).toEqual(['ir', 1]);
  });
  it('bombs nothing while the door is shut', () => {
    const m = make(); withTwo(m); full(m).forEach(t => { t.known = true; }); fly(m, 2, { calm: true });
    expect(m.hunt.targets.some(Boolean)).toBe(false); expect(full(m).map(t => m['one'](t.id))).toEqual(full(m).map(() => null));
  });
});

describe('the words', () => {
  it('make sense at every moment', () => {
    for (const level of levels) for (const site of [0, 1, 2]) {
      const m = make(site, level), s = createFlight('runway'), said = (q = s) => expect([m.objective(q), m.alert(q), JSON.stringify(m.others(q)), JSON.stringify(m.fix(q)), JSON.stringify(m.course), JSON.stringify(m.calls)].join(' ')).not.toMatch(/undefined|NaN|null,|Infinity/);
      said(); for (let i = 0; i < 12; i++) { const q = fly(m, 60); said(q); if (i === 9) m.shelter(); }
    }
  }, 30000);
  it('begin by leading you to the helicopters', () => {
    const m = make(), s = createFlight('air'); s.flown = true; s.pos = v3(0, 900, 0); s.vel = v3(0, 0, -200); m.step(s, STEP);
    expect(m.selected).toBe(-1); expect(m.fix(s)).toMatchObject({ source: 'FLY TO', name: 'SHERSHEN' });
  });
});
