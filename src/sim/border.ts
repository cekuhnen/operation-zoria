import { Airframe, PARKED, type Part, type Plan, inside } from './airframe';
import type { Flight } from './flight';
import { axes } from './flight';
import { Allied } from './allies';
import { DEFENCE, type Post } from './groundFire';
import type { Fix, Other } from './intercept';
import { wind } from './listening';
import type { Check, Seekable } from './gaze';
import { lookThrough } from './lens';
import type { Level } from './levels';
import { type Loadout, STORES, type Store } from './loadout';
import { type Vec3, dot, fromHeadingPitch, len, v3 } from './math';
import { clearLine } from './radar';
import type { Voice } from './radio';
import { TOWER_AIM, watchtower } from './solid';
import { groundHeight } from './terrain';
import { escape, said } from './underFire';
import { VEHICLES } from './column';
import { type Hit, type Target, force } from './weapons';
import type { Hunt, Look } from './wingman';

export const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export type Spot = [number, number];
export const clock = (t: number) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
export const count = (n: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
export const big = (t: string) => t.replace(/^./, c => c.toUpperCase());

export type What = 'gun' | 'radar' | 'bunker' | 'bay' | 'engine' | 'boxcar' | 'tankcar' | 'flatcar' | 'dummy' | 'flakcar' | 'pantsir' | 'launchcar' | 'sheetcar' | 'oldengine' | 'emptycar' | 'post' | 'camp' | 'bomber' | 'mock' | 'alert' | 'fuel' | 'runway' | 'dugtank' | 'dugapc' | 'bridge' | 'lorry' | 'flak' | 'pickup' | 'apc' | 'tower' | 'team';
interface Kind {
  name: string; long: string; plan: Plan; /** What one cannon round does to the part it meets, where 1 destroys it. 0: it bounces off. */ round: number; reach: number; tall: number; blast: number;
  /** Ground missiles needed, for what is not soft. A large bomb does the work of 1.6 of them. */ hard?: number;
}
const wagon = (name: string, long: string, round: number, blast: number): Kind => ({ name, long, round, blast, reach: 8, tall: 2.2, plan: [{ part: 'warhead', at: [0, 0.6, 0], r: 2.4 }, { part: 'left', at: [0, 0, -4.5], r: 1.9 }, { part: 'right', at: [0, 0, 4.5], r: 1.9 }] });
const parked = (name: string, long: string, round: number, blast: number): Kind => ({ name, long, round, blast, reach: 9, tall: 2.4, plan: PARKED });
export const PARTS: Record<What, Kind> = {
  dugtank: { name: 'TANK', long: 'Dug-in tank', round: 0, reach: 7, tall: 1.2, blast: 30, hard: 1, plan: VEHICLES.tank.plan }, dugapc: { name: 'APC', long: 'Dug-in carrier', round: 0.15, reach: 7, tall: 1.2, blast: 24, plan: VEHICLES.apc.plan },
  bomber: parked('SU-34', 'Su-34', 0.12, 55), mock: parked('SU-34', 'Mock-up', 0.25, 12), alert: parked('SU-35', 'Su-35', 0.12, 45),
  fuel: { name: 'FUEL', long: 'Fuel store', round: 0.14, reach: 13, tall: 3, blast: 95, plan: [{ part: 'fuel', at: [0, 0, 0], r: 4 }, { part: 'left', at: [-9, 0, 0], r: 4 }, { part: 'right', at: [9, 0, 0], r: 4 }] },
  // You aim at the glass cab. Rounds wreck that, but only a bomb brings the concrete down.
  tower: { name: 'TOWER', long: 'Control tower', round: 0.07, reach: 6, tall: TOWER_AIM, blast: 15, plan: [{ part: 'electrics', at: [0, 1, 0], r: 4 }, { part: 'fuselage', at: [0, -7.5, 0], r: 6 }] },
  runway: { name: 'RUNWAY', long: 'Runway', round: 0, reach: 20, tall: 0.4, blast: 20, hard: 1.5, plan: [{ part: 'fuselage', at: [0, 0, 0], r: 20 }] },
  bridge: { name: 'BRIDGE', long: 'Bridge', round: 0, reach: 20, tall: 0, blast: 34, hard: 3, plan: [{ part: 'fuselage', at: [0, 0, 0], r: 20 }] },
  lorry: VEHICLES.truck, flak: VEHICLES.flak, pickup: VEHICLES.pickup, apc: VEHICLES.apc,
  // A few soldiers in a hole in the ground, with shoulder-fired missiles.
  team: { name: 'TEAM', long: 'Missile team', round: 0.6, reach: 5, tall: 0.8, blast: 9, plan: [{ part: 'warhead', at: [0, 0, 0], r: 1.3 }] },
  gun: { name: 'GUN', long: 'Anti-aircraft gun', round: 0.45, reach: 5, tall: 1.5, blast: 18, plan: [{ part: 'guns', at: [0, 1, 0.5], r: 1.4 }, { part: 'warhead', at: [0, 0.2, -1.8], r: 1 }, { part: 'engine', at: [0, -0.4, 3], r: 1 }, { part: 'fuselage', at: [0, -0.8, 0], r: 1.3 }] },
  radar: { name: 'RADAR', long: 'Air defence radar', round: 0.3, reach: 6, tall: 1.8, blast: 30, plan: [{ part: 'radar', at: [0, 1.8, -1.6], r: 1.3 }, { part: 'warhead', at: [0, 0.8, 0.8], r: 1.3 }, { part: 'engine', at: [0, -0.4, 2.9], r: 1.1 }, { part: 'fuselage', at: [0, -0.8, 0], r: 1.5 }] },
  bunker: { name: 'BUNKER', long: 'Bunker', round: 0, reach: 13, tall: 2.5, blast: 60, hard: 1.5, plan: [{ part: 'warhead', at: [0, -1, 0], r: 5 }, { part: 'fuselage', at: [0, 1.5, 0], r: 8 }] },
  // Stacks of ammunition behind low walls of earth, under a net.
  bay: { name: 'BAY', long: 'Storage bay', round: 0, reach: 11, tall: 1.5, blast: 60, hard: 1.5, plan: [{ part: 'warhead', at: [0, 0, 0], r: 5 }, { part: 'fuselage', at: [0, -0.5, 0], r: 7 }] },
  engine: { name: 'ENGINE', long: 'Railway engine', round: 0.09, reach: 9, tall: 2.4, blast: 34, plan: [{ part: 'engine', at: [0, 0.3, -2], r: 2.6 }, { part: 'fuel', at: [0, -1.4, 0.5], r: 1.4 }, { part: 'electrics', at: [0, 0.6, 5.5], r: 1.8 }] },
  boxcar: wagon('AMMO', 'Ammunition wagon', 0.12, 75),
  tankcar: wagon('FUEL', 'Fuel wagon', 0.2, 60),
  flatcar: wagon('ARMOUR', 'Wagon with armour', 0.05, 30),
  dummy: wagon('ARMOUR', 'Wagon with a wooden tank', 0.2, 12),
  // From far away these two look the same: something large under a sheet.
  launchcar: wagon('LAUNCHER', 'Missile launcher', 0.1, 80),
  sheetcar: wagon('LORRIES', 'Wagon with lorries', 0.12, 26),
  // An old train that nobody uses any more
  oldengine: { name: 'ENGINE', long: 'Old engine', round: 0.09, reach: 9, tall: 2.4, blast: 22, plan: [{ part: 'engine', at: [0, 0.3, -2], r: 2.6 }, { part: 'electrics', at: [0, 0.6, 5.5], r: 1.8 }] },
  emptycar: wagon('EMPTY', 'Empty wagon', 0.15, 12),
  flakcar: { name: 'GUN', long: 'Gun wagon', round: 0.3, reach: 7, tall: 2.6, blast: 24, plan: [{ part: 'guns', at: [0, 0.8, 0.3], r: 1.8 }, { part: 'left', at: [0, -0.8, -4], r: 1.7 }, { part: 'right', at: [0, -0.8, 4], r: 1.7 }] },
  // The radar and the missile tubes sit on one turret, so whatever breaks silences all of it.
  pantsir: { name: 'PANTSIR', long: 'Pantsir', round: 0.22, reach: 7, tall: 3.2, blast: 34, plan: [{ part: 'radar', at: [0, 1.3, 0.6], r: 1.4 }, { part: 'guns', at: [0, 0.6, -0.8], r: 1.5 }, { part: 'warhead', at: [0, -0.4, 2], r: 1.6 }, { part: 'engine', at: [0, -0.9, -2.6], r: 1.4 }] },
  // Vans left and right of a tent, all under nets. Nothing here is armoured.
  post: { name: 'POST', long: 'Command post', round: 0.04, reach: 13, tall: 2, blast: 40, plan: [{ part: 'warhead', at: [0, -0.3, 1], r: 3.5 }, { part: 'left', at: [-9, -0.3, 0], r: 3 }, { part: 'right', at: [9, -0.3, 0], r: 3 }, { part: 'fuselage', at: [0, -1, 0], r: 8 }] },
  camp: { name: 'CAMP', long: 'Abandoned camp', round: 0.2, reach: 12, tall: 2, blast: 26, plan: [{ part: 'warhead', at: [0, 0, 0], r: 5 }, { part: 'fuselage', at: [0, -1, 0], r: 6 }] },
};
/** What cannon rounds leave of a tower's concrete at least. */
export const STUMP = 0.3;
export const tallOf = (w: What) => PARTS[w].tall;

/** How close you must be to tell what something is: through the target camera, without and with the sensor pod, or with your own eyes; and for how many seconds. */
export const TELL = { camera: 6000, pod: 10000, eyes: 2300, cone: Math.cos(75 * Math.PI / 180), time: 1.5 };
/** How you find things: from how far something on the ground shows in front of you, with the sensor pod too, how large it must look, and from how far your receiver hears a radar. */
export const SPOT = { eyes: 9000, pod: 12000, size: 40, cone: Math.cos(60 * Math.PI / 180), radar: 20000 };

export interface Mark extends Post {
  what: What; vel: Vec3; heading: number; goneAt: number; /** It has taken off, and is no longer a target on the ground. */ away?: boolean;
  /** You know what it is. */ known: boolean; /** Seconds for which you have looked at it. */ looked: number;
}

/** What earlier days of a campaign changed at a place. Free missions have none of this. */
export interface Edge {
  /** Share of the usual air defence missiles. */ stock?: number;
  /** Their command post is gone: one radar fewer, and everything that has to be ordered comes later. */ deaf?: boolean;
  /** Nobody sends helicopters. */ calm?: boolean;
  /** Which of the places, how many dug-in vehicles more or fewer in all, and bombers standing or coming. */ site?: number; armour?: number; bombers?: number;
  /** Jets that the allied pair can still send. */ jets?: number;
  /** The last attack, with everybody who is left. */ last?: boolean;
}

/** Radars left at a place, never none: without one it would be open. */
export const radarsLeft = (radars: number, edge?: Edge) => edge?.deaf ? Math.max(1, radars - 1) : radars;

/**
 * A raid across the border: several radars of which one at a time guides missiles, guns, and something worth bombing that has to be
 * recognised first. The depot, the train and the command post build on this. Every situation and every target is invented.
 */
export abstract class BorderRaid extends Allied {
  phase: 'strike' | 'home' | 'done' | 'failed' = 'strike';
  readonly targets: Mark[] = [];
  /** Seconds left for the job, where something is on its way. Most raids have no time limit: getting past the radars takes as long as it takes. */
  left = Infinity;
  shot = { gun: 0, missile: 0, wing: 0, pair: 0 };
  /** Weapons that hit something not worth it. */
  wasted = 0;
  readonly calls: { from?: Voice; text: string; urgent: boolean }[] = [];
  protected picked = false;
  private bounced = -Infinity;
  protected get posts() { return this.targets; }

  constructor(seed: number, load: Loadout, readonly level: Level, arm: Store, edge: Edge = {}) {
    super(seed, load, level, 'target', { turn: 260, hurt: 42, gun: 'anti-aircraft fire' }, arm);
    this.shots = Math.ceil(this.skill.stock * (edge.stock ?? 1));
    // Nothing is found yet.
    this.selected = -1;
  }
  protected put(what: What, [x, z]: Spot, heading = this.roll() * Math.PI * 2, known = true): Mark {
    const k = PARTS[what], t: Mark = { id: this.targets.length, what, pos: v3(x, groundHeight(x, z) + k.tall, z), vel: v3(), heading, frame: new Airframe(k.plan), gone: false, goneAt: 0, radar: what === 'radar' || what === 'pantsir', armed: what === 'gun' || what === 'flakcar' || what === 'flak' || what === 'pantsir', ready: 0, burst: 0, owed: 0, off: v3(), known, looked: 0 };
    this.targets.push(t);
    return t;
  }
  /** The same things in a different order for every seed. */
  protected shuffled<T>(list: readonly T[]): T[] { return list.map(p => ({ p, k: this.roll() })).sort((a, b) => a.k - b.k).map(q => q.p); }

  /** The other side does not wait while the ground crew works. */
  prepare(seconds: number) { this.left -= seconds; }

  // ---- What is known ----
  /** Needed to win, still there, and as far as you know the right thing. */
  protected abstract wanted(t: Mark): boolean;
  /** Might be what you are looking for. */
  protected maybe(t: Mark) { return !t.gone && !t.known; }
  protected label(t: Mark) { return PARTS[t.what].name; }
  /** What Two may attack without asking you first. */
  protected free(t: Mark) { return t.known && this.wanted(t) || t.radar || t.armed; }
  protected there(t: Mark) { return !t.gone && !t.away; }
  /** Do you know where it is? Nothing shows a target to you before you have found it, or somebody has told you. */
  located(t: Mark) { return this.spotted.has(t.id) || this.mapped(t); }
  private readonly spotted = new Set<number>();
  /** The pilot has pointed at it. */
  protected pinpoint(t: Mark) { this.spotted.add(t.id); }
  private glance = 0;
  private reached = false;
  /** Known without looking: from pictures taken before, or because somebody else has marked it. */
  protected mapped(_t: Mark) { return false; }
  /** Hidden so well that only a close look finds it. */
  protected covert(_t: Mark) { return false; }
  /** Where STEER leads while you have no target. */
  protected get destination(): Fix | null { return null; }
  /** What the news calls something new, or nothing if it is only one more thing at the place you fly to. */
  protected newName(t: Mark) {
    if (t.radar || t.what === 'gun') return this.long(t);
    if (this.reached || !this.destination) return '';
    this.reached = true;
    return big(this.destination.name.toLowerCase());
  }
  /** From how far the camera in your hands finds this one. */
  protected finds(_t: Mark) { return this.keen; }
  private seekable(t: Mark): Seekable { return { id: t.id, pos: t.pos, far: this.finds(t) }; }
  /** What you call something the camera has found. */
  protected foundName(t: Mark) { return this.long(t); }
  check(s: Flight): Check | null {
    const t = this.searches ? this.gaze.nearest(this.targets.filter(t => this.there(t))) : null;
    if (!t) return null;
    if (!this.located(t)) return this.gaze.check(s, this.seekable(t));
    if (!this.unsure(t)) return { share: 1, closer: 0, word: this.label(t) };
    const { camera, time } = this.tells(t);
    return { share: Math.min(1, t.looked / time), closer: Math.max(0, len(sub(t.pos, s.pos)) - camera), word: 'CHECK' };
  }
  /** Five times a second: what your eyes, the camera and the warning receiver find. It stays found. */
  private discover(s: Flight) {
    const fwd = axes(s.att).fwd;
    if (this.searches) for (const i of this.gaze.step(s, 0.2, this.targets.filter(t => this.there(t) && !this.located(t)).map(t => this.seekable(t)), this.radar.overcast)) {
      // One wagon may have given away the others.
      if (this.located(this.targets[i])) continue;
      this.spotted.add(i);
      this.news = `${this.foundName(this.targets[i])} found. Q chooses it`;
    }
    for (const t of this.targets) {
      if (!this.there(t) || this.covert(t) || this.located(t)) continue;
      const d = sub(t.pos, s.pos), range = len(d);
      const heard = t.radar && range < SPOT.radar && clearLine(s.pos, v3(t.pos.x, t.pos.y + 4, t.pos.z));
      const seen = range < this.shows(t) && dot(d, fwd) / range > SPOT.cone && !lookThrough(s, t.pos, SPOT.size, this.radar.overcast).blind;
      if (!heard && !seen) continue;
      this.spotted.add(t.id);
      const name = this.newName(t);
      if (name && !this.news) this.news = seen ? `${name} in sight` : `${name} heard, ${wind(s.pos, t.pos)} of you`;
    }
  }
  /** What may be chosen for you. Radars and guns are for the pilot to choose; while nothing else is found, STEER leads on to the place. */
  protected eligible(t: Mark) { return this.there(t) && this.located(t) && (this.phase !== 'strike' || this.wanted(t) || this.maybe(t)); }
  get up() { return this.targets.filter(t => t.radar && !t.gone); }
  get destroyed() { return this.targets.filter(t => t.gone && t.what !== 'dummy' && t.what !== 'camp').length; }
  protected alive(): (Target | null)[] { return this.targets.map(t => this.there(t) ? { pos: t.pos, vel: t.vel, reach: PARTS[t.what].reach, is: 'ground' as const, emits: t.radar, ...(t.what === 'tower' ? { solid: watchtower(t.heading) } : {}) } : null); }
  protected flying(): boolean[] { return this.targets.map(t => this.there(t) && this.located(t)); }
  protected worth(i: number): number { const t = this.targets[i]; return !t ? 0.3 : this.wanted(t) ? 0.2 : t.radar ? 0.8 : 3; }
  protected get idle() { return 'Nothing certain to attack yet. Staying with you'; }
  get hunt(): Hunt {
    const h = super.hunt;
    // After everything on the ground come those in the air.
    return { ...h, none: this.phase === 'strike' ? this.idle : undefined, tough: i => !!this.targets[i] && !PARTS[this.targets[i].what].round, targets: h.targets.map((t, i) => t && (!this.targets[i] || this.located(this.targets[i]) && this.free(this.targets[i]) && !this.enough(this.targets[i])) ? t : null) };
  }
  /** What is on its way will finish it. */
  enough(t: Mark) {
    const hard = PARTS[t.what].hard, sent = this.weapons.flying.filter(m => !m.spent && m.target === t.id).reduce((n, m) => n + force({ target: t.id, by: 'missile', kind: m.kind } as Hit, !hard), 0) / (hard ?? 1);
    return sent > 0 && sent + 1 - Math.min(...t.frame.plan.map(p => t.frame.condition(p.part))) >= 0.7;
  }
  protected best(s: Flight) {
    const cost = (t: Mark) => (this.effort(s, t.pos, t.id) + 500) * (this.wanted(t) && t.known ? 0.05 : this.maybe(t) ? 0.3 : t.radar ? 1.5 : 3) * (this.enough(t) ? 100 : 1);
    return this.targets.filter(t => this.eligible(t)).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }
  next(s?: Flight) {
    if (!this.flying().some(Boolean)) { this.news = 'Nothing found yet. Follow STEER'; return; }
    super.next(s); this.picked = true;
  }
  pick(i: number) { const ok = super.pick(i); if (ok) this.picked = true; return ok; }
  launch(s: Flight) {
    const w = this.weapons;
    if (this.selected < 0 && !s.onGround && !w.away && !w.seeker.free && w.missiles > 0) return this.flying().some(Boolean) ? 'No target chosen. Q chooses one' : 'Nothing found yet. Follow STEER';
    const text = super.launch(s); if (!text) this.picked = true;
    return text;
  }
  /** From how far this one catches your eye. */
  protected shows(_t: Mark) { return this.sight; }
  /** How far you make out something on the ground. */
  protected get sight() { return this.weapons.load.pod ? SPOT.pod : SPOT.eyes; }
  protected inSight(s: Flight, t: Mark) { return len(sub(t.pos, s.pos)) < this.sight && clearLine(s.pos, v3(t.pos.x, t.pos.y + 2, t.pos.z)); }
  fix(s: Flight): Fix | null {
    const t = this.targets[this.selected];
    return !t || !this.there(t) || !this.located(t) ? this.phase === 'strike' ? this.destination : null : { source: this.inSight(s, t) ? 'VISUAL' : 'GROUND', name: this.label(t), pos: { ...t.pos }, vel: { ...t.vel } };
  }
  /** Radars you have found, and the rest while you see it. */
  others(s: Flight): Other[] { return this.targets.filter(t => this.there(t) && this.located(t) && t.id !== this.selected && (t.radar || this.inSight(s, t))).map(t => ({ id: t.id, name: this.label(t), pos: t.pos, vel: t.vel })); }

  /** Eyes and camera: the camera looks at the chosen target, your eyes at whatever is near and not behind you. */
  protected watch(s: Flight, dt: number) {
    if (s.onGround) return;
    this.glance -= dt;
    if (this.glance <= 0) { this.glance = 0.2; this.discover(s); }
    const fwd = axes(s.att).fwd;
    for (const t of this.targets) {
      if (!this.unsure(t)) continue;
      const d = sub(t.pos, s.pos), range = len(d), { camera, eyes } = this.tells(t);
      const sees = this.filmed(t) && range < camera && !lookThrough(s, t.pos, 12, this.radar.overcast).blind || range < eyes && dot(d, fwd) / range > TELL.cone && !lookThrough(s, t.pos, 40, this.radar.overcast).blind;
      t.looked = sees ? t.looked + dt : Math.max(0, t.looked - dt);
      if (t.looked < this.tells(t).time) continue;
      t.looked = 0;
      this.recognise(t);
    }
  }
  /** Is this what the camera shows? It follows the chosen target, unless you have it in your own hands. */
  protected filmed(t: Mark) { return this.camera ? this.located(t) && this.gaze.rests(t.pos) : t.id === this.selected; }
  /** From how far the camera, and your own eyes, can tell what this is, and how many seconds that takes. */
  protected tells(_t: Mark) { return { camera: this.weapons.load.pod ? TELL.pod : TELL.camera, eyes: TELL.eyes, time: TELL.time }; }
  protected unsure(t: Mark) { return this.maybe(t); }
  inspect(): Look | null {
    const t = this.targets[this.selected];
    return t && this.there(t) && this.flying()[t.id] && this.unsure(t) ? { spot: () => this.there(t) ? t : null, open: () => this.unsure(t), near: this.tells(t).eyes, time: TELL.time, ground: true, seen: () => { this.recognise(t); return ''; } } : null;
  }
  protected abstract recognise(t: Mark): void;

  // ---- The air defence ----
  // ---- What happens ----
  /** The middle of it, for whoever helps. */
  protected get centre(): Vec3 { return this.targets[0].pos; }
  /** What moves or burns in this raid. */
  protected abstract events(s: Flight, dt: number): void;
  /** Has it been won or lost? */
  protected abstract judge(s: Flight): void;
  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.upkeep(s, dt);
    if (this.phase === 'strike') this.left -= dt;
    this.events(s, dt);
    this.choose(s, dt);
    this.defend(s, dt);
    this.assist(s, this.centre, dt);
    for (const c of this.guests?.calls.splice(0) ?? []) this.calls.push({ from: this.guests!.squad.voice, ...c });
    this.watch(s, dt);
    const alive = this.alive();
    this.radar.primary = this.selected;
    this.radar.step(s, alive.map((t, i) => !t || this.targets[i] && !this.located(this.targets[i]) ? null : t.is ? { pos: t.pos, vel: t.vel, range: 20000, heat: 0.35 } : { pos: t.pos, vel: t.vel }), dt);
    for (const h of this.weapons.step(s, alive, this.selected, dt)) this.wound(h);
    this.intercept();
    this.incoming(s, dt);
    this.strike(dt);
    this.suffer(s, dt);
    if (s.crashed) return;
    const now = this.targets[this.selected];
    // Aircraft come after the ground targets in the numbering.
    const up = this.flying()[this.selected];
    if (!up) this.picked = false;
    if (!up || now && !this.picked && !(now.known && this.wanted(now)) && !this.maybe(now)) { const i = this.best(s); if (i < 0 && this.selected >= 0) { this.selected = -1; this.weapons.lock = 0; } else this.select(i); }
    if (this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    if (this.phase === 'strike') this.judge(s);
  }

  protected wound(h: Hit) {
    const t = this.targets[h.target], k = PARTS[t.what], f = t.frame;
    if (t.gone) return;
    const att = fromHeadingPitch(t.heading, 0), off = inside(att, h.off ?? v3());
    if (k.hard && (h.by === 'gun' || h.kind === 'ffar')) {
      if (this.time - this.bounced > 12 && !h.wing && !h.pair) this.news = `${h.by === 'gun' ? 'The cannon does' : 'Rockets do'} nothing to ${t.what === 'runway' ? 'the runway' : t.what === 'dugtank' ? 'a dug-in tank' : t.what === 'bridge' ? 'the bridge' : t.what === 'bay' ? 'a bay behind its walls of earth' : 'a bunker'}. Use a ${t.what === 'dugtank' ? 'missile or ' : ''}bomb`;
      this.bounced = this.time;
      return;
    }
    if (h.by === 'gun') { f.round(off, h.way ? inside(att, h.way) : v3(0, 0, 1), k.round); if (t.what === 'tower') f.hold('fuselage', STUMP); }
    else {
      const all = force(h, !k.hard) / (k.hard ?? 1), at = h.kind === 'arm' && t.radar ? 'radar' : [...k.plan].filter(p => p.part !== 'fuselage' || k.plan.length === 1).sort((a, b) => len(sub(v3(...a.at), off)) - len(sub(v3(...b.at), off)))[0].part;
      f.harm(at, all);
      if (at !== 'fuselage' && f.has('fuselage')) f.harm('fuselage', all * (k.hard ? 1 : 0.8));
      f.pepper(off);
    }
    const by = h.pair ? 'pair' as const : h.wing ? 'wing' as const : h.by, how = h.pair ? this.guests!.squad.name : h.wing ? 'your wingman' : h.by === 'gun' ? 'cannon' : h.kind ? STORES[h.kind].many.replace(/s$/, '') : 'missile';
    if (f.lost || f.faults.some((p: Part) => f.state(p) === 2)) { this.lose(t, how, by); return; }
    if (h.by !== 'missile') return;
    if (h.kind !== 'ffar') this.blast(t.pos, 24);
    this.news = `${this.long(t)} hit, but not destroyed`;
  }
  /** What you would call it now. */
  protected long(t: Mark) { return PARTS[t.what].long; }
  /** It is gone. `by` is empty when something beside it blew up. */
  protected lose(t: Mark, how: string, by: keyof BorderRaid['shot'] | '' = '') {
    if (t.gone) return;
    const name = this.long(t);
    t.gone = true;
    this.weapons.patch(t.pos);
    t.goneAt = this.time;
    t.vel = v3();
    this.blast(t.pos, PARTS[t.what].blast);
    if (by) { this.shot[by]++; if (by === 'wing') this.wing!.kills++; }
    if (t.radar) { this.sees = false; this.aimed = 0; }
    this.log.push(`${name} destroyed by ${how}`);
    this.news = this.after(t, name);
  }
  /** The news when something is destroyed. */
  protected after(_t: Mark, name: string) { return `${name} destroyed`; }

  /** A large explosion hurts whoever is too close, you and Two alike. */
  protected shockwave(s: Flight, pos: Vec3, reach: number) {
    const share = (p: Vec3) => { const d = len(sub(p, pos)); return d < reach ? (1 - d / reach) ** 0.7 : 0; }, k = s.onGround ? 0 : share(s.pos), w = this.wing && !this.wing.down ? this.wing : null, two = w ? share(w.pos) : 0;
    if (w && two > 0.1) w.hit(w.damage.burst(inside(w.body.att, sub(pos, w.pos)), two * 1.6, two * 0.35), this.roll());
    if (k < 0.1) return;
    const worse = this.damage.burst(inside(s.att, sub(pos, s.pos)), k * 1.6, k * 0.35);
    this.struck++;
    const news = this.damage.report(worse, this.roll());
    if (this.damage.lost) { if (!this.doom) this.breaks(s, 'You were too close to the explosion', 'an explosion'); return; }
    this.news = news ? `${news}. You are too close to the explosions` : 'You are too close to the explosions';
    this.log.push('Hit by flying debris');
  }

  /** What smokes or burns, for the picture. */
  get burning(): { x: number; y: number; z: number; size: number; heat?: number; solid?: number; tone?: number }[] { return this.targets.filter(t => t.gone ? true : t.frame.faults.length > 0).map(t => ({ ...t.pos, size: !t.gone ? 0.2 : this.fierce(t) ? 0.9 : 0.45 })); }
  protected fierce(_t: Mark) { return false; }
  /** What the last two minutes sound like, where there is a time limit. */
  protected get hurry() { return ''; }
  alert(s: Flight): string {
    if (this.crew) return this.crew;
    const m = this.threat(s), r = this.watched(s);
    if (m) return `Missile, ${said(m)}, ${(m.range / 1000).toFixed(1)} km. ${escape(m, 'Get low, turn hard, drop chaff (H)')}`;
    if (r && r.range < DEFENCE.range * 1.3) return `Radar sees you from ${r.clock} o'clock, ${(r.range / 1000).toFixed(1)} km. ${this.tip(s)}`;
    if (this.phase === 'strike' && this.left < 120) return `${this.hurry} in ${Math.ceil(Math.max(0, this.left))} s`;
    return s.onGround ? '' : this.plight;
  }
}
