import { type Edge, BorderRaid, type Mark, type Spot, big, clock, count, sub, radarsLeft } from './border';
import type { Flight } from './flight';
import type { Fix, Other } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, len, norm, scale, v3 } from './math';
import { Pair, YAVIR } from './pair';
import { sourceOf } from './radar';
import { Scramble } from './scramble';
import { block } from './solid';
import { groundHeight } from './terrain';
import { escape, said } from './underFire';
import type { Hit, Target } from './weapons';
import type { Hunt } from './wingman';

const DEG = Math.PI / 180;
/** Real level fields north of the border, 1.9 km or more from the nearest mapped house. No airfield stands there: it is invented. `turn`: degrees of the runway from north. */
export const FIELDS: { at: Spot; turn: number; radars: Spot[]; /** Where you meet the MiG-29s: on your own side, out of every radar's reach. */ meet: Spot }[] = [
  { at: [42600, -40900], turn: 60, meet: [24000, -18500], radars: [[46850, -35150], [39350, -37900], [34350, -39650], [45100, -39900], [35350, -36650]] },
  { at: [21900, -50200], turn: 135, meet: [11500, -25500], radars: [[21400, -57450], [27400, -55950], [17900, -57450], [15400, -55450], [24650, -54700]] },
  { at: [25500, -48100], turn: 120, meet: [13000, -23500], radars: [[27250, -56100], [24000, -56350], [31000, -41850], [23250, -40100], [19500, -51100]] },
];
/** The runway, and where things stand on the field: metres along the runway from its middle, and to the side. */
export const PLAN = { long: 1800, wide: 46, taxi: 105, apron: { side: 175, gap: 92, deep: 95 }, fuel: 236, ready: [-700, -655], aim: -150, tower: [538, 165], /** Along, to the side, half width, half depth. */ sheds: [[-538, 230, 9, 14], [-120, 330, 8, 20], [60, 335, 7, 12], [180, 322, 10, 9]] };
/** `parked`: real bombers, `mock`: wooden ones between them, `need`: how many must burn. `time`: seconds until they leave for their attack; after the alarm at most `hurry`. `scramble`: seconds from the alarm until the first fighter rolls. */
export const FIELD_LEVELS: Record<Level, { parked: number; mock: number; need: number; radars: number; guns: number; time: number; hurry: number; scramble: number }> = {
  cadet: { parked: 4, mock: 0, need: 3, radars: 1, guns: 1, time: 1020, hurry: 420, scramble: 170 },
  pilot: { parked: 5, mock: 2, need: 4, radars: 2, guns: 2, time: 900, hurry: 340, scramble: 120 },
  veteran: { parked: 5, mock: 3, need: 5, radars: 3, guns: 3, time: 810, hurry: 280, scramble: 85 },
};
/** The same at a place that earlier days of a campaign have changed. */
export function fieldRules(level: Level, edge?: Edge) {
  const base = FIELD_LEVELS[level], late = edge?.deaf ? 80 : 0, parked = Math.max(1, Math.min(base.parked, edge?.bombers ?? base.parked));
  return { ...base, parked, need: Math.min(base.need, parked), radars: radarsLeft(base.radars, edge), hurry: base.hurry + late, scramble: base.scramble + late };
}
/** Seconds a radar must follow you before they sound the alarm, seconds between two fighters, how they speed up on the runway, and what a hole in it costs the bombers. */
export const ALARM = { seen: 5, apart: 9, push: 5.5, off: 88, repair: 240, /** Without their tower the fighters start this much later. */ silent: 45 };
/** Burning fuel reaches this far. */
const FIRE = 105;

/**
 * An airfield with bombers that are about to leave. Two MiG-29s from another field take the radars, you and Two take the bombers.
 * Some of the parked jets are made of wood. The alarm brings two fighters into the air, unless you burn them first or cut the runway.
 */
export class Airfield extends BorderRaid {
  readonly rules: (typeof FIELD_LEVELS)[Level];
  readonly site: Vec3;
  /** Radians clockwise from north, along the runway. */
  readonly lie: number;
  readonly scramble: Scramble;
  /** When they sounded the alarm, or null. */
  alarm: number | null = null;
  /** Fighters that got into the air. */
  started = 0;
  private followed = 0;
  private readonly first: number;
  private fuses: { id: number; at: number }[] = [];
  private runs: { id: number; speed: number }[] = [];

  constructor(seed: number, load: Loadout = loadout(4, false, 'gbu'), level: Level = 'pilot', edge: Edge = {}) {
    super(seed, load, level, 'ag', edge);
    const r = this.rules = fieldRules(level, edge), place = FIELDS[Math.floor(this.roll() * FIELDS.length)], [cx, cz] = place.at;
    this.left = r.time;
    this.lie = (place.turn + (this.roll() < 0.5 ? 180 : 0)) * DEG;
    this.site = v3(cx, groundHeight(cx, cz), cz);
    const n = r.parked + r.mock, wood = new Set(this.shuffled(Array.from({ length: n }, (_, i) => i)).slice(0, r.mock)), known = !r.mock;
    // In a row on the apron, noses to the runway.
    for (let i = 0; i < n; i++) this.put(wood.has(i) ? 'mock' : 'bomber', this.on((i - (n - 1) / 2) * PLAN.apron.gap, PLAN.apron.side), this.lie - Math.PI / 2, known);
    // The fuel stands behind two of them.
    this.put('fuel', this.on((Math.floor(this.roll() * (n - 1)) - (n - 2) / 2) * PLAN.apron.gap, PLAN.fuel), this.lie);
    this.put('runway', this.on(PLAN.aim, 0), this.lie);
    this.first = this.targets.length;
    for (let i = 0; i < this.skill.foes; i++) this.put('alert', this.on(PLAN.ready[i], i ? 11 : -11), this.lie);
    for (let i = 0; i < r.guns; i++) this.put('gun', this.on([420, -430, 40][i], [215, 200, -170][i]));
    for (const p of this.shuffled(place.radars).slice(0, r.radars)) this.put('radar', p);
    this.put('tower', this.on(PLAN.tower[0], PLAN.tower[1]), this.lie - Math.PI / 2);
    const y = (p: Spot) => v3(p[0], groundHeight(p[0], p[1]), p[1]), turn = this.lie - Math.PI / 2;
    for (const [a, r, w, d] of PLAN.sheds) this.structures.add('shed', y(this.on(a, r)), [block(0, 0, w, d, -1, 5)], 0.03, 'wall', false, turn);
    for (const a of [-448, 448]) this.structures.add('shelter', y(this.on(a, PLAN.apron.side + 20)), [block(0, 0, 13, 15, -1, 4.5), block(0, 0, 8.5, 15, 4.5, 7.5)], 0, 'earth', false, turn);
    // As drawn: one behind the apron for each second place.
    for (let k = -3; k < 3; k++) { const p = y(this.on(k * PLAN.apron.gap + 34, PLAN.apron.side + 34)); this.structures.lorry(v3(p.x, p.y + 0.6, p.z), turn - k * 0.4, 'fuel', false); }
    this.scramble = new Scramble(this, this.targets.length, this.site, seed, load, level, (pos, vel, target, own) => this.launchAtYou(pos, vel, target, own));
    const meet = v3(place.meet[0], 2600, place.meet[1]);
    this.guests = new Pair(YAVIR, meet, norm(v3(0.62, 0, -0.78)), 165 + Math.hypot(meet.x, meet.z) / 210);
    if (edge.jets !== undefined) this.guests.short(edge.jets);
  }
  /** A place on the airfield. */
  on(along: number, side: number): Spot { const s = Math.sin(this.lie), c = Math.cos(this.lie); return [this.site?.x + along * s + side * c, this.site?.z - along * c + side * s]; }
  get pair() { return this.guests as Pair; }
  prepare(seconds: number) { super.prepare(seconds); this.pair.prepare(seconds); }
  protected get centre() { return this.site; }

  // ---- What stands there ----
  protected wanted(t: Mark) { return t.what === 'bomber' && this.there(t); }
  /** Bombers burnt, and bombers still to burn. */
  get burnt() { return this.targets.filter(t => t.what === 'bomber' && t.gone).length; }
  get toGo() { return Math.max(0, this.rules.need - this.burnt); }
  get cut() { return this.targets.some(t => t.what === 'runway' && t.gone); }
  /** Nobody in the tower tells them when to start. */
  get silent() { return this.targets.some(t => t.what === 'tower' && t.gone); }
  get alerts() { return this.targets.filter(t => t.what === 'alert'); }
  protected label(t: Mark) { return t.known ? t.what === 'mock' ? 'WOOD' : super.label(t) : 'JET'; }
  protected long(t: Mark) { return t.known ? super.long(t) : 'Parked jet'; }
  protected get idle() { return 'Some of those jets are made of wood. Look at them first. Staying with you'; }
  protected recognise(t: Mark) {
    t.known = true;
    const left = this.targets.filter(q => this.maybe(q)).length;
    this.news = t.what === 'mock' ? 'Flat sides and no wheels: this one is made of wood' : `Wheels, and bombs under its wings: this one is real${left ? '' : '. You have seen them all'}`;
    if (t.id === this.selected && t.what === 'mock') this.picked = false;
  }
  /** Two has only two missiles, and keeps them for the jets. */
  protected free(t: Mark) { return t.what !== 'gun' && t.what !== 'tower' && super.free(t); }
  /** The radars belong to the MiG-29s for as long as they work on them. */
  get hunt(): Hunt {
    const h = super.hunt, theirs = this.pair.working && this.up.length > 0;
    return theirs ? { ...h, targets: h.targets.map((t, i) => this.targets[i]?.radar ? null : t), none: 'The radars belong to Yavir. Staying with you' } : h;
  }

  // ---- What happens ----
  protected events(s: Flight, dt: number) {
    for (const f of this.fuses.splice(0)) { if (this.time < f.at) this.fuses.push(f); else if (!this.targets[f.id].gone && !this.targets[f.id].away) this.lose(this.targets[f.id], 'the burning fuel'); }
    this.boom.splice(0).forEach(p => this.shockwave(s, p, 330));
    this.followed = this.sees ? this.followed + dt : Math.max(0, this.followed - dt * 0.5);
    if (this.alarm === null && (this.followed > ALARM.seen || this.targets.some(t => t.gone))) {
      this.alarm = this.time;
      this.left = Math.min(this.left, this.rules.hurry);
      this.log.push('The airfield sounded the alarm');
      this.calls.push({ text: `They have sounded the alarm. The bombers leave in ${Math.round(this.left / 60)} minutes${this.alerts.some(t => this.there(t)) ? `, and their fighters start sooner` : ''}`, urgent: true });
    }
    if (this.alarm !== null) this.taxi(dt);
    this.scramble.run(s, dt);
  }
  private boom: Vec3[] = [];
  /** The fighters start their engines, roll and take off one after the other. */
  private taxi(dt: number) {
    const way = v3(Math.sin(this.lie), 0, -Math.cos(this.lie));
    this.alerts.forEach((t, i) => {
      if (!this.there(t) || this.time < this.alarm! + this.rules.scramble + (this.silent ? ALARM.silent : 0) + i * ALARM.apart) return;
      let r = this.runs.find(q => q.id === t.id);
      if (this.cut) { t.vel = v3(); if (r) r.speed = 0; return; }
      if (!r) { this.runs.push(r = { id: t.id, speed: 0 }); if (!i) this.calls.push({ text: 'Their fighters are rolling', urgent: true }); }
      r.speed += ALARM.push * dt;
      t.vel = scale(way, r.speed);
      const x = t.pos.x + t.vel.x * dt, z = t.pos.z + t.vel.z * dt;
      t.pos = v3(x, groundHeight(x, z) + 2.4, z);
      if (r.speed < ALARM.off) return;
      t.away = true;
      this.started++;
      this.scramble.off(t.id - this.first, t.pos, t.vel);
      this.log.push('A fighter took off from the airfield');
      this.calls.push({ text: 'An Su-35 is in the air', urgent: true });
    });
  }
  protected wound(h: Hit) { if (h.target >= this.targets.length) this.scramble.take(h); else super.wound(h); }
  protected after(t: Mark, name: string) {
    if (t.what === 'mock') { this.wasted++; t.known = true; return 'That one was made of wood'; }
    if (t.what === 'fuel') {
      this.boom.push({ ...t.pos });
      for (const q of this.targets) if (!q.gone && q !== t && len(sub(q.pos, t.pos)) < FIRE) this.fuses.push({ id: q.id, at: this.time + 1.5 + this.roll() * 4 });
      return 'The fuel is burning, and it is spreading to the jets beside it';
    }
    if (t.what === 'runway') { this.left += ALARM.repair; return 'There is a hole in the runway. Nobody takes off until it is filled'; }
    if (t.what === 'tower') return this.alerts.some(q => this.there(q)) ? 'Their control tower is wrecked. Their fighters will start later' : 'Their control tower is wrecked';
    if (t.what === 'alert') return 'An Su-35 is burning on the runway';
    if (t.what !== 'bomber') return super.after(t, name);
    t.known = true;
    return this.toGo ? `Bomber destroyed. ${big(count(this.toGo))} more` : 'That is enough. Get away from here';
  }
  protected fierce(t: Mark) { return t.what === 'fuel' || t.what === 'bomber'; }
  protected judge() {
    if (!this.toGo) { this.phase = 'home'; return; }
    if (this.left > 0) return;
    this.phase = 'failed';
    this.failure = 'The bombers took off for their attack';
  }

  // ---- Fighters in the air come after everything on the ground ----
  private jet(i: number) { return this.scramble.fighters[i - this.targets.length]; }
  protected alive(): (Target | null)[] { return [...super.alive(), ...this.scramble.fighters.map(b => b.gone ? null : b)]; }
  protected flying() { return [...super.flying(), ...this.scramble.fighters.map(b => !b.gone)]; }
  protected best(s: Flight) {
    const foe = this.scramble.up.sort((a, b) => len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)))[0];
    return foe && this.phase === 'home' ? this.targets.length + foe.id : super.best(s);
  }
  fix(s: Flight): Fix | null {
    if (this.phase === 'strike' && this.awaits(this.picked)) return this.tryst;
    const b = this.jet(this.selected), t = this.radar.tracks[this.selected];
    if (!b) return super.fix(s);
    if (b.gone) return null;
    const who = { name: this.scramble.title(b.id), side: 'hostile' as const };
    return this.inSight(s, b as unknown as Mark) || !t ? { source: this.inSight(s, b as unknown as Mark) ? 'VISUAL' : 'GROUND', ...who, pos: { ...b.pos }, vel: { ...b.vel } } : { source: sourceOf(t), ...who, pos: t.pos, vel: t.vel };
  }
  others(s: Flight): Other[] { const n = this.targets.length; return [...super.others(s), ...this.friends(s), ...this.scramble.up.filter(b => n + b.id !== this.selected).map(b => ({ id: n + b.id, name: this.scramble.title(b.id), side: 'hostile' as const, pos: b.pos, vel: b.vel }))]; }
  watched(s: Flight) { return super.watched(s) ?? this.scramble.watched(s); }

  protected get hurry() { return 'The bombers take off'; }
  alert(s: Flight): string {
    const m = this.threat(s);
    if (!this.crew && m?.heat) return `Missile, ${said(m)}, ${(m.range / 1000).toFixed(1)} km. ${escape(m, 'Turn hard and drop flares (H)')}`;
    if (!this.crew && !m && this.scramble.up.length) { const t = this.scramble.alert(s); if (t.startsWith('Fighter')) return t; }
    return super.alert(s);
  }
  objective(s: Flight): string {
    const up = this.scramble.up.length;
    if (this.phase === 'home') return `Enough bombers are burning. Return home and land${up ? `\n${big(count(up))} ${up > 1 ? 'fighters are' : 'fighter is'} in the air. They turn back before your own side` : ''}`;
    if (this.phase !== 'strike') return '';
    const g = this.pair, waits = this.awaits(this.picked);
    if (s.onGround && !s.flown) return `The bombers leave in ${clock(this.left)}. Take off and follow STEER${g.sent ? ` to ${g.called}` : ''}`;
    const first = `Bombers to destroy: ${this.toGo}. They leave in ${clock(this.left)}`;
    if (waits) return `${first}\nMeet ${g.called} at MEET. ${g.stage === 'wait' ? `${g.sent > 1 ? 'They are' : 'It is'} waiting for you` : `${g.sent > 1 ? 'They are' : 'It is'} there in ${clock(g.due)}`}`;
    if (g.working && this.up.length) return `${first}\n${big(g.called)} ${g.sent > 1 ? 'are' : 'is'} after the radars. Stay low until they are down`;
    return `${first}\n${this.targets.some(t => t.known && this.wanted(t)) ? 'Attack a jet marked SU-34' : 'Look at the parked jets through the camera'}${!this.cut && this.alerts.some(t => this.there(t)) ? '. A guided bomb on RUNWAY keeps their fighters down' : ''}`;
  }
}
