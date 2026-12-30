import { describe, expect, it } from 'vitest';
import { len } from '../src/sim/math';
import { AIRFIELD, REGIONS, ROAD, type Region, groundHeight, onStrip, useBase } from '../src/sim/terrain';
import { useRegion } from './heights';
import { guided } from './talkdownPilot';

const RAD = Math.PI / 180;
/** Metres from the runway, the direction from it, and the way the jet points. */
const FROM = [[25000, 20, 200], [15000, 100, 0], [3000, 270, 90], [28000, 180, 0], [8000, 250, 300], [500, 0, 180], [20000, 300, 120]];
const start = (x: number, z: number, heading: number) => ({ x, z, heading, y: Math.max(1500, groundHeight(x, z) + 900) });

describe('a pilot who only listens to the tower', () => {
  for (const id of Object.keys(REGIONS) as Region['id'][]) it(`comes home from everywhere: ${id}`, () => {
    useRegion(id);
    for (const [d, b, h] of FROM) {
      const q = guided(start(Math.sin(b * RAD) * d, -Math.cos(b * RAD) * d, h)), name = `${d} ${b} ${h}`;
      expect(q.s.crashed, name).toBeNull(); expect(q.s.onGround, name).toBe(true); expect(len(q.s.vel), name).toBe(0);
      expect(Math.abs(q.s.pos.x), name).toBeLessThan(10); expect(q.s.touchdown, name).toBeLessThan(3);
      expect(q.rounds, name).toBe(0); expect(q.minutes, name).toBeLessThan(8); expect(q.lowest, name).toBeGreaterThan(200);
      expect(q.tower.broken, name).toEqual([]); expect(q.tower.guide, name).toBeNull();
      // It talks, but not all the time.
      expect(q.calls.length, name).toBeLessThan(q.minutes * 6);
      const said = q.calls.map(c => c.text).join('\n');
      for (const word of [/heading \d{3}/, /feet/, /150 knots/, /Wheels down now/, /You are down/]) expect(said, name).toMatch(word);
    }
  });
  it('lands on the road, and with a heavy jet', () => {
    useRegion('lapland'); useBase(ROAD);
    const q = guided(start(ROAD.x + 9000, ROAD.z + 3000, 90));
    expect(q.s.crashed).toBeNull(); expect(q.s.onGround).toBe(true); expect(Math.abs(onStrip(ROAD, q.s.pos.x, q.s.pos.z).right)).toBeLessThan(10);
    useBase(AIRFIELD); useRegion('gotland');
    const h = guided({ ...start(9000, 16000, 0), mass: 1.25 });
    expect(h.s.crashed).toBeNull(); expect(h.s.onGround).toBe(true); expect(h.calls.map(c => c.text).join()).toMatch(/1(65|70) knots/);
  });
});
