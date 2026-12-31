import { type Flight, axes, headingOf } from './flight';
import { LEVELS, type Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, dot, len, norm, v3 } from './math';
import { wrap180 } from './nav';
import { STATION, groundHeight, region } from './terrain';
import type { Hit } from './weapons';
import { ENDS, type Fate, Unit } from './unmanned';
import { fighterAttitude } from './fighter';
import { random } from './intercept';
import type { Fix } from './intercept';
import { Armed } from './armed';
import { Memory, eyesOn } from './memory';
import { sourceOf } from './radar';

const DEG = 180 / Math.PI;
export const RAID = { speed: 50, height: 160, radar: 40000, groups: [
  { from: 60, spread: 35, start: 27000, count: 3 }, { from: 150, spread: 35, start: 37000, count: 3 },
],
  /** The surprise: two more drones for the weapons store beside the runway, over seven minutes away. */
  late: { from: 285, spread: 50, start: 22000, count: 2 },
};
/** Where the hangars of the airfield stand. */
export const STORE = { x: 390, z: 500 };

export interface Drone { id: number; pos: Vec3; vel: Vec3; bank: number; /** What is hit and what still works. */ body: Unit; /** Small, so radar sees it late. */ faint: number; climb: number; look: number; gone: '' | 'shot' | 'arrived' | 'later'; /** Part of the surprise: flies at the weapons store instead of the power station. */ late?: boolean }
const goalOf = (d: Drone) => d.late ? STORE : STATION;
const toGoal = (d: Drone) => Math.hypot(d.pos.x - goalOf(d).x, d.pos.z - goalOf(d).z);

/** One-way attack drone: slow, steady, following the ground towards its goal. */
export function stepDrone(d: Drone, dt: number) {
  const dx = goalOf(d).x - d.pos.x, dz = goalOf(d).z - d.pos.z, left = Math.hypot(dx, dz), heading = headingOf(d.vel);
  const turn = wrap180((Math.atan2(dx, -dz) - heading) * DEG) / DEG;
  const rate = clamp(turn, -0.12, 0.12), h = heading + rate * dt;
  // Looking at the ground ahead is slow work, so do it four times a second.
  const speed = RAID.speed * d.body.pace;
  d.look -= dt;
  if (d.look <= 0) { d.look = 0.25; d.climb = plannedClimb(d, h, left); }
  const vy = d.vel.y + clamp(d.climb - d.vel.y, -6 * dt, 6 * dt);
  d.vel = v3(Math.sin(h) * speed, vy, -Math.cos(h) * speed);
  d.bank += clamp(rate * 3 - d.bank, -dt, dt);
  d.pos = v3(d.pos.x + d.vel.x * dt, d.pos.y + d.vel.y * dt, d.pos.z + d.vel.z * dt);
}

function plannedClimb(d: Drone, h: number, left: number) {
  if (left < 1200) return clamp((groundHeight(goalOf(d).x, goalOf(d).z) + 20 - d.pos.y) / Math.max(left / RAID.speed, 1), -30, 8);
  // Start climbing early enough for the highest ground on the way.
  let climb = clamp((groundHeight(d.pos.x, d.pos.z) + RAID.height - d.pos.y) * 0.1, -5, 9);
  for (let a = 200; a <= Math.min(5000, left); a += 200) {
    const need = (groundHeight(d.pos.x + Math.sin(h) * a, d.pos.z - Math.cos(h) * a) + RAID.height * 0.6 - d.pos.y) / (a / RAID.speed);
    climb = Math.max(climb, Math.min(need, 14));
  }
  return climb;
}

/** Defend an invented power station against two groups of attack drones. Nothing shoots back. */
export class Raid extends Armed {
  phase: 'defend' | 'home' | 'done' | 'failed' = 'defend';
  readonly drones: Drone[] = [];
  /** The first drone of each group, for the briefing map. */
  readonly leaders: Drone[] = [];
  shot = { gun: 0, missile: 0, wing: 0 };
  arrived = 0;
  /** Hits the power station can take. */
  readonly allowed: number;
  private roll: () => number;
  private report: { pos: Vec3; vel: Vec3 }[] = [];
  private reportAge = Infinity;
  private readonly memory = new Memory();

  constructor(readonly seed: number, load: Loadout = loadout(4), level: Level = 'pilot', counts?: [number, number], surprise = false) {
    super(load, LEVELS[level], 'drone');
    this.allowed = LEVELS[level].hits;
    this.roll = random(seed + 500);
    const r = (n: number) => { const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
    RAID.groups.forEach((g, k) => {
      const bearing = ((region.drones?.[k] ?? g.from) + r(k) * g.spread) / DEG, s = Math.sin(bearing), c = Math.cos(bearing);
      for (let i = 0; i < (counts?.[k] ?? g.count); i++) {
        const out = g.start + i * 600, side = (i - 1) * 350 + (r(9 + k * 5 + i) - 0.5) * 160;
        const x = STATION.x + s * out + c * side, z = STATION.z - c * out + s * side;
        this.drones.push({ id: this.drones.length, pos: v3(x, groundHeight(x, z) + RAID.height, z), vel: v3(-s * RAID.speed, 0, c * RAID.speed), bank: 0, body: new Unit('drone'), faint: 0.4, climb: 0, look: 0, gone: '' });
        if (!i) this.leaders.push(this.drones.at(-1)!);
      }
    });
    if (surprise) {
      const g = RAID.late, bearing = (g.from + r(31) * g.spread) / DEG, s = Math.sin(bearing), c = Math.cos(bearing);
      this.twist = 'waiting';
      for (let i = 0; i < g.count; i++) {
        const x = STORE.x + s * (g.start + i * 600) + c * i * 300, z = STORE.z - c * (g.start + i * 600) + s * i * 300;
        this.drones.push({ id: this.drones.length, pos: v3(x, groundHeight(x, z) + RAID.height, z), vel: v3(-s * RAID.speed, 0, c * RAID.speed), bank: 0, body: new Unit('drone'), faint: 0.4, climb: 0, look: 0, gone: 'later', late: true });
      }
    }
    this.refresh(0);
  }

  /** Let the drones fly on while the jet is still being loaded. */
  prepare(seconds: number) {
    for (let t = 0; t < seconds; t += 1 / 60) for (const d of this.drones) if (!d.gone) stepDrone(d, 1 / 60);
    this.refresh(Infinity);
  }

  get left() { return this.drones.filter(d => !d.gone).length; }
  /** The raid itself, without the surprise. */
  get main() { return this.drones.filter(d => !d.late); }
  get late() { return this.drones.filter(d => d.late && !d.gone).length; }
  /** Two is best sent at the late ones, while you finish the raid. */
  protected worth(i: number) { const d = this.drones[i]; return (d.late ? 0.1 : 1) * (d.body.astray ? 4 : 1); }
  /** Half the raid is over: two more turn up, on their way to your weapons store. */
  private surprise() {
    if (this.twist === 'waiting' && this.main.filter(d => !d.gone).length <= this.main.length / 2) {
      this.twist = 'open';
      for (const d of this.drones) if (d.gone === 'later') d.gone = '';
      this.reportAge = Infinity;
      this.refresh(0);
      this.log.push('Two more drones found, heading for your weapons store');
    }
    if (this.twist === 'open' && !this.late) this.twist = 'won';
  }

  private refresh(dt: number) {
    this.reportAge += dt;
    if (this.reportAge < 10) return;
    this.reportAge = 0;
    this.report = this.drones.map(d => ({ pos: { ...d.pos }, vel: { ...d.vel } }));
  }

  protected alive() { return this.drones.map(d => d.gone ? null : d); }
  protected flying() { return this.drones.map(d => !d.gone); }

  /** The drone that is easiest to reach: near, and roughly ahead. Skip ones a missile is already chasing. */
  protected best(s: Flight) {
    const chased = new Set(this.weapons.flying.filter(m => !m.spent).map(m => m.target)), fwd = axes(s.att).fwd;
    let top = -1, score = Infinity;
    for (const pass of [0, 1]) {
      for (const d of this.drones) {
        if (d.gone || (pass === 0 && chased.has(d.id))) continue;
        const to = v3(d.pos.x - s.pos.x, d.pos.y - s.pos.y, d.pos.z - s.pos.z), cost = len(to) * (1.6 - 0.6 * dot(norm(to), fwd));
        if (cost < score) { score = cost; top = d.id; }
      }
      if (top >= 0) break;
    }
    return top;
  }

  fix(s: Flight): Fix | null {
    const d = this.drones[this.selected];
    if (!d || d.gone) return null;
    if (eyesOn(s, d.pos)) return { source: 'VISUAL', name: 'DRONE', pos: { ...d.pos }, vel: { ...d.vel } };
    const t = this.radar.tracks[d.id];
    return t ? { source: sourceOf(t), name: 'DRONE', pos: t.pos, vel: t.vel } : { source: 'GROUND', name: 'DRONE', ...this.report[d.id] };
  }
  others(s: Flight) {
    return this.drones.flatMap(d => {
      if (d.gone || d.id === this.selected) return [];
      const near = eyesOn(s, d.pos), t = this.radar.tracks[d.id];
      return near ? [{ id: d.id, name: 'DRONE', pos: d.pos, vel: d.vel }] : t ? [{ ...t, id: d.id, name: 'DRONE' }] : [];
    });
  }

  /** Drones that you have lost from sight. The chosen one is reported from the ground instead. */
  get traces() { return this.drones.flatMap(d => d.gone || d.id === this.selected || this.memory.age(d.id, this.time) === 0 ? [] : this.memory.trace(d.id, 'DRONE', this.time, false) ?? []); }

  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.time += dt;
    this.ageBlasts(dt);
    for (const d of this.drones) {
      if (d.gone) continue;
      stepDrone(d, dt);
      this.stream(`drone${d.id}`, d.body, d.pos, fighterAttitude(d), dt);
      const end = d.body.step(dt);
      if (end) this.down(d, end);
      else if (d.body.astray && toGoal(d) < 800) this.down(d, 'guidance');
      else if (toGoal(d) < 60) this.arrive(d);
      else if (Math.abs(d.pos.x - s.pos.x) + Math.abs(d.pos.y - s.pos.y) + Math.abs(d.pos.z - s.pos.z) < 7) { this.stop(s, 'You flew into a drone'); return; }
    }
    if (Math.hypot(s.pos.x - STATION.x, s.pos.z - STATION.z) < 170 && s.pos.y < groundHeight(STATION.x, STATION.z) + 105) { this.stop(s, 'You hit the power station'); return; }
    this.refresh(dt);
    const alive = this.alive();
    this.radar.primary = this.selected;
    this.radar.step(s, alive.map(d => d && { pos: d.pos, vel: d.vel, range: RAID.radar, heat: 0.3 }), dt);
    for (const d of this.drones) this.memory.note(d.id, d.gone ? 'gone' : eyesOn(s, d.pos) ? d.pos : this.radar.tracks[d.id]?.pos ?? null, this.time);
    for (const h of this.weapons.step(s, alive, this.selected, dt)) this.damage(h);
    this.surprise();
    if (this.drones[this.selected]?.gone && this.left) this.select(this.best(s));
    // Landing back at base refills everything.
    if (this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    if (this.phase === 'defend' && !this.left) this.phase = 'home';
  }

  private damage(h: Hit) {
    const d = this.drones[h.target];
    if (d.gone) return;
    const { fate, seen } = d.body.strike(h, fighterAttitude(d), this.roll());
    if (fate) this.down(d, fate); else if (seen) this.news = seen;
  }
  /** It cannot reach anything any more, and falls. */
  private down(d: Drone, how: Exclude<Fate, ''>) {
    const by = d.body.credit;
    d.gone = 'shot';
    this.shot[by]++;
    if (by === 'wing') this.wing!.kills++;
    this.wreck(`drone${d.id}`, 'drone', d.body, d, how, 14);
    this.log.push(`Drone shot down by ${by === 'wing' ? 'your wingman' : by === 'gun' ? 'cannon' : 'missile'}: ${ENDS[how]}`);
    const homes = this.comesDown(`drone${d.id}`, d.pos, by !== 'wing');
    this.news = this.left ? `Drone down: ${ENDS[how]}${homes}. ${this.left} left` : `Last drone down: ${ENDS[how]}${homes}`;
  }
  private arrive(d: Drone) {
    d.gone = 'arrived';
    if (d.late) {
      this.twist = 'missed';
      this.blast(d.pos, 34);
      this.news = 'A drone has hit your weapons store';
      this.log.push(this.news);
      return;
    }
    this.arrived++;
    this.blast(d.pos, 34);
    this.news = 'A drone has hit the power station';
    this.log.push(this.news);
    if (this.arrived > this.allowed) { this.phase = 'failed'; this.failure = `${this.arrived === 1 ? 'A drone' : `${this.arrived} drones`} reached the power station`; }
  }

  alert(s: Flight) {
    if (this.crew) return this.crew;
    return [this.homesBelow(s, this.alive()[this.selected]), this.nearing()].filter(Boolean).join('\n');
  }
  private nearing() {
    const d = this.drones.filter(d => !d.gone && !d.body.astray).sort((a, b) => toGoal(a) - toGoal(b))[0], eta = d ? toGoal(d) / (RAID.speed * d.body.pace) : Infinity;
    return eta < 120 ? `A drone reaches ${d.late ? 'your weapons store' : 'the power station'} in ${Math.ceil(eta)} s` : '';
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return `${this.arrived ? 'The raid is over' : 'All drones stopped'}. Return home and land`;
    if (this.phase !== 'defend') return '';
    if (s.onGround) return `${this.left} attack drones are heading for the power station. Take off and follow STEER`;
    const left = this.left - this.late, more = this.late ? `${this.late} heading for your weapons store` : '';
    return left ? `Drones left: ${left}. Stop them before the power station${more ? `\nAlso: ${more}` : ''}` : `Drones left: ${more}`;
  }
}
