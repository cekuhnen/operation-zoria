import { describe, expect, it } from 'vitest';
import { type Campaign, type Outcome, aftermath, ending, goodCampaign, newCampaign } from '../src/sim/campaign';
import { createFlight } from '../src/sim/flight';
import { PRESETS } from '../src/sim/loadout';
import { NORTH, NORTH_STOCK, type North, northDelivery, northState } from '../src/sim/north';
import { PilotLog } from '../src/sim/pilots';
import { Sortie, briefing, placeOf } from '../src/sim/sortie';
import { usualSky } from '../src/sim/skies';
import { type Orders, diary, goodOrders, stepFor, twoCannot } from '../src/sim/valley';
import { useRegion } from './heights';

const start = (seed = 1, level: Campaign['level'] = 'pilot'): Campaign => ({ ...newCampaign(level, seed, 'north'), id: 'x' });
const outcome = (o: Partial<Outcome>): Outcome => ({ kind: 'geese', score: 70, goal: true, crashed: false, hits: 0, launchers: 0, depot: false, two: 'with', ...o });
const after = (c: Campaign, ...list: (Partial<Outcome> & { fly: string })[]): Campaign => list.reduce((d, o) => ({ ...d, outcomes: [...d.outcomes, outcome({ ...o, kind: northState(d).threats.find(t => t.id === o.fly)!.kind })] }), c);
const rng = (seed: number) => () => { seed = seed * 1664525 + 1013904223 >>> 0; return seed / 2 ** 32; };
const has = (v: North, id: string) => v.threats.some(t => t.id === id), kinds = (v: North) => v.threats.map(t => t.id);
type Policy = (v: North, rnd: () => number) => Orders;
/** First what can be flown from this list, then what Two could do beside it. */
const order = (v: North, first: string[], second: string[]): Orders => {
  const fly = first.find(id => has(v, id)) ?? v.threats[0].id;
  return { fly, two: second.find(id => id !== fly && has(v, id) && goodOrders(v, { fly, two: id })) ?? 'with' };
};
const POLICIES: Record<string, Policy> = {
  /** Clears the footholds when it can, meets bombers and ships when they come, and keeps Two for what is left. */
  thoughtful: v => order(v, v.station <= 45 ? ['geese', 'bear', 'ships', 'islands', 'column', 'fighters', 'transport'] : ['ships', 'geese', 'islands', 'column', 'bear', 'fighters', 'transport'], ['column', 'fighters', 'transport', 'bear', 'geese']),
  alone: v => order(v, v.station <= 45 ? ['geese', 'bear', 'ships', 'islands', 'column', 'fighters', 'transport'] : ['ships', 'geese', 'islands', 'column', 'bear', 'fighters', 'transport'], []),
  bombers: v => order(v, ['geese', 'bear', 'fighters', 'transport', 'ships', 'column', 'islands'], []),
  attack: v => order(v, ['islands', 'column', 'fighters', 'transport', 'geese'], []),
  /** Leaves both landing sites alone until the Swedish jets can come. */
  together: v => order(v, ['both', 'ships', 'geese', ...(v.day < NORTH.swedes ? [] : ['islands']), 'column', 'bear', 'road', 'fighters', 'transport', 'islands'], ['column', 'fighters', 'transport', 'bear', 'geese']),
  any: (v, rnd) => order(v, [v.threats[Math.floor(rnd() * v.threats.length)].id], []),
};
/** Chance to reach the goal, and to lose the jet, on each task. */
const SKILL: Record<string, [number, number]> = { good: [0.8, 0.08], fair: [0.6, 0.15], poor: [0.3, 0.3], perfect: [1, 0], none: [0, 0] };
/** How much easier or harder the state of the campaign makes a task, as measured with a simulated pilot. */
const ease = (id: string, e: { bombers?: number; jets?: number } = {}) => id === 'night' ? (e.jets === 0 ? 0.1 : e.jets === 1 ? 0.75 : 1) * (e.bombers! >= 3 ? 1 : 1.15) : id === 'geese' ? [0.15, 0.95, 1][e.jets!] * (e.bombers! < 5 ? 1.1 : 1) : id === 'islands' ? [0.7, 0.75, 1.1][e.jets!] : id === 'both' ? 0.92 : 1;
function whole(seed: number, policy: Policy, skill: string, level: Campaign['level'] = 'pilot') {
  const rnd = rng(seed * 7 + 3), [win, crash] = SKILL[skill];
  let c = start(seed, level), v = northState(c);
  while (!v.over) {
    const o = policy(v, rnd), plan = v.threats.find(t => t.id === o.fly)!.step.setup.edge, goal = win > 0 && rnd() < (win === 1 ? 1 : Math.min(0.95, win * ease(o.fly, plan)));
    expect(goodOrders(v, o)).toBe(true); expect(JSON.stringify(v)).not.toMatch(/undefined|NaN|null,"title/);
    const air = o.fly === 'geese' || o.fly === 'night' || o.fly === 'road';
    c = after(c, { ...o, goal, crashed: rnd() < crash, wing: o.two === 'with' && rnd() < 0.15 || undefined, hits: air && rnd() < 0.4 ? 1 : 0, burnt: o.fly === 'geese' ? goal ? 3 : 1 : air ? 1 : o.fly === 'bear' ? +goal : undefined, mates: (air || o.fly === 'islands') && rnd() < 0.2 ? 1 : undefined, spent: { ir: 2, rdr: 4 } });
    v = northState(c);
  }
  return { c, v };
}
const share = (p: string, skill: string, n = 200) => Array.from({ length: n }, (_, i) => whole(i + 1, POLICIES[p], skill).v.over === 'won').filter(Boolean).length / n;

describe('a day in the north', () => {
  it('always offers something to do, never more than the paper holds, and briefs all of it', () => {
    for (const level of ['cadet', 'veteran'] as const) for (let seed = 1; seed < 25; seed++) for (const p of Object.keys(POLICIES)) {
      const { c } = whole(seed, POLICIES[p], 'fair', level);
      for (let n = 0; n < c.outcomes.length; n++) {
        const v = northState({ ...c, outcomes: c.outcomes.slice(0, n) });
        expect(v.threats.length).toBeGreaterThan(0); expect(v.threats.length).toBeLessThanOrEqual(5); expect(new Set(kinds(v)).size).toBe(v.threats.length);
        for (const t of v.threats) { expect(t.left && t.name && t.title, t.id).toBeTruthy(); const step = stepFor(v, { fly: t.id, two: 'with' })!; const said = JSON.stringify([step, briefing({ kind: step.kind, level: c.level, setup: step.setup })]), odd = /.{0,60}(undefined|NaN|\bone (hits|missiles)\b|\b1 (jets|bombers|Tu-95s)\b|rogue).{0,20}/.exec(said); expect(odd?.[0] ?? '').not.toMatch(/undefined|NaN|\bone (hits|missiles)\b|\b1 (jets|bombers|Tu-95s)\b|rogue/); }
      }
    }
  });
  it('is fought over Nordic land only', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 30; seed++) { const { c } = whole(seed, POLICIES.any, 'good'); for (let n = 0; n < c.outcomes.length; n++) for (const t of northState({ ...c, outcomes: c.outcomes.slice(0, n) }).threats) seen.add(placeOf(t.step)); }
    expect([...seen].sort()).toEqual(['gotland', 'lapland', 'lofoten']);
  });
  it('begins with two landings in Lofoten, and lets the others rest a day after each attack', () => {
    const c = start(), v = northState(c); expect([v.islands, v.gotland, v.day, v.over]).toEqual([2, 0, 1, '']); expect(kinds(v)).toEqual(['islands']); expect(v.threats[0].step.setup.story).toContain('Swedish');
    const b = northState(after(c, { fly: 'islands' })); expect(b.islands).toBe(1); expect(has(b, 'islands')).toBe(false); expect(has(b, 'geese')).toBe(true);
    expect(northState(after(c, { fly: 'islands', goal: false })).islands).toBe(2);
  });
  it('makes unmet bombers, ships and fighters cost something, and met ones not', () => {
    const c = after(start(), { fly: 'islands' }), other = kinds(northState(c)).find(k => k !== 'geese');
    expect(northState(after(c, { fly: 'geese', burnt: 2 }))).toMatchObject({ station: 100, bombers: NORTH.bombers - 2 });
    expect(northState(after(c, { fly: 'geese', goal: false })).station).toBe(100 - NORTH.raid + NORTH.repair);
    if (other) expect(northState(after(c, { fly: other })).station).toBeLessThan(80);
    for (let s = 1; s < 9; s++) { let d = start(s); while (!has(northState(d), 'ships')) d = after(d, { fly: northState(d).threats[0].id }); expect(northState(after(d, { fly: 'ships' })).gotland).toBe(0); expect(northState(after(d, { fly: 'ships', goal: false })).gotland).toBe(northState(d).supplied ? 0 : 1); }
  });
  it('ends with the long night once nothing of theirs is left on the ground', () => {
    let c = start(3); while (!has(northState(c), 'night')) { const v = northState(c); c = after(c, { fly: ['ships', 'islands', 'geese', 'fighters'].find(id => has(v, id)) ?? v.threats[0].id, burnt: 0 }); expect(c.outcomes.length).toBeLessThan(NORTH.days); }
    const v = northState(c); expect(kinds(v)).toEqual(['night']); expect(v.day).toBeGreaterThanOrEqual(NORTH.night); expect(twoCannot(v, 'night')).toBeTruthy(); expect(usualSky({ ...v.threats[0].step, step: { campaign: 'x', number: v.day, story: 'north' } })).toBe('night');
    const won = after(c, { fly: 'night', dark: true }); expect(northState(won).over).toBe('won'); expect(ending(won).text).toContain('radar station'); expect(goodCampaign(won)).toBe(true); expect(aftermath(c, won).join()).not.toMatch(/undefined|NaN/); expect(diary(won).length).toBe(won.outcomes.length);
    const lost = northState(after(c, { fly: 'night', goal: false })); expect(lost.over === 'lost' || lost.station < v.station).toBe(true);
  });
  it('is lost without jets, without airfields, or when a second fleet comes', () => {
    const c = after(start(), { fly: 'islands', crashed: true }, { fly: 'geese', crashed: true }), d = after(c, { fly: northState(c).threats[0].id, crashed: true }); expect(ending(d).title).toBe('No jet left to fly');
    let e = start(4); while (!northState(e).over) e = after(e, { fly: northState(e).threats[0].id, goal: false }); expect(northState(e).over).toBe('lost'); expect(['No runway left', 'They are here to stay']).toContain(ending(e).title);
    let f = start(5); while (!northState(f).over) { const v = northState(f), id = ['geese', 'bear', 'ships', 'fighters', 'transport'].find(k => has(v, k)); f = after(f, { fly: id ?? v.threats[0].id, goal: !!id }); } expect(ending(f).title).toBe('They are here to stay'); expect(f.outcomes.length).toBe(NORTH.days);
  });
  it('lets you hit both landing sites at once, while the Swedish jets are there and nobody is on Gotland', () => {
    let c = start(6); while (!has(northState(c), 'both')) { const q = northState(c); expect(q.day).toBeLessThanOrEqual(NORTH.swedes); c = after(c, { fly: q.threats.find(t => t.id !== 'islands')?.id ?? 'islands', goal: q.threats.some(t => t.id !== 'islands') }); }
    const v = northState(c), won = northState(after(c, { fly: 'both' })), lost = northState(after(c, { fly: 'both', goal: false, mates: 1 }));
    expect(twoCannot(v, 'both')).toMatch(/Two alone/); expect([won.islands, won.korp]).toEqual([0, 2]); expect([lost.islands, lost.korp, lost.falk]).toEqual([2, 1, NORTH.falk]); expect(lost.news.join()).toContain('Swedish');
    let d = after(c, { fly: 'both', goal: false, mates: 1 }); while (!northState(d).over) { expect(has(northState(d), 'both')).toBe(false); d = after(d, { fly: northState(d).threats[0].id }); }
    expect(has(northState(after(c, { fly: 'islands' })), 'both')).toBe(false);
  });
  it('sends bombers over Lapland that you may leave to the Finns', () => {
    let c = start(2); while (!has(northState(c), 'road')) { const v = northState(c); expect(v.over).toBe(''); c = after(c, { fly: v.threats.find(t => t.id !== 'both')!.id, goal: true, burnt: 0 }); }
    const v = northState(c), other = kinds(v).find(k => !['road', 'geese', 'bear'].includes(k))!;
    expect(NORTH.road).toContain(v.day); expect(northState(after(c, { fly: other })).station).toBeGreaterThanOrEqual(v.station);
    const won = northState(after(c, { fly: 'road', burnt: 3 })); expect(won.bombers).toBe(v.bombers - 3); expect(northState(after(c, { fly: 'road', goal: false })).station).toBeLessThan(won.station);
  });
  it('counts weapons and the jets of the others', () => {
    const v = northState(after(start(), { fly: 'islands', spent: { gbu: 3 }, mates: 1 })); expect(v.stock.gbu).toBe(NORTH_STOCK.gbu! - 3 + northDelivery(1).gbu!); expect([v.falk, v.haukka]).toEqual([NORTH.falk - 1, NORTH.haukka]);
  });
});
describe('the saved campaign', () => {
  it('is kept beside the others, and refused when it could not have been flown', () => {
    const m = new Map<string, string>(), store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }, log = new PilotLog(store); log.create('A', 'pilot'); log.startCampaign('valley'); log.startCampaign('north');
    const n = log.campaign('north')!; expect(log.advance(n.id, 1, outcome({ kind: 'corridor', fly: 'islands' }), 'north')).toBe(true);
    const again = new PilotLog(store); again.choose(log.current!.id); expect([again.problem, again.campaign('north')!.outcomes.length, !!again.campaign('valley')]).toEqual(['', 1, true]);
    const c = after(start(), { fly: 'islands' }), bad = (x: Partial<Outcome>) => goodCampaign({ ...c, outcomes: [{ ...c.outcomes[0], ...x }] });
    expect([goodCampaign(c), bad({ fly: 'night' }), bad({ kind: 'bear' }), bad({ burnt: -1 }), bad({ mates: 3 }), bad({ two: 'night' })]).toEqual([true, false, false, false, false, false]);
  });
  it('gives each mission what the day decided, and gets back what it needs', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 40 && seen.size < 10; seed++) { const { c } = whole(seed, seed % 2 ? POLICIES.any : POLICIES.bombers, 'good');
      for (let n = 0; n < c.outcomes.length; n++) { const d = { ...c, outcomes: c.outcomes.slice(0, n) }, v = northState(d); for (const t of v.threats) {
        if (seen.has(t.id)) continue; seen.add(t.id); useRegion(placeOf(t.step));
        const step = stepFor(v, { fly: t.id, two: 'with' })!, run = new Sortie({ kind: step.kind, seed: step.seed, level: 'pilot', setup: step.setup, step: { campaign: 'x', number: step.number, story: 'north', orders: { fly: t.id, two: 'with' } } }, { rails: [...PRESETS[t.kind]![0].rails], pod: false }), s = createFlight('runway');
        expect(goodCampaign({ ...d, outcomes: [...d.outcomes, run.outcome(s, run.report(s))] }), t.id).toBe(true);
      } } }
    expect([...seen].sort()).toEqual(['bear', 'both', 'column', 'fighters', 'geese', 'islands', 'night', 'road', 'ships', 'transport']);
  }, 30000);
});
describe('whole campaigns', () => {
  it('reward planning, can be won and lost, and never by staying home', () => {
    const plan = share('thoughtful', 'good'), all = Object.keys(POLICIES).map(p => `${p} ${share(p, 'good')} ${share(p, 'fair')} ${share(p, 'perfect', 60)}`).join('; ');
    // Waiting for the Swedish jets is another way to win, not a better one.
    for (const skill of ['good', 'fair']) expect(Math.abs(share('together', skill) - share('thoughtful', skill)), all).toBeLessThan(0.15);
    expect(plan, all).toBeGreaterThan(0.6); expect(plan, all).toBeLessThan(0.9); expect(share('thoughtful', 'fair'), all).toBeGreaterThan(0.2); expect(share('thoughtful', 'perfect'), all).toBe(1);
    for (const p of ['bombers', 'any']) expect(share(p, 'good'), p + all).toBeLessThan(plan - 0.15); expect(share('attack', 'good'), all).toBeLessThan(plan - 0.05); for (const p in POLICIES) expect(share(p, 'none', 60), p).toBe(0);
  });
});
