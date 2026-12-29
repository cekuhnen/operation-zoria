import { describe, expect, it } from 'vitest';
import { type Campaign, type Outcome, aftermath, ending, goodCampaign, newCampaign } from '../src/sim/campaign';
import { PilotLog } from '../src/sim/pilots';
import type { GlideHunt } from '../src/sim/glideHunt';
import { PRESETS } from '../src/sim/loadout';
import { createFlight } from '../src/sim/flight';
import { Sortie, briefing } from '../src/sim/sortie';
import { useRegion } from './heights';
import { STRIP, STRIP_STOCK, type Strip, stripState } from '../src/sim/strip';
import { type Orders, diary, goodOrders, stepFor, twoCannot } from '../src/sim/valley';

const start = (seed = 1, level: Campaign['level'] = 'pilot'): Campaign => ({ ...newCampaign(level, seed, 'border'), id: 'x' });
const outcome = (o: Partial<Outcome>): Outcome => ({ kind: 'glide', score: 70, goal: true, crashed: false, hits: 0, launchers: 0, depot: false, two: 'with', ...o });
const after = (c: Campaign, ...list: (Partial<Outcome> & { fly: string })[]): Campaign => list.reduce((d, o) => ({ ...d, outcomes: [...d.outcomes, outcome({ ...o, kind: stripState(d).threats.find(t => t.id === o.fly)!.kind })] }), c);
const rng = (seed: number) => () => { seed = seed * 1664525 + 1013904223 >>> 0; return seed / 2 ** 32; };
const has = (v: Strip, id: string) => v.threats.some(t => t.id === id);
type Policy = (v: Strip, rnd: () => number) => Orders;
/** First what can be flown from this list, then what Two could do beside it. */
const order = (v: Strip, first: string[], second: string[]): Orders => {
  const fly = first.find(id => has(v, id)) ?? v.threats[0].id;
  return { fly, two: second.find(id => id !== fly && has(v, id) && goodOrders(v, { fly, two: id })) ?? 'with' };
};
const POLICIES: Record<string, Policy> = {
  /** Meets the bombers when they would push the troops back, advances when it can, and uses quiet days for raids. */
  thoughtful: v => order(v, v.shaken && v.front < 5 ? ['glide', 'advance', 'depot', 'airfield', 'train', 'command'] : ['advance', 'train', 'depot', 'airfield', 'command', 'glide'], v.shaken ? ['glide', 'depot'] : []),
  alone: v => order(v, v.shaken && v.front < 5 ? ['glide', 'advance', 'depot', 'airfield', 'train', 'command'] : ['advance', 'train', 'depot', 'airfield', 'command', 'glide'], []),
  advance: v => order(v, ['advance', 'glide', 'depot', 'train', 'command'], []),
  prepare: v => order(v, v.shaken ? ['glide', 'depot', 'train'] : v.armour > 0 ? ['train', 'command', 'advance', 'depot', 'airfield', 'glide'] : ['train', 'advance', 'depot', 'airfield', 'command', 'glide'], v.shaken ? ['glide', 'depot'] : v.solo ? ['train'] : []),
  defend: v => order(v, ['glide', 'train', 'depot', 'command'], []),
  raids: v => order(v, ['airfield', 'depot', 'train', 'command', 'glide'], []),
  /** Cuts the bridge and brings every pilot home before anything else. */
  helper: v => order(v, ['rescue', 'bridge', 'advance', 'glide', 'train', 'depot'], []),
  /** Thoughtful, and takes both in on the days when the troops rest. */
  wide: v => order(v, v.shaken && v.front < 5 && !v.trust ? ['glide', 'advance', 'bridge', 'depot'] : v.rest ? ['rescue', 'bridge', 'train', 'depot', 'airfield', 'command', 'glide'] : ['advance', 'rescue', 'bridge', 'train', 'depot', 'airfield', 'command', 'glide'], v.shaken ? ['glide', 'depot'] : []),
  any: (v, rnd) => order(v, [v.threats[Math.floor(rnd() * v.threats.length)].id], []),
};
/** Chance to reach the goal, and to lose the jet, on each task. */
const SKILL: Record<string, [number, number]> = { good: [0.8, 0.08], fair: [0.6, 0.15], poor: [0.3, 0.3], perfect: [1, 0], none: [0, 0] };
function whole(seed: number, policy: Policy, skill: string, level: Campaign['level'] = 'pilot') {
  const rnd = rng(seed * 7 + 3), [win, crash] = SKILL[skill];
  let c = start(seed, level), v = stripState(c);
  while (!v.over) {
    const o = policy(v, rnd), plan = v.threats.find(t => t.id === o.fly)!.step.setup.edge!, ease = o.fly !== 'advance' ? 1 : (plan.last ? [1.2, 1.15, 0.83, 0.45] : [1.15, 1.1, 1, 0.72, 0.4])[plan.armour! + (plan.last ? 0 : 2)] * (v.deaf ? 1.2 : 1), goal = win > 0 && rnd() < (win === 1 ? 1 : Math.min(0.95, win * ease));
    expect(goodOrders(v, o)).toBe(true);
    expect(JSON.stringify(v)).not.toMatch(/undefined|NaN|null,"title/);
    c = after(c, { ...o, goal, crashed: rnd() < crash, wing: o.two === 'with' && rnd() < 0.15 || undefined, burnt: o.fly === 'airfield' ? goal ? 3 : 1 : o.fly === 'glide' ? goal ? 2 : 1 : undefined, mates: (o.fly === 'glide' || o.fly === 'airfield') && rnd() < 0.3 ? 1 : undefined, spent: { ir: 2, ag: 2 } });
    v = stripState(c);
  }
  return { c, v };
}
const share = (p: string, skill: string, n = 200) => Array.from({ length: n }, (_, i) => whole(i + 1, POLICIES[p], skill).v.over === 'won').filter(Boolean).length / n;

const kinds = (v: Strip) => v.threats.map(t => t.id), quietDays = (c: Campaign, n: number, two = 'with') => { for (let i = 0; i < n; i++) c = after(c, { fly: stripState(c).threats[0].id, goal: true, two }); return c; };
const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe('a day near the border', () => {
  it('always offers something to do, never more than the paper holds, and briefs all of it', () => {
    useRegion('border');
    for (let seed = 1; seed < 30; seed++) for (const p of ['any', 'raids', 'thoughtful']) {
      const { c } = whole(seed, POLICIES[p], 'fair');
      for (let n = 0; n < c.outcomes.length; n++) {
        const v = stripState({ ...c, outcomes: c.outcomes.slice(0, n) });
        expect(v.threats.length).toBeGreaterThan(0); expect(v.threats.length).toBeLessThanOrEqual(5); expect(new Set(kinds(v)).size).toBe(v.threats.length);
        for (const t of v.threats) { const step = stepFor(v, { fly: t.id, two: 'with' })!; expect(JSON.stringify([step, briefing({ kind: step.kind, level: c.level, setup: step.setup })])).not.toMatch(/undefined|NaN|\b1 (jets|bombers|vehicles)\b/); }
      }
    }
  });
  it('starts half free, and the glide bombs push back only on the second evening', () => {
    const c = start(), v = stripState(c); expect([v.front, v.day, v.over]).toEqual([3, 1, '']); expect(kinds(v)).toContain('glide'); expect(kinds(v)).toContain('advance'); expect(kinds(v)).not.toContain('airfield');
    const raid = kinds(v).find(k => k !== 'glide' && k !== 'advance')!, a = after(c, { fly: raid, goal: false }), b = stripState(a);
    expect([b.front, b.shaken]).toEqual([3, true]);
    const other = kinds(b).find(k => k !== 'glide' && k !== 'advance' && k !== 'depot')!;
    expect(stripState(after(a, { fly: other, goal: false })).front).toBe(2);
    expect(stripState(after(a, { fly: 'glide' })).front).toBe(3);
  });
  it('moves the front when the troops get through, lets them rest, and offers the last attack near the border', () => {
    const c = after(start(), { fly: 'advance' }), v = stripState(c); expect(v.front).toBe(4); expect(has(v, 'advance')).toBe(false);
    const d = after(c, { fly: 'glide' }, { fly: 'advance' }, { fly: 'glide' }), w = stripState(d), last = w.threats.find(t => t.id === 'advance')!;
    expect(w.front).toBe(5); expect(last.step.setup.edge).toMatchObject({ last: true, jets: 2 }); expect(twoCannot(w, 'advance')).toMatch(/last attack/);
    const won = after(d, { fly: 'advance' }); expect(stripState(won).over).toBe('won'); expect(ending(won).title).toBe('The strip is free'); expect(goodCampaign(won)).toBe(true);
    expect(stripState(after(d, { fly: 'advance', goal: false })).over).toBe('');
  });
  it('remembers depot, command post, trains, bombers and the jets of the others', () => {
    const find = (id: string) => { for (let s = 1; s < 60; s++) for (let n = 0; n < 5; n++) { const c = quietDays(start(s), n); if (!stripState(c).over && has(stripState(c), id)) return c; } throw Error(id); };
    const d = stripState(after(find('depot'), { fly: 'depot' })); expect(d.quiet).toBe(1); expect(has(d, 'glide')).toBe(false); expect(d.threats[0].step.setup.edge!.stock).toBe(0.5);
    const k = stripState(after(find('command'), { fly: 'command' })); expect(k.threats[0].step.setup.edge).toMatchObject({ deaf: true, calm: true });
    const t = find('train'); expect(stripState(after(t, { fly: 'train' })).armour).toBe(-1); expect(stripState(after(t, { fly: 'glide' })).armour).toBe(1);
    const f = find('airfield'), v = stripState(f), g = stripState(after(f, { fly: 'airfield', burnt: 3, mates: 2 })); expect([g.bombers - v.bombers >= -3, g.bombers < v.bombers, g.migs]).toEqual([true, true, 1]);
    expect(twoCannot(v, 'airfield')).toMatch(/too well defended/);
  });
  it('is lost without jets, or when the mud comes', () => {
    const c = after(start(), ...[1, 2, 3].map(() => ({ fly: 'glide', crashed: true }))); expect(stripState(c).over).toBe('lost'); expect(ending(c).title).toBe('No jet left to fly');
    let d = start(3); while (!stripState(d).over) d = after(d, { fly: has(stripState(d), 'glide') ? 'glide' : stripState(d).threats[0].id, goal: stripState(d).threats[0].id === 'glide' });
    expect(d.outcomes.length).toBe(STRIP.days); expect(ending(d).title).toBe('The mud came first'); expect(aftermath(c, d).join()).not.toMatch(/undefined|NaN/); expect(diary(d).length).toBe(10);
  });
  it('halves what gets over the river while the bridge is cut', () => {
    const day = STRIP.bridge[0], c = quietDays(start(2), day - 1), v = stripState(c); expect(has(v, 'bridge')).toBe(true); expect(kinds(v).at(-1)).toBe('bridge');
    const w = stripState(after(c, { fly: 'bridge' })); expect(w.cut).toBe(STRIP.cut); expect(has(w, 'bridge')).toBe(false); expect(w.threats[0].step.setup.edge!.stock).toBe(0.5);
    const g = w.threats.find(t => t.id === 'glide'); if (g) expect(g.step.setup.edge!.bombers).toBeLessThanOrEqual(STRIP.wave / 2);
    expect(stripState(after(c, { fly: 'bridge', goal: false })).cut).toBe(0);
  });
  it('asks for a pilot who is down for one day only, and remembers who was brought home', () => {
    const c = after(start(), { fly: 'glide', mates: 1 }), v = stripState(c); expect([v.down, v.vipers, has(v, 'rescue')]).toEqual(['vipers', STRIP.mates - 1, true]); expect(twoCannot(v, 'rescue')).toMatch(/needs you/);
    const home = stripState(after(c, { fly: 'rescue' })), left = stripState(after(c, { fly: 'advance' })); expect([home.vipers, home.down, home.shaken, home.front]).toEqual([STRIP.mates, '', v.shaken, v.front]); expect(home.news.join()).toMatch(/stand firm/); expect([left.vipers, has(left, 'rescue')]).toEqual([STRIP.mates - 1, false]); expect(left.news.join()).toMatch(/taken prisoner/);
    for (let s = 1; s < 20; s++) { let d = start(s), days = 0; for (; !stripState(d).over; days++) d = after(d, { fly: stripState(d).threats.at(-1)!.id }); expect(d.outcomes.length).toBeLessThanOrEqual(STRIP.days); }
  });
  it('counts the weapons in store', () => { const v = stripState(after(start(), { fly: 'glide', spent: { rdr: 3 } })); expect(v.stock.rdr).toBe(STRIP_STOCK.rdr! - 3 + 2); });
});

describe('the saved campaign', () => {
  it('is kept beside the others and read again', () => {
    const store = memory(), log = new PilotLog(store); log.create('A', 'pilot'); log.startCampaign('valley'); log.startCampaign('border');
    const c = log.campaign('border')!, v = stripState(c); expect(log.advance(c.id, 1, outcome({ kind: v.threats[0].kind, fly: v.threats[0].id }), 'border')).toBe(true);
    const again = new PilotLog(store); again.choose(log.current!.id); expect([again.problem, again.campaign('border')!.outcomes.length, !!again.campaign('valley')]).toEqual(['', 1, true]);
  });
  it('is refused when it could not have been flown', () => {
    const c = after(start(), { fly: 'glide' }), o = c.outcomes[0], bad = (x: Partial<Outcome>) => goodCampaign({ ...c, outcomes: [{ ...o, ...x }] });
    expect(goodCampaign(c)).toBe(true); expect([bad({ fly: 'airfield' }), bad({ kind: 'depot' }), bad({ burnt: -1 }), bad({ mates: 3 }), bad({ two: 'airfield' })]).toEqual([false, false, false, false, false]);
    expect(goodCampaign({ ...c, map: true })).toBe(false);
  });
  it('gives the mission what the day decided, and gets back what it needs', () => {
    useRegion('border');
    const c = after(start(), { fly: 'glide', mates: 2 }), v = stripState(c);
    for (const t of v.threats) {
      const step = stepFor(v, { fly: t.id, two: 'with' })!, run = new Sortie({ kind: step.kind, seed: step.seed, level: 'pilot', setup: step.setup, step: { campaign: 'x', number: 2, story: 'border', orders: { fly: t.id, two: 'with' } } }, { rails: [...PRESETS[t.kind]![0].rails], pod: false });
      const s = createFlight('runway'), o = run.outcome(s, run.report(s)); expect(goodCampaign({ ...c, outcomes: [...c.outcomes, o] })).toBe(true);
      if (t.kind === 'glide') expect((run.mission as GlideHunt).objective(s)).not.toMatch(/two F-16s/);
    }
  });
});

describe('whole campaigns', () => {
  it('reward planning, can be won and lost, and never by staying home', () => {
    const n = 200, plan = share('thoughtful', 'good', n);
    expect(plan).toBeGreaterThan(0.6); expect(plan).toBeLessThan(0.9); expect(share('thoughtful', 'fair', n)).toBeGreaterThan(0.2);
    for (const p of ['defend', 'raids', 'any']) expect(share(p, 'good', n), p).toBeLessThan(plan - 0.15);
    expect(share('wide', 'good', n)).toBeGreaterThan(0.6); expect(share('wide', 'good', n)).toBeLessThan(0.92);
    expect(share('thoughtful', 'perfect', n)).toBe(1); for (const p in POLICIES) expect(share(p, 'none', 60), p).toBe(0);
  });
});
