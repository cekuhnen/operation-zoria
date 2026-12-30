import type { Flight } from './flight';
import { DEFENCE, GroundFire, type Post } from './groundFire';
import type { Fix, Other } from './intercept';
import { type Vec3, clamp, len, norm, scale, v3 } from './math';
import { type Friend, type Group, type Orders, PAIR, TYPES } from './pair';

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

/** A mission against several radars, of which one at a time guides missiles. Two jets from another airfield may help you with them. */
export abstract class Allied extends GroundFire {
  protected guests: Group<Orders> | null = null;
  /** Missiles fired at the other group. */
  aimedAtPair = 0;
  private active = -1;
  private turn = 0;
  private seesPair: Friend | null = null;
  private aimedPair = 0;
  private lostPair = 0;
  private shotsOfPair = 0;

  /** Radars that guide missiles now. */
  abstract get up(): Post[];
  /** The working radar that has somebody in view, else the nearest. */
  protected get eye(): Post | undefined { const up = this.up; return up.find(t => t.id === this.active) ?? up[0]; }
  protected choose(s: Flight, dt: number) {
    this.turn -= dt;
    if (this.turn > 0) return;
    this.turn = 0.2;
    const near = [...this.up].sort((a, b) => len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos))), two = this.wing?.engaged ? this.wing : null;
    const you = (r: Post) => !s.onGround && this.spots(r, s.pos), sees = (r: Post) => you(r) || !!two && this.spots(r, two.pos);
    const of = (r: Post) => this.silent ? undefined : this.guests?.jets.find(j => j.flying && this.spots(r, j.pos, j.shown > 0 ? j.squad.open : j.squad.hidden));
    // The one that guides a missile stays with it for as long as it sees anything.
    const guided = this.missiles.some(m => !m.spent && m.target >= 0), now = near.find(r => r.id === this.active);
    const eye = now && guided && (sees(now) || of(now)) ? now : near.find(you) ?? near.find(sees) ?? near.find(r => of(r)) ?? near[0];
    if (eye && eye.id !== this.active) { this.active = eye.id; if (!guided) this.aimed = 0; }
    this.seesPair = eye ? of(eye) ?? null : null;
  }

  /** The other group flies on, and the radars work against it by the same rules as against you. You and Two draw their fire first. */
  protected assist(s: Flight, site: Vec3, dt: number) {
    const g = this.guests;
    if (!g) return;
    const r = this.eye, j = this.seesPair?.flying ? this.seesPair : null, flying = this.missiles.filter(m => !m.spent && m.target >= 0 && !m.own?.heat);
    this.lostPair = j ? 0 : this.lostPair + dt;
    if (this.lostPair > DEFENCE.forget) for (const m of flying) if (m.target > 1) m.target = -1;
    const d = r && j ? len(sub(j.pos, r.pos)) : Infinity;
    this.aimedPair = r && j && !(this.sees && len(sub(s.pos, r.pos)) < DEFENCE.range) && d < DEFENCE.range && d > DEFENCE.near && this.reload <= 0 && this.shots > 0 && !flying.length ? this.aimedPair + dt / this.skill.aiming : 0;
    if (r && j && this.aimedPair >= 1) {
      this.aimedPair = 0;
      this.reload = DEFENCE.reload;
      this.shots--;
      this.aimedAtPair++;
      this.launchAtYou(add(r.pos, v3(0, 3, 0)), scale(norm(add(scale(sub(j.pos, r.pos), 1 / d), v3(0, 0.5, 0))), 90), j.mark);
      g.say(`Missile on ${j.name}, breaking`, true);
    }
    const two = this.wing && !this.wing.down ? [{ who: this.wing, radius: 60 }] : [];
    g.step(s, { site, radars: this.up, clear: [{ who: s, radius: 80 }, ...two], fire: (q, at) => this.hunter(q, at), ...this.further }, dt);
  }
  /** Whatever else this group has to know. */
  protected get further(): Partial<Orders> { return {}; }
  /** One of them launches. Its hunter remembers a silent radar better than yours. */
  private hunter(j: Friend, at: Post) {
    const f = norm(j.vel), m = { id: 700 + this.shotsOfPair++, age: 0, target: at.id, spent: false, kind: 'arm' as const, trail: [], wing: true, pair: true, pos: add(j.pos, v3(0, -2, 0)), vel: add(j.vel, scale(f, 25)) };
    this.weapons.flying.push(m);
    this.sure.set(m.id, this.roll() < clamp(this.skill.hunter + PAIR.better, 0, 1));
    return m;
  }

  /** The player has not chosen a target, and the other group is still waiting: STEER leads to it. */
  awaits(picked: boolean) { const g = this.guests; return !picked && !!g && (g.stage === 'inbound' || g.stage === 'wait') && g.able.length > 0; }
  /** The other group on the displays. */
  protected friends(s: Flight) { return this.guests ? shown(this.guests.jets, s) : []; }
  protected get tryst(): Fix { return { source: 'FLY TO', name: 'MEET', pos: { ...this.guests!.meet }, vel: v3() }; }
}

/** The jets of a group on the displays: from further than `apart` metres, as one symbol. */
export function shown(jets: Friend[], s: Flight, apart = 6000, trouble = false): Other[] {
  const up = jets.filter(j => j.flying), lead = up[0], far = up.length > 1 && len(sub(lead.pos, s.pos)) > apart && len(sub(lead.pos, up[1].pos)) < 4000;
  return (far ? [lead] : up).map(j => ({ pos: j.pos, vel: j.vel, name: far ? `${j.squad.name.toUpperCase()} 2x` : j.name.toUpperCase(), type: TYPES[j.squad.kind], side: 'friend' as const, ...(trouble ? { trouble } : {}) }));
}
