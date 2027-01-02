import { type Flight, axes } from './flight';
import { type Mark, PARTS, SPOT, TELL, type Spot, type What, big, count, sub } from './border';
import { type Fix, type Other, random } from './intercept';
import { lookThrough } from './lens';
import type { Level } from './levels';
import { wind } from './listening';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, dot, len, norm, scale, v3 } from './math';
import type { Mover } from './fighter';
import { clearLine } from './radar';
import { Scramble } from './scramble';
import { groundHeight } from './terrain';
import { type Course, TRAIN, Train } from './train';
import { escape, said } from './underFire';
import type { Hit, Target } from './weapons';
import type { Hunt, Look } from './wingman';

/**
 * Two real railway lines north of the border, simplified to 6 m. `open`: metres along the line where no mapped house stands within 500 m. The train only ever
 * stands or drives there. What happens on these lines is invented.
 */
export const RAILWAYS: { track: Spot[]; open: [number, number][] }[] = [
  { open: [[300, 3400], [8000, 16200], [22450, 44000]],
    track: [[47156, -41418], [47367, -41476], [47829, -41647], [49975, -42674], [50282, -42891], [53230, -45260], [54328, -46128], [55543, -47114], [56736, -48045], [56977, -48343], [57472, -49440], [57581, -49881], [57726, -51121], [58231, -56588], [58288, -56903], [58398, -57212], [58828, -57943], [58938, -58083], [59005, -58149], [59128, -58242], [59252, -58314], [59358, -58358], [59477, -58394], [59602, -58417], [59724, -58423], [59879, -58414], [61264, -58191], [62180, -58054], [62652, -58068], [62917, -58110], [63191, -58174], [63593, -58311], [65168, -58909], [65318, -58980], [65875, -59318], [68664, -61069], [68881, -61305], [69085, -61666], [71611, -66395], [71823, -66682], [73168, -68074], [73269, -68253], [73337, -68425], [73370, -68585], [73370, -68759], [73273, -70121], [73277, -70413], [73329, -70688], [73407, -70955], [73733, -71773]] },
  { open: [[800, 19300]],
    track: [[57058, -56895], [56534, -56981], [56424, -57014], [56326, -57070], [56186, -57170], [56107, -57235], [55988, -57371], [55940, -57450], [55679, -57968], [53511, -61834], [53431, -61991], [53360, -62203], [52451, -65355], [52412, -65452], [52298, -65630], [52211, -65724], [50926, -66794], [50731, -66911], [50592, -66969], [50463, -67003], [49149, -67288], [49021, -67325], [48903, -67377], [48392, -67638], [46979, -68370], [46861, -68466], [46759, -68572], [46665, -68711], [46167, -69584], [46080, -69713], [45299, -70610], [45234, -70712], [45181, -70882], [45083, -71356]] },
];
export const GHOST = {
  /** Metres a second while it creeps along, and once somebody shoots at it. */ creep: 9, flee: TRAIN.speed,
  /** Seconds it drives, and stands still under its nets, at least and at most. */ drives: [70, 200], stands: [60, 180],
  /** From how far you make it out while it drives, and while it stands, in metres. The sensor pod adds its share. */ driving: 7000, standing: 4800, pod: 1.3, /** So much further if you hold the camera on it. */ gaze: 1.6,
  /** Metres of railway that count as one piece when you search it. */ piece: 250,
  /** So close to the railway, people there hear you. Below `low` metres above the ground they take longest to understand; from `high` on, half as long. */ heard: 12000, low: 300, high: 1500,
  /** The share of their patience after which you are warned. */ warned: 0.55,
  /** Where the fighters come from: metres beyond the railway, and how high. */ from: 36000, over: 4000, speed: 260,
  /** Seconds after the fighters set off until somebody beside the line tells you more, and how much railway is left to search on each side of the train. */ hint: 100, near: 3000,
  /** The Pantsir switches its radar on for somebody this near whom it could see, or when the train is hit, and needs this many seconds. */ wakes: { cadet: 5000, pilot: 6500, veteran: 7500 } as Record<Level, number>, warmup: 2.5,
  /** Metres that both trains keep from each other, and how many empty wagons the old one has. */ clear: 6000, empties: 6,
  /** An old sighting: how wide the circle on your map is. */ sighting: 4500,
  /** The train's radio talks for `on` seconds, then is silent for this long. You hear it from `reach` metres, if you are high enough above it (a sine), and need `catch` seconds. */
  radio: { on: 9, /** Seconds until the first one, at least and at most. */ first: [200, 330], off: [90, 150], reach: 24000, over: 0.012, catch: 2 },
  /** How wide the circle gets that it leaves on your map: this share of the distance, within these limits. */ circle: { share: 0.3, most: 6500, least: 2500 },
  /** What is under a sheet shows only from closer: metres for the camera, for the sensor pod, and for your own eyes. */ sheet: { camera: 3500, pod: 6000, eyes: 1800 },
};
/**
 * `spans`: metres of railway to search on each of the two lines. `patience`: seconds of searching low down until fighters are sent. `truth`: chance that the old sighting was the right train.
 * One covered wagon hides the launcher. The others carry ordinary lorries.
 */
export const GHOST_LEVELS: Record<Level, { cars: What[]; spans: [number, number]; patience: number; truth: number }> = {
  cadet: { cars: ['pantsir', 'launchcar', 'sheetcar', 'boxcar', 'flatcar', 'tankcar', 'flatcar', 'boxcar'], spans: [16000, 10000], patience: 380, truth: 0.6 },
  pilot: { cars: ['pantsir', 'flakcar', 'launchcar', 'sheetcar', 'sheetcar', 'boxcar', 'flatcar', 'tankcar', 'flatcar', 'boxcar', 'tankcar'], spans: [22000, 14000], patience: 290, truth: 0.35 },
  veteran: { cars: ['pantsir', 'flakcar', 'flakcar', 'launchcar', 'sheetcar', 'sheetcar', 'sheetcar', 'boxcar', 'tankcar', 'flatcar', 'flatcar', 'boxcar', 'tankcar'], spans: [30000, 19000], patience: 230, truth: 0.3 },
};
export const COVERED = new Set<What>(['launchcar', 'sheetcar']);

const far = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lengthOf = (p: Spot[]) => p.reduce((n, q, i) => n + (i ? far(p[i - 1], q) : 0), 0);
/** Points along a line, and which way it runs there. */
function along(p: Spot[]) {
  const spot = (m: number) => { let i = 1, r = m; for (; i < p.length - 1; i++) { const l = far(p[i - 1], p[i]); if (r <= l) break; r -= l; } const [ax, az] = p[i - 1], [bx, bz] = p[i], f = r / (far(p[i - 1], p[i]) || 1); return { x: ax + (bx - ax) * f, z: az + (bz - az) * f }; };
  return (m: number) => { const a = spot(m - 6), b = spot(m + 6); return { ...spot(m), heading: Math.atan2(b.x - a.x, a.z - b.z) }; };
}
/** The part of a line between two distances along it. */
export function cut(p: Spot[], from: number, to: number): Spot[] {
  const out: Spot[] = [];
  let r = 0;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], d = far(a, b), on = (m: number): Spot => [a[0] + (b[0] - a[0]) * (m - r) / d, a[1] + (b[1] - a[1]) * (m - r) / d];
    if (from >= r && from < r + d) out.push(on(from)); else if (r > from && r < to) out.push(a);
    if (to > r && to <= r + d) out.push(on(to));
    r += d;
  }
  return out;
}
/** Where the rails are broken on both lines, where the train is, how far it can drive and which way it faces, and where an old empty one stands on the other line. Different for every seed. */
export function lay(seed: number, level: Level): { course: Course; stop: number; line: 0 | 1; other: { track: Spot[]; head: number }; sighting: { real: boolean; angle: number; off: number } } {
  const dice = random(seed ^ 0x6705), r = GHOST_LEVELS[level], line = dice() < 0.6 ? 0 : 1;
  const place = (i: number) => {
    const { track, open } = RAILWAYS[i], all = lengthOf(track), span = Math.min(r.spans[i], all - 100);
    let from = 0, parts: [number, number][] = [];
    // Some of it has to be far enough from houses for a whole train.
    while (!parts.length) { from = 50 + dice() * (all - span - 100); parts = open.map(([a, b]): [number, number] => [Math.max(a, from + 900) - from, Math.min(b, from + span - 900) - from]).filter(([a, b]) => b - a > 1800); }
    let at = dice() * parts.reduce((n, [a, b]) => n + b - a, 0), part = parts[0];
    for (const q of parts) { part = q; if (at < q[1] - q[0]) break; at -= q[1] - q[0]; }
    const back = dice() < 0.5, way = cut(track, from, from + span), [a, b] = back ? [span - part[1], span - part[0]] : part;
    // Room for all wagons behind the engine.
    return { track: back ? way.reverse() : way, head: a + 300 + dice() * (b - a - 300), stop: b };
  };
  const mine = place(line), at = (p: { track: Spot[]; head: number }) => cut(p.track, p.head, p.head + 1)[0];
  let other = place(1 - line);
  while (far(at(mine), at(other)) < GHOST.clear) other = place(1 - line);
  return {
    course: { track: mine.track, head: mine.head, rules: { cars: r.cars, helos: 0, stings: 0, flares: 0, radars: 0, need: 1, time: Infinity, relief: Infinity } }, stop: mine.stop, line, other,
    sighting: { real: dice() < r.truth, angle: dice() * Math.PI * 2, off: dice() * 0.7 },
  };
}

/**
 * A supply train that nobody can follow, with a missile launcher hidden under a sheet on one of its wagons. The rails are broken, so it is somewhere on two known pieces of railway: driving a
 * little, then standing under its nets again. On the other piece stands an old empty train. You have one old sighting of either of them; the train's short radio calls tell more to whoever flies high
 * enough to hear them. A Pantsir on one of its wagons keeps its radar off, so that your receiver hears nothing, until you are close. Then you look under the sheets: only the launcher counts. Whoever
 * searches for too long is reported, and fighters come. There is no other clock: the train cannot leave.
 */
export class Ghost extends Train {
  readonly hides: (typeof GHOST_LEVELS)[Level];
  readonly pantsir: Mark;
  /** The one wagon that counts. */ readonly launcher: Mark;
  /** The old empty train on the other line. */ readonly empties: Mark[] = [];
  /** Both pieces of railway, always in the same order. */ readonly ways: Spot[][];
  /** Where a train was seen, or where the radio came from. The radio is always the right train. */
  clue: { pos: Vec3; reach: number; radio: boolean; empty: boolean } | null = null;
  /** Times you heard its radio. */ heard = 0;
  /** Is it talking, and do you hear it now? */ talking = false;
  hears = false;
  readonly scramble: Scramble;
  /** Its radar is on. */
  awake = false;
  /** Somebody has seen or heard the train. From then on everybody knows where it is. */
  found = false;
  foundAt: number | null = null;
  /** Who found it. */
  finder: 'you' | 'two' | 'pantsir' | null = null;
  /** When the fighters set off, or null. */
  sentAt: number | null = null;
  /** Seconds of searching, as the other side counts them. */
  heed = 0;
  /** Somebody beside the line has told you more. */
  hinted = false;
  /** The pieces of the railway, from one break to the other, and which of them have been searched. */
  readonly pieces: { x: number; y: number; z: number; done: boolean }[] = [];
  private goal = 0;
  private call_ = 0;
  private caught = 0;
  private readonly last: number;
  private readonly dice: () => number;
  private moving: boolean;
  private shift: number;
  private warm = 0;
  private warned = false;
  private look2 = 0;
  private at_: Vec3 | null = null;

  constructor(seed: number, load: Loadout = loadout(4, false, 'ag'), level: Level = 'pilot') {
    const { course, stop, line, other, sighting } = lay(seed, level);
    super(seed, load, level, undefined, course);
    this.hides = GHOST_LEVELS[level];
    this.last = stop;
    this.dice = random(seed ^ 0x1a77);
    this.moving = this.dice() < 0.5;
    this.shift = this.span(this.moving);
    this.speed.fill(this.pace);
    // Real tanks, all of them. There is enough to look for here.
    for (const c of this.cars) c.known = !COVERED.has(c.what);
    this.launcher = this.cars.find(c => c.what === 'launchcar')!;
    this.pantsir = this.targets.find(t => t.what === 'pantsir')!;
    this.ways = line ? [other.track, course.track] : [course.track, other.track];
    const [mine, theirs] = [course.track, other.track].map(way => along(way));
    // Its own piece of railway comes first, so that a distance along it gives the number of its piece.
    for (const [at, length] of [[mine, this.length], [theirs, lengthOf(other.track)]] as const) {
      for (let m = GHOST.piece / 2; m < length; m += GHOST.piece) { const p = at(m); this.pieces.push({ x: p.x, y: groundHeight(p.x, p.z), z: p.z, done: false }); }
      // Holes where the rails were blown up.
      for (const m of [20, length - 20]) { const p = at(m); this.scars.push({ id: 900000 + this.scars.length, pos: v3(p.x, groundHeight(p.x, p.z), p.z), what: 'crater', size: 5, way: p.heading, age: 1e5 }); }
    }
    for (let i = 0; i <= GHOST.empties; i++) {
      const p = theirs(other.head - (i ? TRAIN.first + (i - 1) * TRAIN.gap : 0)), t = this.put(i ? 'emptycar' : 'oldengine', [p.x, p.z], p.heading, false);
      t.pos.y = groundHeight(p.x, p.z) + PARTS[t.what].tall + 0.7;
      this.empties.push(t);
    }
    const seen = sighting.real ? this.engine.pos : this.empties[0].pos, d = sighting.off * GHOST.sighting;
    this.clue = { pos: v3(seen.x + Math.sin(sighting.angle) * d, seen.y, seen.z + Math.cos(sighting.angle) * d), reach: GHOST.sighting, radio: false, empty: !sighting.real };
    this.onward(v3());
    this.call_ = GHOST.radio.first[0] + this.dice() * (GHOST.radio.first[1] - GHOST.radio.first[0]);
    const mid = this.pieces.reduce((n, p) => v3(n.x + p.x / this.pieces.length, n.y + p.y / this.pieces.length, n.z + p.z / this.pieces.length), v3());
    this.scramble = new Scramble(this, this.targets.length, mid, seed, load, level, (pos, vel, target, own) => this.launchAtYou(pos, vel, target, own));
  }
  /** The next piece to look at: inside the circle first, then whatever is nearest. */
  private onward(from: { x: number; z: number }) {
    const left = this.pieces.flatMap((p, i) => p.done ? [] : [i]), c = this.clue, inside = c ? left.filter(i => Math.hypot(this.pieces[i].x - c.pos.x, this.pieces[i].z - c.pos.z) < c.reach) : [], gap = (i: number) => Math.hypot(this.pieces[i].x - from.x, this.pieces[i].z - from.z);
    this.goal = (inside.length ? inside : left).sort((a, b) => gap(a) - gap(b))[0] ?? this.goal;
  }
  private span(moving: boolean) { const [a, b] = moving ? GHOST.drives : GHOST.stands; return a + this.dice() * (b - a); }

  // ---- The train ----
  /** It hides, so waiting for the ground crew changes nothing. */
  prepare() {}
  /** Somebody has hit it. */
  private get alarmed() { return this.cars.some(c => c.gone || c.frame.faults.length > 0); }
  protected get pace() { return this.road[0] >= this.last - 60 ? 0 : this.alarmed ? GHOST.flee : this.moving ? GHOST.creep : 0; }
  /** Nobody else can fetch it, and it has nowhere to go. */
  protected get remaining() { return Infinity; }
  protected get stranded() { return 'The train cannot move any more. The rails are broken on both sides, so nobody can fetch it'; }

  // ---- Finding it ----
  /** From how far you would make it out now. */
  get veil() { return (this.speed[0] > 1 || this.alarmed ? GHOST.driving : GHOST.standing) * (this.weapons.load.pod ? GHOST.pod : 1); }
  /** Nets and trees hide it, and its radar is off. */
  protected covert(t: Mark) {
    const old = this.old(t);
    return (old || !this.awake) && (!this.at_ || len(sub(t.pos, this.at_)) > (old ? GHOST.standing * (this.weapons.load.pod ? GHOST.pod : 1) : this.veil));
  }
  /** Part of the empty train. */
  old(t: Mark) { return t.what === 'oldengine' || t.what === 'emptycar'; }
  /** You know that the other train is empty. */
  get emptied() { return this.empties.some(t => t.known); }
  protected there(t: Mark) { return super.there(t) && !(this.old(t) && t.known); }
  get searches() { return true; }
  /** Nets and trees hide it from the camera too, but held on one spot it makes the train out from further away than a glance does. */
  protected finds(t: Mark) { return Math.min(this.keen, GHOST.gaze * (this.old(t) ? GHOST.standing * (this.weapons.load.pod ? GHOST.pod : 1) : this.veil)); }
  protected foundName() { return 'Train'; }
  /** One wagon gives all the others away. */
  protected mapped(t: Mark) { return this.found && !this.old(t); }
  protected newName(t: Mark) { return this.found ? '' : t === this.pantsir && this.awake ? 'Pantsir on the train' : 'Train'; }
  protected watch(s: Flight, dt: number) {
    super.watch(s, dt);
    if (this.found || !this.cars.some(c => super.located(c))) return;
    this.find(this.awake ? 'pantsir' : 'you');
  }
  private find(by: NonNullable<Ghost['finder']>) {
    this.found = true;
    this.foundAt = this.time;
    this.finder = by;
    this.log.push(by === 'two' ? 'Two found the train' : by === 'pantsir' ? 'The Pantsir gave the train away' : 'Found the train');
    if (this.phase === 'strike') this.calls.push({ text: `${this.sentAt === null ? 'You have found it before they sent anybody. ' : ''}One of the covered wagons hides the launcher. Look at them, through the camera or close by, before you fire`, urgent: false });
  }
  /** Its radio: every two minutes or so for a few seconds. Whoever is high enough hears where it comes from. */
  private radioCall(s: Flight, dt: number) {
    const k = GHOST.radio, e = this.engine.pos, d = len(sub(e, s.pos)), was = this.talking;
    this.call_ -= dt;
    this.talking = this.call_ < 0 && !this.engine.gone;
    if (this.call_ < -k.on) { this.call_ = k.off[0] + this.dice() * (k.off[1] - k.off[0]); this.talking = false; }
    if (!was) this.caught = 0;
    this.hears = this.talking && !s.onGround && this.damage.state('electrics') < 2 && d < k.reach && (s.pos.y - e.y) / d > k.over && clearLine(s.pos, v3(e.x, e.y + 5, e.z));
    if (!this.hears || this.caught >= k.catch || (this.caught += dt) < k.catch) return;
    const c = GHOST.circle, reach = clamp(d * c.share, c.least, c.most), a = this.dice() * Math.PI * 2, off = this.dice() * reach * 0.7;
    this.heard++;
    this.clue = { pos: v3(e.x + Math.sin(a) * off, e.y, e.z + Math.cos(a) * off), reach, radio: true, empty: false };
    for (const p of this.pieces) if (Math.hypot(p.x - this.clue.pos.x, p.z - this.clue.pos.z) < reach) p.done = false;
    this.onward(s.pos);
    this.calls.push({ text: `A short radio call from the railway, ${wind(s.pos, this.clue.pos)} of you. The train is inside the circle on your map${this.heard === 1 ? '. The nearer you are, the smaller the circle' : ''}`, urgent: true });
    if (this.heard === 1) this.log.push('Heard the radio of the train');
  }
  /** A circle on the map, until the train is found. */
  get circles() { return this.clue && !this.found && this.phase === 'strike' ? [{ pos: this.clue.pos, reach: this.clue.reach }] : []; }
  /** How much of the railway has been searched, 0 to 1. */
  get searched() { return this.pieces.filter(p => p.done).length / this.pieces.length; }
  /** Twice a second: which pieces of railway you, and Two, can see well enough to say that no train is there. */
  private sweepLine(s: Flight) {
    const { fwd } = axes(s.att), reach = GHOST.standing * (this.weapons.load.pod ? GHOST.pod : 1), mates = this.wings.filter(w => !w.down && !w.hurt && !w.landed);
    for (const p of this.pieces) {
      if (p.done) continue;
      const d = sub(p, s.pos), range = len(d);
      p.done = range < reach && dot(d, fwd) / range > SPOT.cone && !lookThrough(s, p, SPOT.size, this.radar.overcast).blind || mates.some(w => len(sub(p, w.pos)) < reach * 0.8 && clearLine(w.pos, v3(p.x, p.y + 3, p.z)));
    }
    const two = mates.find(w => len(sub(this.engine.pos, w.pos)) < this.veil * 0.8 && len(sub(w.pos, s.pos)) > 2500 && clearLine(w.pos, v3(this.engine.pos.x, this.engine.pos.y + 3, this.engine.pos.z)));
    if (two) {
      this.calls.push({ from: two.who.voice, text: `I see the train. It is ${wind(s.pos, this.engine.pos)} of you, ${Math.max(1, Math.round(len(sub(this.engine.pos, s.pos)) / 1000))} kilometres`, urgent: true });
      this.find('two');
      return;
    }
    const old = this.empties[0], sees = this.emptied ? undefined : mates.find(w => len(sub(old.pos, w.pos)) < reach * 0.8 && len(sub(w.pos, s.pos)) > 2500 && clearLine(w.pos, v3(old.pos.x, old.pos.y + 3, old.pos.z)));
    if (sees) { this.dismiss(); this.calls.push({ from: sees.who.voice, text: 'I see a train, but its wagons are empty. It is not the one we want', urgent: true }); }
    // It moves, so it may have come to a place where you had already looked.
    if (this.pieces.every(p => p.done)) { this.uncover(); this.news = 'You have seen the whole line. The train must have moved: once more'; }
    if (!this.pieces[this.goal].done) return;
    this.onward(this.pieces[this.goal]);
  }
  /** Nobody has to look at the empty train again. */
  private dismiss() {
    for (const t of this.empties) t.known = true;
    if (this.clue?.empty) this.clue = null;
    this.log.push('The other train was empty');
    this.onward(this.pieces[this.goal]);
  }
  /** Search again, but no more than what is still possible. */
  private uncover() { const at = this.pieceOf(this.road[0]), n = GHOST.near / GHOST.piece; this.pieces.forEach((p, i) => p.done = this.hinted && Math.abs(i - at) > n); }
  private pieceOf(m: number) { return clamp(Math.floor(m / GHOST.piece), 0, this.pieces.length - 1); }
  /** The railway on the map, until the train is found. */
  get stretch() { return this.found || this.phase !== 'strike' ? null : this.pieces; }
  /** The next piece of railway nobody has looked at. */
  protected get destination(): Fix {
    if (this.found) return super.destination;
    const p = this.pieces[this.goal];
    return { source: 'FLY TO', name: 'RAILWAY', pos: v3(p.x, p.y, p.z), vel: v3() };
  }
  /** Two flies along both lines from the other end, back and forth, until somebody finds the train. */
  sweep(): Look | null {
    if (this.found || this.phase !== 'strike') return null;
    const all = this.pieces, long = (all.length - 1) * GHOST.piece;
    let run = this.goal * 2 < all.length ? long : 0, way = run ? -1 : 1, then = this.time;
    return {
      spot: () => {
        const dt = this.time - then, w = this.wings.find(q => !q.down && q.order === 'look');
        then = this.time;
        const i = Math.min(all.length - 2, Math.floor(run / GHOST.piece)), a = all[i], b = all[i + 1], f = run / GHOST.piece - i, h = Math.atan2(b.x - a.x, a.z - b.z), p = { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, heading: h }, y = groundHeight(p.x, p.z) + 700, d = w ? Math.hypot(w.pos.x - p.x, w.pos.z - p.z) : Infinity;
        // The place to look at waits until Two is there. From far away Two flies straight and fast instead of keeping pace with it.
        if (d <= 5000) { run += way * 220 * dt; if (run <= 0 || run >= long) { run = clamp(run, 0, long); way = -way; } }
        const to = (x: number, h: number, z: number, vx: number, vz: number): Mover => ({ pos: v3(x, h, z), vel: v3(vx, 0, vz) });
        if (w && d > 5000) { const x = (p.x - w.pos.x) / d, z = (p.z - w.pos.z) / d, px = w.pos.x + x * 200, pz = w.pos.z + z * 200; return to(px, Math.max(groundHeight(px, pz) + 700, w.pos.y - 300), pz, x * 275, z * 275); }
        return to(p.x, y, p.z, Math.sin(p.heading) * 220 * way, -Math.cos(p.heading) * 220 * way);
      },
      open: () => !this.found, near: 0, time: 1, seen: () => '',
    };
  }

  // ---- Being found ----
  /** How near you are to the railway. */
  private reach(p: Vec3) { return this.pieces.reduce((m, q) => Math.min(m, Math.hypot(q.x - p.x, q.z - p.z)), Infinity); }
  /** What the other side has understood so far. */
  get alarm(): 'quiet' | 'uneasy' | 'sent' | 'here' { return this.scramble.up.length ? 'here' : this.sentAt !== null ? 'sent' : this.warned ? 'uneasy' : 'quiet'; }
  /** The longer you search, and the higher you fly, the sooner they send somebody. Once you have found the train, nobody counts any more. */
  private listen(s: Flight, dt: number) {
    if (this.found || s.onGround || this.reach(s.pos) > GHOST.heard) return;
    const up = s.pos.y - groundHeight(s.pos.x, s.pos.z), limit = this.hides.patience;
    this.heed += dt * (1 + clamp((up - GHOST.low) / (GHOST.high - GHOST.low), 0, 1));
    if (!this.warned && this.heed > limit * GHOST.warned) {
      this.warned = true;
      this.calls.push({ text: 'They have heard you along the railway and are calling their headquarters. Find the train soon, or fighters will come. Low down you have longer', urgent: true });
    }
    if (this.sentAt === null && this.heed > limit) this.send(s);
    if (this.hinted || this.sentAt === null || this.time - this.sentAt < GHOST.hint) return;
    this.hinted = true;
    this.uncover();
    this.clue = null;
    const p = this.pieces[this.pieceOf(this.road[0])];
    this.onward(s.pos);
    this.calls.push({ text: `Somebody beside the line has seen the train, ${wind(s.pos, p)} of you. STEER leads there, and your map shows the part that is left`, urgent: true });
  }
  private send(s: Flight) {
    this.sentAt = this.time;
    // From their own side: over the railway, away from your airfield.
    const mid = this.scramble.hold, way = norm(v3(mid.x, 0, mid.z)), right = v3(-way.z, 0, way.x), n = this.scramble.fighters.length;
    this.scramble.fighters.forEach((_, i) => {
      const x = clamp(mid.x + way.x * GHOST.from + right.x * i * 900, -97000, 97000), z = clamp(mid.z + way.z * GHOST.from + right.z * i * 900, -97000, 97000);
      this.scramble.off(i, v3(x, GHOST.over + i * 300, z), scale(way, -GHOST.speed));
    });
    this.log.push(`${big(count(n))} fighter${n > 1 ? 's were' : ' was'} sent after you`);
    const lead = this.scramble.fighters[0].pos;
    this.calls.push({ text: `You have been searching for too long. ${n > 1 ? `${big(count(n))} fighters are` : 'A fighter is'} coming for you from the ${wind(s.pos, lead)}, ${Math.round(len(sub(lead, s.pos)) / 1000)} kilometres away`, urgent: true });
  }

  // ---- The Pantsir ----
  /** Off, it neither sees nor guides anything, and your receiver hears nothing. */
  get silent() { return !this.awake || super.silent; }
  private rouse(s: Flight, dt: number) {
    if (this.awake || this.pantsir.gone) return;
    const reach = GHOST.wakes[this.level], near = (p: Vec3) => this.spots(this.pantsir, p, reach);
    const now = this.alarmed || !s.onGround && near(s.pos) || this.wings.some(w => w.engaged && near(w.pos));
    this.warm = now || this.warm > 0 ? this.warm + dt : 0;
    if (this.warm < GHOST.warmup) return;
    this.awake = true;
    this.log.push('The Pantsir switched its radar on');
    this.calls.push({ text: 'Radar on the railway! That is the Pantsir on the train. Get low, or behind a hill', urgent: true });
  }

  // ---- What you attack ----
  protected wanted(t: Mark) { return this.there(t) && (t === this.launcher && t.known || t === this.pantsir); }
  protected maybe(t: Mark) { return this.there(t) && !t.known && (COVERED.has(t.what) || !this.found && this.old(t)); }
  protected label(t: Mark) { return !t.known && COVERED.has(t.what) ? 'COVERED?' : !t.known && t.what === 'emptycar' ? 'WAGON?' : super.label(t); }
  protected long(t: Mark) { return !t.known && COVERED.has(t.what) ? 'Covered wagon' : t.what === 'emptycar' && !t.known ? 'Wagon' : super.long(t); }
  protected tells(t: Mark) { const k = GHOST.sheet; return COVERED.has(t.what) ? { camera: this.weapons.load.pod ? k.pod : k.camera, eyes: k.eyes, time: TELL.time } : super.tells(t); }
  /** Under the sheet: the launcher, or only lorries. */
  protected recognise(t: Mark) {
    if (this.old(t)) { this.dismiss(); this.news = 'The wagons are empty and the engine is cold. This is not the train'; }
    else if (t === this.launcher) { t.known = true; this.reveal('Eight wheels and a long missile under the sheet: that is the launcher'); }
    else {
      t.known = true;
      this.news = 'Only lorries under that sheet. Leave it alone';
      // The last one that nobody has looked at must be it.
      if (!this.launcher.known && !this.cars.some(c => c.what === 'sheetcar' && this.there(c) && !c.known)) { this.launcher.known = true; this.reveal('Only lorries here too. So the last covered wagon is the launcher'); }
    }
    if (t.id === this.selected && t !== this.launcher) this.picked = false;
  }
  private reveal(text: string) { this.news = text; this.log.push('Found the launcher on the train'); this.calls.push({ text: 'That is the launcher. Destroy it. Nothing else on the train matters', urgent: true }); }
  protected worth(i: number) { return this.targets[i] ? super.worth(i) : 0.1; }
  /** The Pantsir first: with it gone, the rest cannot hurt you much. Fighters only while you have nothing better to do. */
  protected best(s: Flight) {
    const p = this.pantsir, n = this.targets.length, foe = this.found && this.phase === 'strike' ? undefined : this.scramble.up.filter(b => this.scramble.locate(s, b.id)).sort((a, b) => this.effort(s, a.pos, n + a.id) - this.effort(s, b.pos, n + b.id))[0];
    if (foe) return n + foe.id;
    if (this.found && this.phase === 'strike' && this.there(p) && !this.enough(p)) return p.id;
    const cost = (t: Mark) => (t === this.launcher && t.known ? 0 : COVERED.has(t.what) ? 1 : 2) + len(sub(t.pos, s.pos)) / 1e6 + (this.enough(t) ? 100 : 0);
    return this.targets.filter(t => this.eligible(t)).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }
  protected get idle() { return this.found ? 'We have to know which wagon it is first. Staying with you' : 'We have to find it first. Staying with you'; }
  protected after(t: Mark, name: string) {
    const was = t.known;
    t.known = true;
    if (t.what === 'boxcar' || t.what === 'tankcar' || t === this.launcher) this.ignite(t, t.what === 'tankcar' ? 220 : 320);
    if (t === this.launcher) return was ? 'The launcher is destroyed' : 'The launcher was under that sheet. It is destroyed';
    if (this.old(t)) { this.dismiss(); return 'Those wagons were empty. This is not the train'; }
    if (t === this.pantsir) return this.launcher.known ? 'The Pantsir is burning. Now the launcher' : 'The Pantsir is burning. Now look under the sheets';
    return t.what === 'sheetcar' ? 'Only lorries were under that sheet' : t.what === 'engine' ? 'The engine is destroyed. The train is coming to a stop' : `${name} destroyed. We want the launcher`;
  }
  /** Only what you hit yourself was a mistake, not what caught fire beside it. */
  protected lose(t: Mark, how: string, by: 'gun' | 'missile' | 'wing' | 'pair' | '' = '') { if (by && !t.gone && (t.what === 'sheetcar' || this.old(t))) this.wasted++; super.lose(t, how, by); }
  protected fierce(t: Mark) { return super.fierce(t) || t === this.launcher; }
  protected judge() { if (this.launcher.gone) this.phase = 'home'; }

  protected events(s: Flight, dt: number) {
    this.at_ = s.pos;
    if ((this.shift -= dt) <= 0) { this.moving = !this.moving; this.shift = this.span(this.moving); }
    super.events(s, dt);
    if (this.phase === 'strike' && !this.found) {
      this.look2 -= dt;
      if (this.look2 <= 0 && !s.onGround) { this.look2 = 0.5; this.sweepLine(s); }
      this.radioCall(s, dt);
      this.listen(s, dt);
    }
    this.rouse(s, dt);
    this.scramble.run(s, dt);
  }
  /** The engine smokes while it pulls. That is what you look for. */
  get burning() {
    const e = this.engine;
    return [...super.burning, ...(!e.gone && this.speed[0] > 1 ? [{ x: e.pos.x, y: e.pos.y + 2.6, z: e.pos.z, size: 0.13, heat: 0, solid: 0.7, tone: 0.2 }] : [])];
  }

  // ---- Fighters in the air come after everything on the ground ----
  private jet(i: number) { return this.scramble.fighters[i - this.targets.length]; }
  protected alive(): (Target | null)[] { return [...super.alive().map((t, i) => t && this.targets[i] === this.pantsir ? { ...t, emits: this.awake } : t), ...this.scramble.fighters.map(b => b.gone ? null : b)]; }
  protected flying() { return [...super.flying(), ...this.scramble.fighters.map(b => !b.gone)]; }
  protected menaces(s: Flight) { return [...super.menaces(s), ...this.scramble.after(s)]; }
  get hunt(): Hunt { return { ...super.hunt, none: this.phase === 'strike' ? this.idle : undefined }; }
  protected wound(h: Hit) { if (h.target >= this.targets.length) this.scramble.take(h); else super.wound(h); }
  fix(s: Flight): Fix | null { const b = this.jet(this.selected); return b ? this.scramble.locate(s, b.id) ?? (this.phase === 'strike' ? this.destination : null) : super.fix(s); }
  others(s: Flight): Other[] { return [...super.others(s), ...this.scramble.sighted(s, this.selected)]; }
  get traces() { return this.scramble.traces; }
  stalker(s: Flight) { return this.scramble.stalker(s); }
  watched(s: Flight) { return super.watched(s) ?? this.scramble.watched(s); }

  alert(s: Flight): string {
    const m = this.threat(s);
    if (!this.crew && m?.heat) return `Missile, ${said(m)}, ${(m.range / 1000).toFixed(1)} km. ${escape(m, 'Turn hard and drop flares (H)')}`;
    if (!this.crew && !m && this.scramble.up.length) { const t = this.scramble.alert(s); if (t.startsWith('Fighter')) return t; }
    return super.alert(s);
  }
  objective(s: Flight): string {
    const up = this.scramble.up.length, air = up ? `\n${big(count(up))} ${up > 1 ? 'fighters are' : 'fighter is'} in the air. They do not follow you home` : '';
    if (this.phase === 'home') return `The launcher is destroyed. Return home and land${air}`;
    if (this.phase !== 'strike') return '';
    if (s.onGround && !s.flown) return 'The train is somewhere on the marked railway. Take off and follow STEER to the circle, where a train was seen';
    if (!this.found) return `Find the train on the marked railway. Searched: ${Math.round(this.searched * 100)}%\n${this.hears ? 'You hear its radio' : { quiet: this.clue?.radio ? 'Its radio came from the circle. Look for smoke' : 'Look for smoke, or climb and listen for its radio', uneasy: 'They have heard you. Fighters will come soon', sent: 'Fighters are coming for you', here: 'Fighters are coming for you' }[this.alarm]}`;
    const left = this.cars.filter(c => this.maybe(c)).length;
    return `${this.launcher.known ? 'Destroy the launcher' : `Find the launcher: ${count(left)} covered wagon${left === 1 ? '' : 's'} to look at`}\n${!this.pantsir.gone ? 'The Pantsir guards the train. Destroy it first, or stay low' : this.launcher.known ? 'Nothing else on the train matters' : 'Look through the camera from 3.5 km, or fly past. Q changes the wagon'}`;
  }
}
