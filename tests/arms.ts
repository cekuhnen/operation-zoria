import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { PRESETS, type Rails } from '../src/sim/loadout';
import { clamp, len, norm, v3 } from '../src/sim/math';
import { Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { bombMark } from '../src/sim/weapons';

export const load = (kind: 'strike' | 'ships' | 'raid' | 'duel', name: string) => ({ rails: [...PRESETS[kind]!.find(p => p.name === name)!.rails] as Rails, pod: false });

/** A fair pilot with the real controls who can use every weapon: radar hunters first, then the rest, at one height. */
export function strikeWith(seed: number, level: Level, name: string, height: number, sea = false, minutes = 9, late = 0) {
  const s: Flight = createFlight('air'), m = new Strike(seed, load(sea ? 'ships' : 'strike', name), level, {}, sea);
  m.prepare(100 + late);
  s.pos = v3(0, 900, 0);
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  let i = 0, fired = -999, out = false, last = Infinity;
  for (; i < 3600 * minutes && !s.crashed && m.phase === 'strike'; i++) {
    const w = m.weapons, hunter = w.count('arm') > 0 && m.sites.some(t => t.radar && !t.gone) && !w.flying.some(q => q.kind === 'arm' && !q.spent);
    if (hunter && !m.sites[m.selected]?.radar && i % 20 === 0) m.next();
    const { right, up, fwd } = axes(s.att), f = m.fix(s)!, dx = f.pos.x - s.pos.x, dz = f.pos.z - s.pos.z, d = Math.hypot(dx, dz), missile = m.threat(s);
    // Wait far away until the radar is silent, if a hunter is on board.
    const near = hunter ? 9500 : w.seeker.free ? 600 : 1500;
    out = out ? d < (hunter ? 13000 : 9000) : d < near;
    if (missile && missile.range < 1800 && i % 40 === 0) m.drop(s);
    let floor = -Infinity;
    for (let t = 0; t < 9; t += 0.5) floor = Math.max(floor, groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) - t * 6);
    const want = out ? (hunter ? v3(-dx / d, 0, -dz / d) : norm(v3(fwd.x, 0, fwd.z))) : v3(dx / d, 0, dz / d);
    if (missile) { const k = v3(s.pos.x - missile.pos.x, 0, s.pos.z - missile.pos.z), n = norm(k); want.x = n.x * 0.3 - n.z; want.z = n.z * 0.3 + n.x; }
    const y = clamp((floor + (missile ? 60 : height) - s.pos.y) / 700, -0.2, 0.3), l = Math.hypot(s.vel.x, s.vel.z), turn = Math.atan2((want.z * s.vel.x - want.x * s.vel.z) / l, (want.x * s.vel.x + want.z * s.vel.z) / l);
    const bank = Math.asin(clamp(-right.y, -1, 1));
    c.roll = clamp((clamp(turn * (w.seeker.free ? 8 : 3), -1.15, 1.15) - bank) * 2, -1, 1);
    c.pitch = clamp((y - s.vel.y / len(s.vel)) * 3 + (1 / Math.max(up.y, 0.35) - 1) * 0.12, -0.4, 0.8);
    c.throttle = clamp(0.8 + (230 - len(s.vel)) * 0.02, 0, 1);
    if (w.seeker.free && w.missiles) {
      const b = i % 3 ? null : bombMark(s);
      if (b) { const gap = Math.hypot(b.x - f.pos.x, b.z - f.pos.z); if (gap < 30 && gap > last - 1 && i - fired > 60) { fired = i; m.launch(s); } last = gap; }
    } else if (w.locked && w.missiles && i - fired > 90 && !w.flying.some(q => !q.spent && q.target === m.selected)) { fired = i; m.launch(s); }
    w.trigger = d < 1200 && w.onTarget(s, f);
    step(s, m.damage.limit(c));
    m.step(s, STEP);
  }
  return { s, m, time: i / 60 };
}
