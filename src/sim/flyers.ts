import { type Plane, Picture, eyesOn } from './memory';
import { Airframe, HELO, type Plan, SU24, inside } from './airframe';
import { BorderRaid, sub } from './border';
import { DUEL } from './duel';
import { type Fighter, fighterAttitude } from './fighter';
import { type Flight, axes } from './flight';
import type { Fix, Other } from './intercept';
import { type Vec3, clamp, len, norm, scale, v3 } from './math';
import { clearLine } from './radar';
import { groundHeight } from './terrain';
import type { Hit, Own, Target } from './weapons';

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z);

/** An attack helicopter: how fast it comes, metres above the ground, its one heat seeker against jets, and from how near and how far it fires that. */
export const HUNTER = { speed: 68, height: 45, own: { turn: 215, hurt: 30, heat: true } as Own, near: 600, far: 3300, /** Seconds between two of them. */ pause: 12 };

/** What comes through the air against those you protect. */
export interface Flyer extends Fighter, Target {
  id: number; what: 'helo' | 'raider'; wave: number; heading: number; frame: Airframe; reach: number; heat: number;
  gone: '' | 'later' | 'shot' | 'left'; state: 'in' | 'work' | 'home'; load: number; ready: number; /** Its missiles against jets, and how long it has aimed at you. */ sting: number; aim: number;
  /** Where it stops and shoots from, or flies over. */ spot: Vec3; credit: 'gun' | 'missile' | 'wing' | 'pair'; doom: number;
}

/** A mission near the border with enemy aircraft that come for somebody else than you. In the numbering of targets they follow after everything on the ground. */
export abstract class Flown extends BorderRaid {
  readonly flyers: Flyer[] = [];
  /** Aircraft brought down, by whom. */ readonly felled = { gun: 0, missile: 0, wing: 0, pair: 0 };
  private readonly lured = new Set<number>();
  /** Chance that their flares work. */
  protected abstract get luck(): number;

  protected flyer(what: Flyer['what'], wave: number, i: number, load: number): Flyer {
    const plan: Plan = what === 'helo' ? HELO : SU24;
    return { id: this.flyers.length, what, wave, heading: 0, bank: 0, pos: v3(), vel: v3(), frame: new Airframe(plan), reach: what === 'helo' ? 6 : 7, heat: what === 'helo' ? 0.55 : 1.2, gone: 'later', state: 'in', load, ready: 4 + i * 6, sting: what === 'helo' ? 1 : 0, aim: 0, spot: v3(i, 0, 0), credit: 'missile', doom: Infinity };
  }
  /** Those in the air now. */
  get flown() { return this.flyers.filter(f => !f.gone); }
  attitude(f: Flyer) { return f.what === 'helo' ? fighterAttitude({ pos: f.pos, bank: f.bank, vel: v3(Math.sin(f.heading), -Math.hypot(f.vel.x, f.vel.z) / 700, -Math.cos(f.heading)) }) : fighterAttitude(f); }
  /** One missile of yours is on its way to it. */
  protected chased(f: Flyer, far: number) { return this.weapons.flying.some(m => !m.spent && m.target === this.targets.length + f.id && len(sub(m.pos, f.pos)) < far); }

  /** A helicopter flies towards a place low over the ground, or runs to the side. Near the place it turns its nose to `face`. Returns the metres that are left. */
  protected drift(f: Flyer, goal: Vec3, runs: Vec3 | null, face: Vec3, dt: number): number {
    const k = HUNTER, weak = f.frame.state('engine') ? 0.6 : 1, gap = v3(goal.x - f.pos.x, 0, goal.z - f.pos.z), l = Math.hypot(gap.x, gap.z);
    const want = runs ? scale(runs, k.speed * 0.7) : scale(gap, Math.min(k.speed * weak, l * 0.25) / (l || 1));
    const push = sub(want, v3(f.vel.x, 0, f.vel.z)), a = Math.min(1, 6 * dt / (len(push) || 1));
    const y = groundHeight(f.pos.x + f.vel.x * 3, f.pos.z + f.vel.z * 3) + (runs ? 18 : k.height) - f.pos.y;
    f.vel = v3(f.vel.x + push.x * a, clamp(y * 0.8, -9, 12), f.vel.z + push.z * a);
    f.pos = add(f.pos, scale(f.vel, dt));
    f.pos.y = Math.max(f.pos.y, groundHeight(f.pos.x, f.pos.z) + 8);
    const nose = f.state === 'home' || l > 900 ? Math.atan2(f.vel.x, -f.vel.z) : Math.atan2(face.x - f.pos.x, -(face.z - f.pos.z)), turn = Math.atan2(Math.sin(nose - f.heading), Math.cos(nose - f.heading)), r = clamp(turn, -1.1 * dt, 1.1 * dt);
    f.heading += r;
    f.bank = clamp(f.bank + (clamp(r / dt * 0.4, -0.5, 0.5) - f.bank) * dt * 2, -0.6, 0.6);
    return l;
  }
  /** Against you it has a heat seeker, straight ahead only. One with a second waits a while before it fires again. */
  protected sting(f: Flyer, s: Flight, dt: number) {
    const k = HUNTER, d = sub(s.pos, f.pos), range = len(d), sees = !s.onGround && f.sting > 0 && range > k.near && range < k.far && (d.x * Math.sin(f.heading) - d.z * Math.cos(f.heading)) / range > 0.8 && clearLine(f.pos, s.pos);
    f.aim = sees || f.aim < 0 ? f.aim + dt : 0;
    if (f.aim > this.skill.aiming / 2) { f.sting--; f.aim = -HUNTER.pause; this.launchAtYou(add(f.pos, v3(0, -1, 0)), scale(norm(d), 90), 0, k.own); this.news = 'The helicopter fired a heat seeker at you'; }
  }

  protected crash(f: Flyer, how: 'blast' | 'break' | 'engine') {
    if (f.gone) return;
    f.gone = 'shot';
    this.felled[f.credit]++;
    if (f.credit === 'wing') this.wing!.kills++;
    const name = f.what === 'helo' ? 'Helicopter' : 'Bomber';
    this.wreck(`${f.what}${f.id}`, f.what === 'helo' ? 'helo' : 'su24', f.frame, { pos: f.pos, vel: f.vel, bank: f.bank, att: this.attitude(f) }, how, f.what === 'helo' ? 16 : 24);
    this.log.push(`${name} shot down by ${f.credit === 'wing' ? 'your wingman' : f.credit === 'gun' ? 'cannon' : 'missile'}`);
    this.news = `${name} shot down`;
  }
  /** Flares, once against each missile. */
  protected lure() {
    for (const m of this.weapons.flying) {
      const f = this.flyers[m.target - this.targets.length];
      if (!f || f.gone || m.spent || this.lured.has(m.id) || len(sub(m.pos, f.pos)) > 1500) continue;
      this.lured.add(m.id);
      const { right, up } = axes(this.attitude(f));
      this.flare(f.pos, f.vel, right, up);
      if (this.roll() >= this.luck * (m.kind === 'rdr' ? 0.5 : 1)) continue;
      m.target = -1;
      if (!m.wing) this.news = 'The missile followed its flares';
    }
  }
  protected wound(h: Hit) {
    const f = this.flyers[h.target - this.targets.length];
    if (!f) { super.wound(h); return; }
    if (f.gone) return;
    f.credit = h.pair ? 'pair' : h.wing ? 'wing' : h.by;
    const att = this.attitude(f), off = inside(att, h.off ?? v3()), [low, high] = DUEL.shock, helo = f.what === 'helo';
    const worse = h.by === 'gun' ? f.frame.round(off, inside(att, h.way ?? v3(0, 0, -1)), DUEL.round * (helo ? 0.8 : 0.7)) : f.frame.burst(off, DUEL.burst * (helo ? 1.2 : 0.9), low + this.roll() * (high - low));
    if (f.frame.lost) { this.crash(f, 'break'); return; }
    // Without its tail or its engines a helicopter is lost. A jet has two engines.
    if (helo ? f.frame.state('tail') === 2 || f.frame.state('engine') === 2 : f.frame.state('engine') === 2 && f.frame.state('engine2') === 2) { this.crash(f, helo ? 'break' : 'engine'); return; }
    if (f.frame.fire === null && worse.some(p => (p === 'fuel' || p === 'engine') && f.frame.state(p) === 2) && this.roll() < 0.6) { f.frame.fire = 0; f.doom = DUEL.burn[0] + this.roll() * (DUEL.burn[1] - DUEL.burn[0]); }
    if (worse.length) this.news = helo ? 'Good hits on the helicopter' : 'Good hits on the bomber';
  }

  protected alive(): (Target | null)[] { return [...super.alive(), ...this.flyers.map(f => f.gone ? null : f)]; }
  /** Two lets those go that are on their way home. */
  get hunt() { const h = super.hunt, n = this.targets.length; return { ...h, targets: h.targets.map((t, i) => this.flyers[i - n]?.state === 'home' ? null : t) }; }
  protected get airArms() { return this.weapons.count('ir') + this.weapons.count('rdr') > 0; }
  protected called(f: Flyer) { return f.what === 'helo' ? 'HELICOPTER' : 'SU-24'; }
  fix(s: Flight): Fix | null {
    const f = this.flyers[this.selected - this.targets.length];
    if (!f) return super.fix(s);
    if (f.gone) return null;
    return this.picture.fix(s, this.selected, this.plane(f), this.radar.tracks[this.selected], { name: this.called(f), side: 'hostile' }, this.time);
  }
  /** What you know about where they are. */
  private readonly picture = new Picture(this.skill);
  private plane(f: Flyer): Plane { return { pos: f.pos, vel: f.vel, size: f.what === 'helo' ? 'helicopter' : 'striker' }; }
  step(s: Flight, dt: number) {
    super.step(s, dt);
    this.picture.step(s, this.flyers.map(f => [this.targets.length + f.id, f.gone ? null : this.plane(f)] as const), this.radar.tracks, this.time, dt);
  }
  /** Those you see or have on radar, but for the chosen one. */
  protected sighted(s: Flight): Other[] {
    return this.flown.flatMap(f => {
      const id = this.targets.length + f.id, p = this.plane(f), at = eyesOn(s, p.pos, p.size) ? p : this.radar.tracks[id];
      return id === this.selected || !at ? [] : [{ id, name: this.called(f), side: 'hostile' as const, pos: at.pos, vel: at.vel }];
    });
  }
  get traces() { return this.flown.flatMap(f => { const id = this.targets.length + f.id; return this.picture.trace(id, this.plane(f).size, { name: this.called(f), side: 'hostile' }, this.time, id === this.selected) ?? []; }); }
}
