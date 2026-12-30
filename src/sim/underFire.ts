import { fall } from './flareSmoke';
import { type Part, inside } from './airframe';
import { Armed } from './armed';
import { Damage, FIRE } from './damage';
import { type Flight, axes } from './flight';
import { random } from './intercept';
import { LEVELS, type Level } from './levels';
import type { Loadout, Store } from './loadout';
import { type Vec3, dot, len, norm, scale, v3 } from './math';
import { groundHeight } from './terrain';
import { FIRST_MARK, type Friend, type Group } from './pair';
import { WING, type Wingman } from './wingman';
import { type Bullet, type Impact, MISSILE, type Missile, type Own, type Target, AIR, ENERGY, LAUNCHED, SAM, carries, closestPass, fade, flyMissile, keep, landing, passing, running } from './weapons';

const G = 9.81;
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

/** Flares against heat seekers and chaff against radar, always released together and counted as one. */
export const FLARES = { count: 20, gap: 0.35, life: 3.5 };
/** `power` is what one round does to the part it meets, where 1 destroys it. */
export const ROUND = { reach: 5, power: 0.095, life: 1.2 };
/** A missile with `hurt` 42 spreads this much over the parts nearest to it, and strains the fuselage by its share. */
const WARHEAD = { spread: 1 / 25, shock: 1 / 110 };
/** Seconds that a jet which was shot down still falls before it blows up: time to eject, if the ground does not come first. */
export const FALL = 6;
export interface Flare { pos: Vec3; vel: Vec3; age: number }
/** Something that wants to hurt you, seen from the cockpit. */
export interface Threat { /** Its distance is only a guess. */ rough?: boolean; clock: number; /** The same direction exactly: radians clockwise from the nose. */ around: number; /** Clearly above or below the wings. */ level: '' | 'high' | 'low'; range: number; pos: Vec3; /** A fighter's radar, not one on the ground. */ air?: boolean; /** A missile with its own way of finding you. */ heat?: boolean; /** Seconds until it arrives if nothing changes, or null while it is not getting closer. */ time?: number | null; /** It is so far away that you can turn round and outrun it. */ outrun?: boolean }
/** What to do about a missile: run while it is far enough away, or else `close`. */
export const escape = (t: Threat, close: string) => !t.outrun ? close : t.clock >= 5 && t.clock <= 7 ? 'It is far behind: keep straight on, full power' : 'It is far away: turn round and run';
export const said = (t: Threat) => `${t.clock} o'clock${t.level ? ` ${t.level}` : ''}`;
/** Ticks per second while a radar sees you: slow at first, then faster the closer it is to firing. */
export const radarBeat = (aimed: number) => 1.2 + Math.min(1, Math.max(0, aimed)) * 7;

/** Where a point is, as hours on a clock face around the jet. */
export function clockTo(s: Flight, pos: Vec3): Threat {
  const { right, up, fwd } = axes(s.att), d = sub(pos, s.pos), range = len(d), around = Math.atan2(dot(d, right), dot(d, fwd)), rise = dot(d, up) / Math.max(range, 1);
  return { clock: (Math.round(around / (Math.PI / 6)) + 11) % 12 + 1, around, level: rise > 0.26 ? 'high' : rise < -0.26 ? 'low' : '', range, pos: { ...pos } };
}

/** Seconds until a missile reaches you at its present speed. */
export function arrival(s: Pick<Flight, 'pos' | 'vel'>, m: { pos: Vec3; vel: Vec3 }): number | null {
  const d = sub(s.pos, m.pos), range = len(d), closing = dot(sub(m.vel, s.vel), d) / Math.max(range, 1);
  return closing > 20 ? range / closing : null;
}

/** A mission in which someone shoots back: enemy rounds and missiles, flares, and what they do to your jet. */
export abstract class UnderFire extends Armed {
  readonly damage = new Damage();
  readonly bullets: Bullet[] = [];
  /** Where their rounds struck the ground or the sea, to be drawn. */
  readonly marks: Impact[] = [];
  readonly missiles: Missile[] = [];
  readonly flares: Flare[] = [];
  dodged = 0;
  flaresLeft = FLARES.count;
  /** Your jet is lost, and you watch the other player from now on. Nothing can hurt you any more. */
  watching = false;
  /** Your jet is beyond saving: what did it, and the seconds left to get out. */
  doom: { why: string; left: number } | null = null;
  /** Rises by one with every hit you take, for sound and shaking. */
  struck = 0;
  private flareWait = 0;
  private fired = 0;
  /** Missiles your wingman has already dropped flares against. */
  private judged = new Set<number>();
  protected roll: () => number;
  protected skill: (typeof LEVELS)[Level];

  constructor(readonly seed: number, load: Loadout, level: Level, what: string, private against: { turn: number; hurt: number; gun: string }, usual?: Store) {
    super(load, LEVELS[level], what, usual);
    this.skill = LEVELS[level];
    this.roll = random(seed);
  }

  protected get ready() { return this.weapons.full && this.flaresLeft === FLARES.count && this.damage.whole; }
  protected extraJob() {
    if (this.flaresLeft < FLARES.count) { this.flaresLeft = FLARES.count; return 'Flares and chaff reloaded'; }
    this.damage.repair();
    return 'Damage repaired';
  }

  launch(s: Flight): string {
    if (this.doom) return 'The jet is lost. Eject';
    return this.damage.lockDelay === Infinity && !this.weapons.away && !this.weapons.seeker.free ? 'The electrics are out, so nothing can lock on. Use the cannon' : super.launch(s);
  }

  /** Do the usual missiles of this mission follow heat? The others need a radar. */
  readonly heat: boolean = true;
  /** What drives a missile that was fired at you. */
  motor(m: Missile) { return m.own?.by ?? (m.own?.heat ?? this.heat ? AIR : SAM); }
  /** Would you get away from this missile by turning round and running at your present speed? */
  private outrun(s: Flight, m: Missile) {
    const d = sub(s.pos, m.pos), range = len(d), speed = len(s.vel), flee = running(dot(s.vel, d) / (range || 1), speed);
    return range > 1500 && range > carries(this.motor(m), len(m.vel), m.age, m.pos.y, s.pos.y, t => Math.min(speed, flee(t))) / ENERGY.sure;
  }
  /** Every missile coming at you, the nearest first. */
  threats(s: Flight): Threat[] { return this.missiles.filter(m => !m.spent && m.target === 0).map(m => ({ ...clockTo(s, m.pos), heat: m.own?.heat ?? this.heat, time: arrival(s, m), outrun: this.outrun(s, m) })).sort((a, b) => a.range - b.range); }
  /** A fighter behind you that you do not see. */
  stalker(_s: Flight): Threat | null { return null; }
  /** Seconds it has been there, and until somebody may say so again. */
  private stalked = 0;
  private hush = 0;
  /** What to call out now about a fighter behind you, or null. How soon depends on the level, and a missile on its way comes first. */
  behind(s: Flight, dt: number): string | null {
    const t = this.stalker(s);
    this.stalked = t ? this.stalked + dt : 0;
    this.hush -= dt;
    if (!t || this.hush > 0 || this.stalked <= this.skill.warn || this.threat(s)) return null;
    this.hush = 15;
    return `Fighter behind you, ${said(t)}, ${Math.max(1, Math.round(t.range / 1000))} km`;
  }
  /** The nearest missile coming at you. */
  threat(s: Flight): Threat | null { return this.threats(s)[0] ?? null; }
  /** `target` is 0 for you, and for others the number of their jet. */
  protected launchAtYou(pos: Vec3, vel: Vec3, target = 0, own?: Own) {
    const ground = Math.max(0, groundHeight(pos.x, pos.z)), from = pos.y - ground < LAUNCHED.low ? { ...pos, y: ground } : null;
    this.missiles.push({ id: 1000 + this.fired++, age: 0, target, spent: false, trail: [], pos, vel, ...(from ? { from } : {}), ...(own ? { own } : {}) });
    if (!target) this.log.push('Missile fired at you');
  }

  /** Drop a pair of flares, with chaff. Each missile gets one chance per pair to follow them instead. */
  drop(s: Flight): string {
    if (this.doom) return 'The jet is lost. Eject';
    if (s.onGround) return 'Flares and chaff are locked on the ground';
    if (this.flaresLeft <= 0) return 'No flares or chaff left. Land to reload';
    if (this.flareWait > 0) return '';
    this.flaresLeft -= 2;
    this.flareWait = FLARES.gap;
    this.flare(s.pos, s.vel, axes(s.att).right, axes(s.att).up);
    for (const m of this.missiles) if (!m.spent && m.target === 0 && this.roll() < this.fooled(len(sub(m.pos, s.pos)), s, m)) { m.target = -1; this.dodged++; }
    return '';
  }
  /** Chance that one missile at this distance follows the flares. Too early and it looks past them; a lit afterburner is brighter than any flare. */
  protected fooled(range: number, s: Flight, _m?: Missile) { return range > 2600 ? 0 : (range < 250 ? 0.2 : range < 1500 ? 0.6 : 0.35) * (s.burning ? 0.45 : 1); }
  protected flare(pos: Vec3, vel: Vec3, right: Vec3, up: Vec3) {
    for (const e of [-1, 1]) this.flares.push({ pos: { ...pos }, vel: add(vel, add(scale(right, e * 40), scale(up, -30))), age: 0 });
  }

  /** Clock, explosions, flares and smoke. */
  protected upkeep(s: Flight, dt: number) {
    this.time += dt;
    this.flareWait -= dt;
    if (this.doom) this.weapons.trigger = this.weapons.salvo = false;
    this.ageBlasts(dt);
    for (const f of this.flares) fall(f, dt);
    keep(this.flares, f => f.age < FLARES.life);
    this.weapons.delay = this.damage.lockDelay;
    this.radar.lost = this.damage.radarLost;
    this.radar.dead = this.damage.state('electrics') === 2;
    if (this.weapons.delay === Infinity) this.weapons.lock = 0;
    if (!s.onGround && !this.watching) this.stream('you', this.damage, s.pos, s.att, dt);
    for (const w of this.wings) if (w.down && !this.chutes.has(w.who.mark)) this.fallen(w);
    for (const c of this.chutes.values()) c.y = Math.max(0, groundHeight(c.x, c.z), c.y - 7 * dt);
    for (const w of this.flock) this.stream(w.who.name.toLowerCase(), w.damage, w.pos, w.body.att, dt);
  }

  /** Where your wingmen hang under their parachutes, once a jet is lost, by the number of the jet. */
  readonly chutes = new Map<number, Vec3>();
  /** The same for Two alone. */
  get chute(): Vec3 | null { return this.chutes.get(1) ?? null; }
  private fallen(w: Wingman) {
    this.chutes.set(w.who.mark, add(w.pos, v3(0, 25, 0)));
    this.wreck(w.who.name.toLowerCase(), 'gripen', w.damage, { pos: w.pos, vel: w.vel, att: w.body.att }, w.damage.lost ? 'break' : 'blast', 20);
    this.log.push(`${w.who.name} was shot down and ejected`);
  }

  /** Somebody else their missiles can follow, by the number the missile carries. */
  protected other(target: number): Target | null { const j = this.guestOf(target)?.j; return j?.flying ? j : null; }
  /** Two jets from another airfield that help you, if this mission has them. */
  protected guests: Pick<Group, 'jets' | 'say' | 'calls' | 'squad'> | null = null;
  /** Every pair in this mission, where there can be more than one. */
  protected get parties(): readonly Pick<Group, 'jets' | 'say' | 'calls' | 'squad'>[] { return this.guests ? [this.guests] : []; }
  /** The jet with this number, and its pair. */
  private guestOf(mark: number) { for (const g of this.parties) for (const j of g.jets) if (j.mark === mark) return { g, j }; return null; }
  /** The numbers of those that have come down. */
  private readonly fell = new Set<number>();
  private readonly doubted = new Set<number>();
  /** Chance that one of the other group shakes this missile off. */
  protected shaken(_m: Missile): number { return WING.dodge; }
  private harmed(g: Pick<Group, 'say'>, j: Friend, worse: Part[], by: string) { const text = j.hit(worse, this.roll()); if (text) { g.say(text, true); this.log.push(`${j.name} was hit by ${by}`); } }
  /** One of the other group is lost. */
  protected fellFriend(_j: Friend) {}
  /** Their rounds and missiles against the other group, and what the damage does to it. */
  protected strike(dt: number) {
    const { parties } = this;
    if (!parties.length) return;
    for (const b of this.bullets) for (const g of parties) for (const j of g.jets) if (j.flying && b.age < (b.life ?? ROUND.life) && closestPass(b, j, dt) < ROUND.reach) { this.harmed(g, j, j.frame.round(inside(j.att, passing(b, j, dt)), inside(j.att, sub(b.vel, j.vel)), WING.round), this.against.gun); b.age = 9; }
    for (const m of this.missiles) {
      const found = m.spent || m.target < FIRST_MARK ? null : this.guestOf(m.target);
      if (!found) continue;
      const { g, j } = found;
      if (!j.flying) { m.target = -1; continue; }
      const d = sub(j.pos, m.pos), near = len(d);
      if (near < 2500) j.evading = m;
      if (closestPass(m, j, dt) < MISSILE.fuse) {
        m.spent = true;
        this.blast(m.pos, 9);
        this.harmed(g, j, j.frame.burst(inside(j.att, passing(m, j, dt)), WING.burst, WING.shock[0] + this.roll() * (WING.shock[1] - WING.shock[0])), 'a missile');
      } else if (near < 1200 && !this.doubted.has(m.id)) {
        this.doubted.add(m.id);
        this.flare(j.pos, j.vel, norm(v3(-j.vel.z, 0, j.vel.x)), v3(0, 1, 0));
        if (this.roll() < this.shaken(m)) m.target = -1;
      } else if (m.age > 2 && dot(d, m.vel) < 0) m.target = -1;
    }
    for (const g of parties) for (const j of g.jets) {
      if (!j.flying && !j.lost) continue;
      if (j.lost ? !this.fell.has(j.mark) : j.suffer(dt)) {
        this.fell.add(j.mark);
        this.fellFriend(j);
        this.wreck(`${j.squad.key}${j.id}`, j.squad.kind, j.frame, j, j.frame.lost ? 'break' : 'blast', 20);
        this.log.push(`${j.name} was shot down. Its pilot ejected`);
        g.say(`${j.name} is down. I see a good parachute`, true);
        g.calls.push({ from: 'GROUND', text: `Rescue is on its way to ${j.name}`, urgent: false });
      } else if (j.flying) this.stream(`${j.squad.key}${j.id}`, j.frame, j.pos, j.att, dt);
    }
  }
  /** Your jet breaks: it falls for a few seconds, burning, and you can still eject. On the ground it is over at once. */
  protected breaks(s: Flight, why: string, by: string) {
    if (s.onGround) { this.blast(s.pos, 20); this.stop(s, why); return; }
    this.doom = { why, left: FALL };
    this.damage.fire ??= 0;
    this.news = '';
    this.log.push(`Your jet was broken by ${by}`);
  }
  private plunge(s: Flight, dt: number) {
    const d = this.doom!;
    // Whatever it hits on the way down, this is why it fell.
    if (s.crashed) { s.crashed = d.why; return; }
    if ((d.left -= dt) > 0 && !s.onGround) return;
    this.blast(s.pos, 20); this.stop(s, d.why);
  }
  /** Their rounds and missiles against your jet. */
  protected incoming(s: Flight, dt: number) {
    const you: Target = { pos: s.pos, vel: s.vel };
    // One that is already on the way home can still be hit. What is flown elsewhere is also hit elsewhere.
    const flock = this.flock.filter(w => !w.remote), here = !s.onGround && !this.watching && !this.doom;
    if (this.doom && !this.watching) this.plunge(s, dt);
    let by = '';
    const worse: Part[] = [], k = this.skill.hurt;
    fade(this.marks, dt);
    for (const b of this.bullets) {
      const from = b.pos;
      b.age += dt;
      b.vel.y -= G * dt;
      b.pos = add(from, scale(b.vel, dt));
      if (b.age < (b.life ?? ROUND.life) && here && closestPass(b, you, dt) < ROUND.reach) { worse.push(...this.damage.round(inside(s.att, passing(b, you, dt)), inside(s.att, sub(b.vel, s.vel)), ROUND.power * k)); by = b.life ? this.against.gun : 'cannon fire'; b.age = 9; }
      else if (b.age < (b.life ?? ROUND.life) && flock.length) { const w = flock.find(q => closestPass(b, q, dt) < ROUND.reach); if (w) { w.hit(w.damage.round(inside(w.body.att, passing(b, w, dt)), inside(w.body.att, sub(b.vel, w.vel)), WING.round), this.roll()); b.age = 9; } }
      // Rounds fired upwards leave from the ground itself, so only those coming down can land.
      const pos = b.age < 9 && b.vel.y < 0 && landing(from, b.pos);
      if (pos) { this.marks.push({ pos, vel: { ...b.vel }, age: 0 }); b.age = 9; }
    }
    keep(this.bullets, b => b.age < (b.life ?? ROUND.life));
    for (const m of this.missiles) {
      const { hurt } = m.own ?? this.against, mate = this.wings.find(q => q.who.mark === m.target), w = mate && !mate.down ? mate : null;
      if (!flyMissile(m, m.target === 0 && here ? you : mate ? w : this.other(m.target), (m.own ?? this.against).turn, dt, this.motor(m))) {
        if (m.tired && m.target === 0) { m.target = -1; this.dodged++; this.news = 'You outran the missile'; this.log.push('Outran a missile'); }
        continue;
      }
      if (m.age > 0.3 && here && closestPass(m, you, dt) < MISSILE.fuse) { m.spent = true; worse.push(...this.damage.burst(inside(s.att, passing(m, you, dt)), hurt * WARHEAD.spread * k, hurt * WARHEAD.shock * k)); by = 'a missile'; this.blast(m.pos, 9); }
      else if (w?.remote) continue;
      else if (w) {
        const d = sub(w.pos, m.pos), near = len(d);
        if (near < 2500) w.evade(m);
        if (closestPass(m, w, dt) < MISSILE.fuse) { m.spent = true; this.blast(m.pos, 9); w.hit(w.damage.burst(inside(w.body.att, passing(m, w, dt)), WING.burst, WING.shock[0] + this.roll() * (WING.shock[1] - WING.shock[0])), this.roll()); }
        else if (near < 1200 && !this.judged.has(m.id)) { this.judged.add(m.id); this.flare(w.pos, w.vel, axes(w.body.att).right, axes(w.body.att).up); if (this.roll() < WING.dodge) m.target = -1; }
        else if (m.age > 2 && dot(d, m.vel) < 0) m.target = -1;
      }
      else if (m.target === 0 && m.age > 2) {
        // Once it has flown past it cannot find you again.
        const d = sub(s.pos, m.pos);
        if (dot(d, m.vel) < 0) { m.target = -1; this.dodged++; }
      }
    }
    keep(this.missiles, m => !m.spent || m.trail.length > 0);
    if (!by) return;
    this.struck++;
    const news = this.damage.report(worse, this.roll());
    if (this.damage.lost) { this.breaks(s, `You were shot down by ${by}`, by); return; }
    if (news) { this.news = news; this.log.push(news); }
    else if (by === 'a missile') { this.news = 'Missile hit'; this.log.push('Hit by a missile'); }
  }
  /** What the damage does as time goes on: leaks and fire. */
  protected suffer(s: Flight, dt: number) {
    if (this.doom) return;
    const news = this.damage.step(s, dt);
    if (news) { this.news = news; this.log.push(news); }
    if (this.damage.burnt && !s.crashed) { this.blast(s.pos, 20); this.stop(s, 'The fire reached your fuel tanks'); }
  }
  /** What to do about the damage, if it cannot wait. */
  protected get plight() {
    const d = this.damage;
    return d.fire !== null && d.smothered > 0 ? `The extinguisher holds the fire down. Throttle back (S): ${Math.ceil(d.smothered)} s left`
      : d.fire !== null ? `Fire! Throttle back (S)${d.bottle ? ' and press Backspace for the extinguisher' : ' until it goes out'}: ${Math.max(0, Math.ceil(FIRE.limit - d.fire))} s left${FIRE.limit - d.fire < 10 ? ', or press Shift+E twice to eject' : ''}` : d.grave ? 'Heavy damage. Land at home for repairs' : '';
  }
}
