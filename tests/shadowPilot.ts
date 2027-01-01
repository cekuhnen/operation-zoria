import { FORKS, type Lane, POST, STATIONS, type Way, along, changed, wayOf } from '../src/sim/fjords';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import { startFuel } from '../src/sim/fuel';
import { GunAim } from '../src/sim/gunAim';
import type { Level } from '../src/sim/levels';
import { type Loadout, loadingTime } from '../src/sim/loadout';
import { type Vec3, clamp, cross, dot, len, norm, v3 } from '../src/sim/math';
import { Radio } from '../src/sim/radio';
import { Sortie } from '../src/sim/sortie';
import { SHADOW, SHADOW_LOADS, Shadow } from '../src/sim/shadow';
import { groundHeight } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { Wingman } from '../src/sim/wingman';
import { useRegion } from './heights';
import { refit, swap } from './fitting';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
type Station = keyof typeof STATIONS;
export interface How {
  /** Follows what is reported (the usual), or waits over this one place all the time. */ wait?: Station; /** Stays over the airfield. */ home?: boolean;
  /** Searches with the infrared sensor alone. */ silent?: boolean; two?: boolean; /** Steers as with keys, a quarter of a second late and all or nothing. */ keys?: boolean;
  load?: Loadout; each?: (m: Shadow, s: Flight, run: Sortie | null) => void;
  /** Flies the whole mission as the game does, with radio, flight record and debriefing, and not the rules alone. */ whole?: boolean;
}
/** Every line a jet can fly, as the map in the briefing shows them. */
const lines = (open: Way[]) => [...open.map(w => ({ way: w, lane: wayOf(w) })), ...FORKS.filter(f => open.includes(f.from) && open.includes(f.to)).map(f => ({ way: f.to, lane: changed(f) }))];
/** The line that fits what was reported best, and how far along it the jet should be by now. */
function guess(all: { way: Way; lane: Lane }[], p: Vec3, dir: Vec3, age: number) {
  let best: { way: Way; lane: Lane; at: number } | null = null, least = 9000;
  for (const l of all) {
    const at = along(l.lane.route, p), q = l.lane.route.at(at), h = Math.hypot(q.dir.x, q.dir.z) || 1, off = Math.hypot(q.pos.x - p.x, q.pos.z - p.z) + 5000 * (1 - (q.dir.x * dir.x + q.dir.z * dir.z) / h);
    // A way it was not on before needs a better reason.
    const cost = off + (l.lane === wayOf(l.way) ? 0 : 400);
    if (cost < least) { least = cost; best = { ...l, at: Math.min(l.lane.route.length, at + age * SHADOW.speed) }; }
  }
  return best;
}

/**
 * A fair pilot with the real controls, who knows only what the displays and the radio say. Waits near Sortland with Two over another fjord, works out from each report where the jet must be by now, cuts it off there and
 * attacks it from behind. It flies the rules directly, which is quicker, or with `whole` the mission as the game does.
 */
export function shadow(seed: number, level: Level, o: How = {}) {
  useRegion('lofoten');
  const load = o.load ?? { rails: [...SHADOW_LOADS[0].rails], pod: false }, run = o.whole ? new Sortie({ kind: 'shadow', seed, level, wing: o.two ?? true }, load) : null, m = run ? run.mission as Shadow : new Shadow(seed, load, level), s = createFlight('air'), radio = run?.radio ?? new Radio();
  s.fuel = startFuel(level, load);
  const two = run ? run.wing : o.two ?? true ? new Wingman(radio, true, s.fuel) : null;
  if (two) m.wings = [two];
  if (!run) m.prepare(loadingTime(load) + 40);
  const base = o.home ? null : STATIONS[o.wait ?? (m.open.length === 2 && !m.open.includes('middle') ? m.open.includes('west') ? 'raftsund' : 'gullesfjord' : 'sortland')], h = base ? Math.atan2(base.at.x, -base.at.z) : 1;
  s.pos = v3(Math.sin(h) * 2500, 500, -Math.cos(h) * 2500); s.vel = v3(Math.sin(h) * 200, 0, -Math.cos(h) * 200); s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; s.flown = true;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false }, w = m.weapons, late: [number, number][] = [], aim = new GunAim(), all = lines(m.open);
  let i = 0, fired = -999, said = 0, plan: ReturnType<typeof guess> = null, planned = 0, last: { pos: Vec3; vel: Vec3; time: number } | null = null, sent = '' as Station | '', spent = false;
  const send = (to: Station) => { if (two && sent !== to) { sent = to; if (run) { run.give('watch'); run.give(`watch ${to}`); } else two.tell('look', { hunt: m.hunt, mark: -1, look: m.watchOver(to) }); } };
  for (; i < 3600 * 26 && !s.crashed && m.phase === 'defend'; i++) {
    const { right, up, fwd } = axes(s.att), v = len(s.vel), bankNow = Math.asin(clamp(-right.y, -1, 1));
    o.each?.(m, s, run);
    w.trigger = false;
    m.radar.search = o.silent ? 'silent' : 'wide';
    const level_ = (to: Vec3, high: number) => { const l = Math.hypot(to.x, to.z) || 1; return norm(v3(to.x / l, clamp((high - s.pos.y) / 1500, -0.35, 0.45), to.z / l)); };
    let want = level_(v3(Math.cos(i / 1500), 0, Math.sin(i / 1500)), 2500), floor = 250;
    c.throttle = 1; c.burner = v < 200;
    if (!o.home && base) {
      // Every report he has heard by now: where is it going?
      if (!o.wait) for (; said < m.reports.length; said++) {
        const r = m.reports[said];
        if (r.told > m.clock) break;
        const g = r.dir && guess(all, r.pos, r.dir, m.clock - r.time);
        // One of ours far from where the last ones led does not turn him round at once.
        if (g && !(plan && m.clock - planned < 60 && plan.lane !== g.lane && Math.hypot(plan.lane.route.at(plan.at).pos.x - g.lane.route.at(g.at).pos.x, plan.lane.route.at(plan.at).pos.z - g.lane.route.at(g.at).pos.z) > 30000)) { plan = g; planned = m.clock; }
      }
      if (plan) { plan.at = Math.min(plan.lane.route.length, plan.at + SHADOW.speed * STEP); if (m.clock - planned > 150) plan = null; }
      // Two watches the fjords further east, or stands in the way of what was reported.
      if (i % 120 === 0 && two && two.order !== 'attack') send(o.wait ? o.wait === 'tjeldsund' ? 'gullesfjord' : 'tjeldsund' : plan ? plan.way === 'west' ? 'raftsund' : plan.way === 'east' ? 'tjeldsund' : 'gullesfjord' : m.open.includes('east') ? 'tjeldsund' : m.open.includes('north') ? 'gullesfjord' : 'raftsund');
      const darts = m.inbound.filter(d => m.placed(m.first + d.id) && Math.hypot(d.pos.x - s.pos.x, d.pos.z - s.pos.z) < 30000).sort((a, b) => len(sub(a.pos, POST3)) - len(sub(b.pos, POST3)));
      const jets = m.fighters.filter(b => !b.gone && m.placed(b.id)).sort((a, b) => len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)));
      const jet = jets[0], foe = darts[0] ? { pos: darts[0].pos, vel: darts[0].vel, id: m.first + darts[0].id, dart: true } : jet ? { pos: jet.pos, vel: jet.vel, id: jet.id, dart: false } : null;
      if (jet) last = { pos: { ...jet.pos }, vel: { ...jet.vel }, time: m.clock };
      if (foe && m.selected !== foe.id && i % 20 === 0) m.pick(foe.id);
      if (foe) {
        if (two && two.order !== 'attack' && two.missiles && !two.hurt && i % 120 === 0 && m.hunt.targets.some(Boolean)) { two.command(true, m.hunt.none, false, m.hunt); sent = ''; }
        const to = sub(foe.pos, s.pos), dist = len(to), lag = Math.min(dist / 600, 10), fv = len(foe.vel) || 1, behind = dot(foe.vel, to) / (fv * dist);
        // From the front nothing holds it. He goes past beside it and turns in behind.
        const back = !foe.dart && dist > 2500 && behind < 0.3 ? 2500 : 0;
        want = dist < 1400 ? leadDirection(s, foe) : norm(v3(to.x + foe.vel.x * lag - foe.vel.x / fv * back, to.y + foe.vel.y * Math.min(lag, 2) + (dist > 2500 ? 350 : 60), to.z + foe.vel.z * lag - foe.vel.z / fv * back));
        c.burner = dist > 1800 || v < 220;
        if (dist < 900 && v > fv + 40) { c.burner = false; c.throttle = 0.5; }
        if (i % 30 === 0) { const kind = w.has('rdr') && (dist > 4500 || !w.has('ir')) ? 'rdr' : 'ir'; for (let q = 0; q < 3 && w.kind !== kind && w.has(kind); q++) swap(m); }
        if ((w.kind === 'ir' || w.kind === 'rdr') && w.locked && !w.long && w.missiles && m.selected === foe.id && w.flying.filter(q => !q.spent && !q.wing && q.target === foe.id).length < 1 && i - fired > 90 && !m.launch(s)) fired = i;
        spent = !w.has('ir') && !w.has('rdr');
        w.trigger = dist < 1000 && dot(leadDirection(s, foe), fwd) > 0.97;
        floor = dist < 2500 ? 60 : 120;
      } else {
        let goal: Vec3, high = 4000;
        if (last && m.clock - last.time < 40 && !o.wait) { const t = m.clock - last.time + 8; goal = v3(last.pos.x + last.vel.x * t, 0, last.pos.z + last.vel.z * t); high = 2500; }
        else if (plan) {
          // Cut it off: the first place on its line he reaches no later than it does.
          const r = plan.lane.route, end = r.length - 9000;
          let d = Math.min(plan.at, end);
          for (; d < end; d += 500) { const q = r.at(d).pos; if (Math.hypot(q.x - s.pos.x, q.z - s.pos.z) / 280 <= (d - plan.at) / SHADOW.speed) break; }
          // Close to it he looks along its way towards it, and not at the place itself.
          const q = r.at(d).pos, near = Math.hypot(q.x - s.pos.x, q.z - s.pos.z);
          goal = near < 5000 ? r.at(Math.min(plan.at, r.length)).pos : q; high = 2500;
          c.burner = near > 12000 && s.fuel > 1500 && v < 300;
        } else goal = v3(base.at.x, 0, base.at.z);
        const to = v3(goal.x - s.pos.x, 0, goal.z - s.pos.z), l = Math.hypot(to.x, to.z);
        // Over his place he flies a long oval, so that he looks both ways.
        // Waiting costs as little fuel as it can.
        if (l < 9000 && !plan) { c.burner = false; c.throttle = clamp(0.5 + (190 - v) * 0.02, 0, 1); }
        want = level_(l > 7000 || plan ? to : v3(fwd.x - fwd.z * 0.35, 0, fwd.z + fwd.x * 0.35), high);
      }
      const k = m.threat(s);
      if (k) { const q = m.missiles.filter(x => !x.spent && x.target === 0).sort((a, b) => len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)))[0], z = norm(sub(q.pos, s.pos)), side = norm(cross(z, v3(0, 1, 0))), e = dot(side, fwd) < 0 ? -1 : 1; want = norm(v3(side.x * e, k.heat ? 0 : -0.2, side.z * e)); c.burner = !k.heat; floor = 120; if (k.range < (k.heat ? 1500 : 2500) && i % 40 === 0) m.drop(s); }
    }
    const sinks = (f: number) => { for (let t = 0.5; t < 8; t += 0.5) if (s.pos.y + s.vel.y * t < Math.max(0, groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t)) + Math.min(f, 40 + t * f / 4) * (o.keys ? 1.6 : 1)) return true; return false; };
    if (sinks(floor)) want = norm(v3(fwd.x, 0.6, fwd.z));
    c.burner = c.burner && (v < 200 || s.fuel > 900 && v < 340);
    const x = dot(want, right), y = dot(want, up), a = Math.acos(clamp(dot(want, fwd), -1, 1)), bank = a > 0.06 ? Math.atan2(x, y + 0.02) : bankNow * -0.5 + x * 3;
    let roll = clamp(bank * 1.6, -1, 1), pitch = clamp(a * (Math.abs(bank) < 0.9 ? 2.2 : 0.2) * (y < 0 && a < 0.3 ? -0.5 : 1), -0.4, 0.8);
    if (o.keys) {
      late.push([a > 0.03 ? bank : bankNow * -0.7 + x * 6, y]);
      const [r, k] = late.length > 15 ? late.shift()! : [0, 0], ramp = (at: number, key: number) => { const rate = (key === 0 || key * at < 0 ? 6 : 2.8) * STEP; return at + clamp(key - at, -rate, rate); };
      roll = ramp(c.roll, Math.abs(r) > 0.15 ? Math.sign(r) : 0); pitch = ramp(c.pitch, Math.abs(r) < 1.2 && k > 0.02 ? 1 : k < -0.04 && Math.abs(r) < 0.5 ? -1 : 0);
    }
    c.roll = roll; c.pitch = pitch;
    const f = m.fix(s), hand = aim.steer(s, c, w.trigger, w, f && f.source !== 'GROUND' ? m.aim : null, m.selected, STEP);
    step(s, m.damage.limit(hand));
    refit(m);
    if (run) { run.step(s, STEP); continue; }
    m.step(s, STEP);
    two?.step(s, m.hunt, m.fighters.filter(b => !b.gone && m.present(b)).map(b => ({ who: b, radius: 40 })), STEP);
    for (const q of m.calls.splice(0)) radio.say(q.from ?? 'GROUND', q.text, q.urgent);
    radio.step(STEP);
  }
  return { s, m, run, two, radio, spent, time: i / 60, won: m.phase === 'home' && !s.crashed };
}
const POST3 = v3(POST.x, 0, POST.z);
const t0 = (t: number | null) => t === null ? '-' : t.toFixed(0);
export const tell = (r: ReturnType<typeof shadow>) => { const m = r.m; return `${r.won ? 'WON ' : 'lost'} ${m.jets.map(j => j.way + (j.changes < m.rules.changes ? '*' : '')).join('+')} t=${m.clock.toFixed(0)} ${r.s.crashed ?? ''}${m.failure} found=${t0(m.found)} quit=${m.quit} jets=${m.fighters.map(b => b.gone || m.jets[b.id].mode).join('+')} by=${JSON.stringify([m.shot.gun, m.shot.missile, m.shot.wing])} missiles=${m.darts57.length} stopped=${m.stopped} hits=${m.command.hits} reports=${m.reports.length} two=${r.two?.down ? 'down' : r.two?.hurt ? 'hurt' : 'ok'} fuel=${r.s.fuel.toFixed(0)}`; };
/** How many of so many battles are won, and what happened in each. */
export function wins(level: Level, n: number, o: How = {}) { const all = Array.from({ length: n }, (_, k) => shadow(k + 1, level, o)); return { n: all.filter(r => r.won).length, text: all.map((r, k) => `${k + 1}: ${tell(r)}`).join('\n') }; }
