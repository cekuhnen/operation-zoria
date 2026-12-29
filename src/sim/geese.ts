import { type Edge, big, clock, count } from './border';
import { DUEL, type Fighter } from './duel';
import { beside } from './fighter';
import type { Flight } from './flight';
import { Heavies } from './heavies';
import type { Fix } from './intercept';
import { Melee } from './melee';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, len, norm, v3 } from './math';
import { FALK } from './pair';
import type { Json, Shared } from './shared';
import { SWEEP, Sweep } from './sweep';
import { REGIONS, groundHeight } from './terrain';

const far = (a: Vec3, b: Vec3) => len(v3(a.x - b.x, a.y - b.y, a.z - b.z)), flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

/** `waves`: bombers in each. `guards`: fighters with each. `carry`: cruise missiles under each. `time`: seconds until the first wave launches, `gap` until the next one. `stands`: hits after which the airfield still works. */
export const GEESE_LEVELS: Record<Level, { waves: number[]; guards: number[]; carry: number; time: number; gap: number; stands: number; battery: number; flares: number }> = {
  cadet: { waves: [2, 2], guards: [2, 1], carry: 2, time: 620, gap: 280, stands: 2, battery: 3, flares: 0.12 },
  pilot: { waves: [3, 2], guards: [3, 2], carry: 3, time: 615, gap: 245, stands: 1, battery: 1, flares: 0.2 },
  veteran: { waves: [3, 3], guards: [3, 2], carry: 2, time: 590, gap: 225, stands: 1, battery: 1, flares: 0.36 },
};
/** With fewer F-35s, fewer fighters come too: what is left for you must be possible. */
export const geeseRules = (level: Level, edge?: Pick<Edge, 'bombers' | 'jets'>) => {
  const r = GEESE_LEVELS[level], waves = Heavies.fewer(r.waves, edge), jets = Math.min(2, edge?.jets ?? 2);
  return { ...r, waves, guards: r.guards.slice(0, waves.length).map(n => jets === 2 ? n : jets ? Math.max(1, n - 1) : 1) };
};
export const GEESE = {
  /** They come over the sea, this many degrees to one side of the usual bearing at most. */ spread: 24,
  line: 45000, height: 6500, /** Where you meet the F-35s, metres out towards the bombers. */ meet: 27000,
  goal: { x: 420, z: 300 }, battery: { x: -650, z: 900 },
  /** The fighters fly this far ahead of their bombers. */ ahead: 15000,
  /** The dogfight is drawn to a place this far ahead of the bombers and this far below them. The bombers catch up while it turns, so in the middle it is about 4 km nearer to them. Inside `free` metres, and `flat` up or down, everybody flies as they like; from there on they
   * lean back towards it, fully after another `soft` metres, and with this much `pull`. */
  arena: { ahead: 19000, below: 300, free: 2500, flat: 900, soft: 3500, pull: 1.6, /** Further from it than this it does not count. */ far: 30000 },
  /** You are called forward once an F-35 is this near to one of their fighters. Then you wait `stand` metres on your side of the dogfight, or of the F-35s on their way to it, where you see it with the bombers behind. */ call: 60000, stand: 14000,
  /** Seconds before the launch line at which you go in, whatever the F-35s are doing. */ last: 120,
  /** Between two waves you are told to land and rearm with fewer missiles than `below`, if at least `time` seconds are left. */ rearm: { below: 4, time: 150 },
};

/** Tu-95s in two waves with fighters, on their way to launch at your airfield. Two Norwegian F-35s go ahead and fight the fighters, while you wait for their call. The crisis is invented. */
export class WildGeese extends Melee {
  readonly rules: ReturnType<typeof geeseRules>;
  /** Waves of bombers that you have been called to, and why. */
  readonly freed: ('down' | 'busy' | 'lost' | undefined)[] = [];
  /** You have been told to land and rearm before the next wave, and have not done it yet. */
  recalling = false;
  /** Waves before which that has been decided. */
  private readonly advised = new Set<number>();
  private many: number[] = [];
  private readonly loose = new Set<number>();
  /** Waves whose dogfight you have been called forward to watch. */
  private readonly closer = new Set<number>();
  constructor(seed: number, load: Loadout = loadout(4), level: Level = 'pilot', edge: Pick<Edge, 'bombers' | 'jets'> = {}) {
    super(seed, load, level, geeseRules(level, edge).guards.reduce((a, b) => a + b, 0));
    const r = this.rules = geeseRules(level, edge), K = GEESE, bearing = (REGIONS.lofoten.visitors!.from + this.roll() * K.spread) * Math.PI / 180;
    this.lures = r.flares;
    this.places.push({ name: 'airfield', pos: v3(K.goal.x, groundHeight(K.goal.x, K.goal.z), K.goal.z), hits: 0, stands: r.stands, vital: true });
    this.battery = { pos: v3(K.battery.x, groundHeight(K.battery.x, K.battery.z), K.battery.z), left: r.battery, ready: 0 };
    this.muster(r.waves.map((bombers, i) => ({ bombers, time: r.time + i * r.gap })), { bearing, line: K.line, height: K.height, carry: r.carry });
    const meet = v3(-this.course.x * K.meet, 5200, -this.course.z * K.meet);
    this.join({ ...FALK, /** What is left after the way here. Half empty they turn tighter. */ fuel: 3400, height: 6500, together: 'We see you. We go ahead and take their fighters. Hold here until we call you', alone: 'We cannot wait any longer. Going ahead for their fighters' }, meet, v3(-0.55, 0, -0.84), 105 + K.meet / 230, edge, Sweep);
    this.many = r.guards.map((_, w) => this.guards(w).length);
    this.number(this.bears.length * r.carry);
  }
  // The fighters fly ahead of their own wave, side by side
  protected ownWave(i: number) { let w = 0, n = 0; for (const g of this.rules?.guards ?? []) { if (i < (n += g)) return w; w++; } return 0; }
  protected slot(i: number) {
    const w = this.ownWave(i), first = this.rules.guards.slice(0, w).reduce((a, b) => a + b, 0), n = this.rules.guards[w] ?? 1;
    return beside(this.wardOf(i), GEESE.ahead, (i - first - (n - 1) / 2) * 1400, 200 + (i - first) * 120);
  }
  /** Those of one wave that still fight. */
  private guards(w: number) { return this.fighters.filter(b => !b.gone && b.plan !== 'leave' && this.ownWave(b.id) === w); }
  /** Whoever fights an F-35 close in stays with it, also when you come near. */
  protected prey(b: Fighter, s: Flight): Flight {
    const own = super.prey(b, s);
    if (this.shadow || own !== s && !this.wingOf(own)?.human || !this.cover) return own;
    const near = this.bodyNear(b, 9000);
    return near && far(own.pos, b.pos) > 2500 ? near : own;
  }
  /** Only the nearest one attacks you, or the same F-35. The others wait for their turn. */
  protected presses(b: Fighter, s: Flight) {
    if (this.wingOf(s) && !this.wingOf(s)!.human) return super.presses(b, s);
    const you = this.at ?? s, mine = this.fighters.filter(o => !o.gone && o.plan !== 'leave' && this.prey(o, you) === s).sort((p, q) => far(p.pos, s.pos) - far(q.pos, s.pos));
    return mine[0] === b;
  }

  /** The middle of the dogfight: ahead of the first bomber of the wave that comes next, and moving with it. */
  get arena(): Vec3 | null {
    const b = this.coming[0], a = GEESE.arena;
    return b ? v3(b.pos.x + this.course.x * a.ahead, b.pos.y - a.below, b.pos.z + this.course.z * a.ahead) : null;
  }
  protected herd(pos: Vec3, want: Vec3, s?: Flight): Vec3 {
    const c = s && !this.guest(s) ? null : this.arena, a = GEESE.arena;
    if (!c) return want;
    const x = c.x - pos.x, y = c.y - pos.y, z = c.z - pos.z, out = Math.hypot(x, z) || 1;
    if (out > a.far) return want;
    const k = a.pull * clamp((out - a.free) / a.soft, 0, 1), up = a.pull * 0.4 * Math.sign(y) * clamp((Math.abs(y) - a.flat) / 1500, 0, 1);
    return norm(v3(want.x + x / out * k, want.y + up, want.z + z / out * k));
  }
  /** Where you wait: at the meeting point, and closer to the dogfight once there is one. */
  get stand(): Vec3 {
    const c = this.closer.has(this.wave) ? this.arena : null;
    if (!c) return { ...this.cover.meet };
    // Never in front of the F-35s: whoever of them is nearest to home counts, if that is nearer than the dogfight.
    const near = Math.max(0, ...this.cover.able.map(j => (j.pos.x - c.x) * this.course.x + (j.pos.z - c.z) * this.course.z)), out = GEESE.stand + near;
    return v3(c.x + this.course.x * out, c.y, c.z + this.course.z * out);
  }

  /** The wave that comes next. */
  private get wave() { return this.coming[0]?.wave ?? -1; }
  /** The F-35s have gone ahead, and you wait for their call. Choosing a target yourself ends that. */
  get waiting() { return this.phase === 'defend' && !this.picked && this.cover.stage === 'attack' && this.cover.able.length > 0 && this.wave >= 0 && !this.freed[this.wave] && !this.danger.length; }
  /** They go for the fighters that are within reach of the meeting point, and never fly on to the next wave alone. */
  protected accompany(s: Flight, site: Vec3, foes: Fighter[], dt: number, g = this.cover) {
    super.accompany(s, site, foes.filter(b => this.ownWave(b.id) === this.wave && flat(b.pos, this.cover.meet) < SWEEP.reach || g.able.some(j => far(j.pos, b.pos) < SWEEP.apart)), dt, g);
  }
  /** Missiles of every kind that you have left. */
  private get racked() { return this.weapons.count('rdr') + this.weapons.count('ir'); }
  /** After one wave, before the next: whoever chases it with the last missiles is too far out to protect the airfield. */
  private advise(s: Flight) {
    const w = this.wave, k = GEESE.rearm, n = this.racked;
    if (this.recalling && (this.phase !== 'defend' || s.onGround || this.danger.length || n >= k.below)) this.recalling = false;
    if (this.phase !== 'defend' || w < 1 || s.onGround || this.danger.length || this.advised.has(w)) return;
    this.advised.add(w);
    if (n >= k.below || this.toLine < k.time) return;
    this.recalling = true;
    this.calls.push({ text: `The next bombers launch in about ${count(Math.round(this.toLine / 60))} minutes, and you have ${n ? `only ${count(n)} missile${n > 1 ? 's' : ''}` : 'no missiles'} left. Land and rearm now`, urgent: true, own: true });
  }
  step(s: Flight, dt: number) {
    super.step(s, dt);
    if (!this.watching) this.advise(s);
    if (this.shadow || this.phase !== 'defend' || this.cover.stage !== 'attack') return;
    const g = this.cover, w = this.wave, able = g.able.length;
    this.many.forEach((was, i) => {
      const n = this.guards(i).length;
      this.many[i] = n;
      if (n && n < was && able) g.say(`One less. ${big(count(n))} left`);
    });
    if (w >= 0 && !this.freed[w] && !this.closer.has(w) && this.guards(w).some(b => g.able.some(j => far(j.pos, b.pos) < GEESE.call))) {
      this.closer.add(w);
      g.say(`Come closer, and stay ${GEESE.stand / 1000} kilometres behind us. You will see the fight ahead of you, and the bombers behind it`, true);
    }
    if (w >= 0 && !this.freed[w]) {
      const n = this.guards(w).length, more = this.rules.waves.length > w + 1;
      if (!n) { this.freed[w] = 'down'; if (able) g.say(`Their fighters are out of the fight. The bombers are yours${more ? '. We wait for the next ones' : ''}`, true); }
      else if (!able) { this.freed[w] = 'lost'; this.calls.push({ text: `Falk is out of the fight, and ${n === 1 ? 'one fighter is' : `${count(n)} fighters are`} left. You have to go in now`, urgent: true }); }
      else if (this.toLine < GEESE.last) { this.freed[w] = 'busy'; g.say(`We keep ${n === 1 ? 'their last fighter' : 'their fighters'} busy. Go for the bombers now`, true); }
    }
    for (const b of this.fighters) if (!this.loose.has(b.id) && able && !b.gone && b.plan === 'attack' && !s.onGround && far(b.pos, s.pos) < DUEL.notice / 2 && this.prey(b, s) === s) { this.loose.add(b.id); g.say('One got past us. It is coming for you', true); }
  }
  inherit() { super.inherit(); this.many = this.rules.guards.map((_, w) => this.guards(w).length); }
  // Two players: what the F-35s have told you is told to both
  facts(): Shared { const all = super.facts(); all.set('called', [this.freed.map(f => f ?? ''), [...this.closer]]); return all; }
  fact(name: string, x: Json) {
    super.fact(name, x);
    if (name !== 'called' || !Array.isArray(x)) return;
    const [freed, closer] = x;
    if (Array.isArray(freed)) freed.forEach((f, w) => { if ((f === 'down' || f === 'busy' || f === 'lost') && w < 9) this.freed[w] ??= f; });
    if (Array.isArray(closer)) for (const w of closer) if (typeof w === 'number') this.closer.add(w);
  }
  fix(s: Flight): Fix | null { return this.waiting ? { source: 'FLY TO', name: 'HOLD', pos: this.stand, vel: this.closer.has(this.wave) ? { ...this.coming[0].vel } : v3() } : super.fix(s); }

  objective(s: Flight): string {
    if (this.phase === 'home') return 'No more bombers are coming. Return home and land';
    if (this.phase !== 'defend') return '';
    const n = this.coming.length, time = Number.isFinite(this.toLine) ? `The first launches in ${clock(this.toLine)}` : '';
    if (s.onGround && !s.flown) return `${big(count(n))} Tu-95${n === 1 ? ' is' : 's are'} coming in ${this.rules.waves.length > 1 ? 'two waves' : 'one wave'}. ${time}. Take off and follow STEER${this.cover.sent ? ` to ${this.cover.called}` : ''}`;
    if (this.flight) return `${this.flight}\n${n ? `Bombers still coming: ${n}. ${time}` : this.standing}`;
    if (this.recalling) return `The next wave: ${time.toLowerCase()}\nLand and rearm now. Press E until STEER shows the runway`;
    if (this.waiting && this.freed.some(Boolean) && !this.closer.has(this.wave)) return `The next wave: ${time.toLowerCase()}\nLand and rearm if you need to, then hold here until Falk calls`;
    if (this.waiting && this.closer.has(this.wave)) return `Follow HOLD and watch the dogfight ahead of you. Falk calls you when the bombers are yours\n${time}. Q chooses a bomber if you want to go in now`;
    if (this.waiting) return `Hold here. Falk goes ahead for their fighters and calls you\n${time}. Q chooses a bomber if you want to go in now`;
    return `Bombers still coming: ${n}. ${time}\n${this.awaited ? this.joining : `One missile hit sends a bomber home. ${this.standing}`}`;
  }
}
