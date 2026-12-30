import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { clamp, len, norm, v3 } from '../src/sim/math';
import { RadarHunt } from '../src/sim/radarHunt';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';
import { refit, swap } from './fitting';

export interface How { load?: string; two?: boolean; /** Fire a radar hunter only from closer than this. */ close?: number; /** Metres above the ground on the way. */ height?: number; minutes?: number }
/**
 * A fair pilot with the real stick, throttle, trigger, missile and flare buttons, who follows the valleys. Uses radar hunters on the radar that
 * is on, missiles, bombs or the cannon on those that hide, and searches their circles with eyes and camera.
 */
export function fly(seed: number, level: Level, o: How = {}) {
  useRegion('carpathians');
  const name = o.load ?? 'Hunters and missiles', load = { rails: name === 'none' ? PRESETS.radars![0].rails.map(() => null) : [...PRESETS.radars!.find(p => p.name === name)!.rails], pod: false };
  const run = new Sortie({ kind: 'radars', seed, level, wing: o.two ?? false }, load), m = run.mission as RadarHunt, s: Flight = createFlight('air');
  m.prepare(30);
  s.pos = v3(-2000, groundHeight(-2000, 0) + 200, 0); s.vel = v3(-200, 0, 0); s.att = { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 }; s.flown = true;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  let i = 0, silent = 0, fired = -999, away = 0, passes = 0, hidden = 0;
  for (; i < 3600 * (o.minutes ?? 16) && !s.crashed && m.phase === 'strike'; i++) {
    const w = m.weapons, arms = w.count('arm'), rest = w.count('ag') + w.count('gbu') + w.count('sdb');
    if (i % 20 === 0) {
      // The radar that is on while there are hunters for it, otherwise whatever is nearest and can be seen.
      const chased = new Set(w.flying.filter(q => !q.spent).map(q => q.target)), all = m.standing.filter(u => u.mark && !chased.has(u.id)), cost = (u: (typeof all)[number]) => { const t = m.trace(u); return t ? Math.hypot(t.pos.x - s.pos.x, t.pos.z - s.pos.z) * (m.hears(u) && arms ? 0.3 : m.found(u.id) ? 0.6 : 1) : Infinity; };
      const best = all.sort((a, b) => cost(a) - cost(b))[0];
      const mine = m.units[m.selected];
      if (best && m.selected !== best.id && (!mine || cost(best) < cost(mine) * 0.8)) for (let k = 0; k < 10 && m.selected !== best.id; k++) m.next();
      const u = m.units[m.selected];
      if (!u || !m.found(u.id)) hidden += 20;
      // A hunter is useless against a silent radar.
      if (u && w.kind === 'arm' && !m.hears(u) && rest) swap(m);
      if (u && w.kind !== 'arm' && m.hears(u) && !m.found(u.id) && arms) for (let k = 0; k < 6 && w.kind as string !== 'arm'; k++) swap(m);
      silent = m.bearings.length ? 0 : silent + 1 / 3;
    }
    const u = m.units[m.selected], f = m.fix(s)!, seen = !!u && m.found(u.id), { right, up, fwd } = axes(s.att), missile = m.threat(s);
    const to = v3(f.pos.x - s.pos.x, f.pos.y - s.pos.y, f.pos.z - s.pos.z), d = len(to), flat = Math.hypot(to.x, to.z) || 1, ahead = (to.x * fwd.x + to.z * fwd.z) / flat;
    if (run.wing && run.wing.order !== 'attack' && run.wing.missiles && seen && d < 9000 && i % 120 === 0) run.order();
    if (missile && missile.range < (missile.heat ? 2300 : 1700) && i % 45 === 0) m.drop(s);
    if (m.aimed > 0.1 && m.jammer(s).state === 'ready') m.jam(s);
    if (away) away--;
    const gun = seen && !w.missiles || seen && !rest && !u!.radar, bombs = !!w.seeker.glide && !gun, l = Math.hypot(s.vel.x, s.vel.z);
    if (!away && (flat < (gun ? 420 : bombs ? 700 : 1200) || flat < 2500 && ahead < 0)) { away = 60 * 9; passes++; }
    let want = away ? v3(fwd.x, 0, fwd.z) : v3(to.x / flat, 0, to.z / flat);
    if (missile) { const n = norm(v3(s.pos.x - missile.pos.x, 0, s.pos.z - missile.pos.z)); want = v3(n.x * 0.3 - n.z, 0, n.z * 0.3 + n.x); }
    // Look along the way ahead: high enough for the slope that is coming.
    let need = -Infinity;
    for (let t = 0; t < 14; t += 0.5) { const g = groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t), rise = (g + 90 - s.pos.y) / Math.max(1.2, t) / l; need = Math.max(need, rise); }
    const agl = s.pos.y - groundHeight(s.pos.x, s.pos.z), cruise = o.height ?? 110, goal = missile || away ? 90 : bombs ? 900 : gun && d < 5000 ? 260 : !seen && silent > 8 && silent % 30 < 14 && flat < 26000 ? 900 : d < 7000 ? cruise + 60 : cruise;
    let climb = clamp((goal - agl) / 600, -0.25, 0.4);
    const short = need > 0.02 && need > climb;
    climb = clamp(Math.max(climb, need), -0.3, 0.75);
    const turn = Math.atan2((want.z * s.vel.x - want.x * s.vel.z) / l, (want.x * s.vel.x + want.z * s.vel.z) / l), bank = Math.asin(clamp(-right.y, -1, 1));
    c.roll = clamp((clamp(turn * 2.5, -1.15, 1.15) * (short ? 0.4 : 1) - bank) * 2, -1, 1);
    c.pitch = clamp((climb - s.vel.y / len(s.vel)) * 4 + (1 / Math.max(up.y, 0.35) - 1) * 0.12, -0.4, short ? 1 : 0.8);
    c.yaw = 0;
    const attack = gun && !away && !missile && d < 3000 && ahead > 0.6 && w.rounds > 0 && !(short && d < 700);
    if (attack) {
      const a = leadDirection(s, f), h = Math.hypot(a.x, a.z), q = Math.hypot(fwd.x, fwd.z), az = Math.atan2((a.z * fwd.x - a.x * fwd.z) / h / q, (a.x * fwd.x + a.z * fwd.z) / h / q), rise = a.x * up.x + a.y * up.y + a.z * up.z, side = a.x * right.x + a.y * right.y + a.z * right.z;
      c.roll = clamp((clamp(Math.atan(az * (rise < -0.015 ? 9 : 30)), -1.2, 1.2) - bank) * 2.5, -1, 1);
      c.pitch = clamp(rise * 12, -1, 0.9);
      c.yaw = Math.abs(side) < 0.05 ? clamp(side * 15, -1, 1) : 0;
    }
    c.throttle = clamp(0.8 + ((attack ? 180 : 230) - len(s.vel)) * 0.02, 0, 1);
    c.burner = c.throttle >= 1 && len(s.vel) < 170 && !missile;
    if (w.locked && w.missiles && i - fired > 90 && (w.kind !== 'arm' || d < (o.close ?? 9000)) && !w.flying.some(q => !q.spent && q.target === m.selected)) { fired = i; m.launch(s); if (d < 4000) away = 60 * 5; }
    w.trigger = attack && d < 1150 && w.onTarget(s, { ...f, reach: 6 });
    step(s, m.damage.limit(c));
    refit(m); run.step(s, STEP);
  }
  return { s, m, run, time: i / 60, passes, hidden: hidden / 60 };
}
export const say = (r: ReturnType<typeof fly>) => `${r.m.phase} ${r.s.crashed ?? ''} t=${r.time.toFixed(0)} radars=${r.m.standing.length}/${r.m.total} gun=${r.m.shot.gun} msl=${r.m.shot.missile} two=${r.m.shot.wing} extra=${r.m.extra} used=${r.m.weapons.used.missiles} rounds=${r.m.weapons.used.rounds} passes=${r.passes} search=${r.hidden.toFixed(0)}s struck=${r.m.struck} dodged=${r.m.dodged}`;
