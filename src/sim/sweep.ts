import { type Bandit, climbNeeded, flyTowards, noseOf } from './bandit';
import { DUEL } from './duel';
import { type Vec3, clamp, dot, len, norm, scale, v3 } from './math';
import { type Chase, Cover, type Friend, type Squad } from './pair';
import { clearLine } from './radar';
import { GUN } from './weapons';

const G = 9.81;
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

export const SWEEP = {
  /** From how far each fires on the way in, and how near the fight becomes a dogfight. It ends beyond `apart`. */ fire: 21000, near: 11000, apart: 17000, speed: 290,
  /** The hardest an F-35 turns here, in G. */ pull: 8, /** Its aiming error in radians. */ aim: 0.005, /** Seconds between two bursts. */ gap: 1.4, /** Seconds each lasts. */ burst: 0.85,
  /** Rounds in its cannon. The real one carries about 180. */ rounds: 180,
  /** One missile on the way in, the others only from close behind: from how near to how far, seconds to aim, and seconds between two. */ missile: { min: 900, max: 5000, cone: 0.3, lock: 2.2, rest: 18 },
  /** No head-on shots with the cannon: the other one must fly away at least this much, as the cosine of an angle. */ behindOnly: 0,
  /** A fighter this near behind one of them makes it break off its own attack. */ behind: 2200,
  /** How far from the meeting point they go. */ reach: 95000,
};
const K = SWEEP;

/** What they need to know who go ahead and fight close in. */
export interface Brawl extends Chase { /** One round leaves the barrel. */ round(jet: Friend, pos: Vec3, vel: Vec3): void; roll(): number; /** Where they would rather fly, if the fight has a place of its own. */ herd(pos: Vec3, want: Vec3): Vec3; /** How much worse than usual they aim, where a fight should last. */ wild?: number }
/** What one of the two pilots has in mind. */
interface Mind { foe: number; plan: 'attack' | 'break' | 'extend' | 'evade'; until: number; side: number; look: number; climb: number; burst: number; owed: number; next: number; wobble: Vec3; lock: number; rest: number; rounds: number }
const mind = (i: number): Mind => ({ foe: -1, plan: 'attack', until: 0, side: i ? -1 : 1, look: 0, climb: -Infinity, burst: 0, owed: 0, next: 0, wobble: v3(), lock: 0, rest: 0, rounds: K.rounds });

/**
 * Two jets that go ahead of you and fight the enemy's fighters close in. Missiles from far away only open the fight, because both sides see
 * them coming. After that they turn, chase and use their cannon, by the same rules of flight as every fighter: hard turns cost speed.
 */
export class Sweep extends Cover {
  readonly minds: [Mind, Mind] = [mind(0), mind(1)];
  /** They have met the enemy's fighters. */ merged = false;
  private clock = 0;

  constructor(squad: Squad, meet: Vec3, way: Vec3, due: number, first: number) { super(squad, meet, way, due, first); }
  /** Can this one still hurt anybody? */
  private armed(j: Friend) { return j.weapons > 0 || this.minds[j.id].rounds >= 15; }
  /** In a turning fight at this moment. */
  get fighting() { return this.jets.some(j => j.able && !!j.body); }

  protected review(o: Chase) {
    for (const j of this.able) if (!this.armed(j) && !j.shot && !j.body) {
      j.hurt = true;
      this.say(`${j.name} has nothing left to fire. Going home`, true);
    }
    if (this.merged || !this.fighting) return;
    this.merged = true;
    this.say(`We are in a dogfight with ${o.foes.length === 1 ? 'one fighter' : `${o.foes.length} fighters`}`, true);
  }

  /** Hard turns belong to the fight: not to the way there, the waiting or the way home. */
  protected cruising(j: Friend, o: Chase) {
    return this.stage === 'inbound' || this.stage === 'wait' || !j.hurt && !o.foes.some(f => len(sub(f.pos, j.pos)) < K.fire);
  }

  /** On the way in: one missile each from far away, and straight on. Without fighters in reach they wait at the meeting point. */
  protected attack(j: Friend, o: Chase, to: (spot: Vec3, speed?: number) => void, circle: (at: Vec3, r: number) => void, dt: number) {
    const t = this.choose(j, o);
    if (!t) { j.lock = 0; circle(this.meet, 4000); return; }
    const d = sub(t.pos, j.pos), range = len(d);
    to(add(t.pos, scale(t.vel, Math.min(range / 600, 20))), K.speed);
    j.lock = j.weapons === this.squad.load && !j.shot && range < K.fire && dot(norm(j.vel), d) / range > 0.85 ? j.lock + dt : 0;
    if (j.lock < 3) return;
    this.launch(j, o, t);
  }
  private launch(j: Friend, o: Chase, t: Chase['foes'][number]) {
    j.lock = this.minds[j.id].lock = 0;
    j.weapons--;
    this.minds[j.id].rest = this.clock + K.missile.rest;
    j.shot = { missile: o.fire(j, t), at: t };
    this.say('Missile away');
  }

  /** Stay with one fighter, take another one than your partner, and help the partner who has one behind it. */
  private choose(j: Friend, o: Chase) {
    const k = this.minds[j.id], mate = this.jets[1 - j.id], other = this.minds[1 - j.id], far = (f: { pos: Vec3 }) => len(sub(f.pos, j.pos));
    const chasing = mate.able && mate.body ? this.tail(mate, o) : undefined;
    const cost = (f: Chase['foes'][number]) => far(f) * (f.id === k.foe ? 0.6 : 1) * (mate.able && f.id === other.foe && o.foes.length > 1 ? 1.8 : 1) * (f === chasing ? 0.4 : 1);
    const t = [...o.foes].sort((a, b) => cost(a) - cost(b))[0];
    k.foe = t?.id ?? -1;
    return t;
  }
  /** Whoever sits behind this one, with its nose on it. */
  private tail(j: Friend, o: Chase) {
    const f = norm(j.vel);
    return o.foes.find(q => { const r = sub(j.pos, q.pos), l = len(r) || 1; return l < K.behind && dot(norm(q.vel), r) / l > 0.9 && dot(f, r) / l > 0.3; });
  }

  protected close(j: Friend, task: Chase, near: { who: { pos: Vec3; vel: Vec3 }; radius: number }[], dt: number): boolean {
    if (j === this.jets.find(q => q.flying)) this.clock += dt;
    const o = task as Brawl, k = this.minds[j.id], t = this.stage === 'attack' && j.able && this.armed(j) ? this.choose(j, o) : undefined, away = t ? len(sub(t.pos, j.pos)) : Infinity;
    if (!t || away > (j.body ? K.apart : K.near)) { j.body = null; k.burst = 0; return false; }
    const b = j.body ??= this.enter(j), to = sub(t.pos, j.pos), d = len(to) || 1, los = scale(to, 1 / d), f = norm(j.vel), speed = len(j.vel), chaser = j.evading, behind = this.tail(j, o);
    if (chaser) { if (k.plan !== 'evade') { const c = sub(chaser.pos, j.pos); k.side = -c.z * f.x + c.x * f.z >= 0 ? 1 : -1; } k.plan = 'evade'; k.until = this.clock + 0.5; }
    else if (this.clock > k.until || k.plan === 'evade') {
      const was = k.plan;
      k.plan = behind && was !== 'break' ? 'break' : speed < 125 || d < 260 || behind && was === 'break' ? 'extend' : 'attack';
      if (k.plan !== was) k.side = -k.side;
      k.until = this.clock + (k.plan === 'break' ? 5 : k.plan === 'extend' ? 4 : 0.6);
    }
    let want: Vec3, pull = K.pull;
    b.throttle = 1; b.brake = false;
    if (k.plan === 'evade') {
      // Across its way and down first, and hard towards it at the last moment.
      const in_ = norm(sub(chaser!.pos, j.pos)), flat = norm(v3(in_.x, 0, in_.z)), across = v3(-flat.z * k.side, 0, flat.x * k.side), last = len(sub(chaser!.pos, j.pos)) / Math.max(100, len(chaser!.vel)) < 3;
      want = last ? add(add(scale(in_, 0.8), scale(across, 0.4)), v3(0, 0.6, 0)) : add(across, v3(0, j.pos.y > 1500 ? -0.4 : 0, 0));
      pull = 8.5;
    } else if (k.plan === 'break') { const q = norm(sub(behind?.pos ?? t.pos, j.pos)); want = add(scale(q, 0.6), v3(-q.z * k.side, -0.15, q.x * k.side)); }
    else if (k.plan === 'extend') want = v3(f.x - k.side * f.z * 0.25, clamp(-0.12 - (j.pos.y - 5000) * 1e-4, -0.3, 0), f.z + k.side * f.x * 0.25);
    else {
      // Far away cut the corner, in the middle slide in behind, close by point ahead for the cannon.
      const from = dot(norm(t.vel), los), time = d / (d < GUN.range ? GUN.speed : Math.max(speed, 200)), rel = sub(t.vel, j.vel);
      want = add(norm(d < DUEL.gun.range * 1.3 ? add(to, scale(rel, time)) : add(to, scale(t.vel, from > 0.3 ? 0.2 : Math.min(time * 0.6, 6)))), k.wobble);
      if (d < 700 && from > 0.5) { const over = speed - len(t.vel); b.throttle = clamp(0.6 - (over - 15) * 0.03, 0, 1); b.brake = over > 45; }
    }
    if (k.plan === 'extend' || k.plan === 'attack' && d > DUEL.gun.range * 1.3) want = o.herd(j.pos, norm(want));
    // Damage shows in how it flies.
    const a = j.frame, wings = Math.max(a.state('left'), a.state('right'), a.state('fuselage')), weak = a.state('hydraulics');
    pull = Math.min(pull, [9, 5.5, 3.5][wings], [9, 6, 3.5][weak]);
    b.nimble = Math.min([1, 0.7, 0.4][wings], [1, 0.8, 0.5][weak]);
    b.throttle = Math.min(b.throttle, [1, 0.61, 0.15][a.state('engine')]);
    // Nobody flies through anybody else.
    for (const { who, radius } of [{ who: t, radius: 70 }, ...near]) {
      const gap = sub(who.pos, j.pos), drift = sub(who.vel, j.vel), when = clamp(-dot(gap, drift) / (dot(drift, drift) || 1), 0, 1.6), miss = add(gap, scale(drift, when));
      if (len(gap) < 1500 && len(miss) < radius) { want = add(f, scale(len(miss) > 5 ? norm(miss) : b.up, -0.8)); pull = 7; }
    }
    if ((k.look -= dt) <= 0) { k.look = 0.1; k.climb = climbNeeded(j.pos, j.vel); }
    want = norm(want);
    if (j.pos.y > 9000) want.y = Math.min(want.y, -0.05);
    if (k.climb > want.y * speed || k.climb > j.vel.y + 40) { const y = clamp(k.climb / speed + 0.08, -0.6, 0.85), flat = norm(v3(want.x * 0.4 + f.x, 0, want.z * 0.4 + f.z)), q = Math.sqrt(1 - y * y); want = v3(flat.x * q, y, flat.z * q); pull = 8; }
    b.load = this.squad.weigh(j.weapons, j.fuel);
    b.pos = j.pos; b.vel = j.vel;
    flyTowards(b, want, pull, dt);
    j.pos = b.pos; j.vel = b.vel;
    this.shoot(j, b, k, t, o, dt);
    return true;
  }
  /** From flying in formation to flying by lift. */
  private enter(j: Friend): Bandit {
    const f = norm(j.vel), r = norm(v3(-f.z, 0, f.x)), u = v3(r.y * f.z - r.z * f.y, r.z * f.x - r.x * f.z, r.x * f.y - r.y * f.x), up = add(scale(u, Math.cos(j.bank)), scale(r, Math.sin(j.bank)));
    this.minds[j.id].plan = 'attack'; this.minds[j.id].until = 0;
    return { id: j.id, pos: j.pos, vel: j.vel, up, roll: 0, g: 1, throttle: 1, brake: false, frame: j.frame, reach: 6, gone: '' };
  }
  /** Short bursts, and a missile only when it sits behind somebody. */
  private shoot(j: Friend, b: Bandit, k: Mind, t: Chase['foes'][number], o: Brawl, dt: number) {
    const to = sub(t.pos, j.pos), d = len(to) || 1, nose = noseOf(b), g = DUEL.gun, m = K.missile, time = d / GUN.speed, calm = k.plan !== 'attack';
    const lead = norm(add(add(to, scale(sub(t.vel, j.vel), time)), v3(0, G / 2 * time * time, 0)));
    if (!calm && k.burst <= 0 && k.rounds >= 1 && this.clock > k.next && d < g.range && dot(norm(t.vel), to) / d > K.behindOnly && dot(nose, lead) > Math.cos(g.cone) && clearLine(j.pos, t.pos)) {
      const e = K.aim * 1.6 * (o.wild ?? 1);
      k.burst = K.burst; k.next = this.clock + K.gap + o.roll();
      k.wobble = v3((o.roll() - 0.5) * e, (o.roll() - 0.5) * e, (o.roll() - 0.5) * e);
    }
    if (k.burst > 0) {
      k.burst -= dt;
      for (k.owed += dt * g.perSecond; k.owed >= 1 && k.rounds >= 1; k.owed--) {
        const e = K.aim * (o.wild ?? 1), q = norm(add(add(lead, k.wobble), v3((o.roll() - 0.5) * e, (o.roll() - 0.5) * e, (o.roll() - 0.5) * e))), off = dot(q, nose);
        const dir = off >= Math.cos(g.fixed) ? q : norm(add(scale(nose, Math.cos(g.fixed)), scale(norm(sub(q, scale(nose, off))), Math.sin(g.fixed))));
        k.rounds--;
        o.round(j, add(j.pos, scale(nose, 9)), add(j.vel, scale(dir, GUN.speed)));
      }
      if (k.burst <= 0) k.wobble = v3();
    }
    const good = !calm && j.weapons > 0 && !j.shot && this.clock > k.rest && d > m.min && d < m.max && dot(nose, to) / d > Math.cos(m.cone) && dot(norm(t.vel), to) / d > 0.2 && clearLine(j.pos, t.pos);
    k.lock = good ? k.lock + dt : 0;
    if (k.lock >= m.lock) this.launch(j, o, t);
  }
}
