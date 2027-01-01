import type { Edge } from '../src/sim/border';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { GlideHunt } from '../src/sim/glideHunt';
import type { Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { type Vec3, clamp, cross, dot, len, norm, v3 } from '../src/sim/math';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';
import { refit, swap } from './fitting';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export interface How { load?: string; two?: boolean; /** Seconds spent on the ground beyond the usual. */ late?: number; /** Stays over the airfield. */ home?: boolean; /** Goes straight for the bombers without meeting the F-16s. */ alone?: boolean; edge?: Edge; each?: (m: GlideHunt, s: Flight) => void }
/** A fair pilot with the real controls, who knows only what the displays show: climbs to the meeting point, then shoots at the bombers from far away. */
export function glide(seed: number, level: Level, o: How = {}) {
  useRegion('border');
  const preset = PRESETS.glide!, load = { rails: [...(preset.find(p => p.name === o.load) ?? preset[0]).rails], pod: false };
  const run = new Sortie({ kind: 'glide', seed, level, wing: o.two ?? true, ...(o.edge ? { setup: { title: '', story: '', notes: [], start: 0, edge: o.edge } } : {}) }, load), m = run.mission as GlideHunt, s = createFlight('air'), h = 1.1;
  m.prepare(40 + (o.late ?? 0));
  s.pos = v3(2000, 1200, -1000); s.vel = v3(Math.sin(h) * 210, 20, -Math.cos(h) * 210); s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; s.fuel = run.fuel; s.flown = true;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  let i = 0, fired = -999, foe = -1;
  for (; i < 3600 * 16 && !s.crashed && m.phase === 'defend'; i++) {
    const { right, up, fwd } = axes(s.att), g = m.cover, meets = !o.alone && (g.stage === 'inbound' || g.stage === 'wait') && g.able.length > 0;
    let want = v3(Math.cos(i / 2400), 0.02, Math.sin(i / 2400));
    m.weapons.trigger = false;
    c.throttle = 1; c.burner = len(s.vel) < 200;
    if (!o.home) {
      // Whoever comes close is dealt with first.
      const near = m.fighters.filter(b => !b.gone && b.plan !== 'leave' && len(sub(b.pos, s.pos)) < (b.id === foe ? 12000 : 8000)).sort((a, b) => len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)))[0];
      foe = near?.id ?? -1;
      if (i % 20 === 0 && !meets) {
        if (near && m.selected !== near.id) m.pick(near.id);
        else if (!near) { const sent = (n: number) => m.weapons.flying.filter(q => !q.spent && q.target === n).length, b = m.coming.filter(b => m.offers(m.prize + b.id)).sort((a, b) => sent(m.prize + a.id) - sent(m.prize + b.id) || len(sub(a.pos, m.goal)) - len(sub(b.pos, m.goal)))[0], f = b ? undefined : m.inbound.filter(f => m.offers(m.first + f.id)).sort((a, b) => sent(m.first + a.id) - sent(m.first + b.id) || len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)))[0]; if (f && m.selected !== m.first + f.id) m.pick(m.first + f.id); if (b && m.selected !== m.prize + b.id) m.pick(m.prize + b.id); }
      }
      const f = m.fix(s);
      if (meets) { const to = sub(v3(g.meet.x, 7500, g.meet.z), s.pos); want = norm(v3(to.x, clamp(to.y, -2000, Math.hypot(to.x, to.z) * 0.3), to.z)); c.burner = s.pos.y < 6000; if (Math.hypot(to.x, to.z) < 3000) want = v3(Math.cos(i / 900), 0, Math.sin(i / 900)); }
      else if (f) {
        const to = sub(f.pos, s.pos), d = len(to), bomber = m.selected >= m.prize, t = Math.min(d / 900, 25), flat = Math.hypot(to.x, to.z);
        want = d < 1500 ? leadDirection(s, f) : norm(v3(to.x + f.vel.x * t, d > 12000 ? clamp(8500 - s.pos.y, -0.25 * flat, 0.25 * flat) : to.y, to.z + f.vel.z * t));
        c.burner = bomber || d > 9000 || c.burner;
        if (i % 30 === 0) for (let q = 0; q < 2 && (m.weapons.kind === 'rdr') !== (m.weapons.has('rdr') && (d > 4000 || !m.weapons.has('ir'))); q++) swap(m);
        const flying = m.weapons.flying.filter(q => !q.spent && !q.wing && q.target === m.selected).length;
        if (m.weapons.locked && !m.weapons.long && m.weapons.missiles && flying < (bomber ? 1 : 2) && i - fired > 120 && !m.launch(s)) fired = i;
        m.weapons.trigger = d < 1100 && m.weapons.onTarget(s, f);
        if (run.wing && run.wing.order === 'join' && run.wing.missiles && i % 300 === 0 && m.fighters.some(b => !b.gone && len(sub(b.pos, s.pos)) < 28000)) run.order();
      } else want = v3(fwd.x, 0, fwd.z);
      const t = m.threat(s);
      if (t) { const k = m.missiles.filter(x => !x.spent && x.target === 0).sort((a, b) => len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)))[0]; const n = norm(sub(k.pos, s.pos)), side = norm(cross(n, v3(0, 1, 0))), e = dot(side, fwd) < 0 ? -1 : 1; want = norm(v3(side.x * e, t.heat ? 0 : -0.25, side.z * e)); c.burner = !t.heat; if (t.range < (t.heat ? 1500 : 2500) && i % 40 === 0) m.drop(s); }
    }
    for (let t = 1; t < 9; t++) if (s.pos.y + s.vel.y * t < groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) + 250) { want = norm(v3(fwd.x, 0.6, fwd.z)); break; }
    // Fuel is for climbing and catching up, not for all of the way.
    c.burner = c.burner && (len(s.vel) < 200 || s.fuel > 1100 && (len(s.vel) < 330 || !!m.threat(s)));
    const x = dot(want, right), y = dot(want, up), off = Math.acos(clamp(dot(want, fwd), -1, 1)), bank = off > 0.06 ? Math.atan2(x, y + 0.02) : Math.asin(clamp(-right.y, -1, 1)) * -0.5 + x * 3;
    c.roll = clamp(bank * 1.6, -1, 1);
    c.pitch = clamp(off * (Math.abs(bank) < 0.9 ? 2.2 : 0.2) * (y < 0 && off < 0.3 ? -0.5 : 1), -0.4, 0.8);
    step(s, m.damage.limit(c));
    refit(m); run.step(s, STEP);
    o.each?.(m, s);
  }
  return { s, m, run, time: i / 60 };
}
export const tell = (r: ReturnType<typeof glide>) => { const m = r.m; return `${m.phase} ${r.s.crashed ?? ''} t=${r.time.toFixed(0)} drops=${m.drops} turned=${m.turned} felled=${JSON.stringify(m.felled)} foes=${JSON.stringify(m.shot)} f16=${m.cover.jets.map(j => j.lost ? 'x' : j.weapons).join('')}${m.cover.met ? '' : ' unmet'} left=${m.left} two=${r.run.wing?.kills ?? '-'}${r.run.wing?.down ? ' down' : ''} bombs=${JSON.stringify(m.stopped)} used=${m.weapons.used.missiles} struck=${m.struck} dodged=${m.dodged} fuel=${r.s.fuel.toFixed(0)}`; };
