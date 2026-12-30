import type { Defection } from '../src/sim/defection';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { type Loadout, standardLoad } from '../src/sim/loadout';
import { type Vec3, clamp, cross, dot, len, norm, v3 } from '../src/sim/math';
import { GunAim } from '../src/sim/gunAim';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { refit, swap } from './fitting';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export interface Flown { s: Flight; m: Defection; run: Sortie; time: number; met: number; aimed: number }

/**
 * Flies the mission with the real controls, knowing only what the displays show. 'guard' looks at the contact, stays beside him and fights whoever comes for him;
 * 'away' stays over the airfield; 'rash' fires at whatever is there without looking. `keys`: steers with keys, all or nothing and a quarter of a second late. A fair pilot, not a brilliant one.
 */
export function defect(seed: number, level: Level, o: { how?: 'guard' | 'away' | 'rash'; two?: boolean; keys?: boolean; load?: Loadout; watch?: (m: Defection, s: Flight) => void } = {}): Flown {
  const run = new Sortie({ kind: 'defector', place: 'lapland', seed, level, wing: o.two ?? false }, o.load ?? standardLoad('defector')), m = run.mission as Defection, s = createFlight('air'), how = o.how ?? 'guard';
  // As if just after take-off, forty seconds into the mission.
  m.prepare(40);
  s.pos = v3(0, 1500, -2000);
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false }, late: { pitch: number; roll: number }[] = [];
  const hand = { pitch: 0, roll: 0 }, aim = new GunAim();
  let i = 0;
  for (; i < 3600 * 16 && !s.crashed && m.phase === 'defend'; i++) {
    const { right, up, fwd } = axes(s.att), f = m.fix(s), join = f?.source === 'FLY TO', unknown = f?.side === 'unknown';
    let want = v3(Math.cos(i / 1500), 0.02, Math.sin(i / 1500));
    m.weapons.trigger = false;
    c.throttle = 1; c.burner = len(s.vel) < 190;
    if (how !== 'away' && f) {
      const to = sub(f.pos, s.pos), d = len(to), v = norm(f.vel);
      if (join || unknown && how === 'guard' && d < 4000) {
        // A place behind and beside it, to look at it or to stay with it.
        const gap = sub(v3(f.pos.x - v.z * 700 - v.x * 900, f.pos.y + 300, f.pos.z + v.x * 700 - v.z * 900), s.pos), g = len(gap);
        want = norm(v3(gap.x + f.vel.x * 8, gap.y, gap.z + f.vel.z * 8));
        c.throttle = clamp(0.6 + (dot(gap, v) - 200) / 2500 + (len(f.vel) - len(s.vel)) * 0.02, 0.2, 1); c.burner = g > 6000;
      } else {
        want = d < 1500 ? leadDirection(s, f) : norm(v3(to.x + f.vel.x * Math.min(d / 700, 8), to.y, to.z + f.vel.z * Math.min(d / 700, 8)));
        c.burner = d > 7000 || c.burner;
        if (!unknown || how === 'rash') {
          // With keys it holds the trigger as soon as the mark is near, and the flight computer does the rest, as in the game.
          m.weapons.trigger = o.keys ? d < 1500 && dot(leadDirection(s, f), fwd) > 0.97 : d < 1000 && m.weapons.onTarget(s, f);
          if (!m.weapons.missiles && i % 60 === 0) swap(m);
          if (m.weapons.locked && !m.weapons.long && m.weapons.missiles && i % 60 === 0) m.launch(s);
        }
        if (run.wing && run.wing.order === 'join' && run.wing.missiles && m.coming.length && i % 300 === 0) run.order();
      }
      const t = m.threat(s);
      if (t) { const k = m.missiles.find(x => !x.spent && x.target === 0)!; want = norm(cross(norm(sub(k.pos, s.pos)), v3(0, 1, 0))); if (t.range < 1500 && i % 40 === 0) m.drop(s); }
    }
    for (let t = 1; t < 9; t++) if (s.pos.y + s.vel.y * t < groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) + 250) { want = norm(v3(fwd.x, 0.6, fwd.z)); break; }
    const x = dot(want, right), y = dot(want, up), off = Math.acos(clamp(dot(want, fwd), -1, 1)), bank = off > 0.06 ? Math.atan2(x, y + 0.02) : Math.asin(clamp(-right.y, -1, 1)) * -0.5 + x * 3;
    c.roll = clamp(bank * 1.6, -1, 1);
    c.pitch = clamp(off * (Math.abs(bank) < 0.9 ? 2.2 : 0.2) * (y < 0 && off < 0.3 ? -0.5 : 1), -0.4, 0.8);
    if (o.keys) {
      const key = (x: number) => Math.abs(x) < 0.12 ? 0 : Math.sign(x);
      late.push({ pitch: key(c.pitch) * (c.pitch < 0 ? 0.4 : 0.8), roll: key(c.roll) });
      const was = late.length > 15 ? late.shift()! : { pitch: 0, roll: 0 };
      // Keys move the stick over a moment, not at once.
      hand.pitch += clamp(was.pitch - hand.pitch, -4 * STEP, 4 * STEP); hand.roll += clamp(was.roll - hand.roll, -4 * STEP, 4 * STEP);
      Object.assign(c, hand);
    }
    const flown = o.keys ? aim.steer(s, c, m.weapons.trigger, m.weapons, m.aim, m.selected, STEP) : c;
    step(s, m.damage.limit(flown));
    refit(m); run.step(s, STEP);
    o.watch?.(m, s);
  }
  return { s, m, run, time: i / 60, met: m.metAt, aimed: m.aimed };
}
