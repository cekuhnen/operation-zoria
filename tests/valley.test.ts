import { describe, expect, it } from 'vitest';
import { type Campaign, type Outcome, ending, goodCampaign, newCampaign } from '../src/sim/campaign';
import { createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import type { Raid } from '../src/sim/raid';
import { Sortie } from '../src/sim/sortie';
import { SITES, type Strike } from '../src/sim/strike';
import { DELIVERIES, FIRST_STOCK, type Orders, VALLEY, type Valley, afterLoading, diary, enemyPlan, goodOrders, stepFor, twoCannot, valleyState, raidSize, withinStock } from '../src/sim/valley';
import { LowRaid } from '../src/sim/lowRaid';
import { PilotLog } from '../src/sim/pilots';
import { load } from './arms';
import { useRegion } from './heights';

const start = (seed: number): Campaign => ({ ...newCampaign('pilot'), seed });
/** A simple pilot: `skill` is the chance to reach a goal. */
function fly(c: Campaign, orders: Orders, skill: number, rnd: () => number): Campaign {
  const v = valleyState(c), real = v.threats.find(x => x.id === orders.fly)!, low = real.kind === 'low', t = { ...real, kind: low ? 'raid' as const : real.kind, step: low ? { ...real.step, setup: { ...real.step.setup, drones: [real.step.setup.drones![0] + real.step.setup.jets! + real.step.setup.cruise!, real.step.setup.drones![1]] } } : real.step }, bare = t.kind === 'strike' && !(['ag', 'gbu', 'arm', 'sdb'] as const).some(w => v.stock[w]! > 2) || t.kind !== 'strike' && v.stock.ir! + v.stock.rdr! < 4, goal = rnd() < skill * (bare ? 0.7 : 1) * (t.kind === 'raid' ? Math.min(1, 1.35 - (t.step.setup.drones![0] + t.step.setup.drones![1]) * 0.07) : t.kind === 'duel' ? 0.9 : 1) * (low ? 0.95 : 1), n = t.kind === 'raid' ? t.step.setup.drones![0] + t.step.setup.drones![1] : 0;
  const crashed = rnd() < (1 - skill) * 0.35 * (t.kind === 'raid' ? 0.4 : 1);
  const o: Outcome = { kind: real.kind, score: 70, goal, crashed, hits: n ? goal ? rnd() < skill ? 0 : 1 : 2 : 0, loose: n && !goal ? Math.max(0, Math.floor(n * 0.5) - 1) : 0, launchers: t.kind === 'strike' ? goal ? 3 : 3 - Math.max(1, t.step.setup.launchers! - Math.floor(rnd() * 3)) : 0, depot: t.kind === 'strike' && goal && rnd() < 0.4, wing: v.two && orders.two === 'with' && t.kind !== 'raid' && rnd() < 0.2, fly: orders.fly, two: orders.two, risk: true, bombs: true, swap: true, search: true, spent: t.kind === 'raid' ? { ir: Math.min(v.stock.ir!, n, 5) } : t.kind === 'duel' ? { ir: Math.min(2, v.stock.ir!), rdr: Math.min(2, v.stock.rdr!) } : v.stock.ag! > 2 ? { ag: 3 } : { gbu: Math.min(3, v.stock.gbu!), arm: Math.min(1, v.stock.arm!) } };
  return { ...c, outcomes: [...c.outcomes, o] };
}
/** Everything that comes tonight, cruise missiles too. */
const size = (v: Valley) => { const s = v.threats[0].step.setup; return s.drones![0] + s.drones![1] + (s.jets ?? 0) + (s.cruise ?? 0); };
type Policy = (v: Valley, rnd: () => number) => Orders;
const site = (v: Valley) => v.threats.filter(t => t.kind === 'strike').sort((a, b) => b.step.setup.launchers! - a.step.setup.launchers!)[0]?.id;
const free = (v: Valley, fly: string, id?: string) => id && goodOrders(v, { fly, two: id }) ? id : 'with';
const POLICIES: Record<string, Policy> = {
  'only raids, together': () => ({ fly: 'raid', two: 'with' }),
  'only raids, Two at sites': v => ({ fly: 'raid', two: free(v, 'raid', site(v)) }),
  'only sites, together': v => ({ fly: site(v) ?? 'raid', two: 'with' }),
  'only sites, Two at raids': v => { const fly = site(v) ?? 'raid'; return { fly, two: free(v, fly, 'raid') }; },
  'thinks': v => {
    const n = size(v), urgent = v.station <= n * VALLEY.hit.pilot + 15;
    if (v.fighters) return !urgent && n <= 6 ? { fly: 'fighters', two: 'with' } : { fly: 'raid', two: free(v, 'raid', 'fighters') };
    const fly = v.solo || !urgent && n <= 5 ? site(v) ?? 'raid' : 'raid';
    return { fly, two: free(v, fly, fly === 'raid' ? site(v) : 'raid') };
  },
  'sends Two at fighters': v => { const fly = site(v) ?? 'raid', two = v.fighters ? 'fighters' : 'raid', me = v.fighters ? 'raid' : fly; return { fly: me, two: free(v, me, two) }; },
  'forgets fighters': v => { const n = size(v), fly = v.station < 45 || n > 6 && !v.solo ? 'raid' : site(v) ?? 'raid'; return { fly, two: free(v, fly, fly === 'raid' ? site(v) : 'raid') }; },
  'at random': (v, r) => { const fly = v.threats[Math.floor(r() * v.threats.length)].id, o = ['with', ...v.threats.map(t => t.id)][Math.floor(r() * (v.threats.length + 1))]; return { fly, two: free(v, fly, o) }; },
};
function season(policy: Policy, skill: number, seeds = 400, level: Campaign['level'] = 'pilot') {
  let won = 0, station = 0, jets = 0;
  for (let seed = 0; seed < seeds; seed++) {
    let k = seed * 7 + 1; const rnd = () => { k = (k * 48271) % 2147483647; return k / 2147483647; }; for (let i = 0; i < 5; i++) rnd();
    let c: Campaign = { ...start(seed), level }, v = valleyState(c);
    while (!v.over) { c = fly(c, policy(v, rnd), skill, rnd); expect(goodCampaign(c)).toBe(true); v = valleyState(c); }
    if (v.over === 'won') { won++; station += v.station; } jets += v.jets;
  }
  return { won: Math.round(won / seeds * 100), station: Math.round(station / Math.max(won, 1)), jets: jets / seeds };
}

const outcome = (o: Partial<Outcome> & { fly: string }): Outcome => ({ kind: o.fly === 'raid' ? 'raid' : o.fly === 'fighters' ? 'duel' : 'strike', score: 80, goal: true, crashed: false, hits: 0, launchers: o.fly.startsWith('site') ? 3 : 0, depot: false, two: 'with', loose: 0, spent: {}, ...o });
/** On some nights the raid is a low one. */
const after = (c: Campaign, ...list: (Partial<Outcome> & { fly: string })[]): Campaign => list.reduce((d, o) => { const kind = valleyState(d).threats.find(t => t.id === o.fly)?.kind; return { ...d, outcomes: [...d.outcomes, outcome({ ...(kind ? { kind } : {}), ...o })] }; }, c);
/** A seed whose fighters arrive on day 2, so rules about them can be tested early. */
const early = Array.from({ length: 50 }, (_, i) => i).find(s => enemyPlan(s).fighters[0] === 2)!, late = Array.from({ length: 50 }, (_, i) => i).find(s => enemyPlan(s).fighters[0] === 3)!;

describe('situation map', () => {
  it('begins with two threats and always shows at least one', () => {
    expect(valleyState(start(late)).threats.map(t => t.id)).toEqual(['raid', 'siteA']);
    expect(valleyState(after(start(early), { fly: 'raid' })).threats.map(t => t.id)).toEqual(['raid', 'siteA', 'siteB', 'fighters']);
    expect(valleyState(after(start(late), { fly: 'siteA' })).threats.map(t => t.id)).toEqual(['raid', 'siteB']);
  });
  it('never uses the same field for two launch sites', () => {
    for (let s = 0; s < 200; s++) for (const ridges of [false, true]) expect(new Set(enemyPlan(s, ridges).sites.map(x => x.place)).size).toBe(4);
  });
  it('puts two of the four sites behind ridges, never the first, and leaves campaigns begun earlier as they were', () => {
    const used = new Set<number>();
    for (let s = 0; s < 200; s++) {
      const plan = enemyPlan(s, true), old = enemyPlan(s), behind = plan.sites.filter(x => SITES[x.place].lane);
      expect([behind.length, !!SITES[plan.sites[0].place].lane]).toEqual([2, false]);
      behind.forEach(x => used.add(x.place));
      expect(old.sites.every(x => x.place < 5)).toBe(true);
      expect([plan.fighters, plan.low, plan.sites.map(x => x.day)]).toEqual([old.fighters, old.low, old.sites.map(x => x.day)]);
    }
    expect([...used].sort()).toEqual([5, 6, 7]);
    const c = newCampaign('pilot'), { ridges, ...before } = start(late);
    expect([c.ridges, ridges, goodCampaign(c), goodCampaign(before), goodCampaign({ ...c, ridges: 1 as unknown as true })]).toEqual([true, true, true, true, false]);
    expect(valleyState(before).threats.find(t => t.kind === 'strike')!.place).toBe(enemyPlan(late).sites[0].place);
  });
  it('briefs a ridge site with its hidden valley, and leaves time to get there', () => {
    useRegion('carpathians');
    let least = Infinity, met = 0;
    for (let s = 0; s < 40; s++) for (const level of ['cadet', 'pilot', 'veteran'] as const) {
      let c: Campaign = { ...start(s), level };
      for (let v = valleyState(c); !v.over && c.outcomes.length < 6; v = valleyState(c)) {
        for (const t of v.threats.filter(x => x.kind === 'strike')) {
          const m = new Sortie({ kind: 'strike', seed: t.step.seed, level, setup: t.step.setup }, load('strike', 'Plain bombs')).mission as Strike, ridge = !!SITES[t.place!].lane;
          expect([!!m.lane, t.text.includes('behind a ridge')]).toEqual([ridge, ridge]);
          if (!m.lane) continue;
          met++;
          const way = m.lane.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - m.lane![i].x, p.z - m.lane![i].z), 0);
          least = Math.min(least, m.left - way / 240 - 40);
        }
        c = after(c, { fly: 'raid' });
      }
    }
    console.log('ridge strikes', met, 'least seconds left on arrival', Math.round(least));
    expect(met).toBeGreaterThan(100); expect(least).toBeGreaterThan(120);
  });
  it('does what the list says when nobody goes', () => {
    for (let s = 0; s < 60; s++) for (const level of ['cadet', 'pilot', 'veteran'] as const) {
      const c = { ...start(s), level }, v = valleyState(c), said = Number(/([0-9]+)% damage/.exec(v.threats[0].left)![1]);
      const next = valleyState(after(c, { fly: 'siteA' }));
      expect(next.station).toBe(100 - said + VALLEY.repair);
      expect(next.sites.map(x => x.name)).toEqual(['B']);
    }
  });
  it('lets Two stop part of a raid, or damage a launch site, as promised', () => {
    const alone = valleyState(after(start(late), { fly: 'siteA' })), helped = valleyState(after(start(late), { fly: 'siteA', two: 'raid' }));
    expect(helped.station).toBeGreaterThan(alone.station);
    expect(helped.two).toBe(true);
    for (let s = 0; s < 60; s++) expect([1, 2]).toContain(valleyState(after(start(s), { fly: 'raid', two: 'siteA' })).sites[0].launchers);
  });
  it('keeps Two beside you the day after going alone, or in repair', () => {
    const c = after(start(late), { fly: 'siteA', two: 'raid' }), v = valleyState(c);
    expect(twoCannot(v, 'raid')).toMatch(/yesterday/);
    expect(goodCampaign(after(c, { fly: 'siteB', two: 'raid' }))).toBe(false);
    expect(twoCannot(valleyState(after(c, { fly: 'siteB' })), 'raid')).not.toMatch(/yesterday/);
    const hurt = valleyState(after(start(late), { fly: 'siteA', wing: true }));
    expect([hurt.two, twoCannot(hurt, 'raid')]).toEqual([false, expect.stringMatching(/repaired/)]);
    expect(stepFor(hurt, { fly: 'raid', two: 'with' })!.setup.wing).toBe(false);
    // A jet that was shot down takes twice as long to replace.
    const day1 = after(start(late), { fly: 'siteA', wing: true, lost: true }), lost = valleyState(day1), day2 = after(day1, { fly: 'raid' }), next = valleyState(day2);
    expect([lost.two, lost.waiting, twoCannot(lost, 'raid')]).toEqual([false, true, expect.stringMatching(/new jet/)]);
    expect([next.two, next.waiting, goodCampaign(day2)]).toEqual([false, true, true]);
    expect([valleyState(after(day2, { fly: 'raid' })).two, valleyState(after(day2, { fly: 'raid' })).waiting]).toEqual([true, false]);
  });
  it('can cost Two the jet on any task alone, and then two days, as often as intended', () => {
    const tasks = [['raid', 'raid', /Debris from a drone brought Two down/], ['siteA', 'site', /air defence at the launch site shot Two down/], ['fighters', 'fighters', /fighters shot Two down/]] as const;
    for (const [two, kind, words] of tasks) {
      let n = 0, hit = 0, lost = 0;
      for (let s = 0; s < 3000; s++) {
        let c = start(s); const fly = two === 'raid' ? 'siteA' : 'raid';
        if (two === 'fighters') { c = after(c, { fly: 'raid' }); if (!valleyState(c).fighters) continue; }
        const a = after(c, { fly, two, risk: true }), v = valleyState(a);
        n++; if (!v.two) hit++;
        if (!v.waiting) { expect(v.news.join()).not.toMatch(words); continue; }
        lost++;
        expect([v.news.join(), v.two, twoCannot(v, 'raid'), stepFor(v, { fly: 'raid', two: 'with' })!.setup.wing]).toEqual([expect.stringMatching(words), false, 'Two is waiting for a new jet', false]);
        if (lost > 20) continue;
        const b = after(a, { fly: 'raid', risk: true }), w = valleyState(b), d = valleyState(after(b, { fly: 'raid', risk: true }));
        expect([goodCampaign(b), w.two, w.waiting, d.two, d.waiting]).toEqual([true, false, true, true, false]);
        expect(diary(a).at(-1)!.text).toMatch(/Two: .*, shot down$/);
      }
      expect(Math.abs(hit / n - VALLEY.two.hit[kind]), `${two} hit`).toBeLessThan(0.04);
      expect(Math.abs(lost / n - VALLEY.two.hit[kind] * VALLEY.two.lost), `${two} lost`).toBeLessThan(0.04);
      expect(lost).toBeGreaterThan(50);
    }
  });
  it('leaves days saved before that risk as they were', () => {
    for (let s = 0; s < 300; s++) for (const two of ['raid', 'siteA']) {
      const v = valleyState(after(start(s), { fly: two === 'raid' ? 'siteA' : 'raid', two }));
      expect(v.waiting).toBe(false);
      if (two === 'raid') expect(v.two).toBe(true);
    }
    expect(goodCampaign(after(start(late), { fly: 'raid', risk: false as never }))).toBe(false);
  });
  it('makes enemy fighters matter: no delivery, slower crew, harder raids, Two tied to you', () => {
    const c = after(start(early), { fly: 'siteA' }), v = valleyState(c), ignored = valleyState(after(c, { fly: 'siteB' })), beaten = valleyState(after(c, { fly: 'fighters' }));
    expect([v.fighters, v.start < 0, twoCannot(v, 'raid') !== '', twoCannot(v, 'fighters')]).toEqual([true, true, true, '']);
    expect(ignored.stock).toEqual(v.stock);
    expect(beaten.stock.ir! + beaten.stock.rdr! + beaten.stock.ag! + beaten.stock.gbu! + beaten.stock.arm!).toBeGreaterThan(v.stock.ir! + v.stock.rdr! + v.stock.ag! + v.stock.gbu! + v.stock.arm!);
    expect(beaten.fighters).toBe(false);
  });
  it('lets fighters bomb the power station from their second evening, as the map says, until they are driven off', () => {
    let quiet = 0;
    for (let s = 0; s < 60; s++) for (const level of ['cadet', 'pilot', 'veteran'] as const) {
      const raid = { fly: 'raid', bombs: true } as const, threat = (c: Campaign) => valleyState(c).threats.find(t => t.id === 'fighters')!, HIT = VALLEY.hit[level];
      let c: Campaign = { ...start(s), level };
      while (!valleyState(c).fighters) c = after(c, raid);
      expect([threat(c).left, threat(c).text]).toEqual([expect.stringMatching(/^Bombs from tomorrow evening/), expect.stringMatching(/tomorrow evening/)]);
      // The first evening they only watch.
      const first = after(c, raid);
      expect([valleyState(first).station, valleyState(first).news.join()]).toEqual([100, expect.not.stringMatching(/bombed/)]);
      expect(threat(first).left).toContain(`Bombs tonight, ${HIT}% damage`);
      const second = after(first, raid);
      expect([valleyState(second).station, valleyState(second).news.join()]).toEqual([100 - HIT + VALLEY.repair, expect.stringContaining(`The fighters bombed the power station: ${100 - HIT}%.`)]);
      // Driven off in time: no bombs, and tonight's raid flies without escort.
      const fight = { fly: 'fighters', bombs: true } as const, won = valleyState(after(first, fight)), lost = valleyState(after(first, { ...fight, goal: false }));
      expect([won.fighters, lost.fighters, won.news.join(), lost.news.join()]).toEqual([valleyState(after(first, fight)).day === enemyPlan(s).fighters[1], true, expect.not.stringMatching(/bombed/), expect.stringMatching(/bombed/)]);
      expect(won.station - lost.station).toBeGreaterThanOrEqual(HIT);
      if (!won.fighters) quiet++;
      expect(goodCampaign(second)).toBe(true);
    }
    expect(quiet).toBeGreaterThan(50);
    expect(goodCampaign(after(start(late), { fly: 'raid', bombs: false as never }))).toBe(false);
  });
  it('leaves days saved before the bombs as they were, and starts with the next flight', () => {
    let c = after(start(early), { fly: 'raid' }, { fly: 'raid' }, { fly: 'raid' });
    expect([valleyState(c).station, valleyState(c).fighters]).toEqual([100, true]);
    expect(valleyState(c).threats.find(t => t.id === 'fighters')!.left).toMatch(/^Bombs tonight/);
    c = after(c, { fly: 'raid', bombs: true });
    expect([valleyState(c).station, goodCampaign(c)]).toEqual([100 - VALLEY.hit.pilot + VALLEY.repair, true]);
  });
  it('gives you Two\'s jet after a crash, and Two waits two days for a new one', () => {
    const crash = { fly: 'raid', crashed: true, swap: true } as const, a = after(start(late), crash), v = valleyState(a), b = after(a, { fly: 'raid' }), w = valleyState(b), d = valleyState(after(b, { fly: 'raid' }));
    expect([v.jets, v.two, v.waiting, v.shot, twoCannot(v, 'raid'), stepFor(v, { fly: 'raid', two: 'with' })!.setup.wing]).toEqual([2, false, true, false, 'Two is waiting for a new jet', false]);
    expect([v.news.join(), diary(a)[0].text]).toEqual([expect.stringContaining('You take over Two\'s jet. A new one for Two takes two days.'), 'done, jet lost']);
    expect([w.two, w.waiting, d.two, d.waiting, goodCampaign(b)]).toEqual([false, true, true, false, true]);
    // A second crash while Two waits: you get the jet that was coming, and it is your last.
    const again = after(a, crash), x = valleyState(again), y = valleyState(after(again, { fly: 'raid' }));
    expect([x.jets, x.waiting, x.over, x.news.join(), y.two]).toEqual([1, true, '', expect.stringContaining('on its way to Two'), false]);
    expect(valleyState(after(again, { fly: 'raid' }, { fly: 'raid' })).two).toBe(true);
    for (const t of x.threats) expect(t.step.setup.notes.join()).toContain('This is your last jet');
    expect(v.threats[0].step.setup.notes.join()).not.toContain('last jet');
    expect([valleyState(after(again, crash)).over, valleyState(after(again, crash)).news.join()]).toEqual(['lost', expect.not.stringMatching(/You take/)]);
    // Both jets lost on one day is told once, and still takes two days.
    const both = after(start(late), { fly: 'siteA', crashed: true, swap: true, wing: true, lost: true }), z = valleyState(both);
    expect([z.waiting, z.shot, z.news.join(), diary(both)[0].text]).toEqual([true, true, expect.not.stringMatching(/You take/), 'done, jet lost. Two: shot down']);
  });
  it('leaves the power station without repairs the night after a crash', () => {
    const day = { fly: 'raid', hits: 2, search: true } as const, HIT = VALLEY.hit.pilot, safe = valleyState(after(start(late), day)), a = after(start(late), { ...day, crashed: true }), v = valleyState(a);
    expect([safe.station, v.station]).toEqual([100 - 2 * HIT + VALLEY.repair, 100 - 2 * HIT]);
    expect([v.news.join(), safe.news.join()]).toEqual([expect.stringContaining('searching for you'), expect.not.stringMatching(/searching for you/)]);
    // The next night is repaired as usual, and days saved before the rule were too.
    expect([valleyState(after(a, { fly: 'raid', search: true })).station, valleyState(after(start(late), { fly: 'raid', hits: 2, crashed: true, swap: true })).station]).toEqual([100 - 2 * HIT + VALLEY.repair, 100 - 2 * HIT + VALLEY.repair]);
    // Nothing to repair, nothing to tell.
    expect(valleyState(after(start(late), { fly: 'raid', crashed: true, search: true })).news.join()).not.toMatch(/searching/);
    expect([goodCampaign(a), goodCampaign(after(start(late), { fly: 'raid', search: false as never }))]).toEqual([true, false]);
  });
  it('leaves crashes saved before that as they were', () => {
    const v = valleyState(after(start(late), { fly: 'raid', crashed: true }));
    expect([v.jets, v.two, v.waiting]).toEqual([2, true, false]);
    expect(goodCampaign(after(start(late), { fly: 'raid', swap: false as never }))).toBe(false);
  });
  it('does not reward leaving the fighters alone', () => {
    for (const level of ['pilot', 'veteran'] as const) expect(season(POLICIES.thinks, 0.75, 400, level).won).toBeGreaterThan(season(POLICIES['forgets fighters'], 0.75, 400, level).won + 15);
  });
  it('is held after the seventh day, or lost with the station or the third jet', () => {
    let c = start(late);
    for (let d = 1; d <= VALLEY.days; d++) { expect([valleyState(c).over, valleyState(c).day]).toEqual(['', d]); c = after(c, { fly: 'raid' }); }
    expect([valleyState(c).over, valleyState(c).station, goodCampaign(c)]).toEqual(['won', 100, true]);
    expect(ending(c).title).toBe('The valley kept its light');
    const fallen = after(start(late), { fly: 'raid', crashed: true }, { fly: 'raid', crashed: true }, { fly: 'raid', crashed: true });
    expect([valleyState(fallen).over, ending(fallen).title]).toEqual(['lost', 'No jet left to fly']);
    expect(goodCampaign(after(fallen, { fly: 'raid' }))).toBe(false);
  });
  it('refuses saved days that could not have happened', () => {
    const c = start(late);
    for (const o of [{ fly: 'siteD' }, { fly: 'fighters' }, { fly: 'raid', two: 'raid' }, { fly: 'raid', spent: { ir: -1 } }, { fly: 'raid', spent: { laser: 1 } as never }, { fly: 'raid', loose: 0.5 }]) expect(goodCampaign(after(c, o))).toBe(false);
    expect(goodCampaign(after(c, { fly: 'raid' }))).toBe(true);
    expect(goodCampaign({ ...c, outcomes: [{ ...outcome({ fly: 'raid' }), kind: 'strike' }] })).toBe(false);
  });
});

describe('low raids on the situation map', () => {
  /** A campaign flown up to its first low raid. The fighters are driven off as soon as they come, or left alone. */
  const upTo = (seed: number, clear = true, level: Campaign['level'] = 'pilot') => { let c: Campaign = { ...start(seed), level }; while (valleyState(c).threats[0].kind !== 'low') c = after(c, { fly: clear && valleyState(c).fighters ? 'fighters' : 'raid' }); return c; };
  const quiet = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter(s => !valleyState(upTo(s)).fighters);

  it('come on two of the seven nights, never on the first two, as large as any raid', () => {
    for (let s = 0; s < 100; s++) for (const level of ['cadet', 'pilot', 'veteran'] as const) {
      let c: Campaign = { ...start(s), level }; const nights: number[] = [];
      for (let d = 1; d <= VALLEY.days; d++) {
        const v = valleyState(c), t = v.threats[0], u = t.step.setup;
        if (t.kind === 'low') {
          nights.push(d);
          // Decoys come on top, since they do no harm.
          expect(u.drones![0] + u.drones![1] + u.jets! + u.cruise!).toBe(raidSize(v.sites));
          expect([u.decoys! >= 1 && u.decoys! <= 3, u.jets! + u.cruise! <= 2]).toEqual([true, true]);
          expect([u.drones![0] >= 1, u.cruise! >= 1, u.cruise! <= (level === 'cadet' ? 1 : 2), u.surprise, u.guns]).toEqual([true, true, true, undefined, v.fighters ? false : undefined]);
        } else expect(u.cruise).toBeUndefined();
        c = after(c, { fly: 'raid' });
      }
      expect([nights.length, nights[0] >= 3, goodCampaign(c)]).toEqual([2, true, true]);
    }
  });
  it('never appear in a campaign begun before them, which goes on exactly as it was', () => {
    for (let s = 0; s < 60; s++) {
      const { low: _, ...old } = start(s); let c: Campaign = old;
      for (let d = 0; d < VALLEY.days; d++) { expect(valleyState(c).threats[0].kind).toBe('raid'); c = { ...c, outcomes: [...c.outcomes, outcome({ fly: 'raid' })] }; expect(goodCampaign(c)).toBe(true); }
    }
    expect(goodCampaign({ ...start(1), low: 1 as never })).toBe(false);
  });
  it('survive saving and loading', () => {
    const data = new Map<string, string>(), store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, x: string) => { data.set(k, x); } };
    const c = after(upTo(quiet[0]), { fly: 'raid', hits: 1 }), pilot = { id: 'a', name: 'Test', level: 'pilot', created: '2026-12-25T00:00:00.000Z', results: [], campaign: c };
    data.set('meridian-pilots', JSON.stringify({ version: 1, current: 'a', pilots: [pilot] }));
    const log = new PilotLog(store as never);
    expect([log.problem, log.campaign('valley')]).toEqual(['', c]);
  });
  it('do what the list says when nobody goes, and Two alone stops only two', () => {
    let checked = 0;
    for (const s of quiet) for (const level of ['cadet', 'pilot', 'veteran'] as const) {
      const c = upTo(s, true, level), v = valleyState(c), t = v.threats[0], site = v.threats.find(x => x.kind === 'strike')!.id, said = Number(/([0-9]+)% damage/.exec(t.left)![1]);
      const left = valleyState(after(c, { fly: site })), helped = valleyState(after(c, { fly: site, two: 'raid' }));
      // What is left of the station may not be enough: then the valley is lost that night.
      if (v.station <= said) { expect([left.station, left.over]).toEqual([0, 'lost']); continue; }
      checked++;
      expect(left.station).toBe(v.station - said + VALLEY.repair);
      expect(helped.station).toBeGreaterThan(left.station);
      expect(helped.news.join()).toMatch(/Two stopped 2 of [0-9]+ in the low raid/);
      expect(t.two).toContain('stops only 2');
    }
    expect(checked).toBeGreaterThan(5);
  });
  it('are flown as the map promised, even a single drone, and count what got through', () => {
    useRegion('carpathians');
    for (const c of [upTo(quiet[0]), upTo(early, false), upTo(late, false)]) {
      const v = valleyState(c), step = stepFor(v, { fly: 'raid', two: 'with' })!, q = new Sortie({ kind: step.kind, seed: step.seed, level: 'pilot', setup: step.setup, step: { campaign: 'x', number: step.number, orders: { fly: 'raid', two: 'with' } } }, loadout(4)), m = q.mission as LowRaid, s = createFlight('runway');
      const n = (what: string) => m.flyers.filter(f => f.what === what).length;
      expect([n('drone'), n('jet'), n('decoy'), n('cruise'), m.team.spent]).toEqual([step.setup.drones![0] + step.setup.drones![1], step.setup.jets, step.setup.decoys, step.setup.cruise, v.fighters]);
      m.arrived = 1;
      const o = q.outcome(s, q.report(s));
      expect(o).toMatchObject({ kind: 'low', goal: false, hits: 1, loose: m.left, fly: 'raid' });
      expect(goodCampaign({ ...c, outcomes: [...c.outcomes, o] })).toBe(true);
    }
    const one = new LowRaid(5, undefined, 'pilot', false, { drones: [1, 0], jets: 0, decoys: 0, cruise: 1 }), s = createFlight('runway');
    expect([one.circles.length, one.objective(s)]).toEqual([1, expect.stringMatching(/^One drone is hiding/)]);
    one.flyers[0].gone = 'shot';
    for (let i = 0; i < 60; i++) { one.step(s, 1 / 60); one.fix(s); }
    expect([one.phase, one.fix(s)?.source, one.flyers[one.selected].what]).toEqual(['defend', 'SEARCH', 'cruise']);
  });
});

describe('limited stocks', () => {
  it('takes away what was launched, and never goes below zero', () => {
    const c = after(start(early), { fly: 'raid', spent: { ir: 99, mk: 4 } }), v = valleyState(c);
    expect([v.stock.ir, v.stock.ag]).toEqual([DELIVERIES[0].ir, FIRST_STOCK.ag! + DELIVERIES[0].ag!]);
  });
  it('fits only what the store holds', () => {
    const full = { rails: loadout(4, false, 'ag').rails.map((w, i, all) => i === all.indexOf(null) || i === all.lastIndexOf(null) ? 'ir' as const : w), pod: false }, few = withinStock(full, { ir: 1, ag: 1 }), n = (w: string) => few.rails.filter(r => r === w).length;
    expect([n('ir'), n('ag')]).toEqual([1, 1]);
    expect(withinStock(full, undefined)).toBe(full);
    expect(afterLoading(few, { ir: 1, ag: 1 })).toEqual({ ir: 0, ag: 0 });
  });
  it('reloads in mid-mission only from what is left', () => {
    useRegion('carpathians');
    const v = valleyState(start(late)), step = stepFor(v, { fly: 'raid', two: 'with' })!;
    const task = { kind: step.kind, seed: step.seed, level: 'pilot' as const, setup: { ...step.setup, arms: { ir: 5 } }, step: { campaign: 'x', number: 1, orders: { fly: 'raid', two: 'with' } } };
    const sortie = new Sortie(task, loadout(4)), w = (sortie.mission as Raid).weapons;
    expect([w.count('ir'), w.full]).toEqual([4, true]);
    // Launch everything by hand, then land and reload.
    const guts = w as unknown as { left: number[]; rails: (string | null)[] };
    guts.left.fill(0); guts.rails.fill(null); w.spent.ir = 4;
    for (let i = 0; i < 9; i++) w.reload();
    expect([w.count('ir'), w.full, w.store]).toEqual([1, true, { ir: 0 }]);
    const s = createFlight('runway');
    expect(sortie.outcome(s, sortie.report(s))).toMatchObject({ fly: 'raid', two: 'with', risk: true, bombs: true, swap: true, search: true, loose: 4, spent: { ir: 4 } });
    // A lost jet takes its weapons with it.
    s.crashed = 'You flew into terrain';
    expect(sortie.outcome(s, sortie.report(s)).spent).toEqual({ ir: 5 });
  });
  it('sends you against the launchers that are left', () => {
    useRegion('carpathians');
    const c = after(start(late), { fly: 'siteA', goal: false, launchers: 1 }), v = valleyState(c), step = stepFor(v, { fly: 'siteA', two: 'with' })!;
    const m = new Sortie({ kind: step.kind, seed: step.seed, level: 'pilot', setup: step.setup }, loadout(4, false, 'ag')).mission as Strike;
    expect([v.sites[0].launchers, m.launchers, m.total, m.phase]).toEqual([2, 2, 2, 'strike']);
    // One of the two destroyed leaves one.
    m.sites[0].gone = true;
    const sortie = new Sortie({ kind: 'strike', seed: 1, level: 'pilot', setup: step.setup }, loadout(4, false, 'ag')), s = createFlight('runway');
    (sortie.mission as Strike).sites[0].gone = true;
    const o = sortie.outcome(s, sortie.report(s));
    expect(valleyState(after(c, { ...o, fly: 'siteA' })).sites[0].launchers).toBe(1);
  });
});

describe('balance, played by simple simulated pilots', () => {
  const r = Object.fromEntries(Object.entries(POLICIES).map(([k, p]) => [k, [0.95, 0.75, 0.5].map(s => season(p, s, 100).won)]));
  it('rewards thinking over habit', () => {
    for (const k of ['only raids, together', 'only sites, together', 'at random']) expect(r.thinks[1], k).toBeGreaterThan(r[k][1]);
    expect(r['at random'][1]).toBeLessThan(35);
  });
  it('can be won by a good pilot, and is not lost at once by a new one', () => {
    expect(r.thinks[0]).toBeGreaterThan(85);
    expect(r.thinks[2]).toBeGreaterThan(10);
  });
  it('is easier for a cadet and harder for a veteran', () => {
    const [a, b, c] = (['cadet', 'pilot', 'veteran'] as const).map(l => season(POLICIES.thinks, 0.6, 100, l).won);
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThanOrEqual(c);
  });
});
