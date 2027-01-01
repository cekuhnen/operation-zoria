import { type Flight, axes } from './flight';
import type { Fix, Other } from './intercept';
import { type Edge, BorderRaid, type Mark, type Spot, sub, radarsLeft } from './border';
import { CAMPS, type Hide } from './campPlaces';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, len, v3 } from './math';
import { clearLine } from './radar';

export { CAMPS } from './campPlaces';
/** `old`: camps they have left, which look much the same from far away. `tracks`: dirt tracks that lead to the trees and to nothing. */
export const COMMAND_LEVELS: Record<Level, { old: number; tracks: number; radars: number; guns: number }> = {
  cadet: { old: 0, tracks: 1, radars: 1, guns: 1 },
  pilot: { old: 1, tracks: 2, radars: 2, guns: 1 },
  veteran: { old: 2, tracks: 2, radars: 3, guns: 2 },
};
/** The same at a place that earlier days of a campaign have changed. */
export const commandRules = (level: Level, edge?: Edge) => ({ ...COMMAND_LEVELS[level], radars: radarsLeft(COMMAND_LEVELS[level].radars, edge) });
export const RADIO = {
  /** The post talks for `on` seconds, then is silent for `off`. */ on: 9, off: 16,
  /** From how far you hear it, if no hill or horizon is in between. */ reach: 32000,
  /** How wide the circle is at first, how narrow it gets, and what is left of it after each second of listening. */ wide: 3000, narrow: 2000, keep: 0.95,
  /** From far away the circle stays wide: this share of the distance. */ blur: 0.13,
  /** Trees and folds of the land swallow it below this angle above the horizon (as a sine). */ over: 0.012,
};
/** From how far you notice a camp under the trees, or a gun: ahead of you and from the open side, with your eyes and with the sensor pod. `behind`: the share that is left from behind, where the wood covers it. `aside`: the share for what lies 60 degrees off the nose; within `ahead` degrees nothing is lost. `close`: from here your eyes can tell what it is. */
export const NOTICE = { eyes: 2200, pod: 3300, behind: 0.45, aside: 0.5, ahead: 25, close: 1500 };
/** Metres by which a camp is backed in among the trees. */
const DEEP = 7;
/** Seconds until the smoke has cleared enough to see what a hit did. */
export const SMOKE = 14;
/** Rockets burst small: what one does to the vans, compared with the same rocket on a single vehicle. */
const SMALL = 0.5;

/** A place on the map that you have found, and what you know about it. */
export interface Placed { name: string; pos: Vec3; /** Nothing to do there, or nothing left. */ over: boolean }

/**
 * A field command post: radio vans, a tent and aerials under nets, backed into the edge of a wood somewhere in a wide circle. You find it by
 * searching along the trees and the dirt tracks, or by its radio, which gives it away to whoever flies high enough to listen, where the radars see
 * you as well. Whatever you have found stays on the map. It is soft: one bomb or a good burst of rockets is enough, but only a second look shows
 * whether it was.
 */
export class Command extends BorderRaid {
  readonly rules: ReturnType<typeof commandRules>;
  readonly post: Mark;
  /** The dirt tracks: where vans have turned in front of every camp, one that leads there, and a few that lead to nothing. */
  readonly tracks: Spot[][];
  /** Where no tree may stand. */
  readonly open: { x: number; z: number; r: number }[];
  /** How exactly the radio has been located: the post is inside this circle. */
  reach = RADIO.wide;
  /** Is it talking, and do you hear it now? */
  talking = false;
  hears = false;
  /** Something has hit the post and nobody has looked at it since. */
  unclear = false;
  /** You have seen that it is finished. */
  confirmed = false;
  /** Looks taken at it after a hit. */
  looks = 0;
  private phaseOf: number;
  private hitAt = -Infinity;
  private off: Vec3;
  private saidIt = false;
  private seenFrom = v3();
  private nose = v3(0, 0, -1);

  constructor(seed: number, load: Loadout = loadout(4, false, 'mk'), level: Level = 'pilot', edge: Edge = {}) {
    super(seed, load, level, 'ag', edge);
    const r = this.rules = commandRules(level, edge), place = CAMPS[Math.floor(this.roll() * CAMPS.length)], hides = this.shuffled(place.hides), used = hides.slice(0, 1 + r.old), real = Math.floor(this.roll() * used.length);
    used.forEach((q, i) => this.put(i === real ? 'post' : 'camp', from(q, -DEEP), q.at[2], false));
    this.post = this.targets[real];
    const guns = this.shuffled(used[real].guns).slice(0, r.guns);
    for (const p of guns) this.put('gun', p);
    for (const p of this.shuffled(place.radars).slice(0, r.radars)) this.put('radar', p);
    this.tracks = [...used.map(q => [[-13, 1], [-7, 4], [0, 5], [7, 4], [13, 1]].map(([s, f]) => from(q, f, s))), ...lay(hides.slice(0, used.length + r.tracks))];
    this.open = [...used.flatMap(q => [-10, 0, 10].map(s => from(q, -DEEP, s)).map(([x, z]) => ({ x, z, r: 9 }))), ...guns.map(([x, z]) => ({ x, z, r: 14 })), ...this.tracks.flat().map(([x, z]) => ({ x, z, r: 7 }))];
    this.phaseOf = this.roll() * (RADIO.on + RADIO.off);
    const b = this.roll() * Math.PI * 2, d = 0.35 + this.roll() * 0.5;
    this.off = v3(Math.sin(b) * d, 0, Math.cos(b) * d);
  }

  /** The post, and camps they have left. */
  get camps() { return this.targets.filter(t => this.camp(t)); }
  private camp(t: Mark) { return t.what === 'post' || t.what === 'camp'; }
  protected wanted(t: Mark) { return t === this.post && !this.confirmed; }
  /** A hit does not end it: only a look does. */
  protected there(t: Mark) { return t === this.post ? !this.confirmed : !t.gone; }
  protected free(t: Mark) { return super.free(t) && !(t === this.post && this.unclear); }
  protected get idle() { return this.unclear ? 'Let us look at it first. Staying with you' : 'Find the post first. Staying with you'; }
  protected label(t: Mark) { return !this.camp(t) ? super.label(t) : !t.known ? 'CAMP?' : t === this.post ? 'POST' : 'EMPTY'; }
  protected long(t: Mark) { return this.camp(t) && !t.known ? 'Camp' : super.long(t); }
  /** Where the radio must be. */
  get circle() { return { pos: v3(this.post.pos.x + this.off.x * this.reach, this.post.pos.y, this.post.pos.z + this.off.z * this.reach), reach: this.reach }; }
  get circles() { return this.post.known || this.phase !== 'strike' ? [] : [this.circle]; }
  /** Every camp you have found, by name, for the map. It stays there while you turn away, and afterwards too. */
  get places(): Placed[] { return this.camps.filter(t => this.located(t) || t.known).map(t => ({ name: t === this.post && this.confirmed ? 'DESTROYED' : this.label(t), pos: { ...t.pos }, over: t === this.post ? this.confirmed : t.known })); }
  protected newName(t: Mark) { return this.camp(t) ? 'Nets under the trees' : super.newName(t); }
  /** The middle of the circle. */
  protected get destination(): Fix { return { source: 'FLY TO', name: 'AREA', pos: this.circle.pos, vel: v3() }; }

  /** Camps and guns lie hidden: you notice them late, and later still from behind the wood. */
  protected shows(t: Mark) {
    if (t.radar) return super.shows(t);
    const dx = this.seenFrom.x - t.pos.x, dz = this.seenFrom.z - t.pos.z, off = Math.acos(Math.max(-1, Math.min(1, -(dx * this.nose.x + dz * this.nose.z) / (Math.hypot(dx, dz) * Math.hypot(this.nose.x, this.nose.z) || 1)))) * 180 / Math.PI;
    const far = (this.weapons.load.pod ? NOTICE.pod : NOTICE.eyes) * (1 - (1 - NOTICE.aside) * Math.max(0, Math.min(1, (off - NOTICE.ahead) / (60 - NOTICE.ahead))));
    return this.camp(t) && dx * Math.sin(t.heading) - dz * Math.cos(t.heading) < 0 ? far * NOTICE.behind : far;
  }
  protected watch(s: Flight, dt: number) { this.seenFrom = s.pos; this.nose = axes(s.att).fwd; super.watch(s, dt); }
  /** You found it yourself, so it is known and not only reported. */
  fix(s: Flight): Fix | null { const f = super.fix(s), t = this.targets[this.selected]; return f && f.source !== 'FLY TO' && t && this.camp(t) ? { ...f, found: true } : f; }
  /** Found camps stay on the displays, in sight or not. */
  others(s: Flight): Other[] {
    const seen = super.others(s).filter(o => !this.camp(this.targets[o.id!]));
    return [...seen, ...this.camps.filter(t => this.there(t) && this.located(t) && t.id !== this.selected).map(t => ({ id: t.id, name: this.label(t), pos: t.pos, vel: t.vel, tag: true as const }))];
  }

  /** What you have not noticed yet, you cannot look at. Under nets your own eyes must come close. */
  protected tells(t: Mark) { return this.camp(t) && !t.known ? { ...super.tells(t), eyes: NOTICE.close } : super.tells(t); }
  protected unsure(t: Mark) { return this.maybe(t) && this.located(t) || t === this.post && this.unclear && this.time - this.hitAt > SMOKE; }
  protected recognise(t: Mark) {
    if (t === this.post && this.unclear) {
      this.unclear = false;
      this.looks++;
      if (this.post.gone) { this.confirmed = true; this.news = 'The vans are burning and the aerials are down. The post is finished'; this.log.push('Saw that the command post is destroyed'); }
      else { this.news = 'It is damaged, but the aerials still stand. Attack it again'; this.log.push('Saw that the command post still works'); }
      return;
    }
    t.known = true;
    if (t === this.post) {
      this.news = 'Radio vans and aerials under the nets: this is the command post'; this.log.push('Command post found');
      this.calls.push({ text: 'Good work, that is the command post. It is marked on your map', urgent: false });
    } else { this.news = 'Old nets and wheel marks, and nobody there. They have left this camp'; if (t.id === this.selected) this.picked = false; }
  }

  protected events(s: Flight, dt: number) {
    const working = !this.post.gone;
    this.talking = working && (this.time + this.phaseOf) % (RADIO.on + RADIO.off) < RADIO.on;
    const d = len(sub(this.post.pos, s.pos));
    this.hears = this.talking && !s.onGround && this.damage.state('electrics') < 2 && d < RADIO.reach && (s.pos.y - this.post.pos.y) / d > RADIO.over && clearLine(s.pos, v3(this.post.pos.x, this.post.pos.y + 8, this.post.pos.z));
    if (!this.hears || this.post.known) return;
    this.reach = Math.min(this.reach, Math.max(RADIO.narrow, d * RADIO.blur, this.reach * RADIO.keep ** dt));
    if (this.reach > RADIO.narrow * 1.1 || this.saidIt) return;
    this.saidIt = true;
    this.calls.push({ text: 'We know nearly where the radio is. Search the edges of the woods in the smaller circle', urgent: true });
  }

  protected wound(h: Parameters<BorderRaid['wound']>[0]) {
    const p = this.post;
    if (this.targets[h.target] !== p) { super.wound(h); return; }
    const was = p.frame.condition('fuselage'), gone = p.gone, before = this.news;
    super.wound(h.kind === 'ffar' ? { ...h, part: (h.part ?? 1) * SMALL } : h);
    if (gone || p.frame.condition('fuselage') >= was) return;
    // A burst of rockets or rounds is one hit for whoever looks.
    this.news = this.unclear && this.time - this.hitAt < 3 ? before : h.wing ? 'Two hit the post. Look at it again when the smoke has cleared' : 'Hit. Look at it again when the smoke has cleared';
    this.unclear = true;
    this.hitAt = this.time;
  }
  protected after(t: Mark, name: string) { if (t.what === 'camp') { t.known = true; this.wasted++; return 'Nobody was there. It was a camp they had left'; } return super.after(t, name); }
  protected fierce(t: Mark) { return t === this.post; }

  protected judge() {
    if (this.confirmed) this.phase = 'home';
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'The command post is destroyed. Return home and land';
    if (this.phase !== 'strike') return '';
    if (s.onGround && !s.flown) return 'Take off and follow STEER to the search area';
    const wait = SMOKE - (this.time - this.hitAt), listen = this.hears ? 'You hear its radio: the circle is getting smaller' : 'Follow the dirt tracks, or climb and listen for its radio';
    return `Find and destroy the command post\n${this.unclear ? wait > 0 ? `Smoke over the post. You can see something in ${Math.ceil(wait)} s` : 'Look at the post again, through the camera or close by'
      : this.post.known ? 'The post is marked on your map. Attack it with a bomb, rockets or a missile' : this.camps.some(t => this.located(t) && this.maybe(t)) ? 'Nets under the trees: look at them through the camera, or fly past' : `Search the edges of the woods in the circle. ${listen}`}`;
  }
}

/** A point so many metres out from the trees at such a place, and to the side. */
function from({ at: [x, z, h] }: Hide, out: number, side = 0): Spot { return [x + Math.sin(h) * out + Math.cos(h) * side, z - Math.cos(h) * out + Math.sin(h) * side]; }
/** The tracks of these places as one net: where two would run along the same way, the later one ends in the earlier. */
function lay(hides: Hide[]): Spot[][] {
  const out: Spot[][] = [];
  for (const q of hides) {
    const way: Spot[] = [];
    for (const p of [from(q, 5), ...q.track]) {
      const join = way.length > 0 && out.flatMap(w => w.slice(1).map((b, i) => foot(p, w[i], b))).find(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 15);
      way.push(join || p);
      if (join) break;
    }
    if (way.length > 1) out.push(way);
  }
  return out;
}
/** The point of a piece of track that is nearest to this one. */
function foot([x, z]: Spot, [ax, az]: Spot, [bx, bz]: Spot): Spot {
  const l = (bx - ax) ** 2 + (bz - az) ** 2 || 1, k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l));
  return [ax + (bx - ax) * k, az + (bz - az) * k];
}
