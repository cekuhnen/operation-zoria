import { fromBomber } from '../src/sim/bomber';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { type Loadout, standardLoad } from '../src/sim/loadout';
import { type Vec3, clamp, cross, dot, len, norm, v3 } from '../src/sim/math';
import type { BearHunt } from '../src/sim/bearHunt';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { refit, swap } from './fitting';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export type How = 'bomber' | 'guns' | 'fighters' | 'dash' | 'slip' | 'away';
export interface Flown { s: Flight; m: BearHunt; run: Sortie; time: number; /** When the bomber went down, in seconds. */ felled: number }

/**
 * Flies the mission with the real controls, knowing only what the displays show. 'bomber' goes for the bomber and defends itself; 'guns' does so without
 * missiles; 'dash' goes straight for the bomber and ignores its fighters; 'slip' does so with a silent radar, from the side, until it is near; 'fighters' fights the fighters first; 'away' stays over the airfield. A fair pilot, not a brilliant one.
 */
export function chase(seed: number, level: Level, o: { how?: How; two?: boolean; /** Metres within which an attacking fighter comes first. */ near?: number; load?: Loadout; /** Called after every step. */ watch?: (m: BearHunt, s: Flight) => void } = {}): Flown {
  const run = new Sortie({ kind: 'bear', seed, level, wing: o.two ?? false }, o.load ?? standardLoad('bear')), m = run.mission as BearHunt, s = createFlight('air'), how = o.how ?? 'bomber', near = o.near ?? 5000;
  // As if just after take-off, forty seconds after rolling out.
  m.prepare(40);
  s.pos = v3(0, 1500, -2000);
  s.fuel = run.fuel;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  let i = 0, felled = 0, inward = true, fired = -99, foe = -1, held = 0;
  for (; i < 3600 * 20 && !s.crashed && m.phase === 'defend'; i++) {
    const bear = m.selected === m.prize, up = m.fighters.findIndex(b => !b.gone && b.plan !== 'leave');
    if (how === 'fighters' && bear && up >= 0 && i % 30 === 0) m.pick(up);
    if (how === 'fighters' && !bear && m.selected < m.prize && m.fighters[m.selected].plan === 'leave') m.pick(up >= 0 ? up : m.prize);
    // Whoever attacks from close by comes first, and the bomber again once that is settled.
    if (how === 'bomber' || how === 'guns') {
      const next = m.fighters.filter(b => !b.gone && b.plan !== 'leave' && b.plan !== 'patrol' && len(sub(b.pos, s.pos)) < (b.id === foe ? 9000 : near)).sort((a, b) => len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)))[0];
      foe = next ? next.id : -1;
      if (i % 10 === 0) { if (next && bear) m.pick(next.id); else if (!next && m.selected < m.prize && !m.bear.gone) m.pick(m.prize); }
    }
    const { right, up: top, fwd } = axes(s.att), f = m.fix(s);
    let want = v3(Math.cos(i / 1500), 0.02, Math.sin(i / 1500));
    m.weapons.trigger = false;
    c.throttle = 1; c.burner = len(s.vel) < 190;
    if (how !== 'away' && f) {
      const to = sub(f.pos, s.pos), d = len(to), v = norm(f.vel);
      want = d < 1500 ? leadDirection(s, f) : m.selected < m.prize && d < 9000 ? norm(to) : norm(v3(to.x + f.vel.x * Math.min(d / 700, 8), to.y, to.z + f.vel.z * Math.min(d / 700, 8)));
      c.burner = d > (m.selected < m.prize ? 9000 : 7000) || c.burner;
      if (how === 'slip' && bear) {
        m.radar.search = d < 17000 ? 'narrow' : 'silent';
        const e = v3(-v.z, 0, v.x);
        if (d > 22000) want = norm(v3(to.x + e.x * 14000, 1200 - s.pos.y, to.z + e.z * 14000));
      }
      const slash = bear && (how === 'guns' || !m.weapons.missiles) && d < 9000;
      if (slash) {
        // Never from behind: past it and well ahead, then back at it with the cannon from the front quarter.
        const r = fromBomber(m.bear.body, s.pos), off = Math.acos(clamp(-r.ahead / d, -1, 1)), side = r.right < 0 ? -1 : 1;
        if (inward && (d < 220 || off < 0.72)) inward = false; else if (!inward && r.ahead > 5500) inward = true;
        if (inward) { c.burner = false; c.throttle = len(s.vel) > 230 ? 0.3 : 0.9; }
        else { const w = v3(-v.z * side, 0, v.x * side), spot = v3(f.pos.x + w.x * 2400 + v.x * 7500, f.pos.y - 200, f.pos.z + w.z * 2400 + v.z * 7500); want = norm(sub(spot, s.pos)); c.burner = true; }
        if (inward && d < 2600) want = leadDirection(s, f);
      }
      // The weapon that fits the distance.
      if (i % 30 === 0 && m.weapons.kind === 'rdr' && d < 4000 && m.weapons.has('ir')) swap(m);
      m.weapons.trigger = d < (bear ? 1250 : 1000) && m.weapons.onTarget(s, f);
      // Two at a time, so that some are left if the flares work.
      const flying = bear ? m.weapons.flying.filter(q => !q.spent && !q.wing && q.target === m.selected).length : 0;
      if (how !== 'guns' && m.weapons.locked && !m.weapons.long && m.weapons.missiles && flying < 2 && i - fired > 90 && !m.launch(s)) fired = i;
      if (run.wing && run.wing.order === 'join' && run.wing.missiles && i % 300 === 0 && [...m.fighters.filter(b => !b.gone), ...m.inbound].some(b => len(sub(b.pos, s.pos)) < 25000)) run.order();
      const t = m.threat(s);
      if (t) { const k = m.missiles.find(x => !x.spent && x.target === 0)!; want = norm(cross(norm(sub(k.pos, s.pos)), v3(0, 1, 0))); c.burner = false; if (t.range < (t.heat ? 1500 : 2500) && i % 40 === 0) m.drop(s); }
      if (m.damage.fire !== null) c.throttle = 0.2;
    }
    for (let t = 1; t < 9; t++) if (s.pos.y + s.vel.y * t < Math.max(0, groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t)) + (m.selected > m.prize ? 60 : 250)) { want = norm(v3(fwd.x, 0.6, fwd.z)); break; }
    const x = dot(want, right), y = dot(want, top), off = Math.acos(clamp(dot(want, fwd), -1, 1)), bank = off > 0.06 ? Math.atan2(x, y + 0.02) : Math.asin(clamp(-right.y, -1, 1)) * -0.5 + x * 3;
    c.roll = clamp(bank * 1.6, -1, 1);
    c.pitch = clamp(off * (Math.abs(bank) < 0.9 ? 2.2 : 0.2) * (y < 0 && off < 0.3 ? -0.5 : 1), -0.4, 0.8);
    // Close to the lead mark it steers finely, as anyone does with a gun.
    const aims = bear && off < 0.2 && !!f && len(sub(f.pos, s.pos)) < 2200 && !m.threat(s);
    held = aims ? clamp(held + y * STEP * 6, -0.4, 0.6) : 0;
    c.yaw = aims ? clamp(x * 8, -1, 1) : 0;
    if (aims) { c.pitch = clamp(y * 9 + held, -0.5, 0.9); c.roll = clamp(x * 9 - Math.asin(clamp(-right.y, -1, 1)) * 0.6, -1, 1); }
    step(s, m.damage.limit(c));
    refit(m); run.step(s, STEP);
    o.watch?.(m, s);
    if (!felled && m.bear.gone === 'shot') felled = m.time;
  }
  return { s, m, run, time: i / 60, felled };
}
