import { beforeAll, describe, expect, it, vi } from 'vitest';
import { STEP, axes, createFlight, headingOf, step } from '../src/sim/flight';
import { LESSON, Lesson, type Part, STEPS } from '../src/sim/lesson';
import { clamp, len } from '../src/sim/math';
import { approach, wrap180 } from '../src/sim/nav';
import { relative } from '../src/sim/radar';
import { leadDirection } from '../src/sim/weapons';
import { FIELD } from '../src/sim/terrain';
import { read } from './reader';
import type { Input } from '../src/input/input';
import { useRegion } from './heights';

const RAD = Math.PI / 180;
const hear: Record<string, (e: unknown) => void> = {};
let make: () => Input;
beforeAll(async () => {
  useRegion('gotland');
  vi.stubGlobal('addEventListener', (name: string, f: (e: unknown) => void) => { hear[name] = f; });
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('HTMLInputElement', class {}); vi.stubGlobal('HTMLSelectElement', class {});
  const { Input: Real } = await import('../src/input/input');
  make = () => new Real();
});

/**
 * Flies with the game's own keyboard code: keys are down or up, never half pressed. `late` is how many
 * seconds pass before this pilot reacts to what the displays show.
 */
function fly(part: Part, late: number) {
  const s = createFlight(part === 'takeoff' ? 'runway' : 'air'), l = new Lesson(part), input = make(), c = input.controls;
  l.place(s);
  input.flying = true;
  input.reset(part !== 'takeoff', false);
  input.onKey = code => { if (code === 'KeyG' && !s.onGround) c.gear = !c.gear; if (code === 'KeyX') l.launch(s); if (code === 'KeyL') l.tower.ask(s); };
  const down = new Set<string>();
  const set = (code: string, on: boolean) => { if (on === down.has(code)) return; if (on) down.add(code); else down.delete(code); hear[on ? 'keydown' : 'keyup']({ code, preventDefault() {} }); };
  const tap = (code: string) => { set(code, true); set(code, false); };
  const steps: string[] = [], hints = new Set<string>(), seen: { climb: number | null; bank: number; want: number }[] = [];
  let was = 0, tapped = -9;
  for (let i = 0; i < 60 * 60 * 35 && !s.crashed && l.phase !== 'done'; i++) {
    const id = l.task, kt = len(s.vel) * 1.944, bank = Math.asin(clamp(-axes(s.att).right.y, -1, 1)), path = Math.asin(s.vel.y / (len(s.vel) || 1)), h = headingOf(axes(s.att).fwd);
    if (steps.at(-1) !== id) steps.push(id);
    const hint = l.alert(s); if (hint && !hint.startsWith('Missile')) hints.add(hint);
    const f = l.fix(s);
    let turn = f ? wrap180((Math.atan2(f.pos.x - s.pos.x, -(f.pos.z - s.pos.z)) - h) / RAD) * RAD : 0, climb: number | null = 0, want = 275, most = 0.7;
    const once = (code: string) => { if (l.time - tapped > 1.5) { tapped = l.time; tap(code); } };
    if (id === 'ask' || id === 'call') once('KeyL');
    if (id === 'lift') climb = kt > 140 ? 0.13 : null;
    if (id === 'gear') { climb = 0.1; once('KeyG'); }
    if (id === 'climb') climb = 0.13;
    if (id === 'missile') { want = 320; if (l.weapons.locked) once('KeyX'); }
    if (id === 'back' || id === 'call' || id === 'line') { want = 250; climb = clamp((LESSON.height - s.pos.y) / 1500, -0.1, 0.1); }
    if (id === 'slow' || id === 'wheels' || id === 'land') {
      want = id === 'slow' ? 190 : 150;
      if (id === 'wheels') once('KeyG');
      most = 0.35;
      const a = approach(s.pos, h);
      if (a) { turn = wrap180((Math.atan2(a.target.x - s.pos.x, -(a.target.z - s.pos.z)) - h) / RAD) * RAD; climb = Math.atan2(a.target.y - s.pos.y, Math.hypot(a.target.x - s.pos.x, a.target.z - s.pos.z)); }
      else climb = -0.03;
      if (id === 'land' && s.pos.y < FIELD.elevation + 12) { climb = -0.02; turn = 0; }
    }
    const plan = read(l, s);
    if (plan) { turn = plan.turn / 2; climb = plan.climb + (plan.hard ? 0.1 : 0); want = plan.want; most = 1.2; }
    set('KeyC', false);
    if (id === 'cannon' && f) {
      want = 300;
      const a = leadDirection(s, f), r = relative(s, { x: s.pos.x + a.x * 1e4, y: s.pos.y + a.y * 1e4, z: s.pos.z + a.z * 1e4 });
      turn = r.azimuth * 2.5; climb = path + r.elevation;
      set('KeyC', Math.abs(r.azimuth) < 0.035 && Math.abs(r.elevation) < 0.035 && relative(s, f.pos).range < 1100);
    }
    seen.push({ climb, bank: clamp(turn * 2.5, -most, most), want });
    const now = seen[Math.max(0, seen.length - 1 - Math.round(late * 60))];
    // Looks a little ahead, as anybody does after a minute: ease off before the mark, not on it.
    const rate = (path - was) / STEP; was = path;
    const pitch = now.climb === null ? 0 : now.climb - path - rate * 0.35, roll = now.bank - bank;
    set('ArrowDown', pitch > 0.015); set('ArrowUp', pitch < -0.015);
    set('ArrowRight', !s.onGround && roll > 0.07); set('ArrowLeft', !s.onGround && roll < -0.07);
    if (id === 'power') { if (c.off) input.engine(); set('KeyW', true); }
    else if (id === 'stop') { for (const k of ['ArrowDown', 'ArrowUp', 'KeyW']) set(k, false); set('KeyS', true); set('Space', true); }
    else if (['ask', 'lift', 'gear', 'climb', 'level'].includes(id)) set('KeyW', false);
    else { set('KeyW', kt < now.want - 6 && c.throttle < 0.85); set('KeyS', kt > now.want + 6 && c.throttle > 0.05); set('Space', kt > now.want + 25 && !s.onGround); }
    if (plan?.burner) { set('KeyW', true); set('KeyS', false); set('Space', false); }
    if (c.burner !== !!plan?.burner && (c.burner || c.throttle >= 0.95)) c.burner = !c.burner;
    input.update(STEP);
    l.weapons.trigger = input.trigger;
    step(s, c);
    l.step(s, STEP);
  }
  return { s, l, steps, hints: [...hints] };
}

describe('a newcomer with only the keyboard', () => {
  for (const late of [0, 0.25]) it(`finishes the training, reacting after ${late} seconds`, () => {
    const { s, l, steps, hints } = fly('takeoff', late);
    console.log('late', late, 'minutes', (l.time / 60).toFixed(1), s.crashed, l.task, 'touchdown', s.touchdown.toFixed(1), 'at', s.pos.x.toFixed(0), s.pos.z.toFixed(0), hints);
    expect(s.crashed).toBeNull();
    expect(l.phase).toBe('done');
    expect(new Set(steps)).toEqual(new Set(STEPS.map(p => p.id)));
    expect(l.time).toBeLessThan(26 * 60);
  });
  for (const part of ['displays', 'weapons', 'defence', 'landing'] as const) it(`finishes from the ${part}`, () => {
    const { s, l } = fly(part, 0.15);
    expect(s.crashed).toBeNull();
    expect(l.phase).toBe('done');
  });
});
