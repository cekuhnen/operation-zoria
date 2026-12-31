import { beforeAll, expect, it } from 'vitest';
import { type BorderRaid, SPOT } from '../src/sim/border';
import { STEP, createFlight } from '../src/sim/flight';
import { fromHeadingPitch, v3 } from '../src/sim/math';
import { Sortie, briefing } from '../src/sim/sortie';
import { useRegion } from './heights';

beforeAll(() => useRegion('border'));
/** Where STEER leads first, and what others have told you before you start. */
const RAIDS = { depot: ['DEPOT'], train: ['TRAIN'], command: ['AREA'], airfield: ['MEET'], bridge: ['BRIDGE', 'bridge'], advance: ['TROOPS'], rescue: ['LELEKA', 'gun'], hornets: ['SHERSHEN'] } as const;
const kinds = Object.keys(RAIDS) as (keyof typeof RAIDS)[];
const make = (kind: keyof typeof RAIDS, seed: number) => new Sortie({ kind, seed, level: 'pilot' }, { rails: Array.from({ length: 8 }, () => null), pod: false }).mission as unknown as BorderRaid;

it('every raid across the border starts with nothing found, in the air as on the runway', () => {
  for (const kind of kinds) for (let seed = 1; seed <= 4; seed++) {
    const m = make(kind, seed), [name, told] = RAIDS[kind];
    for (const s of [createFlight('runway'), createFlight('air')]) {
      s.flown = !s.onGround;
      for (let i = 0; i < 30; i++) m.step(s, STEP);
      expect(m.fix(s)?.name, kind).toBe(name);
      expect(m.targets.filter(t => m.located(t) && t.what !== told).map(t => t.what), kind).toEqual([]);
      expect(m.others(s).filter(o => o.side !== 'friend' && o.name !== 'GUN'), kind).toEqual([]);
      expect(m.radar.tracks.some(Boolean), kind).toBe(false);
    }
  }
});
it('radars show when you hear them, other things when you see them, and both stay found', () => {
  for (const kind of kinds) {
    const m = make(kind, 1), radar = m.up[0], s = createFlight('air'), look = (d: number, turn = 0) => { s.pos = v3(radar.pos.x, radar.pos.y + 3000, radar.pos.z + d); s.att = fromHeadingPitch(turn, 0); m['watch'](s, 0.2); };
    look(SPOT.radar + 2000); expect(m.located(radar), kind).toBe(false);
    // Even behind you: the receiver hears all round.
    look(SPOT.radar - 2000, Math.PI); expect(m.located(radar), kind).toBe(true);
    look(SPOT.radar + 9000); expect(m.located(radar), kind).toBe(true); expect(m.pick(radar.id), kind).toBe(true);
  }
  const m = make('depot', 1), bunker = m.targets.find(t => t.what === 'bunker')!, s = createFlight('air'), at = (d: number, turn = 0) => { s.pos = v3(bunker.pos.x, bunker.pos.y + 1500, bunker.pos.z + d); s.att = fromHeadingPitch(turn, 0); m['watch'](s, 0.2); return m.located(bunker); };
  expect([at(12000), at(6000, Math.PI), at(6000), at(30000)]).toEqual([false, false, true, true]);
});
it('the briefings say so', () => { for (const kind of ['depot', 'train', 'airfield', 'bridge', 'advance', 'rescue'] as const) expect(briefing({ kind, level: 'pilot' }).expect, kind).toMatch(/receiver hears it/); });
