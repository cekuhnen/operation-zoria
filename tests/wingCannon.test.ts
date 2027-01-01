import { beforeAll, describe, expect, it } from 'vitest';
import { BearHunt } from '../src/sim/bearHunt';
import { STEP, createFlight } from '../src/sim/flight';
import type { WildGeese } from '../src/sim/geese';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { planOf } from '../src/sim/plan';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { GUN } from '../src/sim/weapons';
import { useRegion } from './heights';

beforeAll(() => useRegion('lofoten'));
/** Over the sea with empty rails, and `n` cruise missiles on their way to the airfield. Nobody shoots at you. */
function dry(n = 1, seed = 1, kind: 'geese' | 'bear' = 'geese') {
  const run = new Sortie({ kind, seed, level: 'pilot', wing: true }, loadout(4)), m = run.mission as WildGeese, s = createFlight('air');
  Object.assign(s, { flown: true, onGround: false, pos: v3(-6000, 1500, -14000), vel: v3(0, 0, -200) });
  run.wings.forEach(w => { w.pos = v3(s.pos.x + w.who.side * 62, 1500, s.pos.z + 12); w.vel = { ...s.vel }; w.missiles = 0; });
  const send = (k: number) => m['send']('cruise', v3(-9000 + k * 2500, 400, -26000 - k * 1500), v3(0, 0, 195), 0);
  if (kind === 'geese') for (let k = 0; k < n; k++) send(k);
  let low = Infinity;
  const fly = (seconds: number, until = () => false) => { for (let i = 0; i < seconds * 60 && !until(); i++) { s.pos.x += Math.cos(i / 1200) * 200 * STEP; s.pos.z += Math.sin(i / 1200) * 200 * STEP; m.missiles.forEach(q => { q.target = -1; }); run.step(s, STEP); for (const w of run.wings) low = Math.min(low, w.pos.y - Math.max(0, groundHeight(w.pos.x, w.pos.z))); } return low; };
  const said = (words: string) => run.radio.log.some(l => l.text.includes(words));
  return { run, m, s, fly, send, said, two: run.wings[0], choice: (o: string) => run.orders(s).choices.find(c => c.order === o)! };
}

describe('a wingman without missiles', () => {
  it('shoots a cruise missile down with the cannon, on your word', () => {
    let down = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { run, m, fly, two, said } = dry(1, seed);
      run.wings.splice(1); m.wings.splice(1);
      fly(1); expect(two.order).toBe('join'); expect(two.rounds).toBe(GUN.rounds);
      run.give('attack'); expect(two.order).toBe('attack');
      expect(fly(110, () => !!m.flyers[0].gone)).toBeGreaterThan(25);
      if (m.flyers[0].gone === 'shot') { down++; expect(m.stopped.wing).toBe(1); expect(two.kills).toBe(1); fly(4); expect(said('with the cannon')).toBe(true); }
      expect(two.rounds).toBeLessThan(GUN.rounds); expect(m.weapons.rounds).toBe(GUN.rounds);
    }
    expect(down).toBeGreaterThanOrEqual(4);
  }, 60000);
  it('offers it once, and the menu and the plan say what is left', () => {
    const { run, m, s, fly, send, said, choice } = dry(0);
    fly(3); expect(said('still have my cannon')).toBe(false);
    expect(choice('attack')).toMatchObject({ can: false, note: 'Only the cannon left, for cruise missiles' });
    expect(planOf(run, s).parties[0].what).toContain('only the cannon left');
    send(0); m.pick(m.first); fly(3);
    expect(said('still have my cannon')).toBe(true); expect(choice('attack').can).toBe(true); expect(choice('target').can).toBe(true); expect(choice('cover').can).toBe(false);
    expect(run.orders(s).state).toContain('No missiles left, but the cannon');
  });
  it('goes on with the cannon after its last missile, also when the target is gone before that arrives', () => {
    const { run, m, fly, two, said } = dry(0);
    two.missiles = 1; Object.assign(m.bears[1].body.pos, v3(two.pos.x, 1500, two.pos.z - 9000));
    run.give('attack'); fly(40, () => !two.missiles); expect(two.missiles).toBe(0);
    m.bears[1].gone = 'left'; m['send']('cruise', v3(-9000, 400, -26000), v3(0, 0, 195), 0);
    fly(60, () => said('Going on with the cannon')); expect(said('Going on with the cannon')).toBe(true); expect(two.order).toBe('attack');
    fly(1); expect(two.target).toBeGreaterThanOrEqual(m.first);
  });
  it('leaves bombers and fighters alone, unless you give it one as your target', () => {
    const { run, m, two, choice } = dry(1);
    m.pick(m.prize); expect(choice('target').can).toBe(true); expect(two.order).toBe('join');
    run.give('target'); expect(two.order).toBe('target');
    expect(m.hunt.gun!(m.prize)).toBe(false); expect(m.hunt.gun!(0)).toBe(false); expect(m.hunt.gun!(m.first)).toBe(true);
  });
  it('comes back once the cannon is empty too', () => {
    const { run, fly, two, said } = dry(1);
    run.give('attack'); two.rounds = 0; fly(2); expect(two.order).toBe('join'); expect(said('Rails and cannon are empty')).toBe(true);
  });
  it('sends two of them after different ones', () => {
    const { run, fly } = dry(2); run.give('attack'); fly(1);
    expect(new Set(run.wings.map(w => w.target)).size).toBe(2);
  });
  it('has nothing for the cannon where no cruise missile flies', () => {
    const run = new Sortie({ kind: 'duel', seed: 1, level: 'pilot', wing: true }, loadout(4)), s = createFlight('air'); run.wing!.missiles = 0;
    expect(run.orders(s).choices.find(c => c.order === 'attack')).toMatchObject({ can: false, note: 'No missiles left' });
  });
  it('may use it against what the lone bomber launches', () => {
    const { m } = dry(0, 1, 'bear'), b = m as unknown as BearHunt; expect(b).toBeInstanceOf(BearHunt);
    expect(b.hunt.gun!(b.prize)).toBe(false); expect(b.hunt.gun!(b.prize + 1)).toBe(true);
  });
});
