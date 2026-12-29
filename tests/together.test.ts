import { beforeAll, describe, expect, it } from 'vitest';
import { len, v3 } from '../src/sim/math';
import type { Json } from '../src/sim/shared';
import { Partner } from '../src/sim/partner';
import { BAD, GOOD, friends } from './friends';
import { useRegion } from './heights';

const off = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => len(v3(a.x - b.x, a.y - b.y, a.z - b.z));
const up = (seed: number, line = GOOD) => { const w = friends('duel', seed, 'pilot', line); w.airborne(v3(6000, 3000, 0), v3(200, 0, -80)); return w; };
const run = (w: ReturnType<typeof friends>, seconds: number) => { for (let t = 0; t < seconds * 60; t++) w.tick(); };
beforeAll(() => useRegion('carpathians'));

describe('two players in one flight', () => {
  it('stand side by side on the runway, each where the other sees them', () => {
    const { sides: [a, b] } = friends('duel', 1, 'pilot');
    expect(off(a.s.pos, b.s.pos)).toBeGreaterThan(12);
    expect(off(a.link.partner.pos, b.s.pos)).toBeLessThan(2);
    expect(off(b.link.partner.pos, a.s.pos)).toBeLessThan(2);
    expect([a.run.wings.map(w => w.who.name), b.run.wings.map(w => w.who.name)]).toEqual([['Two'], ['Lead']]);
  });
  it('see each other close to the right place, also on a poor line', () => {
    for (const line of [GOOD, BAD]) {
      const w = up(3, line), [a, b] = w.sides;
      let jets = 0, foes = 0;
      for (let t = 0; t < 60 * 45; t++) {
        w.tick();
        if (t < 120) continue;
        jets = Math.max(jets, off(a.link.partner.pos, b.s.pos), off(b.link.partner.pos, a.s.pos));
        a.m.fighters.forEach((f, i) => { if (!f.gone && !b.m.fighters[i].gone) foes = Math.max(foes, off(f.pos, b.m.fighters[i].pos)); });
      }
      expect(jets).toBeLessThan(line === GOOD ? 15 : 45);
      expect(foes).toBeLessThan(line === GOOD ? 15 : 45);
    }
  }, 30000);
  it('needs little of the line', () => {
    const w = up(1); run(w, 40);
    expect(w.sent.bytes / w.now() / 2).toBeLessThan(12000);
    expect(w.sent.most).toBeLessThan(16000);
  }, 20000);
  it('watches the friend after losing the own jet, and both lose when both are down', () => {
    const w = up(2), [a, b] = w.sides; run(w, 5);
    b.s.pos.y = -100; run(w, 1);
    expect([b.out, a.link.partner.down, b.m.phase]).toEqual([true, true, 'defend']);
    // The one who watches still sees the fight that the other one flies.
    const was = b.m.time; run(w, 5);
    expect(b.m.time).toBeGreaterThan(was + 4);
    expect(off(b.link.partner.pos, a.s.pos)).toBeLessThan(15);
    a.s.pos.y = -100; run(w, 1);
    expect([a.m.phase, b.m.phase]).toEqual(['failed', 'failed']);
    expect(b.run.report(b.s).headline).toMatch(/^Mission lost/);
  }, 20000);
  it('goes on with the computer in the other jet when the line breaks', () => {
    const w = up(4), [a, b] = w.sides; run(w, 5);
    const at = b.link.partner.pos;
    for (const q of w.sides) q.link.close();
    for (const q of w.sides) { expect(q.run.wings.some(x => x instanceof Partner)).toBe(false); expect(q.m.wings).toEqual(q.run.wings); }
    expect(off(b.run.wings[0].pos, at)).toBeLessThan(1);
    const foe = { ...b.m.fighters[0].pos }; run(w, 5);
    expect(off(b.m.fighters[0].pos, foe)).toBeGreaterThan(300);
    expect(a.m.time).toBeGreaterThan(9);
  }, 20000);
  it('is not upset by messages that make no sense', () => {
    const w = up(5), [a, b] = w.sides; run(w, 2);
    const odd = [null, 0, 'x', [], {}, [[]], [null, null], -1e308, [1e308, 1e308, 1e308], { a: [1] }, ['a', 'b', 'c', 'd', 'e', 'f', 'g']] as unknown as Json[];
    const names = ['-known', '-jet', '-body', '-wing2', '-hull2', 'mission', 'fighter0', 'frame0', 'stock0', 'ally', 'fighter99', '__proto__', 'constructor'];
    for (const q of [a, b]) {
      for (const tag of ['=', 'b', 'm', 'l', 'x', 'h', 'd', 'c', 'n', 'v', '?']) for (const x of odd) for (const y of odd) expect(() => q.link.take(['s', 0, 1, [[tag, x, y, x, y, x, y, x, y, x, y, x, y, x]]])).not.toThrow();
      for (const n of names) for (const x of odd) expect(() => q.link.take(['s', 0, 1, [['=', n, x], ['=', n, [x, x, x, x, x, x, x]]]])).not.toThrow();
      for (const x of odd) for (const y of odd) expect(() => { q.link.take(['f', 0, 1e6, x, y, x, y, x, y] as Json); q.link.take(['f', 0, 1e6, 1, 1, x, y, [y, x, [x, y]], [[2, x]]] as Json); q.link.take([x, y]); }).not.toThrow();
    }
    expect(() => run(w, 3)).not.toThrow();
    for (const q of [a, b]) { expect(Number.isFinite(q.s.pos.x + q.link.partner.pos.x + q.m.fighters[0].pos.x)).toBe(true); expect(({} as Record<string, unknown>).polluted).toBeUndefined(); }
  }, 20000);
});
