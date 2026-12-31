import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import { GunAim } from '../src/sim/gunAim';
import type { Level } from '../src/sim/levels';
import { type Loadout, standardLoad } from '../src/sim/loadout';
import { type Vec3, clamp, cross, dot, len, norm, v3 } from '../src/sim/math';
import type { Owl } from '../src/sim/owl';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { refit, swap } from './fitting';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export interface Flown { s: Flight; m: Owl; run: Sortie; time: number; /** How near an attacker came to the radar plane. */ nearest: number }
/**
 * Flies the mission with the real controls, knowing only what the displays show. 'guard' joins the radar plane, stays beside it and fights whoever breaks out;
 * 'look' does the same and flies over to the cargo flight; 'send' leaves that to Two; 'chase' goes after the bait; 'away' stays over the airfield.
 * `keys`: steers with keys, all or nothing and a quarter of a second late. A fair pilot, not a brilliant one.
 */
export function owl(seed: number, level: Level, o: { how?: 'guard' | 'look' | 'send' | 'chase' | 'away'; two?: boolean; keys?: boolean; loud?: boolean; load?: Loadout; watch?: (m: Owl, s: Flight, run: Sortie) => void } = {}): Flown {

  const run = new Sortie({ kind: 'owl', place: 'gotland', seed, level, wing: o.two ?? false }, o.load ?? standardLoad('owl')), m = run.mission as Owl, s = createFlight('air'), how = o.how ?? 'guard';
  // As if just after take-off.
  m.prepare(20);
  s.pos = v3(0, 1500, -2000);
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false }, late: { pitch: number; roll: number }[] = [];
  const hand = { pitch: 0, roll: 0 }, aim = new GunAim();
  let i = 0, nearest = Infinity, owed = 0, tap = 0;
  for (; i < 3600 * 25 && !s.crashed && m.phase === 'defend'; i++) {
    const { right, up, fwd } = axes(s.att);
    // Listen while the radar plane sees for you.
    m.radar.search = m.linked && !o.loud ? 'silent' : 'wide';
    if (how === 'chase' && !m.sprungAt && m.coming.length && i % 120 === 0 && m.fix(s)?.source === 'FLY TO') m.next(s);
    if (how === 'send' && m.sweep() && run.wing?.order === 'join' && i % 60 === 0) run.give('search');
    const f = m.fix(s), join = !f || f.source === 'FLY TO', cargo = how === 'look' && !m.sprungAt ? m.cargo : null;
    let want = v3(Math.cos(i / 1500), 0.02, Math.sin(i / 1500));
    m.weapons.trigger = false;
    c.throttle = 1; c.burner = len(s.vel) < 200;
    if (how !== 'away') {
      const at = cargo ?? (join ? m.owl : null);
      if (at) {
        // A place behind and beside it.
        const v = norm(at.vel), far = cargo ? 2500 : 0, gap = sub(v3(at.pos.x - v.z * 700 - v.x * 900 + v.x * far, at.pos.y - (cargo ? 400 : 200), at.pos.z + v.x * 700 - v.z * 900 + v.z * far), s.pos), g = len(gap);
        want = norm(v3(gap.x + at.vel.x * 8, clamp(gap.y, -g * 0.3, g * 0.3), gap.z + at.vel.z * 8));
        c.throttle = g > 6000 ? 1 : clamp(0.6 + (dot(gap, v) - 200) / 2500 + (len(at.vel) - len(s.vel)) * 0.02, 0.2, 1); c.burner = g > 12000;
      } else if (f) {
        const to = sub(f.pos, s.pos), d = len(to);
        want = d < 1500 ? leadDirection(s, f) : norm(v3(to.x + f.vel.x * Math.min(d / 700, 8), to.y, to.z + f.vel.z * Math.min(d / 700, 8)));
        c.burner = d > 7000 || c.burner;
        m.weapons.trigger = o.keys ? d < 1500 && dot(leadDirection(s, f), fwd) > 0.97 : d < 1000 && m.weapons.onTarget(s, f);
        if (!m.weapons.missiles && i % 60 === 0) swap(m);
        if (m.weapons.locked && !m.weapons.long && m.weapons.missiles && i % 60 === 0) m.launch(s);
      }
      if (m.sprungAt && run.wing && run.wing.order === 'join' && run.wing.missiles && m.coming.length && i % 300 === 0) run.order();
      const t = m.threat(s);
      if (t) { const k = m.missiles.find(x => !x.spent && x.target === 0)!; want = norm(cross(norm(sub(k.pos, s.pos)), v3(0, 1, 0))); if (t.range < 1500 && i % 40 === 0) m.drop(s); }
    }
    for (let t = 1; t < 9; t++) if (s.pos.y + s.vel.y * t < Math.max(0, groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t)) + 250) { want = norm(v3(fwd.x, 0.6, fwd.z)); break; }
    const x = dot(want, right), y = dot(want, up), off = Math.acos(clamp(dot(want, fwd), -1, 1)), bank = off > 0.06 ? Math.atan2(x, y + 0.02) : Math.asin(clamp(-right.y, -1, 1)) * -0.5 + x * 3;
    c.roll = clamp(bank * 1.6, -1, 1);
    c.pitch = clamp(off * (Math.abs(bank) < 0.9 ? 2.2 : 0.2) * (y < 0 && off < 0.3 ? -0.5 : 1), -0.4, 0.8);
    if (o.keys) {
      // Wings level or banked, never upside down for a small correction: that is how people fly with keys.
      if (off < 0.7) {
        const lean = Math.asin(clamp(-right.y, -1, 1)), aside = Math.atan2(want.x * -fwd.z + want.z * fwd.x, want.x * fwd.x + want.z * fwd.z), rise = Math.asin(clamp(want.y, -1, 1)) - Math.asin(clamp(fwd.y, -1, 1));
        c.roll = up.y < 0 ? Math.sign(lean || 1) * -1 : clamp((clamp(aside * 3, -1.15, 1.15) - lean) * 1.4, -1, 1);
        c.pitch = up.y < 0 ? 0 : clamp(rise * 3 + Math.abs(aside * Math.sin(lean)) * 2.5 + (1 - Math.cos(lean)) * 0.15, -0.4, 0.8);
      }
      const key = (x: number) => Math.abs(x) < 0.12 ? 0 : Math.sign(x);
      // Small corrections are short taps, or it would sink into the sea on a long way.
      owed = clamp(owed + c.pitch, -20, 20);
      tap = key(c.pitch) || (Math.abs(owed) > 3 ? Math.sign(owed) : tap * owed > 0 ? tap : 0);
      owed -= tap * (tap < 0 ? 0.4 : 0.8);
      late.push({ pitch: tap * (tap < 0 ? 0.4 : 0.8), roll: key(c.roll) });
      const was = late.length > 15 ? late.shift()! : { pitch: 0, roll: 0 };
      hand.pitch += clamp(was.pitch - hand.pitch, -4 * STEP, 4 * STEP); hand.roll += clamp(was.roll - hand.roll, -4 * STEP, 4 * STEP);
      Object.assign(c, hand);
    }
    step(s, m.damage.limit(o.keys ? aim.steer(s, c, m.weapons.trigger, m.weapons, m.aim, m.selected, STEP) : c));
    refit(m); run.step(s, STEP);
    if (m.sprungAt && i % 30 === 0) for (const b of m.coming) nearest = Math.min(nearest, len(sub(b.pos, m.owl.pos)));
    o.watch?.(m, s, run);
  }
  return { s, m, run, time: i / 60, nearest };
}
/** The end in one word: 'post' if the radar plane is back there, 'home' if it had to flee, or 'lost'. */
export const ended = (f: Flown) => f.m.phase === 'home' ? f.m.kept ? 'post' : 'home' : f.s.crashed ? 'crashed' : f.m.phase === 'failed' ? 'lost' : 'open';
/** Flies seeds 1 to `n` and counts the ends. */
export function ends(n: number, level: Level, o: Parameters<typeof owl>[2] = {}) {
  const all = Array.from({ length: n }, (_, i) => owl(i + 1, level, o)), words = all.map(ended), of = (...w: string[]) => words.filter(q => w.includes(q)).length;
  return { post: of('post'), saved: of('post', 'home'), lost: of('lost'), found: all.filter(f => f.m.found).length, text: words.join() };
}
