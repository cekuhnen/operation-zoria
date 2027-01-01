import type { Flight } from './flight';
import { BorderRaid, type Edge, type Mark, PARTS, type Spot, type What, big, clock, count, radarsLeft } from './border';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { v3 } from './math';
import { groundHeight } from './terrain';
import type { Hunt } from './wingman';

/**
 * Three real places on the Seim in Russia with open water between the banks and no mapped house within 2.3 km. No bridge stands there: the army's floating
 * bridge and the convoys are invented. `turn`: which way the convoys cross, degrees from north. `wide`: metres of water. `far` leads to the northern bank, `near` on from the
 * other one, over fields and tracks at least 850 m from every mapped house.
 */
export const CROSSINGS: { at: Spot; turn: number; wide: number; far: Spot[]; near: Spot[]; radars: Spot[] }[] = [
  { at: [23764, -50996], turn: 199, wide: 80, far: [[27039, -56721], [27039, -55971], [27389, -55571], [27389, -54971], [27139, -54721], [27089, -54121], [26889, -53921], [26689, -53921], [26439, -53721], [26089, -53721], [25989, -53621], [25989, -53471], [23889, -51321], [23806, -51119]],
    near: [[23722, -50873], [23689, -50421], [23589, -50321], [23589, -50071], [23539, -50021], [23539, -49171], [23489, -49071], [23739, -48771], [22839, -47821]], radars: [[23764, -56196], [27711, -52433], [20423, -47012]] },
  { at: [30023, -52762], turn: 204, wide: 44, far: [[30448, -59737], [30298, -59587], [30248, -56937], [30298, -56887], [30298, -56487], [30748, -55987], [30748, -55787], [30848, -55687], [30848, -55487], [30748, -55387], [30648, -55087], [30498, -54937], [30498, -54687], [30098, -54237], [30048, -53937], [29898, -53787], [29898, -53387], [30048, -53187], [30069, -52864]],
    near: [[29977, -52660], [30048, -52587], [28748, -51237], [28598, -51237], [28348, -51387], [28248, -51387], [28148, -51287], [28098, -50787], [27798, -50487]], radars: [[28585, -56708], [32123, -56399], [26038, -56103]] },
  { at: [38915, -50703], turn: 178, wide: 48, far: [[44790, -49378], [43990, -49428], [43940, -49478], [43240, -49478], [42590, -48928], [42440, -49028], [42140, -49028], [41290, -48828], [41190, -48928], [40940, -48928], [40240, -49528], [40240, -49728], [40140, -49828], [40140, -50328], [39890, -50628], [39440, -50578], [39190, -50778], [38911, -50817]],
    near: [[38919, -50589], [38990, -50528], [38990, -50278], [38790, -50128], [38090, -50128], [37990, -50028], [37790, -50028], [37590, -49878], [37490, -49878], [37240, -49628], [37040, -49628], [36640, -49478], [36040, -49478]], radars: [[37134, -55589], [39818, -55824], [43418, -53303]] },
];
export const SPAN = {
  /** How far the bridge reaches onto each bank, how high its deck lies above the water, and metres a second and metres between two vehicles of a convoy. */
  bank: 14, deck: 1.1, speed: 9, gap: 34,
  /** Seconds that a convoy stops for each vehicle it loses, and for how long in all. */
  halt: 40, most: 120,
  /** Seconds that every kilometre more than usual gives you. */
  far: 60000, extra: 4,
};
/** `first`, `second`: lorries in each convoy; each also has `escort` gun vehicles. `time`: seconds until the second one reaches the bridge, `between`: how far ahead of it the first one is. */
export const BRIDGE_LEVELS: Record<Level, { first: number; second: number; escort: number; radars: number; guns: number; time: number; between: number }> = {
  cadet: { first: 4, second: 7, escort: 1, radars: 1, guns: 1, time: 780, between: 400 },
  pilot: { first: 5, second: 8, escort: 1, radars: 2, guns: 3, time: 640, between: 330 },
  veteran: { first: 5, second: 9, escort: 2, radars: 3, guns: 4, time: 560, between: 270 },
};
/** The same at a place that earlier days of a campaign have changed. */
export const bridgeRules = (level: Level, edge?: Edge) => ({ ...BRIDGE_LEVELS[level], radars: radarsLeft(BRIDGE_LEVELS[level].radars, edge) });

interface Convoy { /** Metres along the way of its first vehicle. */ head: number; ids: number[]; /** Seconds it still waits, and has waited in all. */ halt: number; waited: number }

/**
 * An army bridge that floats on a river, and two convoys that cross it one after the other. Each brings its own guns, so the quiet minutes between them are the
 * time to strike. Whoever comes early enough catches both on the wrong side. Once the second convoy is there, it is too late.
 */
export class Bridge extends BorderRaid {
  readonly rules: (typeof BRIDGE_LEVELS)[Level];
  readonly bridge: Mark;
  readonly place: (typeof CROSSINGS)[number];
  readonly track: Spot[];
  /** Metres along the way where the bridge begins and ends. */
  readonly from: number;
  readonly to: number;
  readonly convoys: Convoy[] = [];
  /** Lorries that got across, and those that were still on the far side when the bridge broke. */
  crossed = 0;
  stuck = 0;
  /** Where no tree stands: along the way near the bridge. */
  readonly open: { x: number; z: number; r: number }[] = [];
  /** When it was cut. */
  cutAt: number | null = null;
  /** Metres along the way of every vehicle, by its number. */
  private readonly road = new Map<number, number>();
  private along: number[] = [0];
  private readonly over = new Set<number>();
  private told = 0;

  constructor(seed: number, load: Loadout = loadout(4, false, 'gbu'), level: Level = 'pilot', edge: Edge = {}) {
    super(seed, load, level, 'gbu', edge);
    const r = this.rules = bridgeRules(level, edge), p = this.place = CROSSINGS[edge.site ?? Math.floor(this.roll() * CROSSINGS.length)];
    const a = p.turn * Math.PI / 180, reach = p.wide / 2 + SPAN.bank, end = (k: number): Spot => [p.at[0] + Math.sin(a) * reach * k, p.at[1] - Math.cos(a) * reach * k];
    this.track = [...p.far, end(-1), end(1), ...p.near];
    for (let i = 1; i < this.track.length; i++) this.along.push(this.along[i - 1] + Math.hypot(this.track[i][0] - this.track[i - 1][0], this.track[i][1] - this.track[i - 1][1]));
    this.from = this.along[p.far.length];
    this.to = this.along[p.far.length + 1];
    this.bridge = this.put('bridge', p.at, a);
    this.bridge.pos.y = this.deck;
    this.left = r.time + Math.max(0, Math.hypot(...p.at) - SPAN.far) / 1000 * SPAN.extra;
    for (const [n, lead] of [[r.first, r.between], [r.second, 0]] as const) {
      const cars: What[] = Array.from({ length: n }, () => 'lorry' as const), c: Convoy = { head: this.from - (this.left - lead) * SPAN.speed, ids: [], halt: 0, waited: 0 };
      // The guns drive second, and in a strong escort also last but one.
      for (let i = 0; i < r.escort; i++) cars.splice(i ? cars.length - 1 : 1, 0, 'flak');
      for (const what of cars) c.ids.push(this.put(what, this.track[0], 0).id);
      this.convoys.push(c);
    }
    const s = Math.sin(a), k = -Math.cos(a), side = this.roll() < 0.5 ? 1 : -1;
    for (let i = 0; i < r.guns; i++) { const q = (i % 2 ? -1 : 1) * (p.wide / 2 + 130), o = side * (i % 3 ? -90 : 90); this.put('gun', [p.at[0] + s * q - k * o, p.at[1] + k * q + s * o]); }
    for (let m = Math.max(0, this.from - 2200); m < Math.min(this.length, this.to + 2200); m += 20) { const { x, z } = this.at(m); this.open.push({ x, z, r: 13 }); }
    for (const at of this.shuffled(p.radars).slice(0, r.radars)) this.put('radar', at);
    this.drive(0);
    this.selected = this.bridge.id;
  }

  /** Height of the deck: level, just above the water. */
  get deck() { return groundHeight(...this.place.at) + SPAN.deck; }
  get length() { return this.along[this.along.length - 1]; }
  /** A place along the way, with its direction, rounded off at the corners. */
  at(road: number) {
    const point = (m: number): Spot => { let i = 1; while (i < this.along.length - 1 && this.along[i] < m) i++; const [ax, az] = this.track[i - 1], [bx, bz] = this.track[i], f = (m - this.along[i - 1]) / (this.along[i] - this.along[i - 1]); return [ax + (bx - ax) * f, az + (bz - az) * f]; };
    const a = point(road - 7), b = point(road + 7), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    return { x, z, y: this.height(road, x, z), heading: Math.atan2(b[0] - a[0], a[1] - b[1]) };
  }
  /** The ground, or the deck, with a ramp up to it at each end. */
  private height(road: number, x: number, z: number) {
    const ramp = SPAN.bank, on = Math.min(road - this.from, this.to - road) / ramp, g = groundHeight(x, z);
    return on <= 0 || this.cutAt !== null ? g : Math.max(g, g + (this.deck - g) * Math.min(1, on));
  }
  prepare(seconds: number) { super.prepare(seconds); this.drive(seconds); }

  /** Where the first vehicle of a convoy has to stop, if the bridge is gone. */
  private limit(id: number, rank: number) { return this.cutAt !== null && !this.over.has(id) ? this.from - 25 - rank * SPAN.gap * 0.6 : Infinity; }
  private drive(dt: number) {
    for (const c of this.convoys) {
      const wait = Math.min(dt, c.halt), go = (dt - wait) * SPAN.speed;
      c.halt -= wait;
      c.head += go;
      c.ids.forEach((id, i) => {
        const t = this.targets[id];
        if (t.gone || t.away) return;
        const queue = this.convoys.flatMap(q => q.ids).filter(q => !this.targets[q].gone && !this.over.has(q)).indexOf(id), was = this.road.get(id) ?? -Infinity, road = Math.max(was, Math.min(c.head - i * SPAN.gap, this.limit(id, queue)));
        this.road.set(id, road);
        if (road > this.to && !this.over.has(id)) { this.over.add(id); if (t.what === 'lorry') this.crossed++; }
        if (road >= this.length) { t.away = true; return; }
        const p = this.at(Math.max(0, road)), v = dt && road > was && road > 0 ? SPAN.speed : 0;
        t.pos = v3(p.x, p.y + PARTS[t.what].tall, p.z);
        t.heading = p.heading;
        t.vel = v3(Math.sin(p.heading) * v, 0, -Math.cos(p.heading) * v);
      });
    }
  }
  /** Too far up the road to be seen or hit yet. */
  protected there(t: Mark) { return super.there(t) && (this.road.get(t.id) ?? 1) > 0; }

  /** Lorries of a convoy that are left. */
  lorries(n: number) { return this.convoys[n].ids.map(i => this.targets[i]).filter(t => t.what === 'lorry' && !t.gone); }
  get burnt() { return this.targets.filter(t => t.what === 'lorry' && t.gone).length; }
  /** Where the first convoy is: still coming, on the bridge, or over it. */
  get stage(): 'before' | 'on' | 'between' {
    const c = this.convoys[0], ids = c.ids.filter(i => !this.targets[i].gone);
    return ids.every(i => this.over.has(i)) ? 'between' : c.head > this.from ? 'on' : 'before';
  }
  /** Seconds until the first convoy is there. */
  get ahead() { const c = this.convoys[0]; return Math.max(0, (this.from - c.head) / SPAN.speed + c.halt); }

  // ---- What is known ----
  protected wanted(t: Mark) { return t === this.bridge && !t.gone; }
  /** The bridge is on every picture. What drives there, and what guards it, is not. */
  protected mapped(t: Mark) { return t === this.bridge; }
  protected maybe() { return false; }
  protected recognise() {}
  /** Two has only heavy bombs, and the bridge needs them. Once it is down, the lorries are next. */
  protected worth(i: number) { return this.targets[i] === this.bridge ? 0.1 : this.bridge.gone && this.targets[i]?.what === 'lorry' ? 1 : 6; }
  protected free(t: Mark) { return !t.gone && (t === this.bridge || this.bridge.gone && (t.what === 'lorry' || t.radar)); }
  /** Two's cannon does for everything on wheels here, and for the guns. */
  get hunt(): Hunt { return { ...super.hunt, gun: i => ['lorry', 'flak', 'gun'].includes(this.targets[i]?.what), soft: 'trucks and guns' }; }
  protected get idle() { return 'The bridge is down. Staying with you'; }
  protected get centre() { return this.bridge.pos; }
  protected best(s: Flight) {
    // With the bridge down, STEER still finds something: the lorries that stand in front of it.
    const cost = (t: Mark) => (t === this.bridge ? 0 : t.what === 'lorry' ? 10 : t.radar ? 20 : 30) + this.effort(s, t.pos, t.id) / 1e5;
    return this.targets.filter(t => this.eligible(t)).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }

  // ---- What happens ----
  protected events(_s: Flight, dt: number) {
    this.drive(dt);
    if (this.phase !== 'strike') return;
    const c = this.convoys[1];
    this.left = (this.from - c.head) / SPAN.speed + c.halt;
    const stage = this.stage;
    if (this.told === 0 && stage === 'on') { this.told = 1; this.calls.push({ text: 'The first convoy is on the bridge now', urgent: false }); }
    if (this.told < 2 && stage === 'between') { this.told = 2; this.calls.push({ text: `The first convoy is across. The second one is there in ${clock(this.left)}`, urgent: true }); this.log.push('The first convoy crossed'); }
  }
  protected after(t: Mark, name: string) {
    if (t.what === 'lorry' || t.what === 'flak') {
      const c = this.convoys.find(q => q.ids.includes(t.id))!, more = Math.min(SPAN.halt, SPAN.most - c.waited);
      if (this.cutAt !== null || more <= 0 || this.over.has(t.id)) return `${name} destroyed`;
      c.halt += more;
      c.waited += more;
      return `${name} destroyed. The convoy has stopped for a moment`;
    }
    if (t !== this.bridge) return super.after(t, name);
    this.cutAt = this.time;
    const on = [...this.road].filter(([id, m]) => !this.targets[id].gone && m > this.from && m < this.to).map(([id]) => this.targets[id]);
    // They go down with it, up to the cab.
    for (const q of on) { q.pos.y = groundHeight(q.pos.x, q.pos.z) + PARTS[q.what].tall - 1.7; this.lose(q, 'the fall of the bridge'); }
    this.stuck = [0, 1].flatMap(n => this.lorries(n)).filter(q => !this.over.has(q.id)).length;
    return 'The bridge is cut';
  }
  protected fierce(t: Mark) { return t.what === 'lorry'; }
  protected judge() {
    if (this.bridge.gone) {
      this.phase = 'home';
      this.calls.push({ text: `The bridge is down. ${big(count(this.stuck))} lorries stand on the wrong side${this.convoys[0].ids.some(i => !this.over.has(i) && !this.targets[i].gone) ? ', from both convoys' : ''}`, urgent: true });
      return;
    }
    if (this.left > 0) return;
    this.phase = 'failed';
    this.failure = 'The second convoy reached the bridge and drove across';
  }
  protected get hurry() { return 'The second convoy reaches the bridge'; }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'The bridge is cut. Return home and land';
    if (this.phase !== 'strike') return '';
    const stage = this.stage, now = stage === 'before' ? `The first convoy reaches it in ${clock(this.ahead)}` : stage === 'on' ? 'The first convoy is driving across' : 'The first convoy is over. Now it is quiet there';
    if (s.onGround && !s.flown) return `The second convoy reaches the bridge in ${clock(this.left)}. Take off, stay low and follow STEER`;
    return `Cut the bridge. The second convoy is there in ${clock(this.left)}\n${now}`;
  }
}
