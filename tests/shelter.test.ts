import { describe, expect, it } from 'vitest';
import { type Controls, type Flight, GEAR_HEIGHT, STEP, axes, createFlight, running, step } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { clamp, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { HOME, OUT, atBars, inPlace, linedUp, next, nextOut, wayIn, wayOut } from '../src/sim/parking';
import { SHELTER, SHELTERS, WALLS, blocked, covered, slide } from '../src/sim/shelter';
import { Sortie, type Task } from '../src/sim/sortie';
import { Structures } from '../src/sim/structures';
import { FIELD } from '../src/sim/terrain';
import { useRegion } from './heights';

const hands = (): Controls => ({ pitch: 0, roll: 0, yaw: 0, throttle: 0, burner: false, brake: false, gear: true });
const TASK: Task = { kind: 'glide', seed: 3, level: 'veteran' };
function start(task: Task = TASK) {
  useRegion('border');
  const run = new Sortie(task, loadout(4)), s = createFlight('runway'), c = hands();
  s.spin = s.awake = 0; run.lineUp(s); run.depart(s);
  return { run, s, c, tick: () => { step(s, c); run.step(s, STEP); } };
}
/** Somebody with keys who follows the line of text: full rudder or none, power or brakes. `asks`: calls the tower when reminded. */
function taxi({ run, s, c, tick }: ReturnType<typeof start>, asks = true, most = 240, each = () => {}) {
  let t = 0;
  for (; t < most && run.holding && !linedUp(s) && !s.crashed; t += STEP) {
    if (asks && run.tower.hint(s)) run.tower.ask(s);
    const { at } = nextOut(s), { fwd } = axes(s.att), dx = at.x - s.pos.x, dz = at.z - s.pos.z, off = Math.atan2(dx, -dz) - Math.atan2(fwd.x, -fwd.z), a = Math.atan2(Math.sin(off), Math.cos(off)), v = len(s.vel), d = Math.hypot(dx, dz);
    const stop = (s.door ?? 1) < 1 && covered(s.pos) || asks && (!run.tower.cleared || atBars(s) && s.pos.x < OUT.hold + 14 && s.pos.x > 40 && run.tower.cleared !== 'takeoff');
    const want = stop ? 0 : Math.abs(a) > 0.3 || d < 60 ? 7 : 13;
    c.yaw = clamp(c.yaw + clamp((Math.abs(a) < 0.03 ? 0 : Math.sign(a)) - c.yaw, -6 * STEP, 6 * STEP), -1, 1);
    c.throttle = running(s) && v < want - 0.5 ? 0.25 : 0; c.brake = v > want + 0.5 || want === 0;
    tick(); each();
  }
  return t;
}

describe('starting in the shelter', () => {
  it('leads you to the runway within a minute and a half, with two calls to the tower', () => {
    const w = start(), { run, s } = w, t = taxi(w);
    expect(s.crashed).toBeNull(); expect(linedUp(s)).toBe(true); expect(t).toBeGreaterThan(40); expect(t).toBeLessThan(95);
    expect(run.tower.broken).toEqual([]); expect(run.tower.granted).toBe(2); expect(run.tower.cleared).toBe('takeoff');
    expect(s.pos.z).toBeLessThan(OUT.line + 20); expect(axes(s.att).fwd.z).toBeLessThan(-0.9);
    expect(FUEL(s)).toBeLessThan(40);
  });
  it.each(['glide', 'bear', 'train', 'column', 'low', 'boats'] as const)('holds every clock of the mission until you are lined up: %s', kind => {
    const w = start({ ...TASK, kind }), { run, s } = w, text = run.mission.objective(s), other = start({ ...TASK, kind });
    for (let t = 0; t < 120; t += STEP) w.tick();
    expect(run.mission.time).toBe(0); expect(run.mission.objective(s)).toBe(text);
    taxi(w); w.tick(); expect(run.holding).toBe(false); expect(run.mission.time).toBeLessThan(0.1);
    // The same as starting on the runway.
    other.run.hurry(other.s); other.tick(); expect(other.run.holding).toBe(false); expect(run.mission.objective(s)).toBe(other.run.mission.objective(s));
  });
  it('opens the doors for a running engine, and shuts them behind you', () => {
    const w = start(), { run, s, c } = w; c.off = true;
    for (let t = 0; t < 20; t += STEP) w.tick();
    expect(s.door).toBe(0); expect(wayOut(s, false)).toMatch(/when the engine starts.*Shift\+L/);
    c.off = false; for (let t = 0; t < 9; t += STEP) w.tick();
    expect(s.door).toBe(1); expect(run.tower.hint(s)).toMatch(/permission to taxi/);
    taxi(w); expect(s.door).toBe(0);
  });
  it('lets you go without asking, but the tower notices', () => {
    const w = start(); taxi(w, false);
    expect(w.s.crashed).toBeNull(); expect(w.run.tower.broken).toEqual(['Taxied without permission']); expect(w.run.events.map(e => e.text)).toContain('Taxied without permission');
  });
  it('puts you on the runway at once when you want that', () => {
    const { run, s, tick } = start(); run.hurry(s); tick();
    expect(run.holding).toBe(false); expect(s.pos.x).toBe(0); expect(s.crashed).toBeNull(); expect(run.tower.hint(s)).toMatch(/take-off/);
  });
});

describe('wingmen roll out behind you', () => {
  const apart = (jets: { pos: { x: number; z: number } }[]) => Math.min(...jets.flatMap((a, i) => jets.slice(i + 1).map(b => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z))));
  /** The outline of each jet stays out of every wall, and the jets out of each other. */
  const group = (kind: Task['kind']) => { const w = start({ ...TASK, kind, wing: true }), seen = { near: Infinity, jump: 0 }; let was = w.run.wings.map(q => ({ ...q.pos }));
    return { ...w, seen, look: () => { seen.near = Math.min(seen.near, apart([w.s, ...w.run.wings])); w.run.wings.forEach((q, i) => { seen.jump = Math.max(seen.jump, Math.hypot(q.pos.x - was[i].x, q.pos.z - was[i].z) / STEP); }); was = w.run.wings.map(q => ({ ...q.pos })); } }; };
  it.each([['one', 'glide', 1], ['two', 'geese', 2]] as const)('%s of them, and the mission begins once they stand beside you', (_, kind, n) => {
    const w = group(kind), { run, s, c } = w; expect(run.wings).toHaveLength(n); expect(run.wings.map(q => q.pos.z)).toEqual([SHELTERS[1], SHELTERS[0]].slice(0, n));
    taxi(w, true, 240, w.look); expect(run.mission.time).toBe(0); expect(run.joining).toMatch(/^Wait here for Two/);
    let t = 0, wide = 0; for (; t < 70 && run.holding; t += STEP) { c.throttle = 0; c.brake = true; c.yaw = 0; w.tick(); w.look(); }
    expect(t).toBeLessThan(45); expect(w.seen.near).toBeGreaterThan(12); expect(w.seen.jump).toBeLessThan(15);
    for (const q of run.wings) { expect(Math.abs(q.pos.x - s.pos.x - q.who.side * 15)).toBeLessThan(1.5); wide = Math.max(wide, Math.abs(q.pos.z - s.pos.z)); expect(q.taxi).toBeNull(); expect(q.door).toBe(0); }
    expect(wide).toBeLessThan(25); expect(run.radio.log.map(q => q.text).join()).toMatch(/Rolling out behind you.*On your left, ready/);
    // And up together, straight along the runway: the grass beside it breaks the wheels.
    c.brake = false; c.throttle = 1; for (t = 0; t < 60 && !run.wings.every(q => q.climbing); t += STEP) { c.pitch = len(s.vel) > 75 ? 0.4 : 0; c.yaw = s.onGround ? clamp(-axes(s.att).fwd.x * 4, -1, 1) : 0; w.tick(); }
    expect(s.crashed).toBeNull(); expect(run.wings.every(q => q.climbing)).toBe(true); expect(run.mission.time).toBeGreaterThan(5);
  });
  it('come after you if you do not wait, and the clock runs from your take-off', () => {
    const w = group('geese'), { run, s, c } = w; taxi(w);
    c.brake = false; c.yaw = 0; c.throttle = 1; let t = 0;
    for (; t < 90 && !run.wings.every(q => q.climbing); t += STEP) { c.pitch = s.onGround ? len(s.vel) > 75 ? 0.4 : 0 : 0; w.tick(); if (len(s.vel) > 40) expect(run.holding).toBe(false); if (s.pos.y > FIELD.elevation + 400) break; }
    for (; t < 120 && !run.wings.every(q => q.climbing || !q.grounded); t += STEP) { Object.assign(s, { pos: v3(0, 900, -6000), vel: v3(0, 0, -200), onGround: false }); run.step(s, STEP); w.look(); }
    expect(run.wings.every(q => !q.grounded)).toBe(true);
  });
  it('wait at the bars while you point the wrong way, and the mission does not wait for ever', () => {
    const { run, s } = group('geese'); Object.assign(s, { spin: 1, awake: 9, pos: v3(0, s.pos.y, 1250), att: fromHeadingPitch(Math.PI, 0) });
    let t = 0; for (; t < 120 && run.holding; t += STEP) run.step(s, STEP);
    expect(t).toBeGreaterThan(55); expect(t).toBeLessThan(65);
    for (; t < 120; t += STEP) run.step(s, STEP);
    for (const q of run.wings) { expect(q.pos.x).toBeGreaterThan(55); expect(q.pos.x).toBeLessThan(130); expect(len(q.vel)).toBe(0); }
    // Turned round, you let them in ahead of you.
    s.att = fromHeadingPitch(0, 0); for (; t < 200 && run.wings.some(q => q.taxi); t += STEP) run.step(s, STEP);
    expect(t).toBeLessThan(170);
  });
  it('stand beside you at once when you skip the way', () => {
    const { run, s, tick } = group('geese'); run.hurry(s); tick(); expect(run.holding).toBe(false); expect(run.wings.map(q => [Math.round(q.pos.x), q.taxi])).toEqual([[-15, null], [15, null]]);
  });
});

describe('driving back in', () => {
  it.each([['off the middle line', 0, 700, 0, 40], ['from the north', 0, -700, Math.PI, 60], ['from the north end', 0, -300, 0, 10], ['along the taxiway', 170, 700, Math.PI, 5], ['from the south', 170, 1140, 0, 5]] as const)('is found with keys, %s, through open doors that shut behind you', (_, x, z, h, v) => {
    useRegion('border');
    const s: Flight = Object.assign(createFlight('runway'), { pos: v3(x, FIELD.elevation + GEAR_HEIGHT, z), att: fromHeadingPitch(h, 0), vel: v3(Math.sin(h) * v, 0, -Math.cos(h) * v), flown: true }), c = hands();
    let t = 0, slow = Infinity;
    for (; t < 300 && !inPlace(s); t += STEP) {
      const { at, what } = next(s), { fwd } = axes(s.att), dx = at.x - s.pos.x, dz = at.z - s.pos.z, off = Math.atan2(dx, -dz) - Math.atan2(fwd.x, -fwd.z), a = Math.atan2(Math.sin(off), Math.cos(off)), d = Math.hypot(dx, dz), speed = len(s.vel);
      const left = HOME.x - s.pos.x, want = what === HOME.name ? Math.min(6, left < 2 ? 0 : 2 + left / 10) : d < 110 || Math.abs(a) > 0.3 ? 6 : 14;
      c.yaw = clamp(c.yaw + clamp((Math.abs(a) < 0.03 ? 0 : Math.sign(a)) - c.yaw, -6 * STEP, 6 * STEP), -1, 1); c.throttle = speed < want - 0.5 ? 0.25 : 0; c.brake = speed > want + 0.5 || want === 0;
      step(s, c); slide(s, STEP); expect(s.crashed).toBeNull(); expect(blocked(s.pos, Math.atan2(axes(s.att).fwd.x, -axes(s.att).fwd.z), s.door)).toBe(false); if (covered(s.pos)) slow = Math.min(slow, s.door!);
    }
    expect(t).toBeLessThan(200); expect(slow).toBe(1); expect(wayIn(s)).toMatch(/shelter 3.*Shift\+S/);
    for (let k = 0; k < 10; k += STEP) slide(s, STEP); expect(s.door).toBe(1);
    s.spin = 0; for (let k = 0; k < 10; k += STEP) slide(s, STEP); expect(s.door).toBe(0);
  });
  it('leads a friend into shelter 2, and everybody else past its doors', () => {
    useRegion('border'); const E = Math.PI / 2, W = -E;
    for (let x = SHELTER.x; x > 200; x -= 0.5) expect(blocked(v3(x, 0, SHELTERS[1]), W, 1, SHELTERS[1])).toBe(false);
    expect(blocked(v3(SHELTER.x, 0, SHELTERS[1]), E, 1)).toBe(true); expect(blocked(v3(SHELTER.x, 0, SHELTER.z), E, 1, SHELTERS[1])).toBe(true); expect(blocked(v3(230, 0, SHELTERS[1]), W, 0, SHELTERS[1])).toBe(true);
    const s = Object.assign(createFlight('runway'), { pos: v3(240, FIELD.elevation + GEAR_HEIGHT, SHELTERS[1]), att: fromHeadingPitch(E, 0), flown: true, berth: SHELTERS[1] });
    expect(inPlace(s)).toBe(true); expect(wayIn(s)).toMatch(/shelter 2.*Shift\+S/); expect(inPlace({ ...s, berth: undefined })).toBe(false);
  });
});
const FUEL = (s: Flight) => createFlight('runway').fuel - s.fuel;

describe('walls on the ground', () => {
  const at = (x: number, z: number, heading: number, speed: number, door?: number): Flight => Object.assign(createFlight('runway'), { pos: v3(x, FIELD.elevation + GEAR_HEIGHT, z), att: fromHeadingPitch(heading, 0), vel: v3(Math.sin(heading) * speed, 0, -Math.cos(heading) * speed), door });
  const roll = (s: Flight, c: Controls, seconds: number) => { for (let t = 0; t < seconds; t += STEP) step(s, c); };
  it('leave room in the shelter, and none through its shut doors', () => {
    useRegion('border'); const W = -Math.PI / 2;
    expect(blocked(v3(SHELTER.x, 0, SHELTER.z), W, 0)).toBe(false);
    for (const side of [-2, 0, 2]) for (let x = SHELTER.x; x > 200; x -= 0.5) expect(blocked(v3(x, 0, SHELTER.z + side), W, 1)).toBe(false);
    expect(blocked(v3(230, 0, SHELTER.z), W, 0)).toBe(true); expect(blocked(v3(217.5, 0, SHELTER.z + 4), W, 1)).toBe(true);
    const s = at(SHELTER.x, SHELTER.z, W, 0, 0); roll(s, { ...hands(), throttle: 0.15 }, 20);
    expect(s.pos.x).toBeGreaterThan(229); expect(s.crashed === null || s.crashed === 'You drove into a building').toBe(true);
  });
  it('stop a slow jet, which can still turn away, and end the flight of a fast one', () => {
    useRegion('border');
    const s = at(340, 320, Math.PI / 2, 4), c = { ...hands(), throttle: 0.1 }; roll(s, c, 5);
    expect(s.crashed).toBeNull(); expect(s.pos.x).toBeLessThan(348);
    c.yaw = 1; roll(s, c, 25); expect(s.crashed).toBeNull(); expect(axes(s.att).fwd.x).toBeLessThan(0.3);
    const f = at(330, 320, Math.PI / 2, 15); roll(f, hands(), 5); expect(f.crashed).toBe('You drove into a building');
  });
  it('stand where the buildings of the airfield stand', () => {
    useRegion('border');
    for (const b of new Structures({ patch() {} }).list.filter(q => /hangar|tower|building|station|tank|shelter/.test(q.name) && Math.abs(q.pos.x) < 600)) expect(WALLS.some(([x, z, w, d]) => Math.abs(b.pos.x - x) <= w && Math.abs(b.pos.z - z) <= d) || b.pos.z === SHELTER.z, b.name).toBe(true);
  });
});
