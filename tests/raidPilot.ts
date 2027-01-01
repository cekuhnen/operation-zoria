import type { Edge } from '../src/sim/border';
import { Airfield } from '../src/sim/airfield';
import type { BorderRaid, Mark } from '../src/sim/border';
import { Bridge } from '../src/sim/bridge';
import { Command } from '../src/sim/command';
import { Depot } from '../src/sim/depot';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { clamp, len, norm, v3 } from '../src/sim/math';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { cue } from '../src/sim/toss';
import { Ghost } from '../src/sim/ghost';
import { Train } from '../src/sim/train';
import { useRegion } from './heights';
import { refit, swap } from './fitting';

export type RaidKind = 'depot' | 'train' | 'ghost' | 'command' | 'airfield' | 'bridge';
export interface How { load?: string; two?: boolean; minutes?: number; /** Does nothing for this many seconds first. */ late?: number; /** Never looks first: bombs whatever is nearest. */ blind?: boolean; /** Stays high all the way. */ high?: boolean; /** Leaves the others alone and goes straight in. */ alone?: boolean; edge?: Edge; each?: (m: BorderRaid, s: Flight, run: Sortie) => void }
/** A fair pilot with the real stick, throttle, launch, chaff, jammer and wingman keys. Flies in low, hunts radars if it can, looks first and then bombs. */
export function fly(kind: RaidKind, seed: number, level: Level, o: How = {}) {
  useRegion('border');
  const preset = PRESETS[kind]!, load = { rails: [...(preset.find(p => p.name === o.load) ?? preset[0]).rails], pod: false };
  const run = new Sortie({ kind, seed, level, wing: o.two ?? true, ...(o.edge ? { setup: { title: '', story: '', notes: [], start: 0, edge: o.edge } } : {}) }, load), m = run.mission as unknown as BorderRaid, s: Flight = createFlight('air');
  const main = m instanceof Bridge ? [m.bridge] : m.targets.filter(t => t.what !== 'gun' && t.what !== 'radar' && !(m instanceof Airfield && (t.what === 'fuel' || t.what === 'runway' || t.what === 'alert'))), /** Nobody knows where the ghost train is. */ mid = m instanceof Ghost ? m['destination'].pos : main[0].pos, l0 = Math.hypot(mid.x, mid.z), way = v3(mid.x / l0, 0, mid.z / l0), h = Math.atan2(way.x, -way.z);
  // Getting ready and taking off takes a while.
  m.prepare(35 + (o.late ?? 0));
  s.pos = v3(way.x * 2500, 400, way.z * 2500); s.vel = v3(way.x * 200, 0, way.z * 200); s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; s.flown = true;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false }, w = m.weapons;
  let i = 0, fired = -999, away = 0, seen = 0, pull = false, guns = false;
  const good = (t: Mark) => t.known && m.located(t) && (m instanceof Depot ? m.full.has(t.id) : m instanceof Ghost ? t === m.launcher : m instanceof Train ? t.what !== 'dummy' : m instanceof Airfield ? t.what === 'bomber' : t.what === 'post' || t.what === 'bridge');
  const near = (l: Mark[]) => l.sort((a, b) => Math.hypot(a.pos.x - s.pos.x, a.pos.z - s.pos.z) - Math.hypot(b.pos.x - s.pos.x, b.pos.z - s.pos.z))[0] as Mark | undefined;
  /** What to do next, and with what. */
  function plan(): { t?: Mark; do: 'hunt' | 'look' | 'hit' | 'wait' | 'meet' | 'search' } {
    if (m instanceof Airfield && !o.alone) {
      const g = m.pair, stay = g.stage === 'inbound' || g.stage === 'wait' ? g.able.length > 0 : g.working && m.up.length > 0 && g.weapons > 0;
      if (stay && m.left > 200) return { do: 'meet' };
    }
    const radar = near(m.up.filter(t => m.located(t)));
    if (w.count('arm') && radar) return w.flying.some(q => !q.spent && q.kind === 'arm') ? { t: radar, do: 'wait' } : { t: radar, do: 'hunt' };
    if (m instanceof Command && m.unclear) return { t: m.post, do: 'look' };
    if (m instanceof Ghost) {
      const open = m.targets.filter(t => m['maybe'](t) && m.located(t));
      if (m.launcher.known) return { t: m.launcher, do: 'hit' };
      return open.length ? { t: near(open), do: o.blind ? 'hit' : 'look' } : { do: 'search' };
    }
    if (m instanceof Train) {
      if (!m.engine.gone && m.located(m.engine) && m.rolling && !m.enough(m.engine)) return { t: m.engine, do: 'hit' };
      if (!m.cars.some(t => m['there'](t) && m.located(t))) return { do: 'search' };
      const wagons = m.cars.filter(t => m['there'](t) && m.located(t) && !m.enough(t));
      const t = near(wagons.filter(t => t.what === 'boxcar' || t.what === 'tankcar')) ?? near(wagons.filter(t => t.what === 'flatcar' && t.known)) ?? near(wagons.filter(t => !t.known && (t.what === 'flatcar' || t.what === 'dummy')));
      return { t, do: t && !t.known && !o.blind ? 'look' : 'hit' };
    }
    // The burning fuel takes the two jets beside it along.
    if (m instanceof Airfield && !m.up.length && !w.empty && w.kind !== 'ffar') { const f = m.targets.find(t => t.what === 'fuel')!, beside = m.targets.filter(t => good(t) && !t.gone && len(v3(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z)) < 100).length; if (!f.gone && m.located(f) && beside > 1 && !m.enough(f)) return { t: f, do: 'hit' }; }
    const hits = near(main.filter(t => !t.gone && good(t) && !m.enough(t)));
    if (hits) return { t: hits, do: 'hit' };
    let open = main.filter(t => !t.gone && !t.known && (m instanceof Command || m.located(t)));
    if (m instanceof Command) { const inside = open.filter(t => m['inside'](t)); if (inside.length) open = inside; open = open.filter(t => m.located(t)); }
    if (!open.length && m['destination'] && !main.some(t => !t.gone && good(t))) return { do: 'search' };
    const t = near(open);
    return { t, do: o.blind ? 'hit' : 'look' };
  }
  let job = plan();
  for (; i < 3600 * (o.minutes ?? 18) && !s.crashed && m.phase === 'strike'; i++) {
    const { right, up, fwd } = axes(s.att), missile = m.threat(s), danger = m.up.length > 0 && !m.silent;
    o.each?.(m, s, run);
    if (m.sees) seen += STEP;
    if (i % 20 === 0 && !w.toss) { job = plan(); if (job.t && m.selected !== job.t.id) m.pick(job.t.id); if (job.do !== 'wait' && job.do !== 'meet' && !w.empty) for (let q = 0; q < 3 && (job.do === 'hunt') !== (w.kind === 'arm'); q++) swap(m); }
    const t = job.t ?? main[0], goal = job.do === 'search' ? m['destination']!.pos : job.do === 'meet' ? (m as unknown as Airfield).pair.meet : t.pos, to = v3(goal.x - s.pos.x, 0, goal.z - s.pos.z), flat = Math.hypot(to.x, to.z) || 1, ahead = (to.x * fwd.x + to.z * fwd.z) / flat, l = Math.hypot(s.vel.x, s.vel.z), bombs = !!w.seeker.glide;
    const turn2 = (x: number, z: number) => Math.atan2((z * s.vel.x - x * s.vel.z) / l, (x * s.vel.x + z * s.vel.z) / l);
    if (run.wing && run.wing.order !== 'attack' && run.wing.missiles && !run.wing.hurt && flat < 14000 && m.hunt.targets.some(Boolean) && i % 120 === 0) run.order();
    if (missile && missile.range < 1700 && i % 45 === 0) m.drop(s);
    if (m.aimed > 0.1 && m.jammer(s).state === 'ready') m.jam(s);
    const plainly = w.kind === 'mk' && w.missiles > 0 && job.do === 'hit';
    if (away) { away--; if (plainly && flat > 8000) away = 0; }
    const plain = plainly;
    guns = job.do === 'hit' && w.empty && t.what !== 'post' && t.what !== 'bridge' && t.what !== 'bunker' && t.what !== 'bay' && t.what !== 'flatcar';
    // Turn away in time: the loads of these targets go up with a bang.
    if (!away && !w.toss && job.do !== 'meet' && (flat < (guns ? 450 : job.do === 'hit' ? 900 : 700) || flat < 2600 && ahead < 0.2)) away = 60 * (plain ? 40 : 13);
    if (plain && !away && flat < 9000 && Math.abs(turn2(to.x, to.z)) < 0.05 && Math.abs(right.y) < 0.35 && (s.pos.y - t.pos.y < 420 || flat < 3500) && !w.toss && i - fired > 60) { w.salvo = true; fired = i; const n = w.missiles; m.launch(s); if (w.missiles < n) { away = 60 * 40; w.salvo = false; } pull = false; }
    const now = w.toss && cue(w.toss);
    if (now === 'PULL UP' && Math.abs(w.toss!.beside) < 55) pull = true;
    // Missed the moment: call it off and come round again.
    if (w.toss && (w.toss.gap !== null && w.toss.gap < -150 || now === 'PULL UP' && !pull)) { w.salvo = false; w.cancel(); pull = false; away = 60 * 40; }
    if (w.salvo && !w.toss && i - fired > 5) { w.salvo = false; if (pull) away = 60 * 40; pull = false; }
    if (missile && w.toss) { w.salvo = false; w.cancel(); pull = false; }
    let want = away ? v3(-to.x / flat, 0, -to.z / flat) : v3(to.x / flat, 0, to.z / flat);
    if (missile) { const n = norm(v3(s.pos.x - missile.pos.x, 0, s.pos.z - missile.pos.z)); want = v3(n.x * 0.3 - n.z, 0, n.z * 0.3 + n.x); }
    let need = -Infinity;
    for (let q = 0; q < 12; q += 0.5) need = Math.max(need, (groundHeight(s.pos.x + s.vel.x * q, s.pos.z + s.vel.z * q) + 45 - s.pos.y) / Math.max(1.2, q) / l);
    const agl = s.pos.y - groundHeight(s.pos.x, s.pos.z);
    const height = o.high ? 2500 : m instanceof Airfield && !danger && !missile && !plain ? 1800 : missile ? 80 : job.do === 'hunt' && flat < 15000 && !m.aimed ? 450 : plain ? 130 : bombs && job.do === 'hit' && flat < 6000 && !away ? danger ? 700 : 1100 : !danger ? 900 : job.do === 'look' && flat < 6500 && flat > 2500 && !m.aimed ? 220 : 110;
    let climb = clamp((height - agl) / 700, -0.3, 0.4);
    if (guns && flat < 2200 && !away) climb = clamp((t.pos.y - s.pos.y) / flat, -0.3, 0.3);
    const short = need > 0.06 && need > climb;
    climb = clamp(Math.max(climb, need), -0.35, 0.75);
    const turn = turn2(want.x, want.z), bank = Math.asin(clamp(-right.y, -1, 1));
    c.roll = clamp((clamp(turn * (plain && !away && flat < 9000 ? 9 : 2.5), -1.15, 1.15) * (short || s.vel.y / len(s.vel) < climb - 0.12 ? 0.35 : 1) - bank) * 2, -1, 1);
    c.pitch = clamp((climb - s.vel.y / len(s.vel)) * 4 + (1 / Math.max(up.y, 0.35) - 1) * 0.12, -0.4, short ? 1 : 0.8);
    if (pull && w.toss) { c.roll = clamp(-bank * 2, -1, 1); c.pitch = s.vel.y / len(s.vel) > 0.62 ? 0 : 0.7; }
    c.throttle = clamp(0.85 + (245 - len(s.vel)) * 0.02, 0, 1);
    c.burner = c.throttle >= 1 && len(s.vel) < 180;
    if (job.do === 'hunt' || job.do === 'hit' && !w.seeker.free) if (w.locked && w.missiles && i - fired > 60 && m.selected === t.id && !m.enough(t) && (job.do === 'hit') === (w.kind !== 'arm')) { fired = i; m.launch(s); }
    w.trigger = guns && !away && flat < 1150 && w.onTarget(s, { pos: t.pos, vel: t.vel, reach: 7 });
    step(s, m.damage.limit(c));
    refit(m); run.step(s, STEP);
  }
  return { s, m, run, time: i / 60, seen };
}
export const say = (r: ReturnType<typeof fly>) => { const m = r.m, now = m instanceof Depot ? `full=${m.total - m.standing}/${m.total} chained=${m.chained}` : m instanceof Ghost ? `launcher=${m.launcher.gone ? 'gone' : m.launcher.known ? 'known' : 'hidden'} heard=${m.heard} emptied=${m.emptied} found=${m.foundAt?.toFixed(0)} by ${m.finder} searched=${m.searched.toFixed(2)} heed=${m.heed.toFixed(0)} sent=${m.sentAt?.toFixed(0)} hinted=${m.hinted} awake=${m.awake} pantsir=${m.pantsir.gone ? 'gone' : 'ok'} engine=${m.engine.gone ? 'gone' : 'ok'} foes=${m.scramble.up.length} hit=${m.struck}` : m instanceof Train ? `burnt=${m.burnt}/${m.rules.need} engine=${m.engine.gone ? 'gone' : 'ok'} through=${m.through} helos=${m.flyers.filter(f => f.gone === 'shot').length}/${m.flyers.length}` : m instanceof Command ? `known=${m.post.known} gone=${m.post.gone} looks=${m.looks} circle=${m.reach.toFixed(0)}` : m instanceof Bridge ? `cut=${m.cutAt?.toFixed(0) ?? '-'} stuck=${m.stuck} crossed=${m.crossed}` : m instanceof Airfield ? `burnt=${m.burnt}/${m.rules.need} alarm=${m.alarm?.toFixed(0) ?? '-'} up=${m.started} fuel=${m.targets.some(t => t.what === 'fuel' && t.gone) ? 'burnt' : 'ok'} migs=${m.pair.jets.map(j => j.lost ? 'x' : j.weapons).join('')}${m.pair.met ? '' : ' unmet'} foes=${m.scramble.shot.gun + m.scramble.shot.missile + m.scramble.shot.wing}` : ''; return `${m.phase} ${r.s.crashed ?? ''} t=${r.time.toFixed(0)} left=${m.left.toFixed(0)} ${now} radars=${m.up.length} wasted=${m.wasted} two=${r.run.wing?.kills ?? '-'}${r.run.wing?.hurt ? ' hurt' : ''} used=${m.weapons.used.missiles} seen=${r.seen.toFixed(0)} struck=${m.struck} dodged=${m.dodged} fuel=${r.s.fuel.toFixed(0)}`; };
