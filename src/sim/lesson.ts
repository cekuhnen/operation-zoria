import { Airframe, DRONE } from './airframe';
import { type Flight, axes, headingOf } from './flight';
import { GroundFire, type Post } from './groundFire';
import type { Fix, Other } from './intercept';
import type { Loadout, Store } from './loadout';
import { type Vec3, dot, fromHeadingPitch, len, norm, scale, v3 } from './math';
import { approach, safeHeight, steer } from './nav';
import { Radio } from './radio';
import { groundHeight } from './terrain';
import { hull } from './solid';
import { Tower } from './tower';
import { said } from './underFire';
import { throwAt } from './toss';
import { GUN, type Target } from './weapons';

const DEG = 180 / Math.PI, KT = 1.944, FT = 3.281;
export const LESSON = {
  /** Where the approach begins and where it is joined, in metres from the middle of the runway. */
  start: 18500, join: 13000, height: 760,
  /** The practice drone: how far ahead it appears, how fast it flies, and when it is moved back in front of you. */
  far: 5500, near: 2200, speed: 105, lost: 9000,
  /** Nobody gets stuck on the cannon: after this many seconds the lesson goes on. */
  patience: 150,
  /** The old ship to attack: how far ahead it is put, the height to bomb it from in metres, and misses after which the lesson goes on. */
  ship: 8000, drop: 760, misses: 4,
  /** Seconds to read before a practice missile comes, before the next one after a hit, and hits after which the lesson goes on. */
  read: 11, again: 6, tries: 4,
  /** Metres from which each practice missile is fired. */
  fire: { chaff: 7000, run: 9000, heat: 5000 },
};
/** The parts of the flight. After a crash you begin again at the start of the part you were in. */
export type Part = 'takeoff' | 'displays' | 'weapons' | 'defence' | 'landing';
type Id = 'jet' | 'air' | 'ground' | 'threat' | 'arms' | 'map' | 'layout' | 'usual' | 'seen' | 'hide' | 'jam' | 'chaff' | 'run' | 'heat' | 'ask' | 'call' | 'power' | 'lift' | 'gear' | 'climb' | 'level' | 'turn' | 'speed' | 'missile' | 'cannon' | 'guided' | 'bomb' | 'back' | 'line' | 'slow' | 'wheels' | 'land' | 'stop';
export const STEPS: { id: Id; part: Part }[] = [
  ...(['ask', 'power', 'lift', 'gear', 'climb', 'level', 'speed', 'turn'] as const).map(id => ({ id, part: 'takeoff' as const })),
  ...(['jet', 'air', 'ground', 'threat', 'arms', 'map', 'layout', 'usual'] as const).map(id => ({ id, part: 'displays' as const })),
  ...(['missile', 'cannon', 'guided', 'bomb'] as const).map(id => ({ id, part: 'weapons' as const })),
  ...(['seen', 'hide', 'jam', 'chaff', 'run', 'heat'] as const).map(id => ({ id, part: 'defence' as const })),
  ...(['back', 'call', 'line', 'slow', 'wheels', 'land', 'stop'] as const).map(id => ({ id, part: 'landing' as const })),
];

/** What can be chosen on the training screen: one topic, or everything in one flight. */
export type CourseId = 'flying' | 'weapons' | 'defence' | 'displays' | 'full';
export const COURSES: Record<CourseId, { name: string; text: string; parts: Part[]; /** Said at the end. */ end: string }> = {
  flying: { name: 'Take-off and landing', text: 'Ask the tower, take off, climb, turn and hold a speed. Then line up with the runway and land.', parts: ['takeoff', 'landing'], end: 'You can take off, turn and land' },
  weapons: { name: 'Weapons', text: 'Shoot down practice drones with a missile and the cannon. Then hit old ships with a guided missile and a plain bomb.', parts: ['weapons'], end: 'You can use missiles, the cannon and bombs' },
  defence: { name: 'Defence', text: 'Hide from a radar, jam it, and get away from radar missiles and heat-seekers with chaff, flares and distance.', parts: ['defence'], end: 'Remember the order: hide low, jam while it aims, run if it is far, chaff or flares if it is near' },
  displays: { name: 'The displays', text: 'The six pages of the radar window, the map, the camera, and the four layouts.', parts: ['displays'], end: 'You can read every page and change the layout' },
  full: { name: 'Everything in one flight', text: 'All four topics, from take-off to landing.', parts: ['takeoff', 'displays', 'weapons', 'defence', 'landing'], end: 'You can take off, read the displays, shoot, defend yourself and land' },
};
type Shot = keyof typeof LESSON.fire;
const isShot = (id: Id): id is Shot => id in LESSON.fire;
/** The weapon that each step is about. */
const WITH: Partial<Record<Id, Store>> = { missile: 'ir', guided: 'ag', bomb: 'mk' };
/** Heat seekers on the wingtips, ground missiles and plain bombs under the wings. */
const LOAD: Loadout = { rails: [null, null, 'mk', 'mk', 'ag', 'ag', 'ir', 'ir'], pod: false };
/** An old ship with nobody aboard. `sunk` is when it was hit. */
export interface Hulk { id: number; pos: Vec3; heading: number; sunk: number | null; /** Cannon rounds have gone in: it smokes. */ holed?: boolean }
const RANGE: Post['frame']['plan'] = [{ part: 'radar', at: [0, 1.5, 0], r: 1.5 }, { part: 'fuselage', at: [0, 0, 0], r: 1.5 }];

/** A first flight that explains itself: one instruction at a time, and the next comes when you have done it. */
export class Lesson extends GroundFire {
  phase: 'fly' | 'home' | 'done' | 'failed' = 'fly';
  /** The key that raises the nose, which the player can swap. */
  pull = 'Down arrow'; push = 'Up arrow';
  drone: (Target & { bank: number; frame: Airframe }) | null = null;
  readonly radio = new Radio();
  readonly tower = new Tower(this.radio, false);
  /** What the displays show now, told by the cockpit. */
  screen = { page: '', map: 0, layout: 0 };
  /** The practice radar, on a vehicle or on a boat. */
  site: (Post & { afloat: boolean }) | null = null;
  /** Ships to attack: the last one is the target, unless it has been hit. */
  readonly hulks: Hulk[] = [];
  /** You have been near the ship; how many missiles and bombs had been used when it was last looked at; and how often you missed. */
  private raid = { near: false, used: 0, misses: 0, over: false };
  readonly parts: Part[];
  private readonly steps: typeof STEPS;
  private was = { map: 0, layout: 0 };
  /** Layout in use when the displays were first taught, to come back to. */
  private own = 0;
  /** The practice missile: seconds until it comes, whether it is on its way, and how it went. */
  private shot = { wait: 0, away: false, beaten: false, hits: 0, struck: 0 };
  private index: number;
  /** Seconds in this step, and seconds in which its condition has held. */
  private spent = 0;
  private held = 0;
  private off = 0;
  private point: Vec3 | null = null;

  constructor(part?: Part, readonly course: CourseId = 'full') {
    // Practice missiles carry no warhead, so a hit breaks nothing.
    super(1, LOAD, 'cadet', 'drone', { turn: 260, hurt: 0, gun: '' });
    this.parts = COURSES[course].parts;
    this.steps = STEPS.filter(s => this.parts.includes(s.part));
    this.index = Math.max(0, this.steps.findIndex(s => s.part === part));
  }

  get task() { return this.steps[this.index].id; }
  get part(): Part { return this.phase === 'done' ? this.parts[0] : this.steps[this.index].part; }
  /** Weapons are on the displays only while they are being taught. */
  get shooting() { return this.part === 'weapons' || this.part === 'displays'; }
  /** The target is at sea, not in the air. */
  get atSea() { return this.task === 'guided' || this.task === 'bomb'; }
  private get ship(): Hulk | null { const h = this.hulks.at(-1); return this.atSea && h && h.sunk === null ? h : null; }
  /** The same for flares, chaff, the jammer and warnings. */
  get defending() { return this.part === 'defence' || this.part === 'displays'; }
  protected get posts(): Post[] { return this.site ? [this.site] : []; }
  prepare() {}

  /** Put the jet where this part begins. The first part begins on the runway. */
  place(s: Flight) {
    if (this.part === 'takeoff') return;
    const { part } = this, heading = part === 'weapons' ? 90 / DEG : 270 / DEG;
    // Weapons are used over the sea, away from every house. Defence begins far out over the sea, where flying low is easy; the displays with the island ahead, for the ground radar.
    const [x, z] = { landing: [9000, -LESSON.start], weapons: [30000, -12000], defence: [52000, -6000], displays: [42000, -9000] }[part as Exclude<Part, 'takeoff'>];
    s.pos = v3(x, 0, z);
    s.pos.y = Math.max(LESSON.height, safeHeight(s.pos, heading));
    s.att = fromHeadingPitch(heading, 0);
    s.vel = v3(Math.sin(heading) * 145, 0, -Math.cos(heading) * 145);
  }

  protected alive(): (Target | null)[] { const h = this.ship; return [h ? { pos: h.pos, vel: v3(), reach: 13, is: 'ship', solid: hull('freighter', h.heading, h.pos.y) } : this.drone]; }
  protected flying() { return [!!this.alive()[0]]; }
  protected best() { return 0; }

  fix(s: Flight): Fix | null {
    const d = this.drone, h = this.ship;
    if (h) return { source: 'GROUND', name: 'OLD SHIP', pos: { ...h.pos }, vel: v3() };
    if (d) return { source: len(v3(d.pos.x - s.pos.x, d.pos.y - s.pos.y, d.pos.z - s.pos.z)) < 1500 ? 'VISUAL' : 'RADAR', name: 'DRONE', pos: { ...d.pos }, vel: { ...d.vel } };
    return this.point && { source: 'FLY TO', name: 'POINT', pos: { ...this.point }, vel: v3() };
  }
  others(): Other[] { return []; }

  /** A new practice drone straight ahead, flying the way you do. */
  private send(s: Flight, far: number) {
    const f = axes(s.att).fwd, h = headingOf(f), sin = Math.sin(h), cos = Math.cos(h), pos = v3(s.pos.x + sin * far, s.pos.y, s.pos.z - cos * far);
    pos.y = Math.max(s.pos.y, safeHeight(pos, h));
    this.drone = { pos, vel: v3(sin * LESSON.speed, 0, -cos * LESSON.speed), bank: 0, reach: 7, frame: new Airframe(DRONE) };
  }

  /** An old ship on open water, with as little turning as possible. */
  private moor(s: Flight) {
    const h = headingOf(axes(s.att).fwd), sea = (x: number, z: number) => [[0, 0], [700, 0], [-700, 0], [0, 700], [0, -700]].every(([a, b]) => groundHeight(x + a, z + b) <= 0);
    let best: { x: number; z: number; cost: number } | null = null;
    for (const far of [1, 1.5, 2, 2.7, 3.5]) for (let a = -3; a <= 3; a += 0.2) {
      const x = s.pos.x + Math.sin(h + a) * LESSON.ship * far, z = s.pos.z - Math.cos(h + a) * LESSON.ship * far, cost = Math.abs(a) + far;
      if ((!best || cost < best.cost) && sea(x, z)) best = { x, z, cost };
    }
    const { x, z } = best ?? { x: s.pos.x + Math.sin(h) * LESSON.ship, z: s.pos.z - Math.cos(h) * LESSON.ship };
    this.hulks.push({ id: this.hulks.length, pos: v3(x, 6, z), heading: h + 1, sunk: null });
    this.raid.near = false; this.raid.used = this.weapons.used.missiles;
    this.arrange();
  }
  /** Select the weapon of this step. */
  private arrange() { const k = WITH[this.task]; if (k) this.weapons.choose(k); }
  /** Has the ship been missed or passed? Then there is another. */
  private attack(s: Flight, dt: number) {
    const h = this.ship, w = this.weapons, r = this.raid;
    if (!h || r.over || w.flying.some(m => !m.spent)) return;
    const p = v3(h.pos.x - s.pos.x, 0, h.pos.z - s.pos.z), missed = w.used.missiles > r.used;
    r.near ||= len(p) < 2000;
    this.off = r.near && dot(p, axes(s.att).fwd) < 0 ? this.off + dt : 0;
    if (!missed && this.off < 4) return;
    this.off = 0;
    if (++r.misses >= LESSON.misses) { r.over = true; this.news = 'That takes practice. Let us go on'; return; }
    // The missed ship is taken away once it is behind you; until then it can be attacked again.
    if (missed && len(p) > 3000 && dot(p, axes(s.att).fwd) > 0) { r.used = w.used.missiles; this.news = 'Missed. The ship is still ahead: try again'; return; }
    this.hulks.pop();
    this.moor(s);
    this.news = missed ? 'Missed. Follow the arrow to another ship' : 'You passed it. Follow the arrow to another ship';
  }

  /** Put the practice radar on the ground or the sea, this far away and `aside` radians from the nose, on the side of home. */
  private post(s: Flight, far: number, aside: number) {
    const h = headingOf(axes(s.att).fwd), side = steer(s.pos, h, { name: '', x: 0, z: 0 }).turn < 0 ? -1 : 1, a = h + side * aside;
    const x = s.pos.x + Math.sin(a) * far, z = s.pos.z - Math.cos(a) * far, ground = groundHeight(x, z);
    this.site = { id: 0, pos: v3(x, Math.max(0, ground) + 3, z), afloat: ground <= 0, frame: new Airframe(RANGE), gone: false, radar: true, armed: false, ready: 0, burst: 0, owed: 0, off: v3() };
    this.aimed = 0;
  }
  /** Seconds left before the next practice missile, which waits until the radar can see you. */
  private range(s: Flight, dt: number) {
    const { task, shot } = this, r = this.site, far = r ? Math.hypot(r.pos.x - s.pos.x, r.pos.z - s.pos.z) : 0;
    this.shots = +(task === 'jam');
    if (r) {
      const keep = task === 'jam' ? [3800, 8200] : ['threat', 'arms', 'seen', 'hide'].includes(task) ? [6500, 13000] : null;
      if (keep && (far < keep[0] || far > keep[1])) this.post(s, task === 'jam' ? 7500 : 10500, 0.5);
    }
    this.defend(s, dt);
    // Aiming is shown, but nothing is fired before it has been explained.
    this.aimed = Math.min(this.aimed, 0.95);
    this.incoming(s, dt);
    if (!isShot(task)) return;
    if (!shot.away) {
      if (s.onGround || (task !== 'heat' && !this.sees)) return;
      shot.wait -= dt;
      if (shot.wait > 0) return;
      const want = LESSON.fire[task];
      if (!r || Math.abs(far - want) > 1500) this.post(s, want, 0.35);
      const from = this.site!.pos, d = v3(s.pos.x - from.x, s.pos.y - from.y, s.pos.z - from.z);
      shot.away = true; shot.struck = this.struck; this.flaresLeft = 20;
      this.launchAtYou(v3(from.x, from.y + 3, from.z), scale(norm(v3(d.x, d.y + len(d) * 0.3, d.z)), 90), 0, task === 'heat' ? { turn: 225, hurt: 0, heat: true } : undefined);
      return;
    }
    if (this.threat(s)) return;
    shot.away = false;
    if (this.struck > shot.struck) {
      shot.hits++;
      this.news = 'A practice hit: nothing is broken. Here comes another';
      if (shot.hits >= LESSON.tries) { shot.beaten = true; this.news = 'That takes practice. Let us go on'; }
    } else if (task === 'chaff' && this.flaresLeft === 20) this.news = 'It missed, but without chaff. Try it once more';
    else { shot.beaten = true; this.news = { chaff: 'The missile followed the chaff', run: 'You got away from it', heat: 'The heat seeker lost you' }[task]; }
    if (!shot.beaten) this.arm(s, LESSON.again);
  }
  /** Get the next practice missile ready. */
  private arm(s: Flight, wait: number) {
    this.shot.wait = wait;
    if (isShot(this.task)) this.post(s, LESSON.fire[this.task] + wait * 130, 0.35);
    // A heat seeker needs no radar, so nothing warns you.
    if (this.task === 'heat') this.site!.radar = false;
  }

  /** A plain bomb would fall at once if the ship were beside or behind you. Here it is kept, and you hear why. */
  launch(s: Flight): string {
    if (this.task === 'bomb' && this.ship && this.weapons.kind === 'mk' && !this.weapons.away && !s.onGround) {
      const t = throwAt(s, { pos: this.ship.pos, vel: v3() });
      if (!t || t.gap !== null && t.gap < -80) return 'Not yet: turn until the ship is straight ahead, then hold X';
    }
    return super.launch(s);
  }

  private go(index: number, s: Flight) {
    this.index = index;
    this.spent = this.held = this.off = 0;
    this.begin(s);
  }
  /** What a step needs when it starts. */
  private begin(s: Flight) {
    const side = s.pos.z >= 0 ? 1 : -1, h = headingOf(axes(s.att).fwd);
    const at = (x: number, z: number) => v3(x, Math.max(LESSON.height, groundHeight(x, z) + 300), z);
    this.phase = ['slow', 'wheels', 'land', 'stop'].includes(this.task) ? 'home' : 'fly';
    this.point = null;
    if (this.part !== 'displays') this.drone = null; else if (!this.drone) this.send(s, LESSON.far);
    this.was = { map: this.screen.map, layout: this.screen.layout };
    if (this.task === 'jet') this.own = this.screen.layout;
    if (['threat', 'seen'].includes(this.task)) this.post(s, 10500, 0.5);
    else if (this.task === 'jam') this.post(s, 7500, 0.6);
    else if (!['arms', 'hide'].includes(this.task)) this.site = null;
    if (isShot(this.task)) { this.shot = { wait: 0, away: false, beaten: false, hits: 0, struck: 0 }; this.arm(s, LESSON.read); }
    if (this.task === 'turn') this.point = at(s.pos.x + Math.sin(h + Math.PI / 2) * 12000, s.pos.z - Math.cos(h + Math.PI / 2) * 12000);
    if (this.task === 'back') this.point = at(0, side * LESSON.start);
    if (this.task === 'call' || this.task === 'line') this.point = at(0, side * LESSON.join);
    if (this.task === 'missile') this.send(s, LESSON.far);
    if (this.task === 'cannon') this.send(s, LESSON.near);
    this.what = this.atSea ? 'ship' : 'drone';
    if (this.atSea) { this.raid.misses = 0; this.raid.over = false; this.moor(s); }
    this.arrange();
  }

  step(s: Flight, dt: number) {
    if (this.phase === 'done') return;
    if (!this.time) this.begin(s);
    this.upkeep(s, dt);
    this.spent += dt;
    this.tower.step(s, dt);
    this.radio.step(dt);
    this.practise(s, dt);
    this.range(s, dt);
    this.radar.step(s, [this.ship ? { pos: this.ship.pos, vel: v3(), range: 20000, heat: 0.35 } : this.drone && { pos: this.drone.pos, vel: this.drone.vel, heat: 0.3 }], dt);
    // Flown past the point without turning to it: put it off to the side again.
    if (this.task === 'turn' && this.point && Math.hypot(this.point.x - s.pos.x, this.point.z - s.pos.z) < 3000) this.begin(s);
    // Landing before the lesson asks for it is no mistake; the instruction simply stays.
    if (this.done(s)) this.held += dt; else this.held = 0;
    const wait = { level: 2, speed: 3, turn: 1.5, seen: 4, hide: 2 }[this.task as string] ?? 0;
    if (this.held > wait) {
      if (this.index === this.steps.length - 1) { this.phase = 'done'; return; }
      this.news ||= { lift: 'You are flying', level: 'Well done', turn: 'Good turn', slow: 'Good speed', land: 'You are down', hide: 'Hidden: it has lost you', jam: 'Jammer on: it aims more slowly' }[this.task as string] ?? '';
      this.go(this.index + 1, s);
    } else if (this.phase === 'home' && !s.onGround) {
      // Too far off to land: go round and join the approach again.
      this.off = approach(s.pos, headingOf(axes(s.att).fwd)) ? 0 : this.off + dt;
      if (this.off > (s.pos.y - groundHeight(s.pos.x, s.pos.z) < 60 ? 25 : 8)) { this.go(this.steps.findIndex(p => p.id === 'back'), s); this.news = 'No problem. Go round and try again'; }
    }
  }

  private practise(s: Flight, dt: number) {
    const w = this.weapons, d = this.drone;
    if (d) {
      d.pos = v3(d.pos.x + d.vel.x * dt, d.pos.y, d.pos.z + d.vel.z * dt);
      const p = v3(d.pos.x - s.pos.x, d.pos.y - s.pos.y, d.pos.z - s.pos.z), range = len(p);
      if (range < 9) { this.stop(s, 'You flew into the practice drone'); return; }
      this.off = range > LESSON.lost || dot(p, axes(s.att).fwd) < 0 ? this.off + dt : 0;
      if (this.off > 4 && !s.onGround) { this.off = 0; this.send(s, this.task === 'cannon' ? LESSON.near : LESSON.far); this.news = 'You passed it. A new drone is ahead of you'; }
    }
    if (this.shooting) {
      const k = WITH[this.task];
      if (k && !w.count(k) && !w.flying.length) { while (w.reload()); this.arrange(); this.news = `Practice only: you have new ${k === 'mk' ? 'bombs' : 'missiles'}`; }
      else if (!w.rounds) { w.rounds = GUN.rounds; this.news = 'Practice only: the cannon is full again'; }
    }
    for (const h of w.step(s, this.alive(), 0, dt)) {
      const ship = this.ship;
      if (ship) {
        if (h.by === 'gun') { if (!ship.holed) { ship.holed = true; this.news = 'Your rounds hit, but a ship this large needs more. Use the weapon of this step'; } continue; }
        ship.sunk = this.time;
        this.blast(ship.pos, 34);
        if (h.kind === WITH[this.task]) this.news = h.kind === 'mk' ? 'Hit! The bomb did it' : 'Hit! The ship is sinking';
        else { this.moor(s); this.news = 'A hit, but not with the bomb. It is selected again: try once more'; }
        continue;
      }
      if (!this.drone) continue;
      this.blast(this.drone.pos, 14);
      if (this.task === 'cannon' && h.by === 'missile') { this.send(s, LESSON.near); this.news = 'A hit, but with the missile. Now try the cannon: hold C'; continue; }
      this.drone = null;
      if (this.part === 'displays') this.send(s, LESSON.far);
      this.news = h.by === 'missile' ? 'Hit! The missile did the work' : 'Hit! Good shooting';
    }
    this.attack(s, dt);
  }

  /** Has the pilot done what this step asks for? */
  private done(s: Flight): boolean {
    const speed = len(s.vel), high = s.pos.y - groundHeight(s.pos.x, s.pos.z), beam = approach(s.pos, headingOf(axes(s.att).fwd));
    switch (this.task) {
      case 'jet': case 'air': case 'ground': case 'threat': return this.screen.page === this.task;
      case 'arms': return this.screen.page === 'weapons';
      case 'map': return this.screen.map !== this.was.map;
      case 'layout': return this.screen.layout !== this.was.layout;
      case 'usual': return this.screen.layout === this.own;
      case 'seen': return this.sees && this.screen.page === 'threat';
      case 'hide': return !s.onGround && !this.sees;
      case 'jam': return this.jammer(s).state === 'on';
      case 'chaff': case 'run': case 'heat': return this.shot.beaten;
      case 'ask': return this.tower.cleared === 'takeoff' || !s.onGround;
      case 'call': return this.tower.cleared === 'landing' || s.onGround;
      case 'power': return s.power > 0.9;
      case 'lift': return !s.onGround && high > 25;
      case 'gear': return !s.gear && !s.onGround;
      case 'climb': return s.pos.y > 600; // 2,000 feet, or the round 600 m that metric pilots are told.
      case 'level': return !s.onGround && Math.abs(s.vel.y) < 5 && Math.abs(axes(s.att).right.y) < 0.2;
      case 'turn': return !s.onGround && Math.abs(this.turn(s)) < 8 && Math.abs(axes(s.att).right.y) < 0.35;
      case 'speed': return !s.onGround && speed * KT > 245 && speed * KT < 305;
      case 'missile': return !this.drone;
      case 'cannon':
        if (this.drone && this.spent > LESSON.patience) { this.drone = null; this.news = 'The cannon takes practice. Let us go on'; }
        return !this.drone;
      case 'guided': case 'bomb': return !this.ship || this.raid.over;
      case 'back': return Math.hypot(s.pos.x, Math.abs(s.pos.z) - LESSON.start) < 2500 || (!!beam && beam.distance > 9000 && Math.abs(beam.across) < 8);
      case 'line': return !!beam && beam.distance > 4000 && Math.abs(beam.across) < 6 && Math.abs(axes(s.att).right.y) < 0.35;
      // Never let the speed keep anybody from hearing about the wheels.
      case 'slow': return speed * KT < 215 || s.gear || !!beam && beam.distance < 6000;
      case 'wheels': return s.gear;
      case 'land': return s.onGround;
      case 'stop': return s.onGround && speed === 0;
    }
  }
  private turn(s: Flight) { return this.point ? steer(s.pos, headingOf(axes(s.att).fwd), { name: '', x: this.point.x, z: this.point.z }).turn : 0; }

  /** One short warning when something is about to go wrong. */
  alert(s: Flight): string {
    if (s.onGround) return '';
    const speed = len(s.vel) * KT, high = s.pos.y - groundHeight(s.pos.x, s.pos.z), { up } = axes(s.att), final = this.phase === 'home' || this.part === 'takeoff' && this.index < 5;
    if (this.phase === 'home' && !s.gear && high < 200) return 'Your wheels are up: press G now';
    if (up.y < 0) return 'You are upside down: hold Left or Right until the sky is above you';
    if (speed < 135 && high > 15) return 'Too slow: hold W for more power';
    if (!final && s.vel.y < 0 && high < 60 + -s.vel.y * 8) return `Too low: level the wings and hold the ${this.pull}`;
    const m = this.threat(s);
    if (m) return `Missile, ${said(m)}, ${(m.range / 1000).toFixed(1)} km`;
    if (this.task === 'level' && this.spent > 12 && Math.abs(s.vel.y) < 12) return 'Let go of the arrow keys now: the jet settles by itself';
    if (this.task === 'land') {
      const beam = approach(s.pos, headingOf(axes(s.att).fwd));
      if (beam && beam.distance > 1500 && beam.above > 1.2) return 'You are too high: lower the nose a little, less power';
      if (beam && beam.distance > 1500 && beam.above < -1) return 'You are too low: fly level until the level bar meets the diamond';
      if (speed > 180) return 'Too fast: hold S';
    }
    return '';
  }

  objective(s: Flight): string {
    const text = this.words(s);
    return text && `TRAINING ${this.index + 1} OF ${this.steps.length}\n${text}`;
  }
  private words(s: Flight): string {
    if (this.phase === 'done') return '';
    const { pull, push } = this, soon = Math.max(1, Math.ceil(this.shot.wait)), show = 'Climb to 2000 feet, so that the practice radar can see you';
    switch (this.task) {
      case 'jet': return 'The radar window, on the left at first, has six pages. Their names are along its lower edge. Press 0 for your jet (JET)';
      case 'air': return 'JET: broken parts, your fuel, and what you need to get home. Press 6 for the air radar (AIR)';
      case 'ground': return 'AIR: you are at the bottom, looking ahead. The arrow in brackets is a practice drone. Press 7 for the ground radar (GND)';
      case 'threat': return 'GND: the radar paints the land ahead. Slopes facing you are bright, water is dark. Press 8 for the threats (THR)';
      case 'arms': return 'THR: you are in the middle. The amber square is a radar that sees you, the dashed ring shows how far it shoots. Press 9 for weapons (WPN)';
      case 'map': return 'WPN: what hangs where, and how far it reaches. LOCK means that it is ready. Press M to change the range of the map';
      case 'layout': return 'The map lies under all windows. The camera window shows your target by its heat. Press Z for another layout';
      case 'usual': return 'There are four layouts. Press Z until yours is back. While paused, you can also arrange the windows yourself';
      case 'seen': return this.sees ? 'A practice radar sees you: a slow tick, and an amber arrow towards it. Press 8 to look at the threats page' : show;
      case 'hide': return 'The best defence is not to be seen. Go down to about 500 feet and level off. The tick stops when the radar loses you';
      case 'jam': {
        const j = this.jammer(s);
        return !this.sees ? show : j.state === 'rest' ? `The jammer is cooling down: ${Math.ceil(j.left)} s` : this.aimed > 0 ? 'The tick gets faster: it is aiming. Press O for the jammer. It buys you time, but does not work within 3 km' : 'Wait until the radar aims at you';
      }
      case 'chaff': return this.shot.away ? 'Within 3 km, press H again and again, and turn hard' : !this.sees ? show : `A practice missile comes in ${soon} s. When it is within 3 km, press H for chaff several times and turn hard. Turning alone does not shake it off`;
      case 'run': return this.shot.away ? 'Turn your back to it, full power, and press B for the afterburner' : !this.sees ? show : `From far away a missile runs out of speed. In ${soon} s one comes from 9 km: turn right round and run, with the afterburner`;
      case 'heat': return this.shot.away ? 'Afterburner off. Press H for flares several times, and turn hard' : `Last, a heat seeker in ${soon} s. No tick warns you of those. Afterburner off, press H for flares several times, and turn hard`;
      case 'ask': return 'Press L to ask the tower for take-off, and wait for the answer';
      case 'call': return 'Press L to ask the tower for landing. Keep following the amber arrow';
      case 'power': return s.spin < 1 && !s.starting ? 'Press Shift+S to start the engine, then hold W until it runs at full power. It stays there when you let go' : 'Hold W until the engine runs at full power. It stays there when you let go';
      case 'lift': return len(s.vel) * KT < 140 ? 'Roll straight ahead; A and D steer. Your speed is on the left (KT): wait for 140 knots' : `Now hold the ${pull} gently until the jet lifts off`;
      case 'gear': return s.onGround ? 'Take off again' : 'Press G to pull in the wheels';
      case 'climb': return `Climb to 2000 feet: tap the ${pull}. Your height is on the right (FT)`;
      case 'level': return `Fly level: tap the ${push} until FPM on the right is near 0, then let go. The jet keeps its path by itself`;
      case 'turn': return `Turn to the point: roll with ${this.turn(s) < 0 ? 'Left' : 'Right'}, then hold the ${pull}. Roll back when the big amber arrow, bottom right, points straight up`;
      case 'speed': return len(s.vel) * KT > 300 ? 'Slow down to between 250 and 300 knots: hold S, and Space for the air brake' : 'Fly between 250 and 300 knots: W gives more power, S less';
      case 'missile': return this.weapons.locked ? 'LOCK: press X' : this.weapons.flying.some(m => !m.spent) ? 'Missile on its way' : 'A practice drone is ahead, nobody is aboard. Point at the amber mark until its ring closes';
      case 'cannon': return this.weapons.unaided ? 'Now the cannon. Get within 1 km, put the small + on the circle ahead of the drone, and hold C when FIRE shows' : 'Now the cannon. Get within 1 km, bring the small + near the circle ahead of the drone, and hold C: the jet helps you aim';
      case 'guided': return this.weapons.flying.some(m => !m.spent && m.kind === 'ag') ? 'Missile on its way. It finds the ship by itself, so you can turn away' : this.weapons.locked ? 'LOCK: press X' : 'An old ship, nobody is aboard. Follow the amber arrow and point the nose at it. The guided missile locks on within 6 km';
      case 'bomb': return this.weapons.flying.some(m => !m.spent && m.kind === 'mk') ? 'Bomb away. Fly on' : s.pos.y < 620 ? 'Next, a plain bomb. Climb to 2500 feet first' : this.weapons.set ? 'The bomb is set. Wings level, straight at the ship. It drops by itself' : this.weapons.toss ? 'Keep holding for 3 seconds, wings level, straight at the ship' : 'A plain bomb has no guidance. Fly level straight at the ship, at about 2500 feet, and hold X for 3 seconds. The bomb then drops by itself';
      case 'back': return `Time to go home. Turn and follow the amber arrow to the start of the approach, at about ${Math.round(LESSON.height * FT / 100) * 100} feet${Math.hypot(s.pos.x, s.pos.z) > 30000 ? '. Press Tab to make time run faster' : ''}`;
      case 'line': return 'Turn towards the runway: follow the amber arrow again';
      case 'slow': return 'Slow down to below 200 knots: hold S, and Space for the air brake';
      case 'wheels': return 'Press G to lower the wheels. The landing flaps come out with them';
      case 'land': return s.pos.y - groundHeight(s.pos.x, s.pos.z) < 30 ? `Almost down: tap the ${pull} just above the runway, then let it settle` : 'Fly the small diamond to where the two bars cross. Keep about 150 knots with W and S';
      case 'stop': return s.onGround ? 'Hold S for no power, and Space to brake until you stand still' : 'Let it settle back onto the runway';
    }
  }
}
/** What the last screen of a training flight says. */
export const trainedWell = (course: CourseId) => `Training complete. ${COURSES[course].end}${course === 'full' ? '. The Norway intercept is a good first mission' : ''}`;
