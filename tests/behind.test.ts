import { beforeAll, describe, expect, it } from 'vitest';
import { sourceWord } from '../src/cockpit/contacts';
import { STEP, createFlight } from '../src/sim/flight';
import { groundHeight } from '../src/sim/terrain';
import { lookThrough } from '../src/sim/lens';
import { loadout } from '../src/sim/loadout';
import { fromHeadingPitch, v3 } from '../src/sim/math';
import { Raid } from '../src/sim/raid';
import { Strike } from '../src/sim/strike';
import { Weapons } from '../src/sim/weapons';
import { scouted } from './scouted';
import { useRegion } from './heights';

const still = v3();
/** Over the middle of the map at 3 km, heading north. */
const jet = (heading = 0) => { const s = createFlight('air'); s.pos = v3(0, 3000, 0); s.att = fromHeadingPitch(heading, 0); return s; };

describe('targets behind the jet', () => {
  beforeAll(() => useRegion('carpathians'));

  /** Drones all round: 0 ahead, 1 behind, 2 to the right, 3 ahead to the left, the rest behind. */
  const round = () => {
    const m = new Raid(1, loadout(4), 'pilot'), at = [v3(0, 3000, -9000), v3(0, 3000, 2000), v3(4000, 3000, 0), v3(-3000, 3000, -8000)];
    m.drones.forEach((d, i) => { d.pos = at[i] ?? v3(i * 10, 3000, 5000); });
    m.radar.tracks = m.drones.map(() => null);
    return m;
  };
  it('come last with Q, after those ahead and to the side, and none is left out', () => {
    const m = round(), seen = [0];
    m.pick(0);
    for (let i = 1; i < m.drones.length; i++) { m.next(jet()); seen.push(m.selected); }
    expect(seen.slice(0, 3)).toEqual([0, 3, 2]);
    expect(new Set(seen).size).toBe(m.drones.length);
  });
  it('do so whichever way you fly', () => {
    const m = round();
    m.pick(2); m.next(jet(Math.PI));
    expect(m.drones[m.selected].pos.z).toBeGreaterThan(0);
  });
  it('are in the usual order on the ground, where the way you point means nothing', () => {
    const m = round(), s = jet(); s.onGround = true;
    m.pick(0); m.next(s);
    expect(m.selected).toBe(1);
  });

  /** Launchers 0 and 1 the same way off, ahead and behind. */
  const field = () => {
    const m = scouted(new Strike(1)), s = jet(), main = m.sites.filter(t => t.what === 'launcher');
    for (const t of m.sites) if (!main.includes(t)) t.pos = v3(40000, 0, 40000);
    main.forEach((t, i) => { const z = [6000, -7000][i] ?? 60000; t.pos = v3(0, groundHeight(0, z), z); });
    return { m, s, main };
  };
  it('are not what the game chooses when an equal one lies ahead', () => {
    const { m, s, main } = field();
    m.selected = -1;
    expect(m['best'](s)).toBe(main[1].id);
  });
  it('are still chosen when they are the goal and only something smaller lies ahead', () => {
    const { m, s, main } = field(), minor = m.sites.find(t => t.what === 'depot' || t.radar)!;
    for (const t of main.slice(1)) t.gone = true;
    minor.pos = v3(0, groundHeight(0, -6000), -6000); m.selected = -1;
    expect(m['best'](s)).toBe(main[0].id);
  });
  it('stay chosen if you chose them yourself', () => {
    const { m, s, main } = field();
    m.pick(main[0].id);
    for (let i = 0; i < 60; i++) m.step(s, STEP);
    expect(m.selected).toBe(main[0].id);
  });

  it('read KNOWN on the ground, but VISUAL in the air, and only where the camera cannot look either', () => {
    const s = jet(), low = (z: number) => v3(0, groundHeight(0, z), z), word = (z: number) => sourceWord({ source: 'VISUAL', pos: low(z), vel: still }, s);
    expect([word(-4000), word(9000)]).toEqual(['VISUAL', 'KNOWN']);
    expect(lookThrough(s, low(9000), 30).blind).toBe('BEHIND YOU');
    expect(sourceWord({ source: 'VISUAL', pos: v3(0, 3000, 4000), vel: v3(0, 0, -200) }, s)).toBe('VISUAL');
    expect(sourceWord({ source: 'RADAR', pos: low(9000), vel: still }, s)).toBe('RADAR');
  });
  it('make the weapon say TURN BACK on the ground, and leave fighters as they were', () => {
    const w = new Weapons(loadout(4, false, 'gbu')), s = jet(); s.vel = v3(0, 0, -200);
    w.choose('gbu');
    const say = (z: number) => w.status(s, { pos: v3(0, 200, z), vel: still, is: 'ground' }, 0);
    expect([say(30000), say(-30000)]).toEqual(['TURN BACK', 'TOO FAR']);
    const a = new Weapons(loadout(4));
    expect([a.status(s, { pos: v3(0, 3000, 9000), vel: still }, 0), a.status(s, { pos: v3(0, 3000, 3000), vel: still }, 0)]).toEqual(['TOO FAR', 'TURN']);
  });
});
