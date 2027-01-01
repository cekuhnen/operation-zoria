import type { Mark } from '../src/sim/border';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import { startFuel } from '../src/sim/fuel';
import { GunAim } from '../src/sim/gunAim';
import type { Level } from '../src/sim/levels';
import { loadingTime } from '../src/sim/loadout';
import { type Vec3, clamp, cross, dot, len, norm, v3 } from '../src/sim/math';
import { OPEN_LOADS, OpenDoor } from '../src/sim/openDoor';
import { Radio } from '../src/sim/radio';
import { groundHeight } from '../src/sim/terrain';
import { cue } from '../src/sim/toss';
import { leadDirection } from '../src/sim/weapons';
import { Wingman } from '../src/sim/wingman';
import { useRegion } from './heights';
import { refit, swap } from './fitting';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export interface How {
  load?: string; two?: boolean; /** Stays over the airfield. */ home?: boolean; /** Bombs at once and ignores the helicopters. */ early?: boolean;
  /** Does not ask the helicopters to stay. */ alone?: boolean; /** Guards them and never bombs. */ guard?: boolean; /** Steers as with keys, a quarter of a second late and all or nothing. */ keys?: boolean;
  site?: number; each?: (m: OpenDoor, s: Flight) => void;
}
/**
 * A fair pilot with the real controls, who knows only what the displays show. First guards Shershen and keeps out of the circles, as in hornetsPilot.ts; once the door is open looks for full bunkers and
 * bombs them, as in raidPilot.ts; then guards the helicopters again until they are home. The mission is not in the menus yet, so this flies its rules directly, without a Sortie.
 */
export function door(seed: number, level: Level, o: How = {}) {
  useRegion('border');
  const load = { rails: [...(OPEN_LOADS.find(p => p.name === o.load) ?? OPEN_LOADS[0]).rails], pod: false }, m = new OpenDoor(seed, load, level, o.site === undefined ? {} : { site: o.site }), s = createFlight('air'), n = m.targets.length, radio = new Radio();
  s.fuel = startFuel(level, load);
  const two = o.two ?? true ? new Wingman(radio, true, s.fuel) : null;
  if (two) m.wings = [two];
  // Loading, rolling out and taking off.
  m.prepare(loadingTime(load) + 40);
  const at0 = m.lead.pos, l0 = Math.hypot(at0.x, at0.z), h = Math.atan2(at0.x, -at0.z);
  s.pos = v3(at0.x / l0 * 2500, 400, at0.z / l0 * 2500); s.vel = v3(Math.sin(h) * 200, 0, -Math.cos(h) * 200); s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; s.flown = true;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false }, w = m.weapons, late: [number, number][] = [], aim = new GunAim();
  let i = 0, fired = -999, now = -1, away = 0, pull = false, stayed = false, seen = 0;
  const order = () => two?.command(m.hunt.targets.some(Boolean), m.hunt.none, false, m.hunt);
  for (; i < 3600 * 32 && !s.crashed && m.phase === 'strike'; i++) {
    const { right, up, fwd } = axes(s.att), v = len(s.vel), here = groundHeight(s.pos.x, s.pos.z), bankNow = Math.asin(clamp(-right.y, -1, 1));
    o.each?.(m, s);
    if (m.sees) seen += STEP;
    w.trigger = false;
    const lead = m.lead.pos, d = (p: Vec3) => Math.hypot(p.x - s.pos.x, p.z - s.pos.z), level_ = (to: Vec3, high: number) => { const l = Math.hypot(to.x, to.z) || 1; return norm(v3(to.x / l, clamp((high + here - s.pos.y) / 900, -0.3, 0.45), to.z / l)); };
    if (!o.alone && !stayed && m.door === 'open' && m.standing && m.shooter && m.marked >= 0) { stayed = true; m.shelter(); }
    /** Too near the ground on this line, with less and less room the nearer in time. */
    const sinks = (floor: number) => { for (let t = 0.5; t < (floor > 100 ? 9 : 7); t += 0.5) if (s.pos.y + s.vel.y * t < Math.max(0, groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t)) + Math.min(floor, 40 + t * floor / 4) * (o.keys ? 1.5 : 1)) return true; return false; };
    const bombing = !o.home && !o.guard && (o.early || m.door !== 'shut') && m.standing > 0 && m.bombs > 0;
    let roll: number, pitch: number, handled = false;
    const missile = m.threat(s);
    if (bombing) {
      // Look first, then bomb: known full bunkers before unknown ones, the nearest of each.
      const near = (l: Mark[]) => l.sort((a, b) => d(a.pos) - d(b.pos))[0] as Mark | undefined, bunkers = m.targets.filter(t => t.what === 'bunker' && !t.gone);
      const hit = near(bunkers.filter(t => t.known && m.full.has(t.id) && !m.enough(t))), t = hit ?? near(bunkers.filter(t => !t.known)) ?? bunkers[0];
      if (i % 20 === 0 && !w.toss) { if (m.selected !== t.id) m.pick(t.id); for (let q = 0; q < 3 && w.kind !== 'gbu' && w.kind !== 'mk'; q++) swap(m); }
      const to = v3(t.pos.x - s.pos.x, 0, t.pos.z - s.pos.z), l = Math.hypot(to.x, to.z) || 1, ahead = (to.x * fwd.x + to.z * fwd.z) / l, flat = Math.hypot(s.vel.x, s.vel.z), plain = !!hit && w.kind === 'mk' && w.missiles > 0, danger = m.up.length > 0;
      const turnTo = (x: number, z: number) => Math.atan2((z * s.vel.x - x * s.vel.z) / flat, (x * s.vel.x + z * s.vel.z) / flat);
      if (away) { away--; if (plain && l > 8000) away = 0; }
      if (!away && !w.toss && (l < (hit ? 900 : 700) || l < 2600 && ahead < 0.2)) away = 60 * (plain ? 40 : 13);
      if (plain && !away && l < 9000 && Math.abs(turnTo(to.x, to.z)) < 0.05 && Math.abs(right.y) < 0.35 && (s.pos.y - t.pos.y < 420 || l < 3500) && !w.toss && i - fired > 60) { w.salvo = true; fired = i; const k = w.missiles; m.launch(s); if (w.missiles < k) { away = 60 * 40; w.salvo = false; } pull = false; }
      const say = w.toss && cue(w.toss);
      if (say === 'PULL UP' && Math.abs(w.toss!.beside) < 55) pull = true;
      if (w.toss && (w.toss.gap !== null && w.toss.gap < -150 || say === 'PULL UP' && !pull) || missile && w.toss) { w.salvo = false; w.cancel(); pull = false; away = 60 * 40; }
      if (w.salvo && !w.toss && i - fired > 5) { w.salvo = false; if (pull) away = 60 * 40; pull = false; }
      let want = away ? v3(-to.x / l, 0, -to.z / l) : v3(to.x / l, 0, to.z / l);
      if (missile) { const q = norm(v3(s.pos.x - missile.pos.x, 0, s.pos.z - missile.pos.z)); want = v3(q.x * 0.3 - q.z, 0, q.z * 0.3 + q.x); }
      let need = -Infinity;
      for (let q = 0; q < 12; q += 0.5) need = Math.max(need, (groundHeight(s.pos.x + s.vel.x * q, s.pos.z + s.vel.z * q) + (o.keys ? 80 : 45) - s.pos.y) / Math.max(1.2, q) / flat);
      const agl = s.pos.y - here, high = missile ? 80 : plain ? 130 : hit && l < 6000 && !away ? danger ? 700 : 1100 : !danger ? 1000 : !hit && l < 6500 && l > 2500 && !m.aimed ? 220 : 110;
      let climb = clamp((high - agl) / 700, -0.3, 0.4);
      const short = need > 0.06 && need > climb;
      climb = clamp(Math.max(climb, need), -0.35, 0.75);
      const slope = s.vel.y / v, bank = clamp(turnTo(want.x, want.z) * (plain && !away && l < 9000 ? 9 : 2.5), -1.15, 1.15) * (short || slope < climb - 0.12 ? 0.35 : 1) - bankNow;
      roll = clamp(bank * 2, -1, 1);
      pitch = clamp((climb - slope) * 4 + (1 / Math.max(up.y, 0.35) - 1) * 0.12, -0.4, short ? 1 : 0.8);
      if (pull && w.toss) { roll = clamp(-bankNow * 2, -1, 1); pitch = slope > 0.62 ? 0 : 0.7; }
      if (o.keys && w.toss) { late.push([pull ? -bankNow : bank, pitch]); handled = true; }
      else if (o.keys) { const to3 = sinks(m.up.length ? 45 : 200) ? norm(v3(fwd.x, 0.6, fwd.z)) : norm(v3(want.x, climb, want.z)), x = dot(to3, right), y = dot(to3, up), a = Math.acos(clamp(dot(to3, fwd), -1, 1)); late.push([a > 0.03 ? Math.atan2(x, y + 0.02) : bankNow * -0.7 + x * 6, y]); }
      c.throttle = clamp(0.85 + (245 - v) * 0.02, 0, 1); c.burner = c.throttle >= 1 && v < 180;
      if (hit && !w.seeker.free && w.locked && w.missiles && i - fired > 60 && m.selected === t.id && !m.enough(t) && w.kind === 'gbu') { fired = i; m.launch(s); }
      if (two && two.order !== 'attack' && two.missiles && !two.hurt && l < 16000 && i % 120 === 0 && m.hunt.targets.some(Boolean)) order();
      if (missile && i % 45 === 0 && missile.range < 1700) m.drop(s);
    } else {
      pull = false; w.salvo = false; w.cancel();
      c.throttle = 1; c.burner = v < 230;
      let want = level_(v3(Math.cos(i / 1300), 0, Math.sin(i / 1300)), 900), floor = 200;
      if (!o.home) {
        const near = (p: Vec3) => Math.min(d(p), Math.hypot(p.x - lead.x, p.z - lead.z)), foes = m.hunters.up.filter(b => b.plan !== 'leave').sort((a, b) => d(a.pos) - d(b.pos)), open = foes.filter(b => near(b.pos) < 20000 && (!m.inside(b.pos) || len(sub(b.pos, s.pos)) < 6000)), foe = open.find(b => b.id === now) ?? open[0];
        now = foe?.id ?? -1;
        // Once they have no missiles, the radars are his, with the cannon.
        const last = !foe && !m.shooter && m.door === 'shut' && m.state === 'fire' ? m.up[0] : undefined, id = foe ? n + foe.id : last?.id;
        if (id !== undefined && m.selected !== id && i % 20 === 0) m.pick(id);
        const high = m.up.some(t => d(t.pos) < 10500) ? (o.keys ? 160 : 70) : 1500;
        if (foe) {
          const to = sub(foe.pos, s.pos), dist = len(to), lag = Math.min(dist / 700, 12);
          want = dist < 1500 ? leadDirection(s, foe) : norm(v3(to.x + foe.vel.x * lag, dist > 9000 ? (high + here - s.pos.y) * 3 : to.y, to.z + foe.vel.z * lag));
          c.burner = dist > 2500 || v < 200;
          if (i % 30 === 0) { const kind = w.has('rdr') && (dist > 4500 || !w.has('ir')) ? 'rdr' : 'ir'; for (let q = 0; q < 3 && w.kind !== kind && w.has(kind); q++) swap(m); }
          if ((w.kind === 'ir' || w.kind === 'rdr') && w.locked && !w.long && w.missiles && !w.flying.some(q => !q.spent && !q.wing && q.target === n + foe.id) && i - fired > 90 && m.selected === n + foe.id && !m.launch(s)) fired = i;
          w.trigger = dist < 1100 && dot(leadDirection(s, foe), fwd) > 0.97;
          floor = 120;
        } else if (last) {
          const to = sub(last.pos, s.pos), l = Math.hypot(to.x, to.z);
          if (l < 600) away = 60 * 9;
          want = away ? level_(fwd, 110) : l < 2400 ? norm(leadDirection(s, { pos: last.pos, vel: last.vel })) : level_(to, l < 3600 ? 330 : 110);
          w.trigger = !away && l < 1300 && w.onTarget(s, { pos: last.pos, vel: last.vel, reach: 7 });
          c.burner = false; if (v > 230) c.throttle = 0.6;
          floor = l < 2400 && !away ? 0 : 45;
        } else {
          let x = lead.x, z = lead.z;
          for (const t of m.up) { const q = Math.hypot(x - t.pos.x, z - t.pos.z); if (q < 12500) { x = t.pos.x + (x - t.pos.x) / q * 12500; z = t.pos.z + (z - t.pos.z) / q * 12500; } }
          const to = v3(x - s.pos.x, 0, z - s.pos.z), l = Math.hypot(to.x, to.z);
          want = level_(l > 3500 ? to : v3(-to.z, 0, to.x), high); c.burner = false; if (l < 12000 && v > 240) c.throttle = 0.6;
          floor = high < 200 ? 45 : 200;
        }
        if (away) away--;
        if (two && two.order !== 'attack' && two.missiles && !two.hurt && i % 180 === 0 && m.hunt.targets.some(Boolean) && d(lead) < 20000) order();
        if (missile) { const k = m.missiles.filter(x => !x.spent && x.target === 0).sort((a, b) => len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)))[0], q = norm(sub(k.pos, s.pos)), side = norm(cross(q, v3(0, 1, 0))), e = dot(side, fwd) < 0 ? -1 : 1; want = norm(v3(side.x * e, missile.heat ? 0 : -0.25, side.z * e)); c.burner = !missile.heat; floor = missile.heat ? 120 : 45; if (missile.range < (missile.heat ? 1500 : 2500) && i % 40 === 0) m.drop(s); }
      }
      if (floor && sinks(floor)) want = norm(v3(fwd.x, 0.6, fwd.z));
      if (!floor) for (let t = 0.5; t < 3; t += 0.5) if (s.pos.y + s.vel.y * t < groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) + 25) { want = norm(v3(fwd.x, 0.6, fwd.z)); break; }
      c.burner = c.burner && (v < 200 || s.fuel > 1000 && v < 330);
      const x = dot(want, right), y = dot(want, up), a = Math.acos(clamp(dot(want, fwd), -1, 1)), bank = a > 0.06 ? Math.atan2(x, y + 0.02) : bankNow * -0.5 + x * 3;
      roll = clamp(bank * 1.6, -1, 1); pitch = clamp(a * (Math.abs(bank) < 0.9 ? 2.2 : 0.2) * (y < 0 && a < 0.3 ? -0.5 : 1), -0.4, 0.8);
      if (o.keys) late.push([a > 0.03 ? bank : bankNow * -0.7 + x * 6, y]);
    }
    if (m.aimed > 0.1 && m.jammer(s).state === 'ready') m.jam(s);
    if (o.keys) {
      // The hand on the arrow keys of hornetsPilot.ts. While throwing a bomb, the second number is how far the stick should move, not where to look.
      const [r, k] = late.length > 15 ? late.shift()! : [0, 0], ramp = (at: number, key: number) => { const rate = (key === 0 || key * at < 0 ? 6 : 2.8) * STEP; return at + clamp(key - at, -rate, rate); };
      roll = ramp(c.roll, Math.abs(r) > 0.15 ? Math.sign(r) : 0); pitch = ramp(c.pitch, handled ? k > 0.12 ? 1 : k < -0.12 ? -1 : 0 : Math.abs(r) < 1.2 && k > 0.02 ? 1 : k < -0.04 && Math.abs(r) < 0.5 ? -1 : 0);
    }
    c.roll = roll; c.pitch = pitch;
    const f = m.fix(s), hand = aim.steer(s, c, w.trigger, w, f && f.source !== 'GROUND' ? m.aim : null, m.selected, STEP);
    step(s, m.damage.limit(hand));
    refit(m); m.step(s, STEP);
    two?.step(s, m.hunt, [...m.living.map(q => ({ who: q, radius: 40 })), ...m.hunters.up.map(b => ({ who: b, radius: 40 }))], STEP);
    radio.step(STEP);
  }
  return { s, m, two, time: i / 60, seen, won: m.phase === 'home' && !s.crashed };
}
const t0 = (t: number | null) => t === null || t === undefined ? '-' : t.toFixed(0);
export const tell = (r: ReturnType<typeof door>) => { const m = r.m; return `${r.won ? 'WON ' : 'lost'} ${m.place.name} t=${r.time.toFixed(0)} ${r.s.crashed ?? ''}${m.failure} door=${m.door}@${t0(m.openedAt)} back=${t0(m.backAt)} shells=${t0(m.left)} full=${m.total - m.standing}/${m.total} chained=${m.chained} wasted=${m.wasted} helos=${m.living.length} ${m.state} by=${m.byThem} spare=${m.spare.gone ? 'gone' : m.spare.known ? 'on' : '-'} foes=${JSON.stringify([m.hunters.shot.gun, m.hunters.shot.missile, m.hunters.shot.wing])}of${m.told.length} two=${r.two?.down ? 'down' : r.two?.hurt ? 'hurt' : JSON.stringify(m['racks'])} bombs=${m.bombs} stopped=${m.stopped} rounds=${m.weapons.used.rounds} struck=${m.struck} seen=${r.seen.toFixed(0)} fuel=${r.s.fuel.toFixed(0)}`; };
/** How many of so many battles are won, and what happened in each. */
export function wins(level: Level, n: number, o: How = {}, from = 1) { const all = Array.from({ length: n }, (_, k) => door(k + from, level, o)); return { n: all.filter(r => r.won).length, text: all.map((r, k) => `${k + 1}: ${tell(r)}`).join('\n') }; }
