import { describe, expect, it } from 'vitest';
import { CAMPAIGN, type Campaign, LENGTH, type Outcome, aftermath, ending, goodCampaign, kindOf, stateOf } from '../src/sim/campaign';
import { createFlight, STEP } from '../src/sim/flight';
import { isArmed, loadout } from '../src/sim/loadout';
import { PilotLog, best } from '../src/sim/pilots';
import { Raid } from '../src/sim/raid';
import { Sortie, briefing, crewTime } from '../src/sim/sortie';
import { Strike } from '../src/sim/strike';
import { useRegion } from './heights';

/** A valley campaign begun before the situation map. It keeps its fixed list of missions and can still be finished. */
const start = (seed = 5): Campaign => ({ id: 'old', seed, level: 'pilot', outcomes: [] });
const good = (n: number, o: Partial<Outcome> = {}): Outcome => ({ kind: kindOf(n), score: 80, goal: true, crashed: false, hits: 0, launchers: kindOf(n) === 'strike' ? 3 : 0, depot: false, ...o });
const bad = (n: number, o: Partial<Outcome> = {}) => good(n, { goal: false, launchers: 0, score: 10, hits: kindOf(n) === 'raid' ? 2 : 0, ...o });
/** Fly missions in order: true is a success, false a failure, or give the details. */
const play = (list: (boolean | Partial<Outcome>)[], seed = 5) => list.reduce<Campaign>((c, x, i) => ({ ...c, outcomes: [...c.outcomes, x === true ? good(i + 1) : x === false ? bad(i + 1) : good(i + 1, x)] }), start(seed));
const all = (n: number, x = true) => Array<boolean>(n).fill(x);
const setup = (c: Campaign) => stateOf(c).next!.setup;

describe('valley campaign from before the situation map', () => {
  it('starts unarmed in Norway and is won after seven good missions', () => {
    expect([1, 2].map(n => isArmed(kindOf(n)))).toEqual([false, false]);
    for (let n = 0; n < LENGTH; n++) { const s = stateOf(play(all(n))); expect([s.over, s.next!.number]).toEqual(['', n + 1]); }
    const s = stateOf(play(all(7)));
    expect([s.over, s.next, s.station, s.jets]).toEqual(['won', null, 100, 3]);
    expect(ending(play(all(7))).title).toBe('The valley kept its light');
  });
  it('gives one last raid if the last launch site survives', () => {
    expect(setup(play([...all(6), { goal: false, launchers: 1 }])).drones).toEqual([3, 2]);
    expect(setup(play(all(7).map((x, i) => x && i < 6))).drones).toEqual([3, 3]);
    expect(stateOf(play([...all(6), false, true])).over).toBe('won');
    expect(stateOf(play([...all(6), false, false])).over).toBe('lost');
  });
  it('always comes to an end, whatever happens, and never skips a mission', () => {
    for (let mask = 0; mask < 256; mask++) {
      const list = Array.from({ length: 8 }, (_, i) => !!(mask >> i & 1));
      for (let n = 1; n <= 8; n++) {
        const s = stateOf(play(list.slice(0, n)));
        if (s.over) { expect(n).toBeGreaterThanOrEqual(LENGTH); break; }
        expect([n < 8, s.next!.number]).toEqual([true, n + 1]);
      }
    }
  });
  it('is lost with the third jet', () => {
    const c = play([{ crashed: true }, { crashed: true }]);
    expect(stateOf(c).jets).toBe(1);
    const end = { ...c, outcomes: [...c.outcomes, good(3, { crashed: true })] };
    expect([stateOf(end).over, ending(end).text]).toEqual(['lost', expect.stringMatching(/last jet is gone/)]);
    expect(aftermath(c, end)).toEqual(['You got out, but the jet is gone. It was the last one.', 'Your task was done before the crash, so it still counts.', 'The power station was not touched.', 'No jet left to fly.']);
  });
  it('sends fewer drones for every launcher destroyed', () => {
    for (const k of [0, 1, 2, 3]) { const [a, b] = setup(play([true, true, true, { goal: k === 3, launchers: k }])).drones!; expect(a + b).toBe(6 - k); }
  });
  it('counts a goal reached before a crash, so only the jet is lost', () => {
    const s = stateOf(play([true, true, { crashed: true }]));
    expect([s.station, s.jets]).toEqual([100, 2]);
  });
  it('makes the ground crew quicker or slower', () => {
    expect(stateOf(play([true, false])).start).toBe(CAMPAIGN.practice);
    expect(stateOf(play(all(2))).start).toBe(2 * CAMPAIGN.practice);
    expect(stateOf(play([...all(5), false])).start).toBe(2 * CAMPAIGN.practice - CAMPAIGN.watched);
    const dark = play([true, true, false]);
    expect([stateOf(dark).station, stateOf(dark).start]).toEqual([50, 2 * CAMPAIGN.practice - CAMPAIGN.dark]);
    // Repairs bring the light back.
    expect(stateOf({ ...dark, outcomes: [...dark.outcomes, good(4)] }).start).toBe(2 * CAMPAIGN.practice);
    expect(crewTime({ setup: { ...setup(dark), start: 40 } }, loadout(4))).toBe(20);
    expect(crewTime({ setup: { ...setup(dark), start: 500 } }, loadout(4))).toBe(0);
    expect(crewTime({}, loadout(4))).toBe(60);
  });
  it('really changes the missions', () => {
    useRegion('carpathians');
    const go = (c: Campaign) => { const n = stateOf(c).next!; return new Sortie({ kind: n.kind, seed: n.seed, level: 'pilot', setup: n.setup }, loadout(4)).mission; };
    const raid = go(play(all(4))) as Raid;
    expect([raid.drones.length, raid.leaders.length, raid.leaders[1].id]).toEqual([3, 2, 2]);
    for (let seed = 0; seed < 40; seed++) {
      const a = go(play(all(3), seed)) as Strike, b = go(play(all(6), seed)) as Strike, d = Math.hypot(a.sites[0].pos.x - b.sites[0].pos.x, a.sites[0].pos.z - b.sites[0].pos.z);
      expect(d).toBeGreaterThan(3000);
    }
    const shots = (m: unknown) => (m as { shots: number }).shots;
    expect([shots(go(play(all(6)))), shots(go(play([true, true, true, { depot: true }, true, true])))]).toEqual([6, 3]);
  });
  it('tells you in the debriefing what changed', () => {
    const before = play(all(3)), after = { ...before, outcomes: [...before.outcomes, good(4, { launchers: 2, goal: false, crashed: true, depot: true })] };
    expect(aftermath(before, after)).toEqual(['You got out, but the jet is gone. 2 jets left.', '2 launchers fewer: the next raid will be smaller.', 'Without the depot, the last launch site will be short of missiles.']);
  });
  it('briefs its own story, and leaves free missions as they were', () => {
    const n = stateOf(play(all(4))).next!, b = briefing({ kind: n.kind, level: 'pilot', setup: n.setup, step: { campaign: 'x', number: 5 } });
    expect([b.title, b.situation]).toEqual(['Mission 5: What is left of them', n.setup.story]);
    expect(briefing({ kind: 'raid', level: 'pilot' }).title).toBe('Drone raid');
    expect(new Raid(4).drones).toHaveLength(6);
  });
  it('remembers a flight from what happened in it', () => {
    useRegion('carpathians');
    const sortie = new Sortie({ kind: 'strike', seed: 4, level: 'pilot' }, loadout(4)), m = sortie.mission as Strike, s = createFlight('runway');
    m.sites.forEach(t => { if (t.what === 'launcher' || t.what === 'depot') t.gone = true; });
    sortie.step(s, STEP);
    s.crashed = 'You flew into terrain';
    expect(sortie.outcome(s, sortie.report(s))).toMatchObject({ kind: 'strike', goal: true, crashed: true, launchers: 3, depot: true, hits: 0 });
  });
});

describe('saving a campaign', () => {
  const store = (first: Record<string, string> = {}) => { const data = { ...first }; return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } }; };
  const day1: Outcome = { ...good(3), fly: 'raid', two: 'with', loose: 0, spent: { ir: 2 } };
  const begun = () => { const s = store(), log = new PilotLog(s); log.create('Anna', 'cadet'); log.startCampaign(); return { s, log, id: log.current!.campaign!.id }; };
  it('finds it again after a reload, and keeps its level', () => {
    const { s, log, id } = begun();
    expect(log.advance(id, 1, day1)).toBe(true);
    log.setLevel('veteran');
    const c = new PilotLog(s).current!.campaign!;
    expect([c.outcomes.length, c.level]).toEqual([1, 'cadet']);
  });
  it('counts each mission once, even from two tabs', () => {
    const { s, log, id } = begun(), other = new PilotLog(s);
    expect([log.advance(id, 1, day1), other.advance(id, 1, { ...day1, goal: false }), other.advance('old', 2, day1)]).toEqual([true, false, false]);
    expect(new PilotLog(s).current!.campaign!.outcomes).toEqual([day1]);
  });
  it('lets a valley campaign from before the situation map be finished', () => {
    const c = play(all(3)), old = JSON.stringify({ version: 1, current: 'a', pilots: [{ id: 'a', name: 'Anna', level: 'pilot', created: 'x', results: [], campaign: c }] }), log = new PilotLog(store({ 'meridian-pilots': old }));
    expect([log.problem, stateOf(log.current!.campaign!).next!.number]).toEqual(['', 4]);
    expect(log.advance('old', 4, good(4))).toBe(true);
    log.startCampaign();
    expect(log.current!.campaign!.map).toBe(true);
  });
  it('opens logs from before there were campaigns', () => {
    const old = JSON.stringify({ version: 1, current: 'a', pilots: [{ id: 'a', name: 'Anna', level: 'pilot', created: 'x', results: [] }] }), log = new PilotLog(store({ 'meridian-pilots': old }));
    expect([log.problem, log.current!.campaign]).toEqual(['', undefined]);
  });
  it('drops a damaged campaign but keeps the pilot and a copy', () => {
    const { s } = begun(), data = JSON.parse(s.data['meridian-pilots']);
    data.pilots[0].campaign.outcomes = [{ kind: 'raid' }];
    s.setItem('meridian-pilots', JSON.stringify(data));
    const log = new PilotLog(s);
    expect([log.current!.name, log.current!.campaign]).toEqual(['Anna', undefined]);
    expect(log.problem).toMatch(/copy of the original/);
    expect(goodCampaign({ ...play(all(7)), outcomes: [...play(all(7)).outcomes, good(8)] })).toBe(false);
  });
  it('keeps campaign scores apart from the best score of a free mission', () => {
    const { log } = begun();
    log.add({ kind: 'raid', seed: 1, level: 'cadet', success: true, score: 100, grade: '', seconds: 1, date: '', note: '', drones: 3, campaign: true });
    expect(best(log.current, 'raid')).toBeNull();
  });
});
