import { describe, expect, it } from 'vitest';
import type { Airfield } from '../src/sim/airfield';
import { createFlight } from '../src/sim/flight';
import { HOME, KINDS, loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { planOf } from '../src/sim/plan';
import { Radio } from '../src/sim/radio';
import { Sortie } from '../src/sim/sortie';
import { forTouch } from '../src/input/wording';
import { cover } from './advancePilot';
import * as corridor from './corridorPilot';
import { escort } from './escortPilot';
import * as four from './fourPilot';
import { hold } from './heavyPilot';
import { guard } from './hornetsPilot';
import { useRegion } from './heights';
import { reader } from './planReader';
import * as raid from './raidPilot';
import { bring } from './rescuePilot';

const start = (kind: (typeof KINDS)[number], wing = true) => { useRegion(HOME[kind]); return new Sortie({ kind, seed: 1, level: 'pilot', wing }, loadout(4)); };

describe('the plan of the mission', () => {
  it('has a plan for every mission, that begins with take-off, ends with landing and fits on the display', () => {
    for (const kind of KINDS) for (const wing of [true, false]) {
      const run = start(kind, wing), s = createFlight('runway'), r = reader();
      r.read(run, s);
      expect([kind, ...r.wrong]).toEqual([kind]);
      expect([kind, r.last.steps[0].state, r.last.steps.at(-1)!.key, r.last.parties[0]?.name === 'TWO']).toEqual([kind, 'now', 'home', wing]);
    }
  });
  it('moves on to the next step in the air, and to the way home when the job is done', () => {
    const run = start('corridor'), s = createFlight('air');
    expect(planOf(run, s).steps.map(p => p.state)).toEqual(['done', 'now', 'next', 'next', 'next']);
    run.mission.phase = 'home' as never;
    const p = planOf(run, s);
    expect([p.steps[p.at].key, p.limit]).toEqual(['home', null]);
  });
  it('says so when the others went in without you', () => {
    const run = start('airfield'), s = createFlight('air'), m = run.mission as Airfield;
    m.pair.stage = 'attack';
    expect(planOf(run, s).steps.map(p => [p.key, p.state])).toEqual([['off', 'done'], ['meet', 'missed'], ['wait', 'now'], ['job', 'next'], ['home', 'next']]);
    for (const j of m.pair.jets) j.lost = true;
    const p = planOf(run, s);
    expect([p.steps[p.at].key, p.parties.find(q => q.name === 'YAVIR')]).toMatchObject(['job', { does: 'Shot down', bad: true }]);
  });
  it('tells where Two is, and what is wrong with Two', () => {
    const run = start('strike'), s = createFlight('air'), two = () => planOf(run, s).parties[0], w = run.wing!;
    w.pos = v3(s.pos.x + 50, s.pos.y, s.pos.z);
    expect(two()).toMatchObject({ does: 'On your wing', where: 'beside you', bad: false });
    w.hurt = true;
    expect(two()).toMatchObject({ does: 'Damaged, going home', bad: true });
  });
});

/** Whole flights by the test pilots. The steps have to come in the order of the plan. */
describe('the plan during a flight', () => {
  const flown = (name: string, fly: (r: ReturnType<typeof reader>) => unknown, steps: string[]) => it(name, () => { const r = reader(); fly(r); expect([...r.wrong]).toEqual([]); /* The flight ends when the job is done, sometimes just as the plan moves on to the way home. */ expect(r.steps.filter((q, i) => r.steps.indexOf(q) === i && !(q === 'home' && i === r.steps.length - 1))).toEqual(steps); }, 60000);
  flown('Clear the way', r => corridor.fly(1, 'pilot', { each: (_, s, run) => r.read(run, s) }), ['meet', 'wait', 'job']);
  flown('Four from two fields', r => four.fly(1, 'pilot', { each: (_, s, run) => r.read(run, s) }), ['meet', 'site', 'job']);
  flown('The airfield', r => raid.fly('airfield', 1, 'pilot', { each: (_, s, run) => r.read(run, s) }), ['meet', 'wait', 'job']);
  flown('Cover the advance', r => cover(1, 'pilot', { each: (_, s, run) => r.read(run, s) }), ['troops', 'job']);
  flown('Bring them home', r => bring(2, 'pilot', { each: (_, s, run) => r.read(run, s) }), ['meet', 'clear', 'guard', 'back']);
  flown('Hornets', r => guard(1, 'pilot', { each: (_, s, run) => r.read(run, s) }), ['meet', 'job', 'back']);
  flown('The long night', r => hold('night', 1, 'pilot', { each: (mission, s) => r.read({ mission, wings: [], task: { kind: 'night', seed: 1, level: 'pilot' } }, s) }), ['drones', 'cruise', 'meet', 'job']);
  flown('Bomber escort', r => escort(1, 'pilot', { watch: (mission, s) => r.read({ mission, wings: [], task: { kind: 'bombers', seed: 1, level: 'pilot' } }, s) }), ['join', 'out', 'job']);
});

it('keeps the radio calls that something urgent cut short', () => {
  const r = new Radio();
  r.say('TWO', 'On your wing'); r.say('FALK', 'Radar is down', true);
  for (let i = 0; i < 60; i++) r.step(0.1);
  expect([r.sent, r.log.map(c => c.from)]).toEqual([1, ['TWO', 'FALK']]);
});
it('names the tab instead of the key on a touch screen', () => expect(forTouch('Press Enter for the plan')).toBe('Tap PLN for the plan'));
