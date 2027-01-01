import { beforeAll, describe, expect, it } from 'vitest';
import { Bridge } from '../src/sim/bridge';
import { STEP, createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { GUN } from '../src/sim/weapons';
import { useRegion } from './heights';

beforeAll(() => useRegion('border'));
/** The bridge is cut and both bombs of Two are gone. You circle high nearby, and the guns and radars are silent. */
function after(seed = 1, left: Record<string, number> = { arm: 2, gbu: 0 }) {
  const run = new Sortie({ kind: 'bridge', seed, level: 'pilot', wing: true }, loadout(4)), m = run.mission as Bridge, s = createFlight('air'), two = run.wing!, b = m.bridge.pos;
  Object.assign(s, { flown: true, onGround: false, pos: v3(b.x, 2500, b.z + 6000), vel: v3(0, 0, -200) });
  two.pos = v3(s.pos.x - 62, 2500, s.pos.z + 12); two.vel = { ...s.vel }; two.load(left);
  m.prepare(300);
  for (const t of m.targets) if (t.radar || t.what === 'gun' || t.what === 'flak') t.gone = true;
  m['lose'](m.bridge, 'cannon', 'missile');
  m.targets.forEach(t => m['spotted'].add(t.id));
  let low = Infinity;
  const fly = (seconds: number, until = () => false) => { for (let i = 0; i < seconds * 60 && !until(); i++) { const a = i / 1500; s.vel = v3(Math.cos(a) * 200, 0, Math.sin(a) * 200); s.pos = v3(s.pos.x + s.vel.x * STEP, 2500, s.pos.z + s.vel.z * STEP); run.step(s, STEP); low = Math.min(low, two.pos.y - groundHeight(two.pos.x, two.pos.z)); } return low; };
  const said = (words: string) => run.radio.log.some(l => l.text.includes(words));
  return { run, m, s, two, fly, said, lorry: () => m.targets.find(t => t.what === 'lorry' && !t.gone && m.offers(t.id))!, choice: (o: string) => run.orders(s).choices.find(c => c.order === o)! };
}

describe('the trucks, once the bridge is down', () => {
  it('can be given to Two, freely or one by one, with only radar hunters left', () => {
    const { run, m, two, fly, said, lorry, choice } = after();
    fly(1); m.pick(lorry().id);
    expect(m.phase).toBe('home');
    expect(choice('attack')).toMatchObject({ can: true }); expect(choice('target')).toMatchObject({ can: true });
    run.give('target'); expect(two.order).toBe('target'); expect(said('Going for your target with the cannon')).toBe(true);
  });
  it('burn under its cannon, and it stays clear of the ground', () => {
    const log: string[] = [];
    for (let seed = 1; seed <= 6; seed++) {
      const { run, m, two, fly } = after(seed);
      fly(1); run.give('attack');
      const was = m.shot.wing, low = fly(300, () => two.order !== 'attack');
      log.push(`${seed}: ${m.shot.wing - was} trucks, ${GUN.rounds - two.rounds} rounds, low ${low.toFixed(0)}, ${m.time.toFixed(0)} s, ${two.order} ${two.hurt} ${two.kills}`);
      expect(two.down).toBe(false); expect(low, log.join('\n')).toBeGreaterThan(40);
      expect(two.left.arm).toBe(2); expect(m.shot.wing - was, log.join('\n')).toBeGreaterThanOrEqual(2);
    }
  }, 60000);
  it('get its bombs first if it still has any', () => {
    const { run, m, two, fly } = after(1, { gbu: 2, arm: 2 });
    fly(1); run.give('attack'); fly(120, () => !two.left.gbu);
    expect(two.left.gbu).toBe(0); expect(m.weapons.flying.length + m.shot.wing).toBeGreaterThan(0); expect(two.rounds).toBe(GUN.rounds);
  });
  it('are left alone before that: the bridge comes first', () => {
    const run = new Sortie({ kind: 'bridge', seed: 1, level: 'pilot', wing: true }, loadout(4)), m = run.mission as Bridge;
    m.targets.forEach(t => m['spotted'].add(t.id)); m.prepare(300);
    expect(m.hunt.targets.flatMap((t, i) => t ? [m.targets[i].what] : [])).toEqual(['bridge']);
  });
});
