import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { F35 } from '../src/render/f35';
import { CORRIDOR_LEVELS, Corridor, SHORES } from '../src/sim/corridor';
import { STEP, createFlight } from '../src/sim/flight';
import { LEVELS, type Level } from '../src/sim/levels';
import { loadout } from '../src/sim/loadout';
import { PAIR } from '../src/sim/pair';
import { Sortie, briefing } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const levels = Object.keys(LEVELS) as Level[];
beforeAll(() => useRegion('lofoten'));
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** The mission without a pilot: the jet stands on the runway. */
function idle(seed: number, level: Level = 'pilot', seconds = 0, each?: (m: Corridor) => void) {
  const m = new Corridor(seed, undefined, level), s = createFlight('runway');
  for (let i = 0; i < seconds * 60 && m.phase === 'strike'; i++) { each?.(m); m.step(s, STEP); }
  return { m, s };
}

describe('the places', () => {
  it('are real: supplies on dry land 1.2 km from every mapped house, radars 700 m, the ship afloat', () => {
    const file = readFileSync('public/terrain/lofoten-houses.bin'), h = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const town = (JSON.parse(readFileSync('public/terrain/lofoten-map.json', 'utf8')) as { buildings?: number[][] }).buildings ?? [];
    const near = ([x, z]: [number, number]) => { let m = Infinity; for (let j = 0; j < h.length; j += 2) m = Math.min(m, Math.hypot((h[j] & 0x3ffff) - 1e5 - x, (h[j + 1] & 0x3ffff) - 1e5 - z)); for (const q of town) m = Math.min(m, Math.hypot(q[3] / 10 - x, q[4] / 10 - z)); return m; };
    for (const p of SHORES) {
      for (const d of p.dumps) { expect(near(d)).toBeGreaterThan(1200); expect(groundHeight(...d)).toBeGreaterThan(1); }
      for (const r of p.radars) { expect(near(r)).toBeGreaterThan(700); expect(groundHeight(...r)).toBeGreaterThan(1); }
      expect(near(p.ship)).toBeGreaterThan(700);
      for (let a = 0; a < 6; a += 0.7) expect(groundHeight(p.ship[0] + Math.sin(a) * 60, p.ship[1] + Math.cos(a) * 60)).toBeLessThanOrEqual(0);
      // You can wait for the F-35s without being shot at.
      for (const r of p.radars) expect(Math.hypot(r[0] - p.meet[0], r[1] - p.meet[1])).toBeGreaterThan(15000);
    }
  });
  it('hold what each level promises, on dry land', () => {
    for (const level of levels) for (let seed = 1; seed < 20; seed++) {
      const { m } = idle(seed, level), r = CORRIDOR_LEVELS[level], n = (w: string) => m.targets.filter(t => t.what === w).length;
      expect([n('dump'), n('gun'), n('ship'), m.up.length, n('radar')]).toEqual([r.dumps, r.guns, 1, r.radars, r.radars + r.sleepers + 1]);
      for (const t of m.targets) if (t.what !== 'ship') expect(groundHeight(t.pos.x, t.pos.z)).toBeGreaterThan(0.5);
    }
  });
});

describe('the F-35s', () => {
  it('look like the real size', () => {
    const s = new F35().size();
    expect(Math.abs(s.z - 15.7)).toBeLessThan(0.6);
    expect(Math.abs(s.x - 10.7)).toBeLessThan(0.15);
  });
  it('are two, with four radar hunters between them and no bombs', () => {
    const { m } = idle(1);
    expect(m.pair.jets.map(j => j.weapons)).toEqual([2, 2]);
  });
  it('go in without you after waiting, and open the corridor, but the supplies are your task', () => {
    let opened = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const { m } = idle(seed, 'pilot', 940);
      expect(m.pair.met).toBe(false);
      expect(m.dumps).toBe(m.total);
      expect(m.phase).toBe('strike');
      if (m.openedAt !== null) opened++;
    }
    expect(opened).toBeGreaterThan(4);
  }, 30000);
  it('never fly into the ground, and leave in the end', () => {
    for (let seed = 1; seed <= 6; seed++) {
      let low = Infinity;
      const { m } = idle(seed, 'pilot', 940, q => { for (const j of q.pair.jets) if (j.flying) low = Math.min(low, j.pos.y - Math.max(0, groundHeight(j.pos.x, j.pos.z))); });
      expect(low).toBeGreaterThan(60);
      expect(m.pair.stage).toBe('home');
    }
  }, 30000);
  it('can be lost, and then nobody opens the corridor for you', () => {
    const { m, s } = idle(3, 'pilot', 5);
    for (const j of m.pair.jets) for (let k = 0; k < 40 && !j.lost; k++) j.hit([...j.frame.plan.map(p => p.part)].filter(p => j.frame.harm(p, 1)), 0);
    for (let i = 0; i < 1200; i++) m.step(s, STEP);
    expect(m.lost).toBe(2);
    expect(m.wrecks.filter(w => w.kind === 'f35').length + m.log.filter(t => t.includes('was shot down')).length).toBeGreaterThanOrEqual(2);
    expect(m.status).toContain('No corridor');
    expect(m.hunt.targets.some(Boolean)).toBe(true);
  });
  it('are shown as friends, and can never be chosen as a target', () => {
    const { m, s } = idle(2, 'pilot', 3), f = m.others(s).filter(o => o.side === 'friend');
    expect(f.length).toBeGreaterThan(0);
    expect(m.targets.some(t => /falk/i.test(t.what))).toBe(false);
  });
});

describe('the corridor', () => {
  it('keeps Two back until it is open', () => {
    const { m } = idle(1);
    expect(m.hunt.targets.every(t => !t)).toBe(true);
    expect(m.hunt.none).toContain('not open yet');
    for (const t of m.up) { t.gone = true; t.radar = false; }
    m.step(createFlight('runway'), STEP);
    expect(m.open).toBe(true);
    expect(m.hunt.targets.some(Boolean)).toBe(true);
  });
  it('closes after the promised time, when a new radar arrives', () => {
    const s = createFlight('runway'), { m } = idle(4, 'cadet');
    for (const t of m.up) t.gone = true;
    m.step(s, STEP);
    const from = m.time;
    while (m.open) m.step(s, STEP);
    expect(Math.abs(m.time - from - CORRIDOR_LEVELS.cadet.stay)).toBeLessThan(1);
  });
  it('does not give a hidden radar away before it switches on', () => {
    for (let seed = 1; seed < 8; seed++) {
      const { m, s } = idle(seed, 'veteran'), hidden = m.targets.filter(t => t.asleep);
      expect(hidden.length).toBe(2);
      for (const t of hidden) { expect(m.others(s).some(o => o.id === t.id)).toBe(false); expect(m.pick(t.id)).toBe(false); }
    }
  });
  it('leads you to the meeting point first, out of every radar\'s reach', () => {
    const { m, s } = idle(1);
    expect(m.fix(s)?.name).toBe('MEET');
    for (const r of m.targets.filter(t => t.what === 'radar')) expect(apart(r.pos, m.pair.meet)).toBeGreaterThan(15000);
    m.next();
    expect(m.fix(s)?.name).not.toBe('MEET');
  });
  it('waits only as long as it says', () => {
    let waited = 0;
    idle(1, 'pilot', 700, m => { if (m.pair.stage === 'wait') waited += STEP; });
    expect(Math.abs(waited - PAIR.wait)).toBeLessThan(1);
  });
});

it('is briefed as an invented crisis, with the true numbers', () => {
  for (const level of levels) {
    const b = briefing({ kind: 'corridor', level }), text = JSON.stringify(b);
    expect(b.situation).toContain('Fictional scenario');
    expect(b.rules).toContain('far from any house');
    expect(text).not.toMatch(/undefined|NaN/);
  }
  expect(new Sortie({ kind: 'corridor', seed: 1, level: 'pilot', wing: true }, loadout(4, false, 'gbu')).mission).toBeInstanceOf(Corridor);
});
