import type { Look } from './wingman';
import { Airframe, type Part, type Plan, inside } from './airframe';
import { type Flight, axes } from './flight';
import type { Fix } from './intercept';
import { lookThrough } from './lens';
import { LEVELS, type Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, dot, fromHeadingPitch, len, norm, scale, v3 } from './math';
import { clearLine, sourceOf } from './radar';
import { hull, meet } from './solid';
import { region } from './terrain';
import { UnderFire, escape, said } from './underFire';
import { type Hit, type Scenery, force } from './weapons';

const DEG = Math.PI / 180;
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

export const BOATS = {
  /** About 43 knots. */
  speed: 22, height: 0.9, reach: 6, size: 7,
  /** Metres to the ship when the mission begins, for each group, and between boats of one group. */
  start: [12000, 15500], apart: 260,
  /** Seconds for one swing left and right, how fast they can turn, and how close you must be for them to swing hard. */
  weave: 9, turn: 0.7, wary: 3500,
  /** Your eyes find the white wake, the camera the boat itself. The pod sees further. */
  eyes: 4000, camera: { range: 6500, pod: 10000, cone: 25 * DEG },
  /** From here you can tell which one carries a missile. */
  tell: { eyes: 1500, range: 2500, pod: 4500 },
  /** Seconds between reports from the coast, and how fast a report goes stale in metres a second. */
  again: 25, stale: 7,
  /** The missile boat: how far it reaches, further when your afterburner is lit. */
  missile: { near: 600, far: 3000, lit: 4200, reload: 14, turn: 230, hurt: 27 },
  /** How close to the ship a boat goes off. */
  touch: 45,
};
/** What each level changes: boats in the two groups, how many of all carry a missile and how many missiles, how hard they weave, how far your radar finds them between the waves, and how exact the reports are. */
export const BOAT_LEVELS: Record<Level, { groups: [number, number]; armed: number; missiles: number; weave: number; radar: number; circle: number }> = {
  cadet: { groups: [3, 3], armed: 1, missiles: 1, weave: 0.3, radar: 11000, circle: 700 },
  pilot: { groups: [4, 3], armed: 1, missiles: 2, weave: 0.4, radar: 8000, circle: 1100 },
  veteran: { groups: [4, 4], armed: 2, missiles: 2, weave: 0.42, radar: 6500, circle: 1600 },
};
/** Open water off each coast. What sails there is invented. `from` is the first of 25 degrees each group comes from, seen from the ship. */
export const SEAS: Partial<Record<typeof region.id, { ship: [number, number]; heading: number; from: [number, number]; what: 'freighter' | 'ferry'; name: string }>> = {
  odesa: { ship: [35000, 15000], heading: 290, from: [95, 145], what: 'freighter', name: 'cargo ship' },
  gotland: { ship: [35500, 9500], heading: 300, from: [60, 120], what: 'ferry', name: 'supply ferry' },
};
const SHIP = { speed: 6 };

/** Seven metres long. The charge sits in the bow and the engine at the back; `guns` is the missile and its rail. */
export const BOAT: Plan = [
  { part: 'warhead', at: [0, 0, 1.9], r: 0.8 }, { part: 'electrics', at: [0, 0.6, -0.2], r: 0.6 }, { part: 'fuselage', at: [0, -0.2, 0.4], r: 0.9 }, { part: 'engine', at: [0, 0, -2.4], r: 0.8 },
];
const CARRIER: Plan = [...BOAT, { part: 'guns', at: [0, 1.2, -1.2], r: 0.7 }];
/** What one cannon round does to the part it meets, where 1 destroys it. */
const ROUND = 0.42;
const SEEN: Partial<Record<Part, [string, string]>> = {
  warhead: ['Hits on the bow', ''], electrics: ['Hits on its steering. It swings about', ''], fuselage: ['It is taking on water', ''], engine: ['Its engine is smoking. It is slower now', ''], guns: ['Its missile rail is damaged', 'Its missiles are out of action'],
};

export interface Boat {
  id: number; group: number; pos: Vec3; vel: Vec3; heading: number; /** What is hit and what still works. */ frame: Airframe;
  /** Missiles it still carries. */ missiles: number; /** You have recognised it as a missile boat. */ known: boolean;
  /** `sunk` is gone, `adrift` floats without an engine, `astray` runs in circles until its fuel is gone; only an empty one is still a danger. */
  gone: '' | 'sunk' | 'adrift' | 'astray' | 'arrived'; goneAt: number;
  /** When you, or Two, last knew exactly where it was, and how. */
  seen: number; by: '' | 'VISUAL' | 'RADAR' | 'IR' | 'CAMERA'; twoSaw: number;
  aim: number; aimTwo: number; reload: number; phase: number; swing: number;
}
interface Report { pos: Vec3; vel: Vec3; time: number }

/**
 * Fast boats without a crew, full of explosives, on their way to a ship you protect. They are small and low, so you find them by
 * their wake. The cannon is the natural weapon; one of them carries a heat-seeking missile. The situation is invented.
 */
export class Boats extends UnderFire {
  phase: 'defend' | 'home' | 'done' | 'failed' = 'defend';
  readonly boats: Boat[] = [];
  readonly rules: (typeof BOAT_LEVELS)[Level];
  readonly ship: { what: 'freighter' | 'ferry'; name: string; pos: Vec3; vel: Vec3; heading: number };
  /** Hits the ship has taken, and how many it can take. */
  arrived = 0;
  readonly allowed: number;
  shot = { gun: 0, missile: 0, wing: 0 };
  private reports: Report[] = [];
  private look = 0;

  constructor(seed: number, load: Loadout = loadout(2, false, 'ag'), level: Level = 'pilot', /** A closed layer of cloud hides them from above. */ private overcast = false) {
    super(seed, load, level, 'boat', { turn: BOATS.missile.turn, hurt: BOATS.missile.hurt, gun: 'gun fire' }, 'ag');
    this.rules = BOAT_LEVELS[level];
    this.allowed = LEVELS[level].hits;
    const sea = SEAS[region.id] ?? SEAS.odesa!, h = sea.heading * DEG;
    this.ship = { what: sea.what, name: sea.name, heading: h, pos: v3(sea.ship[0], 0, sea.ship[1]), vel: v3(Math.sin(h) * SHIP.speed, 0, -Math.cos(h) * SHIP.speed) };
    const n = this.rules.groups[0] + this.rules.groups[1], armed = new Set<number>();
    while (armed.size < this.rules.armed) armed.add(Math.floor(this.roll() * n));
    this.rules.groups.forEach((count, group) => {
      const a = (sea.from[group] + this.roll() * 25) * DEG, out = v3(Math.sin(a), 0, -Math.cos(a));
      for (let i = 0; i < count; i++) {
        const side = (i - (count - 1) / 2) * BOATS.apart, back = BOATS.start[group] + (i % 2) * 180, id = this.boats.length, carrier = armed.has(id);
        this.boats.push({
          id, group, pos: v3(this.ship.pos.x + out.x * back - out.z * side, BOATS.height, this.ship.pos.z + out.z * back + out.x * side), vel: scale(out, -BOATS.speed), heading: a + Math.PI,
          frame: new Airframe(carrier ? CARRIER : BOAT), missiles: carrier ? this.rules.missiles : 0, known: false, gone: '', goneAt: 0, seen: -Infinity, by: '', twoSaw: -Infinity,
          aim: 0, aimTwo: 0, reload: 0, phase: this.roll() * Math.PI * 2, swing: 0.15,
        });
      }
    });
    this.weapons.scenery.push(this.convoy);
    this.tell(0); this.tell(1);
  }

  /** They keep coming while the jet is still being loaded. */
  prepare(seconds: number) {
    for (let left = seconds; left > 0; left -= 0.5) this.sail(null, Math.min(left, 0.5));
    this.tell(0); this.tell(1);
  }
  private sail(s: Flight | null, dt: number) {
    const ship = this.ship;
    ship.pos.x += ship.vel.x * dt; ship.pos.z += ship.vel.z * dt;
    for (const b of this.boats) {
      if (b.gone === 'sunk' || b.gone === 'arrived') continue;
      b.phase += dt * Math.PI * 2 / BOATS.weave;
      let pace = [1, 0.6, 0][b.frame.state('engine')], want: number;
      if (b.gone === 'astray') { pace *= Math.max(0, 0.6 - (this.time - b.goneAt) / 60); want = b.heading + 1; }
      else {
        const d = sub(ship.pos, b.pos), near = flat(ship.pos, b.pos), time = near / BOATS.speed;
        // Swing hard when a jet comes close, and hold straight for the last stretch.
        const wary = !!s && !s.onGround && len(sub(s.pos, b.pos)) < BOATS.wary, goal = near < 350 ? 0 : wary ? this.rules.weave : 0.15;
        b.swing += clamp(goal - b.swing, -0.5 * dt, 0.5 * dt);
        want = Math.atan2(d.x + ship.vel.x * time, -(d.z + ship.vel.z * time)) + b.swing * Math.sin(b.phase) * (b.frame.state('electrics') ? 1.6 : 1);
      }
      const off = Math.atan2(Math.sin(want - b.heading), Math.cos(want - b.heading));
      b.heading += clamp(off * 2, -BOATS.turn, BOATS.turn) * dt;
      const v = BOATS.speed * pace, now = Math.hypot(b.vel.x, b.vel.z), speed = now + clamp(v - now, -5 * dt, 4 * dt);
      b.vel = v3(Math.sin(b.heading) * speed, 0, -Math.cos(b.heading) * speed);
      b.pos.x += b.vel.x * dt; b.pos.z += b.vel.z * dt;
    }
  }

  // ---- What is known ----
  private get up() { return this.boats.filter(b => !b.gone); }
  get left() { return this.up.length; }
  /** Seconds until it reaches the ship. */
  timeTo(b: Boat) { return Math.max(0, flat(b.pos, this.ship.pos) - BOATS.touch) / (BOATS.speed * [1, 0.6, 0.01][b.frame.state('engine')]); }
  /** You know exactly where it is at this moment. */
  found(i: number) { const b = this.boats[i]; return !!b && !b.gone && (b.by !== 'RADAR' && b.by !== 'IR' && !!b.by && this.time - b.seen < 0.5 || !!this.radar.tracks[i]); }
  /** The coast reports a group: roughly where, and which way. */
  private tell(k: number) {
    const all = this.up.filter(b => b.group === k), n = all.length;
    if (!n) return;
    const a = this.roll() * Math.PI * 2, off = this.rules.circle * 0.6 * Math.sqrt(this.roll()), d = sub(this.ship.pos, all[0].pos), l = Math.hypot(d.x, d.z) || 1;
    this.reports[k] = { time: this.time, vel: v3(d.x / l * BOATS.speed * 0.9, 0, d.z / l * BOATS.speed * 0.9), pos: v3(all.reduce((t, b) => t + b.pos.x, 0) / n + Math.sin(a) * off, 1, all.reduce((t, b) => t + b.pos.z, 0) / n + Math.cos(a) * off) };
  }
  /** Where a group must be, going by the last report. It always holds the whole group. */
  circle(k: number): { group: number; pos: Vec3; reach: number } | null {
    const r = this.reports[k], all = this.up.filter(b => b.group === k), t = r ? this.time - r.time : 0;
    if (!r || !all.length) return null;
    const pos = add(r.pos, scale(r.vel, t));
    return { group: k, pos, reach: Math.max(this.rules.circle + t * BOATS.stale, ...all.map(b => flat(b.pos, pos) + 100)) };
  }
  /** Circles for the map: only groups of which you see nothing right now. */
  get circles() { return [0, 1].flatMap(k => { const c = this.up.some(b => b.group === k && this.found(b.id)) ? null : this.circle(k); return c ? [c] : []; }); }
  /** Five times a second: what eyes, camera and Two find. */
  private sense(s: Flight) {
    const fwd = axes(s.att).fwd, pod = this.weapons.load.pod, cam = pod ? BOATS.camera.pod : BOATS.camera.range;
    for (const b of this.up) {
      const d = len(sub(b.pos, s.pos)), clear = !s.onGround && clearLine(s.pos, b.pos);
      b.by = '';
      if (clear && d < cam && dot(sub(b.pos, s.pos), fwd) / d > Math.cos(BOATS.camera.cone) && !lookThrough(s, b.pos, BOATS.size, this.overcast).blind) b.by = 'CAMERA';
      // Under a closed layer of cloud nobody above it sees anything.
      if (clear && d < BOATS.eyes && lookThrough(s, b.pos, 200, this.overcast).blind !== 'CLOUD') b.by = 'VISUAL';
      const held = this.radar.tracks[b.id];
      if (held) b.by ||= sourceOf(held);
      if (b.by) b.seen = this.time;
      if (b.missiles && !b.known && clear && (d < BOATS.tell.eyes || d < (pod ? BOATS.tell.pod : BOATS.tell.range) && dot(sub(b.pos, s.pos), fwd) / d > Math.cos(BOATS.camera.cone))) this.recognise(b, 'That boat carries a missile. Flares ready (H), afterburner off');
      const w = this.wing;
      if (w && !w.hurt && len(sub(w.pos, b.pos)) < 6000 && clearLine(w.pos, b.pos)) b.twoSaw = this.time;
    }
  }
  private recognise(b: Boat, news: string) { if (b.known) return; b.known = true; this.news = news; this.log.push('Missile boat recognised'); }

  /** Your rounds do not go through the ship you protect. */
  private readonly convoy: Scenery = { meet: (from, to) => {
    const { ship } = this, m = meet(sub(from, ship.pos), sub(to, ship.pos), hull(ship.what, ship.heading, 0));
    return m && { ...m, of: ship, metal: true, rough: true, hit: () => { this.news = `Cease fire! That is the ${ship.name}`; } };
  } };
  protected alive() { return this.boats.map(b => b.gone ? null : { pos: b.pos, vel: b.vel, reach: BOATS.reach, is: 'ship' as const }); }
  /** Two attacks only what one of you has found. */
  get hunt() {
    const h = super.hunt;
    return { ...h, targets: h.targets.map((t, i) => t && (this.time - this.boats[i].seen < 20 || this.time - this.boats[i].twoSaw < 20) ? t : null), none: 'I see no boats yet. Find one and I will take it' };
  }
  protected one(i: number) { return this.hunt.targets[i] ?? null; }
  protected menaces(s: Flight) { return this.missiles.some(m => !m.spent && m.target === 0) ? this.up.filter(b => b.known && len(sub(b.pos, s.pos)) < 9000).map(b => b.id) : []; }
  /** Boats that Two has seen from near. */
  private readonly plain = new Set<number>();
  inspect(): Look | null {
    const b = this.boats[this.selected], open = () => !b.known && !this.plain.has(b.id);
    if (!b || !this.one(b.id) || !open()) return null;
    return { spot: () => b.gone ? null : b, open, near: BOATS.tell.eyes, time: 1, ground: true, seen: () => {
      if (b.missiles) { this.recognise(b, 'Two has seen a missile on that boat. Flares ready (H), afterburner off'); return ''; }
      this.plain.add(b.id); return 'No missile on that boat';
    } };
  }
  /** The missile boat first, then whatever is closest to the ship. */
  protected worth(i: number) { const b = this.boats[i]; return (b.known ? 0.5 : 1) * clamp(this.timeTo(b) / 200, 0.3, 2); }
  /** Q goes through every boat you have found, and one entry for each group still hidden. */
  protected flying() {
    const hidden = new Set<number>(), seen = new Set(this.up.filter(b => this.found(b.id)).map(b => b.group));
    return this.boats.map(b => { if (b.gone) return false; if (this.found(b.id)) return true; if (seen.has(b.group) || hidden.has(b.group)) return false; hidden.add(b.group); return true; });
  }
  protected shown(i: number) { const b = this.boats[i]; return !b || b.gone ? null : this.found(i) ? b.pos : this.circle(b.group)?.pos ?? null; }
  protected best(s: Flight) {
    const chased = new Set(this.weapons.flying.filter(m => !m.spent).map(m => m.target)), fwd = axes(s.att).fwd, open = this.flying();
    const cost = (b: Boat) => {
      const seen = this.found(b.id), to = sub(seen ? b.pos : this.circle(b.group)?.pos ?? b.pos, s.pos);
      return len(to) * (1.7 - 0.7 * dot(norm(to), fwd)) + (seen ? 0 : 1e5 + b.group * 1e4) + (chased.has(b.id) ? 1e6 : 0);
    };
    return this.boats.filter(b => open[b.id]).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }
  fix(_s: Flight): Fix | null {
    const b = this.boats[this.selected];
    if (!b || b.gone) return null;
    const name = b.known ? 'MSL BOAT' : 'BOAT', t = this.radar.tracks[b.id];
    if (this.found(b.id) && b.by !== 'RADAR' && b.by !== 'IR' && b.by) return { source: b.by, name, pos: { ...b.pos }, vel: { ...b.vel } };
    if (t) return { source: sourceOf(t), name, pos: t.pos, vel: t.vel };
    const c = this.circle(b.group);
    return c && { source: 'SEARCH', name: 'BOATS', pos: c.pos, vel: v3() };
  }
  others(_s: Flight) { return this.boats.flatMap(b => b.id !== this.selected && this.found(b.id) ? [{ id: b.id, name: b.known ? 'MSL BOAT' : 'BOAT', pos: b.pos, vel: b.vel }] : []); }

  // ---- What happens ----
  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.upkeep(s, dt);
    this.sail(s, dt);
    for (const b of this.up) if (flat(b.pos, this.ship.pos) < BOATS.touch) this.arrive(b);
    if (this.failure) return;
    if (!s.onGround && s.pos.y < 28 && flat(s.pos, this.ship.pos) < 55) { this.stop(s, `You flew into the ${this.ship.name}`); return; }
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.2;
      this.sense(s);
      this.reports.forEach((r, k) => { if (this.time - r.time > BOATS.again) this.tell(k); });
    }
    const alive = this.alive();
    this.radar.primary = this.selected;
    this.radar.step(s, alive.map(t => t ? { pos: t.pos, vel: t.vel, range: this.rules.radar, heat: 0.35 } : null), dt);
    // The seekers can only be pointed at something you have found.
    for (const h of this.weapons.step(s, alive, this.found(this.selected) ? this.selected : -1, dt)) this.wound(h);
    this.defend(s, dt);
    this.incoming(s, dt);
    this.suffer(s, dt);
    if (s.crashed) return;
    this.choose(s);
    if (this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    if (this.phase === 'defend' && !this.left) this.phase = 'home';
  }
  /** Keep a sensible target chosen, without taking one away that you can see. */
  private choose(s: Flight) {
    const b = this.boats[this.selected];
    if (this.found(this.selected) || b && !b.gone && this.chasing) return;
    const mate = this.up.filter(q => q.group === b.group && this.found(q.id));
    if (mate.length || b.gone) this.select(this.best(s));
  }

  /** The last hit came from a rocket, for the debrief. */
  private rocketed = false;
  private wound(h: Hit) {
    const b = this.boats[h.target], f = b.frame;
    if (b.gone) return;
    const att = fromHeadingPitch(b.heading, 0), by = h.wing ? 'wing' as const : h.by, rocket = h.kind === 'ffar';
    this.rocketed = rocket;
    if (h.by === 'missile' && !rocket && (h.part ?? 1) >= 1) { this.lose(b, by, 'sunk', 'destroyed'); return; }
    const worse = h.by === 'gun' ? f.round(inside(att, h.off ?? v3()), h.way ? inside(att, h.way) : v3(0, 0, 1), ROUND) : f.plan.map(p => p.part).filter(p => f.harm(p, rocket ? force(h) : 0.5));
    if (f.state('warhead') === 2) this.lose(b, by, 'sunk', 'its charge went off');
    else if (f.state('fuselage') === 2) this.lose(b, by, 'sunk', 'it is sinking');
    else if (f.state('engine') === 2) this.lose(b, by, 'adrift', 'it is dead in the water');
    else if (f.state('electrics') === 2) this.lose(b, by, 'astray', 'nothing steers it any more');
    else {
      if (f.state('guns') === 2 && b.missiles) { b.missiles = 0; this.log.push('Missile boat disarmed'); }
      const seen = worse[0] && SEEN[worse[0]]?.[f.state(worse[0]) - 1];
      if (seen) this.news = seen;
    }
  }
  /** It will never reach the ship. */
  private lose(b: Boat, by: keyof Boats['shot'], gone: 'sunk' | 'adrift' | 'astray', how: string) {
    b.gone = gone;
    b.goneAt = this.time;
    this.shot[by]++;
    if (by === 'wing') this.wing!.kills++;
    if (gone === 'sunk') this.blast(b.pos, b.frame.state('fuselage') === 2 && b.frame.state('warhead') !== 2 ? 14 : 34);
    const name = b.known ? 'Missile boat' : 'Boat', n = this.left;
    this.log.push(`${name} stopped by ${{ wing: 'your wingman', gun: 'cannon', missile: this.rocketed ? 'rocket' : 'missile' }[by]}: ${how}`);
    this.news = `${name} stopped: ${how}. ${n ? `${n} left` : 'That was the last one'}`;
  }
  private arrive(b: Boat) {
    b.gone = 'arrived';
    b.goneAt = this.time;
    this.arrived++;
    this.blast(b.pos, 40);
    this.news = `A boat has hit the ${this.ship.name}`;
    this.log.push(this.news);
    this.ship.vel = scale(this.ship.vel, 0.5);
    if (this.arrived <= this.allowed) return;
    this.phase = 'failed';
    this.failure = `The ${this.ship.name} was hit ${this.arrived === 1 ? 'and is sinking' : `${this.arrived === 2 ? 'twice' : `${this.arrived} times`} and is sinking`}. The crew is safe in the lifeboats`;
  }

  /** The missile boat fires at the heat of your engine. No radar, so nothing warns you before the launch. */
  private defend(s: Flight, dt: number) {
    const k = BOATS.missile, need = this.skill.aiming / 2, busy = this.missiles.some(m => !m.spent && m.target >= 0), w = this.wing && !this.wing.down ? this.wing : null;
    for (const b of this.up) {
      if (!b.missiles) continue;
      b.reload -= dt;
      const ready = !busy && b.reload <= 0, slow = b.frame.state('guns') || b.frame.state('electrics') ? 0.5 : 1;
      const sees = (p: Flight) => { const d = len(sub(p.pos, b.pos)); return !p.onGround && d > k.near && d < (p.burning ? k.lit : k.far) && p.pos.y > 25 && clearLine(b.pos, p.pos); };
      b.aim = ready && sees(s) ? b.aim + dt * slow : 0;
      b.aimTwo = ready && !b.aim && w && sees(w.body) ? b.aimTwo + dt * slow : 0;
      const at = b.aim > need ? s : b.aimTwo > need ? w!.body : null;
      if (!at) continue;
      b.missiles--;
      b.reload = k.reload;
      b.aim = b.aimTwo = 0;
      this.launchAtYou(add(b.pos, v3(0, 2, 0)), scale(norm(add(norm(sub(at.pos, b.pos)), v3(0, 0.25, 0))), 80), at === s ? 0 : 1);
      // The smoke gives it away.
      this.recognise(b, at === s ? 'Missile! It came from one of the boats' : 'One of the boats fired at Two');
      return;
    }
  }

  /** Boats still afloat but harmless, and the smoke over what was hit. */
  get smoking() { return this.boats.filter(b => b.gone === 'sunk' ? this.time - b.goneAt < 25 : b.gone === 'adrift' || !b.gone && b.frame.faults.length > 0); }
  alert(s: Flight): string {
    if (this.crew) return this.crew;
    const m = this.threat(s);
    if (m) return `Missile, ${said(m)}, ${(m.range / 1000).toFixed(1)} km. ${escape(m, 'Turn hard, drop flares (H), afterburner off')}`;
    const t = Math.min(...this.up.map(b => this.timeTo(b)));
    if (this.phase === 'defend' && t < 100) return `A boat reaches the ${this.ship.name} in ${Math.ceil(t)} s`;
    return s.onGround ? '' : this.plight;
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return `${this.arrived ? 'The attack is over' : `The ${this.ship.name} is safe`}. Return home and land`;
    if (this.phase !== 'defend') return '';
    if (s.onGround) return `${this.left} drone boats are heading for the ${this.ship.name}. Take off and follow STEER to the circle`;
    return `Boats left: ${this.left}\n${this.found(this.selected) ? 'Boat in sight. Go in low and use the cannon (C) within 1.3 km' : 'Search the circle on the map. Look for white wakes'}`;
  }
}
