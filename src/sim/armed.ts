import type { Airframe, Trail } from './airframe';
import { heft } from './burden';
import { type Breakup, type Chunk, beheaded, between, dice, fragile, lean, scattered, shaken, strewn, tornOff } from './breakup';
import type { Flight } from './flight';
import { LOAD_TIME, type Carry, type Loadout, STORES, type Store } from './loadout';
import { fighterAttitude } from './fighter';
import { groundHeight, onWater } from './terrain';
import { bearingOff } from './lens';
import { type Quat, type Vec3, dot, len, scale, v3 } from './math';
import { bent } from './trail';
import type { Wisp } from './vapour';
import { Radar } from './radar';
import { HELMET, type Help, MADE_FOR, type Target, Weapons, keep } from './weapons';
import type { Missile } from './weapons';
import type { Hunt, Look, Wingman } from './wingman';
import { CRASH, HOLE, type Scar, thin } from './scars';
import { OVER_COST, Structures } from './structures';
import { TOSS } from './toss';
import { Unit } from './unmanned';
import { type Loss, type Wreck, fall, mannerOf, wreckOf } from './wreck';

export interface Blast { id: number; pos: Vec3; age: number; size: number; /** A column of water instead of fire. */ water?: boolean; /** Of what blew up: the fire flies on with it for a while. */ vel?: Vec3; /** On the ground it throws up earth. */ ground?: boolean; /** A shell of a tank: a flash and a spurt of earth, or sparks and dark smoke on armour, but no ball of fire. */ shell?: 'earth' | 'metal'; /** From far away it is drawn at most so many times larger than life. */ most?: number }
/** Seconds until the last smoke of an explosion has gone. */
const LINGER = { water: 14, air: 9, ground: 22 };
/** Smoke, fuel or flames. `from` tells apart what streams from different places. */
export interface Puff { pos: Vec3; age: number; kind: Trail['kind']; from: string }

/** Aircraft with a crew that leave a wreck. Two and the pilot you escort have their own endings. */
const MANNED = new Set<Wreck['kind']>(['su35', 'su57', 'mig31', 'su24', 'su34', 'tp84', 'globaleye', 'cargojet', 'tu95', 'mig29', 'redmig29', 'f16', 'su25', 'redsu25', 'helo', 'hind']);

/** Your own side's jets have their own fires. */
const FRIENDS = new Set<Wreck['kind']>(['gripen', 'f35', 'f16', 'mig29', 'su25', 'hind']);

/** How a drone or cruise missile meets the ground: the share whose warhead does not go off, and how large that burst is. How often a wreck burns, and how often its warhead goes off on the way down. */
const CRASHES = { dud: 0.2, small: 0.5, burns: 0.8, pops: 0.12 };

/** Seconds that smoke hangs behind a damaged aircraft. */
export const PLUME = 6;
/** Leaking fuel: seconds that it is seen. */
export const LEAK = { life: 1.6 };

/** Seconds without Q after which it starts again with what your sensors hold. */
const ROUND = 10;
/** Q: ahead is up to this far to each side, to the side up to twice this, and the rest is behind. */
const SECTOR = Math.PI / 3;

/** News in mid-mission: not yet known, going on, or over with a good or a bad end. */
export type Twist = 'none' | 'waiting' | 'open' | 'won' | 'missed';

// Its own, because border.ts leads back to this file.
const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const a = (name: string) => `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
/** What every mission with weapons shares: choosing a target, launching, explosions and rearming on the ground. */
export abstract class Armed {
  readonly radar = new Radar();
  readonly weapons: Weapons;
  /** Plain sentences for the debrief. */
  readonly log: string[] = [];
  readonly blasts: Blast[] = [];
  /** Smoke, fuel and flames behind damaged aircraft, yours included. */
  readonly smoke: Puff[] = [];
  /** What was shot down and has not reached the ground yet. */
  readonly wrecks: Wreck[] = [];
  /** Drones that have just come apart, for a moment: the picture lets the pieces fall. */
  readonly breakups: Breakup[] = [];
  /** Craters, burnt ground and crashed aircraft. They stay. */
  readonly scars: Scar[] = [];
  /** Buildings around that are not targets. */
  readonly structures: Structures;
  selected = 0;
  /** The pilot wants no target at all. Until the next choice by hand nothing is chosen for them either. */
  deselected = false;
  /** Everyone who flies with you: Two, and on some missions Three. */
  wings: Wingman[] = [];
  /** Everything is done, but the end waits until your wingmen are down too. */
  lingers = false;
  /** Your wingman, if one flies with you. */
  get wing(): Wingman | null { return this.wings[0] ?? null; }
  set wing(w: Wingman | null) { this.wings = w ? [w] : []; }
  /** Those still in the air. */
  protected get flock() { return this.wings.filter(w => !w.down && !w.landed); }
  /** One of them has destroyed something. */
  protected scored(mate?: number) { const w = this.wings.find(q => q.who.mark === mate) ?? this.wing; if (w) w.kills++; }
  time = 0;
  /** A surprise in the air. It never decides the mission itself, only what the campaign gains or loses. */
  twist: Twist = 'none';
  failure = '';
  /** Short news for the pilot, cleared when read. */
  news = '';
  private working = 0;
  private blastId = 0;

  constructor(load: Loadout, help: Help, protected what: string, usual: Store = 'ir') { this.carries = { [usual]: 2 }; this.weapons = new Weapons(load, help, usual); this.weapons.tracks = this.radar.tracks; this.structures = new Structures(this.weapons); this.weapons.scenery.push(this.structures); }

  /** Everything that can be attacked now, in order, with gaps for what is gone. */
  protected abstract alive(): (Target | null)[];
  /** How the wingman should rank a target: lower comes first. */
  protected worth(_i: number) { return 1; }
  /** What each of your wingmen carries on this mission. */
  carries: Carry;
  /** Is it certain that this one is an enemy? Nobody fires from far away before that. */
  protected certain(_i: number) { return true; }
  get hunt(): Hunt { return { targets: this.alive(), yours: this.selected, one: i => this.one(i), menaces: s => this.menaces(s), worth: i => this.worth(i), flying: this.weapons.flying, rounds: this.weapons.bullets, carries: this.carries, certain: i => this.certain(i) }; }
  /** What Two may attack if you say so, with whatever it has left. Friends are left out where there are any. */
  protected one(i: number): Target | null { return this.alive()[i] ?? null; }
  /** Who is attacking you now. */
  protected menaces(_s: Flight): number[] { return []; }
  /** What Two can recognise about your target, if anything is still open. */
  inspect(): Look | null { return null; }
  /** Which targets are still in the air, in order. */
  protected abstract flying(): boolean[];
  /** The target that is easiest to reach. */
  protected abstract best(s: Flight): number;
  protected refill() { return this.weapons.reload(); }
  /** One more job for the ground crew once the weapons are loaded. Returns the news, or nothing when all is done. */
  protected extraJob(): string { return ''; }
  protected get ready() { return this.weapons.full; }

  /** Where Q has been on this round, where it stopped, and when. */
  private round = { been: new Set<number>(), at: -1, time: 0 };
  /** What Q goes through: only what the open radar page shows, or everything if this is null. */
  only: ((t: Pick<Target, 'pos' | 'vel'>) => boolean) | null = null;
  /** May Q choose this one now? */
  private onOpenPage(i: number) { const t = this.only && this.alive()[i]; return !t || this.only!(t); }
  /** There are targets, but none of them on the open radar page. */
  get elsewhere() { const up = this.flying(); return up.some(Boolean) && !up.some((u, i) => u && this.onOpenPage(i)); }
  /** Move to the next target: first what lies ahead, then to the side, then behind, and in each of these first those your own sensors hold, then those only reported.
   *  A pause, or a choice made another way, starts a new round. Without `s`, or on the ground, direction does not count. */
  next(s?: Flight) {
    const up = this.flying(), n = up.length, r = this.round;
    if (this.selected !== r.at || this.time - r.time > ROUND) r.been.clear();
    const order = up.map((_, i) => (this.selected + 1 + i) % n).filter(i => up[i] && i !== this.selected && this.onOpenPage(i));
    if (order.every(i => r.been.has(i))) r.been.clear();
    r.been.add(this.selected);
    const left = order.filter(i => !r.been.has(i)), rank = (i: number) => {
      const at = s && !s.onGround ? this.shown(i) : null;
      return (at ? Math.min(2, Math.floor(bearingOff(s!, at) / SECTOR)) * 2 : 0) + (this.radar.tracks[i] ? 0 : 1);
    };
    const to = left.map(i => ({ i, k: rank(i) })).sort((a, b) => a.k - b.k)[0]?.i;
    if (to !== undefined) { this.deselected = false; this.select(to); }
    r.at = this.selected; r.time = this.time;
  }
  /** Where the displays show this target, which may be an old report or the middle of a circle. */
  protected shown(i: number): Vec3 | null { return this.alive()[i]?.pos ?? null; }
  /** The distance to a target for the automatic choice. Straight behind counts 2.2 times, because you must turn back first. The one already chosen counts a little less, so that a turn does not make the choice jump. */
  protected effort(s: Flight, pos: Vec3, i: number) {
    const d = len(sub(pos, s.pos));
    return (s.onGround ? d : d * (1.6 - 0.6 * Math.cos(bearingOff(s, pos)))) * (i === this.selected ? 0.75 : 1);
  }
  /** Choose one target directly, as on a radar page. False if it cannot be chosen now. */
  pick(i: number): boolean { if (!this.flying()[i]) return false; this.deselected = false; this.select(i); return true; }
  /** Let go of the target. False if there was none. */
  deselect(): boolean {
    if (this.selected < 0 || !this.flying()[this.selected]) return false;
    this.deselected = true; this.selected = -1; this.weapons.lock = 0;
    if (this.weapons.set) this.weapons.cancel();
    return true;
  }
  /** Where the displays show this target, for the helmet. */
  seenAt(i: number) { return this.shown(i); }
  /** The target the pilot looks at through the helmet: the one nearest to the cross. If that is chosen already, the next one out from it, so that a second press goes on. Null if there is no other. */
  underCross(s: Flight, sight: Vec3): number | null {
    const near = this.flying().flatMap((up, i) => {
      const at = up ? this.shown(i) : null, d = at && sub(at, s.pos), k = d ? dot(d, sight) / (len(d) || 1) : -1;
      return k > Math.cos(HELMET.pick) ? [{ i, k }] : [];
    }).sort((a, b) => b.k - a.k);
    return (near[0]?.i === this.selected ? near[1] : near[0])?.i ?? null;
  }
  /** Can this target be chosen now? */
  offers(i: number) { return !!this.flying()[i]; }
  /** Something of yours is on its way to the chosen target. */
  protected get chasing() { return this.weapons.flying.some(m => !m.spent && !m.wing && m.target === this.selected); }
  /** What the weapons are pointed at. */
  get aim(): Target | null { return this.alive()[this.selected] ?? null; }
  protected select(i: number) { if (!this.deselected && i >= 0 && i !== this.selected) { this.selected = i; this.weapons.lock = 0; } }

  /** The next weapon on board, whether it fits the target or not. */
  switch(): string {
    const w = this.weapons;
    if (w.empty) return 'No missiles or bombs left. Use the cannon, or land to rearm';
    return w.cycle() ? `${STORES[w.kind].name.replace(/,.*/, '')} selected` : 'No other weapon on board';
  }

  /** Put the selected weapon away, or take it again. */
  toggleWeapon(): string {
    const w = this.weapons;
    if (w.away) return this.switch();
    w.putAway();
    return 'No weapon selected. The cannon still works';
  }

  launch(s: Flight): string {
    const w = this.weapons;
    if (w.set) { w.cancel(); return 'Throw cancelled. The bomb stays on board'; }
    const t = this.alive()[this.selected], k = w.seeker, name = STORES[w.kind].name.replace(/,.*/, '');
    if (w.away) return 'No weapon selected. U selects one';
    if (w.missiles <= 0) return w.empty ? 'No missiles left. Use the cannon, or land to rearm' : `Nothing left for this ${this.what}. Q changes the target, U the weapon`;
    if (s.onGround) return 'You can only launch in flight';
    if (this.deselected && !k.free) return 'No target chosen. Q chooses one';
    // Any weapon can be selected, so this is where the pilot hears that it makes no sense here.
    if (t && !w.suits(w.kind, t)) return `${name}: only for ${MADE_FOR[k.hits]}, not for this ${this.what}. U changes the weapon, Q the target`;
    if (!w.locked && !k.free) {
      if (w.close) return `${name}: too close, it would fly over the ${this.what}. Fly out, come back and drop as soon as DROP shows`;
      if (k.glide) return `${name}: out of reach. Climb or get closer, and point roughly at the ${this.what}`;
      if (w.kind === 'rdr' && !w.held(this.selected)) return !this.radar.emits ? 'Radar missiles need the radar. Switch it on (full stop) or use a heat seeker' : 'Your radar does not see the target. Turn towards it';
      return `No lock. Point at the ${this.what}${k.aside ? ' or look at it' : ''} ${k.min > 1000 ? `from ${k.min / 1000} to` : 'within'} ${k.max / 1000} km and wait for the ring to close`;
    }
    // Too far for a plain bomb to fall there: hold the key and throw it.
    if (w.prepare(s)) return w.toss!.low ? `Toss: keep holding for ${TOSS.keep} seconds. Fly at the ${this.what} and pull up when told` : `Keep holding for ${TOSS.keep} seconds. The bomb drops by itself`;
    w.launch(s, this.selected);
    this.launched(w.flying.at(-1)!);
    // Stay on the target: only the pilot moves on to another one, or its end.
    return '';
  }
  protected launched(_m: Missile) {}

  protected stop(s: Flight, why: string) { s.crashed = why; s.vel = v3(); }
  protected blast(pos: Vec3, size: number, vel?: Vec3, more: Pick<Blast, 'shell' | 'most'> = {}) { this.explode({ pos: { ...pos }, size, vel: vel && { ...vel }, ...more }); }
  /** Something exploded that belongs to the other player's computer. */
  goOff(pos: Vec3, size: number) { this.blast(pos, size); }
  /** A hole in the ground that nothing of yours made. */
  protected crater(pos: Vec3, size: number) { this.explode({ pos, size }, 'gbu'); }
  private explode(b: Pick<Blast, 'pos' | 'size' | 'vel' | 'water' | 'shell' | 'most'>, by?: Store, of?: Wreck) {
    const land = groundHeight(b.pos.x, b.pos.z), ground = !b.water && b.pos.y - land < 4, id = this.blastId++;
    this.blasts.push({ ...b, id, age: 0, ground });
    // Water closes over everything.
    if (!ground || land <= 0) return;
    const hole = by && by in HOLE ? HOLE[by as keyof typeof HOLE] : 0;
    this.scars.push({ id, pos: v3(b.pos.x, land, b.pos.z), what: of ? 'wreck' : hole ? 'crater' : 'burnt', ...(of ? { of: of.kind } : {}), ...(of?.torn && beheaded(of.torn) ? { bare: true } : {}), size: of ? CRASH[of.kind].burnt * (0.4 + 0.6 * (of.burst ?? 1)) : hole || b.size * 0.3, way: b.vel ? Math.atan2(b.vel.x, -b.vel.z) : id * 2.4, age: 0 });
    thin(this.scars);
  }
  /** Pieces come off a drone. */
  private breakUp(kind: Breakup['kind'], f: { pos: Vec3; vel: Vec3 }, att: Quat, how: Breakup['how'], chunks: Chunk[], hot: boolean, scraps: number, force: number) {
    this.breakups.push({ id: this.blastId * 8 + this.breakups.length, kind, pos: { ...f.pos }, vel: { ...f.vel }, att: { ...att }, age: 0, how, chunks, hot, scraps: Math.round(scraps), force });
  }
  /** Something is shot down: it blows up at once, or falls and burns where it lands. */
  protected wreck(key: string, kind: Wreck['kind'], frame: Airframe, f: { pos: Vec3; vel: Vec3; bank?: number; att?: Quat }, how: 'blast' | Loss, size: number, /** Where something large gives way, and how large the burst is there. Without it the burst is in its middle. */ at?: { pos: Vec3; size: number }) {
    const whole = size;
    let torn: Chunk[] | undefined, own: Pick<Wreck, 'sheds' | 'pops' | 'burst' | 'manner'> = {}, burns = true;
    if (fragile(kind)) {
      // No two of them come apart, fall and crash in the same way.
      const roll = dice(this.blastId, f.pos.x * 8 + f.pos.z), att = f.att ?? fighterAttitude({ ...f, bank: f.bank ?? 0 }), hot = kind !== 'decoy', gun = !(frame instanceof Unit) || frame.credit === 'gun';
      if (how === 'blast') { const force = between(roll, 0.7, 1.4); this.breakUp(kind, f, att, 'blast', scattered(kind, roll), hot, between(roll, 14, 34), force); size *= 0.4 + 0.6 * force; }
      else {
        torn = tornOff(kind, frame, how, gun ? 'gun' : 'missile', roll); burns = frame.fire !== null || roll() < CRASHES.burns;
        this.breakUp(kind, f, att, 'air', torn, hot && burns && how === 'break', how === 'break' ? between(roll, 0.6, 1.5) * (gun ? 12 : 20) : between(roll, 2, 8), between(roll, 0.6, 1.6));
        own = { manner: mannerOf(how, roll), sheds: shaken(kind, torn, how, roll), burst: !hot ? between(roll, 0.7, 1.3) : roll() < CRASHES.dud ? CRASHES.small : between(roll, 0.85, 1.35) };
        if (hot && burns && how === 'break' && roll() < CRASHES.pops) own.pops = between(roll, 0.8, 3.5);
        // Rounds cut it apart without much fire, so that you see it happen.
        if (gun && how === 'break') size *= 0.5;
        size *= between(roll, 0.7, 1.4);
      }
    }
    // A warhead leaves only pieces of a drone. Of an aircraft that blows up, a burning wreck still comes down.
    if (at) { this.blast(at.pos, at.size, f.vel); if (how === 'blast') how = 'break'; }
    else if (how === 'blast') { this.blast(f.pos, size * 1.6, f.vel); if (!MANNED.has(kind)) return; how = 'break'; }
    else this.blast(f.pos, size * (how === 'break' ? 0.6 : 0.25), f.vel);
    const bank = f.bank ?? 0;
    const side = (torn && lean(torn)) || (this.wrecks.length % 2 ? -1 : 1);
    // Torn tanks and hot engines mostly burn. Foam decoys have next to nothing in them that could, and Two's jet has its own fire.
    if (burns && how !== 'guidance' && kind !== 'decoy' && !FRIENDS.has(kind)) frame.fire ??= 0;
    this.wrecks.push(wreckOf({ key, kind, frame, pos: f.pos, vel: f.vel, bank, att: f.att ?? fighterAttitude({ ...f, bank }), how, side, size: whole, torn, ...own }));
  }
  /** How often you shot something down over people's homes. */
  overHomes = 0;
  /** A drone was shot down here. What is left of it falls on whatever stands below. Returns what to add to the news. */
  protected comesDown(key: string, pos: Vec3, yours: boolean): string {
    const w = this.wrecks.find(q => q.key === key);
    if (w) w.falls = yours ? 'yours' : 'others';
    if (!yours || !this.structures.lived(pos.x, pos.z)) return '';
    this.overHomes++;
    this.log.push('That was over houses');
    return `. Over houses: ${OVER_COST} points lost`;
  }
  /** A warning while the drone you are after has homes below it. */
  protected homesBelow(s: Flight, d: { pos: Vec3; vel: Vec3 } | null | undefined): string {
    if (!d || s.onGround || len(sub(d.pos, s.pos)) > 5000) return '';
    const t = this.structures.homesFor(d.pos, d.vel);
    return !t ? '' : `Houses below the target${t < Infinity ? ` for ${t} s` : ''}. Wait, or lose points`;
  }
  protected ageBlasts(dt: number) {
    const thrown = this.weapons.thrown;
    if (thrown) {
      this.weapons.thrown = null;
      if (thrown === 'set') this.news = 'The bomb is set: you can let go. Press again to cancel';
      else if (thrown === 'early') this.news = `Throw cancelled. Hold for ${TOSS.keep} seconds before you let go`;
      else if (thrown === 'other') this.news = 'Throw cancelled: the target has changed';
      else if (thrown === 'past') this.news = `No bomb dropped: the ${this.what} was too far to the side`; else { this.launched(thrown); this.news = 'Bomb away. Turn away'; }
    }
    if (this.weapons.faded) { this.weapons.faded = false; this.news = 'Your missile ran out of speed. Fire from closer'; }
    if (this.weapons.astray !== null) { this.news = `Bomb missed by ${Math.max(1, Math.round(this.weapons.astray))} m`; this.weapons.astray = null; }
    for (const b of this.weapons.bangs.splice(0)) { this.structures.blast(b.pos, b.size); this.explode({ pos: b.pos, size: b.size, vel: b.vel, water: onWater(b.pos.x, b.pos.z) && b.pos.y - groundHeight(b.pos.x, b.pos.z) < 3 }, b.by); }
    this.collapse(dt);
    for (const s of this.scars) s.age += dt;
    for (const b of this.blasts) b.age += dt;
    keep(this.blasts, b => b.age < LINGER[b.water ? 'water' : b.ground ? 'ground' : 'air']);
    for (const p of this.smoke) p.age += dt;
    keep(this.smoke, p => p.age < (p.kind === 'fuel' ? LEAK.life : PLUME));
    for (const b of this.breakups) b.age += dt;
    keep(this.breakups, b => b.age < 1);
    for (const w of this.wrecks) {
      // The tank and the engine are gone with the rest once only the nose is left.
      if (!w.torn || !beheaded(w.torn)) this.stream(`wreck ${w.key}`, w.frame, w.pos, w.att, dt);
      const was = w.pos;
      let down = fall(w, dt);
      if (fragile(w.kind) && !down) { this.crumble(w, w.kind); if (w.down) continue; }
      if (w.falls) {
        const hit = this.structures.crash(was, w.pos, w.kind !== 'decoy', w.falls);
        if (hit) { w.pos = hit; w.down = down = true; if (w.burst) w.burst = Math.max(1, w.burst); }
        if (down) this.structures.blast(w.pos, w.size * 1.4 * (w.burst ?? 1), w.falls);
      }
      if (!down) continue;
      const wet = groundHeight(w.pos.x, w.pos.z) <= 0, burst = w.burst ?? 1;
      if (fragile(w.kind) && !wet) this.breakUp(w.kind, w, w.att, 'ground', strewn(w.kind, w.torn ?? []), w.kind !== 'decoy', 6 + 13 * burst * burst, 0.35 + 0.7 * burst);
      this.explode({ pos: { ...w.pos }, size: w.size * 1.4 * burst, vel: w.vel, water: wet }, undefined, w);
    }
    keep(this.wrecks, w => !w.down);
  }

  /** On the way down more comes off a drone, or its warhead goes off after all. */
  private crumble(w: Wreck, kind: Breakup['kind']) {
    const torn = w.torn ?? [], hot = w.frame.fire !== null && kind !== 'decoy';
    if (w.pops !== undefined && w.time >= w.pops) {
      this.breakUp(kind, w, w.att, 'blast', strewn(kind, torn).concat(beheaded(torn) ? [] : 'body'), true, 18, 1);
      this.blast(w.pos, w.size * 1.6, w.vel);
      w.down = true; return;
    }
    while (w.sheds?.length && w.time >= w.sheds[0].at) {
      const s = w.sheds.shift()!;
      this.breakUp(kind, w, w.att, 'air', s.chunks, hot, 4, 0.8);
      w.torn = [...w.torn ?? [], ...s.chunks]; w.side = lean(w.torn) || w.side;
    }
  }

  /** Buildings that were hit, and those that did not stand it. */
  private collapse(dt: number) {
    const s = this.structures;
    s.step(dt);
    for (const b of s.struck.splice(0)) if (b.fell) this.news = `The wreck has hit ${b.ours ? `our own ${b.name}` : a(b.name)}`; else if (b.ours) this.news = `Cease fire! That is our own ${b.name}`; else if (b.home !== undefined) this.news = `Cease fire! That is ${a(b.name)}`;
    let homes = 0, last = '';
    for (const b of s.ruined.splice(0)) {
      this.blast(v3(b.pos.x, b.pos.y + 3, b.pos.z), b.bang ?? (b.make === 'fuel' ? 38 : 16));
      if (b.home !== undefined) { homes++; last = b.name; continue; }
      this.news = b.make === 'fuel' ? `The ${b.name} has blown up` : b.bang ? `The ${b.name} is destroyed` : `The ${b.name} is in ruins`;
      this.log.push(b.fell && b.ours ? `A falling wreck destroyed our own ${b.name}` : b.ours ? `You destroyed our own ${b.name}` : `${b.name.replace(/^./, c => c.toUpperCase())} destroyed`);
    }
    if (homes) this.log.push(this.news = homes > 1 ? `${homes} civilian buildings were destroyed` : `${a(last).replace(/^./, c => c.toUpperCase())} was destroyed`);
  }

  /** Leave behind what comes out of a damaged aircraft: puffs of smoke, and fuel often enough to look like one stream. */
  protected stream(who: string, frame: Airframe, pos: Vec3, att: Quat, dt: number) {
    if (!frame.faults.length && frame.fire === null) return;
    const now = (rate: number) => Math.floor(this.time * rate) !== Math.floor((this.time - dt) * rate), puff = now(18);
    for (const t of frame.trails(pos, att)) {
      const from = who + t.part;
      if (t.kind !== 'fuel') { if (puff) this.smoke.push({ pos: t.pos, kind: t.kind, from, age: 0 }); continue; }
      this.smoke.push({ pos: t.pos, kind: 'fuel', from, age: 0 });
      // From one step to the next the leak itself shows where it is heading, the roll of the wing included.
      const last = this.leaks.get(from), gap = last ? this.time - last.at : 0, fresh = gap > 0 && gap < dt * 1.5, vel = fresh ? scale(sub(t.pos, last!.pos), 1 / gap) : v3();
      this.leaks.set(from, { pos: t.pos, vel, was: fresh && len(last!.vel) ? last!.vel : vel, at: this.time, dt });
    }
  }
  /** Where each leak is, and how it moves now and moved a step ago. */
  private leaks = new Map<string, { pos: Vec3; vel: Vec3; was: Vec3; at: number; dt: number }>();
  /** The streams of fuel in the air, each as a line of points that ends at the leak. `late`: seconds that the picture is behind. */
  mist(late = 0, from?: Vec3 | null): Wisp[][] {
    const lines = new Map<string, Puff[]>();
    for (const p of this.smoke) if (p.kind === 'fuel') { const l = lines.get(p.from); if (l) l.push(p); else lines.set(p.from, [p]); }
    for (const leak of this.leaks.keys()) if (!lines.has(leak)) this.leaks.delete(leak);
    return [...lines].map(([leak, line]) => {
      const k = this.leaks.get(leak)!, back = Math.min(1, late / k.dt), age = (i: number) => line[i]?.age ?? 0;
      // Between two steps the heading is blended as well, or the stronger curve would tremble.
      return bent(line.map(p => p.pos), sub(k.pos, scale(k.vel, late)), sub(k.vel, scale(sub(k.vel, k.was), back)), from)
        .map(p => { const n = Math.floor(p.i); return { x: p.x, y: p.y, z: p.z, age: age(n) + (age(n + 1) - age(n)) * (p.i - n), much: 1 }; });
    });
  }

  /** Standing still after a landing refills everything. Returns true when the mission is over instead. */
  protected rearm(s: Flight, dt: number, over: boolean): boolean {
    // What is launched or burnt no longer weighs anything, and what the crew puts back does again.
    s.load = heft(this.weapons.burden, 'gripen', s.fuel);
    if (!(s.flown && s.onGround && len(s.vel) === 0)) { this.working = 0; return false; }
    if (over) return !this.lingers;
    if (this.ready) return false;
    this.working += dt;
    if (this.working < LOAD_TIME.missile) return false;
    this.working = 0;
    this.news = this.refill() || this.extraJob();
    this.log.push(this.news);
    if (this.ready) this.news += '. Ready to go';
    return false;
  }
  /** What the ground crew is doing, if anything. */
  protected get crew() { return this.working > 0 ? `Ground crew at work: next in ${Math.ceil(LOAD_TIME.missile - this.working)} s` : ''; }
}
