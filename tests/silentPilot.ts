import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { loadout } from '../src/sim/loadout';
import { type Vec3, clamp, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { SilentShip } from '../src/sim/silent';

const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** A pilot who sees only what the displays show, with the real stick and throttle. Takes off a minute after the ground crew is done. */
export function sail(seed: number, level: Level, pod = true, minutes = 20) {
  const s: Flight = createFlight('air'), m = new SilentShip(seed, loadout(0, pod), level), c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  m.prepare(pod ? 30 : 0);
  const idle = createFlight('runway');
  for (let i = 0; i < 60 * 60; i++) m.step(idle, STEP);
  s.pos = v3(0, 700, 0); s.att = fromHeadingPitch(-Math.PI / 2, 0); s.vel = v3(-200, 0, 0);
  let i = 0, stage = 0, last = -2;
  for (; i < 3600 * minutes && !s.crashed && (m.phase === 'search' || m.phase === 'identify'); i++) {
    const { right, up, fwd } = axes(s.att), f = m.fix(s)!, v = m.selected >= 0 ? m.ships[m.selected] : null, need = m.phase === 'identify' && m.shots.stern ? 1 : -1;
    let to: Vec3 = f.pos, low = 700;
    if (f.source === 'SEARCH') { const a = m.time / 45, r = 7000; if (flat(f.pos, s.pos) < 14000) to = v3(f.pos.x + Math.sin(a) * r, 0, f.pos.z + Math.cos(a) * r); }
    else if (f.name !== 'NO SIGNAL') {
      // First out to a point on the right end of the ship, then towards it, a little to one side.
      if (last !== m.selected * 10 + need) { last = m.selected * 10 + need; stage = 0; }
      const way = v3(f.vel.x / len(f.vel), 0, f.vel.z / len(f.vel)), at = (d: number, side: number) => v3(f.pos.x + way.x * d * need - way.z * side, 0, f.pos.z + way.z * d * need + way.x * side);
      if (!stage && flat(s.pos, at(3200, 0)) < 1000) stage = 1;
      to = stage ? at(0, 250) : at(3200, 0);
      // Past it without a picture: go round again.
      if (stage && ((f.pos.x - s.pos.x) * way.x + (f.pos.z - s.pos.z) * way.z) * need > -100) stage = 0;
      low = 220;
      if (v && !m.view(s, v).no && m.view(s, v).end === (need > 0 ? 'bow' : 'stern')) m.launch(s);
    }
    const dx = to.x - s.pos.x, dz = to.z - s.pos.z, l = Math.hypot(fwd.x, fwd.z), off = Math.atan2((dx * -fwd.z + dz * fwd.x) / l, (dx * fwd.x + dz * fwd.z) / l);
    // A point inside the turning circle can never be reached by turning: fly straight out first.
    const across = Math.abs(dx * -fwd.z + dz * fwd.x) / l, along = (dx * fwd.x + dz * fwd.z) / l, out = Math.abs(off) > 0.35 && Math.hypot(across - 2100, along) < 2100 - (stage ? 0 : 700);
    const bank = Math.asin(clamp(-right.y, -1, 1)), y = clamp((low - s.pos.y) / 900, -0.1, 0.25);
    c.roll = clamp(((out ? 0 : clamp(off * 3, -1.15, 1.15)) - bank) * 2, -1, 1);
    c.pitch = clamp((y - s.vel.y / len(s.vel)) * 3 + (1 / Math.max(up.y, 0.35) - 1) * 0.12, -0.4, 0.8);
    c.throttle = clamp(0.8 + (200 - len(s.vel)) * 0.02, 0, 1);
    step(s, c);
    m.step(s, STEP);
  }
  return { s, m };
}
