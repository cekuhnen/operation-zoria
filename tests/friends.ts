import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Duel } from '../src/sim/duel';
import { random } from '../src/sim/intercept';
import type { Level } from '../src/sim/levels';
import { loadout } from '../src/sim/loadout';
import { type Vec3, clamp, cross, dot, len, norm, v3 } from '../src/sim/math';
import type { Json } from '../src/sim/shared';
import { Sortie, crewTime } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { Together } from '../src/sim/together';
import { leadDirection } from '../src/sim/weapons';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export interface Side { s: Flight; run: Sortie; m: Duel; link: Together; c: Controls; /** Does nothing but fly straight. */ idle: boolean; out: boolean; done: boolean; time: number }
/** The line between the two: how long a message takes in seconds, how much that changes, and how many of the quick ones get lost. */
export interface Line { delay: number; jitter: number; loss: number }
export const GOOD: Line = { delay: 0.04, jitter: 0.02, loss: 0 }, BAD: Line = { delay: 0.12, jitter: 0.06, loss: 0.1 };

/** Two players on two computers, in one test. Each has its own flight, its own mission and its own clock. */
export function friends(kind: 'duel' | 'geese', seed: number, level: Level, line: Line = GOOD) {
  const task = { kind, seed, level }, load = loadout(4), crew = crewTime(task, load), dice = random(seed ^ 0x77), post: { at: number; sure: boolean; to: number; text: string }[] = [], last = [0, 0], sent = { bytes: 0, count: 0, most: 0 };
  let now = 0;
  const sides = [true, false].map((leads, i): Side => {
    const s = createFlight('runway'), run = new Sortie(task, load, { leads, crew });
    s.fuel = run.fuel;
    run.lineUp(s);
    const link = run.link = new Together(run, leads, (fast, x) => {
      if (fast && dice() < line.loss) return;
      const text = JSON.stringify(x), at = now + line.delay + dice() * line.jitter;
      sent.bytes += text.length; sent.count++; sent.most = Math.max(sent.most, text.length);
      post.push({ at: fast ? at : last[i] = Math.max(at, last[i]), sure: !fast, to: 1 - i, text });
      // Two clocks never show the same time.
    }, () => now + i * 1234.5);
    return { s, run, m: run.mission as Duel, link, c: { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: true, brake: false, gear: true }, idle: false, out: false, done: false, time: 0 };
  });
  /** Both one step on. */
  const tick = (each?: (side: Side, i: number) => void) => {
    now += STEP;
    for (const p of post.filter(p => p.at <= now).sort((a, b) => a.at - b.at)) { post.splice(post.indexOf(p), 1); sides[p.to].link.take(JSON.parse(p.text) as Json); }
    sides.forEach((q, i) => {
      if (q.done) return;
      q.time += STEP;
      if (q.out) { q.run.watch(q.s, STEP); if (q.m.phase !== 'defend') q.done = true; return; }
      if (!q.idle) fly(q);
      each?.(q, i);
      step(q.s, q.m.damage.limit(q.c));
      q.run.step(q.s, STEP);
      if (q.s.crashed) { if (q.run.bailOut(q.s)) q.out = true; else { q.link.finish(); q.done = true; } }
      else if (q.m.phase === 'done' || q.m.phase === 'failed') q.done = true;
    });
  };
  /** Both in the air already, side by side. */
  const airborne = (at: Vec3, vel: Vec3) => sides.forEach((q, i) => { const d = norm(vel); Object.assign(q.s, createFlight('air'), { fuel: q.s.fuel, pos: v3(at.x + d.z * 60 * i, at.y, at.z - d.x * 60 * i), vel: { ...vel }, flown: true }); q.c.gear = false; });
  return { sides, tick, airborne, sent, line: post, now: () => now };
}
export type Friends = ReturnType<typeof friends>;

/** A fair pilot: takes off, goes for the chosen target, uses missiles, cannon and flares, and flies home. */
export function fly({ s, m, c, time }: Side) {
  const { right, up, fwd } = axes(s.att), v = len(s.vel);
  m.weapons.trigger = false;
  c.throttle = 1; c.brake = false;
  if (s.onGround || s.pos.y - groundHeight(s.pos.x, s.pos.z) < 60 && !s.flown) { c.burner = true; c.roll = 0; c.pitch = v > 78 ? 0.35 : 0; c.gear = true; return; }
  c.gear = false;
  const f = m.fix(s);
  let want = f ? norm(sub(f.pos, s.pos)) : norm(v3(-s.pos.x, 3000 - s.pos.y, -s.pos.z));
  if (f) {
    const d = len(sub(f.pos, s.pos)), i = Math.floor(time * 60);
    if (d < 1500) want = leadDirection(s, f);
    m.weapons.trigger = d < 1000 && !m.weapons.doubt && m.weapons.onTarget(s, f);
    if (m.weapons.locked && !m.weapons.long && !m.weapons.doubt && m.weapons.missiles && i % 60 === 0) m.launch(s);
    const t = m.threat(s), k = m.missiles.find(x => !x.spent && x.target === 0);
    if (t && k) { want = norm(cross(norm(sub(k.pos, s.pos)), v3(0, 1, 0))); if (t.range < 1500 && i % 40 === 0) m.drop(s); }
  }
  for (let t = 1; t < 9; t++) if (s.pos.y + s.vel.y * t < groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) + 250) { want = norm(v3(fwd.x, 0.6, fwd.z)); break; }
  const x = dot(want, right), y = dot(want, up), z = dot(want, fwd), off = Math.acos(clamp(z, -1, 1)), bank = off > 0.06 ? Math.atan2(x, y + 0.02) : Math.asin(clamp(-right.y, -1, 1)) * -0.5 + x * 3;
  c.roll = clamp(bank * 1.6, -1, 1);
  c.pitch = clamp(off * (Math.abs(bank) < 0.9 ? 2.2 : 0.2) * (y < 0 && off < 0.3 ? -0.5 : 1), -0.4, 0.8);
  c.burner = v < 190;
}
