import type { Edge } from '../src/sim/border';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import { GunAim } from '../src/sim/gunAim';
import { HORNETS, type Hornets } from '../src/sim/hornets';
import type { Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { type Vec3, clamp, cross, dot, len, norm, v3 } from '../src/sim/math';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';
import { refit, swap } from './fitting';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export interface How { load?: string; two?: boolean; /** Stays over the airfield. */ home?: boolean; /** Flies with the helicopters but never shoots. */ watch?: boolean; /** Tells them to land while fighters are near. */ land?: boolean; /** Tells them to land at once and never lets them go on. */ stay?: boolean; /** Steers as with keys, a quarter of a second late and all or nothing. */ keys?: boolean; edge?: Edge; each?: (m: Hornets, s: Flight, run: Sortie) => void }
/** A fair pilot with the real controls, who knows only what the displays show. Meets Shershen, stays between it and the fighters, and keeps out of the circles. */
export function guard(seed: number, level: Level, o: How = {}) {
  useRegion('border');
  const preset = PRESETS.hornets!, load = { rails: [...(preset.find(p => p.name === o.load) ?? preset[0]).rails], pod: false };
  const run = new Sortie({ kind: 'hornets', seed, level, wing: o.two ?? true, ...(o.edge ? { setup: { title: '', story: '', notes: [], start: 0, edge: o.edge } } : {}) } as ConstructorParameters<typeof Sortie>[0], load), m = run.mission as Hornets, s = createFlight('air'), n = m.targets.length;
  m.prepare(40);
  const at0 = m.lead.pos, l0 = Math.hypot(at0.x, at0.z), h = Math.atan2(at0.x, -at0.z);
  s.pos = v3(at0.x / l0 * 2500, 400, at0.z / l0 * 2500); s.vel = v3(Math.sin(h) * 200, 0, -Math.cos(h) * 200); s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; s.fuel = run.fuel; s.flown = true;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false }, w = m.weapons, late: [number, number][] = [], aim = new GunAim();
  let i = 0, fired = -999, landed = -9999, now = -1, away = 0;
  for (; i < 3600 * 32 && !s.crashed && m.phase === 'strike'; i++) {
    const { right, up, fwd } = axes(s.att), v = len(s.vel), here = groundHeight(s.pos.x, s.pos.z);
    o.each?.(m, s, run);
    w.trigger = false; c.throttle = 1; c.burner = v < 230;
    if (o.stay && m.state === 'go' && !m.down) m.shelter();
    const lead = m.lead.pos, d = (p: Vec3) => Math.hypot(p.x - s.pos.x, p.z - s.pos.z), level_ = (to: Vec3, high: number) => { const l = Math.hypot(to.x, to.z) || 1; return norm(v3(to.x / l, clamp((high + here - s.pos.y) / 900, -0.3, 0.45), to.z / l)); };
    let want = level_(v3(Math.cos(i / 1300), 0, Math.sin(i / 1300)), 900), floor = 200;
    if (!o.home) {
      const foes = m.hunters.up.filter(b => b.plan !== 'leave').sort((a, b) => d(a.pos) - d(b.pos)), near = (p: Vec3) => Math.min(d(p), Math.hypot(p.x - lead.x, p.z - lead.z));
      // Only who comes near. One that waits in a circle is left there, unless it is close already.
      const open = foes.filter(b => near(b.pos) < 20000 && (!m.inside(b.pos) || len(sub(b.pos, s.pos)) < 6000)), foe = o.watch ? undefined : open.find(b => b.id === now) ?? open[0];
      now = foe?.id ?? -1;
      if (o.land && i - landed > 60 * 8) { const close = foes.some(b => len(sub(b.pos, lead)) < 14000); if (close !== m.down && m.state !== 'wait' && (!close || m.left > 240)) { m.shelter(); landed = i; } }
      const g = m.targets.find(t => t.what === 'gun' && t.known && !t.gone), gun = !foe && g && m.gunWas === 'found' && !o.watch ? g : undefined, last = !foe && !gun && !m.shooter && m.state === 'fire' && !o.watch ? m.up[0] : undefined, ground = gun ?? last, id = foe ? n + foe.id : ground?.id;
      if (id !== undefined && m.selected !== id && i % 20 === 0) m.pick(id);
      const high = m.up.some(t => d(t.pos) < 10500) ? (o.keys ? 160 : 70) : 1500;
      if (foe) {
        const to = sub(foe.pos, s.pos), dist = len(to), lag = Math.min(dist / 700, 12);
        want = dist < 1500 ? leadDirection(s, foe) : norm(v3(to.x + foe.vel.x * lag, dist > 9000 ? (high + here - s.pos.y) * 3 : to.y, to.z + foe.vel.z * lag));
        c.burner = dist > 2500 || v < 200;
        if (i % 30 === 0) for (let q = 0; q < 2 && (w.kind === 'rdr') !== (w.has('rdr') && (dist > 4500 || !w.has('ir'))); q++) swap(m);
        if (w.locked && !w.long && w.missiles && !w.flying.some(q => !q.spent && !q.wing && q.target === n + foe.id) && i - fired > 90 && m.selected === n + foe.id && !m.launch(s)) fired = i;
        w.trigger = dist < 1100 && dot(leadDirection(s, foe), fwd) > 0.97;
        floor = 120;
      } else if (ground) {
        const to = sub(ground.pos, s.pos), l = Math.hypot(to.x, to.z);
        if (l < 600) away = 60 * 9;
        want = away ? level_(fwd, 110) : l < 2400 ? norm(leadDirection(s, { pos: ground.pos, vel: ground.vel })) : level_(to, l < 3600 ? 330 : 110);
        w.trigger = !away && l < 1300 && w.onTarget(s, { pos: ground.pos, vel: ground.vel, reach: 7 });
        c.burner = false; if (v > 230) c.throttle = 0.6;
        floor = l < 2400 && !away ? 0 : 45;
      } else {
        // Round and round over the helicopters
        // but outside every circle
        let x = lead.x, z = lead.z;
        for (const t of m.up) { const q = Math.hypot(x - t.pos.x, z - t.pos.z); if (q < 12500) { x = t.pos.x + (x - t.pos.x) / q * 12500; z = t.pos.z + (z - t.pos.z) / q * 12500; } }
        const to = v3(x - s.pos.x, 0, z - s.pos.z), l = Math.hypot(to.x, to.z);
        want = level_(l > 3500 ? to : v3(-to.z, 0, to.x), high); c.burner = false; if (l < 12000 && v > 240) c.throttle = 0.6;
        floor = high < 200 ? 45 : 200;
      }
      if (away) away--;
      if (run.wing && run.wing.order !== 'attack' && run.wing.missiles && !run.wing.hurt && i % 180 === 0 && !o.watch && m.hunt.targets.some(Boolean) && d(lead) < 20000) run.order();
      const t = m.threat(s);
      if (t) { const k = m.missiles.filter(x => !x.spent && x.target === 0).sort((a, b) => len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)))[0], q = norm(sub(k.pos, s.pos)), side = norm(cross(q, v3(0, 1, 0))), e = dot(side, fwd) < 0 ? -1 : 1; want = norm(v3(side.x * e, t.heat ? 0 : -0.25, side.z * e)); c.burner = !t.heat; floor = t.heat ? 120 : 45; if (t.range < (t.heat ? 1500 : 2500) && i % 40 === 0) m.drop(s); }
      if (m.aimed > 0.1 && m.jammer(s).state === 'ready') m.jam(s);
    }
    if (floor) for (let t = 0.5; t < (floor > 100 ? 9 : 7); t += 0.5) if (s.pos.y + s.vel.y * t < Math.max(0, groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t)) + Math.min(floor, 40 + t * floor / 4) * (o.keys ? 1.5 : 1)) { want = norm(v3(fwd.x, 0.6, fwd.z)); break; }
    if (!floor) for (let t = 0.5; t < 3; t += 0.5) if (s.pos.y + s.vel.y * t < groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) + 25) { want = norm(v3(fwd.x, 0.6, fwd.z)); break; }
    c.burner = c.burner && (v < 200 || s.fuel > 1000 && v < 330);
    const x = dot(want, right), y = dot(want, up), a = Math.acos(clamp(dot(want, fwd), -1, 1)), bank = a > 0.06 ? Math.atan2(x, y + 0.02) : Math.asin(clamp(-right.y, -1, 1)) * -0.5 + x * 3;
    let roll = clamp(bank * 1.6, -1, 1), pitch = clamp(a * (Math.abs(bank) < 0.9 ? 2.2 : 0.2) * (y < 0 && a < 0.3 ? -0.5 : 1), -0.4, 0.8);
    if (o.keys) {
      // What a hand on arrow keys does: it reacts a quarter of a second later, presses fully or not at all, and the stick follows at its own speed.
      // As in gunAim.test.ts, with the speed of the stick from input.ts. Near the ground it keeps more room, as a person does.
      late.push([a > 0.03 ? bank : Math.asin(clamp(-right.y, -1, 1)) * -0.7 + x * 6, y]);
      const [r, h] = late.length > 15 ? late.shift()! : [0, 0], ramp = (now_: number, key: number) => { const rate = (key === 0 || key * now_ < 0 ? 6 : 2.8) * STEP; return now_ + clamp(key - now_, -rate, rate); };
      roll = ramp(c.roll, Math.abs(r) > 0.15 ? Math.sign(r) : 0); pitch = ramp(c.pitch, Math.abs(r) < 1.2 && h > 0.02 ? 1 : h < -0.04 && Math.abs(r) < 0.5 ? -1 : 0);
    }
    c.roll = roll; c.pitch = pitch;
    const f = m.fix(s), hand = aim.steer(s, c, w.trigger, w, f && f.source !== 'GROUND' ? m.aim : null, m.selected, STEP);
    step(s, m.damage.limit(hand));
    refit(m); run.step(s, STEP);
  }
  return { s, m, run, time: i / 60 };
}
export const tell = (r: ReturnType<typeof guard>) => { const m = r.m; return `${m.phase} ${r.s.crashed ?? ''}${m.failure} t=${r.time.toFixed(0)} ${m.state} leg=${m.leg} left=${m.living.length}/${HORNETS.count} hits=${m.hits} sites=${m.sites.length} by=${m.byThem} gun=${m.gunWas} fuel=${m.left.toFixed(0)} told=${m.told.map(t => t.toFixed(0))} first=${m.firstShot?.toFixed(0)} shot=${JSON.stringify(m.hunters.shot)} driven=${m.hunters.driven} up=${m.hunters.up.map(b => `${b.plan}:${b.missiles}`)} used=${m.weapons.used.missiles}/${m.weapons.used.rounds} hit=${m.struck} two=${m.wing?.down ? 'down' : m.wing?.hurt ? 'hurt' : m.wing?.missiles}`; };
