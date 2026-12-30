import { Corridor } from '../src/sim/corridor';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { clamp, len, norm, v3 } from '../src/sim/math';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';
import { refit, swap } from './fitting';

export interface How { load?: string; two?: boolean; /** Goes straight in without waiting for the corridor. */ rush?: boolean; /** The F-35s never come. */ alone?: boolean; /** Seconds spent somewhere else first. */ late?: number; edge?: { jets?: number }; minutes?: number; each?: (m: Corridor, s: Flight, run: Sortie) => void }
/** A fair pilot with the real stick, throttle, launch, chaff, jammer and wingman keys. Holds back until the corridor is open, then bombs from high up, and gets low when a radar comes on. */
export function fly(seed: number, level: Level, o: How = {}) {
  useRegion('lofoten');
  const load = { rails: [...PRESETS.corridor!.find(p => p.name === (o.load ?? 'Guided bombs'))!.rails], pod: false };
  const run = new Sortie({ kind: 'corridor', seed, level, wing: o.two ?? true, ...(o.edge ? { setup: { title: '', story: '', notes: [], start: 0, edge: o.edge } } : {}) }, load), m = run.mission as Corridor, s: Flight = createFlight('air');
  if (o.alone) for (const j of m.pair.jets) j.away = true;
  const l0 = Math.hypot(m.pair.meet.x, m.pair.meet.z), way = v3(m.pair.meet.x / l0, 0, m.pair.meet.z / l0), h = Math.atan2(way.x, -way.z);
  m.prepare(35);
  s.pos = v3(way.x * 2500, 500, way.z * 2500); s.vel = v3(way.x * 200, 0, way.z * 200); s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; s.flown = true;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  let i = 0, fired = -999, away = 0, seen = 0, low = 0;
  for (; i < 3600 * (o.minutes ?? 16) && !s.crashed && m.phase === 'strike'; i++) {
    const w = m.weapons, { right, up, fwd } = axes(s.att), missile = m.threat(s), up1 = m.up.length > 0, danger = up1 && !m.silent;
    o.each?.(m, s, run);
    if (m.sees) seen += STEP;
    if (m.openedAt !== null && danger) low += STEP;
    const wait = !o.rush && m.openedAt === null && m.pair.working, go = m.open || o.rush || !m.pair.working || low > 90;
    // While he holds back he stays far away; when a radar wakes he keeps low and away for a while.
    const site = m.site, out = v3(site.x - s.pos.x, 0, site.z - s.pos.z), far = Math.hypot(out.x, out.z);
    let goal = m.time < (o.late ?? 0) ? v3(-way.x * 5000, 0, -way.z * 5000) : wait && m.meeting ? m.pair.meet : site;
    const f = go ? m.fix(s) : null;
    // Hunters first if he brought them and a radar is on.
    if (go && i % 20 === 0) {
      const r = m.up.sort((a, b) => len(v3(a.pos.x - s.pos.x, 0, a.pos.z - s.pos.z)) - len(v3(b.pos.x - s.pos.x, 0, b.pos.z - s.pos.z)))[0], arm = w.count('arm') > 0 && r && !w.flying.some(q => !q.spent && q.kind === 'arm');
      if (arm && m.selected !== r.id) m.pick(r.id);
      else if (!arm && (m.targets[m.selected].what !== 'dump' || m.enough(m.targets[m.selected]))) { const d = m.targets.find(t => t.what === 'dump' && !t.gone && !m.enough(t)); if (d) m.pick(d.id); }
      if (w.kind === 'arm' && !arm) swap(m);
    }
    if (f) goal = f.pos;
    const to = v3(goal.x - s.pos.x, 0, goal.z - s.pos.z), flat = Math.hypot(to.x, to.z) || 1, ahead = (to.x * fwd.x + to.z * fwd.z) / flat, l = Math.hypot(s.vel.x, s.vel.z);
    if (run.wing && run.wing.order !== 'attack' && run.wing.missiles && !run.wing.hurt && go && (m.open || low > 90) && far < 15000 && i % 120 === 0) run.order();
    if (missile && missile.range < 1700 && i % 45 === 0) m.drop(s);
    if (m.aimed > 0.1 && m.jammer(s).state === 'ready') m.jam(s);
    if (away) away--;
    const bombs = !!w.seeker.glide;
    if (!away && go && (flat < 900 || flat < 3000 && ahead < 0)) away = 60 * 14;
    let want = away ? v3(fwd.x, 0, fwd.z) : v3(to.x / flat, 0, to.z / flat);
    if (!go && !(wait && m.meeting)) {
      // Round and round, out of reach.
      const r = wait ? 19000 : 12000, a = Math.atan2(-out.x, out.z) + 0.4, p = v3(site.x + Math.sin(a) * r - s.pos.x, 0, site.z - Math.cos(a) * r - s.pos.z);
      want = norm(p);
    }
    if (missile) { const n = norm(v3(s.pos.x - missile.pos.x, 0, s.pos.z - missile.pos.z)); want = v3(n.x * 0.3 - n.z, 0, n.z * 0.3 + n.x); }
    let need = -Infinity;
    for (let t = 0; t < 14; t += 0.5) need = Math.max(need, (groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) + 90 - s.pos.y) / Math.max(1.2, t) / l);
    const agl = s.pos.y - Math.max(0, groundHeight(s.pos.x, s.pos.z)), safe = !danger || wait && far > 17500, height = missile ? 90 : safe ? 2300 : bombs && flat < 6500 && go && !away ? 1000 : 120;
    let climb = clamp((height - agl) / 900, -0.3, 0.4);
    const short = need > 0.02 && need > climb;
    climb = clamp(Math.max(climb, need), -0.35, 0.75);
    const turn = Math.atan2((want.z * s.vel.x - want.x * s.vel.z) / l, (want.x * s.vel.x + want.z * s.vel.z) / l), bank = Math.asin(clamp(-right.y, -1, 1));
    c.roll = clamp((clamp(turn * 2.5, -1.1, 1.1) * (short ? 0.4 : 1) - bank) * 2, -1, 1);
    c.pitch = clamp((climb - s.vel.y / len(s.vel)) * 4 + (1 / Math.max(up.y, 0.35) - 1) * 0.12, -0.4, short ? 1 : 0.8);
    c.throttle = clamp(0.8 + ((wait && m.pair.stage !== 'inbound' ? 200 : 235) - len(s.vel)) * 0.02, 0, 1);
    c.burner = c.throttle >= 1 && len(s.vel) < 170;
    if (go && w.locked && w.missiles && i - fired > 90 && (m.targets[m.selected].what === 'dump' || w.kind === 'arm') && !m.enough(m.targets[m.selected])) { fired = i; m.launch(s); }
    step(s, m.damage.limit(c));
    refit(m); run.step(s, STEP);
  }
  return { s, m, run, time: i / 60, seen };
}
export const say = (r: ReturnType<typeof fly>) => `${r.m.phase} ${r.s.crashed ?? ''} t=${r.time.toFixed(0)} dumps=${r.m.dumps}/${r.m.total} opened=${r.m.openedAt?.toFixed(0) ?? '-'} openFor=${r.m.openFor.toFixed(0)} met=${r.m.pair.met} pair=${r.m.pair.stage} hunters=${r.m.pair.jets.map(j => j.weapons)} hurt=${r.m.pair.jets.map(j => j.lost ? 'LOST' : j.hurt ? 'hurt' : 'ok')} atPair=${r.m.aimedAtPair} two=${r.run.wing?.kills ?? '-'}${r.run.wing?.hurt ? ' hurt' : ''} used=${r.m.weapons.used.missiles} seen=${r.seen.toFixed(0)} struck=${r.m.struck} dodged=${r.m.dodged} fuel=${r.s.fuel.toFixed(0)}`;
