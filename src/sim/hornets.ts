import { type Edge, type Mark, type Spot, big, clock, count, radarsLeft } from './border';
import type { Flight } from './flight';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { v3 } from './math';
import { SHERSHEN, Shershen, add, flat } from './shershen';
import type { Hunt } from './wingman';

export { looksInto } from './shershen';

/**
 * Real open land near Sumy: a field on the Ukrainian side, three places for radars beyond the border 2.2 km or more from the nearest mapped house, and ways between
 * them that a working radar can look into for a few hundred metres at most while a helicopter stays 18 m above the ground. Each leg ends where the next radar is just hidden. That
 * anything stands or flies there is invented. `gun`: along the last leg, on which side of it, and where. `exit`: back over your own side.
 */
export const GROUNDS: { sites: Spot[]; legs: Spot[][]; gun: { along: number; side: number; at: Spot }; exit: Spot }[] = [
  { sites: [[36375, -38625], [44375, -39125], [53375, -38875]], exit: [39750, -35250], gun: { along: 2800, side: -1, at: [42556, -39864] }, legs: [
    [[28500, -29000], [28500, -29500], [29000, -30000], [29000, -30750], [29250, -31000], [29250, -31500], [31750, -34000], [32750, -34000], [33250, -34500], [34000, -34500], [34500, -35000]],
    [[34500, -35000], [35000, -35000], [36500, -36500], [36500, -38500], [39500, -41500], [40500, -41500], [40750, -41750], [41000, -41750]],
    [[41000, -41750], [41000, -41250], [41500, -40750], [41500, -40000], [42500, -39000], [45250, -39000], [45500, -38750], [49250, -38750]]] },
  { sites: [[52375, -33875], [60625, -37125], [68625, -32375]], exit: [59000, -25750], gun: { along: 1600, side: -1, at: [60100, -34150] }, legs: [
    [[42000, -27500], [44500, -27500], [45000, -28000], [47750, -28000], [49250, -29500], [49500, -29500], [50250, -30250]],
    [[50250, -30250], [50250, -30000], [51250, -29000], [51500, -29000], [51750, -28750], [53500, -28750], [54500, -29750], [55250, -29750], [55500, -30000], [55750, -30000], [56250, -30500], [56250, -30750], [56500, -31000], [56500, -31500], [58500, -33500]],
    [[58500, -33500], [64500, -33500]]] },
  { sites: [[60625, -37125], [63625, -47375], [55125, -52375]], exit: [63250, -33500], gun: { along: 3000, side: 1, at: [61317, -45551] }, legs: [
    [[54000, -27500], [54000, -28000], [54500, -28500], [54500, -28750], [54750, -29000], [54750, -29250], [55500, -30000], [55750, -30000], [56250, -30500], [56250, -30750], [56500, -31000], [56500, -31500], [58500, -33500]],
    [[58500, -33500], [59500, -33500], [60000, -34000], [60000, -35000], [60250, -35250], [60250, -35500], [60500, -35750], [60500, -37000], [60750, -37250], [60750, -37500], [61000, -37750], [61000, -38750], [61250, -39000], [61250, -41000], [61500, -41250], [61500, -42000], [61750, -42250], [61750, -42500], [62500, -43250]],
    [[62500, -43250], [62000, -43250], [60750, -44500], [60750, -45250], [57250, -48750]]] },
];
export const HORNETS = {
  ...SHERSHEN,
  /** How many of them must come back. */
  need: 2,
  /** The hidden gun: how far it reaches them, how far back they stay, seconds until they have found a way round it, and how far round they go. */
  gun: { range: 1300, back: 1750, wait: 40, wide: 1800, long: 1900 },
  /** Once nobody has missiles left, the last site is yours, for this many seconds. */
  yours: 240,
};
/** `waves`: fighters that come after they set off, and after each site that falls. `quiet`: this site switches on only once the first is gone. `slack`: seconds of fuel to spare. `lurk`: seconds a fighter stays over its radar between two attacks. `darts`: missiles each carries for the helicopters, besides the one or two for you. */
export const HORNET_LEVELS: Record<Level, { sites: number; waves: number[]; quiet: boolean; gun: boolean; slack: number; flares: number; lurk: number; darts: number }> = {
  cadet: { sites: 2, waves: [1, 1], quiet: false, gun: false, slack: 480, flares: 0.35, lurk: 50, darts: 4 },
  pilot: { sites: 3, waves: [1, 2], quiet: false, gun: true, slack: 360, flares: 0.45, lurk: 40, darts: 4 },
  veteran: { sites: 3, waves: [1, 2], quiet: true, gun: true, slack: 270, flares: 0.5, lurk: 40, darts: 3 },
};
/** The same as earlier days of a campaign have changed it. */
export const hornetRules = (level: Level, edge?: Edge) => ({ ...HORNET_LEVELS[level], sites: radarsLeft(HORNET_LEVELS[level].sites, edge) });
/**
 * Four of our own attack helicopters, Shershen, creep towards air defence sites below their radar and destroy them one after the other. Fighters come for them,
 * and shelter inside the circles of the sites that still stand. You keep the fighters away; each site that falls opens more of the sky. All of it is invented.
 */
export class Hornets extends Shershen {
  readonly rules: (typeof HORNET_LEVELS)[Level];
  readonly place: (typeof GROUNDS)[number];
  /** What became of the hidden gun. */ gunWas: 'none' | 'hidden' | 'found' | 'round' | 'gone' = 'none';
  /** Seconds until they were back. */ backAt: number | null = null;
  /** Seconds they still wait in front of a gun. */ held = 0;
  private detour = false;

  constructor(seed: number, load: Loadout = loadout(4), level: Level = 'pilot', edge: Edge = {}) {
    super(seed, load, level, 'ir', edge);
    const r = this.rules = hornetRules(level, edge), place = this.place = GROUNDS[edge.site ?? Math.floor(this.roll() * GROUNDS.length)];
    place.sites.slice(0, r.sites).forEach((p, i) => this.put('radar', p, undefined, !(r.quiet && i === 1)));
    if (r.gun && r.sites === 3) { this.put('gun', place.gun.at, undefined, false); this.gunWas = 'hidden'; }
    this.muster(seed, load, level, { ...r, legs: place.legs.slice(0, r.sites), exit: place.exit });
  }

  // ---- The hidden gun ----
  /** How far beside the way they fly at this point once they go round the gun. */
  protected aside(m: number) {
    const g = HORNETS.gun, k = m - this.gunAt;
    return !this.detour || Math.abs(k) > g.long ? 0 : -this.place.gun.side * g.wide * 0.5 * (1 + Math.cos(Math.PI * k / g.long));
  }
  private get gunAt() { return (this.ends[1] ?? 0) + this.place.gun.along; }
  private get gun(): Mark | undefined { return this.targets.find(t => t.what === 'gun'); }
  /** The gun nobody saw stops them, until you destroy it or they have found a way round it. */
  protected onWay(goal: number, dt: number) {
    const k = HORNETS, g = this.gun, near = g && !g.gone ? flat(g.pos, this.lead.pos) : Infinity;
    if (this.detour && Math.abs(this.road - this.gunAt) < k.gun.long) goal *= 0.85;
    if (g && !this.detour && this.leg === this.rules.sites - 1) {
      if (!this.held && near < (g.known ? k.gun.back : k.gun.range)) {
        this.held = k.gun.wait;
        const shot = !g.known;
        if (shot) { this.found(g); this.blast(add(this.lead.pos, v3(25, 18, -20)), 5); }
        this.call(shot ? 'A gun is firing at us that nobody saw! We are backing off' : 'There is that gun on our way. We hold here');
        this.calls.push({ text: 'Destroy the gun, or they look for a way round it. That costs them a minute', urgent: false });
        this.log.push('A gun stopped the helicopters');
      }
      if (this.held > 0) {
        goal = near < k.gun.back ? -24 : 0;
        if ((this.held -= dt) <= 0) { this.detour = true; this.gunWas = 'round'; this.call('We have found a way round the gun. Going on'); this.log.push('The helicopters went round the gun'); }
      }
    }
    if (this.held > 0 && g?.gone) { this.held = 0; this.detour = false; this.call('The gun is gone. Thank you. We are going on'); }
    return goal;
  }
  protected opened() {
    const quiet = this.targets.find(t => t.radar && !t.gone && !t.known);
    if (quiet) { quiet.known = true; this.calls.push({ text: 'Another radar has just switched on. It is on your map now', urgent: true }); this.log.push('A radar that had been silent switched on'); }
  }
  protected dry() {
    const n = this.sites.length;
    this.left = Math.min(this.left, HORNETS.yours * n);
    this.call(`We have no missiles left. ${n > 1 ? `The last ${count(n)} sites are` : 'The last site is'} yours, with the cannon`);
  }

  // ---- What is known ----
  private found(t: Mark) { t.known = true; if (this.gunWas === 'hidden') this.gunWas = 'found'; }
  protected wanted(t: Mark) { return t.what === 'gun' && t.known && !t.gone; }
  protected maybe(t: Mark) { return t.what === 'gun' && !t.gone && !t.known; }
  protected recognise(t: Mark) { this.found(t); this.news = 'A gun under a net, close to Shershen\'s way. It is on your displays now'; this.log.push('You found a hidden gun'); this.call('Thank you. We had not seen that gun', false); }
  /** Two carries nothing for the ground here. */
  protected free() { return false; }
  protected get idle() { return 'No fighter that I can reach outside the circles. Staying with you'; }
  /** Two does not follow a fighter into a circle. */
  get hunt(): Hunt { const h = super.hunt; return { ...h, targets: this.alive().map((t, i) => t && i >= this.targets.length && !this.inside(t.pos) ? t : null), none: this.phase === 'strike' ? this.idle : undefined }; }
  protected one(i: number) { return this.hunt.targets[i] ?? null; }
  protected best(s: Flight) {
    const foe = super.best(s), g = this.gun;
    return foe >= 0 ? foe : g && this.seen(g) && this.held > 0 ? g.id : this.empty && this.up[0] ? this.up[0].id : -1;
  }

  // ---- What happens ----
  protected events(s: Flight, dt: number) {
    this.escort(s, dt);
    if (this.state === 'back') this.left = Infinity;
    // A gun that fires at you gives itself away.
    for (const t of this.targets) if (this.maybe(t) && t.burst > 0) this.recognise(t);
    this.prefer(s);
  }
  protected after(t: Mark, name: string) {
    if (t.what === 'gun') { this.gunWas = 'gone'; return `${name} destroyed`; }
    // The next site has its own missiles.
    this.shots = Math.max(this.shots, this.skill.stock);
    const n = this.sites.length;
    return n ? `Radar destroyed. ${big(count(n))} more, and that circle is gone` : 'The last radar is destroyed. The sky is open';
  }
  protected judge() {
    const k = HORNETS;
    if (this.living.length < k.need) { this.phase = 'failed'; this.failure = this.living.length ? 'Only one of the helicopters was left' : 'All the helicopters were shot down'; return; }
    if (this.state === 'back' && this.living.every(h => h.safe)) {
      this.state = 'safe';
      this.backAt = this.time;
      this.phase = 'home';
      this.hunters.goHome();
      this.call(this.living.length === k.count ? 'We are over our own side, all four of us. Thank you' : `We are over our own side, ${count(this.living.length)} of us. Thank you for those`);
      return;
    }
    if (this.left > 0) return;
    this.phase = 'failed';
    this.failure = this.empty ? 'The last radar was still working when time ran out' : 'The helicopters ran low on fuel and had to turn back';
  }
  protected get hurry() { return this.empty ? 'The chance is gone' : 'Shershen has to turn back'; }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'All the radars are down and Shershen is back. Return home and land';
    if (this.phase !== 'strike') return '';
    const foes = this.hunters.up.length, n = this.sites.length;
    if (this.state === 'wait') return `${s.onGround && !s.flown ? 'Take off and follow' : 'Follow'} STEER to our helicopters, Shershen\nThey set off when you are there${this.due > 0 ? `, or without you in ${clock(this.due)}` : ''}`;
    const them = `Shershen: ${this.living.length} of ${HORNETS.count}. `;
    const air = foes ? `${big(count(foes))} fighter${foes > 1 ? 's' : ''} in the air. ${this.jet(this.selected) && this.inside(this.jet(this.selected)!.pos) ? 'It hides in a circle. Wait outside, or go in low' : 'Keep them off Shershen'}` : '';
    const doing = this.down ? 'They stand on the ground. Hold J to send them on' : this.held > 0 ? `A gun stops them. They go round it in ${Math.ceil(this.held)} s` : this.empty ? `The ${this.sites.length > 1 ? 'other radars are' : 'last radar is'} yours. Fly low and use the cannon` : this.state === 'fire' ? 'Shooting at the radar' : this.state === 'back' ? 'On their way home' : `${((this.ends[this.leg] - this.road) / 1000).toFixed(1)} km to the next radar`;
    return `${them}Radars left: ${n}${this.left < 600 ? `. Fuel for ${clock(this.left)}` : ''}\n${air || doing}${foes && !this.down && this.state !== 'back' ? '. Hold J: they land and wait' : foes && this.down ? '. Hold J: they go on' : ''}`;
  }
}
