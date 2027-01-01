import type { Airframe } from './airframe';
import { Duel, type Fighter } from './duel';
import type { Flight } from './flight';
import type { Level } from './levels';
import type { Loadout } from './loadout';
import { type Vec3, v3 } from './math';
import type { UnderFire } from './underFire';
import { type Hit, type Own } from './weapons';

/** How far from their field they go after you, in metres. */
const LEASH = 34000;
/** A heat seeker, in a mission where the other missiles follow a radar. */
const HEAT: Own = { turn: 230, hurt: 42, heat: true };

/**
 * Fighters that take off in the middle of another mission. They think, fly and break as in a duel, and share everything else with
 * the mission that sent them: your weapons, your radar, your damage, and what flies and burns in the sky.
 */
export class Scramble extends Duel {
  constructor(private host: UnderFire, /** Their number among its targets: the first one. */ private base: number, field: Vec3, seed: number, load: Loadout, level: Level, private fire: (pos: Vec3, vel: Vec3, target: number, own: Own) => void) {
    super(seed ^ 0x2c1b, load, level);
    const { radar, weapons, damage, bullets, missiles, flares, marks, blasts, smoke, wrecks, breakups, scars, log } = host;
    // Explosions count on from a number the mission never reaches.
    Object.assign(this, { radar, weapons, damage, bullets, missiles, flares, marks, blasts, smoke, wrecks, breakups, scars, log, blastId: 500000, hold: v3(field.x, field.y + 3000, field.z) });
    this.ally.gone = 'left';
    for (const k of this.known) k.side = 'hostile';
    for (const b of this.fighters) b.gone = 'left';
  }
  protected numberOf(b: Fighter) { return this.base + b.id; }
  protected trackOf(i: number) { return this.base + i; }
  protected launchAtYou(pos: Vec3, vel: Vec3, target = 0) { this.fire(pos, vel, target, HEAT); }
  protected aware(b: Fighter, s: Flight, d: number) { return Math.hypot(s.pos.x - this.hold.x, s.pos.z - this.hold.z) < LEASH && super.aware(b, s, d); }
  /** Those in the air. */
  get up() { return this.fighters.filter(b => !b.gone); }
  /** Those that are after you now, by their numbers in the mission. */
  after(s: Flight) { return this.up.length ? this.menaces(s) : []; }
  /** One leaves the runway. */
  off(i: number, pos: Vec3, vel: Vec3, /** What it was hit with before that goes with it. */ hurt?: Airframe) {
    const b = this.fighters[i];
    if (hurt && !hurt.whole) { b.frame.wearAs(b.frame.plan.map(s => hurt.condition(s.part)), false); b.frame.marks = [...hurt.marks]; }
    b.pos = v3(pos.x, pos.y + 4, pos.z);
    b.vel = v3(vel.x, 12, vel.z);
    b.gone = '';
    if (this.fighters[this.lead].gone) this.lead = i;
    this.refresh(Infinity);
  }
  /** One step of the mission that sent them. */
  run(s: Flight, dt: number) {
    if (!this.up.length) return;
    this.time += dt;
    this.at = s;
    this.wing = this.host.wing;
    this.selected = this.host.selected;
    this.relay(s, dt);
    this.watch(s, dt);
    this.move(s, dt);
    this.refresh(dt);
    this.observe(s, dt);
    this.readType(s, dt);
    if (this.news) { this.host.news = this.news; this.news = ''; }
  }
  take(h: Hit) { const mine = { ...h, target: h.target - this.base }; this.flash(mine); this.wound(mine); if (this.news) { this.host.news = this.news; this.news = ''; } }
}
