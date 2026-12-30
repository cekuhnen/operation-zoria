import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import { Four } from '../src/sim/four';
import type { Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { clamp, len, norm, v3 } from '../src/sim/math';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';
import { refit, swap } from './fitting';

export interface How { load?: string; two?: boolean; /** Stays over the airfield. */ home?: boolean; /** Attacks without meeting Korp first. */ rush?: boolean; edge?: { jets?: number }; each?: (m: Four, s: Flight, run: Sortie) => void }
/** A fair pilot with the real controls: meets Korp, comes in low, fires the radar hunters, then climbs and bombs. */
export function fly(seed: number, level: Level, o: How = {}) {
  useRegion('lofoten');
  const load = { rails: [...PRESETS.four!.find(p => p.name === (o.load ?? 'Bombs and hunters'))!.rails], pod: false };
  const run = new Sortie({ kind: 'four', seed, level, wing: o.two ?? true, ...(o.edge ? { setup: { title: '', story: '', notes: [], start: 0, edge: o.edge } } : {}) }, load), m = run.mission as Four, s: Flight = createFlight('air');
  const meet = m.pair.meet, l0 = Math.hypot(meet.x, meet.z), way = v3(meet.x / l0, 0, meet.z / l0), h = Math.atan2(way.x, -way.z);
  m.prepare(35);
  s.pos = v3(way.x * 2500, 500, way.z * 2500); s.vel = v3(way.x * 200, 0, way.z * 200); s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; s.flown = true;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  let i = 0, fired = -999, away = 0;
  for (; i < 3600 * 19 && !s.crashed && m.phase === 'strike'; i++) {
    const w = m.weapons, { right, up, fwd } = axes(s.att), missile = m.threat(s), go = !o.home && (o.rush || !m.awaits(false));
    o.each?.(m, s, run);
    if (go && i % 20 === 0) {
      const flat = (t: { pos: { x: number; z: number } }) => Math.hypot(t.pos.x - s.pos.x, t.pos.z - s.pos.z), hunting = w.flying.some(q => !q.spent && !q.pair && q.kind === 'arm');
      const r = [...m.up].filter(t => flat(t) < 30000).sort((a, b) => flat(a) - flat(b))[0], arm = w.count('arm') > 0 && r && !hunting;
      if (arm && m.selected !== r.id) m.pick(r.id);
      else if (!arm && (m.targets[m.selected].what !== 'dump' || m.targets[m.selected].gone || m.enough(m.targets[m.selected]))) { const d = m.targets.filter(t => t.what === 'dump' && !t.gone && !m.enough(t)).sort((a, b) => flat(a) * (m.side[a.id] ? 3 : 1) - flat(b) * (m.side[b.id] ? 3 : 1))[0]; if (d) m.pick(d.id); }
      if ((w.kind === 'arm') !== !!arm && w.has('arm')) swap(m);
    }
    const f = go ? m.fix(s) : null, goal = o.home ? v3(Math.sin(i / 2400) * 4000, 0, Math.cos(i / 2400) * 4000) : f ? f.pos : meet, to = v3(goal.x - s.pos.x, 0, goal.z - s.pos.z), flat = Math.hypot(to.x, to.z) || 1, ahead = (to.x * fwd.x + to.z * fwd.z) / flat, l = Math.hypot(s.vel.x, s.vel.z);
    if (run.wing && run.wing.order !== 'attack' && run.wing.missiles && !run.wing.hurt && go && Math.hypot(m.sites[0].x - s.pos.x, m.sites[0].z - s.pos.z) < 13000 && i % 120 === 0) run.order();
    if (missile && missile.range < 1700 && i % 45 === 0) m.drop(s);
    if (m.aimed > 0.1 && m.jammer(s).state === 'ready') m.jam(s);
    if (away) away--;
    if (!away && go && w.kind !== 'arm' && (flat < 900 || flat < 3000 && ahead < 0)) away = 60 * 14;
    let want = away ? v3(fwd.x, 0, fwd.z) : v3(to.x / flat, 0, to.z / flat);
    if (missile) { const n = norm(v3(s.pos.x - missile.pos.x, 0, s.pos.z - missile.pos.z)); want = v3(n.x * 0.3 - n.z, 0, n.z * 0.3 + n.x); }
    let need = -Infinity;
    for (let t = 0; t < 14; t += 0.5) need = Math.max(need, (groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) + 90 - s.pos.y) / Math.max(1.2, t) / l);
    const agl = s.pos.y - Math.max(0, groundHeight(s.pos.x, s.pos.z)), near = m.up.some(r => Math.hypot(r.pos.x - s.pos.x, r.pos.z - s.pos.z) < 15000), hunt = w.kind === 'arm' && w.missiles > 0;
    const height = missile ? 90 : !near || m.silent ? 2300 : hunt ? (flat < 14000 ? 900 : 200) : flat < 6500 && go && !away ? 1000 : 120;
    let climb = clamp((height - agl) / 900, -0.3, 0.4);
    const short = need > 0.02 && need > climb;
    climb = clamp(Math.max(climb, need), -0.35, 0.75);
    const turn = Math.atan2((want.z * s.vel.x - want.x * s.vel.z) / l, (want.x * s.vel.x + want.z * s.vel.z) / l), bank = Math.asin(clamp(-right.y, -1, 1));
    c.roll = clamp((clamp(turn * 2.5, -1.1, 1.1) * (short ? 0.4 : 1) - bank) * 2, -1, 1);
    c.pitch = clamp((climb - s.vel.y / len(s.vel)) * 4 + (1 / Math.max(up.y, 0.35) - 1) * 0.12, -0.4, short ? 1 : 0.8);
    c.throttle = clamp(0.8 + (235 - len(s.vel)) * 0.02, 0, 1);
    c.burner = c.throttle >= 1 && len(s.vel) < 170;
    if (go && w.locked && w.missiles && i - fired > 90 && (m.targets[m.selected].what === 'dump' || w.kind === 'arm') && !m.enough(m.targets[m.selected])) { fired = i; m.launch(s); }
    step(s, m.damage.limit(c));
    refit(m); run.step(s, STEP);
  }
  return { s, m, run, time: i / 60 };
}
export const say = (r: ReturnType<typeof fly>) => { const m = r.m, n = (k: number) => m.rules.dumps - m.standing(k).length; return `${m.phase} ${r.s.crashed ?? ''} t=${r.time.toFixed(0)} burnt=${n(0)}+${n(1)} need=${m.rules.need} alarm=${m.alarm?.toFixed(0) ?? '-'} met=${m.pair.met} korp=${m.pair.jets.map(j => j.lost ? 'LOST' : j.hurt ? 'hurt' : j.weapons)} up=${m.up.length} two=${r.run.wing?.kills ?? '-'}${r.run.wing?.hurt ? ' hurt' : ''} used=${m.weapons.used.missiles} struck=${m.struck} ${m.failure}`; };
