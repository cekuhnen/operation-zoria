import type { Edge } from '../src/sim/border';
import { type Controls, type Flight, STEP, axes, createFlight, step } from '../src/sim/flight';
import { fromBomber } from '../src/sim/bomber';
import { WildGeese } from '../src/sim/geese';
import { GunAim } from '../src/sim/gunAim';
import type { Heavies } from '../src/sim/heavies';
import type { Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { type Holder, Northwester, type Strength } from '../src/sim/northwester';
import { type Vec3, clamp, cross, dot, len, norm, v3 } from '../src/sim/math';
import { Sortie } from '../src/sim/sortie';
import { base, groundHeight } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';
import { refit, swap } from './fitting';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export interface How { load?: string; two?: boolean; /** Only Two comes along, not Three. */ pair?: boolean; /** Seconds spent on the ground beyond the usual. */ late?: number; /** Stays over the airfield. */ home?: boolean; /** Never meets the F-35s. */ alone?: boolean; /** Never lands to rearm. */ stay?: boolean; edge?: Edge; /** Which pairs come, in Northwester only. */ strength?: Strength; /** Never flies to a pair that asks for help. */ deaf?: boolean; /** Calls Korp forward at the first of these seconds, and back at the second. */ forward?: [number, number]; /** Steers with keys, all or nothing and a quarter of a second late. */ keys?: boolean; each?: (m: Heavies, s: Flight) => void }
/** Seconds for an approach from five kilometres, rolling out, and taking off again. Loading comes on top, as long as it really takes. */
const TURN = 100;
/** A fair pilot with the real controls, who knows only what the displays show. Lands to rearm when nothing is near and the missiles are gone. */
type Fight = 'geese' | 'night' | 'road' | 'north';
export function hold(fight: Fight, seed: number, level: Level, o: How = {}) {
  const kind = fight === 'north' ? 'northwester' : fight, sea = kind === 'geese' || kind === 'northwester', edge = o.strength ?? o.edge;
  useRegion(sea ? 'lofoten' : 'lapland');
  const preset = PRESETS[kind]!, load = { rails: [...(preset.find(p => p.name === o.load) ?? preset[0]).rails], pod: false };
  const run = new Sortie({ kind, seed, level, wing: o.two ?? true, ...(edge ? { setup: { title: '', story: '', notes: [], start: 0, edge } } : {}) }, load), s = createFlight('air');
  const m = run.mission as Heavies, north = m instanceof Northwester ? m : null, aim = new GunAim(), stick = { pitch: 0, roll: 0 }, late: [number, number][] = [];
  let helping: Holder | null = null;
  if (o.pair) { run.wings.splice(1); m.wings.splice(1); }
  m.prepare(40 + (o.late ?? 0));
  const off = () => { const h = sea ? -0.9 : 1.2; s.pos = v3(base.x + Math.sin(h) * 2000, base.elevation + 900, base.z - Math.cos(h) * 2000); s.vel = v3(Math.sin(h) * 210, 20, -Math.cos(h) * 210); s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; s.onGround = false; s.flown = true; };
  off();
  s.fuel = run.fuel;
  const c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 1, burner: false, brake: false, gear: false };
  let i = 0, fired = -999, foe = -1, wait = -1, landings = 0, inward = true;
  for (; i < 3600 * 25 && !s.crashed && m.phase === 'defend'; i++) {
    if (wait >= 0) {
      s.pos = v3(base.x, base.elevation + 2, base.z); s.vel = v3(); s.onGround = true;
      refit(m); run.step(s, STEP);
      if ((wait += STEP) > TURN && m.weapons.full) { wait = -1; off(); }
      continue;
    }
    const { right, up, fwd } = axes(s.att), waits = m instanceof WildGeese && m.waiting, meets = (m.fix(s)?.name === 'MEET' || waits) && !o.alone, dry = m.weapons.missiles === 0, urgent = m.danger.some(f => len(sub(f.pos, s.pos)) < 15000) || m.coming.some(b => len(sub(b.pos, s.pos)) < 20000 && m.toLine < 60);
    const back = !o.stay && !o.home && (/** Does what the radio says between the waves. */ m instanceof WildGeese && m.recalling || dry && (!urgent || m.weapons.rounds < 20) || !m.danger.length && !m.weapons.full && (m.toLine > (kind === 'road' ? 200 : 330) || kind === 'night' && m.weapons.missiles < 4 && m.toLine > 180) || s.fuel < 700);
    let want = v3(Math.cos(i / 2400), 0.02, Math.sin(i / 2400));
    m.weapons.trigger = false;
    c.throttle = 1; c.burner = len(s.vel) < 200;
    // Goes to a pair that asks for help if it can be there in time and no bomber is about to launch, and then stays with that.
    const reach = (g: Holder) => g.lead ? len(sub(g.lead.pos, s.pos)) : Infinity, needs = (g: Holder) => g.state === 'trouble' || g.state === 'helped' && north!.foes(g.side).length > 0;
    if (helping && !needs(helping)) helping = null;
    if (north && !o.deaf && !o.home && !helping && !m.danger.length && m.toLine > 45) helping = north.holders.find(g => needs(g) && (g.state === 'helped' ? reach(g) < 15000 : reach(g) - 8000 < 280 * g.left)) ?? null;
    const call = helping;
    if (north && o.forward && (m['clock'] > o.forward[0] && m['clock'] < o.forward[1]) !== north.korp.forward) north.summon();
    if (back) { const x = base.x - s.pos.x, z = base.z - s.pos.z, d = Math.hypot(x, z); want = norm(v3(x, clamp(1200 - s.pos.y, -d * 0.2, d * 0.2), z)); if (d < 5000 && !m.threat(s)) { wait = 0; landings++; continue; } c.burner = s.fuel > 1200 && len(s.vel) < 320; }
    else if (!o.home) {
      const near = m.fighters.filter(b => !b.gone && b.plan !== 'leave' && m.shows(b) && len(sub(b.pos, s.pos)) < (b.id === foe || call && north!.flank[b.id] === call.side ? 12000 : 7000)).sort((a, b) => len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)))[0];
      foe = near?.id ?? -1;
      if (i % 20 === 0 && (!meets || waits && near)) {
        if (near && m.selected !== near.id) m.pick(near.id);
        else if (!near) {
          const sent = (n: number) => m.weapons.flying.filter(q => !q.spent && q.target === n).length, theirs = run.wings.filter(w => w.order === 'attack').map(w => w.target);
          const all = [...m.danger.map(f => ({ n: m.first + f.id, pos: f.pos })), ...m.coming.filter(b => m['contact'](m.prize + b.id) && (o.alone || !m.cover.able.length || m.cover.stage === 'attack' || m.cover.stage === 'home')).map(b => ({ n: m.prize + b.id, pos: b.pos }))];
          const cost = (t: { n: number; pos: Vec3 }) => len(sub(t.pos, s.pos)) * (sent(t.n) || theirs.includes(t.n) ? 6 : 1) * (t.n === m.selected ? 0.7 : 1), t = all.sort((a, b) => cost(a) - cost(b))[0];
          if (t && m.selected !== t.n) m.pick(t.n);
        }
      }
      const f = m.fix(s);
      if (call && !near) { const to = sub(call.lead!.pos, s.pos); want = norm(v3(to.x, clamp(6000 - s.pos.y, -3000, 3000), to.z)); c.burner = true; }
      // Does not chase a wave that is still far out, but waits for it near the launch line, where the others are.
      else if (north && !near && !m.danger.length && f && len(sub(f.pos, s.pos)) > 32000 && Math.hypot(s.pos.x, s.pos.z) > 42000) { want = norm(v3(-s.pos.x, clamp(6000 - s.pos.y, -9000, 9000), -s.pos.z)); c.burner = false; }
      else if (meets) { const at = waits ? m.stand : m.cover.meet, to = sub(v3(at.x, 6000, at.z), s.pos); want = norm(v3(to.x, clamp(to.y, -2000, Math.hypot(to.x, to.z) * 0.3), to.z)); c.burner = s.pos.y < 5000; if (Math.hypot(to.x, to.z) < 3000) want = v3(Math.cos(i / 900), 0, Math.sin(i / 900)); }
      else if (f) {
        const to = sub(f.pos, s.pos), d = len(to), bear = m.bears[m.selected - m.prize], fly = m.flyers[m.selected - m.first], t = Math.min(d / 700, 12), v = norm(f.vel);
        want = d < 1500 ? leadDirection(s, f) : norm(v3(to.x + f.vel.x * t, bear && d > 12000 ? clamp(6500 - s.pos.y, -0.25 * d, 0.25 * d) : to.y + (fly ? 60 : 0), to.z + f.vel.z * t));
        c.burner = d > 9000 || c.burner || fly?.what === 'cruise';
        const slow = fly && fly.what !== 'cruise';
        if (slow && d < 3500) { c.burner = false; c.throttle = len(s.vel) > 130 ? 0.1 : 0.8; }
        if (bear && dry && d < 9000) {
          // Never from behind: well ahead of it, then back at it with the cannon.
          const r = fromBomber(bear.body, s.pos), a = Math.acos(clamp(-r.ahead / d, -1, 1)), side = r.right < 0 ? -1 : 1;
          if (inward && (d < 220 || a < 0.72)) inward = false; else if (!inward && r.ahead > 5500) inward = true;
          if (inward) { c.burner = false; if (d < 2600) want = leadDirection(s, f); } else { const w = v3(-v.z * side, 0, v.x * side); want = norm(sub(v3(f.pos.x + w.x * 2400 + v.x * 7500, f.pos.y - 200, f.pos.z + w.z * 2400 + v.z * 7500), s.pos)); c.burner = true; }
        }
        if (i % 30 === 0) for (let q = 0; q < 2 && (m.weapons.kind === 'rdr') !== (m.weapons.has('rdr') && (d > 4500 || !m.weapons.has('ir'))); q++) swap(m);
        const flying = m.weapons.flying.filter(q => !q.spent && !q.wing && q.target === m.selected).length;
        // Drones are for the cannon.
        if (!slow && m.weapons.locked && !m.weapons.long && m.weapons.missiles && flying < 1 && i - fired > 90 && !m.launch(s)) fired = i;
        m.weapons.trigger = d < 1100 && m.weapons.onTarget(s, f);
      }
      if (run.wings.some(w => w.order === 'join' && !w.hurt && w.able(m.hunt)) && !run.wings.some(w => w.order === 'attack') && i % 300 === 0 && !meets && (m.danger.length || m.coming.some(b => len(sub(b.pos, s.pos)) < 40000))) run.order();
      const t = m.threat(s);
      if (t) { const k = m.missiles.filter(x => !x.spent && x.target === 0).sort((a, b) => len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)))[0], n = norm(sub(k.pos, s.pos)), side = norm(cross(n, v3(0, 1, 0))), e = dot(side, fwd) < 0 ? -1 : 1; want = norm(v3(side.x * e, t.heat ? 0 : -0.25, side.z * e)); c.burner = !t.heat; if (t.range < (t.heat ? 1500 : 2500) && i % 40 === 0) m.drop(s); }
    }
    const low = m.flyers[m.selected - m.first] ? 60 : 250;
    for (let t = 1; t < 9; t++) if (s.pos.y + s.vel.y * t < Math.max(0, groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t)) + low * (o.keys ? 1.5 : 1)) { want = norm(v3(fwd.x, 0.6, fwd.z)); break; }
    c.burner = c.burner && (len(s.vel) < 200 || s.fuel > 1200 && len(s.vel) < 330);
    const x = dot(want, right), y = dot(want, up), a = Math.acos(clamp(dot(want, fwd), -1, 1)), bank = a > 0.06 ? Math.atan2(x, y + 0.02) : Math.asin(clamp(-right.y, -1, 1)) * -0.5 + x * 3;
    c.roll = clamp(bank * 1.6, -1, 1);
    c.pitch = clamp(a * (Math.abs(bank) < 0.9 ? 2.2 : 0.2) * (y < 0 && a < 0.3 ? -0.5 : 1), -0.4, 0.8);
    if (o.keys) {
      // The same hand on the arrow keys as in hornetsPilot.ts, with the speed of the stick from input.ts.
      late.push([a > 0.03 ? bank : Math.asin(clamp(-right.y, -1, 1)) * -0.7 + x * 6, y]);
      const [r, h] = late.length > 15 ? late.shift()! : [0, 0], ramp = (now: number, key: number) => { const rate = (key === 0 || key * now < 0 ? 6 : 2.8) * STEP; return now + clamp(key - now, -rate, rate); };
      stick.roll = ramp(stick.roll, Math.abs(r) > 0.15 ? Math.sign(r) : 0); stick.pitch = ramp(stick.pitch, Math.abs(r) < 1.2 && h > 0.02 ? 1 : h < -0.04 && Math.abs(r) < 0.5 ? -1 : 0);
      Object.assign(c, stick);
    }
    step(s, m.damage.limit(o.keys ? aim.steer(s, c, m.weapons.trigger, m.weapons, m.aim, m.selected, STEP) : c));
    refit(m); run.step(s, STEP);
    o.each?.(m, s);
  }
  return { s, m, run, time: i / 60, landings };
}
const sum = (o: object) => Object.values(o).join('/');
/** gun/missile/wing/pair/post for bombers, unmanned ones and fighters. */
export const tell = (r: ReturnType<typeof hold>) => { const m = r.m; return `${m.phase} ${r.s.crashed ?? ''} t=${r.time.toFixed(0)} hits=${m.places.map(p => p.hits).join('+')} launched=${m.launches} turned=${m.turned} bears=${sum(m.felled)} flyers=${sum(m.stopped)} foes=${sum(m.shot)} f35=${m.cover.jets.map(j => j.lost ? 'x' : j.weapons).join('')}${m.cover.met ? '' : ' unmet'} two=${r.run.wings.map(w => `${w.kills}${w.down ? 'x' : w.hurt ? 'h' : ''}`).join('+') || '-'} landed=${r.landings} used=${m.weapons.used.missiles} struck=${m.struck} lured=${m.lured} fuel=${r.s.fuel.toFixed(0)}`; };
/** Flies this many seeds, from 1 on unless told otherwise, and counts the wins. */
export const wins = (kind: Fight, level: Level, seeds: number, o: How = {}, from = 1) => { const all = Array.from({ length: seeds }, (_, k) => hold(kind, k + from, level, o)); return { n: all.filter(r => r.m.phase === 'home').length, text: all.map(tell).join('\n') }; };
