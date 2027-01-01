import { type Edge } from './border';
import { shown } from './allies';
import { Duel, type Fighter } from './duel';
import type { Mover } from './fighter';
import { type Flight, axes, createFlight } from './flight';
import { IDENTITY } from './identity';
import type { Other } from './intercept';
import { type Quat, type Vec3, len, norm, scale, v3 } from './math';
import { type Chase, Cover, FIRST_MARK, type Friend, type Squad } from './pair';
import { clearLine } from './radar';
import type { Brawl } from './sweep';
import type { Voice } from './radio';
import { type Json, type Loss, type Shared, flat as three, numbers, packFrame, round, towards, vec, wearFrame, word } from './shared';
import { type Bullet, GUN, type Missile, closestPass, passing } from './weapons';

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
/** Your own air defence on the ground, with few missiles. */
export interface Battery { pos: Vec3; left: number; ready: number }

/** A fight against bombers in which two jets from another field take on the fighters, and an air defence battery on the ground helps with its last missiles. */
export abstract class Joint extends Duel {
  readonly calls: { from?: Voice; text: string; urgent: boolean; /** Meant for you alone, not for the other player. */ own?: true }[] = [];
  /** The pair you meet. */ cover!: Cover;
  /** Every pair in this mission, the one you meet first. */
  readonly covers: Cover[] = [];
  battery!: Battery;
  /** Every jet of the pairs as the enemy's fighters see it, in the order of `mates`. */
  private readonly bodies: Flight[] = [];
  private shots = 0;
  /** Cannon rounds of the pairs. */
  readonly rounds: (Bullet & { squad: string })[] = [];
  /** The pilot has chosen a target, so nobody leads you to the meeting point any more. */
  protected picked = false;

  protected get parties() { return this.covers ?? []; }
  /** Every jet of every pair. */
  private get mates() { return this.covers.flatMap(g => g.jets.map(j => ({ g, j }))); }
  /** Where the two come from, and seconds until they are at the meeting point. Call it once for each pair. */
  protected join(squad: Squad, meet: Vec3, way: Vec3, due: number, edge: Pick<Edge, 'jets'>, /** What kind of pair. */ Kind: typeof Cover = Cover) {
    const g = new Kind(squad, meet, norm(way), due, FIRST_MARK + this.bodies.length);
    if (edge.jets !== undefined) g.short(edge.jets);
    this.covers.push(g);
    this.guests = this.cover = this.covers[0];
    for (const _ of g.jets) this.bodies.push(createFlight('air'));
    return g;
  }
  /** Once the chosen target is gone, the meeting point counts again. */
  protected select(i: number) { if (this.picked && !this.flying()[this.selected]) this.picked = false; super.select(i); }
  next(s?: Flight) { super.next(s); this.picked = true; }
  pick(i: number) { const ok = super.pick(i); if (ok) this.picked = true; return ok; }
  /** Whoever fires at a target has chosen it. */
  launch(s: Flight) { const no = super.launch(s); if (!no) this.picked = true; return no; }
  /** The two share what their radars and cameras read. */
  protected get spotters() { return [...super.spotters, ...(this.covers ? this.mates : []).filter(({ j }) => j.flying).map(({ g, j }) => ({ who: g.squad.name, pos: j.pos, reach: IDENTITY.radar }))]; }
  /** They are on their way to the meeting point, or wait there. */
  protected get awaited() { const g = this.cover; return !this.picked && (g.stage === 'inbound' || g.stage === 'wait') && g.able.length > 0; }

  /** Do these two fight each other? Where every pair has its own part of the sky, not everybody does. */
  protected meets(_b: Fighter, _g: Cover) { return true; }
  protected prey(b: Fighter, s: Flight): Flight {
    const own = super.prey(b, s);
    if (this.shadow || own !== s && !this.wingOf(own)?.human || !this.cover) return own;
    // Whoever is nearer: you, or a jet of one of the pairs.
    const near = this.mates.flatMap(({ g, j }, i) => j.able && g.stage === 'attack' && this.meets(b, g) ? [this.bodies[i]] : []).sort((p, q) => len(sub(p.pos, b.pos)) - len(sub(q.pos, b.pos)))[0];
    return near && len(sub(near.pos, b.pos)) < Math.min(22000, len(sub(own.pos, b.pos))) ? near : own;
  }
  protected markOf(s: Flight) { const i = this.bodies?.indexOf(s) ?? -1; return i >= 0 ? this.mates[i].j.mark : super.markOf(s); }
  protected bodyOf(mark: number, s: Flight) { const i = mark < FIRST_MARK ? -1 : this.mates.findIndex(q => q.j.mark === mark); return this.bodies?.[i] ?? super.bodyOf(mark, s); }
  protected guest(s: Flight) { return this.bodies?.includes(s) ?? false; }
  protected presses(b: Fighter, s: Flight) { return this.bodies.includes(s) || super.presses(b, s) || this.fighters.some(o => o !== b && !o.gone && this.at && this.prey(o, this.at) !== this.at); }

  /** How much worse than usual the pairs aim. */
  protected wild(_g: Cover) { return 1; }
  /** A missile that is not yours. */
  private ours(pos: Vec3, vel: Vec3, target: number, more: Partial<Missile>) {
    const m: Missile = { id: 700 + this.shots++, age: 0, target, spent: false, kind: 'rdr', trail: [], wing: true, pos, vel, ...more };
    this.weapons.flying.push(m);
    return m;
  }
  /** The battery fires at the first of these that it can see, given by their numbers among the contacts. */
  protected defence(dt: number, reach: { range: number; low: number; rest: number }, at: { n: number; pos: Vec3 }[], text: string) {
    const b = this.battery;
    if ((b.ready -= dt) > 0 || !b.left) return;
    const t = at.find(f => len(sub(f.pos, b.pos)) < reach.range && f.pos.y - b.pos.y > reach.low && clearLine(add(b.pos, v3(0, 5, 0)), f.pos));
    if (!t) return;
    b.left--;
    b.ready = reach.rest;
    this.ours(add(b.pos, v3(0, 5, 0)), scale(norm(add(norm(sub(t.pos, b.pos)), v3(0, 0.5, 0))), 90), t.n, { post: true, from: { ...b.pos } });
    this.calls.push({ text: `${text}${b.left ? '' : '. That was its last missile'}`, urgent: true });
  }
  /** Where the two are, for the fighters that look for them, and their own fire at those. */
  protected escorted(dt: number) {
    const { mates } = this;
    this.mirror();
    for (const { g, j } of mates) if (j.flying && g.stage === 'attack') this.dart(j, dt, j.mark);
  }
  private mirror() { this.mates.forEach(({ j }, i) => Object.assign(this.bodies[i], { pos: { ...j.pos }, vel: { ...j.vel }, att: j.att, onGround: false })); }
  /** Their rounds fly on, and hurt the enemy's fighters. */
  private volley(dt: number) {
    for (const r of this.rounds) {
      r.age += dt;
      r.vel.y -= 9.81 * dt;
      r.pos = add(r.pos, scale(r.vel, dt));
      const b = this.shadow ? null : this.fighters.find(f => !f.gone && closestPass(r, f, dt) < f.reach);
      if (!b) continue;
      this.wound({ target: b.id, by: 'gun', wing: true, pair: true, squad: r.squad, pos: { ...b.pos }, off: passing(r, b, dt), way: sub(r.vel, b.vel) });
      r.age = Infinity;
    }
    for (let i = this.rounds.length - 1; i >= 0; i--) if (this.rounds[i].age > GUN.life) this.rounds.splice(i, 1);
  }
  /** The nearest jet of the pairs that is fighting, as the enemy sees it. */
  protected bodyNear(b: Fighter, most: number): Flight | null {
    let best: Flight | null = null;
    this.mates.forEach(({ g, j }, i) => { const d = len(sub(j.pos, b.pos)); if (j.able && g.stage === 'attack' && this.meets(b, g) && d < most) { most = d; best = this.bodies[i]; } });
    return best;
  }
  /** One pair flies on. Each has its own site, its own fighters to look after, and its own voice. */
  protected accompany(s: Flight, site: Vec3, foes: Chase['foes'], dt: number, g = this.cover, look: Vec3 | null = null) {
    const two = this.flock.map(w => ({ who: w as Mover, radius: 60 })), rest = this.mates.filter(q => q.g !== g && q.j.flying).map(q => ({ who: q.j as Mover, radius: 60 }));
    g.step(s, { site, foes, look, clear: [{ who: s, radius: 80 }, ...two, ...rest], fire: (j, at) => this.ours(add(j.pos, v3(0, -2, 0)), add(j.vel, scale(norm(j.vel), 25)), at.id, { pair: true, squad: g.squad.name }),
      round: (_j: Friend, pos: Vec3, vel: Vec3) => { this.rounds.push({ pos, vel, age: 0, squad: g.squad.name }); }, roll: () => this.roll(), herd: (pos: Vec3, want: Vec3) => this.herd(pos, want, undefined, g), wild: this.wild(g) } as Brawl, dt);
    if (g === this.cover && this.rounds.length) this.volley(dt);
    for (const c of g.calls.splice(0)) this.calls.push({ from: g.squad.voice, ...c });
  }
  // Two players: the pairs
  motions(): Json[] { return [...super.motions(), this.mates.map(({ j }) => j.flying ? [...three(j.pos), ...three(j.vel), round(j.att.x, 3), round(j.att.y, 3), round(j.att.z, 3), round(j.att.w, 3), +(j.body !== null)] : null)]; }
  moved(x: Json[], at: number, late: number, mark: (n: number) => number) {
    super.moved(x, at, late, mark);
    const list = x[2];
    if (Array.isArray(list)) this.mates.forEach(({ j }, i) => {
      const n = numbers(list[i], 11);
      if (!n || !j.flying) return;
      this.route(`friend${i}`).report(vec(n), vec(n, 3), at, late);
      this.poses[i] = { x: n[6], y: n[7], z: n[8], w: n[9] || 1e-6 };
    });
  }
  private readonly poses: Quat[] = [];
  protected carryOn(dt: number) {
    super.carryOn(dt);
    this.mates.forEach(({ j }, i) => {
      if (!j.flying || !this.poses[i]) return;
      Object.assign(j, this.route(`friend${i}`).step(dt));
      j.posed = towards(j.posed ?? this.poses[i], this.poses[i], 1 - Math.exp(-dt / 0.09));
      this.stream(`${j.squad.key}${j.id}`, j.frame, j.pos, j.att, dt);
    });
    this.mirror();
    if (this.rounds.length) this.volley(dt);
  }
  facts(): Shared {
    const all = super.facts();
    this.covers.forEach((g, i) => all.set(`pair${i}`, [g.stage, g.stage === 'inbound' ? Math.round(g.due) : 0, g.stage === 'wait' ? Math.round(g.waited) : 0, g.met, g.sent]));
    this.mates.forEach(({ j }, i) => all.set(`friend${i}`, [j.weapons, j.hurt, j.away, Math.round(j.fuel / 200) * 200, packFrame(j.frame)]));
    all.set('battery', this.battery ? [this.battery.left] : []);
    return all;
  }
  fact(name: string, x: Json) {
    super.fact(name, x);
    if (!Array.isArray(x)) return;
    const [, kind, no] = /^([a-z]+)(\d*)$/.exec(name) ?? [], g = this.covers[Number(no || -1)], j = this.mates[Number(no || -1)]?.j;
    if (kind === 'pair' && g) {
      g.stage = word(x[0], ['inbound', 'wait', 'attack', 'watch', 'home'] as const);
      const n = numbers([x[1], x[2], x[4]], 3);
      if (n) [g.due, g.waited, g.sent] = n;
      g.met = x[3] === true;
    } else if (kind === 'friend' && j) {
      const n = numbers([x[0], x[3]], 2);
      if (n) [j.weapons, j.fuel] = n;
      j.hurt = x[1] === true; j.away ||= x[2] === true;
      wearFrame(j.frame, x[4]);
    } else if (kind === 'battery') { const n = numbers(x, 1); if (n) this.battery.left = n[0]; }
  }
  lostElsewhere(l: Loss) {
    if (l.what !== 'friend') { super.lostElsewhere(l); return; }
    const j = this.mates[l.i]?.j;
    if (!j || j.lost) return;
    j.lost = true;
    this.wreck(`${j.squad.key}${j.id}`, j.squad.kind, j.frame, j, j.frame.lost ? 'break' : 'blast', 20);
    this.log.push(`${j.name} was shot down. Its pilot ejected`);
  }
  protected fellFriend(j: Friend) { this.link?.lost({ what: 'friend', i: this.mates.findIndex(q => q.j === j), how: 'break' }); }
  inherit() {
    super.inherit();
    // They fly on as they lay in the air.
    for (const { j } of this.mates) if (j.posed) { const { right, up } = axes(j.posed); j.posed = null; j.bank = Math.max(-1.4, Math.min(1.4, Math.atan2(-right.y, Math.max(0.05, up.y)))); }
  }

  prepare(seconds: number) { super.prepare(seconds); for (const g of this.covers) g.prepare(seconds); }
  others(s: Flight): Other[] { return [...super.others(s), ...this.covers.flatMap(g => this.symbols(g, s))]; }
  /** One pair on the displays. */
  protected symbols(g: Cover, s: Flight) { return shown(g.jets, s); }
}
