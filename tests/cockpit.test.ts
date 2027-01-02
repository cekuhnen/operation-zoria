import { beforeAll, describe, expect, it } from 'vitest';
import { Cockpit, type GearLamp, gearLamp, warnings } from '../src/cockpit/cockpit';
import { LAMPS, displayPath, displayPoints, lampPositions, layout } from '../src/cockpit/layout';
import { type Controls, axes, createFlight, headingOf, step } from '../src/sim/flight';
import { clamp, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { APPROACH_RANGE, SAFE_REACH, approach, farText, lookAhead, needles, safeHeight, steer, timeText } from '../src/sim/nav';
import { FIELD, REGIONS, groundHeight, region, setRegion } from '../src/sim/terrain';
import { useRegion } from './heights';

const rad = Math.PI / 180;

describe('Carpathian terrain', () => {
  beforeAll(() => useRegion('carpathians'));
  const near = (name: string) => {
    const w = REGIONS.carpathians.waypoints.find(p => p.name === name)!;
    let top = 0;
    for (let x = -600; x <= 600; x += 50) for (let z = -600; z <= 600; z += 50) top = Math.max(top, groundHeight(w.x + x, w.z + z));
    return top;
  };
  it('puts Hoverla (2061 m) and Lake Synevyr (989 m) where they belong', () => {
    expect(Math.abs(near('HOVERLA') - 2061)).toBeLessThan(60);
    const s = REGIONS.carpathians.waypoints.find(p => p.name === 'SYNEVYR')!;
    expect(Math.abs(groundHeight(s.x, s.z) - 989)).toBeLessThan(40);
  });
  it('has a level airfield and holds steady past the map edge', () => {
    for (let z = -1400; z <= 1400; z += 100) expect(groundHeight(0, z)).toBeCloseTo(FIELD.elevation, 5);
    expect(groundHeight(150000, 0)).toBeCloseTo(groundHeight(100000, 0), 5);
  });
  it('refuses a damaged terrain file', () => { expect(() => setRegion(REGIONS.carpathians, new ArrayBuffer(10))).toThrow(); });
});

describe('Lofoten terrain', () => {
  beforeAll(() => useRegion('lofoten'));
  const at = (name: string) => REGIONS.lofoten.waypoints.find(p => p.name === name)!;
  it('has its highest peaks in place, slightly softened by the 156 m grid', () => {
    for (const [name, real] of [['HIGRAV', 1150], ['MOYSALEN', 1262]] as const) {
      let top = 0;
      for (let x = -600; x <= 600; x += 50) for (let z = -600; z <= 600; z += 50) top = Math.max(top, groundHeight(at(name).x + x, at(name).z + z));
      expect(top).toBeGreaterThan(real * 0.9);
      expect(top).toBeLessThan(real * 1.02);
    }
  });
  it('has open sea in Vestfjorden and low harbours beside it', () => {
    expect(groundHeight(-24387, 72504)).toBe(0);
    for (const name of ['SVOLVAER', 'REINE']) {
      const h = groundHeight(at(name).x, at(name).z);
      expect(h).toBeGreaterThan(0);
      expect(h).toBeLessThan(40);
    }
  });
  it('is mostly sea, with a level airfield', () => {
    let sea = 0, n = 0;
    for (let x = -95000; x <= 95000; x += 2500) for (let z = -95000; z <= 95000; z += 2500) { n++; if (groundHeight(x, z) === 0) sea++; }
    expect(sea / n).toBeGreaterThan(0.6);
    for (let z = -1400; z <= 1400; z += 100) expect(groundHeight(0, z)).toBeCloseTo(FIELD.elevation, 5);
  });
});

for (const id of ['lofoten', 'gotland', 'carpathians', 'odesa', 'baltic', 'lapland', 'border'] as const) describe(`navigation, ${id}`, () => {
  beforeAll(() => useRegion(id));
  it('gives bearings and the shorter turn', () => {
    expect(steer(v3(), 0, { name: '', x: 1000, z: 0 }).bearing).toBeCloseTo(90);
    expect(steer(v3(), 350 * rad, { name: '', x: 0, z: -1000 }).turn).toBeCloseTo(10);
    expect(steer(v3(), 10 * rad, { name: '', x: 0, z: -1000 }).turn).toBeCloseTo(-10);
  });
  it('recommends heights that clear the ground', () => {
    for (const w of region.waypoints) expect(safeHeight(v3(w.x, 0, w.z), 1)).toBeGreaterThanOrEqual(groundHeight(w.x, w.z) + 300);
  });
  it('fits the jet and the safe height into the side view of the ground', () => {
    const shape = 2;
    for (const w of region.waypoints) for (const height of [50, 1500, 9000]) for (let h = 0; h < 6; h++) {
      const range = lookAhead(height, shape), top = range / shape;
      expect(height).toBeLessThan(top);
      expect(safeHeight(v3(w.x, 0, w.z), h, Math.max(range, SAFE_REACH))).toBeLessThan(top);
    }
  });
  it('guides to the runway end the jet is facing', () => {
    expect(approach(v3(0, 500, 9000), 0)?.runway).toBe(0);
    expect(approach(v3(0, 500, -9000), Math.PI)?.runway).toBe(180);
    expect(approach(v3(0, 500, 9000), Math.PI)).toBeNull();
    expect(approach(v3(300, 500, 9000), 0)!.across).toBeGreaterThan(0);
    expect(approach(v3(300, 500, -9000), Math.PI)!.across).toBeLessThan(0);
    expect(approach(v3(0, 4000, 9000), 0)!.above).toBeGreaterThan(0);
    // Needles point at the beam: right of the centreline it is to the left, too high it is below.
    for (const [z, h] of [[9000, 0], [-9000, Math.PI]] as const) {
      const right = h ? -300 : 300;
      expect(needles(approach(v3(right, 500, z), h)!).localizer).toBeLessThan(0);
      expect(needles(approach(v3(-right, 500, z), h)!).localizer).toBeGreaterThan(0);
      expect(needles(approach(v3(0, 4000, z), h)!).glideslope).toBe(-1);
      const on = needles(approach(v3(0, FIELD.elevation + 2.4 + (9000 - 1100) * Math.tan(3 * Math.PI / 180), z), h)!);
      expect(Math.abs(on.glideslope)).toBeLessThan(0.02); expect(on.established).toBe(true);
      // The two are separate: off to the side but on the slope, and the other way round.
      const aside = needles(approach(v3(right * 2, FIELD.elevation + 2.4 + (9000 - 1100) * Math.tan(3 * Math.PI / 180), z), h)!), high = needles(approach(v3(0, 900, z), h)!);
      expect([aside.lined, aside.sloped]).toEqual([false, true]); expect([high.lined, high.sloped]).toEqual([true, false]);
    }
  });
  it('keeps the approach path clear of terrain', () => {
    let least = Infinity;
    for (const side of [1, -1]) for (let d = 500; d <= APPROACH_RANGE; d += 100) {
      const y = FIELD.elevation + d * Math.tan(3 * rad);
      least = Math.min(least, (y - groundHeight(0, side * (FIELD.halfLength - 300 + d))) / d);
    }
    expect(least).toBeGreaterThan(0.01);
  });
  for (const side of [1, -1]) it(`lands ${side > 0 ? 'north' : 'south'}bound using only the instruments`, () => {
    const s = createFlight('air');
    s.pos = v3(side * 900, FIELD.elevation + 546, side * 12000);
    s.vel = v3(0, 0, -side * 110);
    s.att = fromHeadingPitch(side > 0 ? 0 : Math.PI, 0);
    const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0.4, burner: false, brake: false, gear: false };
    for (let i = 0; i < 60 * 260 && !s.crashed; i++) {
      const { fwd, right } = axes(s.att), a = approach(s.pos, headingOf(fwd));
      if (s.onGround) { Object.assign(c, { pitch: 0, roll: 0, throttle: 0, brake: true }); if (len(s.vel) === 0) break; }
      else if (a) {
        const dx = a.target.x - s.pos.x, dz = a.target.z - s.pos.z, flat = Math.hypot(dx, dz);
        const turn = steer(s.pos, headingOf(s.vel), { name: '', x: a.target.x, z: a.target.z }).turn * rad;
        const climb = Math.atan2(a.target.y - s.pos.y, flat) - Math.atan2(s.vel.y, Math.hypot(s.vel.x, s.vel.z));
        const bank = Math.asin(clamp(-right.y, -1, 1));
        c.roll = clamp((clamp(turn * 3, -0.5, 0.5) - bank) * 1.5, -1, 1);
        c.pitch = clamp(climb * 1.5, -0.3, 0.3);
        c.throttle = clamp(0.45 + (80 - len(s.vel)) * 0.05, 0, 1);
        c.gear = a.distance < 8000;
      } else { c.pitch = 0; c.roll = 0; }
      step(s, c);
    }
    expect(s.crashed).toBeNull();
    expect(s.onGround).toBe(true);
    expect(len(s.vel)).toBe(0);
    expect(Math.abs(s.pos.x)).toBeLessThan(FIELD.halfWidth);
  });
});

it('warns about the gear on the way down, not while you climb away or while it still has time to lock', () => {
  const at = (climb: number, height: number, gear: boolean, wheels: number) => { const s = createFlight('air'); Object.assign(s, { pos: v3(0, FIELD.elevation + height, 2000), vel: v3(0, climb, -80), gear, wheels }); return warnings(s).gear; };
  expect(at(10, 100, false, 0.5)).toBe(false); expect(at(-3, 100, false, 0)).toBe(true);
  expect(at(-3, 150, true, 0.5)).toBe(false); expect(at(-3, 30, true, 0.5)).toBe(true); expect(at(-3, 30, true, 1)).toBe(false);
});

it('colours the GEAR key: green down, amber moving, dark in, red when it should come up', () => {
  const at = (climb: number, speed: number, wheels: number, was: GearLamp = 'green') => { const s = createFlight('air'); Object.assign(s, { pos: v3(0, FIELD.elevation + 100, 2000), vel: v3(0, climb, -speed), gear: true, wheels }); return gearLamp(s, was); };
  expect(gearLamp(createFlight('runway'), 'dark')).toBe('green');
  expect(at(10, 80, 1)).toBe('red'); expect(at(10, 80, 0.5, 'red')).toBe('amber'); expect(at(10, 80, 0)).toBe('dark');
  expect(at(-3, 75, 1)).toBe('green'); expect(at(0, 160, 1)).toBe('red');
  // Levelling off after take-off keeps it red; coming down to land turns it green.
  expect(at(0, 100, 1, 'red')).toBe('red'); expect(at(-3, 80, 1, 'red')).toBe('green');
});

describe('the steering window', () => {
  it('shows metres when near and whole kilometres when far or only guessed', () => {
    expect(farText(347)).toEqual(['350', 'M']); expect(farText(994)).toEqual(['990', 'M']); expect(farText(995)).toEqual(['1.0', 'KM']); expect(farText(35700)).toEqual(['35.7', 'KM']);
    expect(farText(99949)).toEqual(['99.9', 'KM']); expect(farText(99960)).toEqual(['100', 'KM']); expect(farText(7600, true)).toEqual(['8', 'KM']);
  });
  it('tells the time to get there, and nothing while you do not come nearer', () => {
    expect(timeText(35700, 230)).toBe('2:35'); expect(timeText(13000, 218)).toBe('1:00'); expect(timeText(900, 200)).toBe('0:05');
    expect(timeText(35700, 0)).toBe('--'); expect(timeText(35700, -200)).toBe('--'); expect(timeText(400000, 21)).toBe('--');
  });
  it('counts down to the touchdown point on the approach, like the head-up display, even with a target selected', () => {
    const texts = (z: number, contact: unknown) => {
      const s = createFlight('air'), said: string[] = [];
      s.pos = v3(0, 500, z); s.vel = v3(0, 0, -100);
      const c = new Proxy({} as Record<string, unknown>, { get: (o, k) => k === 'fillText' ? (text: string) => said.push(text) : k === 'measureText' ? () => ({ width: 10 }) : o[k as string] ?? (() => {}), set: (o, k, v) => { o[k as string] = v; return true; } });
      const land = approach(s.pos, 0)!, self = { leaving: false, rolling: null, waypoint: 0, led: false, contact, arrow() {} };
      (Cockpit.prototype as unknown as { navZone(...a: unknown[]): void }).navZone.call(self, c, s, { x: 0, y: 0, w: 300, h: 200 }, steer(s.pos, 0, { name: 'HOME', x: 0, z: 0 }), land, 0.5, 0);
      return { said, land };
    };
    const target = { name: 'SU-35', source: 'RADAR', pos: v3(0, 3000, -40000), vel: v3(0, 0, 200) };
    for (const contact of [null, target]) {
      const { said, land } = texts(10000, contact);
      expect(land.distance).toBeCloseTo(8900); expect(said).toContain('8.9'); expect(said).toContain('1:29'); expect(said).not.toContain('10.0');
      const near = texts(1300, contact).said; expect(near).toContain('200'); expect(near).toContain('0:02');
    }
  });
});

describe('cockpit layout', () => {
  it('round-trips the display outline', () => {
    expect(displayPath(displayPoints(layout.display.path))).toBe(layout.display.path);
  });
  it('places a lamp for every warning, in one row', () => {
    const spots = lampPositions(layout.warningLamps);
    expect(spots).toHaveLength(LAMPS.length); expect(new Set(spots.map(p => p[1])).size).toBe(1);
  });
});
