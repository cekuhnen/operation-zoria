import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { type Vec3, clamp, cross, dot, len, norm, v3 } from '../src/sim/math';
import type { Rooks } from '../src/sim/rooks';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';
import { refit, swap } from './fitting';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export interface How { load?: string; two?: boolean; /** Stays over the airfield. */ home?: boolean; /** Never sends Two anywhere. */ idle?: boolean; /** Height above the ground while searching. */ high?: number; /** Fires at whatever it finds. */ rash?: boolean; /** Seconds lost before it gets going. */ late?: number; each?: (m: Rooks, s: Flight, run: Sortie) => void }
/** A fair pilot with the real controls, who knows only what the displays show: flies to the reported area, searches it in wide turns, and shoots at what it finds. */
export function chase(seed: number, level: Level, o: How = {}) {
  useRegion('border');
  const preset = PRESETS.rooks!, load = { rails: [...(preset.find(p => p.name === o.load) ?? preset[0]).rails], pod: false };
  const run = new Sortie({ kind: 'rooks', seed, level, wing: o.two ?? true }, load), m = run.mission as Rooks, s = createFlight('air'), h = 0.7;
  // Take-off and the first climb take about 40 seconds.
  m.prepare(40 + (o.late ?? 0));
  s.pos = v3(1500, 1000, -1500); s.vel = v3(Math.sin(h) * 210, 20, -Math.cos(h) * 210); s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; s.fuel = run.fuel; s.flown = true;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  let i = 0, fired = -999, extend = 0, searched = 0;
  for (; i < 3600 * 15 && !s.crashed && m.phase === 'defend'; i++) {
    const { right, up, fwd } = axes(s.att), f = m.fix(s), deck = groundHeight(s.pos.x, s.pos.z);
    let want = v3(Math.cos(i / 2400), 0.02, Math.sin(i / 2400)), floor = 170;
    m.weapons.trigger = false;
    c.throttle = 1; c.burner = len(s.vel) < 200; c.brake = false;
    if (!o.home && f) {
      const to = sub(f.pos, s.pos), d = len(to), flat = Math.hypot(to.x, to.z), sees = f.source !== 'SEARCH' && f.source !== 'FLY TO';
      if (!sees) {
        const y = deck + (o.high ?? 900), circle = m.circles.find(q => q.group === m.rooks[m.selected]?.group), r = circle ? circle.reach * 0.55 : 2500;
        // Straight there, then round and round inside the circle.
        want = flat > r + 2500 ? v3(to.x / flat, clamp((y - s.pos.y) / 2500, -0.2, 0.25), to.z / flat) : (() => { const x = -to.x / (flat || 1), z = -to.z / (flat || 1), k = clamp((r - flat) / 1500, -1, 1); return norm(v3(-z + x * k, clamp((y - s.pos.y) / 1500, -0.2, 0.25), x + z * k)); })();
        c.burner = c.burner || flat > 9000 && len(s.vel) < 300;
        if (f.source === 'SEARCH') searched++;
        
      } else {
        const t = Math.min(d / 900, 12), armed = m.weapons.missiles > 0;
        want = d < 1500 ? leadDirection(s, f) : norm(v3(to.x + f.vel.x * t, d > 6000 ? clamp(deck + 700 - s.pos.y, -0.25 * flat, 0.25 * flat) : to.y, to.z + f.vel.z * t));
        if (d < 350) extend = i + 150;
        if (i < extend) want = norm(v3(fwd.x, 0.25, fwd.z));
        const over = d < 2500 ? len(f.vel) + clamp((d - 500) * 0.12, -10, 90) : 330;
        c.burner = len(s.vel) < over - 10; c.throttle = clamp(0.5 + (over - len(s.vel)) * 0.04, 0, 1); c.brake = len(s.vel) > over + 25;
        floor = d < 3000 ? 60 : 130;
        if (i % 30 === 0) for (let q = 0; q < 2 && (m.weapons.kind === 'rdr') !== (m.weapons.has('rdr') && (d > 3500 || !m.weapons.has('ir'))); q++) swap(m);
        const flying = m.weapons.flying.filter(q => !q.spent && !q.wing && q.target === m.selected).length;
        if (armed && m.weapons.locked && !m.weapons.long && !flying && i - fired > 120 && (o.rash || f.side === 'hostile') && !m.launch(s)) fired = i;
        if (o.rash && f.side === 'unknown' && m.weapons.locked && i - fired > 60) { m.launch(s); }
        m.weapons.trigger = d < 1000 && f.side === 'hostile' && m.weapons.onTarget(s, f);
        if (!o.idle && run.wing && i % 120 === 0 && run.wing.missiles && run.wing.order !== 'attack' && (m.rooks.some(b => !b.ours && m.shared(b.id)) || !m.circles.length && m.hunt.targets.some(Boolean))) run.give('attack');
      }
      // Two searches wherever this pilot does not, and attacks once it has found something.
      if (!o.idle && i % 240 === 0 && run.wing?.order === 'join' && m.sweep()) run.give('search');
      else if (!o.idle && i % 240 === 120 && run.wing?.order === 'look' && run.wing.missiles && m.rooks.some(b => !b.ours && m.shared(b.id))) run.give('attack');
      const t = m.threat(s);
      if (t) { const k = m.missiles.filter(x => !x.spent && x.target === 0).sort((a, b) => len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)))[0]; const n = norm(sub(k.pos, s.pos)), side = norm(cross(n, v3(0, 1, 0))), e = dot(side, fwd) < 0 ? -1 : 1; want = norm(v3(side.x * e, 0.05, side.z * e)); c.burner = false; if (t.range < 1500 && i % 40 === 0) m.drop(s); }
    }
    for (let t = 0.5; t < 7; t += 0.5) if (s.pos.y + s.vel.y * t < groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) + floor) { want = norm(v3(fwd.x, floor < 100 && t > 3 ? 0.15 : 0.5, fwd.z)); break; }
    c.burner = c.burner && (len(s.vel) < 200 || s.fuel > 1000);
    const x = dot(want, right), y = dot(want, up), off = Math.acos(clamp(dot(want, fwd), -1, 1)), bank = off > 0.06 ? Math.atan2(x, y + 0.02) : Math.asin(clamp(-right.y, -1, 1)) * -0.5 + x * 3;
    c.roll = clamp(bank * 1.6, -1, 1);
    c.pitch = clamp(off * (Math.abs(bank) < 0.9 ? 2.2 : 0.2) * (y < 0 && off < 0.3 ? -0.5 : 1), -0.4, 0.8);
    step(s, m.damage.limit(c));
    refit(m); run.step(s, STEP);
    o.each?.(m, s, run);
  }
  return { s, m, run, time: i / 60, searched: searched / 60 };
}
export const tell = (r: ReturnType<typeof chase>) => { const m = r.m; return `${m.phase} ${r.s.crashed ?? m.failure} t=${r.time.toFixed(0)} rooks=${m.rooks.filter(b => !b.ours).length}${m.rooks.some(b => b.ours) ? '+1' : ''} contact=${m.contact?.toFixed(0) ?? '-'} search=${r.searched.toFixed(0)} drops=${m.drops} turned=${m.turned} shot=${JSON.stringify(m.shot)} two=${r.run.wing?.kills ?? '-'}${r.run.wing?.down ? ' down' : ''} used=${m.weapons.used.missiles}/${m.weapons.used.rounds} struck=${m.struck} dodged=${m.dodged} own=${m.own} fuel=${r.s.fuel.toFixed(0)}`; };
