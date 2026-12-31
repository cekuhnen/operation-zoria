import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { clamp, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { cue } from '../src/sim/toss';
import { load } from './arms';
import { scouted } from './scouted';

/** `react` seconds after the cue, how hard the pull is, metres the approach starts beside the line, climb that is held if the bomb has not left yet. */
export interface Hand { speed?: number; react?: number; pull?: number; beside?: number; level?: Level; seed?: number; height?: number; /** Seconds after which the launch key is let go. Otherwise it stays down. */ keep?: number; /** Flies straight on past the target instead of steering at it. */ blind?: boolean; what?: string; /** Which launch site, and whether to come up its hidden valley with the air defence alive. */ site?: number; lane?: boolean }
/** Somebody with the real controls flies low at one target, holds the launch key and pulls up on the cue. */
export function toss(o: Hand = {}) {
  const { speed = 250, react = 0.4, pull = 0.7, beside = 0, height = 90 } = o;
  const m = new Strike(o.seed ?? 3, load('strike', 'Plain bombs'), o.level ?? 'pilot', { site: o.site ?? 0 }), t = m.sites.find(x => x.what === (o.what ?? 'launcher'))!, s: Flight = createFlight('air');
  if (!o.lane) m.sites.forEach(x => { if (x !== t) x.gone = true; });
  scouted(m).selected = t.id;
  s.pos = v3(t.pos.x + beside, 0, t.pos.z + 9000); s.pos.y = groundHeight(s.pos.x, s.pos.z) + height;
  s.att = fromHeadingPitch(0, 0); s.vel = v3(0, 0, -speed); s.gear = false;
  const lane = o.lane ? m.lane! : null, gate = lane?.at(-1), start = lane?.at(-2);
  if (gate && start) {
    const h = Math.atan2(gate.x - start.x, start.z - gate.z);
    s.pos = v3(start.x, groundHeight(start.x, start.z) + height, start.z); s.att = fromHeadingPitch(h, 0); s.vel = v3(Math.sin(h) * speed, 0, -Math.cos(h) * speed);
  }
  let seen = 0, seenBefore = 0, fired = 0;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0.9, burner: false, brake: false, gear: false }, w = m.weapons;
  let said = '', since = -1, left: { climb: number; range: number; g: number; time: number } | null = null, near = Infinity;
  const cues: string[] = [], news: string[] = [];
  for (let i = 0; i < 60 * 110 && !s.crashed && !(left && !w.flying.some(q => !q.spent)); i++) {
    if (i === 30) said = m.launch(s);
    w.salvo = i >= 30 && i < 30 + (o.keep ?? Infinity) * 60;
    const now = w.toss && cue(w.toss), { right, up } = axes(s.att), l = Math.hypot(s.vel.x, s.vel.z), dx = t.pos.x - s.pos.x, dz = t.pos.z - s.pos.z, d = Math.hypot(dx, dz);
    if (now && now !== cues.at(-1)) cues.push(now);
    if (now === 'PULL UP' && since < 0) since = 0;
    if (since >= 0) since += STEP;
    const bank = Math.asin(clamp(-right.y, -1, 1)), climb = s.vel.y / len(s.vel);
    const turn = Math.atan2((dz * s.vel.x - dx * s.vel.z) / l, (dx * s.vel.x + dz * s.vel.z) / l);
    let floor = -Infinity;
    for (let k = 0; k < 8; k++) floor = Math.max(floor, groundHeight(s.pos.x + s.vel.x * k, s.pos.z + s.vel.z * k));
    if (left && start) {
      // Home the way it came, low again.
      const hx = start.x - s.pos.x, hz = start.z - s.pos.z, back = Math.atan2((hz * s.vel.x - hx * s.vel.z) / l, (hx * s.vel.x + hz * s.vel.z) / l);
      const over = s.pos.y - floor, way = Math.sign(back) || 1, tilt = Math.atan2(-right.y, up.y);
      // First on the back and pull the nose down, then round the corner close to the ground.
      if (over + Math.min(0, s.vel.y) * 4 > 200 && climb > -0.2) { c.roll = clamp((way * 2.3 - tilt) * 2, -1, 1); c.pitch = Math.abs(way * 2.3 - tilt) < 0.7 ? 0.85 : 0.1; }
      else {
        // Wings level before anything else while it still sinks, and never pull on the back.
        const lean = climb < -0.06 ? 0.2 : 1.1;
        c.roll = clamp((clamp(back * 3, -lean, lean) - tilt) * 2.5, -1, 1);
        c.pitch = Math.abs(tilt) > 1.3 ? 0 : clamp((clamp((floor + height - s.pos.y) / 500, -0.12, 0.3) - climb) * 4 + (1 / Math.max(up.y, 0.3) - 1) * 0.14, -0.4, 1);
      }
      const shot = m.threat(s);
      if (shot && shot.range < 2500 && i % 40 === 0) m.drop(s);
    } else if (left) { c.roll = clamp((1.2 - bank) * 2, -1, 1); c.pitch = climb > 0.1 ? 0.35 : 0.6; }
    else {
      c.roll = clamp((clamp(o.blind ? 0 : turn * 4, -0.9, 0.9) - bank) * 2, -1, 1);
      const steady = clamp((clamp((floor + height - s.pos.y) / 500, -0.15, 0.25) - climb) * 3 + (1 / Math.max(up.y, 0.35) - 1) * 0.12, -0.4, 0.6);
      c.pitch = since > react ? (climb > 0.62 ? 0 : pull) : steady;
    }
    c.throttle = clamp(0.8 + (speed - len(s.vel)) * 0.02, 0, 1);
    const n = w.used.missiles;
    step(s, m.damage.limit(c)); m.step(s, STEP);
    if (m.news) { news.push(m.news); m.news = ''; }
    if (w.used.missiles > n) left = { climb: Math.asin(climb) * 57.3, range: d, g: s.g, time: i / 60 };
    if (m.visible(s)) { seen += STEP; if (!left && since < 0) seenBefore += STEP; }
    fired = Math.max(fired, m.threat(s) ? 1 : 0);
    near = Math.min(near, d);
  }
  const struck = m.struck;
  return { struck, seen, seenBefore, fired, m, s, t, said, cues, news, left, near, dropped: w.used.missiles };
}
