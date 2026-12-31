import type { Rescue } from '../src/sim/rescue';
import type { Edge } from '../src/sim/border';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { type Vec3, clamp, dot, len, norm, v3 } from '../src/sim/math';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';
import { refit, swap } from './fitting';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export interface How { /** Never flies ahead to look for hidden guns. */ blind?: boolean; load?: string; two?: boolean; /** Stays over the airfield. */ home?: boolean; /** Never minds the aircraft, or never anything on the ground. */ ground?: boolean; air?: boolean; edge?: Edge; each?: (m: Rescue, s: Flight, run: Sortie) => void }
/** A fair pilot with the real controls, who knows only what the displays show. Meets the rescue helicopter, clears its way, then stays above it: attack helicopters first, then guns, then searchers. */
export function bring(seed: number, level: Level, o: How = {}) {
  useRegion('border');
  const preset = PRESETS.rescue!, load = { rails: [...(preset.find(p => p.name === o.load) ?? preset[0]).rails], pod: false };
  const run = new Sortie({ kind: 'rescue', seed, level, wing: o.two ?? true, ...(o.edge ? { setup: { title: '', story: '', notes: [], start: 0, edge: o.edge } } : {}) } as ConstructorParameters<typeof Sortie>[0], load), m = run.mission as Rescue, s = createFlight('air'), n = m.targets.length;
  m.prepare(40);
  const l0 = Math.hypot(m.pilot.x, m.pilot.z), h = Math.atan2(m.pilot.x, -m.pilot.z);
  s.pos = v3(m.pilot.x / l0 * 2500, 400, m.pilot.z / l0 * 2500); s.vel = v3(Math.sin(h) * 200, 0, -Math.cos(h) * 200); s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; s.fuel = run.fuel; s.flown = true;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false }, w = m.weapons;
  let i = 0, fired = -999, away = 0;
  for (; i < 3600 * 21 && !s.crashed && m.phase === 'strike'; i++) {
    const { right, up, fwd } = axes(s.att), missile = m.threat(s), agl = s.pos.y - groundHeight(s.pos.x, s.pos.z), danger = m.up.length > 0 && !m.silent;
    o.each?.(m, s, run);
    w.trigger = false;
    let want = v3(Math.cos(i / 1300), 0, Math.sin(i / 1300)), low = 160;
    if (!o.home) {
      const d = (p: Vec3) => Math.hypot(p.x - s.pos.x, p.z - s.pos.z), busy = (id: number) => w.flying.some(q => !q.spent && q.target === id && !q.wing);
      const foe = o.ground ? undefined : m.flown.filter(f => f.state !== 'home' && !busy(n + f.id)).sort((a, b) => d(a.pos) - d(b.pos))[0];
      const mark = o.air ? undefined : m.targets.filter(t => m['wanted'](t) && t.known && m.located(t) && !m.enough(t) && m.met && (!w.empty || t.what !== 'gun')).sort((a, b) => Number(b.what === 'gun') - Number(a.what === 'gun') || d(a.pos) - d(b.pos))[0];
      const radar = !o.air && w.count('arm') ? m.up.find(t => m.located(t)) : undefined, hunting = !!radar && !busy(radar.id) && d(radar.pos) < 22000;
      const near = !hunting && foe && (d(foe.pos) < 16000 || !mark), t = hunting ? radar : near ? foe : mark ?? foe, id = !t ? -1 : t === radar ? radar!.id : t === mark ? mark!.id : n + foe!.id;
      if (i % 20 === 0 && t && m.selected !== id) m.pick(id);
      if (!t || (away && t === mark)) {
        // Round and round over the rescue helicopter, or ahead along its way
        const h = m.helo, look = m.met && !o.blind && m.state !== 'back' && !away && m.targets.some(t => m['maybe'](t)), lost = m.met && !m.aboard && m.searchers.some(t => !m.located(t)), at = !m.met ? [h.pos.x, h.pos.z] : lost ? [m.pilot.x, m.pilot.z] : look ? m.on([5000, 3000, 1500, 4000][Math.floor(i / 1500) % 4], [500, -500][Math.floor(i / 3000) % 2]) : m.on(h.out + (m.state === 'back' ? -1500 : 1500), 0), to = v3(at[0] - s.pos.x, 0, at[1] - s.pos.z), l = Math.hypot(to.x, to.z) || 1;
        want = l > (look ? 300 : 2500) ? v3(to.x / l, 0, to.z / l) : norm(v3(-to.z, 0, to.x));
      } else {
        const to = sub(t.pos, s.pos), l = Math.hypot(to.x, to.z) || 1;
        want = v3(to.x / l, 0, to.z / l);
        if (t === radar) {
          low = d(radar!.pos) < 15000 && m.aimed < 0.3 ? 450 : 120;
          if (i % 30 === 0) for (let q = 0; q < 4 && w.kind !== 'arm'; q++) swap(m);
          if (w.kind === 'arm' && w.locked && m.selected === id && i - fired > 60 && !m.launch(s)) fired = i;
          if (d(radar!.pos) < 5000) away = 60 * 10;
        } else if (t === mark) {
          const bombs = !!w.seeker.glide, guns = w.empty;
          low = bombs ? 1300 : l < 7000 ? guns ? 350 : danger ? 190 : 330 : 130;
          if (i % 30 === 0) for (let q = 0; q < 3 && (w.kind === 'arm' || w.kind === 'ffar'); q++) swap(m);
          if (w.locked && !w.seeker.free && w.missiles && m.selected === id && i - fired > 90 && !m.launch(s)) { fired = i; }
          if (l < (guns ? 500 : 1700)) away = 60 * 12;
          if (guns && l < 2500) want = norm(leadDirection(s, { pos: t.pos, vel: t.vel }));
          w.trigger = guns && l < 1200 && w.onTarget(s, { pos: t.pos, vel: t.vel, reach: 7 });
        } else {
          const dist = len(to);
          if (dist < 5000) want = dist < 1500 ? leadDirection(s, t) : norm(to);
          low = Math.max(120, Math.min(400, t.pos.y - groundHeight(t.pos.x, t.pos.z) + 80));
          if (w.locked && w.missiles && i - fired > 150 && m.selected === id && (w.kind === 'ir' || w.kind === 'rdr') && !m.launch(s)) fired = i;
          w.trigger = dist < 1100 && w.onTarget(s, { pos: t.pos, vel: t.vel, reach: 6 });
        }
      }
      if (away) away--;
      if (run.wing && run.wing.order !== 'attack' && run.wing.missiles && !run.wing.hurt && i % 180 === 0 && m.hunt.targets.some(Boolean) && len(sub(m.pilot, s.pos)) < 12000) run.order();
      if (missile) { const q = m.missiles.filter(x => !x.spent && x.target === 0).sort((a, b) => len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)))[0], k = norm(sub(q.pos, s.pos)), side = norm(v3(-k.z, 0, k.x)), e = dot(side, fwd) < 0 ? -1 : 1; want = v3(side.x * e, 0, side.z * e); low = 90; if (missile.range < 1700 && i % 45 === 0) m.drop(s); }
      else if (danger && m.aimed > 0.35 && low > 140) low = 100;
      if (m.aimed > 0.1 && m.jammer(s).state === 'ready') m.jam(s);
    }
    const flat = Math.hypot(want.x, want.z) || 1, v = len(s.vel), l = Math.hypot(s.vel.x, s.vel.z) || 1;
    let need = -Infinity;
    for (let q = 0; q < 12; q += 0.5) need = Math.max(need, (groundHeight(s.pos.x + s.vel.x * q, s.pos.z + s.vel.z * q) + 55 - s.pos.y) / Math.max(1.2, q) / l);
    let climb = Math.abs(want.y) > 0.001 ? want.y / flat : clamp((low - agl) / 600, -0.25, 0.4);
    const short = need > 0.05 && need > climb;
    climb = clamp(Math.max(climb, need), -0.35, 0.75);
    const turn = Math.atan2(want.z * s.vel.x - want.x * s.vel.z, want.x * s.vel.x + want.z * s.vel.z), bank = Math.asin(clamp(-right.y, -1, 1)), now = s.vel.y / v;
    c.roll = clamp((clamp(turn * 3.2, -1.25, 1.25) * (short || now < climb - 0.12 ? 0.35 : 1) - bank) * 2, -1, 1);
    c.pitch = clamp((climb - now) * 4 + (1 / Math.max(up.y, 0.3) - 1) * 0.12 + Math.min(0.5, Math.abs(turn)) * (Math.abs(bank) > 0.8 ? 0.6 : 0), -0.4, short ? 1 : 0.85);
    c.throttle = clamp(0.8 + (230 - v) * 0.02, 0, 1); c.burner = c.throttle >= 1 && v < 175;
    step(s, m.damage.limit(c));
    refit(m); run.step(s, STEP);
  }
  return { s, m, run, time: i / 60 };
}
export const tell = (r: ReturnType<typeof bring>) => { const m = r.m; return `${m.phase} ${r.s.crashed ?? ''}${m.failure} t=${r.time.toFixed(0)} ${m.state} out=${m.helo.out.toFixed(0)} hits=${m.hits} found=${m.found} met=${m.met} left=${m.left.toFixed(0)} searchers=${m.searchers.length} guns=${m.nests.length} felled=${JSON.stringify(m.felled)} shot=${JSON.stringify(m.shot)} air=${m.flyers.map(f => `${f.gone || f.state}:${f.load}`).join(',')} used=${m.weapons.used.missiles}/${m.weapons.used.rounds} struck=${m.struck} log=${m.log.join('; ')}`; };
