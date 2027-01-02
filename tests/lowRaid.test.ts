import { afterEach, describe, expect, it } from 'vitest';
import { CruiseModel, DroneModel } from '../src/render/arms';
import { type Controls, STEP, axes, createFlight, step } from '../src/sim/flight';
import { LEVELS, type Level } from '../src/sim/levels';
import { loadout, standardLoad } from '../src/sim/loadout';
import { LOW, LOW_LEVELS, LowRaid, heardAt } from '../src/sim/lowRaid';
import { clamp, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { wrap180 } from '../src/sim/nav';
import { relative } from '../src/sim/radar';
import { Sortie, type Task, briefing } from '../src/sim/sortie';
import { STATION, groundHeight, region } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';

const RAD = Math.PI / 180, PLACES = ['carpathians', 'odesa'] as const;
afterEach(() => useRegion('carpathians'));

/** Flies the mission with stick, throttle, trigger and launch key, knowing only what the displays show. */
function fly(seed: number, level: Level = 'pilot', { minutes = 22, wing = false, setup = undefined as Task['setup'], /** Missiles kept beyond one for each fast target. Below zero, slow drones get them too. */ spare = -1 } = {}) {
  const s = createFlight('runway'), sortie = new Sortie({ kind: 'low', place: region.id, seed, level, wing, setup }, standardLoad('low')), m = sortie.mission as LowRaid;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: true };
  let extend = false, trimX = 0, trimY = 0, wait = 0;
  const seen = { search: 0, total: 0 };
  if (wing) sortie.order();
  for (let i = 0; i < 3600 * minutes && !s.crashed && m.phase === 'defend'; i++) {
    const f = m.fix(s);
    // For a moment there may be nothing in the air: the drones are down and the cruise missiles not yet reported.
    if (!f) { step(s, c); sortie.step(s, STEP); continue; }
    const r = relative(s, f.pos), hidden = f.source === 'SEARCH', cruise = f.name === 'CRUISE', jet = f.name === 'JET';
    if (f.name === 'DECOY') m.next();
    seen.total++; if (hidden) seen.search++;
    // Someone sensible goes for whatever arrives next.
    if ((wait -= STEP) <= 0 && hidden) {
      wait = 4;
      const next = m.flyers.filter(q => !q.gone && !q.known).sort((a, b) => m.timeTo(a) - m.timeTo(b))[0];
      for (let k = 0; k < 8 && m.flyers[m.selected].group !== next.group; k++) m.next();
      if (wing && sortie.wing!.order === 'join') sortie.order();
    }
    m.weapons.trigger = false;
    const floor = Math.max(...[0, 1, 2, 3, 4, 5, 6, 8].map(t => groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t))) + 110;
    if (s.onGround) c.pitch = len(s.vel) > 74 ? 0.6 : 0;
    else if (s.pos.y < 520 && m.time < 40) { c.pitch = s.vel.y < 15 ? 0.2 : 0; c.roll = 0; }
    else {
      c.gear = false;
      // The fast ones need missiles, so some are kept for them; the cannon does for slow drones, and shows which are decoys.
      const keep = m.flyers.filter(q => (q.what === 'cruise' || q.what === 'jet') && (!q.gone || q.gone === 'later')).length + spare;
      if (f.name !== 'DECOY' && (cruise || jet || m.weapons.missiles > keep) && m.weapons.locked && m.weapons.missiles && !m.weapons.flying.some(q => !q.spent && q.target === m.selected)) { m.launch(s); }
      if (!hidden && (r.range < 260 || (r.range < 1500 && Math.abs(r.azimuth) > 0.7))) extend = true;
      if (r.range > 4500 || hidden) extend = false;
      const lead = leadDirection(s, f), gunRun = !hidden && !extend && r.range < 4000;
      const aim = gunRun ? v3(s.pos.x + lead.x * 1e4, s.pos.y + lead.y * 1e4, s.pos.z + lead.z * 1e4) : f.pos;
      const a = relative(s, aim), bank = Math.asin(clamp(-axes(s.att).right.y, -1, 1));
      const track = Math.atan2(s.vel.x, -s.vel.z), to = Math.atan2(aim.x - s.pos.x, -(aim.z - s.pos.z));
      // Over an empty circle, turn wide and look again.
      const turn = extend ? 0 : hidden && r.range < 2500 ? 0.35 : wrap180((to - track) / RAD) * RAD;
      const path = Math.atan2(s.vel.y, Math.hypot(s.vel.x, s.vel.z));
      const wantY = Math.max(f.pos.y + (extend ? 250 : hidden ? 350 : 60), floor + 60), close = gunRun && Math.abs(a.azimuth) < 0.3;
      trimX = close ? clamp(trimX + a.azimuth * STEP * 6, -0.3, 0.3) : 0; trimY = close ? clamp(trimY + a.elevation * STEP * 9, -0.3, 0.3) : 0;
      c.roll = clamp((clamp(close ? a.azimuth * 7 + trimX : turn * 3, -1.05, 1.05) - bank) * (close ? 2.5 : 1.6), -1, 1);
      c.pitch = close ? clamp(a.elevation * 9 + trimY, -0.4, 0.6) : clamp((clamp((wantY - s.pos.y) / 900, -0.2, 0.3) - path) * 2, -0.4, 0.6);
      if (s.pos.y + s.vel.y * 3 < floor - 60) c.pitch = 0.7;
      const speed = cruise ? 270 : jet && !hidden && r.range < 5000 ? 165 : !extend && !hidden && r.range < 6500 && !m.weapons.missiles ? 115 : 230;
      c.throttle = clamp(0.5 + (speed - len(s.vel)) * 0.05, 0, 1); c.burner = cruise && len(s.vel) < 255;
      c.brake = len(s.vel) > speed + 20;
      m.weapons.trigger = gunRun && r.range < 1000 && m.weapons.onTarget(s, f);
    }
    step(s, c);
    sortie.step(s, STEP);
  }
  return { s, m, sortie, seen };
}

/** Run the mission without a pilot. */
function watch(m: LowRaid, seconds: number, each: () => boolean | void = () => {}, s = createFlight('runway')) {
  for (let i = 0; i < seconds * 60 && m.phase === 'defend'; i++) { m.step(s, STEP); if (each()) return; }
}

describe.each(PLACES)('routes in %s', id => {
  it('stay low and never touch the ground, whatever the seed', () => {
    useRegion(id);
    const heights: number[] = [];
    for (let seed = 0; seed < 10; seed++) for (const f of new LowRaid(seed, loadout(0), 'pilot').flyers) for (let d = f.along; d < f.route.length - 200; d += 40) {
      const { pos } = f.route.at(d), h = pos.y - groundHeight(pos.x, pos.z);
      heights.push(h);
      if (h < 20) expect.fail(`seed ${seed}, ${f.what} ${f.id}: ${h.toFixed(0)} m above the ground, ${d} m along`);
    }
    heights.sort((a, b) => a - b);
    expect(heights[heights.length >> 1]).toBeLessThan(90);
  });
  it('end at the power station, and cruise missiles need about three minutes', () => {
    useRegion(id);
    for (let seed = 0; seed < 10; seed++) for (const f of new LowRaid(seed, loadout(0), 'veteran').flyers) {
      const end = f.route.at(f.route.length).pos;
      expect(Math.hypot(end.x - STATION.x, end.z - STATION.z)).toBeLessThan(1);
      if (f.what === 'cruise') { const t = f.route.length / LOW.cruise.speed; expect(t).toBeGreaterThan(165); expect(t).toBeLessThan(230); }
    }
  });
  it('are always inside the circle on the map', () => {
    useRegion(id);
    for (const seed of [1, 2, 3]) {
      const m = new LowRaid(seed, loadout(0), 'cadet');
      m.prepare(90);
      let n = 0;
      watch(m, 700, () => { if (n++ % 120) return; for (const c of m.circles) for (const f of m.flyers) if (!f.gone && f.group === c.group) expect(Math.hypot(f.pos.x - c.pos.x, f.pos.z - c.pos.z)).toBeLessThan(c.reach); });
      expect(n).toBeGreaterThan(20000);
    }
  });
});

it('in the mountains they follow the valleys, not the straight line', () => {
  let low = 0, direct = 0;
  for (let seed = 0; seed < 8; seed++) for (const f of new LowRaid(seed, loadout(0), 'pilot').flyers.filter(f => f.what === 'drone' && f.group === 1)) {
    const a = f.route.at(0).pos;
    for (let k = 0; k < 200; k++) { const p = f.route.at(f.route.length * k / 200).pos; low += groundHeight(p.x, p.z); direct += groundHeight(a.x + (STATION.x - a.x) * k / 200, a.z + (STATION.z - a.z) * k / 200); }
  }
  expect(direct / low).toBeGreaterThan(1.05);
});

describe('finding them', () => {
  /** Seconds out of 60 in which the radar holds a drone flying ahead over the sea, seen from this height. */
  const held = (height: number, range: number) => {
    useRegion('odesa');
    const m = new LowRaid(3, loadout(0), 'pilot'), s = createFlight('air'), f = m.flyers[2];
    let n = 0;
    for (let i = 0; i < 3600; i++) {
      const p = f.route.at(f.along).pos, dir = f.vel, l = Math.hypot(dir.x, dir.z);
      s.pos = v3(p.x + dir.x / l * range, Math.max(0, groundHeight(p.x + dir.x / l * range, p.z + dir.z / l * range)) + height, p.z + dir.z / l * range);
      s.att = fromHeadingPitch(Math.atan2(-dir.x, dir.z), 0);
      m.step(s, STEP);
      if (m.radar.tracks[f.id]) n++;
    }
    return n / 60;
  };
  it('from above, radar loses them against the ground and gets them back closer in', () => {
    expect(held(1500, 14000)).toBe(0);
    const between = held(1500, 9000);
    expect(between).toBeGreaterThan(5); expect(between).toBeLessThan(58);
    expect(held(1500, 5000)).toBeGreaterThan(55);
  });
  it('down low they stand out against the sky', () => { expect(held(40, 14000)).toBeGreaterThan(held(1500, 14000) + 5); });
  it('says only where to search until something is found, and nothing locks on before', () => {
    const m = new LowRaid(4, loadout(4), 'pilot'), s = createFlight('air'), f = m.flyers[0];
    s.pos = v3(f.pos.x, f.pos.y + 600, f.pos.z + 3000); s.att = fromHeadingPitch(Math.PI, 0);
    for (let i = 0; i < 180; i++) m.step(s, STEP);
    expect(m.fix(s)!.source).toBe('SEARCH');
    expect(m.weapons.lock).toBe(0);
    expect(m.launch(s)).toMatch(/No lock/);
    expect(m.hunt.targets.some(Boolean)).toBe(false);
    s.att = fromHeadingPitch(0, -0.15);
    for (let i = 0; i < 180; i++) { s.pos = v3(f.pos.x, f.pos.y + 600, f.pos.z + 3000); m.step(s, STEP); }
    expect(['RADAR', 'CAMERA']).toContain(m.fix(s)!.source);
    expect(m.weapons.locked).toBe(true);
  });
  it('Q goes through the hidden groups, one entry each', () => {
    const m = new LowRaid(4, loadout(4), 'pilot'), groups = new Set<number>();
    for (let i = 0; i < 6; i++) { groups.add(m.flyers[m.selected].group); m.next(); }
    expect([...groups].sort()).toEqual([0, 1]);
  });
  it('posts cover most of the way but not all of it', () => {
    let n = 0;
    for (let i = 0; i < 2000; i++) if (heardAt({ x: (i * 7919) % 60000 - 30000, z: (i * 104729) % 60000 - 30000 })) n++;
    expect(n / 2000).toBeGreaterThan(0.5); expect(n / 2000).toBeLessThan(0.9);
  });
  it('Two attacks only what one of you has found', () => {
    const sortie = new Sortie({ kind: 'low', seed: 2, level: 'pilot', wing: true }, loadout(2)), s = createFlight('runway');
    sortie.step(s, STEP);
    sortie.order();
    for (let i = 0; i < 10; i++) sortie.step(s, STEP);
    expect(sortie.radio.calls.map(c => c.text).join()).toMatch(/no contact/);
    expect(sortie.wing!.order).toBe('join');
  });
});

describe('cruise missiles', () => {
  it('come late, one for a cadet and two otherwise, with a warning', () => {
    for (const level of ['cadet', 'pilot', 'veteran'] as Level[]) {
      const m = new LowRaid(5, loadout(0), level), late = () => m.flyers.filter(f => f.what === 'cruise');
      expect(late()).toHaveLength(LOW_LEVELS[level].cruise);
      watch(m, 60);
      expect(late().every(f => f.gone === 'later')).toBe(true);
      const drones = m.flyers.filter(f => f.what === 'drone');
      drones.slice(0, Math.ceil(drones.length / 2)).forEach(f => { f.gone = 'shot'; });
      watch(m, 0.1);
      // They wait for the jet drone, so that not everything fast comes at once.
      expect(late().every(f => f.gone === 'later')).toBe(true);
      m.flyers.filter(f => f.what === 'jet').forEach(f => { f.gone = 'shot'; });
      watch(m, 0.1);
      expect(late().every(f => !f.gone)).toBe(true);
      expect(m.calls.some(c => c.urgent && /cruise missile/i.test(c.text) && /3 minutes/.test(c.text))).toBe(true);
    }
  });
  it('drop flares only on the highest level, and fool some missiles', () => {
    const tries = (level: Level) => {
      let fooled = 0, flares = 0;
      for (let seed = 0; seed < 40; seed++) {
        const m = new LowRaid(seed, loadout(2), level), s = createFlight('runway'), f = m.flyers.filter(q => q.what === 'cruise').at(-1)!;
        f.gone = ''; f.along = 5000;
        const pos = v3(f.pos.x, f.pos.y + 300, f.pos.z);
        m.weapons.flying.push({ id: 1, age: 1, target: f.id, spent: false, kind: 'ir', trail: [], pos, vel: v3(0, 0, -300) });
        const at = f.route.at(f.along).pos; m.weapons.flying[0].pos = v3(at.x, at.y + 900, at.z);
        m.step(s, STEP);
        if (m.weapons.flying[0]?.target === -1) fooled++;
        flares += m.flares.length;
      }
      return { fooled, flares };
    };
    expect(tries('pilot')).toEqual({ fooled: 0, flares: 0 });
    const v = tries('veteran');
    expect(v.fooled).toBeGreaterThan(8); expect(v.fooled).toBeLessThan(30); expect(v.flares).toBe(80);
  });
  it('look as long as the real kind', () => { const z = new CruiseModel().size().z; expect(z).toBeGreaterThan(7); expect(z).toBeLessThan(8); });
});

describe('decoys', () => {
  const near = (range: number, pod = false) => {
    const m = new LowRaid(4, loadout(4, pod), 'pilot'), s = createFlight('air'), f = m.flyers.find(q => q.what === 'decoy')!;
    for (const q of m.flyers) if (q !== f && q.what !== 'jet' && q.what !== 'cruise' && q.group === f.group) q.gone = 'shot';
    for (let i = 0; i < 90; i++) {
      const p = f.route.at(f.along).pos;
      s.pos = v3(p.x, p.y + range * 0.35, p.z + range * 0.93); s.att = fromHeadingPitch(0, -0.35); s.vel = v3(0, 0, -200);
      for (let k = 0; k < 4 && !f.known && m.selected !== f.id; k++) m.next();
      m.step(s, STEP);
    }
    return { m, s, f };
  };
  it('are part of the six drones, more of them on higher levels', () => {
    for (const [level, n] of [['cadet', 1], ['pilot', 2], ['veteran', 3]] as [Level, number][]) for (let seed = 0; seed < 10; seed++) {
      const m = new LowRaid(seed, loadout(0), level), of = (w: string) => m.flyers.filter(f => f.what === w).length;
      expect([of('decoy'), of('drone'), of('jet')]).toEqual([n, 6 - n, 1]);
    }
  });
  it('look like drones until the camera is close enough, further out with the pod', () => {
    const far = near(3600), pod = near(3600, true), close = near(2000);
    expect([far.f.known, far.m.fix(far.s)!.name]).toEqual([false, 'DRONE']);
    expect([pod.f.known, pod.m.fix(pod.s)!.name]).toEqual([true, 'DECOY']);
    expect([close.f.known, close.m.news]).toEqual([true, expect.stringMatching(/decoy/)]);
    // Once recognised, neither Q, Two nor the map lead you back to it.
    close.m.next();
    expect(close.m.flyers[close.m.selected]).not.toBe(close.f);
    expect(close.m.hunt.targets[close.f.id]).toBeNull();
    expect(close.m.circles.some(c => c.group === close.f.group)).toBe(false);
  });
  it('do no damage, and never keep the mission going', () => {
    const m = new LowRaid(2, loadout(0), 'veteran');
    for (const f of m.flyers) if (f.what !== 'decoy') f.gone = 'shot'; else f.along = f.route.length - 200;
    expect(m.left).toBe(0);
    watch(m, 1);
    expect([m.phase, m.flyers.every(f => f.what !== 'decoy' || f.known)]).toEqual(['home', true]);
    const s = createFlight('runway');
    for (let i = 0; i < 600; i++) m.step(s, STEP);
    expect([m.arrived, m.phase, m.flyers.filter(f => f.gone === 'arrived').length]).toEqual([0, 'home', 3]);
  });
  it('are smaller and paler than the real one, and the jet drone has the same size', () => {
    const size = (w: 'drone' | 'decoy' | 'jet') => new DroneModel(w).size();
    expect(size('decoy').z).toBeLessThan(size('drone').z * 0.9);
    expect(size('jet').x).toBeCloseTo(size('drone').x);
  });
});

describe('jet drones', () => {
  it('are reported early, with more than five minutes to go, and count as a hit', () => {
    for (let seed = 0; seed < 5; seed++) {
      const m = new LowRaid(seed, loadout(0), 'pilot'), f = m.flyers.find(q => q.what === 'jet')!;
      watch(m, LOW.jetAfter - 1);
      expect(f.gone).toBe('later');
      watch(m, 2);
      expect([f.gone, m.calls.some(c => /^Jet drone from the .* 6 minutes/.test(c.text))]).toEqual(['', true]);
      expect(m.timeTo(f)).toBeGreaterThan(300);
      for (const q of m.flyers) if (q !== f) q.gone = 'shot';
      f.along = f.route.length - 200;
      watch(m, 5);
      expect(m.arrived).toBe(1);
    }
  });
});

describe('the gun team', () => {
  const pass = (what: 'drone' | 'decoy' | 'jet' | 'cruise', level: Level, seed: number) => {
    const m = new LowRaid(seed, loadout(0), level), f = m.flyers.find(q => q.what === what)!;
    for (const q of m.flyers) q.gone = q === f ? '' : 'shot';
    f.along = f.route.length - 2500;
    watch(m, 80);
    return m;
  };
  it('stops one drone for a cadet, sometimes misses later, and never fires at a cruise missile', () => {
    let hits = 0;
    for (let seed = 0; seed < 20; seed++) {
      expect(pass('drone', 'cadet', seed).shot.team).toBe(1);
      hits += pass('drone', 'veteran', seed).shot.team;
      const m = pass('cruise', 'cadet', seed);
      expect([m.arrived, m.team.spent]).toEqual([1, false]);
    }
    expect(hits).toBeGreaterThan(3); expect(hits).toBeLessThan(17);
  });
  it('cannot stop a jet drone, and wastes its shot on a decoy unless you have recognised it', () => {
    let wasted = 0;
    for (let seed = 0; seed < 10; seed++) {
      const jet = pass('jet', 'cadet', seed);
      expect([jet.arrived, jet.team.spent]).toEqual([1, false]);
      // Something real must still be coming, or the decoy would be known at once.
      for (const known of [false, true]) {
        const m = new LowRaid(seed, loadout(0), 'cadet'), f = m.flyers.find(q => q.what === 'decoy')!;
        for (const q of m.flyers) if (q !== f && q.what !== 'cruise') q.gone = q.what === 'jet' ? 'later' : 'shot';
        f.along = f.route.length - 2500; f.known = known;
        watch(m, 60);
        expect(m.team.spent).toBe(!known);
        wasted += m.wasted;
      }
    }
    expect(wasted).toBe(10);
  });
  it('has ammunition for one only', () => {
    const m = new LowRaid(1, loadout(0), 'cadet');
    watch(m, 1200);
    expect([m.shot.team, m.phase, m.arrived]).toEqual([1, 'failed', LEVELS.cadet.hits + 1]);
  });
});

describe('the whole mission', () => {
  it.each(PLACES)('can be won with what the displays show: %s', id => {
    useRegion(id);
    for (const [level, need] of [['cadet', 6], ['pilot', 5]] as [Level, number][]) expect([1, 2, 3, 4, 5, 6, 7, 8].filter(seed => { const { s, m } = fly(seed, level); return !s.crashed && m.phase === 'home'; }).length).toBeGreaterThanOrEqual(need);
  }, 60000);
  it('can be won by a veteran, but not every time', () => { const won = [1, 2, 3, 4, 5, 6, 7, 8].filter(seed => fly(seed, 'veteran').m.phase === 'home').length; expect(won).toBeGreaterThanOrEqual(2); expect(won).toBeLessThan(8); }, 60000);
  it('ends in a debriefing whose points add up', () => {
    const { s, m, sortie } = fly(1);
    s.pos = v3(0, 0, 0); s.vel = v3(); s.onGround = s.flown = true;
    sortie.step(s, STEP);
    expect(m.phase).toBe('done');
    const r = sortie.report(s), result = sortie.result(r);
    expect(r.success).toBe(true);
    expect(r.lines.slice(0, 3).map(l => l.text)).toEqual([expect.stringMatching(/of 4 drones stopped/), expect.stringMatching(/of 1 jet drone stopped/), expect.stringMatching(/of 2 cruise missiles stopped/)]);
    expect(r.facts.find(f => f[0] === 'Decoys')![1]).toMatch(/of 2 shot down/);
    expect(r.score).toBe(r.lines.reduce((n, l) => n + l.points, 0));
    expect(r.score).toBeLessThanOrEqual(100);
    expect([result.kind, result.drones]).toEqual(['low', m.mine]);
    // You, six in two groups, a jet drone and two cruise missiles.
    expect(r.paths).toHaveLength(10);
  });
  it('has its own briefing at every level and in both places', () => {
    expect(briefing({ kind: 'low', level: 'cadet' }).situation).toMatch(/valleys.*a cruise missile/);
    expect(briefing({ kind: 'low', level: 'veteran', place: 'odesa' }).situation).toMatch(/Black Sea.*cruise missiles may follow/);
    expect(briefing({ kind: 'low', level: 'pilot' }).expect).not.toMatch(/flares/);
  });
});
