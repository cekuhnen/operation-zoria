import { beforeAll, describe, expect, it } from 'vitest';
import { allies, gather, hueOf } from '../src/cockpit/contacts';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import type { Northwester } from '../src/sim/northwester';
import { planOf } from '../src/sim/plan';
import { Sortie, briefing } from '../src/sim/sortie';
import { forTouch } from '../src/input/wording';
import { hold } from './heavyPilot';
import { useRegion } from './heights';
import { reader } from './planReader';

const start = (wing = true) => { const run = new Sortie({ kind: 'northwester', seed: 1, level: 'pilot', wing }, loadout(4)), m = run.mission as Northwester; return { run, m }; };
const air = (x = -9000, z = 9000): Flight => { const s = createFlight('air'); s.pos = v3(x, 3000, z); s.flown = true; return s; };
const party = (run: Sortie, s: Flight, name: string) => planOf(run, s).parties.find(p => p.name === name)!;

describe('Northwester on the displays', () => {
  beforeAll(() => useRegion('lofoten'));
  it('shows every pair on the plan with its side and one short state', () => {
    const { run, m } = start(), s = air();
    expect(planOf(run, s).parties.slice(0, 5).map(p => p.name)).toEqual(['TWO', 'FALK', 'HAUKKA', 'KORP', 'AIRFIELD']);
    expect(party(run, s, 'KORP')).toMatchObject({ does: 'Coast: ready', brief: true, bad: false });
    m.falk.stage = 'attack'; m.haukka.stage = 'attack'; m.falk.state = 'trouble'; m.falk.left = 42;
    const p = planOf(run, s);
    expect(party(run, s, 'FALK')).toMatchObject({ does: 'Left: needs help, 0:42', trouble: true, bad: true });
    expect(party(run, s, 'HAUKKA')).toMatchObject({ does: 'Right: holding', bad: false });
    expect(p.limit).toEqual({ text: 'Falk can hold', seconds: 42 });
    expect(m.objective(s)).toContain('Falk on the left needs help within 0:42');
    m.summon(); expect(party(run, s, 'KORP').does).toBe('Coast: open, with you');
  });
  it('says so when a pair is lost, went home, or never came', () => {
    const { run, m } = start(), s = air(); m.falk.stage = 'attack';
    for (const j of m.falk.jets) j.lost = true;
    m.haukka.stage = 'home'; m.haukka.state = 'gone';
    expect([party(run, s, 'FALK').does, party(run, s, 'HAUKKA').does]).toEqual(['Left: open, shot down', 'Right: open, going home']);
  });
  it('draws a pair as one symbol until it is near, and amber only while it needs help', () => {
    const { m } = start(), g = m.falk, s = air(), of = () => m.others(s).filter(o => o.name?.startsWith('FALK')), near = (d: number) => g.jets.forEach((j, i) => { j.pos = v3(s.pos.x + d, s.pos.y, s.pos.z + i * 300); });
    near(11000); expect(of()).toHaveLength(1); near(9000); expect(of()).toHaveLength(2);
    expect(hueOf(of()[0])).toBe('#8ff0c4');
    g.stage = 'attack'; g.state = 'trouble'; near(20000);
    const list = gather({ tracks: [] }, of(), null, null), found = allies([], of(), [{ name: 'FALK', pos: null, side: 'friend' }]);
    expect(hueOf(list[0])).toBe('#ffb84d'); expect(found[0]).toMatchObject({ name: 'FALK', trouble: true });
    g.state = 'helped'; expect(of()[0].trouble).toBeUndefined();
  });
  it('steers to your own task, never to a pair in trouble', () => {
    const { m } = start(), s = air(); m.falk.stage = 'attack'; m.falk.state = 'trouble'; m.falk.left = 50;
    expect(m.fix(s)!.pos).not.toEqual(m.falk.jets[0].pos); expect(m.fix(s)!.name).not.toBe('MEET');
  });
  it('has the plan in order through a whole flight', () => {
    const r = reader(); hold('north', 33, 'pilot', { each: (mission, s) => r.read({ mission, wings: [], task: { kind: 'northwester', seed: 33, level: 'pilot' } }, s) });
    expect([...r.wrong]).toEqual([]); expect(r.steps.filter((q, i) => r.steps.indexOf(q) === i)).toEqual(['meet', 'job']);
  }, 60000);
});

describe('Northwester: orders and words', () => {
  beforeAll(() => useRegion('lofoten'));
  it('gives Korp its order from the menu too, also when you fly alone', () => {
    for (const wing of [true, false]) {
      const { run, m } = start(wing), s = air(), korp = () => run.orders(s).choices.find(c => c.order === 'korp')!;
      expect(korp()).toMatchObject({ text: 'Korp: come forward to me', can: true });
      run.give('korp'); expect(m.korp.forward).toBe(true); expect(korp().text).toBe('Korp: back to the coast');
      for (const j of m.korp.jets) j.lost = true;
      expect(korp().can).toBe(false); expect(m.summon()).not.toBe('');
      if (!wing) expect(run.orders(s).usual).toBe('korp');
    }
  });
  it('lets the ground crew work while Korp is on call', () => {
    const { m } = start(), s = createFlight('runway'); s.flown = true; m.weapons.rounds = 0;
    for (let i = 0; i < 20 * 60; i++) m.step(s, STEP);
    expect(m.onCall).toBe(true); expect(m.weapons.rounds).toBeGreaterThan(0);
  });
  it('warns you while missiles fly and nobody guards the coast', () => {
    const { m } = start(), s = air(); m.falk.stage = 'attack'; m.summon(); m['send']('cruise', v3(20000, 90, -20000), v3(-100, 0, 100), 0);
    expect(m.objective(s)).toContain('Nobody guards the coast'); m.summon(); expect(m.objective(s)).not.toContain('Nobody guards');
  });
  it('never lets a pair speak in the same moment as the ground', () => {
    const { m } = start(), s = air(), said: string[] = []; m.calls.length = 0;
    m['waiting'].push({ from: 'FALK', text: 'Left: a test', urgent: true }); m['defence'] = () => { m.calls.push({ text: 'Ground', urgent: true }); };
    m.step(s, STEP); expect(m.calls.map(c => c.text)).not.toContain('Left: a test');
    m['defence'] = () => {}; m.calls.length = 0; m.step(s, STEP); said.push(...m.calls.map(c => c.text)); expect(said).toContain('Left: a test');
  });
  it('names the numbers of each level, and the ways to do it on a touch screen', () => {
    for (const level of ['cadet', 'pilot', 'veteran'] as const) { const b = briefing({ kind: 'northwester', level }); expect(JSON.stringify(b)).not.toMatch(/undefined|NaN/); expect(b.title).toBe('Northwester'); }
    expect(forTouch('Shift+Q finds Falk')).toBe('A tap on the map finds Falk'); expect(forTouch('Hold J to send Korp back')).toBe('Hold TWO to send Korp back');
  });
  it('knows the ways out for the briefing map: left, middle and right as you look out', () => {
    const { m } = start(), k = m.sketch, turn = (p: { x: number; z: number }) => p.x * k.middle.z - p.z * k.middle.x;
    expect(Math.sign(turn(k.left))).toBe(-Math.sign(turn(k.right))); expect(k.waves).toHaveLength(2);
    // Seen from above with north up, right is clockwise.
    expect(k.middle.x * k.right.z - k.middle.z * k.right.x).toBeGreaterThan(0);
  });
});

describe('Northwester: the debrief', () => {
  beforeAll(() => useRegion('lofoten'));
  const over = (change: (m: Northwester) => void = () => {}) => {
    const { run, m } = start(), s = air(); m.falk.stage = 'attack'; m.haukka.stage = 'attack';
    for (const b of m.bears) b.gone = 'shot'; for (const b of m.fighters) b.gone = 'left';
    m.falk.state = 'clear'; m.haukka.state = 'clear'; change(m); m.phase = 'done'; return { run, m, r: run.report(s) };
  };
  it('gives everything for a perfect battle and never more than 100 points', () => {
    const { r } = over(); expect(r.lines.map(l => l.text)).toContain('All six friendly jets came through');
    expect(r.lines.reduce((n, l) => n + l.points, 0)).toBeLessThanOrEqual(100); expect(r.score).toBeLessThanOrEqual(100);
    expect(r.facts.some(f => /undefined|NaN/.test(f.join()))).toBe(false);
  });
  it('tells what became of each pair, and counts the jets that were lost', () => {
    const { r, run } = over(m => { m.asked = 2; m.helped = 1; m.falk.aided = true; m.haukka.state = 'gone'; m.haukka.jets[0].lost = true; m.summon(); }), of = (name: string) => r.facts.find(f => f[0] === name)?.[1];
    expect(of('Falk, left')).toBe('Cleared its side with your help'); expect(of('Haukka, right')).toBe('Left the fight, its fighters came for you. One jet lost');
    expect(of('Korp, coast')).toBe('Came forward once'); expect(of('Calls for help')).toBe('You answered 1 of 2');
    expect(r.lines.map(l => l.text)).toContain('5 of 6 friendly jets came through'); expect(run.outcome(air(), r).mates).toBe(1);
  });
  it('shows Korp as Gripens on the table and the others as F-35s', () => expect(start().run.paths.filter(p => p.who === 'friend').map(p => p.craft)).toEqual(['f35', 'f35', 'f35', 'f35', 'gripen', 'gripen']));
});
