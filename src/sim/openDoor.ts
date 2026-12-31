import { type Edge, type Mark, type Spot, big, clock, count, sub } from './border';
import { withBunkers } from './bunkers';
import type { Flight } from './flight';
import type { Fix } from './intercept';
import type { Level } from './levels';
import { type Loadout, RAILS, type Rails, type Store } from './loadout';
import { type Vec3, len, v3 } from './math';
import { type Hind, SHERSHEN, Shershen, flat } from './shershen';
import { groundHeight } from './terrain';
import { type Target } from './weapons';
import type { Hunt, Wingman } from './wingman';

/**
 * Real open land near Sumy, checked by calculation: radars 2.3 km or more from the nearest mapped house, and ways that a working radar can look into for a few hundred metres at most while a helicopter
 * stays 18 m above the ground. What stands there is invented. `spare`: where another radar arrives later. `wait`: from here they can shoot at it. `see`: how high one of them must climb to see the depot. `late`: seconds by which the way
 * is longer than in the centre: the shells leave so much later.
 */
export const DOORS: { name: string; depot: Spot; radars: [Spot, Spot]; spare: Spot; wait: Spot; exit: Spot; see: number; legs: [Spot[], Spot[]] }[] = [
  { name: 'west', depot: [24000, -48750], radars: [[20250, -42250], [20750, -50500]], spare: [18250, -49250], wait: [21000, -46250], exit: [21750, -39250], see: 10, legs: [
    [[24250, -33000], [21000, -36250], [21000, -37000], [22000, -38000], [22000, -38750]],
    [[22000, -38750], [22000, -39750], [21750, -40000], [21750, -40250], [21500, -40500], [21500, -44750], [21000, -45250], [21000, -46250]]] },
  { name: 'centre', depot: [47500, -43500], radars: [[43250, -41250], [53250, -39250]], spare: [51750, -40500], wait: [51250, -36250], exit: [54250, -30000], see: 100, legs: [
    [[38250, -36500], [38500, -36750], [41500, -36750], [41750, -37000], [42500, -37000], [42750, -37250], [43000, -37250], [43500, -37750], [45250, -37750]],
    [[45250, -37750], [46000, -37750], [48250, -35500], [49000, -35500], [49750, -34750], [50500, -34750], [51500, -35750]]] },
  { name: 'east', depot: [58250, -32750], radars: [[54000, -34500], [62000, -37500]], spare: [53750, -38250], wait: [57750, -37500], exit: [54000, -29750], see: 10, legs: [
    [[41500, -32250], [41750, -32500], [45000, -32500], [46750, -34250], [49000, -34250], [49500, -33750], [49750, -33750], [50000, -34000]],
    [[50000, -34000], [50250, -34000], [50750, -34500], [50750, -34750], [51000, -35000], [51000, -36250], [51750, -37000], [52500, -37000], [52750, -37250], [53000, -37250], [53250, -37500], [57750, -37500]]] },
];
export const OPEN = {
  /** Helicopters that must come back. */ need: 2,
  /** Seconds before the spare radar switches on at which you are warned. */ warn: 45,
  /** With this many left, one of them climbs and marks a full bunker, and looks for so many seconds. */ scouts: 3, look: 4,
  /** So near the depot, in metres, a radar that covers it can have a falling bomb shot down. */ net: 2500,
  /** What Two carries. */ two: { ir: 2, gbu: 2 },
};
/**
 * `bunkers`, `full`, `bait`: as in the depot mission. `guns`: at the depot. `waves`: fighters after the helicopters set off, and after each radar. `open`: seconds until the spare radar closes the door again.
 * `stop`: chance that a bomb is shot down while a radar covers the depot. `flares`, `lurk`, `darts`: as in Hornets.
 */
export const OPEN_LEVELS: Record<Level, { bunkers: number; full: number; bait: number; guns: number; waves: number[]; open: number; stop: number; flares: number; lurk: number; darts: number }> = {
  cadet: { bunkers: 6, full: 2, bait: 0, guns: 1, waves: [1, 1], open: 150, stop: 0.8, flares: 0.35, lurk: 50, darts: 4 },
  pilot: { bunkers: 8, full: 3, bait: 1, guns: 1, waves: [1, 1, 1], open: 80, stop: 0.8, flares: 0.45, lurk: 40, darts: 4 },
  veteran: { bunkers: 10, full: 3, bait: 2, guns: 2, waves: [1, 1, 1], open: 75, stop: 0.85, flares: 0.5, lurk: 40, darts: 3 },
};
const fit = (belly: Store | null, inner: Store | null, outer: Store | null): Rails => [belly, belly, inner, inner, outer, outer, 'ir', 'ir'];
/** Suggested loads. No radar hunters and no glide bombs: with them you could do it without the helicopters. */
export const OPEN_LOADS: { name: string; rails: Rails }[] = [
  { name: 'Bombs and missiles', rails: fit('gbu', 'gbu', 'rdr') }, { name: 'More for the fighters', rails: fit('gbu', 'ir', 'rdr') }, { name: 'Plain bombs to throw', rails: fit('mk', 'mk', 'rdr') },
];
const standard = (): Loadout => ({ rails: RAILS.map((_, i) => OPEN_LOADS[0].rails[i]), pod: false });

/**
 * Four attack helicopters go first and destroy the two radars that guard an ammunition depot. You keep the fighters away from them. Then the door is open: you and Two bomb the full bunkers,
 * before another radar arrives and closes it. Whoever keeps the helicopters there can have that one shot too. All of it is invented.
 */
export class OpenDoor extends withBunkers(Shershen) {
  readonly rules: (typeof OPEN_LEVELS)[Level];
  readonly place: (typeof DOORS)[number];
  readonly site: Vec3;
  readonly total: number;
  /** `shut` until both radars have fallen, `closed` once the spare one works. */
  door: 'shut' | 'open' | 'closed' = 'shut';
  /** When it opened, and when the spare radar switches on. */ openedAt: number | null = null;
  shutAt = Infinity;
  /** The radar that comes later. */ readonly spare: Mark;
  /** You asked them to stay. */ asked = false;
  /** Which bunker they marked for you, or -1. */ marked = -1;
  /** Bombs that were shot down. */ stopped = 0;
  /** When they were all back. */ backAt: number | null = null;
  private warned = false;
  /** One of them climbs to look at the depot: which one, and for how long it has seen it. */
  private scout: Hind | null = null;
  private looked = 0;
  /** What Two has left, and which of them the next order uses. */
  private readonly racks: Record<'ir' | 'gbu', number> = { ...OPEN.two };
  private rack: 'ir' | 'gbu' = 'ir';

  constructor(seed: number, load: Loadout = standard(), level: Level = 'pilot', edge: Edge = {}) {
    super(seed, load, level, 'ir', edge);
    const r = this.rules = OPEN_LEVELS[level], place = this.place = DOORS[edge.site ?? Math.floor(this.roll() * DOORS.length)], [cx, cz] = place.depot;
    for (const p of place.radars) this.put('radar', p);
    this.spare = this.put('radar', place.spare, undefined, false);
    const at = this.store(place.depot, this.roll() * Math.PI, r), a = this.roll() * Math.PI * 2;
    for (let i = 0; i < r.guns; i++) this.put('gun', at(Math.sin(a + i * 2.1) * 470, Math.cos(a + i * 2.1) * 330));
    this.total = r.full;
    this.site = v3(cx, groundHeight(cx, cz), cz);
    this.muster(seed, load, level, { legs: place.legs, exit: place.exit, waves: r.waves, lurk: r.lurk, darts: r.darts, flares: r.flares });
  }

  // ---- The door ----
  /** The two radars that hold it shut. */
  private get bolts() { return this.targets.slice(0, 2).filter(t => !t.gone); }
  /** Seconds until the spare radar works, while the door is open. */
  get closing() { return this.door === 'open' && !this.spare.gone ? Math.max(0, this.shutAt - this.time) : Infinity; }
  protected there(t: Mark) { return super.there(t) && (t !== this.spare || t.known); }
  get sites() { return super.sites.filter(t => this.there(t)); }
  protected last() { if (this.spare.gone) this.leave('That one is gone too. The door stays open. We are coming home'); else this.open(); }
  protected dry() {
    if (this.leg > 1) { this.leave('We have no missiles left for it. We are coming home'); return; }
    this.call(`We have no missiles left. The ${this.bolts.length > 1 ? 'two radars are' : 'last radar is'} yours`);
  }
  private open() {
    this.door = 'open';
    this.openedAt = this.time;
    this.shutAt = this.time + this.rules.open;
    this.leg = 2;
    this.down = false;
    this.log.push('Both radars were gone: the way to the depot was open');
    const early = this.state === 'wait';
    if (early) { this.state = 'back'; for (const h of this.hinds) h.safe = true; return; }
    this.call('The door is open. It is your turn', true);
    if (this.living.length >= OPEN.scouts && this.standing) { this.state = 'stay'; this.scout = this.living[this.living.length - 1]; }
    else this.leave();
  }
  private leave(words = '') { this.scout = null; this.asked = false; if (this.state === 'back' || this.state === 'safe') return; this.state = 'back'; if (words) this.call(words, true); }
  /** They have climbed high enough to look into the depot. */
  private scan(dt: number) {
    const h = this.scout;
    if (!h) return;
    if (h.lost) { this.scout = null; if (!this.asked) this.leave(); return; }
    if (h.pos.y - groundHeight(h.pos.x, h.pos.z) < Math.max(this.place.see, SHERSHEN.height) - 4 || (this.looked += dt) < OPEN.look) return;
    const t = this.targets.find(q => this.wanted(q) && !q.known);
    this.scout = null;
    if (t) { t.known = true; this.marked = t.id; this.call('We can see the depot. One full bunker is marked for you', true); this.log.push('The helicopters marked a full bunker'); }
    if (!this.asked) this.leave();
  }
  protected lift(h: Hind) { return h === this.scout ? Math.max(this.place.see, SHERSHEN.height) : null; }
  protected slot(i: number): Spot {
    const [x, z] = this.place.wait;
    return this.asked && !this.scout && (this.state === 'stay' || this.state === 'fire') ? [x + (i - 1.5) * 60, z] : super.slot(i);
  }
  /** The held key. While they work it means: land and wait, or go on. Once the door is open: stay for the next radar, or go home. */
  shelter() {
    if (this.door === 'shut' || this.phase !== 'strike') { super.shelter(); return; }
    if (this.state === 'safe' || !this.living.length) return;
    if (this.asked) { this.leave('Understood. We are coming home'); this.log.push('You sent the helicopters home'); return; }
    if (this.spare.gone || !this.standing) { this.call('There is nothing left for us here', false); return; }
    if (!this.shooter) { this.call('We have no missiles left. We cannot help you here', false); return; }
    this.asked = true;
    this.state = 'stay';
    this.call('We stay. If another radar comes, we shoot at it', true);
    this.log.push('You asked the helicopters to stay');
  }
  private gate() {
    if (this.door === 'shut') { if (!this.bolts.length && this.state !== 'fire') { if (this.state === 'go') this.summon(); this.open(); } return; }
    if (this.spare.gone) { if (this.door === 'closed') { this.door = 'open'; this.log.push('The spare radar was destroyed'); } }
    else if (this.door === 'open') {
      if (!this.warned && this.closing <= OPEN.warn) { this.warned = true; this.calls.push({ text: `Another radar is setting up near the depot. It works in ${Math.ceil(this.closing)} seconds`, urgent: true }); }
      if (this.closing <= 0) {
        this.door = 'closed';
        this.spare.known = true;
        this.shots = Math.max(this.shots, this.skill.stock);
        this.calls.push({ text: 'The new radar has switched on. The door is closed. Stay low', urgent: true });
        this.log.push('Another radar closed the way to the depot');
      }
    }
    if (this.asked && this.state === 'stay' && this.spare.gone) this.leave('That radar is gone. We are coming home');
    if (this.asked && this.state === 'stay' && !this.scout && this.there(this.spare) && flat(this.lead.pos, v3(this.place.wait[0], 0, this.place.wait[1])) < 250) { this.state = 'fire'; this.aiming = 6; }
  }

  /** Bombs that have had their one chance of getting through. */
  private readonly tested = new Set<number>();
  /** What the door is for: as long as a radar covers the depot, most bombs are shot down on their way. */
  protected intercept() {
    super.intercept();
    if (!this.up.length || this.silent) return;
    for (const m of this.weapons.flying) {
      if (m.spent || m.kind !== 'gbu' && m.kind !== 'mk' || m.age < 1 || this.tested.has(m.id) || len(sub(m.pos, this.site)) > OPEN.net) continue;
      this.tested.add(m.id);
      if (this.roll() >= this.rules.stop) continue;
      m.spent = true;
      m.trail.length = 0;
      this.stopped++;
      this.blast(m.pos, 10);
      this.news = `Their missiles shot down ${m.wing ? 'the bomb from Two' : 'your bomb'}. ${this.door === 'shut' ? 'Wait until the door is open' : 'The new radar guards the depot'}`;
      this.log.push(this.news.replace(/\. .*/, ''));
    }
  }

  // ---- What is known ----
  protected maybe(t: Mark) { return t.what === 'bunker' && !t.gone && !t.known; }
  /** The depot is on the map. Its bunkers show once you see them, and which are full once you have looked. */
  protected seen(t: Mark) { return this.there(t) && (t.known || t.what === 'bunker') && this.located(t); }
  /** With the door open STEER leads to the depot, unless you chose something else. */
  fix(s: Flight): Fix | null {
    if (this.selected < 0 && this.phase === 'strike' && this.door === 'open' && this.bombs && this.standing) return { source: 'FLY TO', name: 'DEPOT', pos: { ...this.site }, vel: v3() };
    return super.fix(s);
  }
  /** Shershen has marked it for you, or told you of the new radar. */
  protected mapped(t: Mark) { return (t.what === 'bunker' || t === this.spare) && t.known; }
  protected covert(t: Mark) { return !t.known && t.what !== 'bunker'; }
  /** Bombs of yours are left. */
  get bombs() { return this.weapons.count('gbu') + this.weapons.count('mk'); }
  /** The bunkers stand close together, so here simply the nearest: counting direction would only make the choice jump between neighbours as you pass. */
  protected best(s: Flight) {
    if (this.door !== 'shut' && this.bombs) {
      const cost = (t: Mark) => flat(t.pos, s.pos) * (t.known ? 1 : 3) * (this.enough(t) ? 100 : 1), t = this.targets.filter(t => this.there(t) && this.located(t) && (this.maybe(t) || this.wanted(t))).sort((a, b) => cost(a) - cost(b))[0];
      if (t) return t.id;
    }
    return super.best(s);
  }

  // ---- Two ----
  protected get idle() { return this.door === 'shut' ? 'No fighter that I can reach outside the circles. Staying with you' : this.standing ? 'Find a full bunker first. Staying with you' : 'Nothing left to attack. Staying with you'; }
  /** What Two would use now: missiles while the door is shut or when protecting you, bombs once a full bunker is known. */
  private fits(w: Wingman): 'ir' | 'gbu' {
    if (w.order === 'cover') return 'ir';
    if (w.order === 'target' && w.target >= 0) return w.target >= this.targets.length ? 'ir' : 'gbu';
    return this.door === 'open' && this.racks.gbu > 0 && this.targets.some(t => t.known && this.wanted(t) && !this.enough(t)) ? 'gbu' : 'ir';
  }
  private hand() {
    const w = this.wing;
    if (!w?.watches) return;
    this.racks[this.rack] = w.missiles;
    this.rack = this.fits(w);
    w.load({ [this.rack]: this.racks[this.rack] });
  }
  /** Two does not follow a fighter into a circle, and bombs only what is certainly full. */
  private fair(i: number, t: Target | null) { return !t ? null : i >= this.targets.length ? this.inside(t.pos) ? null : t : t.is && this.targets[i].known && this.wanted(this.targets[i]) && this.door !== 'shut' ? t : null; }
  get hunt(): Hunt {
    const n = this.targets.length, ir = this.rack === 'ir';
    return { ...super.hunt, carries: { [this.rack]: this.racks[this.rack] }, none: this.phase === 'strike' ? this.idle : undefined, targets: this.alive().map((t, i) => (i >= n) === ir && !(i < n && this.enough(this.targets[i])) ? this.fair(i, t) : null) };
  }
  protected one(i: number) { return this.fair(i, this.alive()[i] ?? null); }

  // ---- What happens ----
  protected events(s: Flight, dt: number) {
    this.escort(s, dt);
    this.burn(s);
    this.scan(dt);
    this.gate();
    this.hand();
    this.prefer(s);
  }
  protected after(t: Mark, name: string) {
    if (t.what !== 'radar') return super.after(t, name);
    // The next one has its own missiles.
    this.shots = Math.max(this.shots, this.skill.stock);
    return t === this.spare ? 'The new radar is destroyed. The door stays open' : this.bolts.length ? 'Radar destroyed. One more, and the way to the depot is open' : 'Both radars are destroyed. The way to the depot is open';
  }
  protected judge() {
    const n = this.living.length;
    if (n < OPEN.need) { this.phase = 'failed'; this.failure = n ? 'Only one of the helicopters was left' : 'All the helicopters were shot down'; return; }
    if (this.state === 'back' && this.living.every(h => h.safe)) {
      this.state = 'safe';
      this.backAt = this.time;
      this.call(n === SHERSHEN.count ? 'We are over our own side, all four of us. Thank you' : `We are over our own side, ${count(n)} of us. Thank you for those`, true);
    }
    if (!this.standing) {
      if (this.state === 'wait') { this.state = 'safe'; this.backAt = this.time; }
      if (this.state === 'safe') { this.phase = 'home'; this.hunters.goHome(); }
      else { this.down = false; this.leave('The depot is burning. We are coming home'); }
      return;
    }
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'The depot is destroyed and Shershen is back. Return home and land';
    if (this.phase !== 'strike') return '';
    const n = this.living.length, them = `Shershen: ${n} of ${SHERSHEN.count}`;
    if (this.state === 'wait') return `${s.onGround && !s.flown ? 'Take off and follow' : 'Follow'} STEER to our helicopters, Shershen\nThey set off when you are there${this.due > 0 ? `, or without you in ${clock(this.due)}` : ''}`;
    if (this.door === 'shut') return `Guard Shershen. ${big(count(this.bolts.length))} radar${this.bolts.length > 1 ? 's' : ''} left before the door opens\n${them}. Hold J: they ${this.down ? 'go on' : 'land and wait'}`;
    if (!this.standing) return `The depot is burning. Guard Shershen on the way home\n${them}`;
    const found = this.targets.filter(t => this.wanted(t) && t.known).length;
    return `Bomb the depot. Full bunkers left: ${this.standing}, found: ${found}\n${this.closing < Infinity ? `The door closes in ${clock(this.closing)}` : this.door === 'closed' ? 'A radar watches the depot. Stay low' : 'The door stays open'}. ${them}${this.state === 'safe' ? ', back home' : this.asked ? '. Hold J: they go home' : this.shooter && !this.spare.gone ? '. Hold J: they stay for the next radar' : ''}`;
  }
}
