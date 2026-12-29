import { beforeAll, describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { DEFENCE } from '../src/sim/groundFire';
import { GROUNDS, HORNETS, HORNET_LEVELS, Hornets, looksInto } from '../src/sim/hornets';
import { LEVELS, type Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';
import { abroad, houses } from './landmarks';

const levels = Object.keys(LEVELS) as Level[];
beforeAll(() => useRegion('border'));
type Way = { alone?: boolean; /** You are far away from them. */ far?: boolean; each?: () => void };
/** Stays high beside the helicopters, where nothing here can reach you. `alone`: no fighters come. */
const fly = (m: Hornets, seconds: number, o: Way = {}) => {
  const s = createFlight('air'); s.flown = true;
  for (let i = 0; i < seconds * 60 && m.phase === 'strike'; i++) { if (o.alone) m['waveAt'] = Infinity; const p = m.lead.pos; s.pos = o.far && m.state !== 'wait' ? v3(0, 3000, 0) : v3(p.x, p.y + 9000, p.z); s.vel = v3(0, 0, -200); s.crashed = ''; m.step(s, STEP); o.each?.(); }
  return s;
};
const agl = (p: { x: number; y: number; z: number }) => p.y - groundHeight(p.x, p.z);
const lose = (m: Hornets, what: string) => m.targets.forEach(t => { if (!t.gone && t.what === what) m['lose'](t, 'a test'); });

describe('the ground', () => {
  it('lies in open land, the sites in Russia, start and end in Ukraine', () => {
    const near = houses();
    for (const g of GROUNDS) {
      for (const p of g.sites) { expect(near(p)).toBeGreaterThan(2200); expect(abroad(p) % 2).toBe(1); }
      expect(near(g.gun.at)).toBeGreaterThan(900);
      for (const p of [g.legs[0][0], g.exit]) { expect(abroad(p) % 2).toBe(0); expect(near(p)).toBeGreaterThan(700); }
    }
  }, 60000);
  it('hides them all the way, until one rises to shoot', () => {
    for (const [place, g] of GROUNDS.entries()) {
      const m = new Hornets(1, undefined, 'pilot', { site: place });
      let from = 0;
      g.sites.forEach((site, leg) => {
        const to = m['ends'][leg], live = g.sites.slice(leg);
        for (const q of live) { let n = 0, seen = 0; for (let r = from; r <= to; r += 50) { n++; if (looksInto(q, m.on(r), HORNETS.height)) seen++; } expect(seen / n, `${place} ${leg}`).toBeLessThan(0.03); }
        expect(looksInto(site, m.on(to), HORNETS.height)).toBe(false); expect(looksInto(site, m.on(to), HORNETS.peek)).toBe(true);
        from = to;
      });
    }
  });
  it('holds what each level promises', () => {
    for (const level of levels) for (let seed = 1; seed < 9; seed++) {
      const m = new Hornets(seed, undefined, level), r = HORNET_LEVELS[level];
      expect([m.sites.length, m.up.length, m.hinds.length, m.hunters.fighters.length]).toEqual([r.sites, r.sites - (r.quiet ? 1 : 0), HORNETS.count, r.waves.reduce((a, b) => a + b)]);
      const gun = m.targets.find(t => t.what === 'gun'); expect(!!gun).toBe(r.gun);
      if (gun) { expect(m.offers(gun.id)).toBe(false); expect(m.hunt.targets[gun.id]).toBeNull(); }
      m.targets.forEach((t, i) => expect(t.id).toBe(i));
    }
  });
});

describe('the helicopters', () => {
  it('take out every radar alone and come home when no fighter comes', () => {
    for (const site of [0, 1, 2]) {
      const m = new Hornets(1, undefined, 'pilot', { site }), seen = new Set<string>(); let low = Infinity, high = 0;
      fly(m, 1300, { alone: true, each: () => { seen.add(m.state); if (m.state === 'go' && !m.down) for (const h of m.living) { low = Math.min(low, h.vel.x || h.vel.z ? agl(h.pos) : 99); high = Math.max(high, agl(h.pos)); } } });
      expect([m.phase, m.state, m.byThem, m.living.length, m.hits]).toEqual(['home', 'safe', 3, 4, 0]);
      expect([...seen]).toEqual(expect.arrayContaining(['go', 'fire', 'back'])); expect(low).toBeGreaterThan(1.9); expect(high).toBeLessThan(HORNETS.peek + 8);
    }
  });
  it('open the sky: each circle goes with its radar', () => {
    const m = new Hornets(2, undefined, 'pilot'), was = m.circles.length, at = m.up[0].pos;
    expect(m.inside(at)).toBe(true); expect(m.circles[0].reach).toBe(DEFENCE.range);
    m['lose'](m.up[0], 'a test'); expect(m.circles.length).toBe(was - 1);
  });
  it('stop for the hidden gun, and go round it, or on at once when it is gone', () => {
    const at = (kill: boolean) => { const m = new Hornets(1, undefined, 'pilot'); let stopped = 0, near = Infinity; const g = m.targets.find(t => t.what === 'gun')!; fly(m, 1300, { alone: true, each: () => { if (m.gunWas === 'found' && !stopped) { stopped = m.time; if (kill) lose(m, 'gun'); } if (m.gunWas === 'round' && !g.gone) near = Math.min(near, ...m.living.map(h => Math.hypot(h.pos.x - g.pos.x, h.pos.z - g.pos.z))); } }); return { m, stopped, near }; };
    const round = at(false), gone = at(true);
    expect(round.stopped).toBeGreaterThan(0); expect(round.m.gunWas).toBe('round'); expect(gone.m.gunWas).toBe('gone');
    expect(gone.m.time).toBeLessThan(round.m.time - 30); expect(round.near).toBeGreaterThan(1200);
  });
  it('land and wait when told, and go on when told again', () => {
    const m = new Hornets(1); fly(m, 60, { alone: true }); expect(m.state).toBe('go');
    m.shelter(); fly(m, 25, { alone: true }); expect(m.hidden).toBe(true); const road = m.road; fly(m, 10, { alone: true }); expect(m.road).toBeCloseTo(road, 0);
    m.shelter(); fly(m, 20, { alone: true }); expect(m.hidden).toBe(false); expect(m.road).toBeGreaterThan(road + 300);
  });
  it('leave the radars to you once they have no missiles', () => {
    const m = new Hornets(1); fly(m, 60, { alone: true }); m.hinds.forEach(h => { h.load = 0; }); m['road'] = m['ends'][0] - 40;
    fly(m, 60, { alone: true }); expect(m['empty']).toBe(true); expect(m.left).toBeLessThanOrEqual(HORNETS.yours * 3);
    lose(m, 'radar'); fly(m, 400, { alone: true }); expect(m.phase).toBe('home');
  });
  it('give you time for each radar when they run out early', () => {
    const m = new Hornets(1); fly(m, 60, { alone: true }); m.hinds.forEach(h => { h.load = 0; }); m['road'] = m['ends'][0] - 40; fly(m, 30, { alone: true });
    expect(m.left).toBeGreaterThan(HORNETS.yours * 2); m['lose'](m.sites[0], 'a test'); fly(m, 20, { alone: true }); expect(m.state).toBe('fire'); expect(m.objective(createFlight('air'))).toMatch(/yours/);
  });
});

describe('the fighters', () => {
  it('are announced well before they shoot, and come again after each pass', () => {
    for (const level of levels) for (let seed = 1; seed < 5; seed++) {
      const m = new Hornets(seed, undefined, level), out: boolean[] = []; fly(m, 420, { far: true, each: () => { const b = m.hunters.up[0]; if (b && m.firstShot !== null && m.firstShot !== undefined) out.push(Math.hypot(b.pos.x - m.lead.pos.x, b.pos.z - m.lead.pos.z) > 5000); } });
      if (m.firstShot) expect(m.firstShot - m.told[0]).toBeGreaterThan(40);
      // Never circling slowly beside them.
      if (out.length > 60 * 90) expect(out.filter(Boolean).length / out.length).toBeGreaterThan(0.25);
    }
  }, 30000);
  it('go home when their fuel or their missiles are gone', () => {
    const m = new Hornets(3, undefined, 'cadet'); let turned = false;
    fly(m, 900, { each: () => { m.hinds.forEach(h => { h.frame.faults.length = 0; }); m['roll'] = () => 0.01; turned ||= m.hunters.up.some(b => b.plan === 'leave'); } });
    expect(turned).toBe(true);
  }, 30000);
  it('win if you stay home', () => {
    let won = 0;
    for (const level of levels) for (let seed = 1; seed < 7; seed++) { const m = new Hornets(seed, undefined, level), s = createFlight('air'); s.flown = true; for (let i = 0; i < 60 * 1800 && m.phase === 'strike'; i++) { s.pos = v3(0, 900, 0); s.vel = v3(0, 0, -200); m.step(s, STEP); } if (m.phase === 'home') won++; else expect(m.failure).toBeTruthy(); }
    expect(won).toBeLessThan(5);
  }, 60000);
});

describe('the words', () => {
  it('explain it with every load and at every level', () => {
    for (const level of levels) for (const setup of [undefined, { title: 'x', story: 'y', notes: [], start: 0, edge: { calm: true } }]) {
      expect(JSON.stringify(briefing({ kind: 'hornets', level, setup }))).not.toMatch(/undefined|NaN/);
      for (const p of PRESETS.hornets!) {
        const load = { rails: [...p.rails], pod: false }, run = new Sortie({ kind: 'hornets', seed: 3, level }, load), m = run.mission as Hornets, s = createFlight('runway');
        expect(timeLeft({ kind: 'hornets', seed: 3, level }, load)).not.toMatch(/undefined|NaN/);
        const said = () => expect([m.objective(s), m.alert(s), JSON.stringify(m.others(s)), JSON.stringify(run.report(s))].join(' ')).not.toMatch(/undefined|NaN/);
        said(); for (let i = 0; i < 6; i++) { fly(m, 60); said(); if (i === 2) m.shelter(); }
      }
    }
  }, 60000);
  it('begin with nobody chosen, and lead you to them', () => {
    const m = new Hornets(1), s = createFlight('air'); s.flown = true; s.pos = v3(0, 900, 0); s.vel = v3(0, 0, -200); m.step(s, STEP);
    expect(m.selected).toBe(-1); expect(m.fix(s)).toMatchObject({ source: 'FLY TO', name: 'SHERSHEN' });
    for (const o of m.others(s).filter(o => /SHERSHEN/.test(o.name ?? ''))) expect(o.side).toBe('friend');
  });
});
