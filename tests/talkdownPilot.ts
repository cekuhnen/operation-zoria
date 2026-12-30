import { type Controls, STEP, axes, createFlight, headingOf, step } from '../src/sim/flight';
import { clamp, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { wrap180 } from '../src/sim/nav';
import { Radio } from '../src/sim/radio';
import { base, groundHeight } from '../src/sim/terrain';
import { Tower } from '../src/sim/tower';

const RAD = Math.PI / 180;
/** Flies home with nothing but what the tower says: no bars, no map. Everything is in metres and degrees. */
export function guided(from: { x: number; z: number; y: number; heading: number; speed?: number; mass?: number }, minutes = 14) {
  const s = createFlight('air'), radio = new Radio(), tower = new Tower(radio), c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0.5, burner: false, brake: false, gear: false };
  s.pos = v3(from.x, from.y, from.z);
  const v = from.speed ?? 180, h0 = from.heading * RAD;
  s.vel = v3(Math.sin(h0) * v, 0, -Math.cos(h0) * v); s.att = fromHeadingPitch(h0, 0.05);
  if (from.mass) s.load = { mass: from.mass, drag: 0.2 };
  let was = 0, lowest = Infinity, rounds = 0;
  tower.step(s, STEP); tower.ask(s);
  for (let i = 0; i < minutes * 3600 && !s.crashed && !(s.onGround && len(s.vel) === 0); i++) {
    const g = tower.guide, kt = len(s.vel) * 1.944, path = Math.asin(clamp(s.vel.y / (len(s.vel) || 1), -1, 1)), bank = Math.asin(clamp(-axes(s.att).right.y, -1, 1));
    let climb = 0, roll = 0;
    if (s.onGround) { c.pitch = c.roll = c.throttle = 0; c.brake = true; }
    else {
      if (g) {
        const o = g.orders, turn = wrap180(o.heading - headingOf(s.vel) / RAD) * RAD, words = g.line(s), high = s.pos.y - base.elevation - 2.4;
        rounds = Math.max(rounds, g.rounds);
        roll = clamp(turn * 2.2, -0.7, 0.7);
        if (o.height !== null) climb = clamp((o.height / 3.281 - s.pos.y) / 900, -0.12, 0.15);
        else climb = high < 22 ? -0.022 : words.includes('for now') ? 0 : words.includes('Too low') ? -0.01 : words.includes('Too high') ? -(+/at ([\d,]+) feet/.exec(words)![1].replace(',', '') / 196.85) / len(s.vel) : -0.0524;
        c.gear = o.wheels; c.brake = kt > o.speed + 20;
        c.throttle = clamp(c.throttle + clamp((o.speed - kt) * 0.02 - (kt - was) * 4, -1, 1) * STEP * 0.6, 0, 1);
        was = kt;
        // Beyond the runway's own ground.
        if (g.stage !== 'final') lowest = Math.min(lowest, s.pos.y - groundHeight(s.pos.x, s.pos.z));
      }
      c.roll = clamp((roll - bank) * 1.6, -1, 1);
      c.pitch = clamp((climb - path) * 3, -0.5, 0.5);
    }
    step(s, c); tower.step(s, STEP); radio.step(STEP);
  }
  const calls = radio.log.filter(q => q.from === 'TOWER');
  return { s, tower, radio, calls, lowest, rounds, minutes: s.time / 60 };
}
