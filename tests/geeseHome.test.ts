import { describe, expect, it } from 'vitest';
import { gather, holding, marks } from '../src/cockpit/contacts';
import { len, v3 } from '../src/sim/math';
import { hold } from './heavyPilot';

describe('Wild Geese, once the bombers fly home', () => {
  it('keeps the chosen bomber on the displays, by radar and by eye', () => {
    // The first flight that is won with a bomber still on its way home.
    let r = hold('geese', 1, 'cadet');
    for (let seed = 2; seed < 6 && !(r.m.phase === 'home' && r.m.bears.some(b => !b.gone)); seed++) r = hold('geese', seed, 'cadet');
    const { m, s } = r, bear = m.bears.find(b => !b.gone)!, id = m.prize + bear.id;
    expect(m.phase).toBe('home');
    expect(m.pick(id)).toBe(true);
    s.pos = v3(bear.pos.x, bear.pos.y, bear.pos.z + 3000); s.onGround = false;
    for (const track of [null, { pos: { ...bear.pos }, vel: { ...bear.vel }, age: 0 }]) {
      m.radar.tracks[id] = track;
      const list = gather(m.radar, m.others(s), m.fix(s), m.selected, i => m.offers(i));
      expect(list.filter(q => q.id === id)).toHaveLength(1);
      expect(marks(list, null, false).framed).toMatchObject({ id, chosen: true, side: 'hostile' });
      // What the data window and the camera go by.
      expect(holding(m.fix(s))).toBe(true); expect(len(m.fix(s)!.vel)).toBeGreaterThan(100);
    }
  }, 120000);
});
