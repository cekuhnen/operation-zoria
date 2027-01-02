import type { Airframe } from './airframe';
import type { Flight } from './flight';
import { type Check, GAZE, Gaze } from './gaze';
import { type Vec3, clamp, len, norm, scale, v3 } from './math';
import { clearLine } from './radar';
import { type Threat, UnderFire, clockTo } from './underFire';
import type { Missile } from './weapons';

const G = 9.81, DEG = Math.PI / 180;
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

/** How far an air defence radar sees and shoots, and what its guns do. */
export const DEFENCE = {
  see: 14000, range: 8500, near: 1200, reload: 9, forget: 1.5,
  gun: { range: 2100, high: 1600, burst: 0.8, rest: 2.4, perSecond: 14, speed: 900 },
};
/**
 * Radar hunters against a radar that switches off. `notice`: seconds after the launch until it does. A hunter remembers the place for `sure`
 * seconds and always hits; from there to `vague` seconds its chance falls to the level's own. `last`: metres before the target at which that
 * is decided. `wait`: seconds without a hunter in the air until the crew dares to switch on again.
 */
export const HUNTED = { notice: 3, sure: 6, vague: 15, last: 1500, wait: 10 };
/** Your radar jammer: seconds it runs and rests, how close to the radar it stops helping, what it leaves of the radar's aiming speed, and its chance to throw off a radar missile. */
export const JAMMER = { run: 12, rest: 25, near: 3000, slow: 0.7, miss: 0.35, after: 2 };
export interface Jam { state: 'ready' | 'on' | 'weak' | 'rest' | 'out'; /** Seconds until that changes. */ left: number }
/** Anything on the ground or at sea that can defend itself. */
export interface Post { id: number; pos: Vec3; /** What is hit and what still works. */ frame: Airframe; gone: boolean; /** Guides missiles. */ radar: boolean; /** Has guns. */ armed: boolean; ready: number; burst: number; owed: number; off: Vec3 }

/** A mission against targets with an air defence: one radar at a time guides missiles, and guns fire at whatever is close. */
export abstract class GroundFire extends UnderFire {
  readonly heat = false;
  /** All targets, in the order in which they can be chosen. */
  protected abstract get posts(): Post[];
  /** Where the camera in the pilot's own hands looks. */
  readonly gaze = new Gaze();
  get camera() { return this.gaze.at; }
  set camera(at: Vec3 | null) { this.gaze.at = at; }
  /** Here that camera finds what nobody has found yet. */
  get searches() { return false; }
  /** From how far it does. */
  protected get keen() { return this.weapons.load.pod ? GAZE.pod : GAZE.range; }
  /** What the camera can say about the thing in its picture. */
  check(_s: Flight): Check | null { return null; }
  /** The number of the target under the cross, if you have found it. */
  under(): number | null { const open = this.flying(); return this.gaze.nearest(this.posts.filter(p => open[p.id]))?.id ?? null; }
  /** Who shoots down slow weapons, as the radio says it. */
  protected get guard() { return 'air defence'; }
  /** How far the radar has got with aiming at you, 0 to 1. */
  aimed = 0;
  sees = false;
  private unseen = 0;
  private look = 0;
  private seesTwo = false;
  private lostTwo = 0;
  private aimedTwo = 0;
  protected reload = 0;
  protected shots = 0;

  private jamming = 0;
  private resting = 0;
  /** Radar missiles the jammer has already had its one chance against. */
  private jammed = new Set<number>();
  /** Switch the jammer on. It runs for a while and then has to cool down. Returns why not, if it cannot. */
  jam(s: Flight): string {
    if (s.onGround) return 'The jammer is locked on the ground';
    if (this.damage.state('electrics') === 2) return 'The electrics are out, so the jammer does not work';
    if (this.jamming > 0) return `The jammer is running: ${Math.ceil(this.jamming)} s left`;
    if (this.resting > 0) return `The jammer is cooling down: ${Math.ceil(this.resting)} s`;
    this.jamming = JAMMER.run;
    return '';
  }
  /** Close to the radar, its echo from your jet is stronger than the jamming. */
  private drowns(s: Flight) { const r = this.eye; return !!r && len(sub(s.pos, r.pos)) > JAMMER.near; }
  /** What the jammer is doing, for the display. */
  jammer(s: Flight): Jam {
    if (this.damage.state('electrics') === 2) return { state: 'out', left: 0 };
    if (this.jamming > 0) return { state: this.eye && !this.drowns(s) ? 'weak' : 'on', left: this.jamming };
    return this.resting > 0 ? { state: 'rest', left: this.resting } : { state: 'ready', left: 0 };
  }
  /** What to do about a radar that sees you. Jamming is wasted before it starts aiming. */
  protected tip(s: Flight) { return `Go lower to hide${this.aimed > 0 && this.jammer(s).state === 'ready' && this.drowns(s) ? ', or jam it (O)' : ''}`; }
  /** Time passes for the jammer. True while it hinders the radar. */
  private runJammer(s: Flight, dt: number, guided: Missile[]) {
    if (this.resting > 0) this.resting -= dt;
    if (this.jamming <= 0) return false;
    this.jamming -= dt;
    const hurt = this.damage.state('electrics');
    if (hurt === 2) this.jamming = 0;
    // Damaged electrics take longer to cool it.
    if (this.jamming <= 0) { this.jamming = 0; this.resting = JAMMER.rest * (hurt ? 2 : 1); return false; }
    if (!this.drowns(s)) return false;
    for (const m of guided) if (m.target === 0 && m.age > JAMMER.after && !this.jammed.has(m.id)) {
      this.jammed.add(m.id);
      if (this.roll() < JAMMER.miss) { m.target = -1; this.dodged++; this.news = 'The jammer threw off a radar missile'; this.log.push(this.news); }
    }
    return true;
  }

  /** Radar cannot pick you out near the ground, or through a hill. */
  protected get eye() { return this.posts.find(t => t.radar && !t.gone); }
  /** Can this radar pick out something in the air from here, if it reaches `far` metres? */
  protected spots(r: Post, p: Vec3, far = DEFENCE.see) {
    const d = sub(p, r.pos), range = len(d);
    return range < far && d.y / range > Math.sin(this.skill.hide * DEG) && clearLine(add(r.pos, v3(0, 4, 0)), p);
  }
  /** Radar hunters in the air make the crew switch the radar off, a few seconds after the launch. */
  get silent() { const r = this.eye; return this.hunted(r) || this.dark > 0 && this.nearby(r, this.sought); }
  private hunted(r: Post | undefined) { return this.weapons.flying.some(m => !m.spent && m.kind === 'arm' && m.age > HUNTED.notice && this.nearby(r, this.posts[m.target]?.pos ?? null)); }
  /** Does this radar feel threatened by a hunter that flies to `goal`? Null: nobody knows where it flies. */
  protected nearby(_r: Post | undefined, _goal: Vec3 | null) { return true; }
  /** Seconds until the crews switch on again after the last hunter, and where that one flew to. */
  private dark = 0;
  private sought: Vec3 | null = null;
  /** The crews wait a while after the last hunter, then switch on again. */
  private lieLow(s: Flight, dt: number) {
    const was = this.silent;
    this.dark = Math.max(0, this.dark - dt);
    for (const m of this.weapons.flying) if (!m.spent && m.kind === 'arm' && m.age > HUNTED.notice) { this.dark = HUNTED.wait; this.sought = this.posts[m.target]?.pos ?? this.sought; }
    const r = this.eye;
    if (was && !this.silent && r && !s.onGround && len(sub(s.pos, r.pos)) < DEFENCE.see && clearLine(add(r.pos, v3(0, 4, 0)), s.pos)) this.news ||= 'The radar is on again';
  }
  /** The luck of each hunter, drawn at the launch: it misses if this is not below its chance. */
  protected draws = new Map<number, number>();
  /** The chance that a hunter still finds a radar that has been silent since it noticed this one. */
  private chance(m: Missile) { return 1 - (1 - this.skill.hunter) * clamp((m.age - HUNTED.notice - HUNTED.sure) / (HUNTED.vague - HUNTED.sure), 0, 1); }
  private tried = new Set<number>();
  protected launched(m: Missile) { if (m.kind === 'arm') { this.draws.set(m.id, this.roll()); this.news = 'Radar hunter away. The radar will switch off'; } }
  /** Slow weapons that pass close to a working radar may be shot down before they arrive. */
  protected intercept() {
    const r = this.eye;
    for (const m of this.weapons.flying) {
      if (m.spent || !m.kind) continue;
      if (m.kind === 'arm') {
        const t = this.posts[m.target];
        // Two's have the same luck as yours.
        if (m.wing && t && !this.draws.has(m.id)) this.draws.set(m.id, this.roll());
        const luck = this.draws.get(m.id);
        if (luck !== undefined && t && !t.gone && len(sub(t.pos, m.pos)) < HUNTED.last) {
          // Decided once: a hunter that finds it does not have to try again.
          this.draws.set(m.id, -1);
          if (luck >= this.chance(m)) { m.target = -1; m.vel = add(m.vel, v3(40, 0, 40)); if (!m.pair && !m.wing) this.news = 'Missed. The radar was silent for too long: fire from closer'; }
        }
      }
      if (!r || this.silent || (m.kind !== 'sdb' && m.kind !== 'asm') || this.tried.has(m.id) || len(sub(m.pos, r.pos)) > 2200) continue;
      this.tried.add(m.id);
      if (this.roll() < this.skill.stop) { m.spent = true; m.trail.length = 0; this.blast(m.pos, 10); this.news = `The ${this.guard} shot down ${m.wing ? "Two's" : 'your'} ${m.kind === 'sdb' ? 'glide bomb' : 'missile'}`; this.log.push(this.news); }
    }
  }
  visible(s: Flight) {
    const r = this.eye;
    if (!r || s.onGround || this.silent) return false;
    return this.spots(r, s.pos);
  }
  /** The radar that watches you, for the warning in the cockpit. */
  watched(s: Flight): Threat | null { const r = this.eye; return this.sees && r ? clockTo(s, r.pos) : null; }
  /** Radar guidance ignores your engine heat. Chaff, dropped together with the flares, confuses it, best when it is close. */
  protected fooled(range: number, s: Flight, m?: Missile) { return m?.own?.heat ? super.fooled(range, s, m) : range > 3000 ? 0 : range < 250 ? 0.15 : 0.4; }

  /** The radar that sees you, and guns that fire at you. */
  protected menaces(s: Flight): number[] {
    const r = this.eye;
    return this.posts.flatMap((t, i) => !t.gone && (t === r && this.sees || t.armed && t.burst > 0 && len(sub(t.pos, s.pos)) < DEFENCE.gun.range) ? [i] : []);
  }
  protected defend(s: Flight, dt: number) {
    const r = this.eye, aiming = this.skill.aiming * (r?.frame.state('radar') ? 1.6 : 1), flying = this.missiles.filter(m => !m.spent && m.target >= 0), guided = flying.filter(m => !m.own?.heat);
    this.lieLow(s, dt);
    const hindered = this.runJammer(s, dt, guided);
    const w = this.wing && this.wing.engaged ? this.wing : null, near = w ?? (this.wing?.hurt && !this.wing.down ? this.wing : null);
    this.look -= dt;
    if (this.look <= 0) { this.look = 0.2; this.sees = this.visible(s); this.seesTwo = !!w && this.visible(w.body); }
    this.lostTwo = this.seesTwo ? 0 : this.lostTwo + dt;
    if (this.lostTwo > DEFENCE.forget) for (const m of guided) if (m.target === 1) m.target = -1;
    this.unseen = this.sees ? 0 : this.unseen + dt;
    // Without the radar's view its missiles fly blind: a hill or the ground saves you.
    if (this.unseen > DEFENCE.forget) for (const m of guided) if (m.target === 0) { m.target = -1; this.dodged++; }
    if (r) {
      const to = sub(s.pos, r.pos), d = len(to), close = this.sees && d < DEFENCE.range && d > DEFENCE.near;
      this.reload -= dt;
      this.aimed = clamp(this.aimed + (close && this.reload <= 0 && this.shots > 0 && !flying.length ? dt / aiming * (hindered ? JAMMER.slow : 1) : close ? 0 : -dt), 0, 1);
      if (this.aimed >= 1 && !flying.length) {
        this.aimed = 0;
        this.reload = DEFENCE.reload;
        this.shots--;
        this.launchAtYou(add(r.pos, v3(0, 3, 0)), scale(norm(add(scale(to, 1 / d), v3(0, 0.5, 0))), 90));
      }
      // Your wingman draws its fire only while it cannot see you.
      const there = w ? sub(w.pos, r.pos) : null, far = there ? len(there) : Infinity;
      this.aimedTwo = there && !this.sees && this.seesTwo && far < DEFENCE.range && far > DEFENCE.near && this.reload <= 0 && this.shots > 0 && !flying.length ? this.aimedTwo + dt / aiming : 0;
      if (there && this.aimedTwo >= 1) {
        this.aimedTwo = 0;
        this.reload = DEFENCE.reload;
        this.shots--;
        this.launchAtYou(add(r.pos, v3(0, 3, 0)), scale(norm(add(scale(there, 1 / far), v3(0, 0.5, 0))), 90), 1);
      }
    }
    const g = DEFENCE.gun;
    for (const t of this.posts.filter(t => t.armed && !t.gone)) {
      // Guns take whoever is nearer, also a damaged jet on its way out.
      const p = near && (s.onGround || len(sub(near.pos, t.pos)) < len(sub(s.pos, t.pos))) ? near.body : s, to = sub(p.pos, t.pos), d = len(to);
      t.ready -= dt;
      if (t.burst <= 0 && t.ready <= 0 && !p.onGround && d < g.range && to.y < g.high && clearLine(add(t.pos, v3(0, 2, 0)), p.pos)) {
        t.burst = g.burst;
        t.ready = (g.rest + this.roll()) / this.skill.hurt * (t.frame.state('guns') ? 2 : 1);
        // One aiming error for the whole burst, so turning throws it off and flying straight does not.
        const e = this.skill.aim * 3;
        t.off = v3((this.roll() - 0.5) * e, (this.roll() - 0.5) * e, (this.roll() - 0.5) * e);
      }
      if (t.burst <= 0) continue;
      t.burst -= dt;
      t.owed += dt * g.perSecond;
      while (t.owed >= 1) {
        t.owed--;
        const time = d / g.speed, e = this.skill.aim, dir = norm(add(norm(add(add(to, scale(p.vel, time)), v3(0, G / 2 * time * time, 0))), add(t.off, v3((this.roll() - 0.5) * e, (this.roll() - 0.5) * e, (this.roll() - 0.5) * e))));
        this.bullets.push({ pos: add(t.pos, scale(dir, 4)), vel: scale(dir, g.speed), age: 0, life: 2.6 });
      }
    }
  }
}
