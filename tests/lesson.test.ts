import { beforeAll, describe, expect, it } from 'vitest';
import { type Controls, STEP, axes, createFlight, headingOf, step } from '../src/sim/flight';
import { COURSES, type CourseId, LESSON, Lesson, type Part, STEPS } from '../src/sim/lesson';
import { forTouch } from '../src/input/wording';
import { read } from './reader';
import { clamp, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { groundHeight } from '../src/sim/terrain';
import { approach, steer } from '../src/sim/nav';
import { leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';

beforeAll(() => useRegion('gotland'));
const RAD = Math.PI / 180;

/** Does what each instruction says and nothing else. `skill` false never fires the cannon. */
function fly(part: Part = 'takeoff', skill = true, mess?: (l: Lesson, c: Controls, s: ReturnType<typeof createFlight>) => void, course: CourseId = 'full') {
  const s = createFlight(part === 'takeoff' ? 'runway' : 'air'), l = new Lesson(part, course), seen: string[] = [], alerts = new Set<string>();
  l.place(s);
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: s.power, burner: false, brake: false, gear: s.gear };
  for (let i = 0; i < 60 * 60 * 35 && !s.crashed && l.phase !== 'done'; i++) {
    const id = l.task, kt = len(s.vel) * 1.944, bank = Math.asin(clamp(-axes(s.att).right.y, -1, 1)), path = Math.atan2(s.vel.y, Math.hypot(s.vel.x, s.vel.z));
    if (seen.at(-1) !== id) seen.push(id);
    const hint = l.alert(s); if (hint && !hint.startsWith('Missile')) alerts.add(hint);
    const to = (turn: number, climb: number, most = 0.8) => { c.roll = clamp((clamp(turn * 3, -most, most) - bank) * 1.5, -1, 1); c.pitch = clamp((climb - path) * 2, -0.4, 0.5); };
    const speed = (want: number) => { c.throttle = clamp(0.5 + (want - kt) * 0.03, 0, 1); c.brake = !s.onGround && kt > want + 25; };
    const f = l.fix(s), turn = f ? steer(s.pos, headingOf(s.vel), { name: '', x: f.pos.x, z: f.pos.z }).turn * RAD : 0;
    l.weapons.trigger = false;
    c.pitch = c.roll = 0;
    if (id === 'ask' || id === 'call') l.tower.ask(s);
    const plan = read(l, s);
    c.burner = false;
    if (plan) { to(plan.turn, plan.climb, 1.3); speed(plan.want); c.burner = plan.burner; if (plan.burner) { c.throttle = 1; c.brake = false; } if (plan.hard) c.pitch = 0.8; }
    else if (id === 'ask') c.throttle = 0;
    else if (id === 'power') c.throttle = 1;
    else if (id === 'lift') c.pitch = kt > 140 ? 0.5 : 0;
    else if (id === 'gear') { c.gear = false; to(0, 0.12); }
    else if (id === 'climb') to(0, 0.15);
    else if (id === 'level') to(0, 0);
    else if (id === 'turn') { to(turn, 0); speed(275); }
    else if (id === 'speed') { to(0, 0); speed(275); }
    else if (id === 'missile') { to(turn, 0); speed(330); if (l.weapons.locked && !l.weapons.flying.length) l.launch(s); }
    else if (id === 'cannon' && f) {
      const { right, up, fwd } = axes(s.att), a = leadDirection(s, f), dot = (p: typeof a, q: typeof a) => p.x * q.x + p.y * q.y + p.z * q.z;
      speed(290);
      if (len({ x: f.pos.x - s.pos.x, y: f.pos.y - s.pos.y, z: f.pos.z - s.pos.z }) < 300 || dot(a, fwd) < 0.9) to(0.2, 0.05);
      else { c.roll = clamp((clamp(dot(a, right) * 7, -1, 1) - bank) * 2.5, -1, 1); c.pitch = clamp(dot(a, up) * 9, -0.4, 0.6); l.weapons.trigger = skill && l.weapons.onTarget(s, f); }
    } else if (id === 'back' || id === 'call' || id === 'line') { to(turn, clamp((LESSON.height - s.pos.y) / 1500, -0.1, 0.1)); speed(250); }
    else if (id === 'stop') { c.throttle = 0; c.brake = true; }
    else {
      const a = approach(s.pos, headingOf(axes(s.att).fwd));
      if (id === 'wheels') c.gear = true;
      speed(id === 'slow' ? 190 : 152);
      if (a) to(steer(s.pos, headingOf(s.vel), { name: '', x: a.target.x, z: a.target.z }).turn * RAD, Math.atan2(a.target.y - s.pos.y, Math.hypot(a.target.x - s.pos.x, a.target.z - s.pos.z)), 0.5);
    }
    mess?.(l, c, s);
    step(s, c);
    l.step(s, STEP);
  }
  return { s, l, seen, alerts };
}

describe('training flight', () => {
  it('can be finished by doing exactly what it says, in a sensible time', () => {
    const { s, l, seen, alerts } = fly();
    console.log('training minutes', (l.time / 60).toFixed(1), [...alerts]);
    expect(s.crashed).toBeNull();
    expect(l.phase).toBe('done');
    expect(seen).toEqual(STEPS.map(p => p.id));
    expect(l.time).toBeLessThan(25 * 60);
  });
  for (const course of ['flying', 'weapons', 'defence', 'displays'] as const) it(`teaches ${course} on its own`, () => {
    const { s, l, seen } = fly(COURSES[course].parts[0], true, undefined, course);
    console.log(course, 'minutes', (l.time / 60).toFixed(1), 'hits', l.struck, 'ships', l.hulks.length);
    if (course === 'weapons') expect(l.hulks.map(h => h.sunk !== null)).toEqual([true, true]);
    expect(s.crashed).toBeNull();
    expect(l.phase).toBe('done');
    expect(seen).toEqual(STEPS.filter(p => COURSES[course].parts.includes(p.part)).map(p => p.id));
    // Trying again begins with the same topic.
    expect(l.part).toBe(COURSES[course].parts[0]);
    expect(l.damage.whole).toBe(true);
  });
  for (const part of ['displays', 'weapons', 'defence', 'landing'] as const) it(`starts again at the ${part}`, () => {
    const { s, l, seen } = fly(part);
    expect(s.crashed).toBeNull();
    expect(l.phase).toBe('done');
    expect(seen[0]).toBe(STEPS.find(p => p.part === part)!.id);
  });
  it('goes on when somebody never hits with the cannon', () => {
    const { l } = fly('weapons', false);
    expect(l.phase).toBe('done');
  });
  it('sends you round again after a missed approach instead of leaving you lost', () => {
    let missed = false, over = false;
    const { l, s, seen } = fly('landing', true, (l, c, s) => {
      if (l.task === 'land' && !over && (missed || s.pos.y < 200)) { missed = true; c.throttle = 1; c.brake = false; c.roll = 0; c.pitch = s.vel.y < 8 ? 0.15 : 0; }
      else if (missed) over = true;
    });
    expect(seen.filter(x => x === 'back').length).toBe(2);
    expect(s.crashed).toBeNull();
    expect(l.phase).toBe('done');
  });
  for (const id of ['chaff', 'run', 'heat'] as const) it(`hits you if you ignore the ${id} missile, breaks nothing, and does not keep you for ever`, () => {
    const s = createFlight('air'), l = new Lesson('defence', 'defence'), steps = STEPS.filter(p => p.part === 'defence');
    l.place(s);
    (l as unknown as { go(i: number, s: object): void }).go(steps.findIndex(p => p.id === id), s);
    for (let i = 0; i < 60 * 200 && l.task === id && l.phase !== 'done'; i++) { s.pos.x += s.vel.x * STEP; s.pos.z += s.vel.z * STEP; l.step(s, STEP); }
    expect(l.struck).toBe(LESSON.tries);
    expect(l.damage.whole).toBe(true);
    expect(l.phase === 'done' || l.task !== id).toBe(true);
  });
  for (const part of ['displays', 'weapons', 'defence', 'landing'] as const) it(`puts the old ships on open water, seen from the ${part} flight`, () => {
    const s = createFlight('air'), l = new Lesson(part);
    l.place(s);
    for (let h = 0; h < 6; h++) {
      s.att = fromHeadingPitch(h, 0);
      (l as unknown as { go(i: number, s: object): void }).go(STEPS.findIndex(p => p.id === 'guided'), s);
      const { x, z } = l.hulks.at(-1)!.pos;
      expect(groundHeight(x, z)).toBeLessThanOrEqual(0);
      expect(l.weapons.kind).toBe('ag');
    }
  });
  for (const id of ['guided', 'bomb'] as const) it(`goes on when somebody only ever flies past the ship: ${id}`, () => {
    const s = createFlight('air'), l = new Lesson('weapons', 'weapons');
    l.place(s);
    (l as unknown as { go(i: number, s: object): void }).go(id === 'guided' ? 2 : 3, s);
    for (let i = 0; i < 60 * 900 && l.task === id && l.phase !== 'done'; i++) { s.pos.x += s.vel.x * STEP; s.pos.z += s.vel.z * STEP; l.step(s, STEP); }
    expect(l.phase === 'done' || l.task !== id).toBe(true);
  });
  it('wants the bomb, not another missile, and gives you more bombs', () => {
    const s = createFlight('air'), l = new Lesson('weapons', 'weapons');
    l.place(s); l.step(s, STEP);
    (l as unknown as { go(i: number, s: object): void }).go(3, s);
    expect(l.weapons.kind).toBe('mk');
    s.vel = v3(); s.att = fromHeadingPitch(Math.PI / 2, 0);
    const first = l.hulks.at(-1)!;
    s.pos = v3(first.pos.x - 4000, 900, first.pos.z);
    l.weapons.choose('ag', null);
    for (let i = 0; i < 60 * 30 && first.sunk === null; i++) { if (l.weapons.locked) l.launch(s); l.step(s, STEP); }
    expect(first.sunk).not.toBeNull();
    expect(l.task).toBe('bomb'); expect(l.weapons.kind).toBe('mk'); expect(l.hulks.at(-1)!.sunk).toBeNull();
    expect(l.objective(s)).toMatch(/hold X/);
  });
  it('keeps the bomb while the ship is not ahead, and drops it by itself when it is', () => {
    const s = createFlight('air'), l = new Lesson('weapons', 'weapons');
    l.place(s); l.step(s, STEP);
    (l as unknown as { go(i: number, s: object): void }).go(3, s);
    const ship = l.hulks.at(-1)!;
    s.pos = v3(ship.pos.x - 3000, 780, ship.pos.z);
    l.step(s, STEP);
    s.vel = v3(0, 0, -150); expect(l.launch(s)).toMatch(/Not yet/);
    s.vel = v3(150, 0, 0); s.att = fromHeadingPitch(Math.PI / 2, 0); expect(l.launch(s)).toMatch(/Keep holding/);
    expect(l.weapons.used.missiles).toBe(0);
    l.weapons.salvo = true;
    for (let i = 0; i < 60 * 40 && l.phase !== 'done'; i++) { s.pos.x += s.vel.x * STEP; l.step(s, STEP); }
    expect(ship.sunk).not.toBeNull(); expect(l.weapons.used.missiles).toBe(1);
  });
  it('gives no warning of the heat seeker before it is fired', () => {
    const s = createFlight('air'), l = new Lesson('defence', 'defence');
    l.place(s);
    (l as unknown as { go(i: number, s: object): void }).go(5, s);
    for (let i = 0; i < 60 * 5; i++) l.step(s, STEP);
    expect(l.task).toBe('heat'); expect(l.watched(s)).toBeNull(); expect(l.missiles).toHaveLength(0);
  });
  it('says every step in a few words that also fit a touch screen', () => {
    const s = createFlight('air'), l = new Lesson();
    for (let i = 0; i < STEPS.length; i++) {
      (l as unknown as { index: number }).index = i;
      for (const sees of [true, false]) { l.sees = sees; const text = l.objective(s); expect(text.length).toBeLessThan(230); expect(forTouch(text)).not.toMatch(/[Pp]ress/); }
    }
  });
  it('gives new missiles and keeps the drone in front of you', () => {
    const s = createFlight('air'), l = new Lesson('weapons');
    l.place(s);
    l.step(s, STEP);
    const first = l.drone!.pos;
    s.att = fromHeadingPitch(-Math.PI / 2, 0);
    for (let i = 0; i < 60 * 5; i++) l.step(s, STEP);
    expect(l.drone!.pos.x).toBeLessThan(first.x);
    expect(l.task).toBe('missile');
  });
  it('names the swapped arrow key, and every instruction is short enough to read in flight', () => {
    const s = createFlight('air');
    for (const part of ['takeoff', 'weapons', 'landing'] as const) {
      const l = new Lesson(part);
      l.pull = 'Up arrow'; l.push = 'Down arrow';
      expect(l.objective(s).length).toBeLessThan(190);
    }
    const l = new Lesson();
    l.pull = 'Up arrow';
    s.onGround = true;
    (l as unknown as { index: number }).index = STEPS.findIndex(p => p.id === 'lift');
    expect(l.objective(s)).toContain('Up arrow');
  });
});
