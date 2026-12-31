import type { Flight } from './flight';
import { type Edge, BorderRaid, type Mark, PARTS, type Spot, type What, clock, count, sub, radarsLeft } from './border';
import type { Fix } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, len, v3 } from './math';
import { groundHeight } from './terrain';

/** Two real railway lines north of the Seim, on open line only: no mapped house stands within 500 m. What runs there is invented. */
export const LINES: { track: Spot[]; radars: Spot[] }[] = [
  { track: [[45234, -70712], [45299, -70610], [45703, -70138], [46080, -69713], [46167, -69584], [46665, -68711], [46759, -68572], [46861, -68466], [46979, -68370], [47103, -68300], [48353, -67657], [48903, -67377], [49021, -67325], [49149, -67288], [50463, -67003], [50592, -66969], [50731, -66911], [50843, -66850], [50926, -66794], [51635, -66209], [52211, -65724], [52298, -65630], [52357, -65546], [52412, -65452], [52451, -65355], [53360, -62203], [53431, -61991], [53511, -61834], [55679, -57968], [55854, -57628], [55940, -57450], [55988, -57371], [56028, -57318], [56107, -57235], [56186, -57170], [56256, -57120]],
    radars: [[53707, -62398], [57226, -64400], [54726, -60400], [51071, -57194], [50053, -67346]] },
  { track: [[73381, -70866], [73329, -70688], [73277, -70413], [73273, -70121], [73370, -68759], [73370, -68585], [73337, -68425], [73269, -68253], [73215, -68150], [73168, -68074], [71823, -66682], [71611, -66395], [70730, -64738], [69085, -61666], [68881, -61305], [68664, -61069], [66337, -59615], [65875, -59318], [65460, -59061], [65318, -58980], [65168, -58909], [63593, -58311], [63191, -58174], [62917, -58110], [62652, -58068], [62418, -58057], [62180, -58054], [61264, -58191], [59879, -58414], [59724, -58423], [59602, -58417], [59477, -58394], [59358, -58358], [59252, -58314], [59128, -58242]],
    radars: [[64930, -57804], [67584, -58842], [62180, -62554], [59879, -62914], [69670, -59667]] },
];
export const TRAIN = {
  /** About 54 km/h, and how quickly wagons without an engine come to rest. */ speed: 15, brake: 0.7,
  /** Metres from the middle of the engine to the first wagon, and from one wagon to the next. */ first: 17.5, gap: 15.4,
  /** Chance that a burning fuel or ammunition wagon takes the one beside it with it. */ spread: 0.45,
};
/** `time`: seconds until the train reaches the next town. `relief`: seconds until another engine fetches what is left standing. `need`: loaded wagons to destroy. */
export const TRAIN_LEVELS: Record<Level, { cars: What[]; radars: number; need: number; time: number; relief: number }> = {
  cadet: { cars: ['boxcar', 'flatcar', 'flatcar', 'tankcar', 'flakcar', 'boxcar', 'flatcar', 'tankcar'], radars: 1, need: 3, time: 990, relief: 420 },
  pilot: { cars: ['boxcar', 'flatcar', 'dummy', 'tankcar', 'flakcar', 'boxcar', 'flatcar', 'tankcar', 'flatcar', 'dummy', 'boxcar'], radars: 1, need: 4, time: 870, relief: 300 },
  veteran: { cars: ['boxcar', 'flatcar', 'dummy', 'tankcar', 'flakcar', 'boxcar', 'flatcar', 'dummy', 'tankcar', 'flakcar', 'flatcar', 'dummy', 'boxcar'], radars: 2, need: 4, time: 780, relief: 270 },
};
/** The same at a place that earlier days of a campaign have changed. */
export const trainRules = (level: Level, edge?: Edge) => ({ ...TRAIN_LEVELS[level], radars: radarsLeft(TRAIN_LEVELS[level].radars, edge) });
const LOADED = new Set<What>(['boxcar', 'tankcar', 'flatcar']);

/**
 * A military freight train on open line. Without its engine everything stands still; a destroyed wagon holds up all that are behind it, while
 * the part in front of it rolls on. Wooden tanks on some wagons are not worth a missile, and only a close look tells them from real ones.
 */
export class Train extends BorderRaid {
  readonly rules: (typeof TRAIN_LEVELS)[Level];
  readonly track: Spot[];
  /** Metres along the line and speed of the engine and each wagon, by number. */
  readonly road: number[] = [];
  readonly speed: number[] = [];
  /** Loaded wagons that reached the town. */
  through = 0;
  /** When the last wagon came to rest, or null. */
  stoppedAt: number | null = null;
  private along: number[] = [0];
  private relief = Infinity;
  private halted = false;
  private fuses: { id: number; at: number }[] = [];
  private boom: { pos: Vec3; reach: number }[] = [];
  private escaped = new Set<number>();

  constructor(seed: number, load: Loadout = loadout(4, false, 'ag'), level: Level = 'pilot', edge: Edge = {}) {
    super(seed, load, level, 'ag', edge);
    const r = this.rules = trainRules(level, edge), line = LINES[Math.floor(this.roll() * LINES.length)];
    this.track = line.track;
    for (let i = 1; i < this.track.length; i++) this.along.push(this.along[i - 1] + Math.hypot(this.track[i][0] - this.track[i - 1][0], this.track[i][1] - this.track[i - 1][1]));
    this.left = r.time;
    const head = this.length - r.time * TRAIN.speed, order = this.shuffled(r.cars);
    for (const [i, what] of (['engine', ...order] as What[]).entries()) {
      this.put(what, this.track[0], 0, what !== 'flatcar' && what !== 'dummy');
      this.road.push(head - (i ? TRAIN.first + (i - 1) * TRAIN.gap : 0));
      this.speed.push(TRAIN.speed);
    }
    // Beside the last kilometres, so that waiting for the train there does not pay.
    const mid = this.at(this.length - 4000), off = (p: Spot) => Math.abs(Math.hypot(p[0] - mid.x, p[1] - mid.z) - 4500);
    for (const p of [...line.radars].sort((a, b) => off(a) - off(b)).slice(0, r.radars)) this.put('radar', p);
    this.roll_(0);
  }

  get length() { return this.along[this.along.length - 1]; }
  /** A point on the line and its direction, smoothed so that nothing jumps in a bend. */
  at(road: number) {
    const point = (m: number) => { let i = 1; while (i < this.along.length - 1 && this.along[i] < m) i++; const [ax, az] = this.track[i - 1], [bx, bz] = this.track[i], f = (m - this.along[i - 1]) / (this.along[i] - this.along[i - 1]); return v3(ax + (bx - ax) * f, 0, az + (bz - az) * f); };
    const a = point(road - 6), b = point(road + 6);
    return { ...point(road), heading: Math.atan2(b.x - a.x, a.z - b.z), slope: Math.atan2(groundHeight(b.x, b.z) - groundHeight(a.x, a.z), 12) };
  }
  /** Engine and wagons, in order. */
  get cars() { return this.targets.slice(0, this.road.length); }
  get engine() { return this.targets[0]; }
  /** Does this wagon still hang on a working engine? */
  pulled(i: number) { return !this.engine.gone && this.cars.slice(0, i + 1).every(c => !c.gone); }
  prepare(seconds: number) { super.prepare(seconds); this.roll_(seconds); }
  private roll_(dt: number) {
    const pull = TRAIN.speed * [1, 0.6, 0][this.engine.frame.state('engine')];
    this.cars.forEach((c, i) => {
      if (this.escaped.has(i)) return;
      const goal = this.pulled(i) ? pull : 0;
      if (dt < 1) this.speed[i] += clamp(goal - this.speed[i], -TRAIN.brake * dt, 0.3 * dt);
      this.road[i] += this.speed[i] * dt;
      const p = this.at(this.road[i]), v = this.speed[i];
      c.pos = v3(p.x, groundHeight(p.x, p.z) + PARTS[c.what].tall + 0.7, p.z);
      c.heading = p.heading;
      c.vel = v3(Math.sin(p.heading) * v, 0, -Math.cos(p.heading) * v);
      if (this.road[i] < this.length || c.gone) return;
      this.escaped.add(i);
      c.vel = v3();
      if (LOADED.has(c.what)) this.through++;
      if (!i) { this.news = 'The engine has reached the town'; this.log.push(this.news); }
    });
  }

  /** Where the timetable has it. */
  protected get destination(): Fix { const c = this.cars.find(c => this.there(c)) ?? this.engine; return { source: 'FLY TO', name: 'TRAIN', pos: { ...c.pos }, vel: { ...c.vel } }; }
  protected there(t: Mark) { return !t.gone && !this.escaped.has(t.id); }
  protected wanted(t: Mark) { return this.there(t) && (LOADED.has(t.what) || t.what === 'engine' && this.rolling); }
  protected maybe(t: Mark) { return this.there(t) && !t.known; }
  /** Loaded wagons destroyed, and those that can still be. */
  get burnt() { return this.cars.filter(c => c.gone && LOADED.has(c.what)).length; }
  get reachable() { return this.cars.filter(c => this.there(c) && LOADED.has(c.what)).length; }
  /** Is anything loaded still on its way? */
  get rolling() { return this.cars.some((c, i) => this.there(c) && LOADED.has(c.what) && this.pulled(i)); }
  protected label(t: Mark) { return t.what === 'dummy' && t.known ? 'WOODEN' : t.what === 'flatcar' && !t.known ? 'ARMOUR?' : t.what === 'dummy' ? 'ARMOUR?' : super.label(t); }
  protected long(t: Mark) { return t.what === 'dummy' && !t.known ? 'Wagon with armour' : super.long(t); }
  protected worth(i: number) { const t = this.targets[i]; return t.what === 'engine' ? 0.05 : t.what === 'boxcar' || t.what === 'tankcar' ? 0.2 : super.worth(i); }
  protected recognise(t: Mark) {
    t.known = true;
    if (t.id !== this.selected) return;
    this.news = t.what === 'dummy' ? 'That tank is made of wood. Leave it alone' : 'That armour is real';
    if (t.what === 'dummy') this.picked = false;
  }
  /** The engine first, then what burns best, near the front of what is left. */
  protected best(s: Flight) {
    const cost = (t: Mark) => (t.what === 'engine' && this.rolling ? 0 : LOADED.has(t.what) ? t.what === 'flatcar' ? t.known ? 2 : 3 : 1 : t.what === 'dummy' ? t.known ? 90 : 3 : t.radar ? 5 : 8) + len(sub(t.pos, s.pos)) / 1e6 + t.id / 1000 + (this.enough(t) ? 100 : 0);
    return this.targets.filter(t => this.eligible(t)).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }

  protected events(s: Flight, dt: number) {
    this.roll_(dt);
    for (const f of this.fuses.splice(0)) {
      if (this.time < f.at) { this.fuses.push(f); continue; }
      this.lose(this.targets[f.id], 'the wagon beside it');
    }
    for (const b of this.boom.splice(0)) this.shockwave(s, b.pos, b.reach);
    // Standing still, the clock is another one: somebody will come and fetch the rest.
    const rolling = this.rolling;
    if (this.phase === 'strike' && !rolling && !this.halted) {
      this.halted = true;
      this.relief = this.time + this.rules.relief;
      if (this.reachable) { this.log.push('The train stopped on open line'); this.calls.push({ text: `The train has stopped. Another engine is on its way: you have ${count(this.rules.relief / 60)} minutes`, urgent: true }); }
    }
    if (this.stoppedAt === null && this.cars.every((c, i) => !this.there(c) || this.speed[i] < 0.1)) this.stoppedAt = this.time;
    if (this.phase === 'strike') this.left = this.halted ? this.relief - this.time : (this.length - this.road[0]) / Math.max(1, this.speed[0]);
  }
  protected after(t: Mark, name: string) {
    if (t.what === 'dummy') { t.known = true; this.wasted++; return 'That tank was made of wood'; }
    if (t.what === 'engine') return this.reachable ? 'The engine is destroyed. The train is coming to a stop' : 'The engine is destroyed';
    if (!LOADED.has(t.what)) return super.after(t, name);
    t.known = true;
    if (t.what !== 'flatcar') {
      this.boom.push({ pos: { ...t.pos }, reach: t.what === 'boxcar' ? 320 : 220 });
      for (const n of [t.id - 1, t.id + 1]) {
        const c = this.cars[n];
        if (c && this.there(c) && Math.abs(this.road[n] - this.road[t.id]) < 22 && this.roll() < TRAIN.spread) this.fuses.push({ id: n, at: this.time + 0.8 + this.roll() * 2.5 });
      }
    }
    const more = this.rules.need - this.burnt;
    return `${name} destroyed. ${more > 0 ? `${count(more).replace(/^./, c => c.toUpperCase())} more` : 'That is enough'}`;
  }
  protected fierce(t: Mark) { return t.what === 'tankcar' || t.what === 'boxcar'; }

  protected judge() {
    if (this.burnt >= this.rules.need) { this.phase = 'home'; return; }
    if (this.left > 0 && this.burnt + this.reachable + this.fuses.length >= this.rules.need) return;
    this.phase = 'failed';
    this.failure = this.halted && this.left <= 0 && !this.through ? 'Another engine fetched the wagons that were left' : 'The train reached the town with its load';
  }
  protected get hurry() { return this.halted ? 'Another engine arrives' : 'The train reaches the town'; }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'The load is destroyed. Return home and land';
    if (this.phase !== 'strike') return '';
    if (s.onGround && !s.flown) return `The train reaches the next town in ${clock(this.left)}. Take off, stay low and follow STEER`;
    return `Loaded wagons destroyed: ${this.burnt} of ${this.rules.need}\n${this.halted ? `The train is stopped. Another engine arrives in ${clock(this.left)}` : `Stop the engine first. It reaches the town in ${clock(this.left)}`}`;
  }
}
