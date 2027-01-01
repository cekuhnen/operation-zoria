import { Picture, type Planes, eyesOn } from './memory';
import { type Burden, burden, heft } from './burden';
import { type Flight, axes, createFlight } from './flight';
import { loadout } from './loadout';
import { type Vec3, clamp, len, v3 } from './math';
import { type Bomber, bomberVelocity, createBomber, fromBomber, hitsBomber, stepBomber } from './bomber';
import { Escorts, hitsFighter } from './fighter';
import type { Side } from './identity';
import type { Look, Wingman } from './wingman';
import { LEVELS, type Level } from './levels';
import { Radar, clearLine } from './radar';
import { REGIONS, type Region } from './terrain';

export type Phase = 'find' | 'identify' | 'signal' | 'turning' | 'escort' | 'home' | 'done' | 'failed';
/** Something else you can see or have on radar. With an `id` the pilot can choose it as the target. */
/** One of several vehicles that drive together. `faces`: radians clockwise from north, also while it stands. */
export interface Member { pos: Vec3; vel: Vec3; faces: number }
export interface Other { pos: Vec3; vel: Vec3; id?: number; name?: string; /** The aircraft that one of your own flies, where its name does not say it. */ type?: string; /** Where aircraft have to be identified. */ side?: Side; /** One of your own that needs help now. */ trouble?: boolean; /** One mark stands for all of these. */ group?: Member[]; /** Its name belongs beside its mark on the radar page, because different kinds fly together. */ tag?: true }
export interface Fix { source: 'GROUND' | 'RADAR' | 'IR' | 'VISUAL' | 'CAMERA' | 'SONAR' | 'SEARCH' | 'FLY TO'; name: string; pos: Vec3; vel: Vec3; side?: Side; /** Its size for the gunsight, if it is much bigger than a fighter. */ reach?: number; /** From memory: seconds since you last heard or saw it, and whether you hear it now without knowing the exact place. */ mark?: { age: number; live: boolean }; /** You found it yourself, so without sight of it its place is known and not reported. */ found?: true; /** Whose radar picture it comes from, over a data link: exact, but not from your own sensors. */ link?: string }

export const RULES = {
  start: 100000, border: 20000, inbound: 150, outbound: 165,
  identifyRange: 500, podRange: 900, visualRange: 1500, escortRange: 3000, escortTime: 45, rocks: 3,
};

export const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/**
 * Air policing in one of the northern regions: find an unknown aircraft, identify it, signal it to turn
 * away, escort it and land. Optionally two fighters protect it. The crisis is invented and nobody fires a shot.
 */
export class Intercept {
  phase: Phase = 'find';
  readonly bomber: Bomber;
  readonly escorts: Escorts | null;
  readonly radar = new Radar();
  /** Your wingman, if one flies with you. Unarmed, like you. */
  wing: Wingman | null = null;
  /** Everything is done, but the end waits until your wingman is down too. */
  lingers = false;
  time = 0;
  closest = Infinity;
  identifiedAt = 0;
  held = 0;
  escorted = 0;
  rocks = 0;
  failure = '';
  signalled = false;
  readonly visitors: NonNullable<Region['visitors']>;
  /** Plain sentences for the debrief. */
  readonly log: string[] = [];
  /** The sensor pod's camera can read the aircraft type from further away. */
  readonly identifyRange: number;
  readonly identifyTime: number;
  private lastSide = 0;
  private sinceRock = 0;
  private wait: number;
  private readonly picture: Picture;

  private readonly load: Burden;
  constructor(readonly seed: number, readonly withFighters = false, pod = false, level: Level = 'pilot', place: Region['id'] = 'lofoten') {
    this.visitors = REGIONS[place].visitors ?? REGIONS.lofoten.visitors!;
    this.identifyTime = LEVELS[level].identify;
    this.picture = new Picture(LEVELS[level]);
    this.load = burden(loadout(0, pod));
    this.identifyRange = pod ? RULES.podRange : RULES.identifyRange;
    const r = random(seed), bearing = (this.visitors.from + r() * 35) * Math.PI / 180;
    const pos = v3(Math.sin(bearing) * RULES.start, 4000 + Math.round(r() * 8) * 250, -Math.cos(bearing) * RULES.start);
    this.bomber = createBomber(pos, (bearing + Math.PI) % (Math.PI * 2), RULES.inbound);
    this.wait = 4 + r() * 5;
    this.escorts = withFighters ? new Escorts({ pos: this.bomber.pos, vel: bomberVelocity(this.bomber) }, LEVELS[level].gap, LEVELS[level].press) : null;
  }

  /** Let the other side fly on while the jet is still being loaded. */
  prepare(seconds: number) {
    const parked = createFlight('runway');
    for (let t = 0; t < seconds; t += 1 / 60) {
      stepBomber(this.bomber, parked.pos, 1 / 60);
      this.escorts?.step(parked, { pos: this.bomber.pos, vel: bomberVelocity(this.bomber) }, false, 1 / 60);
    }
    if (this.escorts) this.escorts.closest = Infinity;
    this.picture.tell(this.planes, this.time, true);
  }

  get known() { return this.identifiedAt > 0; }
  private get name() { return this.known ? 'TU-95' : 'UNKNOWN'; }

  private get planes(): Planes { return [[0, { pos: this.bomber.pos, vel: bomberVelocity(this.bomber), size: 'bomber' }], ...(this.escorts?.pair ?? []).map((f, i) => [i + 1, { pos: f.pos, vel: f.vel, size: 'fighter' }] as const)]; }

  /** The best information the pilot has: own eyes, then own radar, then memory or the ground report, whichever is newer. */
  fix(s: Flight): Fix {
    const { side: _, ...f } = this.picture.fix(s, 0, this.planes[0][1]!, this.radar.track, { name: this.name, side: 'unknown' }, this.time);
    return f;
  }
  /** Fighters the pilot can see or has on radar. */
  others(s: Flight): Other[] {
    return (this.escorts?.pair ?? []).flatMap((f, i) => {
      const t = this.radar.tracks[i + 1], sees = eyesOn(s, f.pos, 'fighter'), near = len(v3(f.pos.x - s.pos.x, f.pos.y - s.pos.y, f.pos.z - s.pos.z)) < RULES.visualRange, at = sees ? f : t;
      return at ? [{ pos: at.pos, vel: at.vel, name: sees && near ? 'SU-35' : 'FIGHTER' }] : [];
    });
  }
  /** Where those are that you do not see now, by the last report or from memory. */
  get traces() { return this.planes.flatMap(([i, p]) => { const { side: _, ...t } = this.picture.trace(i, p!.size, { name: i ? 'FIGHTER' : this.name, side: 'unknown' }, this.time, !i) ?? { side: null }; return 'id' in t ? [t] : []; }); }

  /** Off the bomber's left wing, where its crew can see a signal. */
  inPosition(p: Vec3) {
    const r = fromBomber(this.bomber, p);
    return r.ahead > -60 && r.ahead < 300 && r.right < -35 && r.right > -350 && Math.abs(r.above) < 130;
  }

  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.time += dt;
    s.load = heft(this.load, 'gripen', s.fuel);
    const b = this.bomber;
    stepBomber(b, s.pos, dt);
    const mover = { pos: b.pos, vel: bomberVelocity(b) };
    const leaving = b.wantSpeed === RULES.outbound;
    this.escorts?.step(s, mover, leaving, dt);
    this.radar.step(s, [{ ...mover, heat: 1.6 }, ...(this.escorts?.pair ?? [])], dt);
    this.picture.step(s, this.planes, this.radar.tracks, this.time, dt);
    if (this.escorts?.pair.some(f => hitsFighter(f, s.pos))) { s.crashed = 'You collided with a fighter'; s.vel = v3(); return; }
    const range = len(v3(b.pos.x - s.pos.x, b.pos.y - s.pos.y, b.pos.z - s.pos.z));
    this.closest = Math.min(this.closest, range);
    if (hitsBomber(b, s.pos)) { s.crashed = 'You collided with the bomber'; s.vel = v3(); return; }

    const seen = range < this.identifyRange && clearLine(s.pos, b.pos);
    if (this.phase === 'find' && (this.radar.track || seen)) { this.phase = 'identify'; this.log.push(this.radar.track?.ir ? 'Found the aircraft by its heat, radar silent' : 'Found the aircraft on radar'); }
    if (this.phase === 'identify') {
      this.held = clamp(this.held + (seen ? dt : -dt), 0, this.identifyTime);
      if (this.held >= this.identifyTime) { this.identifiedAt = this.time; this.phase = 'signal'; this.log.push(this.escorts ? 'Identified a Tu-95 with two Su-35s' : 'Identified a Tu-95'); }
    } else if (this.phase === 'signal') this.watchWings(s, dt);
    else if (this.phase === 'turning') {
      this.wait -= dt;
      const out = (Math.atan2(b.pos.x, -b.pos.z) + Math.PI * 2) % (Math.PI * 2);
      if (this.wait <= 0 && b.wantSpeed !== RULES.outbound) { b.wantHeading = out; b.wantSpeed = RULES.outbound; }
      if (b.wantSpeed === RULES.outbound && Math.cos(b.heading - b.wantHeading) > 0.96) { this.phase = 'escort'; this.log.push('The bomber turned away'); }
    } else if (this.phase === 'escort') {
      if (range < RULES.escortRange) this.escorted += dt;
      if (this.escorted >= RULES.escortTime) { this.phase = 'home'; this.log.push('Escort complete'); }
    } else if (this.phase === 'home' && s.flown && s.onGround && len(s.vel) === 0 && !this.lingers) this.phase = 'done';

    const early = this.phase === 'find' || this.phase === 'identify' || this.phase === 'signal';
    if (early && Math.hypot(b.pos.x, b.pos.z) < RULES.border) {
      this.phase = 'failed';
      this.failure = `The bomber ${this.visitors.breach}`;
    }
  }

  /** Rocking the wings is the recognised signal for "you have been intercepted, follow me". */
  private watchWings(s: Flight, dt: number) {
    this.sinceRock += dt;
    if (this.sinceRock > 5 || !this.inPosition(s.pos)) { this.rocks = 0; this.lastSide = 0; }
    const lean = -axes(s.att).right.y, side = lean > 0.2 ? 1 : lean < -0.2 ? -1 : 0;
    if (!side || side === this.lastSide || !this.inPosition(s.pos)) return;
    this.lastSide = side;
    this.sinceRock = 0;
    if (++this.rocks >= RULES.rocks) { this.phase = 'turning'; this.signalled = true; this.log.push('Signalled with the wings'); }
  }

  /** Two can recognise the aircraft for you. The signal is still yours to give. */
  inspect(): Look | null {
    const open = () => this.phase === 'find' || this.phase === 'identify', b = this.bomber;
    return open() ? { spot: () => ({ pos: b.pos, vel: bomberVelocity(b) }), open, near: RULES.identifyRange, time: this.identifyTime, seen: () => {
      this.identifiedAt = this.time; this.phase = 'signal';
      this.log.push(`Two identified a Tu-95${this.escorts ? ' with two Su-35s' : ''}`);
      return `It is a Tu-95${this.escorts ? ', with two Su-35s' : ''}`;
    } } : null;
  }

  alert(s: Flight) { return this.escorts?.alert(s) ?? ''; }

  objective(s: Flight): string {
    switch (this.phase) {
      case 'find': return s.onGround ? 'Unknown aircraft approaching. Take off and steer to the ground report' : 'Follow STEER and find the aircraft on radar';
      case 'identify': return this.held > 0 ? `Identifying: ${Math.ceil(this.identifyTime - this.held)}` : `Contact. Fly within ${this.identifyRange} m to identify it`;
      case 'signal': return this.inPosition(s.pos) ? `Rock your wings left and right (${this.rocks} of ${RULES.rocks})` : `It is a Tu-95${this.escorts ? ' with two Su-35 escorts' : ''}. Move up off its LEFT wing, level with the cockpit`;
      case 'turning': return 'Signal seen. Stay with it as it turns away';
      case 'escort': return `Escort it out: stay within 3 km (${Math.ceil(RULES.escortTime - this.escorted)} s)`;
      case 'home': return 'Well done. Return home and land';
      default: return '';
    }
  }
}
