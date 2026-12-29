import { another } from './another';
import { Column } from '../src/sim/column';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { clamp, len, norm, v3 } from '../src/sim/math';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { bombMark, leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';

export interface How { load?: string; two?: boolean; /** Metres above the ground on the way in. */ height?: number; /** Attack tanks with the cannon from any side, as a beginner would. */ blunt?: boolean; minutes?: number }
/**
 * A fair pilot with the real stick, throttle, trigger, missile and flare buttons. Fires missiles from a distance first, and then goes in
 * with the cannon: carriers from any side, tanks from behind.
 */
export function fly(seed: number, level: Level, o: How = {}) {
  useRegion('gotland');
  const name = o.load ?? 'Ground missiles', load = { rails: name === 'none' ? PRESETS.column![0].rails.map(() => null) : [...PRESETS.column!.find(p => p.name === name)!.rails], pod: false };
  const run = new Sortie({ kind: 'column', seed, level, wing: o.two ?? false }, load), m = run.mission as Column, s: Flight = createFlight('air');
  // As if just after take-off, half a minute into the mission.
  m.prepare(30);
  s.pos = v3(0, groundHeight(0, 0) + 200, -2500); s.vel = v3(200, 0, 0); s.flown = true;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false }, cruise = o.height ?? 70;
  let i = 0, last = Infinity, away = 0, fired = -999, passes = 0, set = false;
  for (; i < 3600 * (o.minutes ?? 14) && !s.crashed && m.phase === 'strike'; i++) {
    const w = m.weapons, bombs = !m.bare || w.count('arm') > 0 && m.vehicles.some(v => v.radar && !v.gone), free = bombs && !!w.seeker.free, near = free ? 250 : w.seeker.glide ? 900 : 2600;
    // Missiles silence the escort and stop tanks. The cannon is for carriers; tanks only when nothing else is left.
    if (i % 20 === 0 && !o.blunt) {
      const chased = new Set(w.flying.filter(q => !q.spent).map(q => q.target)), first = w.has('arm') && w.count('arm') ? ['sam'] : bombs ? (o.height ?? 0) > 1000 ? ['sam', 'tank', 'apc'] : ['flak', 'sam', 'tank', 'apc'] : ['apc', 'tank'];
      const best = m.vehicles.filter(v => !v.gone && !chased.has(v.id) && first.includes(v.what) && (v.what !== 'flak' || v.armed) && (v.what !== 'sam' || v.radar)).sort((a, b) => first.indexOf(a.what) - first.indexOf(b.what))[0];
      if (best && m.vehicles[m.selected].what !== best.what) for (let k = 0; k < 14 && m.selected !== best.id; k++) m.next();
    }
    const v = m.vehicles[m.selected], { right, up, fwd } = axes(s.att), f = m.fix(s)!, to = v3(f.pos.x - s.pos.x, f.pos.y - s.pos.y, f.pos.z - s.pos.z), d = len(to), flat = Math.hypot(to.x, to.z) || 1, missile = m.threat(s);
    if (run.wing && run.wing.order !== 'attack' && run.wing.missiles && d < 9000 && i % 120 === 0) run.order();
    if (missile && missile.range < 1700 && i % 45 === 0) m.drop(s);
    if (away) away--;
    const ahead = (to.x * fwd.x + to.z * fwd.z) / flat, sink = -s.vel.y;
    let floor = -Infinity;
    for (let t = 0; t < 6; t += 0.5) floor = Math.max(floor, groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t));
    const over = s.pos.y - floor, short = over < 45 + sink * 1.1;
    if (!away && (bombs ? flat < near || flat < 1500 && ahead < 0 : d < 450 || d < 1800 && ahead < 0.2 || d < 1500 && short)) { away = 60 * (free ? 18 : bombs ? 14 : 11); passes++; set = false; }
    // For a tank, go to a place well behind it first.
    let goal = v3(to.x, 0, to.z);
    if (!bombs && v.what === 'tank' && !o.blunt && !set) {
      const back = v3(f.pos.x - Math.sin(v.heading) * 3200 - s.pos.x, 0, f.pos.z + Math.cos(v.heading) * 3200 - s.pos.z);
      if (len(back) < 700) set = true; else if (!away) goal = back;
    }
    const g = Math.hypot(goal.x, goal.z) || 1;
    let want = away ? v3(fwd.x, 0, fwd.z) : v3(goal.x / g, 0, goal.z / g);
    const gun = !bombs && !away && !missile && d < 3200 && ahead > 0.6 && w.rounds > 0 && (v.what !== 'tank' || o.blunt || set);
    if (missile) { const n = norm(v3(s.pos.x - missile.pos.x, 0, s.pos.z - missile.pos.z)); want = v3(n.x * 0.3 - n.z, 0, n.z * 0.3 + n.x); }
    const height = missile ? 60 : free ? 330 : bombs ? cruise + (d < 6500 && !away ? 70 : 0) : away ? 60 : d < 5000 ? 190 : Math.min(cruise, 70);
    let climb = clamp((height - over) / 500, -0.2, 0.3);
    if (short) climb = 0.3;
    const l = Math.hypot(s.vel.x, s.vel.z), turn = Math.atan2((want.z * s.vel.x - want.x * s.vel.z) / l, (want.x * s.vel.x + want.z * s.vel.z) / l), bank = Math.asin(clamp(-right.y, -1, 1));
    c.roll = clamp((clamp(turn * (free ? 8 : 2.5), -1.15, 1.15) * (short ? 0.4 : 1) - bank) * 2, -1, 1);
    c.pitch = clamp((climb - s.vel.y / len(s.vel)) * 4 + (1 / Math.max(up.y, 0.35) - 1) * 0.12, -0.4, short ? 1 : 0.8);
    c.yaw = 0;
    if (gun && !short) {
      const a = leadDirection(s, f), h = Math.hypot(a.x, a.z), q = Math.hypot(fwd.x, fwd.z), az = Math.atan2((a.z * fwd.x - a.x * fwd.z) / h / q, (a.x * fwd.x + a.z * fwd.z) / h / q), rise = a.x * up.x + a.y * up.y + a.z * up.z, side = a.x * right.x + a.y * right.y + a.z * right.z;
      c.roll = clamp((clamp(Math.atan(az * (rise < -0.015 ? 9 : 30)), -1.2, 1.2) - bank) * 2.5, -1, 1);
      c.pitch = clamp(rise * 12, -1, 0.9);
      c.yaw = Math.abs(side) < 0.05 ? clamp(side * 15, -1, 1) : 0;
    }
    c.throttle = clamp(0.8 + ((flat > 6000 ? 270 : gun ? 175 : 230) - len(s.vel)) * 0.02, 0, 1);
    if (w.locked && w.missiles && !w.seeker.free && i - fired > 90 && !w.flying.some(q => !q.spent && q.target === m.selected)) { fired = i; if (!m.launch(s)) another(m, s); }
    if (free) {
      // The cross runs over the target: drop when it is closest.
      const b = i % 3 ? null : bombMark(s);
      if (b) { const gap = Math.hypot(b.x - f.pos.x - f.vel.x * 6, b.z - f.pos.z - f.vel.z * 6); if (!away && gap < 45 && gap > last - 1 && i - fired > 60) { fired = i; if (!m.launch(s)) another(m, s); } last = gap; }
    }
    w.trigger = gun && d < 1150 && w.onTarget(s, { ...f, reach: 6 });
    step(s, m.damage.limit(c));
    run.step(s, STEP);
  }
  return { s, m, run, time: i / 60, passes };
}
export const say = (r: ReturnType<typeof fly>) => `${r.m.phase} ${r.s.crashed ?? ''} t=${r.time.toFixed(0)} armour=${r.m.armoured}/${r.m.total} through=${r.m.through} gun=${r.m.shot.gun} msl=${r.m.shot.missile} two=${r.m.shot.wing} extra=${r.m.extra} rounds=${r.m.weapons.used.rounds} passes=${r.passes} struck=${r.m.struck} dodged=${r.m.dodged}`;
