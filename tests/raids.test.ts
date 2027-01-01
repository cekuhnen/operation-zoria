import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { Earthworks } from '../src/render/earthworks';
import { Freight } from '../src/render/freight';
import { type Mark, TELL } from '../src/sim/border';
import { CAMPS, COMMAND_LEVELS, Command, NOTICE, RADIO, SMOKE } from '../src/sim/command';
import { DEPOTS, DEPOT_LEVELS, Depot, HIDDEN } from '../src/sim/depot';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { LEVELS, type Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { fromHeadingPitch, v3 } from '../src/sim/math';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { LINES, TRAIN, TRAIN_LEVELS, Train } from '../src/sim/train';
import { useRegion } from './heights';

const levels = Object.keys(LEVELS) as Level[], KINDS = ['depot', 'train', 'command'] as const;
beforeAll(() => useRegion('border'));
type Spot = [number, number];
/** A real hit by one weapon in the middle of a target. */
const hit = (m: Depot | Train | Command, t: Mark, kind: 'gbu' | 'mk' | 'ag' | 'sdb' | 'ffar', wing = false) => (m as Depot)['wound']({ target: t.id, by: 'missile', kind, pos: { ...t.pos }, off: v3(), way: v3(0, -1, 0), wing } as never);
/** A jet that stands in the air at this place and looks at the target. */
function hover(t: Mark, flat: number, up: number): Flight {
  const s = createFlight('air');
  s.pos = v3(t.pos.x, t.pos.y + up, t.pos.z + flat); s.vel = v3(0, 0, -200); s.att = fromHeadingPitch(0, 0); s.flown = true;
  return s;
}
const wait = (m: Depot | Train | Command, s: Flight, seconds: number) => { for (let i = 0; i < seconds * 60; i++) m.step(s, STEP); };

describe('the places', () => {
  it('lie on Russian land, far from every mapped house', () => {
    const file = readFileSync('public/terrain/border-houses.bin'), h = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const map = JSON.parse(readFileSync('public/terrain/border-map.json', 'utf8')) as { buildings?: number[][]; frontier: number[][] };
    const near = ([x, z]: Spot) => { let m = Infinity; for (let j = 0; j < h.length; j += 2) m = Math.min(m, Math.hypot((h[j] & 0x3ffff) - 1e5 - x, (h[j + 1] & 0x3ffff) - 1e5 - z)); for (const q of map.buildings ?? []) m = Math.min(m, Math.hypot(q[3] / 10 - x, q[4] / 10 - z)); return m; };
    // Straight from the airfield in Ukraine, the border is crossed an odd number of times.
    const crossings = ([x, z]: Spot) => { let n = 0; for (const l of map.frontier) for (let i = 0; i + 3 < l.length; i += 2) { const [ax, az, bx, bz] = l.slice(i, i + 4), side = (px: number, pz: number) => x * pz - z * px, c = (bx - ax), d = (bz - az); if (Math.sign(side(ax, az)) !== Math.sign(side(bx, bz)) && Math.sign(c * (0 - az) - d * (0 - ax)) !== Math.sign(c * (z - az) - d * (x - ax))) n++; } return n; };
    for (const p of DEPOTS) { expect(near(p.at)).toBeGreaterThan(1900); expect(crossings(p.at) % 2).toBe(1); }
    for (const p of CAMPS) for (const { at: [x, z] } of p.hides) { const c: Spot = [x, z]; expect(near(c)).toBeGreaterThan(1200); expect(crossings(c) % 2).toBe(1); }
    for (const l of LINES) for (const [i, p] of l.track.entries()) if (i % 3 === 0) { expect(near(p)).toBeGreaterThan(490); expect(crossings(p) % 2).toBe(1); }
    for (const r of [...DEPOTS, ...CAMPS, ...LINES].flatMap(p => p.radars).concat(CAMPS.flatMap(p => p.hides.flatMap(h => h.guns)))) expect(near(r)).toBeGreaterThan(490);
  }, 60000);
  it('run the train on the real railway of the map', () => {
    const rails = (JSON.parse(readFileSync('public/terrain/border-map.json', 'utf8')) as { roads: number[][] }).roads.filter(r => r[0] === 3);
    const off = ([x, z]: Spot) => { let m = Infinity; for (const l of rails) for (let i = 1; i + 3 < l.length; i += 2) { const [ax, az, bx, bz] = l.slice(i, i + 4), q = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / q)); m = Math.min(m, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z)); } return m; };
    for (const l of LINES) for (const [i, p] of l.track.entries()) if (i % 5 === 0) expect(off(p)).toBeLessThan(25);
  });
  it('are filled as each level promises, and differ from seed to seed', () => {
    for (const level of levels) for (let seed = 1; seed < 12; seed++) {
      const n = (m: { targets: Mark[] }, w: string) => m.targets.filter(t => t.what === w).length, d = new Depot(seed, undefined, level), t = new Train(seed, undefined, level), c = new Command(seed, undefined, level);
      const D = DEPOT_LEVELS[level], T = TRAIN_LEVELS[level], C = COMMAND_LEVELS[level];
      expect([n(d, 'bay'), d.standing, n(d, 'gun'), n(d, 'radar'), d.lorries.length]).toEqual([D.bays, D.full, D.guns, D.radars, D.full + D.bait]);
      expect([t.cars.length, n(t, 'radar'), n(t, 'dummy')]).toEqual([T.cars.length + 1, T.radars, T.cars.filter(q => q === 'dummy').length]);
      expect([n(c, 'post'), n(c, 'post') + n(c, 'camp'), n(c, 'gun'), n(c, 'radar')]).toEqual([1, 1 + C.old, C.guns, C.radars]);
      for (const m of [d, t, c]) m.targets.forEach((q, i) => expect(q.id).toBe(i));
      // The whole train is on the open stretch from the start.
      expect(Math.min(...t.road)).toBeGreaterThan(0);
    }
    expect(new Set(Array.from({ length: 8 }, (_, i) => [...new Depot(i + 1).full].sort().join())).size).toBeGreaterThan(3);
  });
});

describe('what you know', () => {
  it('starts with nothing, and Two will not bomb by guesswork', () => {
    for (const m of [new Depot(1), new Command(1)]) {
      const ids = m.hunt.targets.flatMap((t, i) => t ? [m.targets[i].what] : []);
      expect(ids).not.toContain('bay'); expect(ids).not.toContain('post'); expect(ids).not.toContain('camp');
      expect(m.hunt.none).toBeTruthy();
    }
  });
  it('comes from the camera within its range, and not from further away', () => {
    const m = new Depot(2), t = m.targets[0], far = hover(t, TELL.camera + 1500, 900);
    m['watch'](far, 0.2); expect(m.pick(t.id)).toBe(true); m['watch'](far, 5); expect(t.known).toBe(false);
    const s = hover(t, TELL.camera - 800, 900);
    m['watch'](s, HIDDEN.time - 0.1); expect(t.known).toBe(false);
    m['watch'](s, 0.2); expect(t.known).toBe(true);
    expect(m.targets.filter(q => q.known && q.what === 'bay').length).toBe(1);
  });
  it('does not call something a wooden tank before you have looked', () => {
    const m = new Train(1), w = m.targets.find(t => t.what === 'dummy')!, real = m.targets.find(t => t.what === 'flatcar')!;
    expect(m['label'](w)).toBe(m['label'](real));
    m['recognise'](w); m['recognise'](real);
    expect(m['label'](w)).toBe('WOODEN'); expect(m['label'](real)).toBe('ARMOUR');
  });
});

describe('the depot', () => {
  it('hides its bays on the real edge of a wood, on level dry ground, each with a track that leads to a real road', () => {
    const cover = gunzipSync(readFileSync('public/terrain/border-cover.bin')), kind = (x: number, z: number) => cover[Math.floor((z + 1e5) / 25) * 8000 + Math.floor((x + 1e5) / 25)] >> 5;
    const roads = (JSON.parse(readFileSync('public/terrain/border-map.json', 'utf8')) as { roads: number[][] }).roads.filter(r => r[0] < 3);
    const off = ([x, z]: readonly [number, number]) => { let m = Infinity; for (const l of roads) for (let i = 1; i + 3 < l.length; i += 2) { const [ax, az, bx, bz] = l.slice(i, i + 4), q = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / q)); m = Math.min(m, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z)); } return m; };
    for (const p of DEPOTS) {
      expect(p.bays.length).toBe(10);
      for (const [x, z, h] of p.bays) {
        expect(kind(x, z)).not.toBe(1); expect([[25, 0], [-25, 0], [0, 25], [0, -25]].some(([a, b]) => kind(x + a, z + b) === 1)).toBe(true);
        // It opens away from the trees, and a track passes its mouth.
        expect(kind(x + Math.sin(h) * 30, z - Math.cos(h) * 30)).not.toBe(1);
        expect(Math.min(...p.tracks.flat().map(q => Math.hypot(q[0] - x, q[1] - z)))).toBeLessThan(60);
        expect(Math.min(...p.bays.filter(q => q[0] !== x || q[1] !== z).map(q => Math.hypot(q[0] - x, q[1] - z)))).toBeGreaterThan(90);
      }
      expect(Math.min(...p.tracks.flatMap(t => [t[0], t.at(-1)!]).map(off))).toBeLessThan(30);
    }
  });
  it('lies somewhere in the circle on the map, its crane and tents clear of every bay, and the tents by the trees', () => {
    const cover = gunzipSync(readFileSync('public/terrain/border-cover.bin')), wooded = (x: number, z: number) => cover[Math.floor((z + 1e5) / 25) * 8000 + Math.floor((x + 1e5) / 25)] >> 5 === 1;
    for (let seed = 1; seed < 20; seed++) {
      const m = new Depot(seed, undefined, 'veteran');
      for (const t of m.targets.filter(q => q.what === 'bay')) { expect(Math.hypot(t.pos.x - m.site.x, t.pos.z - m.site.z)).toBeLessThan(HIDDEN.reach); for (const p of [...m.props, ...m.targets.filter(q => q.what === 'gun')]) expect(Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z)).toBeGreaterThan(18); }
      const camp = m.props.find(p => p.kind === 'shelters')!.pos; expect([-2, -1, 0, 1, 2].some(a => [-2, -1, 0, 1, 2].some(b => wooded(camp.x + a * 25, camp.z + b * 25)))).toBe(true);
    }
  });
  it('wants the camera check before an attack, and eyes alone do not do it', () => {
    const m = new Depot(2), t = m.targets[0], close = hover(t, 1500, 400);
    m['watch'](close, 0.2); m.pick(m.targets[1].id); m['watch'](close, 10); expect(t.known).toBe(false);
    m.pick(t.id); expect(m.launch(close)).toMatch(/Not checked yet/); expect(m.check(close)).toMatchObject({ word: 'CHECK', closer: 0 });
    m['watch'](close, HIDDEN.time / 2); expect(m.check(close)!.share).toBeCloseTo(0.5);
    m['watch'](close, HIDDEN.time); expect(m.check(close)!.word).toBe(m.full.has(t.id) ? 'FULL' : 'EMPTY'); expect(m.launch(close)).not.toMatch(/Not checked/);
    const far = new Depot(2), s = hover(far.targets[0], TELL.camera + 1000, 900); far['watch'](s, 0.2); far.pick(0); expect(far.check(s)!.closer).toBeGreaterThan(900);
  });
  it('needs one heavy bomb or two missiles for a bay, and cannon and rockets do nothing', () => {
    const m = new Depot(1), [a, b, c] = m.targets;
    hit(m, a, 'gbu'); expect(a.gone).toBe(true);
    hit(m, b, 'ag'); expect(b.gone).toBe(false); hit(m, b, 'ag'); expect(b.gone).toBe(true);
    for (let i = 0; i < 40; i++) hit(m, c, 'ffar');
    m['wound']({ target: c.id, by: 'gun', pos: { ...c.pos }, off: v3(), way: v3(0, 0, -1) } as never);
    expect(c.gone).toBe(false);
  });
  it('goes on exploding after a full bay is hit, and hurts whoever is too close', () => {
    const m = new Depot(1), t = m.targets[[...m.full][0]], near = hover(t, 0, 150);
    hit(m, t, 'gbu'); m.step(near, STEP);
    expect(m.exploding).toBe(true); expect(m.struck).toBeGreaterThan(0);
    const q = new Depot(1), u = q.targets[[...q.full][0]], far = hover(u, 3000, 300);
    hit(q, u, 'gbu'); q.step(far, STEP);
    expect(q.damage.kept).toBe(1);
  });
  it('sometimes sets off the next full bay, never all of them every time', () => {
    let chained = 0, all = 0;
    for (let seed = 1; seed <= 30; seed++) { const m = new Depot(seed), s = createFlight('runway'); hit(m, m.targets[[...m.full][0]], 'gbu'); wait(m, s, 25); chained += m.chained; if (!m.standing) all++; }
    expect(chained).toBeGreaterThan(4); expect(all).toBeLessThan(20);
  }, 30000);
  it('counts bombs on empty bays', () => { const m = new Depot(1); hit(m, m.targets.find(t => t.what === 'bay' && !m.full.has(t.id))!, 'gbu'); expect(m.wasted).toBe(1); expect(m.standing).toBe(3); });
  it('have no time limit at the depot and the command post', () => { for (const m of [new Depot(1), new Command(1)]) { const s = createFlight('runway'); wait(m, s, 1800); expect(m.phase).toBe('strike'); expect(m.objective(s) + m.alert(s)).not.toMatch(/Infinity|NaN/); } }, 30000);
});

describe('the train', () => {
  it('follows the line to the town in the promised time', () => {
    const m = new Train(1), s = createFlight('runway');
    wait(m, s, 60);
    expect(Math.abs(m.left - (TRAIN_LEVELS.pilot.time - 60))).toBeLessThan(2);
    for (let i = 1; i < m.cars.length; i++) expect(Math.hypot(m.cars[i].pos.x - m.cars[i - 1].pos.x, m.cars[i].pos.z - m.cars[i - 1].pos.z)).toBeLessThan(TRAIN.first + 0.2);
    for (const c of m.cars) expect(c.pos.y - groundHeight(c.pos.x, c.pos.z)).toBeLessThan(5);
  });
  it('stops without its engine, and then a second one comes', () => {
    const m = new Train(2), s = createFlight('runway');
    m['lose'](m.engine, 'test'); wait(m, s, 40);
    expect(m.speed.every(v => v < 0.1)).toBe(true); expect(m.stoppedAt).not.toBeNull();
    expect(Math.abs(m.left - (TRAIN_LEVELS.pilot.relief - 40))).toBeLessThan(2);
    m.left = 0; wait(m, s, TRAIN_LEVELS.pilot.relief - 38);
    expect(m.phase).toBe('failed');
  }, 60000);
  it('loses what hangs behind a destroyed wagon, while the rest rolls on', () => {
    const m = new Train(3), s = createFlight('runway'), i = m.cars.findIndex((c, k) => k > 3 && c.what === 'flatcar');
    m['lose'](m.cars[i], 'test'); wait(m, s, 30);
    m.cars.forEach((c, k) => { if (!c.gone) expect(m.speed[k] > 10, `${k}`).toBe(k < i); });
  });
  it('is won with enough of the load, and wooden tanks do not count', () => {
    const m = new Train(1), s = createFlight('runway');
    m['lose'](m.targets.find(t => t.what === 'dummy')!, 'test'); expect(m.burnt).toBe(0); expect(m.wasted).toBe(1);
    for (const t of m.cars.filter(c => c.what === 'flatcar' || c.what === 'boxcar').slice(0, m.rules.need)) m['lose'](t, 'test');
    m.step(s, STEP); expect(m.phase).toBe('home');
  });
});

describe('the command post', () => {
  it('hides on the real edge of a wood, on level dry ground, with a track from a real road and open ground for its guns', () => {
    const cover = gunzipSync(readFileSync('public/terrain/border-cover.bin')), kind = (x: number, z: number) => cover[Math.floor((z + 1e5) / 25) * 8000 + Math.floor((x + 1e5) / 25)] >> 5;
    const roads = (JSON.parse(readFileSync('public/terrain/border-map.json', 'utf8')) as { roads: number[][] }).roads.filter(r => r[0] < 3);
    const off = ([x, z]: Spot) => { let m = Infinity; for (const l of roads) for (let i = 1; i + 3 < l.length; i += 2) { const [ax, az, bx, bz] = l.slice(i, i + 4), q = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / q)); m = Math.min(m, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z)); } return m; };
    for (const p of CAMPS) {
      expect(p.hides.length).toBe(9);
      for (const { at: [x, z, h], track, guns } of p.hides) {
        const to = (f: number, s: number) => kind(x + Math.sin(h) * f + Math.cos(h) * s, z - Math.cos(h) * f + Math.sin(h) * s);
        expect(to(0, 0)).not.toBe(1); for (const s of [-22, 0, 22]) expect(to(-28, s)).toBe(1); for (const f of [18, 60, 160]) expect(to(f, 0)).not.toBe(1);
        expect(Math.hypot(track[0][0] - x, track[0][1] - z)).toBeLessThan(20); expect(off(track.at(-1)!)).toBeLessThan(30);
        expect(track.filter(q => kind(...q) === 1 && off(q) > 40).length).toBeLessThanOrEqual(1);
        expect(guns.length).toBe(2); for (const g of guns) expect(kind(...g)).not.toBe(1);
        expect(Math.min(...p.hides.filter(q => q.at[0] !== x || q.at[1] !== z).map(q => Math.hypot(q.at[0] - x, q.at[1] - z)))).toBeGreaterThan(480);
      }
    }
  });
  it('lies somewhere in the circle, and every camp has a track that joins the others or a road', () => {
    for (let seed = 1; seed < 25; seed++) {
      const m = new Command(seed, undefined, 'veteran'), c = m.circle, ends = m.tracks.flat();
      expect(Math.hypot(m.post.pos.x - c.pos.x, m.post.pos.z - c.pos.z)).toBeLessThan(c.reach);
      for (const t of m.camps) expect(Math.min(...ends.map(q => Math.hypot(q[0] - t.pos.x, q[1] - t.pos.z)))).toBeLessThan(20);
      expect(m.tracks.length).toBeGreaterThanOrEqual(m.camps.length); expect(m.tracks.length).toBeLessThanOrEqual(m.camps.length * 2 + m.rules.tracks);
    }
  });
  it('is soft: one bomb, one missile or a burst of rockets is enough, and a few rockets are not', () => {
    for (const kind of ['mk', 'gbu', 'ag'] as const) { const m = new Command(1); hit(m, m.post, kind); expect(m.post.gone, kind).toBe(true); expect(m.unclear).toBe(true); expect(m.phase).toBe('strike'); }
    const m = new Command(1); let n = 0; while (!m.post.gone && n < 30) { hit(m, m.post, 'ffar'); n++; }
    expect(n).toBeGreaterThan(3); expect(n).toBeLessThan(10);
  });
  it('is only finished when you have seen it, after the smoke', () => {
    const m = new Command(1), h = m.post.heading, s = hover(m.post, 0, 0); s.pos = v3(m.post.pos.x + Math.sin(h) * 1900, m.post.pos.y + 600, m.post.pos.z - Math.cos(h) * 1900); s.att = fromHeadingPitch(h + Math.PI, 0);
    m['watch'](s, 0.2); hit(m, m.post, 'mk'); expect(m.pick(m.post.id)).toBe(true);
    m['watch'](s, 5); expect(m.confirmed).toBe(false);
    m.time += SMOKE + 1; m['watch'](s, 2); expect(m.confirmed).toBe(true); expect(m.looks).toBe(1);
  });
  it('keeps what you have found on the map, by name, wherever you turn', () => {
    const m = new Command(3, undefined, 'veteran'), s = hover(m.post, 0, 0), old = m.camps.find(t => t !== m.post)!; s.pos = v3(m.post.pos.x + Math.sin(m.post.heading) * 1900, m.post.pos.y + 600, m.post.pos.z - Math.cos(m.post.heading) * 1900); s.att = fromHeadingPitch(m.post.heading + Math.PI, 0);
    expect(m.places).toEqual([]); expect(m.circles.length).toBe(1);
    m['watch'](s, 0.2); expect(m.places.find(p => p.pos.x === m.post.pos.x)).toMatchObject({ name: 'CAMP?', over: false });
    m['recognise'](m.post); expect(m.places.find(p => p.pos.x === m.post.pos.x)).toMatchObject({ name: 'POST', over: false }); expect(m.circles).toEqual([]);
    // Far away and facing the other way, it is still there and can be chosen.
    const away = hover(m.post, 30000, 900); away.att = fromHeadingPitch(Math.PI, 0);
    expect(m.pick(m.post.id)).toBe(true); expect(m.fix(away)).toMatchObject({ name: 'POST', found: true });
    m['recognise'](old); expect(m.places.find(p => p.pos.x === old.pos.x)).toMatchObject({ name: 'EMPTY', over: true });
    hit(m, m.post, 'mk'); m['recognise'](m.post); expect(m.places.find(p => p.pos.x === m.post.pos.x)).toMatchObject({ name: 'DESTROYED', over: true });
  });
  it('shows only a search area until you have found something', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const m = new Command(seed), ground = createFlight('runway'), far = hover(m.post, 45000, 900);
      wait(m, ground, 2); wait(m, far, 0.5);
      for (const s of [ground, far]) {
        expect(m.fix(s)).toMatchObject({ source: 'FLY TO', name: 'AREA' }); expect(m.others(s)).toEqual([]);
        expect(m.radar.tracks.some(Boolean)).toBe(false); expect(m.hunt.targets.some(Boolean)).toBe(false);
        m.next(s); expect(m.selected).toBe(-1); expect(m.pick(m.post.id)).toBe(false);
      }
    }
  });
  it('is not recognised before you have noticed it, however near it is', () => {
    const m = new Command(1), h = m.post.heading, s = hover(m.post, 0, 0); s.pos = v3(m.post.pos.x - Math.sin(h) * 1200, m.post.pos.y + 300, m.post.pos.z + Math.cos(h) * 1200); s.att = fromHeadingPitch(h, 0);
    for (let i = 0; i < 50; i++) m['watch'](s, 0.2);
    expect(m.located(m.post)).toBe(false); expect(m.post.known).toBe(false);
  });
  it('is noticed late, later still from behind the wood, and never behind you', () => {
    const at = (m: Command, far: number, turn = 0) => { const h = m.post.heading, k = far < 0 ? -1 : 1, s = hover(m.post, 0, 0); s.pos = v3(m.post.pos.x + Math.sin(h) * far, m.post.pos.y + Math.abs(far) * 0.3, m.post.pos.z - Math.cos(h) * far); s.att = fromHeadingPitch(h + (k > 0 ? Math.PI : 0) + turn, 0); return s; };
    const sees = (far: number, turn = 0) => { const m = new Command(1); m['watch'](at(m, far, turn), 0.2); return m.located(m.post); };
    expect(sees(NOTICE.eyes * 0.9)).toBe(true); expect(sees(NOTICE.eyes * 1.05)).toBe(false); expect(sees(NOTICE.eyes * 0.9, Math.PI)).toBe(false);
    expect(sees(-NOTICE.eyes * 0.9)).toBe(false); expect(sees(-NOTICE.eyes * 0.35)).toBe(true);
  });
  it('gives itself away by radio to whoever is high enough, and always lies inside the circle', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const m = new Command(seed), low = hover(m.post, 15000, 60), high = hover(m.post, 15000, 1500);
      for (let i = 0; i < 600; i++) { m.time += 0.1; m['events'](low, 0.1); }
      expect(m.reach).toBe(RADIO.wide);
      for (let i = 0; i < 1500; i++) { m.time += 0.1; m['events'](high, 0.1); const c = m.circle; expect(Math.hypot(c.pos.x - m.post.pos.x, c.pos.z - m.post.pos.z)).toBeLessThan(c.reach); }
      // From far away it stays vague.
      expect(m.reach).toBeLessThan(2050); expect(m.reach).toBeGreaterThan(1900);
    }
  });
});

describe('around the raids', () => {
  it('are briefed with true numbers, as military targets only', () => {
    for (const kind of KINDS) for (const level of levels) {
      const b = briefing({ kind, level }), text = JSON.stringify(b);
      expect(text).not.toMatch(/undefined|NaN|\bno (gun|radar)/);
      expect(b.rules).toMatch(/house|town/);
    }
  });
  it('can start with every suggested loadout, and end with 100 points at most', () => {
    for (const kind of KINDS) for (const p of PRESETS[kind]!) {
      const run = new Sortie({ kind, seed: 1, level: 'pilot', wing: true }, { rails: [...p.rails], pod: false }), m = run.mission as Depot | Train | Command, s = createFlight('runway');
      expect(timeLeft({ kind, seed: 1, level: 'pilot' }, { rails: [...p.rails], pod: false })).not.toMatch(/undefined|NaN/);
      for (const t of m.targets) if (t.what !== 'dummy' && t.what !== 'camp' && !(m instanceof Depot && t.what === 'bay' && !m.full.has(t.id))) { t.known = true; t.gone = true; }
      if (m instanceof Command) m.confirmed = true;
      m.phase = 'done';
      const d = run.report(s), sum = d.lines.reduce((n, l) => n + l.points, 0);
      expect(d.success, kind).toBe(true); expect(sum, kind).toBeGreaterThan(80); expect(sum, kind).toBeLessThanOrEqual(100);
      expect(JSON.stringify(d)).not.toMatch(/undefined|NaN/);
    }
  });
  it('look the right size, and a wooden tank differs from a real one', () => {
    const size = (g: { group: import('three').Group }) => { let n = 0, z = 0; g.group.traverse(o => { const q = (o as import('three').Mesh).geometry; if (q) { q.computeBoundingBox(); n += q.getAttribute('position').count; z = Math.max(z, q.boundingBox!.max.z - q.boundingBox!.min.z); } }); return { n, z }; };
    const loco = size(new Freight('locomotive')), box = size(new Freight('boxcar'));
    expect(loco.z).toBeGreaterThan(16); expect(loco.z).toBeLessThan(19); expect(box.z).toBeLessThan(TRAIN.gap);
    expect(size(new Freight('flatcar')).n).not.toBe(size(new Freight('dummycar')).n);
    for (const w of ['bunker', 'fullbunker', 'post', 'camp'] as const) expect(size(new Earthworks(w)).n).toBeGreaterThan(500);
  });
});
