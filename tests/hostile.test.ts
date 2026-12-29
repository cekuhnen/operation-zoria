import { beforeAll, describe, expect, it } from 'vitest';
import { ahead, allies, gather } from '../src/cockpit/contacts';
import { BearHunt } from '../src/sim/bearHunt';
import { STEP, createFlight } from '../src/sim/flight';
import { WildGeese } from '../src/sim/geese';
import { loadout } from '../src/sim/loadout';
import { fromHeadingPitch, v3 } from '../src/sim/math';
import { planOf } from '../src/sim/plan';
import { Sortie } from '../src/sim/sortie';
import { useRegion } from './heights';

beforeAll(() => useRegion('lofoten'));
/** You follow the first bomber, this far behind it, for some seconds. The fighters and your allies stay out of it. */
function follow(m: WildGeese, range: number, seconds: number, search: 'wide' | 'narrow' | 'silent' = 'wide') {
  const s = createFlight('air'), b = m.bears[0], v = b.vel, k = Math.hypot(v.x, v.z), way = v3(v.x / k, 0, v.z / k);
  m.cover.jets.forEach(j => { j.lost = true; }); m.radar.search = search; m.pick(m.prize);
  for (let i = 0; i < seconds * 60; i++) {
    for (const f of m.fighters) f.gone = 'left';
    s.pos = v3(b.pos.x - way.x * range, b.pos.y, b.pos.z - way.z * range); s.vel = { ...b.vel }; s.att = fromHeadingPitch(Math.atan2(way.x, -way.z), 0); s.onGround = false; s.crashed = null;
    m.damage.repair(); m.step(s, STEP);
  }
  return m.fix(s)!;
}

describe('a contact that is hostile, but of no known type', () => {
  it('is an enemy you may fire at from the start', () => {
    for (const m of [new WildGeese(1), new BearHunt(1)]) {
      const s = createFlight('air'); m.pick(m.prize);
      expect(m.fix(s)).toMatchObject({ name: 'HOSTILE', side: 'hostile' }); m.step(s, STEP); expect(m.weapons.doubt).toBe(false);
      expect(m.others(s).filter(o => o.side === 'hostile').every(o => o.name === 'HOSTILE')).toBe(true);
    }
  });
  it('gets its name when radar, camera or eyes can read it, and not before', () => {
    expect(follow(new WildGeese(1), 60000, 8).name).toBe('HOSTILE');
    expect(follow(new WildGeese(1), 20000, 8).name).toBe('HOSTILE');
    expect(follow(new WildGeese(1), 20000, 12, 'narrow').name).toBe('TU-95');
    expect(follow(new WildGeese(1), 13000, 12).name).toBe('TU-95');
    expect(follow(new WildGeese(1), 2200, 2, 'silent').name).toBe('TU-95');
  });
  it('is named by the jets you fly with, once they are near', () => {
    const m = new WildGeese(1), s = createFlight('air'); m.pick(m.prize);
    m['spotters'].forEach(p => expect(['Two', 'Falk']).toContain(p.who));
    const j = m.cover.jets[0]; j.pos = v3(m.bears[0].pos.x, m.bears[0].pos.y, m.bears[0].pos.z + 9000);
    expect(j.flying).toBe(true); m['readType'](s, STEP);
    expect(m.fix(s)!.name).toBe('TU-95'); expect(m.news).toBe('Falk has identified it: a Tu-95');
  });
  it('is a cruise missile at once when it comes off the bomber', () => {
    const m = new BearHunt(1), s = createFlight('air'); m['release'](); m.pick(m.prize + 1);
    expect(m.fix(s)!.name).toBe('CRUISE');
  });
});

describe('finding your own side', () => {
  it('lists your wingmen and each group once, under the name from the plan, and no places', () => {
    const run = new Sortie({ kind: 'geese', seed: 2, level: 'pilot', wing: true }, loadout(4)), s = createFlight('air'), m = run.mission as WildGeese;
    const list = allies(run.wings, m.others(s), planOf(run, s).parties);
    expect(list.map(a => a.name)).toEqual(['TWO', 'THREE', 'FALK']); expect(list[2].live).toBe(true); expect(list[2].pos).toEqual(m.cover.jets[0].pos);
  });
  it('knows troops from the plan alone, and never an enemy', () => {
    const list = allies([], [{ name: 'HOSTILE', side: 'hostile', pos: v3(), vel: v3() }], [{ name: 'TROOPS', pos: v3(5), side: 'friend' }, { name: 'FALK', pos: null, side: 'friend' }, { name: 'GUNS', pos: v3(), side: 'enemy' }]);
    expect(list).toEqual([{ name: 'TROOPS', pos: v3(5), vel: v3(), live: false }]);
  });
  it('never offers a friend as a target ahead of the nose', () => {
    const s = createFlight('air'); s.pos = v3(); s.att = fromHeadingPitch(0, 0);
    expect(ahead(s, gather({ tracks: [] }, [{ id: 3, name: 'GRIPEN', side: 'friend', pos: v3(0, 0, -4000), vel: v3() }], null, 0))).toBeNull();
  });
});
