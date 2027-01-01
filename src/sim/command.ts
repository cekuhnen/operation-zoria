import { type Flight, axes } from './flight';
import type { Fix, Other } from './intercept';
import { type Edge, BorderRaid, TELL, type Mark, type Spot, sub, radarsLeft } from './border';
import { CAMPS, type Hide } from './campPlaces';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, len, v3 } from './math';
import type { Check } from './depot';
import { lookThrough } from './lens';
import { clearLine } from './radar';
import { groundHeight } from './terrain';

export { CAMPS } from './campPlaces';
/** `old`: camps they have left, which look much the same from far away. `tracks`: dirt tracks that lead to the trees and to nothing. */
export const COMMAND_LEVELS: Record<Level, { old: number; tracks: number; radars: number; guns: number; /** Warm things that are no camp. */ warm: number }> = {
  cadet: { old: 0, tracks: 1, radars: 1, guns: 1, warm: 1 },
  pilot: { old: 1, tracks: 2, radars: 2, guns: 1, warm: 2 },
  veteran: { old: 2, tracks: 2, radars: 3, guns: 2, warm: 3 },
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
/** From how far you notice a gun ahead of you, with your eyes and with the sensor pod. `aside`: the share for what lies 60 degrees off the nose; within `ahead` degrees nothing is lost. `close`: from here your eyes can tell what a marked place is. */
export const NOTICE = { eyes: 2200, pod: 3300, aside: 0.5, ahead: 25, close: 1500 };
/** The search camera. `near`: how close to a thing the cross must be to mark it. `steep`: from behind the wood the trees are in the way, unless you look down at least this steeply (as a sine). */
export const HUNT = { near: 70, steep: 0.57 };
/** Metres by which a camp is backed in among the trees. */
const DEEP = 7;
/** Seconds until the smoke has cleared enough to see what a hit did. */
export const SMOKE = 14;
/** Rockets burst small: what one does to the vans, compared with the same rocket on a single vehicle. */
const SMALL = 0.5;

/** Things under the trees that are warm too, and no camp. */
export type Warm = 'rock' | 'deer' | 'burnt';
export interface WarmSpot { what: Warm; pos: Vec3; heading: number }
const WARM: Record<Warm, { name: string; text: string }> = {
  rock: { name: 'ROCK', text: 'Only rocks, still warm from the sun' },
  deer: { name: 'DEER', text: 'Only deer at the edge of the wood' },
  burnt: { name: 'WRECK', text: 'A burnt-out lorry. It is still warm, but nobody is there' },
};
/** A place you have marked where there is no camp. `told`: what you have seen there. */
interface Tag { pos: Vec3; of: WarmSpot | null; looked: number; told: string }

/** A place on the map that you have found, and what you know about it. */
export interface Placed { name: string; pos: Vec3; /** Nothing to do there, or nothing left. */ over: boolean }

/**
 * A field command post: radio vans, a tent and aerials under nets, backed into the edge of a wood somewhere in a wide circle. Nobody points
 * it out to you: you search along the trees with the camera, where its generator and engines are warm, and mark what looks like it. Its radio
 * makes the circle smaller for whoever flies high enough to listen, where the radars see you as well. Whatever you have found stays on the map. It is soft: one bomb or a good burst of rockets is enough, but only a second look shows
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
  /** What else is warm along the edges of the woods. */
  readonly warm: WarmSpot[] = [];
  /** The spot the search camera looks at, while you use it. */
  camera: Vec3 | null = null;
  private tags: Tag[] = [];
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
    // Rocks and deer at places that nobody uses; the burnt lorry where a track leads to nothing.
    const spare = hides.slice(used.length + r.tracks), kinds = this.shuffled<Warm>(['rock', 'deer', 'burnt']).slice(0, r.warm);
    kinds.forEach((what, i) => { const q = what === 'burnt' ? hides[used.length] : spare[i % spare.length], [x, z] = from(q, what === 'deer' ? 9 : 2, (this.roll() - 0.5) * 12); this.warm.push({ what, pos: v3(x, groundHeight(x, z), z), heading: this.roll() * Math.PI * 2 }); });
    this.tracks = [...used.map(q => [[-13, 1], [-7, 4], [0, 5], [7, 4], [13, 1]].map(([s, f]) => from(q, f, s))), ...lay(hides.slice(0, used.length + r.tracks))];
    this.open = [...this.warm.map(q => ({ x: q.pos.x, z: q.pos.z, r: 6 })), ...used.flatMap(q => [-10, 0, 10].map(s => from(q, -DEEP, s)).map(([x, z]) => ({ x, z, r: 9 }))), ...guns.map(([x, z]) => ({ x, z, r: 14 })), ...this.tracks.flat().map(([x, z]) => ({ x, z, r: 7 }))];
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
  get places(): Placed[] { return this.camps.filter(t => this.located(t) || t.known).map(t => ({ name: t === this.post && this.confirmed ? 'DESTROYED' : this.label(t), pos: { ...t.pos }, over: t === this.post ? this.confirmed : t.known })).concat(this.tags.map(q => ({ name: q.told || 'CAMP?', pos: { ...q.pos }, over: !!q.told }))); }
  /** Something marked that nobody has looked at yet, or else the middle of the circle. */
  protected get destination(): Fix { const q = this.camps.find(t => this.located(t) && !t.known && this.there(t)) ?? this.tags.find(q => !q.told); return { source: 'FLY TO', name: q ? 'CAMP?' : 'AREA', pos: q ? { ...q.pos } : this.circle.pos, vel: v3() }; }

  /** Nobody finds a camp for you: you have to mark it. */
  protected covert(t: Mark) { return this.camp(t); }
  /** Mark what the camera looks at. It says the same whatever is there: only a closer look tells. */
  mark(at: Vec3): string {
    const far = (p: Vec3) => Math.hypot(p.x - at.x, p.z - at.z), said = 'Marked. Keep the camera on it';
    const t = this.targets.filter(t => this.there(t) && far(t.pos) < HUNT.near).sort((a, b) => far(a.pos) - far(b.pos))[0];
    if (t) {
      const had = this.located(t);
      this.pinpoint(t);
      // Choosing a camp for you would give away that it is one. Once the camera has told, it is chosen by itself.
      if (!this.camp(t) || t.known) { this.select(t.id); this.picked = true; }
      return !this.camp(t) ? `${this.long(t)} marked` : had ? 'Already marked' : said;
    }
    if (this.tags.some(q => far(q.pos) < HUNT.near)) return 'Already marked';
    const of = this.warm.find(q => far(q.pos) < HUNT.near) ?? null;
    this.tags.push({ pos: of ? { ...of.pos } : { ...at }, of, looked: 0, told: '' });
    return said;
  }
  protected eligible(t: Mark) { return super.eligible(t) && (!this.camp(t) || t.known || t === this.post && this.unclear); }
  /** Is the camera on this place? Without the search camera it looks at the chosen target. */
  private rests(p: Vec3) { return !!this.camera && Math.hypot(this.camera.x - p.x, this.camera.z - p.z) < HUNT.near; }
  protected filmed(t: Mark) { return this.camera && this.camp(t) ? this.rests(t.pos) : super.filmed(t); }
  /** You look at a camp through the wood behind it. */
  screened(t: Mark, from = this.seenFrom) {
    const dx = from.x - t.pos.x, dy = from.y - t.pos.y, dz = from.z - t.pos.z;
    return this.camp(t) && dx * Math.sin(t.heading) - dz * Math.cos(t.heading) < 0 && dy / (Math.hypot(dx, dy, dz) || 1) < HUNT.steep;
  }
  /** What the camera can say about the marked place in its picture. */
  check(s: Flight): Check | null {
    const t = this.camps.find(t => this.located(t) && (this.camera ? this.rests(t.pos) : t.id === this.selected)), q = t ? null : this.tags.find(q => this.rests(q.pos)), p = t ?? q;
    if (!p) return null;
    const closer = Math.max(0, len(sub(p.pos, s.pos)) - super.tells(this.post).camera), full = super.tells(this.post).time;
    if (t === this.post && this.unclear) return { share: Math.min(1, t.looked / full), closer, word: 'CHECK' };
    if (t) return t.known ? { share: 1, closer: 0, word: t !== this.post ? 'EMPTY' : this.confirmed ? 'DESTROYED' : 'POST' } : { share: Math.min(1, t.looked / full), closer, word: this.screened(t, s.pos) ? 'TREES IN THE WAY' : 'CHECK' };
    return q!.told ? { share: 1, closer: 0, word: q!.told } : { share: Math.min(1, q!.looked / full), closer, word: 'CHECK' };
  }

  /** Guns lie hidden: you notice them late. */
  protected shows(t: Mark) {
    if (t.radar) return super.shows(t);
    const dx = this.seenFrom.x - t.pos.x, dz = this.seenFrom.z - t.pos.z, off = Math.acos(Math.max(-1, Math.min(1, -(dx * this.nose.x + dz * this.nose.z) / (Math.hypot(dx, dz) * Math.hypot(this.nose.x, this.nose.z) || 1)))) * 180 / Math.PI;
    return (this.weapons.load.pod ? NOTICE.pod : NOTICE.eyes) * (1 - (1 - NOTICE.aside) * Math.max(0, Math.min(1, (off - NOTICE.ahead) / (60 - NOTICE.ahead))));
  }
  protected watch(s: Flight, dt: number) { this.seenFrom = s.pos; this.nose = axes(s.att).fwd; super.watch(s, dt); if (!s.onGround) this.examine(s, dt); }
  /** Look at what you have marked where there is no camp, in the same time and from the same distance as at a camp. */
  private examine(s: Flight, dt: number) {
    const { camera, time } = super.tells(this.post);
    for (const q of this.tags) {
      if (q.told) continue;
      const d = sub(q.pos, s.pos), range = len(d), sees = (this.rests(q.pos) && range < camera || range < NOTICE.close && (d.x * this.nose.x + d.y * this.nose.y + d.z * this.nose.z) / range > TELL.cone) && !lookThrough(s, q.pos, 40, this.radar.overcast).blind;
      q.looked = sees ? q.looked + dt : Math.max(0, q.looked - dt);
      if (q.looked < time) continue;
      q.told = q.of ? WARM[q.of.what].name : 'NOTHING';
      this.news = q.of ? WARM[q.of.what].text : 'Only trees and grass there';
    }
  }
  /** You found it yourself, so it is known and not only reported. */
  fix(s: Flight): Fix | null { const f = super.fix(s), t = this.targets[this.selected]; return f && f.source !== 'FLY TO' && t && this.camp(t) ? { ...f, found: true } : f; }
  /** Found camps stay on the displays, in sight or not. */
  others(s: Flight): Other[] {
    const seen = super.others(s).filter(o => !this.camp(this.targets[o.id!]));
    return [...seen, ...this.camps.filter(t => this.there(t) && this.located(t) && t.known && t.id !== this.selected).map(t => ({ id: t.id, name: this.label(t), pos: t.pos, vel: t.vel, tag: true as const }))];
  }

  /** What you have not marked yet, you cannot look at. Under nets your own eyes must come close, and the camera needs the open side. */
  protected tells(t: Mark) {
    const all = super.tells(t);
    if (!this.camp(t)) return all;
    const turned = !!this.camera && !this.rests(t.pos);
    return { ...all, camera: turned || !t.known && this.screened(t) ? 0 : all.camera, eyes: t.known ? all.eyes : NOTICE.close };
  }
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
    // What burns there, anybody can see.
    this.pinpoint(p);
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
    const wait = SMOKE - (this.time - this.hitAt), listen = this.hears ? 'You hear its radio: the circle is getting smaller' : 'Or climb and listen for its radio';
    return `Find and destroy the command post\n${this.unclear ? wait > 0 ? `Smoke over the post. You can see something in ${Math.ceil(wait)} s` : 'Look at the post again, through the camera or close by'
      : this.post.known ? 'The post is marked on your map. Attack it with a bomb, rockets or a missile' : this.camps.some(t => this.located(t) && this.maybe(t)) ? 'Camp marked: keep the camera on it, or fly past' : `Search the edges of the woods with the camera (Shift+F). ${listen}`}`;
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
