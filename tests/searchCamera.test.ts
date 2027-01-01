import { beforeAll, describe, expect, it } from 'vitest';
import { forTouch } from '../src/input/wording';
import { Earthworks } from '../src/render/earthworks';
import { Lukewarm } from '../src/render/lukewarm';
import { CIRCLE, CircleHold } from '../src/sim/circleHold';
import { COMMAND_LEVELS, Command, HUNT, type Warm } from '../src/sim/command';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { fromHeadingPitch, len, v3 } from '../src/sim/math';
import { FINDER, SearchCamera } from '../src/sim/searchCamera';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const stick = (): Controls => ({ pitch: 0, roll: 0, yaw: 0, throttle: 0.6, burner: false, brake: false, gear: false });
function air(x: number, z: number, up: number, heading = 0, speed = 190, load?: Flight['load']): Flight {
  const s = createFlight('air');
  s.pos = v3(x, Math.max(0, groundHeight(x, z)) + up, z); s.att = fromHeadingPitch(heading, 0.03); s.vel = v3(Math.sin(heading) * speed, 0, -Math.cos(heading) * speed); s.load = load;
  return s;
}
/** Seen from the open side of a place, or from behind it. */
const from = (t: { pos: { x: number; y: number; z: number }; heading: number }, far: number, up: number) => { const s = air(0, 0, 500); s.pos = v3(t.pos.x + Math.sin(t.heading) * far, t.pos.y + up, t.pos.z - Math.cos(t.heading) * far); s.att = fromHeadingPitch(t.heading + (far > 0 ? Math.PI : 0), 0); s.vel = v3(0, 0, -200); return s; };

describe('the circle', () => {
  for (const region of ['border', 'carpathians'] as const) it(`holds height and speed and comes round to where it began, light or heavy, in ${region}`, () => {
    useRegion(region);
    for (const load of [undefined, { mass: 1.35, drag: 0.6 }]) for (const spot of [v3(50000, 0, -30000), v3(-50000, 0, -30000)]) {
      const s = air(region === 'border' ? 40000 : 0, region === 'border' ? -30000 : 30000, 2500, 0, 190, load), ring = new CircleHold(), c = stick();
      expect(ring.start(s, spot)).toBe(''); expect(ring.side).toBe(spot.x > s.pos.x ? 1 : -1);
      const y = ring.height, from = { ...s.pos }, lap = 2 * Math.PI * ring.radius / ring.speed; let near = Infinity, off = 0, slow = Infinity;
      for (let t = 0; t < lap * 1.15; t += STEP) { ring.steer(s, c, STEP); step(s, c); if (t > 20) { off = Math.max(off, Math.abs(s.pos.y - Math.max(y, ring['floor']))); slow = Math.min(slow, len(s.vel)); } if (t > lap * 0.8) near = Math.min(near, Math.hypot(s.pos.x - from.x, s.pos.z - from.z)); }
      expect(s.crashed).toBeNull(); expect(off).toBeLessThan(60); expect(slow).toBeGreaterThan(175); expect(near).toBeLessThan(ring.radius * 0.35);
    }
  });
  it('climbs away from ground that is too close, and never hits a mountain', () => {
    useRegion('carpathians');
    for (let k = 0; k < 12; k++) {
      const s = air(-6000 + k * 2300, 34000 + k * 900, 320, k), ring = new CircleHold(), c = stick(); ring.start(s);
      let low = Infinity;
      for (let t = 0; t < 240; t += STEP) { ring.steer(s, c, STEP); step(s, c); low = Math.min(low, s.pos.y - groundHeight(s.pos.x, s.pos.z)); }
      expect(s.crashed, `place ${k}`).toBeNull(); expect(low, `place ${k}`).toBeGreaterThan(60);
    }
  });
  it('goes on turning the way you turn, and recovers from a wild start', () => {
    useRegion('border');
    const s = air(40000, -30000, 3000); s.att = fromHeadingPitch(0.4, -0.3); const r = 1.9 / 2; s.att = { ...s.att, z: Math.sin(r), w: Math.cos(r), x: 0, y: 0 };
    const ring = new CircleHold(), c = stick(); ring.start(s, v3(90000, 0, -30000)); expect(ring.side).toBe(-1); expect(ring.bank).toBeLessThanOrEqual(CIRCLE.most);
    for (let t = 0; t < 60; t += STEP) { ring.steer(s, c, STEP); step(s, c); }
    expect(s.crashed).toBeNull(); expect(Math.abs(s.pos.y - ring.height)).toBeLessThan(80); expect(axes(s.att).right.y).toBeGreaterThan(0.2);
  });
  it('needs a flying jet with its gear in', () => { const ring = new CircleHold(); expect(ring.start(createFlight('runway'))).toMatch(/air/); const s = air(0, 0, 900); s.gear = true; expect(ring.start(s)).toMatch(/gear/); expect(ring.on).toBe(false); });
});

describe('the camera in your hands', () => {
  beforeAll(() => useRegion('border'));
  it('stays on its spot while you fly, and moves the way you push it', () => {
    const s = air(42000, -30000, 2000), cam = new SearchCamera(); cam.open(v3(42000, 0, -40000));
    const a = { ...cam.at! }; s.pos.x += 3000; cam.slew(s, 0, 0, 1); expect(cam.at).toEqual(a); s.pos.x -= 3000;
    for (let i = 0; i < 30; i++) cam.slew(s, 1, 0, STEP); expect(cam.at!.x).toBeGreaterThan(a.x + 50); expect(Math.abs(cam.at!.z - a.z)).toBeLessThan(120);
    const b = { ...cam.at! }; for (let i = 0; i < 30; i++) cam.slew(s, 0, 1, STEP); expect(cam.at!.z).toBeLessThan(b.z - 100);
    expect(cam.at!.y).toBeCloseTo(Math.max(0, groundHeight(cam.at!.x, cam.at!.z)), 3);
  });
  it('moves slower the closer it looks, and zooms only so far', () => {
    const s = air(42000, -30000, 2000), go = (zooms: number) => { const cam = new SearchCamera(); cam.open(v3(42000, 0, -38000)); for (let i = 0; i < zooms; i++) cam.zoom(1); const x = cam.at!.x; for (let i = 0; i < 30; i++) cam.slew(s, 1, 0, STEP); return cam.at!.x - x; };
    expect(go(2)).toBeLessThan(go(0) * 0.4);
    const cam = new SearchCamera(); let n = 0; while (cam.zoom(1)) n++; expect(n).toBe(FINDER.zooms.length - 1 - FINDER.first); expect(cam.zoom(1)).toBe(false);
  });
  it('never leaves the ground, however long you push it to the horizon', () => {
    const s = air(42000, -30000, 800), cam = new SearchCamera(); cam.open(v3(42000, 0, -36000));
    for (let i = 0; i < 1200; i++) cam.slew(s, 0.4, 1, STEP);
    expect(cam.range(s)).toBeLessThan(21000); expect(Number.isFinite(cam.at!.x + cam.at!.y + cam.at!.z)).toBe(true);
  });
  it('goes to what you touch in the picture, and knows where a place lies in it', () => {
    const s = air(42000, -30000, 2500), cam = new SearchCamera(); cam.open(v3(42000, 0, -37000));
    const p = v3(42090, groundHeight(42090, -37060), -37060), at = cam.place(s, p, 1.7)!; expect(at[0]).toBeGreaterThan(0); expect(at[1]).toBeGreaterThan(0);
    cam.point(s, at[0], at[1], 1.7); expect(Math.hypot(cam.at!.x - p.x, cam.at!.z - p.z)).toBeLessThan(25);
    expect(cam.place(s, v3(42000, 200, -20000), 1.7)).toBeNull();
  });
});

describe('searching for the command post', () => {
  beforeAll(() => useRegion('border'));
  const watch = (m: Command, s: Flight, seconds: number) => { for (let i = 0; i < seconds * 10; i++) m['watch'](s, 0.1); };
  it('points nothing out: however close you fly, a camp is only found when you mark it', () => {
    const m = new Command(1), s = from(m.post, 1200, 300); watch(m, s, 10);
    expect(m.places).toEqual([]); expect(m.located(m.post)).toBe(false);
  });
  it('says the same about a camp and about a rock, until the camera has looked', () => {
    for (let seed = 1; seed < 12; seed++) {
      const m = new Command(seed, undefined, 'veteran'); expect(m.warm.length).toBe(3);
      const says = [m.post, ...m.warm].map(q => m.mark({ ...q.pos })); expect(new Set(says).size).toBe(1);
      expect(m.places.map(p => p.name)).toEqual(['CAMP?', 'CAMP?', 'CAMP?', 'CAMP?']); expect(m.mark(m.post.pos)).toBe('Already marked'); expect(m.mark(m.warm[0].pos)).toBe('Already marked');
      // Nor does the map or a target chosen for you give it away.
      const s = from(m.post, 12000, 2500); m.camera = v3(0, 0, 0); for (let i = 0; i < 60; i++) m.step(s, STEP); expect(m.selected).toBe(-1); expect(m.others(s).filter(o => o.name === 'CAMP?')).toEqual([]); expect(m.fix(s)!.name).toBe('CAMP?');
    }
  });
  it('tells what a marked place is once the camera has rested on it, from its range', () => {
    for (const [far, known] of [[5500, true], [7000, false]] as const) {
      const m = new Command(2), s = from(m.post, far, 1500); m.mark(m.post.pos); m.camera = { ...m.post.pos }; watch(m, s, 3);
      expect(m.post.known).toBe(known); expect(m.check(s)).toMatchObject(known ? { word: 'POST' } : { word: 'CHECK' }); if (!known) expect(m.check(s)!.closer).toBeGreaterThan(500);
    }
    // Looking somewhere else, it learns nothing.
    const m = new Command(2), s = from(m.post, 5000, 1500); m.mark(m.post.pos); m.camera = v3(m.post.pos.x + 400, m.post.pos.y, m.post.pos.z); watch(m, s, 5); expect(m.post.known).toBe(false);
  });
  it('cannot look through the wood from behind, unless it looks down steeply', () => {
    for (const [up, known] of [[1200, false], [4200, true]] as const) { const m = new Command(3), s = from(m.post, -3500, up); m.mark(m.post.pos); m.camera = { ...m.post.pos }; expect(m.check(s)!.word).toBe(known ? 'CHECK' : 'TREES IN THE WAY'); watch(m, s, 3); expect(m.post.known).toBe(known); }
  });
  it('names each false trail, and a mark on nothing', () => {
    const names: Record<Warm, string> = { rock: 'ROCK', deer: 'DEER', burnt: 'WRECK' };
    for (let seed = 1; seed < 8; seed++) for (const k of [0, 1, 2, 3]) {
      const m = new Command(seed, undefined, 'veteran'), q = m.warm[k], at = q?.pos ?? m.circle.pos, s = from({ pos: at, heading: 1 }, 3000, 2500);
      m.mark({ ...at }); m.camera = { ...at }; watch(m, s, 3);
      expect(m.places).toMatchObject([{ name: q ? names[q.what] : 'NOTHING', over: true }]); expect(m.news).not.toBe(''); expect(m.fix(s)!.name).toBe('AREA');
    }
  });
  it('keeps every false trail away from every camp, and as many as the level says', () => {
    for (const level of Object.keys(COMMAND_LEVELS) as Level[]) for (let seed = 1; seed < 40; seed++) {
      const m = new Command(seed, undefined, level); expect(m.warm.length).toBe(COMMAND_LEVELS[level].warm);
      for (const q of m.warm) for (const t of [...m.camps, ...m.warm.filter(o => o !== q)]) expect(Math.hypot(q.pos.x - t.pos.x, q.pos.z - t.pos.z)).toBeGreaterThan(HUNT.near * 2);
    }
  });
});

describe('the heat picture', () => {
  const warmth = (o: { group: import('three').Object3D }) => { const out: number[] = []; o.group.traverse(c => { const m = (c as import('three').Mesh).material as import('three').Material | undefined; if (m && !c.userData.spark) out.push(m.userData.warmth ?? -1); }); return out; };
  it('shows a working post warm, a deserted camp cold, and false trails somewhere in between', () => {
    const post = warmth(new Earthworks('post')), camp = warmth(new Earthworks('camp'));
    expect(Math.max(...post)).toBeGreaterThan(0xe00000); expect(Math.min(...post)).toBe(0); expect(camp).toEqual([0]);
    for (const w of ['rock', 'deer', 'burnt'] as const) { const q = Math.max(...warmth(new Lukewarm(w))); expect(q).toBeGreaterThan(0x300000); expect(q).toBeLessThan(Math.max(...post)); }
    // Bays and bunkers glow as they always did.
    expect(warmth(new Earthworks('bay'))).toEqual([-1]);
  });
});
it('is explained for a touch screen without naming a key', () => {
  const m = (useRegion('border'), new Command(1)), s = from(m.post, 9000, 900);
  for (const t of [m.objective(s), 'Arrow keys move the camera, + and - zoom, Space marks. Shift+F ends', 'Circling. The arrow keys move the camera']) expect(forTouch(t)).not.toMatch(/Shift|arrow|Space/i);
});
