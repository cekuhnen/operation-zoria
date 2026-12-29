import { beforeAll, describe, expect, it } from 'vitest';
import { DUEL, Duel, type Fighter } from '../src/sim/duel';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { WildGeese } from '../src/sim/geese';
import { v3 } from '../src/sim/math';
import { FIRST_MARK, HAUKKA, KALYNA } from '../src/sim/pair';
import { useRegion } from './heights';

/** Only for these tests: Wild geese with three pairs. No mission in the game has more than one yet. */
class Crowd extends WildGeese {
  constructor(seed: number, private split = true) {
    super(seed, undefined, 'veteran');
    for (const [squad, x] of [[HAUKKA, 9000], [KALYNA, -9000]] as const) this.join(squad, v3(this.cover.meet.x + x, 5200, this.cover.meet.z), v3(0, 0, -1), this.cover.due, {});
  }
  protected get apart() { return this.split; }
}
const you = () => { const s = createFlight('air'); s.pos = v3(-9000, 1500, 9000); s.vel = v3(0, 0, 200); s.flown = true; return s; };
const fly = (m: WildGeese, seconds: number, each: () => void = () => {}) => { const s = you(); for (let i = 0; i < seconds * 60 && m.phase === 'defend'; i++) { s.pos = v3(-9000, 1500, 9000); m.step(s, STEP); each(); } return s; };
const jets = (m: WildGeese) => m.covers.flatMap(g => g.jets);

describe('several pairs in one mission', () => {
  beforeAll(() => useRegion('lofoten'));
  it('is still one pair in the missions that exist', () => {
    const m = new WildGeese(1);
    expect(m.covers).toEqual([m.cover]); expect(jets(m).map(j => j.mark)).toEqual([FIRST_MARK, FIRST_MARK + 1]);
  });
  it('gives every jet a number of its own, and leads you to the first pair', () => {
    const m = new Crowd(1);
    expect(m.covers.map(g => g.squad.name)).toEqual(['Falk', 'Haukka', 'Kalyna']);
    expect(jets(m).map(j => j.mark)).toEqual([0, 1, 2, 3, 4, 5].map(i => FIRST_MARK + i));
    expect(m.fix(you())).toMatchObject({ name: 'MEET', pos: m.covers[0].meet });
  });
  it('sends a missile after the jet it was meant for, and no other', () => {
    for (const i of [0, 3, 5]) {
      const m = new Crowd(2); fly(m, 1);
      const j = jets(m)[i];
      expect(m['other'](j.mark)).toBe(j);
      m['launchAtYou'](v3(j.pos.x, j.pos.y, j.pos.z + 5), v3(0, 0, -700), j.mark); m.missiles[0].age = 1; m['strike'](STEP);
      expect(m.missiles[0].spent).toBe(true);
      expect(jets(m).map(q => q.frame.whole)).toEqual(jets(m).map(q => q === j ? false : true));
    }
  });
  it('counts and reports each loss once, with the right name and voice', () => {
    const m = new Crowd(3); fly(m, 1); m.calls.length = 0;
    for (const i of [1, 3]) jets(m)[i].lost = true;
    const wrecks: string[] = [], add = m['wreck'].bind(m);
    m['wreck'] = (...a) => { wrecks.push(a[0]); add(...a); };
    fly(m, 1);
    expect(m.log.filter(t => t.includes('was shot down'))).toEqual(['Falk 2 was shot down. Its pilot ejected', 'Haukka 2 was shot down. Its pilot ejected']);
    expect(wrecks).toEqual(['falk1', 'haukka1']);
    expect(m.calls.filter(c => c.text.includes('parachute')).map(c => c.from)).toEqual(['FALK', 'HAUKKA']);
  });
  it('names the pair that shot a fighter down', () => {
    const m = new Crowd(4), hit = { target: 0, by: 'missile', pos: v3(), off: v3(), wing: true, pair: true, squad: 'Haukka' } as Parameters<WildGeese['wound']>[0];
    for (let i = 0; i < 9 && !m.fighters[0].gone; i++) m['wound'](hit);
    expect(m.log.some(t => t.endsWith('shot down by Haukka'))).toBe(true); expect(m.shot.pair).toBe(1);
  });
  it('lets all of them fly, fight and go home, and shows them all to you', () => {
    const m = new Crowd(5), fired = new Set<string>(), s = you();
    expect(m.others(s).filter(o => o.side === 'friend').map(o => o.name)).toEqual(expect.arrayContaining(['FALK 2x', 'HAUKKA 2x', 'KALYNA 2x']));
    let near = Infinity;
    fly(m, 500, () => {
      m.weapons.flying.forEach(q => q.squad && fired.add(q.squad));
      const up = jets(m).filter(j => j.flying);
      up.forEach((a, i) => up.slice(i + 1).forEach(b => near = Math.min(near, Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y, a.pos.z - b.pos.z))));
    });
    expect(m.covers.every(g => g.stage !== 'inbound' && g.stage !== 'wait')).toBe(true);
    expect(fired.size).toBeGreaterThanOrEqual(2); expect(near).toBeGreaterThan(11);
  }, 60000);
});

describe('enemy missiles with many fights at once', () => {
  beforeAll(() => useRegion('lofoten'));
  /** Two fighters, each close behind another aircraft: who fires within these seconds? */
  const shots = (own: boolean, same: boolean) => {
    const m = new Crowd(1, own), marks: number[] = []; fly(m, 0.1);
    const prey: Flight[] = [you(), same ? null! : m['bodies'][3]]; if (same) prey[1] = prey[0];
    prey.forEach((p, i) => Object.assign(p, { pos: v3(i * 20000 * +!same, 5000, -60000), vel: v3(0, 0, -230) }));
    const two = m.fighters.slice(0, 2);
    two.forEach((b, i) => Object.assign(b, { pos: v3(prey[i].pos.x + i * 60, 5000, prey[i].pos.z + 2500), vel: v3(0, 0, -260), up: v3(0, 1, 0), plan: 'attack', nextMissile: 0 }));
    for (let t = 0; t < DUEL.missile.rest - 2; t += STEP) {
      m.time += STEP;
      two.forEach((b: Fighter, i) => { const had = m.missiles.length; b.plan = 'attack'; m['shoot'](b, prey[i], STEP); if (m.missiles.length > had) marks.push(m.missiles.at(-1)!.target); });
    }
    return marks;
  };
  it('share one missile unless a mission asks for more, as Wild geese does', () => { expect(new Duel(1)['apart']).toBe(false); expect(new WildGeese(1)['apart']).toBe(true); expect(shots(false, false)).toHaveLength(1); });
  it('fly one at each target where a mission asks for it', () => expect(shots(true, false).sort()).toEqual([0, FIRST_MARK + 3]));
  it('never come at you two at a time, not even from two fighters', () => expect(shots(true, true)).toEqual([0]));
  it('keep the rest after a radar shot for each target alone', () => {
    for (const own of [true, false]) {
      const m = new Crowd(1, own); fly(m, 0.1); const marks: number[] = [];
      const at = [0, 3].map(i => jets(m)[i]);
      at.forEach((j, i) => { j.pos = v3(i * 30000, 6000, -60000); const b = m.fighters[i]; Object.assign(b, { pos: v3(i * 30000, 6000, -69000), vel: v3(0, 0, 260), up: v3(0, 1, 0), plan: 'attack' }); });
      for (let t = 0; t < 8; t += STEP) { m.time += STEP; for (const j of at) { const had = m.missiles.length; m['dart'](j, STEP, j.mark); if (m.missiles.length > had) marks.push(m.missiles.at(-1)!.target); } }
      expect(marks).toEqual(own ? at.map(j => j.mark) : [at[0].mark]);
    }
  });
});
