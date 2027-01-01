import { describe, expect, it } from 'vitest';
import { gather, holding } from '../src/cockpit/contacts';
import { Armed } from '../src/sim/armed';
import { Escort } from '../src/sim/escort';
import { type Flight, createFlight } from '../src/sim/flight';
import type { Fix, Other } from '../src/sim/intercept';
import { type Kind, loadout } from '../src/sim/loadout';
import { len, v3 } from '../src/sim/math';
import type { Rooks } from '../src/sim/rooks';
import { Sortie, placeOf } from '../src/sim/sortie';
import { useRegion } from './heights';

/** What the tests reach into: who is there, whoever it is. */
type Inside = Armed & { phase: string; time: number; known: { side: string }[]; contact(i: number): { pos: ReturnType<typeof v3>; vel: ReturnType<typeof v3>; gone: string } | null; had?: number[]; shows(): boolean; fix(s: Flight): Fix | null; others(s: Flight): Other[] };

describe('once the fight is over, an enemy that is still in the air', () => {
  for (const kind of ['duel', 'glide', 'geese', 'night', 'road', 'northwester', 'bear', 'bombers', 'transport', 'defector', 'owl', 'shadow'] as Kind[]) it(`${kind}: can be chosen, with its speed and direction for the displays and the camera`, () => {
    const task = { kind, seed: 3, level: 'pilot' as const, wing: true };
    useRegion(placeOf(task));
    const m = new Sortie(task, loadout(4)).mission as unknown as Inside, s = createFlight('air'), id = 0;
    // As if all of them had arrived.
    m.shows = () => true;
    if ('jets' in m) Object.assign((m.jets as object[])[id], { mode: 'fight', seen: m.time });
    // An escort ends once its bombers are out of reach.
    if (m instanceof Escort) for (const b of m.bombers) b.state = 'safe';
    const foe = m.contact(id)!;
    m.phase = 'home'; m.known[id].side = 'hostile'; foe.gone = '';
    s.pos = v3(foe.pos.x, foe.pos.y, foe.pos.z + 2000);
    // Just seen, where only what you have found counts.
    if (m.had) m.had[id] = m.time;
    m.radar.tracks[id] = { pos: { ...foe.pos }, vel: { ...foe.vel }, age: 0 };
    expect(m.pick(id)).toBe(true);
    const f = m.fix(s);
    expect(holding(f)).toBe(true); expect(len(f!.vel)).toBeGreaterThan(50);
    expect(gather(m.radar, m.others(s), f, m.selected, i => m.offers(i)).filter(q => q.id === id)).toHaveLength(1);
    // Nobody chosen, or nobody left: STEER has nothing but the runway.
    foe.gone = 'left';
    expect(holding(m.fix(s))).toBe(false); expect(m.fix(s)?.source).not.toBe('FLY TO');
  });
  it('rooks: can be chosen too, but STEER no longer leads to the front or to a report', () => {
    const task = { kind: 'rooks' as const, seed: 3, level: 'pilot' as const, wing: true };
    useRegion(placeOf(task));
    const m = new Sortie(task, loadout(4)).mission as Rooks, s = createFlight('air'), b = m.rooks.find(q => !q.ours)!;
    b.gone = ''; m.phase = 'home'; m.known[b.id].side = 'hostile'; m.selected = b.id;
    expect(m.fix(s)).toBeNull();
    m.radar.tracks[b.id] = { pos: { ...b.pos }, vel: { ...b.vel }, age: 0 };
    expect(m.pick(b.id)).toBe(true); expect(holding(m.fix(s))).toBe(true);
  });
});
