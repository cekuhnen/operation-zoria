import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { type Mark } from '../src/sim/border';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { GHOST, GHOST_LEVELS, Ghost, RAILWAYS, cut, lay, lengthOf } from '../src/sim/ghost';
import { LEVELS, type Level } from '../src/sim/levels';
import { loadout } from '../src/sim/loadout';
import { fromHeadingPitch, len, v3 } from '../src/sim/math';
import { ROOM, planOf } from '../src/sim/plan';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const levels = Object.keys(LEVELS) as Level[], seeds = Array.from({ length: 40 }, (_, i) => i + 1);
beforeAll(() => useRegion('border'));
type Spot = [number, number];
const map = () => JSON.parse(readFileSync('public/terrain/border-map.json', 'utf8')) as { buildings?: number[][]; frontier: number[][]; roads: number[][] };
/** A jet that stands in the air at this place and looks north or south. */
function over(x: number, z: number, up: number, heading = 0): Flight {
  const s = createFlight('air');
  s.pos = v3(x, groundHeight(x, z) + up, z); s.vel = v3(Math.sin(heading) * 200, 0, -Math.cos(heading) * 200); s.att = fromHeadingPitch(heading, 0); s.flown = true;
  return s;
}
const wait = (m: Ghost, s: Flight, seconds: number) => { for (let i = 0; i < seconds * 60; i++) m.step(s, STEP); };
const engine = (m: Ghost) => m['engine'] as Mark;
/** Beside the railway, but as far from the train as possible. */
const elsewhere = (m: Ghost) => m.pieces.reduce((a, p) => Math.hypot(p.x - engine(m).pos.x, p.z - engine(m).pos.z) > Math.hypot(a.x - engine(m).pos.x, a.z - engine(m).pos.z) ? p : a);

describe('the railway', () => {
  it('is a real one in Russia, and the train is only ever where no house is near', () => {
    const file = readFileSync('public/terrain/border-houses.bin'), h = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer), all = map(), rails = all.roads.filter(r => r[0] === 3);
    const near = ([x, z]: Spot) => { let m = Infinity; for (let j = 0; j < h.length; j += 2) m = Math.min(m, Math.hypot((h[j] & 0x3ffff) - 1e5 - x, (h[j + 1] & 0x3ffff) - 1e5 - z)); for (const q of all.buildings ?? []) m = Math.min(m, Math.hypot(q[3] / 10 - x, q[4] / 10 - z)); return m; };
    const crossings = ([x, z]: Spot) => { let n = 0; for (const l of all.frontier) for (let i = 0; i + 3 < l.length; i += 2) { const [ax, az, bx, bz] = l.slice(i, i + 4), side = (px: number, pz: number) => x * pz - z * px, c = bx - ax, d = bz - az; if (Math.sign(side(ax, az)) !== Math.sign(side(bx, bz)) && Math.sign(c * (0 - az) - d * (0 - ax)) !== Math.sign(c * (z - az) - d * (x - ax))) n++; } return n; };
    const off = ([x, z]: Spot) => { let m = Infinity; for (const l of rails) for (let i = 1; i + 3 < l.length; i += 2) { const [ax, az, bx, bz] = l.slice(i, i + 4), q = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / q)); m = Math.min(m, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z)); } return m; };
    for (const { track, open } of RAILWAYS) {
      for (const p of track) { expect(off(p)).toBeLessThan(25); expect(crossings(p) % 2).toBe(1); }
      for (const [a, b] of open) for (let m = a; m <= b; m += 500) expect(near(cut(track, m, m + 1)[0]), String(m)).toBeGreaterThan(490);
    }
  }, 60000);
  it('hides the whole train in an open part, somewhere else for every seed', () => {
    const inside = (m: Ghost) => {
      // Where along the full line the train is
      const e = engine(m).pos, last = m['cars'].at(-1)!.pos;
      return RAILWAYS.some(({ track, open }) => [e, last].every(p => open.some(([a, b]) => { for (let q = a - 60; q <= b + 60; q += 25) { const [x, z] = cut(track, q, q + 1)[0]; if (Math.hypot(x - p.x, z - p.z) < 60) return true; } return false; })));
    };
    for (const level of levels) for (const seed of seeds.slice(0, 12)) { const m = new Ghost(seed, undefined, level); expect(inside(m), `${level} ${seed}`).toBe(true); }
    const places = new Set(seeds.map(n => { const p = engine(new Ghost(n)).pos; return `${Math.round(p.x / 2000)} ${Math.round(p.z / 2000)}`; }));
    expect(places.size).toBeGreaterThan(18);
    for (const level of levels) for (const seed of seeds) {
      const { course, line, other } = lay(seed, level), { spans } = GHOST_LEVELS[level], both = line ? [other.track, course.track] : [course.track, other.track];
      both.forEach((t, i) => { expect(lengthOf(t)).toBeGreaterThan(9900); expect(lengthOf(t)).toBeLessThanOrEqual(spans[i] + 1); });
      const [a] = cut(course.track, course.head, course.head + 1), [b] = cut(other.track, other.head, other.head + 1);
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThanOrEqual(GHOST.clear);
    }
  }, 60000);
  it('keeps the train there however long it drives', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const m = new Ghost(seed), far = over(0, 0, 300), from = m['road'][0];
      let most = 0;
      for (let i = 0; i < 1500 * 60; i++) { m['events'](far, STEP); m.time += STEP; most = Math.max(most, m['speed'][0]); }
      expect(m['road'][0], String(seed)).toBeLessThanOrEqual(m['last'] + 30);
      expect(m['road'][0]).toBeGreaterThanOrEqual(from);
      expect(most).toBeLessThan(GHOST.creep + 0.5);
    }
  }, 60000);
});

describe('what you know', () => {
  it('is only the railway, and not where the train is', () => {
    for (const seed of seeds.slice(0, 10)) {
      const m = new Ghost(seed), s = over(0, 0, 400), f = m.fix(s)!, near = m.pieces.map(p => Math.hypot(p.x - f.pos.x, p.z - f.pos.z));
      expect([f.source, f.name]).toEqual(['FLY TO', 'RAILWAY']);
      // It leads to the old sighting, or close to it.
      expect(Math.min(...near)).toBe(0); expect(Math.hypot(f.pos.x - m.clue!.pos.x, f.pos.z - m.clue!.pos.z)).toBeLessThan(m.clue!.reach);
      expect(m.others(s)).toEqual([]); expect(m.hunt.targets.some(Boolean)).toBe(false); expect(m.hunt.none).toContain('find');
      expect(m.stretch).toBe(m.pieces);
    }
  });
  it('grows when you look: one sight of a wagon shows the train', () => {
    const m = new Ghost(3), e = engine(m).pos, s = over(e.x, e.z + 3500, 900);
    wait(m, s, 3);
    expect(m.found).toBe(true); expect(m.finder).toBe('you'); expect(m.stretch).toBe(null);
    expect(m.fix(s)?.name).toBe('PANTSIR');
  });
  it('does not grow from far away, and pieces of the line are ticked off', () => {
    const m = new Ghost(3), p = elsewhere(m), s = over(p.x, p.z + 2500, 900);
    wait(m, s, 3);
    expect(m.found).toBe(false); expect(m.searched).toBeGreaterThan(0); expect(m.searched).toBeLessThan(0.7);
  });
  it('comes from Two as well, who searches from the other end', () => {
    // The train shoots back, so one flight may end with Two shot down.
    let two = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const run = new Sortie({ kind: 'ghost', seed, level: 'pilot', wing: true }, loadout(4, false, 'ag')), m = run.mission as unknown as Ghost, s = over(20000, -20000, 400);
      run.step(s, STEP);
      const order = run.orders(s).choices.find(c => c.order === 'search');
      expect(order?.can).toBe(true);
      run.give('search');
      expect(run.wing!.order).toBe('look');
      expect(m.sweep()!.open()).toBe(true);
      // Flying along the line for a while, Two comes across it, wherever you are.
      for (let i = 0; i < 480 * 60 && !m.found; i++) run.step(s, STEP);
      if (m.finder === 'two') two++;
    }
    expect(two).toBeGreaterThanOrEqual(5);
  }, 30000);
});

describe('the clues', () => {
  it('start with a sighting that may be the wrong train', () => {
    const real = seeds.filter(n => { const m = new Ghost(n), c = m.clue!, e = engine(m).pos; expect(m.circles).toHaveLength(1); return Math.hypot(e.x - c.pos.x, e.z - c.pos.z) < c.reach; });
    expect(real.length).toBeGreaterThan(5); expect(real.length).toBeLessThan(30);
  });
  it('come from its radio, but only high up, and then they are right', () => {
    const at = (up: number) => { const m = new Ghost(7), e = engine(m).pos, s = over(e.x, e.z + 13000, up); for (let i = 0; i < 360 * 20; i++) { m.time += 0.05; m['radioCall'](s, 0.05); } return { m, e }; };
    expect(at(60).m.heard).toBe(0);
    const { m, e } = at(1500);
    expect(m.heard).toBeGreaterThan(0); expect(m.clue!.radio).toBe(true);
    expect(Math.hypot(e.x - m.clue!.pos.x, e.z - m.clue!.pos.z)).toBeLessThan(m.clue!.reach);
    expect(m.calls.some(c => c.text.includes('radio call'))).toBe(true);
  });
  it('an old empty train is no find, and nobody has to look at it twice', () => {
    const m = new Ghost(3), p = m.empties[0].pos, s = over(p.x, p.z + 1500, 500);
    wait(m, s, 4);
    expect(m.emptied).toBe(true); expect(m.found).toBe(false); expect(m.phase).toBe('strike');
    expect(m['flying']().some((q, i) => q && m.empties.some(t => t.id === i))).toBe(false);
  });
});

describe('the launcher', () => {
  const near = (seed = 3) => { const m = new Ghost(seed), e = engine(m).pos; wait(m, over(e.x, e.z + 3500, 900), 3); expect(m.found).toBe(true); return m; };
  it('is under one of the sheets, and nobody knows which', () => {
    for (const level of levels) for (const seed of seeds.slice(0, 8)) {
      const m = new Ghost(seed, undefined, level), covered = m.cars.filter(c => c.what === 'launchcar' || c.what === 'sheetcar');
      expect(covered.filter(c => c === m.launcher)).toHaveLength(1); expect(covered.length).toBeGreaterThan(1);
      expect(new Set(covered.map(c => m['label'](c))).size).toBe(1); expect(covered.every(c => !c.known)).toBe(true);
    }
    const m = near(); expect(m.hunt.targets[m.launcher.id]).toBe(null);
    m['recognise'](m.launcher); expect(m.hunt.targets[m.launcher.id]).toBeTruthy();
  });
  it('is the last one left when all the others were lorries', () => {
    const m = near(); for (const c of m.cars.filter(c => c.what === 'sheetcar')) m['recognise'](c);
    expect(m.launcher.known).toBe(true);
  });
  it('is all that counts, and lorries hit by mistake cost points', () => {
    const m = near();
    for (const c of m.cars.filter(c => c !== m.launcher && c !== m.pantsir && c.what !== 'sheetcar')) m['lose'](c, 'test', 'missile');
    m['judge'](); expect(m.phase).toBe('strike'); expect(m.wasted).toBe(0);
    m['lose'](m.cars.find(c => c.what === 'sheetcar')!, 'test', 'missile'); expect(m.wasted).toBe(1);
    m['lose'](m.launcher, 'test', 'missile'); m['judge'](); expect(m.phase).toBe('home');
  });
});

describe('the Pantsir', () => {
  it('stays silent until you are close, then switches on and gives the train away', () => {
    const m = new Ghost(5), e = m.pantsir.pos, far = over(e.x, e.z + 14000, 1200);
    wait(m, far, 5);
    expect(m.awake).toBe(false); expect(m.silent).toBe(true); expect(m['alive']()[m.pantsir.id]?.emits).toBe(false);
    const s = over(e.x, e.z + 4000, 1000);
    wait(m, s, 6);
    expect(m.awake).toBe(true); expect(m.found).toBe(true); expect(m.silent).toBe(false);
    expect(m.log.some(l => l.includes('Pantsir'))).toBe(true);
  });
});

describe('searching for too long', () => {
  const slow = (up: number, level: Level = 'pilot') => {
    const m = new Ghost(2, undefined, level), p = elsewhere(m), s = over(p.x, p.z, up);
    let warned = 0, sent = 0;
    for (let t = 0; t < 700 && !sent; t++) { wait(m, s, 1); if (m.alarm === 'uneasy' && !warned) warned = t; if (m.sentAt !== null) sent = t; }
    return { m, s, warned, sent };
  };
  it('brings a warning first, then fighters from their own side', () => {
    for (const level of levels) {
      const { m, s, warned, sent } = slow(200, level), n = m.scramble.up.length;
      expect(warned).toBeGreaterThan(30); expect(sent).toBeGreaterThan(warned + 30);
      expect(n).toBe(LEVELS[level].foes);
      const f = m.scramble.up[0].pos;
      expect(Math.hypot(f.x, f.z)).toBeGreaterThan(Math.hypot(s.pos.x, s.pos.z)); expect(len(v3(f.x - s.pos.x, 0, f.z - s.pos.z))).toBeGreaterThan(20000);
      expect(m.calls.some(c => c.text.includes('searching for too long'))).toBe(true);
    }
  }, 60000);
  it('takes longer low down, and never happens to those who find the train', () => {
    expect(slow(200).sent).toBeGreaterThan(slow(2000).sent * 1.6);
    const m = new Ghost(3), e = engine(m).pos;
    wait(m, over(e.x, e.z + 3500, 900), 3); expect(m.found).toBe(true);
    const p = elsewhere(m); m['listen'](over(p.x, p.z, 2000), 5000);
    expect(m.sentAt).toBe(null);
  }, 60000);
  it('does not count on the way there', () => {
    const m = new Ghost(2); wait(m, over(0, 0, 2000), 60);
    expect(m.heed).toBe(0);
  });
  it('ends with help from the ground, which leaves less railway', () => {
    const { m, s } = slow(200); m.scramble.fighters.forEach(b => b.gone = 'left'); m.calls.length = 0;
    wait(m, s, GHOST.hint + 5);
    expect(m.hinted).toBe(true);
    expect(m.pieces.filter(p => !p.done).length * GHOST.piece).toBeLessThanOrEqual(GHOST.near * 2 + GHOST.piece);
    expect(m.calls.some(c => c.text.includes('beside the line'))).toBe(true);
  }, 60000);
});

describe('the words', () => {
  it('contain no broken numbers, and fit the displays', () => {
    for (const level of levels) for (const found of [false, true]) {
      const task = { kind: 'ghost' as const, seed: 6, level, wing: true }, run = new Sortie(task, loadout(4, false, 'ag')), m = run.mission as unknown as Ghost, e = engine(m).pos, s = found ? over(e.x, e.z + 3500, 900) : over(20000, -20000, 400);
      for (let i = 0; i < 400; i++) run.step(s, STEP);
      expect(m.found).toBe(found);
      const plan = planOf(run, s), b = briefing(task), r = run.report(s), all = JSON.stringify([plan, b, r.lines, r.facts, r.events, m.objective(s), m.alert(s), m.failure, timeLeft(task, loadout(4, false, 'ag')), run.radio.log]);
      expect(all).not.toMatch(/Infinity|NaN|undefined/);
      expect(plan.limit).toBe(null); expect(plan.steps.find(q => q.state === 'now')?.key).toBe(found ? 'pantsir' : 'find');
      for (const q of plan.steps) expect(q.text.length, q.text).toBeLessThanOrEqual(ROOM.step);
      for (const p of plan.parties) { expect(p.does.length, p.does).toBeLessThanOrEqual(ROOM.does); expect(p.name.length).toBeLessThanOrEqual(ROOM.name); }
      if (!found) expect(plan.parties.filter(p => p.name === 'TRAIN' || p.name === 'PANTSIR').every(p => p.pos === null)).toBe(true);
    }
  });
});
