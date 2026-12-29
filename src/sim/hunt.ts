import { Armed } from './armed';
import { type Flight, axes, createFlight } from './flight';
import { type Fix, type Other, random } from './intercept';
import { LEVELS, type Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, len, v3 } from './math';
import { clearLine } from './radar';
import { groundHeight } from './terrain';

const G = 9.81;
const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

/** Open sea around Gotland. What happens there is invented. */
export const WATERS: [number, number][] = [[33000, 21000], [31000, -40000], [35000, 36000], [-24000, -14000], [-26000, 12000]];
export const HUNT = {
  stock: { buoy: 8, charge: 5 }, two: 2, area: 5000, gap: 0.6, listen: 2,
  /** Two navy helicopters: speed, seconds to fetch more, and how far ahead the marking cross lies. */
  helo: 85, fetch: 75, look: { near: 1000, far: 3000, perHeight: 14, steepest: 8.8 },
  quiet: 2.5, run: 6, scare: 1300, runFor: 45,
  /** Three buoys in one line cannot tell left from right: they must span this many square metres. */
  spread: 250000,
  photo: { range: 700, pod: 1300, high: 400, hold: 2 },
};
/** What a level changes: hearing range of a buoy, reach of a charge, hits needed and seconds until the submarine is gone. */
const SKILL: Record<Level, { hear: number; reach: number; hits: number; time: number }> = {
  cadet: { hear: 3500, reach: 190, hits: 1, time: 960 }, pilot: { hear: 3000, reach: 150, hits: 2, time: 840 }, veteran: { hear: 2600, reach: 115, hits: 2, time: 720 },
};
interface Job { what: Drop['what']; at: Vec3; two: boolean; by: number }
export interface Helo { id: number; pos: Vec3; vel: Vec3; heading: number }
export interface Drop { id: number; what: 'buoy' | 'charge'; pos: Vec3; vel: Vec3; two: boolean }
/** `heard` is the measured distance to the submarine, or null when the buoy hears nothing. */
export interface Buoy { id: number; pos: Vec3; heard: number | null; wait: number; two: boolean }

/** One step of something falling: buoys hang on a small parachute, charges drop almost freely. */
function fall(d: Pick<Drop, 'what' | 'pos' | 'vel'>, dt: number) {
  const slow = Math.exp(-(d.what === 'buoy' ? 0.35 : 0.04) * dt);
  d.vel = v3(d.vel.x * slow, d.what === 'buoy' ? Math.max(d.vel.y - G * dt, -35) : d.vel.y - G * dt, d.vel.z * slow);
  d.pos = v3(d.pos.x + d.vel.x * dt, d.pos.y + d.vel.y * dt, d.pos.z + d.vel.z * dt);
}

/**
 * Lead two navy helicopters to a submerged submarine: mark spots for their listening buoys and warning charges,
 * then photograph it when it comes up. The jet itself carries only a camera, as the real one would.
 * Each buoy only knows how far away the submarine is; three together give the place. Nobody shoots.
 */
export class SubHunt extends Armed {
  phase: 'search' | 'identify' | 'home' | 'done' | 'failed' = 'search';
  readonly sub: { pos: Vec3; vel: Vec3; heading: number; speed: number; /** 0 submerged, 1 on the surface. */ up: number };
  readonly buoys: Buoy[] = [];
  readonly drops: Drop[] = [];
  readonly helos: Helo[] = [];
  readonly jobs: Job[] = [];
  /** What the helicopters still have on board. */
  readonly stock = { ...HUNT.stock };
  /** Spots your wingman may still suggest. */
  tips = HUNT.two;
  used = 0;
  private fetch = { buoy: 0, charge: 0 };
  store: 'buoy' | 'charge' = 'buoy';
  /** Seconds until it slips away. */
  left: number;
  hits = 0;
  /** Seconds the camera has held it. */
  held = 0;
  foundAt = 0;
  /** Where to look: the first report, and later the last place it was found. */
  area: { pos: Vec3; reach: number };
  readonly need: number;
  readonly photoRange: number;
  private roll: () => number;
  private skill: (typeof SKILL)[Level];
  private id = 0;
  private wait = 0;
  private running = 0;
  private turnTo: number;
  private error = v3();
  private hinted = false;

  constructor(readonly seed: number, load: Loadout = loadout(0), level: Level = 'pilot', site?: number) {
    super(load, LEVELS[level], 'submarine');
    const r = this.roll = random(seed), any = Math.floor(r() * WATERS.length), [x, z] = WATERS[site ?? any], a = r() * Math.PI * 2, out = Math.sqrt(r()) * HUNT.area * 0.7;
    this.skill = SKILL[level];
    this.left = this.skill.time;
    this.need = this.skill.hits;
    this.photoRange = load.pod ? HUNT.photo.pod : HUNT.photo.range;
    this.area = { pos: v3(x, 0, z), reach: HUNT.area };
    this.turnTo = r() * Math.PI * 2;
    for (const id of [0, 1]) this.helos.push({ id, pos: v3(x + (id ? 900 : -900), 60 + id * 15, z), vel: v3(), heading: 0 });
    this.sub = { pos: v3(x + Math.sin(a) * out, 0, z - Math.cos(a) * out), vel: v3(), heading: this.turnTo, speed: HUNT.quiet, up: 0 };
  }

  prepare(seconds: number) {
    const parked = createFlight('runway');
    for (let t = 0; t < seconds; t += 0.1) this.swim(0.1);
    this.left -= seconds;
    this.fix(parked);
  }

  protected alive() { return []; }
  protected flying() { return []; }
  protected best() { return 0; }
  /** The jet itself carries nothing here, so there is nothing to reload. */
  protected get ready() { return true; }

  get hearing() { return this.buoys.filter(b => b.heard !== null); }
  /** Three buoys that hear it and do not lie in one line. */
  get located() {
    const b = this.hearing;
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) for (let k = j + 1; k < b.length; k++) {
      const [p, q, r] = [b[i].pos, b[j].pos, b[k].pos];
      if (Math.abs((q.x - p.x) * (r.z - p.z) - (r.x - p.x) * (q.z - p.z)) / 2 > HUNT.spread) return true;
    }
    return false;
  }

  /** The key for the next target switches between buoys and charges here. */
  next() {
    this.store = this.store === 'buoy' ? 'charge' : 'buoy';
    this.news = this.store === 'buoy' ? 'Marking spots for buoys' : 'Marking spots for warning charges';
  }
  /** Mark the water under the cross: the nearest free helicopter goes there. */
  launch(s: Flight): string {
    if (s.onGround) return 'You can only mark a spot in flight';
    if (this.phase !== 'search') return 'Nothing more to mark. The submarine is on the surface';
    if (this.wait > 0) return '';
    const m = this.mark(s);
    if (!m) return 'The cross is not on the water. Fly level, below 2,000 feet';
    if (groundHeight(m.x, m.z) > 0) return 'The cross is over land';
    if (!this.stock[this.store]) return this.store === 'buoy' ? 'The helicopters are fetching more buoys' : 'The helicopters are fetching more charges';
    this.wait = HUNT.gap;
    this.call(this.store, m);
    this.news = this.store === 'buoy' ? 'Marked. A helicopter brings a buoy' : 'Marked. A helicopter brings a charge';
    return '';
  }
  call(what: Drop['what'], at: Vec3, two = false) {
    this.stock[what]--;
    // The helicopters hear the submarine too, so a charge keeps the distance you marked while it moves on.
    this.jobs.push({ what, two, at: what === 'charge' ? v3(at.x - this.sub.pos.x, 0, at.z - this.sub.pos.z) : { ...at }, by: -1 });
  }
  /** Something leaves a helicopter, or is dropped in a test. */
  release(what: Drop['what'], pos: Vec3, vel: Vec3, two = false) { this.drops.push({ id: this.id++, what, pos: v3(pos.x, pos.y - 1.5, pos.z), vel: { ...vel }, two }); }
  /** The spot under the cross: straight ahead on the water, never so close that the nose hides it. Banking does not move it. */
  mark(s: Flight): Vec3 | null {
    if (s.onGround || this.phase !== 'search') return null;
    const { fwd } = axes(s.att), l = Math.hypot(fwd.x, fwd.z), k = HUNT.look, d = Math.max(clamp(s.pos.y * k.perHeight, k.near, k.far), s.pos.y * k.steepest);
    return l > 0.5 && d < 5500 ? v3(s.pos.x + fwd.x / l * d, 0, s.pos.z + fwd.z / l * d) : null;
  }
  private where(j: Job) { return j.what === 'charge' ? v3(this.sub.pos.x + j.at.x, 0, this.sub.pos.z + j.at.z) : j.at; }
  private fly(dt: number) {
    for (const what of ['buoy', 'charge'] as const) if (!this.stock[what]) {
      this.fetch[what] += dt;
      if (this.fetch[what] > HUNT.fetch) { this.fetch[what] = 0; this.stock[what] = HUNT.stock[what]; this.news = what === 'buoy' ? 'The helicopters have new buoys' : 'The helicopters have new charges'; }
    }
    for (const j of this.jobs) if (j.by < 0) {
      const free = this.helos.filter(h => !this.jobs.some(o => o.by === h.id)).sort((a, b) => flat(a.pos, this.where(j)) - flat(b.pos, this.where(j)))[0];
      if (free) j.by = free.id;
    }
    for (const h of this.helos) {
      const j = this.jobs.find(j => j.by === h.id), to = j ? this.where(j) : v3(this.area.pos.x + (h.id ? 900 : -900), 0, this.area.pos.z), d = flat(h.pos, to);
      const speed = j ? Math.min(HUNT.helo, 2 + d * 0.3) : d > 150 ? Math.min(HUNT.helo, d * 0.2) : 0, k = d || 1, want = v3((to.x - h.pos.x) / k * speed, 0, (to.z - h.pos.z) / k * speed);
      const turn = Math.min(1, dt * 0.9);
      h.vel = v3(h.vel.x + (want.x - h.vel.x) * turn, 0, h.vel.z + (want.z - h.vel.z) * turn);
      // Climb over land in the way.
      const floor = Math.max(0, groundHeight(h.pos.x, h.pos.z), groundHeight(h.pos.x + h.vel.x * 8, h.pos.z + h.vel.z * 8));
      h.pos = v3(h.pos.x + h.vel.x * dt, h.pos.y + clamp(floor + 60 + h.id * 15 - h.pos.y, -4 * dt, 9 * dt), h.pos.z + h.vel.z * dt);
      if (len(h.vel) > 4) h.heading = Math.atan2(h.vel.x, -h.vel.z);
      if (j && d < 12) { this.release(j.what, h.pos, h.vel, j.two); this.jobs.splice(this.jobs.indexOf(j), 1); }
    }
  }
  /** A useful place for your wingman's next buoy: near the others that hear it, but not beside one of them. */
  help(): Vec3 {
    const from = this.hearing.length ? this.sub.pos : this.area.pos, most = this.hearing.length ? 1900 : 3000;
    let spot = from, gap = -1;
    for (let i = 0; i < 12; i++) {
      const a = this.roll() * Math.PI * 2, r = most * (0.5 + this.roll() * 0.5), p = v3(from.x + Math.sin(a) * r, 0, from.z - Math.cos(a) * r);
      const near = Math.min(9999, ...this.buoys.map(b => flat(b.pos, p)));
      if (near > gap && groundHeight(p.x, p.z) <= 0) { gap = near; spot = p; }
    }
    return spot;
  }

  private surfaced(s: Flight) { return this.phase !== 'search' && flat(s.pos, this.sub.pos) < 12000 && clearLine(s.pos, v3(this.sub.pos.x, 5, this.sub.pos.z)); }
  fix(s: Flight): Fix | null {
    if (this.phase === 'home' || this.phase === 'done') return null;
    const p = this.sub.pos;
    if (this.phase !== 'search') return { source: this.surfaced(s) ? 'VISUAL' : 'GROUND', name: 'SUBMARINE', pos: v3(p.x, 3, p.z), vel: v3() };
    if (this.located) return { source: 'SONAR', name: 'SUBMARINE', pos: v3(p.x + this.error.x, 0, p.z + this.error.z), vel: v3() };
    const h = this.hearing;
    return { source: 'SEARCH', name: h.length ? 'NEAR HERE' : 'AREA', vel: v3(), pos: h.length ? v3(h.reduce((n, b) => n + b.pos.x, 0) / h.length, 0, h.reduce((n, b) => n + b.pos.z, 0) / h.length) : { ...this.area.pos } };
  }
  others(): Other[] { return []; }

  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.time += dt;
    this.wait -= dt;
    this.ageBlasts(dt);
    this.swim(dt);
    this.fly(dt);
    this.radar.step(s, [this.phase === 'search' ? null : { pos: v3(this.sub.pos.x, 5, this.sub.pos.z), vel: this.sub.vel, range: 25000, heat: 0.3 }], dt);
    for (const d of [...this.drops]) {
      fall(d, dt);
      const ground = groundHeight(d.pos.x, d.pos.z);
      if (d.pos.y > ground) continue;
      this.drops.splice(this.drops.indexOf(d), 1);
      if (ground > 0) { this.news = `The ${d.what} fell on land and is lost`; continue; }
      if (d.what === 'buoy') this.buoys.push({ id: d.id, pos: v3(d.pos.x, 0, d.pos.z), heard: null, wait: HUNT.listen, two: d.two });
      else this.burst(d.pos);
    }
    this.listen(dt);
    if (s.crashed) return;
    if (this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    if (this.phase === 'search') {
      this.left -= dt;
      if (this.left <= 0) { this.phase = 'failed'; this.failure = 'The submarine slipped away into deep water'; }
    } else if (this.phase === 'identify') {
      this.sub.up = Math.min(1, this.sub.up + dt / 10);
      const near = len(v3(s.pos.x - this.sub.pos.x, s.pos.y, s.pos.z - this.sub.pos.z)) < this.photoRange && s.pos.y < HUNT.photo.high && !s.onGround;
      this.held = this.sub.up < 1 || !near ? Math.max(0, this.held - dt) : this.held + dt;
      if (this.held >= HUNT.photo.hold) { this.phase = 'home'; this.news = 'Photographs taken. The coastguard takes over from here'; this.log.push('Photographed the submarine'); }
    }
  }

  private swim(dt: number) {
    const b = this.sub;
    if (this.phase !== 'search') { b.speed = Math.max(0, b.speed - dt); }
    else {
      this.running = Math.max(0, this.running - dt);
      b.speed += clamp((this.running ? HUNT.run : HUNT.quiet) - b.speed, -0.3 * dt, 0.5 * dt);
      // Keep off the shore, and roughly inside the waters it came for.
      const ahead = (h: number) => Math.max(...[800, 1800, 3000].map(d => groundHeight(b.pos.x + Math.sin(h) * d, b.pos.z - Math.cos(h) * d)));
      if (ahead(b.heading) > 0 && ahead(this.turnTo) > 0) this.turnTo += 0.9;
      else if (this.roll() < dt / 90) this.turnTo = this.roll() * Math.PI * 2;
    }
    const turn = Math.atan2(Math.sin(this.turnTo - b.heading), Math.cos(this.turnTo - b.heading));
    b.heading += clamp(turn, -0.05 * dt, 0.05 * dt);
    b.vel = v3(Math.sin(b.heading) * b.speed, 0, -Math.cos(b.heading) * b.speed);
    b.pos = v3(b.pos.x + b.vel.x * dt, 0, b.pos.z + b.vel.z * dt);
  }

  private listen(dt: number) {
    const was = this.located, loud = this.sub.speed > 4 ? 1.35 : 1;
    for (const b of this.buoys) {
      b.wait -= dt;
      if (b.wait > 0) continue;
      b.wait = HUNT.listen;
      const d = flat(b.pos, this.sub.pos), first = b.heard === null;
      b.heard = this.phase === 'search' && d < this.skill.hear * loud ? Math.max(30, d + (this.roll() - 0.5) * 90) : null;
      if (first && b.heard !== null && !this.located) this.news = `Buoy hears something, ${(b.heard / 1000).toFixed(1)} km away`;
    }
    if (this.phase !== 'search') return;
    const n = this.hearing.length;
    if (this.located) {
      if (!was) {
        this.error = v3((this.roll() - 0.5) * 60, 0, (this.roll() - 0.5) * 60);
        if (!this.foundAt) { this.foundAt = this.time; this.log.push('Found the submarine'); }
        this.store = 'charge';
        this.news = 'Found it. Put the cross on the marker and press X to call a charge';
      }
      this.area = { pos: { ...this.sub.pos }, reach: 2500 };
    } else if (was) { this.news = 'Contact lost. Mark a spot for another buoy near the last position'; this.store = 'buoy'; this.hinted = false; }
    else if (n >= 3 && !this.hinted) { this.hinted = true; this.news = 'These buoys lie almost in a line. Mark one off to the side'; }
  }

  private burst(pos: Vec3) {
    this.used++;
    this.blasts.push({ id: 5000 + this.id++, pos: v3(pos.x, 0, pos.z), age: 0, size: 24, water: true });
    const d = flat(pos, this.sub.pos);
    if (this.phase !== 'search') return;
    if (d < this.skill.reach) {
      this.hits++;
      if (this.hits >= this.need) {
        this.phase = 'identify';
        this.news = 'It is coming up. Fly past low and take photographs';
        this.log.push('Forced the submarine to the surface');
        return;
      }
      this.news = 'Very close. One more like that';
      this.log.push('Warning charge close to the submarine');
    } else this.news = `The charge went off ${Math.round(d / 10) * 10} m away`;
    // A near miss makes it run: faster, but louder too.
    if (d < HUNT.scare) { this.running = HUNT.runFor; this.turnTo = this.sub.heading + (this.roll() < 0.5 ? -1 : 1) * (0.8 + this.roll()); }
  }

  alert(_s: Flight): string {
    if (this.phase === 'search' && this.left < 120) return `The submarine reaches deep water in ${Math.ceil(this.left)} s`;
    const n = this.jobs.length;
    return n && this.phase === 'search' ? `Helicopters: ${n} ${n === 1 ? 'spot' : 'spots'} to go to` : '';
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'Return home and land';
    if (this.phase === 'identify') return this.sub.up < 1 ? 'The submarine is surfacing. Turn back towards it' : `Fly past within ${this.photoRange} m and below 1,300 feet to photograph it`;
    if (this.phase !== 'search') return '';
    const t = `${Math.floor(this.left / 60)}:${String(Math.floor(this.left % 60)).padStart(2, '0')}`;
    if (s.onGround) return `A submarine slips away in ${t}. Take off and follow STEER to the search area`;
    if (this.located) return `Submarine found. Mark it with the cross (X) for warning charges (${this.hits} of ${this.need} close). ${t} left`;
    const n = this.hearing.length;
    return `${n ? `${n} of 3 buoys hear it. It is where the circles on the map cross` : 'Mark spots for buoys (X) in the search area, 2 to 3 km apart'}. ${t} left`;
  }
}
