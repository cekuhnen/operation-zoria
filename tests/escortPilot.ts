import { another } from './another';
import type { Escort } from '../src/sim/escort';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { standardLoad } from '../src/sim/loadout';
import { type Vec3, clamp, cross, dot, len, norm, v3 } from '../src/sim/math';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export interface Flown { s: Flight; m: Escort; run: Sortie; time: number; seen: { ground: number; bank: number; jump: number } }

/** Flies the mission with the real controls. 'guard' joins the bombers and fights whoever comes, 'away' stays over the airfield. A fair pilot, not a brilliant one. */
export function escort(seed: number, level: Level, o: { how?: 'guard' | 'away'; two?: boolean; /** Which escort. */ kind?: 'bombers' | 'transport'; /** Called after every step. */ watch?: (m: Escort, s: Flight) => void } = {}): Flown {
  const run = new Sortie({ kind: o.kind ?? 'bombers', seed, level, wing: o.two ?? false }, standardLoad(o.kind ?? 'bombers')), m = run.mission as Escort, s = createFlight('air'), how = o.how ?? 'guard';
  // As if just after take-off, half a minute into the mission.
  m.prepare(30);
  s.pos = v3(0, 1500, -2000);
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false }, seen = { ground: Infinity, bank: 0, jump: 0 };
  let i = 0;
  for (; i < 3600 * 16 && !s.crashed && m.phase === 'defend'; i++) {
    const { right, up, fwd } = axes(s.att), f = m.fix(s), join = !f || f.source === 'FLY TO', lead = m.out[0];
    let want = v3(Math.cos(i / 1500), 0.02, Math.sin(i / 1500));
    m.weapons.trigger = false;
    c.throttle = 1; c.burner = len(s.vel) < 190;
    if (how === 'guard' && f) {
      const to = sub(f.pos, s.pos), d = len(to);
      if (join && lead) {
        // A place high and to the left of the bombers.
        const v = norm(lead.vel), gap = sub(v3(lead.pos.x + v.z * 900 + v.x * 1200, lead.pos.y + 500, lead.pos.z - v.x * 900 + v.z * 1200), s.pos), g = len(gap);
        want = norm(v3(gap.x + lead.vel.x * 8, gap.y, gap.z + lead.vel.z * 8));
        c.throttle = clamp(0.6 + (dot(gap, v) - 200) / 2500 + (len(lead.vel) - len(s.vel)) * 0.02, 0.2, 1); c.burner = g > 8000;
      } else {
        want = d < 1500 ? leadDirection(s, f) : norm(v3(to.x + f.vel.x * Math.min(d / 700, 8), to.y, to.z + f.vel.z * Math.min(d / 700, 8)));
        c.burner = d > 7000 || c.burner;
        m.weapons.trigger = d < 1000 && m.weapons.onTarget(s, f);
        if (m.weapons.locked && !m.weapons.long && m.weapons.missiles && i % 60 === 0 && !m.launch(s)) another(m, s);
        if (run.wing && run.wing.order === 'join' && run.wing.missiles && i % 300 === 0) run.order();
      }
      const t = m.threat(s);
      if (t) { const k = m.missiles.find(x => !x.spent && x.target === 0)!; want = norm(cross(norm(sub(k.pos, s.pos)), v3(0, 1, 0))); if (t.range < 1500 && i % 40 === 0) m.drop(s); }
    }
    for (let t = 1; t < 9; t++) if (s.pos.y + s.vel.y * t < groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) + 250) { want = norm(v3(fwd.x, 0.6, fwd.z)); break; }
    const x = dot(want, right), y = dot(want, up), off = Math.acos(clamp(dot(want, fwd), -1, 1)), bank = off > 0.06 ? Math.atan2(x, y + 0.02) : Math.asin(clamp(-right.y, -1, 1)) * -0.5 + x * 3;
    c.roll = clamp(bank * 1.6, -1, 1);
    c.pitch = clamp(off * (Math.abs(bank) < 0.9 ? 2.2 : 0.2) * (y < 0 && off < 0.3 ? -0.5 : 1), -0.4, 0.8);
    const was = m.bombers.map(b => ({ ...b.pos }));
    step(s, m.damage.limit(c));
    run.step(s, STEP);
    o.watch?.(m, s);
    m.bombers.forEach((b, k) => { if (b.state === 'lost') return; seen.ground = Math.min(seen.ground, b.pos.y - groundHeight(b.pos.x, b.pos.z)); seen.bank = Math.max(seen.bank, Math.abs(b.bank)); seen.jump = Math.max(seen.jump, len(sub(b.pos, was[k]))); });
  }
  return { s, m, run, time: i / 60, seen };
}
