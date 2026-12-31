import type { Flight } from './flight';
import type { Fix } from './intercept';
import { type Edge, BorderRaid, type Mark, type Spot, sub, radarsLeft } from './border';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, len, v3 } from './math';
import { clearLine } from './radar';

/** Real clearings beside woods north of the border, 1.3 km or more from the nearest mapped house. What stands there is invented. */
export const CLEARINGS: { camps: Spot[]; radars: Spot[] }[] = [
  { camps: [[44000, -40750], [40500, -41750], [40500, -40000], [42000, -42000], [42750, -40000]], radars: [[46750, -37500], [39750, -39750], [47000, -39750], [40750, -38250]] },
  { camps: [[37500, -54250], [34500, -56500], [35750, -55500], [35750, -54000], [37000, -56000]], radars: [[33000, -60250], [38000, -60250], [40000, -56750], [34750, -58000]] },
  { camps: [[28500, -54750], [26000, -57250], [26000, -54750], [27000, -56250], [29750, -56000]], radars: [[27500, -61000], [30750, -58750], [25250, -57500], [32250, -60000]] },
];
export const COMMAND_LEVELS: Record<Level, { camps: number; radars: number; guns: number }> = {
  cadet: { camps: 3, radars: 1, guns: 1 },
  pilot: { camps: 4, radars: 2, guns: 1 },
  veteran: { camps: 5, radars: 2, guns: 2 },
};
/** The same at a place that earlier days of a campaign have changed. */
export const commandRules = (level: Level, edge?: Edge) => ({ ...COMMAND_LEVELS[level], radars: radarsLeft(COMMAND_LEVELS[level].radars, edge) });
export const RADIO = {
  /** The post talks for `on` seconds, then is silent for `off`. */ on: 9, off: 16,
  /** From how far you hear it, if no hill or horizon is in between. */ reach: 32000,
  /** How wide the circle is at first, how narrow it gets, and what is left of it after each second of listening. */ wide: 2600, narrow: 350, keep: 0.95,
  /** From far away the circle stays wide: this share of the distance. */ blur: 0.06,
  /** Trees and folds of the land swallow it below this angle above the horizon (as a sine). */ over: 0.012,
};
/** Seconds until the smoke has cleared enough to see what a bomb did. */
export const SMOKE = 14;

/**
 * A buried command post. All there is to see are aerials and lorries, and other camps have those too. Its radio gives it away to whoever
 * flies high enough to listen, where the radars see you as well. You start with a search area only: camps, guns and radars show once you have found them. Two heavy bombs break it, and only a second look shows whether they did.
 */
export class Command extends BorderRaid {
  readonly rules: (typeof COMMAND_LEVELS)[Level];
  readonly post: Mark;
  /** How exactly the radio has been located: the post is inside this circle. */
  reach = RADIO.wide;
  /** Is it talking, and do you hear it now? */
  talking = false;
  hears = false;
  /** Bombs have hit the post and nobody has looked at it since. */
  unclear = false;
  /** You have seen that it is finished. */
  confirmed = false;
  /** Looks taken at it after a hit. */
  looks = 0;
  private phaseOf: number;
  private hitAt = -Infinity;
  private off: Vec3;
  private saidIt = false;

  constructor(seed: number, load: Loadout = loadout(4, false, 'gbu'), level: Level = 'pilot', edge: Edge = {}) {
    super(seed, load, level, 'gbu', edge);
    const r = this.rules = commandRules(level, edge), place = CLEARINGS[Math.floor(this.roll() * CLEARINGS.length)], spots = this.shuffled(place.camps).slice(0, r.camps), real = Math.floor(this.roll() * spots.length);
    spots.forEach((p, i) => this.put(i === real ? 'post' : 'camp', p, undefined, false));
    this.post = this.targets[real];
    const a = this.roll() * Math.PI * 2;
    for (let i = 0; i < r.guns; i++) this.put('gun', [this.post.pos.x + Math.sin(a + i * 2.4) * 420, this.post.pos.z - Math.cos(a + i * 2.4) * 420]);
    for (const p of this.shuffled(place.radars).slice(0, r.radars)) this.put('radar', p);
    this.phaseOf = this.roll() * (RADIO.on + RADIO.off);
    const b = this.roll() * Math.PI * 2, d = this.roll() * 0.75;
    this.off = v3(Math.sin(b) * d, 0, Math.cos(b) * d);
  }

  get camps() { return this.targets.filter(t => t.what === 'post' || t.what === 'camp'); }
  protected wanted(t: Mark) { return t === this.post && !this.confirmed; }
  /** Bombs do not end it: only a look does. */
  protected there(t: Mark) { return t === this.post ? !this.confirmed : !t.gone; }
  protected free(t: Mark) { return super.free(t) && !(t === this.post && this.unclear); }
  /** Two has only heavy bombs, and the post needs them. */
  protected worth(i: number) { return this.targets[i] === this.post ? 0.1 : 4; }
  protected get idle() { return this.unclear ? 'Let us look at it first. Staying with you' : 'Find the post first. Staying with you'; }
  protected label(t: Mark) { return t.what !== 'post' && t.what !== 'camp' ? super.label(t) : !t.known ? `CAMP ${t.id + 1}` : t === this.post ? 'POST' : 'EMPTY'; }
  protected long(t: Mark) { return (t.what === 'post' || t.what === 'camp') && !t.known ? 'Camp' : super.long(t); }
  /** Where the radio must be. */
  get circle() { return { pos: v3(this.post.pos.x + this.off.x * this.reach, this.post.pos.y, this.post.pos.z + this.off.z * this.reach), reach: this.reach }; }
  get circles() { return this.post.known || this.phase !== 'strike' ? [] : [this.circle]; }
  /** Camps that are outside the circle cannot be the post. */
  protected inside(t: Mark) { const c = this.circle; return Math.hypot(t.pos.x - c.pos.x, t.pos.z - c.pos.z) < c.reach; }
  protected newName(t: Mark) { return t.what === 'post' || t.what === 'camp' ? `Camp ${t.id + 1}` : super.newName(t); }
  /** The middle of the circle. */
  protected get destination(): Fix { return { source: 'FLY TO', name: 'AREA', pos: this.circle.pos, vel: v3() }; }
  protected best(s: Flight) {
    const cost = (t: Mark) => (this.effort(s, t.pos, t.id) + 500) * (t === this.post && t.known ? 0.01 : this.maybe(t) ? this.inside(t) ? 0.1 : 0.6 : t.radar ? 1.5 : t.what === 'camp' ? 9 : 3);
    return this.targets.filter(t => this.eligible(t)).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }

  protected unsure(t: Mark) { return this.maybe(t) || t === this.post && this.unclear && this.time - this.hitAt > SMOKE; }
  protected recognise(t: Mark) {
    if (t === this.post && this.unclear) {
      this.unclear = false;
      this.looks++;
      if (this.post.gone) { this.confirmed = true; this.news = 'The roof has fallen in and the aerials are down. The post is finished'; this.log.push('Saw that the command post is destroyed'); }
      else { this.news = 'The roof is open, but the aerials still stand. One more heavy bomb'; this.log.push('Saw that the command post still works'); }
      return;
    }
    t.known = true;
    if (t === this.post) { this.news = 'Many aerials, a ramp into the ground and cables: this is the post'; this.log.push('Command post found'); }
    else { this.news = 'A few tents and one aerial, no way into the ground. This is not the post'; if (t.id === this.selected) this.picked = false; }
  }

  protected events(s: Flight, dt: number) {
    const working = !this.post.gone;
    this.talking = working && (this.time + this.phaseOf) % (RADIO.on + RADIO.off) < RADIO.on;
    const d = len(sub(this.post.pos, s.pos));
    this.hears = this.talking && !s.onGround && this.damage.state('electrics') < 2 && d < RADIO.reach && (s.pos.y - this.post.pos.y) / d > RADIO.over && clearLine(s.pos, v3(this.post.pos.x, this.post.pos.y + 8, this.post.pos.z));
    if (!this.hears || this.post.known) return;
    this.reach = Math.min(this.reach, Math.max(RADIO.narrow, d * RADIO.blur, this.reach * RADIO.keep ** dt));
    const left = this.camps.filter(t => this.maybe(t) && this.inside(t));
    if (left.length !== 1 || this.saidIt) return;
    this.saidIt = true;
    const seen = this.located(this.post);
    this.calls.push({ text: seen ? `The radio comes from camp ${this.post.id + 1}. Have a look at it` : 'We know nearly where the radio is. Follow STEER to the circle', urgent: true });
    if (!this.picked && seen) this.select(this.post.id);
  }

  protected wound(h: Parameters<BorderRaid['wound']>[0]) {
    const p = this.post, hit = this.targets[h.target] === p;
    if (!hit) { super.wound(h); return; }
    if (h.kind && h.kind !== 'gbu' && h.kind !== 'mk') { this.news = 'That is too light for a buried post. Use a heavy bomb'; return; }
    const was = p.frame.condition('fuselage'), gone = p.gone;
    super.wound(h);
    if (!gone && p.frame.condition('fuselage') < was) {
      this.unclear = true;
      this.hitAt = this.time;
      this.news = h.wing ? 'Two hit the post. Look at it again when the smoke has cleared' : 'Hit. Look at it again when the smoke has cleared';
    }
  }
  protected after(t: Mark, name: string) { if (t.what === 'camp') { t.known = true; this.wasted++; return 'That camp was empty. It was not the post'; } return super.after(t, name); }
  protected fierce(t: Mark) { return t === this.post; }

  protected judge() {
    if (this.confirmed) this.phase = 'home';
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'The command post is destroyed. Return home and land';
    if (this.phase !== 'strike') return '';
    if (s.onGround && !s.flown) return 'Take off and follow STEER to the search area';
    const wait = SMOKE - (this.time - this.hitAt), open = this.camps.filter(t => this.located(t) && this.maybe(t) && this.inside(t)).map(t => t.id + 1), names = open.length > 1 ? `camps ${open.slice(0, -1).join(', ')} or ${open.at(-1)}` : `camp ${open[0]}`;
    return `Find and destroy the command post\n${this.unclear ? wait > 0 ? `Smoke over the post. You can see something in ${Math.ceil(wait)} s` : 'Look at the post again, through the camera or close by'
      : this.post.known ? 'Drop a heavy bomb on the post' : !open.length ? `${this.camps.some(t => this.located(t)) ? 'It is none of the camps you have found' : 'No camp found yet'}. ${this.hears ? 'You hear its radio: the circle is getting smaller' : 'Follow STEER and search the circle, or climb and listen for the radio'}` : `It could be ${names}. ${this.hears ? 'You hear its radio: the circle is getting smaller' : 'Look through the camera (Q changes the camp), or climb and listen for the radio'}`}`;
  }
}
