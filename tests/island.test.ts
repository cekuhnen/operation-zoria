import { describe, expect, it } from 'vitest';
import { CAMPAIGN, type Campaign, type Outcome, aftermath, ending, goodCampaign, kindOf, newCampaign, stateOf } from '../src/sim/campaign';
import { ISLAND, ISLAND_LENGTH } from '../src/sim/island';
import { Intercept } from '../src/sim/intercept';
import { standardLoad } from '../src/sim/loadout';
import { PilotLog } from '../src/sim/pilots';
import { usualSky } from '../src/sim/skies';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { Strike } from '../src/sim/strike';
import { SubHunt, WATERS } from '../src/sim/hunt';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const good = (n: number, o: Partial<Outcome> = {}): Outcome => ({ kind: kindOf(n, 'island'), score: 80, goal: true, crashed: false, hits: 0, launchers: kindOf(n, 'island') === 'ships' ? 3 : 0, depot: false, ...o });
const play = (list: (boolean | Partial<Outcome>)[], seed = 5): Campaign => ({ ...newCampaign('pilot', seed, 'island'), outcomes: list.map((x, i) => good(i + 1, x === true ? {} : x === false ? { goal: false, launchers: 0 } : x)) });
const all = (n: number) => Array<boolean>(n).fill(true);
const setup = (c: Campaign) => stateOf(c).next!.setup;
const store = (first: Record<string, string> = {}) => { const data = { ...first }; return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } }; };

describe('island campaign', () => {
  it('is won after six good missions, or a seventh if the main landing gets through', () => {
    const s = stateOf(play(all(6)));
    expect([s.over, s.station, s.jets, ending(play(all(6))).title]).toEqual(['won', 100, 3, 'The island stands']);
    expect(stateOf(play([...all(5), false])).next!.number).toBe(7);
    expect([stateOf(play([...all(5), false, true])).over, stateOf(play([...all(5), false, false])).over]).toEqual(['won', 'lost']);
  });
  it('always comes to an end, never skips a mission, and can always be saved', () => {
    for (let mask = 0; mask < 3 ** 7; mask++) {
      const list = Array.from({ length: 7 }, (_, i) => [true, false, { crashed: true }][Math.floor(mask / 3 ** i) % 3]);
      for (let n = 1; n <= 7; n++) {
        const c = play(list.slice(0, n)), s = stateOf(c);
        if (!goodCampaign(c)) throw new Error(`not valid: ${JSON.stringify(list.slice(0, n))}`);
        if (s.over) { expect(n >= ISLAND_LENGTH || !s.jets).toBe(true); expect(ending(c).text).toBeTruthy(); break; }
        expect(s.next!.number).toBe(n + 1);
        expect(n).toBeLessThan(7);
      }
    }
  });
  it('carries consequences forward', () => {
    expect([setup(play(all(2))).early, setup(play([true, false])).early]).toEqual([undefined, ISLAND.scouted]);
    expect([setup(play(all(5))).stock, setup(play([true, true, { depot: true }, true, true])).stock]).toEqual([undefined, 0.5]);
    expect(stateOf(play([true, true, { goal: false, launchers: 1 }])).station).toBe(60);
    const weak = stateOf(play([true, true, false]));
    expect([weak.station, weak.start]).toEqual([40, ISLAND.practice - CAMPAIGN.dark]);
    expect(stateOf(play([true, true, true, false])).start).toBe(ISLAND.practice - CAMPAIGN.watched);
    expect(setup(play([{ wing: true }])).wing).toBe(false);
  });
  it('flies every mission over Gotland, at a new beach and in new waters each time', () => {
    useRegion('gotland');
    for (let seed = 0; seed < 60; seed++) {
      const go = (list: boolean[]) => { const n = stateOf(play(list, seed)).next!; expect(n.setup.where).toBe('gotland'); return new Sortie({ kind: n.kind, seed: n.seed, level: 'pilot', setup: n.setup }, standardLoad(n.kind)).mission; };
      const beaches = [all(2), all(5), [...all(5), false]].map(l => (go(l) as Strike).beach!.z);
      expect(new Set(beaches).size).toBe(3);
      const waters = [all(1), all(4)].map(l => (go(l) as SubHunt).area.pos.z);
      expect(new Set(waters).size).toBe(2);
      expect(WATERS.map(w => w[1])).toContain(waters[0]);
      const b = (go([]) as Intercept).bomber.pos;
      expect([b.x > 0, b.z > 0, groundHeight(b.x, b.z)]).toEqual([true, true, 0]);
    }
  });
  it('really brings the ships closer after a lost submarine hunt', () => {
    const left = (c: Campaign) => { const n = stateOf(c).next!; return (new Sortie({ kind: n.kind, seed: n.seed, level: 'veteran', setup: n.setup }, standardLoad('ships')).mission as Strike).left; };
    expect(left(play(all(2))) - left(play([true, false]))).toBe(ISLAND.scouted);
    // Even the worst case leaves time to fly out and attack.
    expect(left(play([false, false, false, false, false]))).toBeGreaterThan(240);
  });
  it('says Gotland and Swedish, never Norway or Ukraine', () => {
    useRegion('gotland');
    for (const list of [[], all(1), all(2), all(3), all(4), all(5), [...all(5), false], [false, false, false, false, false, false]]) {
      const n = stateOf(play(list)).next!, t = { kind: n.kind, seed: n.seed, level: 'pilot' as const, setup: n.setup, step: { campaign: 'x', number: n.number, story: 'island' as const } };
      const words = JSON.stringify([briefing(t), n.setup, timeLeft(t, standardLoad(n.kind))]);
      expect(words).not.toMatch(/Norw|Ukrain|Carpath|power station|Lofoten/i);
      expect(briefing(t).place).toMatch(/Gotland, Sweden/);
      expect(usualSky(t)).toBe(n.setup.sky);
    }
    expect(new Intercept(1, true, false, 'pilot', 'gotland').visitors.goal).toBe('Swedish airspace');
  });
  it('explains in the debriefing what changed', () => {
    const c = play([true, false]), d = { ...c, outcomes: [...c.outcomes, good(3, { goal: false, launchers: 1, crashed: true })] };
    expect(aftermath(play([true]), c)).toEqual([`The submarine got away: the next ships will be ${ISLAND.scouted} seconds closer.`]);
    expect(aftermath(c, d)).toEqual(['You got out, but the jet is gone. 2 jets left.', "Two landing ships got through. The island's defence is at 60%.", 'The warship survived and will protect the main landing.']);
  });
});

describe('two campaigns in one log', () => {
  it('keeps both, and flying one never touches the other', () => {
    const s = store(), log = new PilotLog(s);
    log.create('Anna', 'pilot'); log.startCampaign(); log.startCampaign('island');
    const valley = log.campaign('valley')!, island = log.campaign('island')!;
    expect(log.advance(island.id, 1, good(1), 'island')).toBe(true);
    expect(log.advance(island.id, 2, good(2))).toBe(false);
    const again = new PilotLog(s);
    expect([again.problem, again.campaign('valley'), again.campaign('island')!.outcomes.length]).toEqual(['', valley, 1]);
    again.startCampaign();
    expect([again.campaign('valley')!.outcomes.length, again.campaign('island')!.outcomes.length]).toEqual([0, 1]);
  });
  it('drops only the damaged one', () => {
    const s = store(), log = new PilotLog(s);
    log.create('Anna', 'pilot'); log.startCampaign(); log.startCampaign('island');
    const data = JSON.parse(s.data['meridian-pilots']);
    data.pilots[0].island.outcomes = [{ kind: 'raid' }];
    s.setItem('meridian-pilots', JSON.stringify(data));
    const again = new PilotLog(s);
    expect([!!again.campaign('valley'), !!again.campaign('island')]).toEqual([true, false]);
    expect(again.problem).toMatch(/copy of the original/);
  });
});
