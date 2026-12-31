import { beforeAll, describe, expect, it } from 'vitest';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { LEVELS, type Level } from '../src/sim/levels';
import { loadout, standardLoad } from '../src/sim/loadout';
import { fromHeadingPitch, len, v3 } from '../src/sim/math';
import { ROOM, planOf } from '../src/sim/plan';
import { Sortie, briefing } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { ESCORT, TRAIN_LEVELS, Train } from '../src/sim/train';
import { useRegion } from './heights';

const levels = Object.keys(LEVELS) as Level[];
beforeAll(() => useRegion('border'));
/** A jet that stands in the air this far south of the train and looks north. */
function south(m: Train, flat: number, up: number): Flight {
  const s = createFlight('air'), p = m.cars[5].pos;
  s.pos = v3(p.x, groundHeight(p.x, p.z + flat) + up, p.z + flat); s.vel = v3(0, 0, -200); s.att = fromHeadingPitch(0, 0); s.flown = true;
  return s;
}
const wait = (m: Train, s: Flight, seconds: number) => { for (let i = 0; i < seconds * 60; i++) m.step(s, STEP); };
const gap = (m: Train, i: number) => Math.min(...m.cars.map(c => Math.hypot(c.pos.x - m.flyers[i].pos.x, c.pos.z - m.flyers[i].pos.z)));

describe('the helicopters beside the train', () => {
  it('are there in the single mission, but not in a campaign', () => {
    for (const level of levels) { expect(new Train(1, undefined, level).flown).toHaveLength(TRAIN_LEVELS[level].helos); expect(new Train(1, undefined, level, {}).flown).toHaveLength(0); }
    const edge = { title: '', story: '', notes: [], start: 0, edge: {} }, alone = new Sortie({ kind: 'train', seed: 1, level: 'pilot', wing: true }, standardLoad('train')), part = new Sortie({ kind: 'train', seed: 1, level: 'pilot', wing: true, setup: edge }, standardLoad('train'));
    expect(alone.wing!.left).toEqual({ ag: 4, ir: 2 }); expect(part.wing!.left).toEqual({ ag: 4 });
    expect(briefing({ kind: 'train', level: 'pilot' }).expect).toMatch(/helicopter/); expect(JSON.stringify(briefing({ kind: 'train', level: 'pilot', setup: edge }))).not.toMatch(/helicopter/);
  });
  it('stay beside it while nobody is near, low over the ground', () => {
    for (const seed of [1, 2]) {
      const m = new Train(seed), s = createFlight('runway'); m.prepare(60); wait(m, s, 90);
      m.flyers.forEach((f, i) => { expect(f.state).toBe('in'); expect(gap(m, i)).toBeLessThan(900); expect(f.pos.y - groundHeight(f.pos.x, f.pos.z)).toBeLessThan(120); expect(f.sting).toBe(1); });
    }
  });
  it('turn on you, come to meet you, and fire heat seekers, but never leave the train far behind', () => {
    for (const level of levels) {
      const m = new Train(2, undefined, level), s = south(m, 5000, 500);
      for (let i = 0, was = 0; i < 80 * 60; i++) { m.step(s, STEP); const now = m.flyers.reduce((n, f) => n + f.sting, 0); if (now < was) expect(m.missiles.some(q => len(v3(q.pos.x - s.pos.x, q.pos.y - s.pos.y, q.pos.z - s.pos.z)) < 3600)).toBe(true); was = now; for (let k = 0; k < m.flyers.length; k++) if (m.phase === 'strike') expect(gap(m, k)).toBeLessThan(ESCORT.leash + 1200); if (s.crashed) break; }
      expect(m.flyers.some(f => f.state === 'work')).toBe(true); expect(m.flyers.some(f => f.sting < TRAIN_LEVELS[level].stings)).toBe(true);
      expect(m.calls.some(c => c.text.includes('beside the train'))).toBe(true);
    }
  });
  it('can be chosen and shot down, and are no part of the job', () => {
    const m = new Train(1), n = m.targets.length;
    expect(m.pick(n)).toBe(true); expect(m.hunt.targets[n]).toBeTruthy();
    m['wound']({ target: n, by: 'missile', kind: 'ir', pos: { ...m.flyers[0].pos }, off: v3(), way: v3(0, 0, -1) } as never); m['wound']({ target: n, by: 'missile', kind: 'ir', pos: { ...m.flyers[0].pos }, off: v3(), way: v3(0, 0, -1) } as never);
    expect(m.flyers[0].gone).toBe('shot'); expect(m.phase).toBe('strike'); expect(m.burnt).toBe(0);
  });
  it('are in the plan and the words, which fit', () => {
    for (const level of levels) {
      const run = new Sortie({ kind: 'train', seed: 2, level, wing: true }, loadout(4, false, 'ag')), m = run.mission as unknown as Train, s = south(m, 6000, 400);
      for (let i = 0; i < 300; i++) run.step(s, STEP);
      const plan = planOf(run, s), p = plan.parties.find(q => q.name === 'HELICOPTERS')!;
      expect(p).toBeTruthy(); expect(p.does.length).toBeLessThanOrEqual(ROOM.does);
      expect(JSON.stringify([plan, run.report(s), m.objective(s), m.alert(s)])).not.toMatch(/Infinity|NaN|undefined/);
    }
  });
});
